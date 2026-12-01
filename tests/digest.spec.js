// tests/digest.spec.js — dsbot-lessons §1.1 (DS-Bot issue-triage skill): the
// digest snapshot is generated BEFORE the gate model call and the model judges
// from it; skip verdicts carry the action-table vocabulary with mandatory
// evidence; the engine stores the flat triage_coords for UI badges.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-digest-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { renderDigest, buildDigest, verdictProblems, coordsFromVerdict } =
    await import('../pipeline/digest.js');
const { applyCommand } = await import('../pipeline/engine.js');
const { renderPrompt } = await import('../pipeline/prompts.js');

// --- renderDigest (pure) -------------------------------------------------------

const facts = {
    number: 100001,
    title: 'LoongArch: wrong fcmp codegen',
    internal: false,
    body: 'The backend miscompares floats when -mabi=lp64d.\nSecond line.',
    labels: ['backend:loongarch'],
    url: 'https://github.com/llvm/llvm-project/issues/100001',
    upstream_state: 'open',
    age_days: 12,
    last_activity: '2026-11-20T10:00:00Z',
    comments: [
        {
            at: '2026-11-20T10:00:00Z',
            user: 'sixto Costarram',
            body: 'Confirmed on LoongArch hardware. Affects gcc compat tests.',
        },
    ],
    referenced_prs: [
        {
            number: 99000,
            title: '[LoongArch] fix fcmp',
            url: 'https://github.com/llvm/llvm-project/pull/99000',
        },
    ],
};

test('renderDigest: identity, state, comments, referenced PRs, action-table hint', () => {
    const md = renderDigest(facts);
    assert.match(md, /# 分诊摘要 #100001/);
    assert.match(md, /上游状态：open · 建龄 12 天/);
    assert.match(md, /backend:loongarch/);
    assert.match(md, /## 评论（1 条，新→旧）/);
    assert.match(md, /Confirmed on LoongArch hardware/);
    assert.match(md, /#99000 \[LoongArch\] fix fcmp/);
    // DS-Bot nuance: referencing PRs are evidence to CHECK, not a verdict.
    assert.match(md, /是否真的修复了它由你判断/);
});

test('renderDigest: truncation caps keep the digest bounded', () => {
    const md = renderDigest({
        ...facts,
        body: 'x'.repeat(5000),
        comments: [{ at: 't', user: 'u', body: 'y'.repeat(2000) }],
    });
    assert.match(md, /…\[truncated\]/);
    assert.ok(md.length < 5000);
});

test('renderDigest: internal ticket has no upstream sections', () => {
    const md = renderDigest({ ...facts, internal: true, comments: [], referenced_prs: [] });
    assert.match(md, /内部需求单（inbox）/);
    assert.ok(!md.includes('引用它的 open PR'));
});

// --- buildDigest (stubbed reads, real file write) -------------------------------

const rec = {
    id: 'github-issue:100001',
    number: 100001,
    source: 'github-issue',
    title: 'wrong fcmp',
};

test('buildDigest: fetches via injected deps, writes issues/N/digest.md', async () => {
    const calls = [];
    const deps = {
        fixPRs: async (n) => {
            calls.push(`pr:${n}`);
            return {
                byIssue: [{ number: 99000, title: 'fix', state: 'open', url: 'u' }],
                byTitle: [],
            };
        },
        comments: [
            { at: '2026-11-21T00:00:00Z', user: 'alice', body: 'b'.repeat(300) },
            { at: '2026-11-22T00:00:00Z', user: 'bob', body: 'newer' },
        ],
    };
    const { md, facts: f } = await buildDigest(rec, deps);
    assert.equal(calls[0], 'pr:100001');
    // newest first, capped
    assert.equal(f.comments[0].user, 'bob');
    assert.equal(md, renderDigest(f));
    const file = path.join(HOME, 'issues', '100001', 'digest.md');
    assert.ok(existsSync(file));
    assert.equal(readFileSync(file, 'utf8'), md);
});

test('buildDigest: inbox ticket skips upstream reads entirely', async () => {
    const inbox = { id: 'inbox:900001', number: 900001, source: 'inbox', title: '内部需求' };
    const { md, facts: f } = await buildDigest(inbox, {
        fixPRs: async () => {
            throw new Error('must not be called');
        },
    });
    assert.match(md, /内部需求单（inbox）/);
    assert.equal(f.upstream_state, null);
});

test('buildDigest: comment fetch failure does not block the digest', async () => {
    const deps = {
        fixPRs: async () => ({ byIssue: [], byTitle: [] }),
        issues: {
            commentsSince: async () => {
                throw new Error('net down');
            },
        },
    };
    const { md } = await buildDigest(rec, deps);
    assert.match(md, /## 正文摘录/);
});

// --- verdictProblems (the evidence self-check) ----------------------------------

test('verdictProblems: skip requires skip_reason + evidence', () => {
    assert.match(verdictProblems({ verdict: 'skip' }).join(' '), /skip 缺 skip_reason/);
    assert.match(
        verdictProblems({ verdict: 'skip', skip_reason: 'duplicate' }).join(' '),
        /无 evidence/,
    );
    assert.deepEqual(
        verdictProblems({
            verdict: 'skip',
            skip_reason: 'no_reproduction',
            evidence: ['正文缺复现步骤'],
        }),
        [],
    );
});

test('verdictProblems: duplicate/already_fixed actions require their reference fields', () => {
    assert.match(
        verdictProblems({ verdict: 'skip', skip_reason: 'duplicate', evidence: ['e'] }).join(' '),
        /duplicate_of/,
    );
    assert.match(
        verdictProblems({ verdict: 'skip', skip_reason: 'already_fixed', evidence: ['e'] }).join(
            ' ',
        ),
        /fixed_by/,
    );
    assert.deepEqual(
        verdictProblems({
            verdict: 'skip',
            skip_reason: 'duplicate',
            duplicate_of: 42,
            evidence: ['#42 同一 bug'],
        }),
        [],
    );
    assert.deepEqual(
        verdictProblems({
            verdict: 'skip',
            skip_reason: 'already_fixed',
            fixed_by: '#99000',
            evidence: ['PR 引用了 issue'],
        }),
        [],
    );
});

test('verdictProblems: out-of-vocabulary coordinates are flagged', () => {
    assert.match(
        verdictProblems({ verdict: 'skip', skip_reason: 'guessing', evidence: ['e'] }).join(' '),
        /越界/,
    );
    assert.match(
        verdictProblems({ verdict: 'accept', type: 'typo', evidence: ['e'] }).join(' '),
        /type 越界/,
    );
    assert.match(
        verdictProblems({ verdict: 'accept', priority: 'P9', evidence: ['e'] }).join(' '),
        /priority 越界/,
    );
    assert.match(
        verdictProblems({ verdict: 'accept', area: 'Backend/Codegen!', evidence: ['e'] }).join(' '),
        /area/,
    );
});

test('verdictProblems: accept without evidence is flagged; a full clean verdict passes', () => {
    assert.match(verdictProblems({ verdict: 'accept' }).join(' '), /accept 无 evidence/);
    assert.deepEqual(
        verdictProblems({
            verdict: 'accept',
            type: 'bug',
            priority: 'P1',
            area: 'codegen',
            skip_reason: 'none',
            duplicate_of: null,
            fixed_by: null,
            evidence: ['lit check failing at llvm/test/CodeGen/LoongArch/fcmp.ll'],
        }),
        [],
    );
});

test('coordsFromVerdict: stable flat shape, evidence capped at 5', () => {
    const c = coordsFromVerdict({
        verdict: 'skip',
        skip_reason: 'duplicate',
        duplicate_of: 42,
        type: 'bug',
        priority: 'P2',
        area: 'codegen',
        evidence: ['1', '2', '3', '4', '5', '6', ''],
    });
    assert.deepEqual(c, {
        type: 'bug',
        priority: 'P2',
        area: 'codegen',
        skip_reason: 'duplicate',
        duplicate_of: 42,
        fixed_by: null,
        evidence: ['1', '2', '3', '4', '5'],
    });
    assert.deepEqual(coordsFromVerdict(null).evidence, []);
});

// --- engine: gateDecided stores the flat coords ---------------------------------

const mkState = () => ({ tickets: {}, history: [] });

test('gateDecided: verdict with coordinates lands as rec.triage_coords (pure seam)', () => {
    const state = mkState();
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 100001 },
        { title: 't', url: 'u' },
    );
    applyCommand(state, 'gateDecided', rec.id, {
        verdict: {
            verdict: 'skip',
            skip_reason: 'duplicate',
            duplicate_of: 42,
            type: 'bug',
            priority: 'P2',
            area: 'codegen',
            evidence: ['#42'],
        },
        criteria: {},
        rationale: 'dup',
        accepted: false,
    });
    assert.equal(state.tickets[rec.id].triage_coords.skip_reason, 'duplicate');
    assert.equal(state.tickets[rec.id].triage_coords.duplicate_of, 42);
});

test('gateDecided: verdict without coordinates stores no coords field', () => {
    const state = mkState();
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 100002 },
        { title: 't', url: 'u' },
    );
    applyCommand(state, 'gateDecided', rec.id, {
        verdict: { verdict: 'accept' },
        criteria: { a: true },
        rationale: 'ok',
        accepted: true,
    });
    assert.equal(state.tickets[rec.id].triage_coords, undefined);
});

// --- gate.md v4 prompt renders the digest and keeps the action table ------------

test('renderPrompt(gate): digest lands in the prompt, comments stripped, actions present', () => {
    const md = renderPrompt('gate', {
        digest_md: 'DIGEST-MARKER-123',
        issue_json: '{}',
        candidate_prs_json: '[]',
        gate_note: 'ok',
    });
    assert.match(md, /DIGEST-MARKER-123/);
    assert.ok(!md.includes('<!--')); // HTML comments stripped
    assert.match(md, /STEP 2 · Classify/);
    assert.match(md, /already_fixed/);
    assert.match(md, /uncertain/);
    assert.match(md, /STEP 4 · Evidence self-check/);
    assert.ok(!md.includes('{{digest_md}}')); // placeholder replaced
});
