// tests/modes.spec.js — design-v3 step 4: role consolidation (6 → 3).
// Covers: prompt mode-section slicing (worker: fix|revise, checker: fix|rescue),
// loud failure on an unknown mode, comment stripping, and the ui-config
// model-key fallback.
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderPrompt, loadPromptTemplate, listPromptRoles } from "../pipeline/prompts.js";
import { readUiConfigRaw } from "../pipeline/config.js";
import { mkdirSync, mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

test("roles are exactly gate/worker/checker (design-v3 §3)", () => {
  assert.deepEqual(
    listPromptRoles().map((r) => r.role),
    ["gate", "worker", "checker"],
  );
  assert.ok(
    listPromptRoles().every((r) => r.exists),
    "all three prompt files exist",
  );
});

test("worker.md slices by mode: fix gets the gate commands, revise gets comments handling", () => {
  const fix = renderPrompt("worker", {
    mode: "fix",
    issue_json: '{"n":1}',
    worktree: "/wt",
    build_dir: "/b",
    lit_target: "check-x",
  });
  assert.match(fix, /You are the LLVM Worker/); // shared head present
  assert.match(fix, /MODE: FIX/);
  assert.match(fix, /\{"n":1\}/); // placeholder substituted
  assert.doesNotMatch(fix, /MODE: REVISE/); // other section excluded
  assert.doesNotMatch(fix, /<!--/); // comments stripped

  const revise = renderPrompt("worker", {
    mode: "revise",
    comments_json: "[]",
    context_json: "{}",
    worktree: "/wt",
    branch: "ai/x",
    build_dir: "/b",
    lit_target: "check-x",
  });
  assert.match(revise, /MODE: REVISE/);
  assert.match(revise, /no_substantive_change/); // Q11 rule reaches the model
  assert.doesNotMatch(revise, /MODE: FIX/);
});

test("checker.md slices by mode: rescue keeps the human-edited-worktree rules (Q20-A)", () => {
  const rescue = renderPrompt("checker", {
    mode: "rescue",
    issue_json: "{}",
    worktree: "/wt",
    build_dir: "/b",
    lit_target: "check-x",
    rescue_note: "fixed medium-call",
  });
  assert.match(rescue, /NOT exempted because a human wrote the code/);
  assert.match(rescue, /fixed medium-call/);
  assert.doesNotMatch(rescue, /MODE: FIX/);

  const fix = renderPrompt("checker", {
    mode: "fix",
    issue_json: "{}",
    worktree: "/wt",
    conclusion_json: '{"s":1}',
  });
  assert.match(fix, /you deliberately do NOT see the implementer's\s+reasoning/); // Q25-B
  assert.doesNotMatch(fix, /rescue_note/);
});

test("gate.md has no mode sections and renders whole", () => {
  const { modes } = { modes: loadPromptTemplate("gate").match(/<!--\s*mode:/g) || [] };
  assert.equal(modes.length, 0);
  const p = renderPrompt("gate", { issue_json: "{}", candidate_prs_json: "[]", gate_note: "ok" });
  assert.match(p, /Pipeline Gate \(triage\) agent/);
  // v4 (dsbot-lessons §1.1): digest-first structure + action table reach the model.
  assert.match(p, /STEP 1 · Evidence \(the digest\)/);
  assert.match(p, /Pick EXACTLY ONE skip_reason/);
});

test("an unknown mode fails loudly (caller bug, not silent mis-render)", () => {
  assert.throws(
    () => renderPrompt("worker", { mode: "bogus", worktree: "/wt" }),
    /none matches mode=bogus/,
  );
  assert.throws(() => renderPrompt("checker", {}), /mode=\(none\)/);
});

test("ui-config model keys: raw read keeps only the three role keys", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "lpi-cfg-"));
  const prevHome = process.env.LLVM_PIPELINE_HOME;
  process.env.LLVM_PIPELINE_HOME = dir;
  try {
    // old five-key files are gone for good: a raw read must ignore unknown keys
    writeFileSync(
      path.join(dir, "ui-config.json"),
      JSON.stringify({
        model_triage: "p/old-gate",
        model_analyst: "p/old-analyst",
        model_reviewer: "p/old-check",
        model_gate: "p/new-gate",
        model_worker: "p/new-worker",
        model_checker: "p/new-check",
      }),
    );
    const raw = readUiConfigRaw();
    assert.equal(raw.model_gate, "p/new-gate");
    assert.equal(raw.model_worker, "p/new-worker");
    assert.equal(raw.model_checker, "p/new-check");
    assert.equal(raw.model_triage, undefined); // retired keys never surface
  } finally {
    process.env.LLVM_PIPELINE_HOME = prevHome;
    rmSync(dir, { recursive: true, force: true });
  }
});
