// tests/upstream-package.spec.js — the last_fix shape chain (2026-11-27 fix):
// engine.workerReported stored { analysis, implementation } — keys that never
// existed on fixIssue's actual result ({ status, worker, review }). Every
// consumer read undefined: publishPr passed worker=undefined into the upstream
// package (commit message fell back to the title; PR body lost root cause /
// changes / lit evidence), and the revise-mode context carried an empty last_fix.
// This spec locks the chain: fixIssue-shaped result → engine → package renderer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-pkg-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { applyCommand } = await import('../pipeline/engine.js');
const { upstreamPrBody, commitMessage, readUpstreamPackage, writeUpstreamPackage } =
    await import('../pipeline/upstream-package.js');

// Exactly the success result fixIssue builds (tools.js) when worker + checker both pass.
const RESULT = {
    status: 'ready_for_pr',
    worker: {
        status: 'completed',
        tests_passed: true,
        summary: 'Fix VA_arg lowering for i128 to keep the ABI stack layout',
        root_cause_hypothesis: 'the stack offset for variadic args ignored the 16-byte alignment',
        changed_files: ['llvm/lib/Target/LoongArch/LoongArchISelLowering.cpp'],
        lit_command: 'ninja -C /b/issue-7 check-llvm-codegen-loongarch',
        lit_output_tail: 'testing: 3 tests passed',
        test_notes: '',
    },
    review: { verdict: 'approve', summary: 'lgtm, minimal diff', findings: [] },
};

test('workerReported archives worker + review + commit_message (no phantom keys)', () => {
    const state = { tickets: {}, history: [] };
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 7 },
        { title: 'ABI broken' },
    );
    applyCommand(state, 'workerReported', rec.id, {
        round: 1,
        status: RESULT.status,
        result: RESULT,
        ok: true,
        branch: 'ai/llvm-issue-7',
        worktree: '/wt',
        commitMessage: '[LoongArch] Fix VA_arg lowering',
    });
    const last = state.tickets['github-issue:7'].last_fix;
    assert.equal(last.worker.summary, RESULT.worker.summary);
    assert.equal(last.worker.root_cause_hypothesis, RESULT.worker.root_cause_hypothesis);
    assert.equal(last.worker.lit_command, RESULT.worker.lit_command);
    assert.equal(last.worker.tests_passed, true);
    assert.deepEqual(last.review, RESULT.review);
    assert.equal(last.commit_message, '[LoongArch] Fix VA_arg lowering');
    assert.equal('analysis' in last, false, 'the dead analysis key is gone');
    assert.equal('implementation' in last, false, 'the dead implementation key is gone');
});

test('the archived last_fix feeds a substantive upstream PR body and commit message', () => {
    const state = { tickets: {}, history: [] };
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 7 },
        { title: 'ABI broken' },
    );
    applyCommand(state, 'workerReported', rec.id, {
        round: 1,
        status: RESULT.status,
        result: RESULT,
        ok: true,
        branch: 'ai/llvm-issue-7',
        worktree: '/wt',
        commitMessage: '[LoongArch] Fix VA_arg lowering',
    });
    const last = state.tickets['github-issue:7'].last_fix;
    // publishPr's exact call: worker: last.worker, review: last.review
    assert.equal(
        commitMessage({ issue: { number: 7, title: 'ABI broken' }, worker: last.worker }),
        '[LoongArch] Fix VA_arg lowering for i128 to keep the ABI stack layout',
    );
    const body = upstreamPrBody({
        issue: { number: 7, title: 'ABI broken' },
        worker: last.worker,
        review: last.review,
    });
    assert.match(body, /## Motivation/, 'PR body has its sections');
    assert.match(
        body,
        /variadic args ignored the 16-byte alignment/,
        'root cause reaches the motivation',
    );
    assert.match(body, /Fix VA_arg lowering for i128/, 'worker summary reaches the changes');
    assert.match(body, /check-llvm-codegen-loongarch/, 'the lit command is the testing evidence');
    assert.match(body, /Independent AI review: lgtm/, 'the checker verdict rides along');
});

test('writeUpstreamPackage persists what publishPr reads back (round trip)', () => {
    const state = { tickets: {}, history: [] };
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 8 },
        { title: 't' },
    );
    applyCommand(state, 'workerReported', rec.id, {
        round: 1,
        status: RESULT.status,
        result: RESULT,
        ok: true,
        branch: 'ai/llvm-issue-8',
        worktree: '/wt',
        commitMessage: '[LoongArch] x',
    });
    const last = state.tickets['github-issue:8'].last_fix;
    writeUpstreamPackage({
        issue: { number: 8, title: 't' },
        worker: last.worker,
        review: last.review,
    });
    const pkg = readUpstreamPackage(8);
    // writeUpstreamPackage computes its own commit message from the worker summary;
    // publishPr's git commit uses last_fix.commit_message first (stored above).
    assert.equal(
        pkg.commitMessage,
        '[LoongArch] Fix VA_arg lowering for i128 to keep the ABI stack layout',
    );
    assert.match(pkg.prBody, /## Motivation/);
});

process.on('exit', () => {
    try {
        rmSync(HOME, { recursive: true, force: true });
    } catch {}
});
