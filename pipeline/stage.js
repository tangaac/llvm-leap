// Stage derivation (design-v3 §5, step 2): stageOf is the ONLY definition of a
// ticket's stage. The stored `stage` field is GONE (schema v4) — a ticket's stage is
// derived from its facts: the latest TRANSITION event plus a couple of fields.
//
// Derivation rule (design grill Q3): scan the event log backwards for the latest
// transition event and look it up in the table below. Bookkeeping events ('update',
// 'upstream_activity', 'supersede_pending', 'rescue_requested', review-check stamps)
// never change what a ticket waits for, so the scan skips them — this keeps the
// sticky states (needs_human / skipped) alive under bookkeeping, which the old
// last-event lookup got wrong in three ways, all fixed here:
//   retriage_queued     → discovered (was: derived 'skipped' from the stale verdict)
//   rescue_requested    → stays needs_human (was: derived 'pr_open' via pr_number)
//   upstream_activity   → stays needs_human/skipped (was: derived 'pr_open')
// Unknown event types are skipped by the same rule, so new bookkeeping events added
// later cannot silently corrupt derivation.

// stage = what the ticket is waiting for (first row of design-v3 §5's table, in the
// step-2 vocabulary — renames land with the UI changes of step 3/4):
//   discovered | triaging | fixing | publishing | pr_open | revising
//   needs_human | fix_failed | triage_error | ready_observe | skipped | superseded
const TRANSITIONS = new Map(
    Object.entries({
        // terminal / superseded
        superseded_issue_closed: 'superseded',
        superseded_duplicate_pr: 'superseded',
        // waiting for the human
        auto_fix_exhausted: 'needs_human',
        auto_triage_exhausted: 'needs_human', // bounded gate retry spent (plan.js), 2026-11-28
        mr_closed_manually: 'needs_human',
        revision_noop: 'needs_human',
        rescue_failed: 'needs_human',
        publish_zero_diff: 'needs_human', // checker approved an empty diff — nothing to publish (2026-11-27)
        // rescue cycle (Q20-A)
        rescue_passed: 'publishing',
        rescue_started: 'fixing',
        // observe parking (L5)
        publish_observed: 'ready_observe',
        // gate cycle
        retriage_queued: 'discovered',
        triage_started: 'triaging',
        triage_skipped: 'skipped',
        triage_error: 'triage_error',
        triage_accepted: 'fixing',
        // MR cycle
        mr_created: 'pr_open',
        mr_adopted: 'pr_open',
        mr_merged: 'merged', // internal MR merged: the human files the upstream PR (terminal)
        revision_started: 'revising',
        revision_pushed: 'pr_open',
        revision_error: 'pr_open',
        revision_agent_failed: 'pr_open',
        revision_tests_failed: 'pr_open',
        mr_create_failed: 'publishing',
        // worker cycle
        fix_started: 'fixing',
        fix_finished: (rec) => (rec.last_fix ? 'publishing' : 'fix_failed'), // ambiguous event, last_fix disambiguates
        fix_error: 'fix_failed',
        worktree_error: 'fix_failed',
        discovered: 'discovered',
    }),
);

// Pure: derive the stage from the record's facts. Reads no stored stage.
export function stageOf(rec) {
    const events = rec.events ?? [];
    for (let i = events.length - 1; i >= 0; i--) {
        const row = TRANSITIONS.get(events[i]?.type);
        if (row !== undefined) return typeof row === 'function' ? row(rec) : row;
    }
    // No transition event (hand-built records): fall back to the triage verdict.
    if (rec.triage?.verdict === 'skip') return 'skipped';
    if (rec.triage?.verdict === 'accept') return 'fixing';
    return 'discovered';
}
