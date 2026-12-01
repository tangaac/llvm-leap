// tests/stage.spec.js — stageOf row-by-row (design-v3 step 2: the stage table is the
// pipeline's spine, so each row of it gets an explicit case). Also locks in the three
// derivation bugs the last-event lookup had (design grill Q3): retriage_queued,
// rescue_requested and upstream_activity must not corrupt sticky states.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stageOf } from '../pipeline/stage.js';

const ev = (type, extra = {}) => ({
    id: 'github-issue:1',
    number: 1,
    created_at: '2026-11-25T00:00:00Z',
    updated_at: '2026-11-25T00:00:00Z',
    events: [{ type, at: '2026-11-25T00:00:00Z' }],
    ...extra,
});
// append an event to an existing record's log
const then = (rec, type) => ({
    ...rec,
    events: [...rec.events, { type, at: '2026-11-25T01:00:00Z' }],
});

test('empty record derives discovered', () => {
    assert.equal(stageOf({ events: [] }), 'discovered');
});

test('gate rows', () => {
    assert.equal(stageOf(ev('triage_started')), 'triaging');
    assert.equal(stageOf(ev('triage_accepted')), 'fixing');
    assert.equal(stageOf(ev('triage_skipped')), 'skipped');
    assert.equal(stageOf({ events: [], triage: { verdict: 'skip' } }), 'skipped');
    assert.equal(stageOf({ events: [], triage: { verdict: 'accept' } }), 'fixing');
    assert.equal(stageOf(ev('triage_error')), 'triage_error');
    assert.equal(stageOf(ev('retriage_queued')), 'discovered'); // L7: re-queued skipped issue
});

test('worker rows: fix_finished is ambiguous, last_fix disambiguates', () => {
    assert.equal(stageOf(ev('fix_started')), 'fixing');
    assert.equal(stageOf(ev('fix_finished')), 'fix_failed');
    assert.equal(
        stageOf(ev('fix_finished', { last_fix: { worker: { summary: 's' }, review: {} } })),
        'publishing',
    );
    assert.equal(stageOf(ev('fix_error')), 'fix_failed');
    assert.equal(stageOf(ev('worktree_error')), 'fix_failed');
});

test('MR cycle rows', () => {
    assert.equal(stageOf(ev('mr_created', { pr_number: 5 })), 'pr_open');
    assert.equal(stageOf(ev('mr_adopted', { pr_number: 5 })), 'pr_open');
    assert.equal(stageOf(ev('revision_started', { pr_number: 5 })), 'revising');
    assert.equal(stageOf(ev('revision_pushed', { pr_number: 5 })), 'pr_open');
    assert.equal(stageOf(ev('revision_tests_failed', { pr_number: 5 })), 'pr_open');
    assert.equal(stageOf(ev('revision_error', { pr_number: 5 })), 'pr_open');
    assert.equal(stageOf(ev('revision_agent_failed', { pr_number: 5 })), 'pr_open');
    assert.equal(stageOf(ev('mr_create_failed')), 'publishing');
    // A neutral bookkeeping event on top of an MR record stays pr_open (scan past it).
    assert.equal(stageOf(then(ev('mr_created', { pr_number: 7 }), 'update')), 'pr_open');
});

test('needs_human rows', () => {
    assert.equal(stageOf(ev('revision_noop')), 'needs_human');
    assert.equal(stageOf(ev('mr_closed_manually', { pr_number: 5 })), 'needs_human');
    assert.equal(stageOf(ev('auto_fix_exhausted')), 'needs_human');
    assert.equal(stageOf(ev('rescue_failed')), 'needs_human');
});

test('rescue rows', () => {
    assert.equal(stageOf(ev('rescue_started')), 'fixing');
    assert.equal(stageOf(ev('rescue_passed')), 'publishing');
});

test('superseded wins regardless of position (latest recognized event)', () => {
    assert.equal(stageOf(ev('superseded_issue_closed', { pr_number: 5 })), 'superseded');
    assert.equal(stageOf(ev('superseded_duplicate_pr')), 'superseded');
    assert.equal(
        stageOf(then(ev('mr_created', { pr_number: 5 }), 'superseded_duplicate_pr')),
        'superseded',
    );
});

test('ready_observe row (L5)', () => {
    assert.equal(stageOf(ev('publish_observed')), 'ready_observe');
});

test('latest event wins in multi-event records', () => {
    let rec = ev('triage_started');
    rec = then(rec, 'triage_accepted');
    rec = then(rec, 'fix_started');
    assert.equal(stageOf(rec), 'fixing');
    rec = then(rec, 'fix_finished');
    assert.equal(stageOf(rec), 'fix_failed');
});

// --- The three derivation bugs fixed in design-v3 step 2 (design grill Q3) -------

test('BUGFIX: retriage_queued derives discovered, not skipped (L7)', () => {
    const skipped = ev('triage_skipped', {
        triage: { verdict: 'skip', criteria: {}, rationale: 'r' },
    });
    // Old last-event lookup returned 'skipped' here and the issue never re-queued.
    assert.equal(stageOf(then(skipped, 'retriage_queued')), 'discovered');
});

test('BUGFIX: rescue_requested keeps needs_human sticky (Q20-A)', () => {
    const parked = ev('revision_noop', { pr_number: 9 });
    assert.equal(stageOf(then(parked, 'rescue_requested')), 'needs_human');
    // And the rescue handoff moves it on from there.
    assert.equal(stageOf(then(then(parked, 'rescue_requested'), 'rescue_started')), 'fixing');
});

test('BUGFIX: bookkeeping never unwrites sticky states', () => {
    const parked = ev('auto_fix_exhausted');
    assert.equal(stageOf(then(parked, 'upstream_activity')), 'needs_human'); // L7 comments folded in
    assert.equal(stageOf(then(parked, 'update')), 'needs_human'); // review-check style stamps
    const skipped = ev('triage_skipped', { triage: { verdict: 'skip' } });
    assert.equal(stageOf(then(skipped, 'upstream_activity')), 'skipped');
});

test('supersede_pending bookkeeping does not mask the MR state', () => {
    const mr = ev('mr_created', { pr_number: 5 });
    assert.equal(stageOf(then(mr, 'supersede_pending')), 'pr_open');
});

test('publish_zero_diff parks a zero-diff publish for the human (2026-11-27)', () => {
    assert.equal(stageOf(ev('publish_zero_diff')), 'needs_human');
});
