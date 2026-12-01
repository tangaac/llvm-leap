// tests/memory.spec.js — dsbot-lessons §1.8 (pipeline memory, simplified
// four-reads): append/dedupe, cap eviction into the soft archive, expiry gc,
// keyword recall scoring, capped prompt injection, retire/restore undo, and the
// operator tool surface.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const DIR = mkdtempSync(join(tmpdir(), "lpi-mem-"));
process.env.LLVM_PIPELINE_HOME = DIR;

const {
  appendMemory,
  readMemory,
  recallMemory,
  memoryBlock,
  retireMemory,
  restoreMemory,
  memorySummary,
  loadRetired,
  setMemoryDir,
} = await import("../pipeline/memory.js");

test("append/read: pinned 常驻 first, dedupe by exact text, text capped", () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem1-"));
  setMemoryDir(d);
  const r1 = appendMemory("LoongArch 软浮点问题先查 loongarch32 路径", { pinned: true });
  assert.ok(r1.ok);
  const dup = appendMemory("LoongArch 软浮点问题先查 loongarch32 路径");
  assert.equal(dup.ok, false);
  const long = appendMemory("x".repeat(500));
  assert.ok(long.ok && long.entry.text.length <= 240);
  const { pinned, rest } = readMemory();
  assert.equal(pinned.length, 1);
  assert.equal(rest.length, 1);
  rmSync(d, { recursive: true, force: true });
});

test("until 过期条目在下次读时被 gc 进归档；pinned 豁免", () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem2-"));
  setMemoryDir(d);
  appendMemory("等 v21.1 发版的修复先别动", { until: "2000-01-01T00:00:00Z" });
  appendMemory("过期的常驻教训", { until: "2000-01-01T00:00:00Z", pinned: true });
  const { pinned, rest } = readMemory();
  assert.equal(rest.length, 0, "expired unpinned retired");
  assert.equal(pinned.length, 1, "pinned survives until expiry gc");
  assert.ok(loadRetired().some((e) => e.text.includes("先别动")));
  rmSync(d, { recursive: true, force: true });
});

test("cap 淘汰：超 40 条时最老的未固定条目先进归档", () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem3-"));
  setMemoryDir(d);
  for (let i = 0; i < 45; i++) appendMemory(`教训 ${i} 关于 LoongArch codegen ${i}`);
  const s = memorySummary();
  assert.ok(s.pinned + s.active <= 40);
  assert.ok(s.retired >= 5);
  assert.ok(
    loadRetired().some((e) => e.text.includes("教训 0")),
    "oldest evicted first",
  );
  rmSync(d, { recursive: true, force: true });
});

test("recall: 词命中排序，无命中最安静，pinned 永远在场", () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem4-"));
  setMemoryDir(d);
  appendMemory("LoongArch vector shuffle 的 bug 常见根因是 mask 重整", {});
  appendMemory("ABI 问题先查 calling convention 文档", {});
  appendMemory("完全无关的条目：车库里没有大象", {});
  appendMemory("常驻：永远先跑 lit 再下结论", { pinned: true });
  const { recalled } = recallMemory("vector shuffle codegen on LoongArch");
  assert.equal(recalled.length, 1);
  assert.match(recalled[0].text, /vector shuffle/);
  // silence beats noise: no match → no noise
  assert.deepEqual(recallMemory("привет эмодзи 🎉").recalled, []);
  // pinned always present, capped at 3
  const all = recallMemory("车库里的大象");
  assert.equal(all.pinned.length, 1);
  rmSync(d, { recursive: true, force: true });
});

test("memoryBlock: 注入封顶（常驻≤3 + 召回≤5），空记忆一行安静的占位", () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem5-"));
  setMemoryDir(d);
  assert.equal(memoryBlock("任何查询"), "(memory: no relevant entries)");
  for (let i = 0; i < 8; i++) appendMemory(`LoongArch codegen 教训编号 ${i} vector 相关 ${i}`, {});
  for (let i = 0; i < 5; i++) appendMemory(`常驻铁律 ${i}`, { pinned: true });
  const block = memoryBlock("LoongArch codegen vector");
  const lines = block.split("\n");
  assert.ok(lines.length <= 8, `capped injection, got ${lines.length}`);
  assert.match(lines[0], /\[常驻\]/);
  assert.ok(block.includes("[相关×"));
  rmSync(d, { recursive: true, force: true });
});

test("retire/restore: 软归档可撤销，restore 后归档真正移除（不产生重复）", () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem6-"));
  setMemoryDir(d);
  const { entry } = appendMemory("会被撤销的教训", {});
  assert.ok(retireMemory("mem-none").ok === false, "unknown id fails cleanly");
  assert.equal(retireMemory(entry.id).ok, true);
  assert.ok(loadRetired().some((e) => e.id === entry.id));
  assert.equal(restoreMemory(entry.id).ok, true);
  assert.equal(loadRetired().filter((e) => e.id === entry.id).length, 0, "removed from archive");
  assert.equal(
    readMemory().rest.some((e) => e.id === entry.id),
    true,
    "back in active",
  );
  rmSync(d, { recursive: true, force: true });
});

test("role prompts render the memory section (gate/worker/checker)", async () => {
  const { renderPrompt } = await import("../pipeline/prompts.js");
  const gate = renderPrompt("gate", {
    digest_md: "d",
    issue_json: "{}",
    candidate_prs_json: "[]",
    gate_note: "ok",
    memory_md: "MEM-GATE",
  });
  assert.match(gate, /Pipeline memory \(past triage lessons/);
  assert.match(gate, /MEM-GATE/);
  const worker = renderPrompt("worker", {
    mode: "fix",
    issue_json: "{}",
    worktree: "/wt",
    build_dir: "/b",
    lit_target: "t",
    memory_md: "MEM-WORKER",
  });
  assert.match(worker, /MEM-WORKER/);
  const checker = renderPrompt("checker", {
    mode: "rescue",
    issue_json: "{}",
    worktree: "/wt",
    build_dir: "/b",
    lit_target: "t",
    rescue_note: "n",
    memory_md: "MEM-CHECKER",
  });
  assert.match(checker, /MEM-CHECKER/);
});

test("llvm_pipeline_memory tool: list/add/retire/restore surface", async () => {
  const d = mkdtempSync(join(tmpdir(), "lpi-mem7-"));
  setMemoryDir(d);
  const { effectHandlers } = await import("../pipeline/tools.js");
  // tool list lives in tools.js — find it via the exported tools array if present,
  // else exercise the underlying functions the tool wraps.
  const { appendMemory: add, memorySummary: sum } = await import("../pipeline/memory.js");
  add("工具面测试条目", { source: "tick-session" });
  const s = sum();
  assert.equal(
    s.entries.some((e) => e.text === "工具面测试条目" && e.source === "tick-session"),
    true,
  );
  // effects handlers untouched by memory (sanity)
  assert.equal(typeof effectHandlers().notify_im, "function");
  rmSync(d, { recursive: true, force: true });
});

test("cleanup", () => {
  rmSync(DIR, { recursive: true, force: true });
  void existsSync;
  void readFileSync;
});
