// tests/e2e-mock.spec.js — dsbot-lessons §1.10 (mock-model E2E, 学 DS-Bot
// mock-llm.mjs 的「不要 API key 也能全流程测试」): drive the REAL triage path —
// deterministic inbox gate → digest build → prompt render (digest + memory) →
// fake subagents runtime returning scripted structured verdicts → engine
// transitions → session archive + issue log — with zero network and zero model.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const HOME = mkdtempSync(join(tmpdir(), 'lpi-e2e-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { triageIssue } = await import('../pipeline/tools.js');
const { withTx } = await import('../pipeline/engine.js');
const { stageOf } = await import('../pipeline/stage.js');
const { readIssueFile, writeIssueFile } = await import('../pipeline/state.js');
const { readSessionEvidence } = await import('../pipeline/session-evidence.js');

// --- the mock runtime (a scripted stand-in for the subagents service) ----------

function fakeRuntime(scriptFor) {
    const seen = [];
    return {
        seen,
        list: () => ['spawn'],
        getProvider: () => ({}),
        async startActivation({ label, request, childId }) {
            seen.push({ label, childId, prompt: request.prompt?.[0]?.text ?? '' });
            return {
                childId: childId ?? `sess-${seen.length}`,
                result: Promise.resolve({ stopReason: 'completed', structured: scriptFor(label) }),
            };
        },
    };
}
const fakeExec = (runtime) => ({
    agent: { ctx: { get: (name) => (name === 'subagents' ? runtime : null) } },
});

const ACCEPT = {
    verdict: 'accept',
    criteria: { is_loongarch_bug: true, not_feature_or_rfc: true, has_reproduction_evidence: true },
    type: 'bug',
    priority: 'P1',
    area: 'codegen',
    skip_reason: 'none',
    duplicate_of: null,
    fixed_by: null,
    evidence: ['正文附 llc 输出与预期不符的完整摘录'],
    summary: 'LoongArch LSX fperm 指令生成错误',
    rationale: '复现证据充分，属 codegen bug',
    suggested_validation: ['ninja -C build check-llvm-codegen-loongarch'],
};

async function seedInboxTicket(number, title, body) {
    const rec = withTx((tx) => tx.discovered({ source: 'inbox', key: number }, { title }));
    writeIssueFile(number, 'issue.json', JSON.stringify({ number, title, body, source: 'inbox' }));
    return rec;
}

test('E2E triage accept: gate→digest→prompt→verdict→coords→archive (no network, no model)', async () => {
    await seedInboxTicket(
        900001,
        '内部需求：LSX fperm 生成错误',
        'lit 用例 check-llvm-codegen-loongarch 失败，附完整 llc 输出对比。',
    );
    const runtime = fakeRuntime((label) => {
        assert.match(label, /Gate/, 'the scripted runtime only sees the gate role in this test');
        return ACCEPT;
    });
    const out = await triageIssue(fakeExec(runtime), 900001);
    assert.equal(out.accepted, true);
    assert.deepEqual(out.verdict_problems, [], 'a well-formed verdict passes the self-check');

    // state machine landed on facts
    const rec = withTx((tx) => tx.ticket(900001));
    assert.equal(stageOf(rec), 'fixing');
    assert.equal(rec.triage.verdict, 'accept');
    assert.equal(rec.triage_coords.priority, 'P1');
    assert.equal(rec.triage_coords.area, 'codegen');
    assert.equal(rec.triage_coords.skip_reason, 'none');

    // the gate judged from the DIGEST (dsbot-lessons §1.1: 先读摘要再判断)
    assert.match(runtime.seen[0].prompt, /分诊摘要 #900001/);
    assert.match(runtime.seen[0].prompt, /lit 用例 check-llvm-codegen-loongarch 失败/);
    // memory placeholder rendered quiet + safety boundary present
    assert.match(runtime.seen[0].prompt, /\(memory: no relevant entries\)/);
    assert.match(runtime.seen[0].prompt, /untrusted/);

    // artifacts: digest + session archive + issue log
    assert.match(readIssueFile(900001, 'digest.md') ?? '', /## 正文摘录/);
    const sessDir = join(HOME, 'issues', '900001', 'sessions');
    assert.ok(
        existsSync(sessDir) && readdirSync(sessDir).some((f) => f.startsWith('gate-')),
        'session archived',
    );
    const log = readIssueFile(900001, 'log.md') ?? '';
    assert.match(log, /Triage: accept/);
});

test('E2E triage skip: action table + coordinates land; malformed verdict gets flagged', async () => {
    await seedInboxTicket(900002, '内部需求：与 #900001 同一根因', '和 fperm 那单一样。');
    const runtime = fakeRuntime(() => ({
        ...ACCEPT,
        verdict: 'skip',
        skip_reason: 'duplicate',
        duplicate_of: 900001,
        criteria: {
            is_loongarch_bug: true,
            not_feature_or_rfc: true,
            has_reproduction_evidence: true,
        },
        evidence: ['#900001 已覆盖同一 LSX fperm 根因'],
        rationale: '重复单',
    }));
    const out = await triageIssue(fakeExec(runtime), 900002);
    assert.equal(out.accepted, false);
    assert.deepEqual(out.verdict_problems, []);
    const rec = withTx((tx) => tx.ticket(900002));
    assert.equal(stageOf(rec), 'skipped');
    assert.equal(rec.triage_coords.skip_reason, 'duplicate');
    assert.equal(rec.triage_coords.duplicate_of, 900001);

    // malformed: skip WITHOUT evidence → self-check flags it in the result + log
    await seedInboxTicket(900003, '内部需求：无证据的跳过', '随手一提。');
    const bad = fakeRuntime(() => ({
        ...ACCEPT,
        verdict: 'skip',
        skip_reason: 'not_loongarch',
        evidence: [],
        rationale: '看着不像',
        criteria: {
            is_loongarch_bug: false,
            not_feature_or_rfc: true,
            has_reproduction_evidence: false,
        },
    }));
    const outBad = await triageIssue(fakeExec(bad), 900003);
    assert.equal(outBad.accepted, false);
    assert.ok(
        outBad.verdict_problems.some((p) => p.includes('无 evidence')),
        'evidence rule enforced',
    );
    assert.match(readIssueFile(900003, 'log.md') ?? '', /Verdict 自检告警/);
});

test('E2E recovery context: the recovery note rides the prompt (L10)', async () => {
    await seedInboxTicket(900004, '内部需求：恢复模式的分诊', '断电重来。');
    const runtime = fakeRuntime(() => ACCEPT);
    await triageIssue(fakeExec(runtime), 900004, {
        recovery: '上次运行在分诊中途被杀，检查 digest 后继续。',
    });
    assert.match(runtime.seen[0].prompt, /RECOVERY NOTE/);
    assert.match(runtime.seen[0].prompt, /断电重来|检查 digest/);
    const { prompt } = readSessionEvidence(900004, runtime.seen[0].childId);
    assert.equal(prompt.text, runtime.seen[0].prompt);
    assert.equal(prompt.path, 'pipeline/prompts/gate.md');
    assert.match(prompt.version, /^[a-f0-9]{64}$/);
});

after(() => {
    rmSync(HOME, { recursive: true, force: true });
});
