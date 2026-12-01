// tests/revision-resume.spec.js — dsbot-lessons §1.8 (重启对账不留僵尸任务):
// a revision round started but never reported (host restart mid-model-call) used
// to strand the ticket in `revising` forever, and since planNext always returns
// the active ticket first, it blocked EVERY later step (triage starved).
// interruptedRevision() is the pure resume-decision seam of the fix.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-revres-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { interruptedRevision, resumeWindowStart } = await import('../pipeline/tools.js');
const { applyCommand } = await import('../pipeline/engine.js');
const { stageOf } = await import('../pipeline/stage.js');

const mkState = () => ({ tickets: {}, history: [] });
const seedFixing = (state, n) => {
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: n },
        { title: 't', url: 'u' },
    );
    applyCommand(state, 'gateDecided', rec.id, {
        verdict: { verdict: 'accept' },
        criteria: { a: true },
        rationale: 'ok',
        accepted: true,
    });
    applyCommand(state, 'workerReported', rec.id, {
        round: 1,
        status: 'completed',
        result: { status: 'completed', tests_passed: true, summary: 's' },
        ok: true,
        branch: 'ai/x',
        worktree: '/wt',
    });
    applyCommand(state, 'mrCreated', rec.id, { iid: 7, url: 'http://mr/7' });
    return rec;
};

test('interrupted revision: started-but-unreported round is detected with the SAME round number', () => {
    const state = mkState();
    const rec = seedFixing(state, 100);
    applyCommand(state, 'revisionStarted', rec.id, { round: 1, comments: 2 });
    assert.equal(stageOf(rec), 'revising');
    const pending = interruptedRevision(rec);
    assert.equal(
        pending.round,
        1,
        'an interrupted attempt must not burn a round (same rule as nextFixRound)',
    );
    assert.equal(
        pending.startedAt,
        rec.events[rec.events.length - 1].at,
        'resume re-fetches comments from just before this timestamp',
    );
});

test('a later revision_started (round 2) after a pushed round 1 resumes as round 2', () => {
    const state = mkState();
    const rec = seedFixing(state, 101);
    applyCommand(state, 'revisionStarted', rec.id, { round: 1, comments: 1 });
    applyCommand(state, 'revisionReported', rec.id, {
        round: 1,
        result: { status: 'completed', tests_passed: true },
    });
    assert.equal(rec.revision_rounds, 1);
    assert.ok(
        !rec.revision_comments,
        'a reported round clears the stored comments (null = field deleted per engine convention)',
    );
    applyCommand(state, 'revisionStarted', rec.id, { round: 2, comments: 1, notes: [{ id: 5 }] });
    assert.equal(interruptedRevision(rec).round, 2);
    assert.deepEqual(
        interruptedRevision(rec).comments,
        [{ id: 5 }],
        'stored comments resume without archaeology',
    );
});

test('round without stored comments: archaeology skips the same-run stamp', () => {
    // mirrors #244168: stamp (02:30:21, same run) → revision_started (02:30:54) →
    // the trigger comments were consumed from the PREVIOUS stamp (11-25 14:35)
    const rec = {
        events: [
            { type: 'update', at: '2026-11-25T14:35:16.404Z', detail: 'last_review_check' },
            { type: 'update', at: '2026-11-26T02:30:21.957Z', detail: 'last_review_check' },
            { type: 'revision_started', at: '2026-11-26T02:30:54.197Z', detail: 1 },
        ],
    };
    assert.equal(interruptedRevision(rec).comments, null);
    assert.equal(
        resumeWindowStart(rec),
        '2026-11-25T14:35:15.404Z',
        'skip the same-run stamp (< 3min before start), take the previous one minus 1s',
    );
    assert.equal(
        resumeWindowStart({
            events: [{ type: 'revision_started', at: '2026-11-26T02:30:54.197Z' }],
        }),
        null,
    );
});

test('synthetic/corrupt start record: engine always stamps events, so it is still resumable', () => {
    const state = mkState();
    const orphan = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 103 },
        { title: 't', url: 'u' },
    );
    applyCommand(state, 'gateDecided', orphan.id, {
        verdict: { verdict: 'accept' },
        criteria: {},
        rationale: '',
        accepted: true,
    });
    applyCommand(state, 'step', orphan.id, { event: { type: 'revision_started' } });
    assert.equal(stageOf(state.tickets[orphan.id]), 'revising');
    const pending = interruptedRevision(state.tickets[orphan.id]);
    assert.equal(pending.round, 1);
    assert.ok(
        pending.startedAt,
        'engine tx.step always stamps at — the null branch is pure defense; 0 re-fetched notes is the runtime park path',
    );
});

test('revision_noop parks at needs_human (the unrecoverable path unblocks the pipeline)', () => {
    const state = mkState();
    const rec = seedFixing(state, 104);
    applyCommand(state, 'revisionStarted', rec.id, { round: 1, comments: 1 });
    applyCommand(state, 'revisionReported', rec.id, {
        round: 1,
        result: { status: 'no_substantive_change' },
    });
    assert.equal(
        stageOf(rec),
        'needs_human',
        'needs_human is NOT in the active list → planNext moves on to triage',
    );
});

test('isDirty mirrors git porcelain status (the resume commit guard)', async () => {
    const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
    const { execFileSync } = await import('node:child_process');
    const dir = mkdtempSync(path.join(tmpdir(), 'lpi-dirty-'));
    try {
        const g = (args) => execFileSync('git', args, { cwd: dir });
        g(['init', '-q']);
        g(['config', 'user.email', 't@t']);
        g(['config', 'user.name', 't']);
        writeFileSync(path.join(dir, 'a.txt'), 'x');
        const { isDirty } = await import('../pipeline/git.js');
        assert.equal(isDirty(dir), true, 'untracked file counts as dirty');
        g(['add', '-A']);
        g(['commit', '-qm', 'a']);
        assert.equal(isDirty(dir), false, 'clean after commit');
        writeFileSync(path.join(dir, 'a.txt'), 'y\n');
        assert.equal(isDirty(dir), true, 'modified file counts as dirty');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

after(() => {
    rmSync(HOME, { recursive: true, force: true });
});
