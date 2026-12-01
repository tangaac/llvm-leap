// tests/tick.spec.js — the tick driver's two rules (design-v4, 2026-11-25):
//   1. a paused pipeline does nothing;
//   2. draining NOTIFICATIONS is housekeeping and must NOT consume the tick's
//      single business step (a recurring/stale notify used to starve the
//      pipeline), while draining real work (push / MR) does end the tick.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.LLVM_PIPELINE_HOME = mkdtempSync(path.join(tmpdir(), 'llvm-tick-'));

const { tick } = await import('../pipeline/tick.js');

const cfg = { paused: false };

// The tick reads the real pending-effect count, so the queue seam is the
// effects file: enqueue one row to make the tick see "something pending".
const effects = await import('../pipeline/effects.js');
effects.setStorePath(path.join(process.env.LLVM_PIPELINE_HOME, 'effects.json'));
effects.enqueue('notify', 1, { subject: 'x', body: 'y' });

test('a paused pipeline does nothing at all', async () => {
    const out = await tick(
        {},
        {
            config: { paused: true },
            drain: async () => ({ drained: 0, kinds: [] }),
            run: async () => ({ action: 'never' }),
        },
    );
    assert.equal(out.action, 'paused');
});

test('draining only notifications is housekeeping: the business step still runs', async () => {
    let ran = null;
    const out = await tick(
        {},
        {
            config: cfg,
            drain: async () => ({
                drained: 1,
                ok: 1,
                failed: 0,
                deferred: 0,
                dead: 0,
                kinds: ['notify'],
            }),
            run: async (_exec, next) => {
                ran = next;
                return { action: next.action, issue_number: next.issue_number };
            },
            plan: {
                config: {
                    ...cfg,
                    gitlabConfigured: true,
                    issuePollMinutes: 360,
                    reviewPollMinutes: 15,
                    maxAutoFixRounds: 2,
                },
                // the planner's own queue view: nothing pending, so it plans a real step
                effectsQueue: { pending: () => 0, dead: () => 0 },
            },
        },
    );
    assert.ok(ran, 'the business step ran (the drain did not consume it)');
    assert.equal(out.action, ran.action); // the tick reports the step…
    assert.notEqual(out.action, 'drained_effects'); // …not the housekeeping
    assert.equal(out.drained_effects.drained, 1); // the housekeeping is reported alongside
    assert.equal(out.drained_effects.kinds[0], 'notify');
});

test('notify + notify_im together are STILL housekeeping (2026-11-27 live find)', async () => {
    // notify.js enqueues one mail row AND one IM row per notification; the old
    // `every(k => k === 'notify')` check treated ['notify','notify_im'] as real
    // work — the 18:02 tick drained 2 notification rows and skipped process_review
    // while a fresh review_nudge was pending.
    let ran = null;
    const out = await tick(
        {},
        {
            config: cfg,
            drain: async () => ({
                drained: 2,
                ok: 2,
                failed: 0,
                deferred: 0,
                dead: 0,
                kinds: ['notify', 'notify_im'],
            }),
            run: async (_exec, next) => {
                ran = next;
                return { action: next.action, issue_number: next.issue_number };
            },
            plan: {
                config: {
                    ...cfg,
                    gitlabConfigured: true,
                    issuePollMinutes: 360,
                    reviewPollMinutes: 15,
                    maxAutoFixRounds: 2,
                },
                effectsQueue: { pending: () => 0, dead: () => 0 },
            },
        },
    );
    assert.ok(ran, 'the business step must run after an all-notification drain');
    assert.notEqual(out.action, 'drained_effects');
});

test('draining real work ends the tick (that work IS the step)', async () => {
    let ran = false;
    const out = await tick(
        {},
        {
            config: cfg,
            drain: async () => ({
                drained: 1,
                ok: 1,
                failed: 0,
                deferred: 0,
                dead: 0,
                kinds: ['push_branch'],
            }),
            run: async () => {
                ran = true;
                return { action: 'should_not_run' };
            },
        },
    );
    assert.equal(out.action, 'drained_effects');
    assert.equal(ran, false);
});

test('rows only in BACKOFF do not eat the business step (2026-11-27)', async () => {
    // push the real queue's pending row into the future so pending==scheduled (nothing due)
    const { readFileSync, writeFileSync } = await import('node:fs');
    const file = path.join(process.env.LLVM_PIPELINE_HOME, 'effects.json');
    const q = JSON.parse(readFileSync(file, 'utf8'));
    const future = new Date(Date.now() + 3600_000).toISOString();
    for (const r of q.rows) r.due_at = future;
    writeFileSync(file, JSON.stringify(q, null, 2) + '\n');

    let ran = null;
    let drained = false;
    const out = await tick(
        {},
        {
            config: cfg,
            drain: async () => {
                drained = true;
                return { drained: 0, ok: 0, failed: 0, deferred: 0, dead: 0, kinds: [] };
            },
            run: async (_exec, next) => {
                ran = next;
                return { action: next.action, issue_number: next.issue_number };
            },
            plan: {
                config: {
                    ...cfg,
                    gitlabConfigured: true,
                    issuePollMinutes: 360,
                    reviewPollMinutes: 15,
                    maxAutoFixRounds: 2,
                },
                effectsQueue: { pending: () => 1, scheduled: () => 1, dead: () => 0 },
            },
        },
    );
    assert.equal(drained, false, 'no due rows → the drain does not run at all');
    assert.ok(ran, 'the business step still runs (a backoff row must not starve the pipeline)');
    assert.notEqual(out.action, 'drained_effects');
    assert.equal(out.drained_effects, undefined);
});

test('a tick parks an exhausted ticket through the engine exactly once', async () => {
    const { withTx } = await import('../pipeline/engine.js');
    const { loadState } = await import('../pipeline/state.js');
    const { stageOf } = await import('../pipeline/stage.js');
    withTx((tx) => {
        tx.discovered(
            { source: 'github-issue', key: 47, work_type: 'fix_issue' },
            { title: 'Exhausted' },
        );
        tx.step(47, { fix_rounds: 2, event: { type: 'fix_finished' } });
    });
    const options = {
        config: cfg,
        plan: { config: { ...cfg, maxAutoFixRounds: 2 }, gitlabConfigured: true },
        drain: async () => ({ kinds: ['notify', 'notify_im'] }),
    };
    const result = await tick({}, options);
    assert.equal(result.parked, true);
    const ticket = loadState().tickets['github-issue:47'];
    assert.equal(stageOf(ticket), 'needs_human');
    assert.ok(ticket.notified.includes('needs_human'));
    await tick({}, options);
    const after = loadState().tickets['github-issue:47'];
    assert.equal(after.events.filter((e) => e.type === 'auto_fix_exhausted').length, 1);
});
