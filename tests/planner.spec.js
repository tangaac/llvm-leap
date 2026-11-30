// tests/planner.spec.js — computeNextAction decision table with injected state /
// config / effects / lock (the L11 test seam). No pipeline files are touched.
// v3 (design-v3 E1): state uses the `tickets` dict keyed by composite id.
// v4 (design-v3 step 2): records carry FACTS (events), not a stored stage — the
// fixture helper translates a stage label into its transition events.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planNext } from '../pipeline/plan.js'
import { stageOf } from '../pipeline/stage.js'

const NOW = Date.now()
const iso = ms => new Date(ms).toISOString()

const baseCfg = {
  paused: false, gitlabProject: 'p', gitlabUrl: 'u',
  maxAutoFixRounds: 2, reviewPollMinutes: 15, issuePollMinutes: 360,
  recoveryStaleMinutes: 30, publishMode: 'auto',
}
const opts = (over = {}) => ({
  config: { ...baseCfg, ...(over.config ?? {}) },
  gitlabConfigured: over.gitlabConfigured ?? true,
  effectsQueue: over.effectsQueue ?? { pending: () => 0, dead: () => 0 },
  locked: over.locked ?? false,
  save: over.save ?? (() => {}),
})
// The fact vocabulary each stage label translates to (mirrors pipeline/stage.js).
const STAGE_EVENTS = {
  discovered: [{ type: 'discovered' }],
  triaging: [{ type: 'triage_started' }],
  fixing: [{ type: 'triage_accepted' }, { type: 'fix_started' }],
  publishing: [{ type: 'fix_finished' }], // + last_fix set below
  pr_open: [{ type: 'mr_created' }],
  revising: [{ type: 'mr_created' }, { type: 'revision_started' }],
  needs_human: [{ type: 'auto_fix_exhausted' }],
  fix_failed: [{ type: 'fix_finished' }], // no last_fix → failure side
  ready_observe: [{ type: 'publish_observed' }],
}
const rec = (stage, extra = {}) => {
  const number = extra.number ?? 1
  const source = extra.source ?? (number >= 900000 ? 'inbox' : 'github-issue')
  return {
    id: `${source}:${number}`, number, source, work_type: 'fix_issue', title: 't',
    created_at: iso(NOW - 7200_000), updated_at: iso(NOW - 3600_000),
    ...(stage === 'publishing' ? { last_fix: { worker: { summary: 's' }, review: {} } } : {}),
    events: structuredClone(STAGE_EVENTS[stage] ?? []), ...extra,
  }
}
const stateOf = (...issues) => ({ tickets: Object.fromEntries(issues.map(i => [i.id, i])), history: [] })

test('paused wins over everything (L4)', () => {
  const o = opts({ config: { paused: true } })
  assert.equal(planNext(stateOf(rec('fixing')), o).action, 'paused')
})

test('a held lock answers busy, not a step (L2)', () => {
  assert.equal(planNext(stateOf(rec('fixing')), opts({ locked: true })).action, 'busy')
})

test('unconfigured GitLab gates everything except polling', () => {
  assert.equal(planNext(stateOf(), opts({ gitlabConfigured: false })).action, 'configure_gitlab')
})

test('pending effects drain first', () => {
  const o = opts({ effectsQueue: { pending: () => 2, dead: () => 0 } })
  const a = planNext(stateOf(rec('discovered')), o)
  assert.equal(a.action, 'drain_effects')
  assert.equal(a.pending, 2)
})

test('pending DUE effects drain first; backoff-only rows do not (2026-11-27)', () => {
  const due = opts({ effectsQueue: { pending: () => 2, scheduled: () => 0, dead: () => 0 } })
  const a = planNext(stateOf(rec('discovered')), due)
  assert.equal(a.action, 'drain_effects')
  assert.equal(a.pending, 2)

  // rows all in backoff (scheduled == pending): nothing actionable — plan a real
  // step instead of burning the tick on an empty drain
  const backoff = opts({ effectsQueue: { pending: () => 2, scheduled: () => 2, dead: () => 0 } })
  assert.equal(planNext(stateOf(rec('discovered')), backoff).action, 'triage_issue')
})

test('rescue request jumps the queue (Q20-A)', () => {
  const s = stateOf(rec('fixing'), rec('needs_human', { number: 2, resume_requested: true }))
  const a = planNext(s, opts())
  assert.equal(a.action, 'resume_issue')
  assert.equal(a.issue_number, 2)
})

test('an interrupted rescue resumes the rescue gate, not the fix worker (2026-11-27)', () => {
  // crash after rescue_started: last transition is rescue_started → stage derives
  // 'fixing', but the next step must be resume_issue (the old table returned
  // fix_issue here, silently converting the human's rescue into an auto-fix)
  const stuck = rec('fixing', {
    number: 4,
    events: [
      { type: 'discovered', at: iso(NOW - 7200_000) },
      { type: 'triage_accepted', at: iso(NOW - 3600_000) },
      { type: 'fix_started', at: iso(NOW - 3500_000) },
      { type: 'fix_finished', at: iso(NOW - 3000_000) },
      { type: 'auto_fix_exhausted', at: iso(NOW - 2400_000) },
      { type: 'rescue_requested', at: iso(NOW - 1200_000) },
      { type: 'rescue_started', at: iso(NOW - 1100_000) },
    ],
  })
  const a = planNext(stateOf(stuck), opts())
  assert.equal(a.action, 'resume_issue')
  assert.equal(a.issue_number, 4)

  // once the gate reported (rescue_failed → needs_human), the ticket parks: the
  // table returns to idle (needs_human is only picked up again via resume_requested)
  const reported = rec('needs_human', { number: 4, events: [...stuck.events, { type: 'rescue_failed', at: iso(NOW - 600_000) }] })
  assert.equal(planNext(stateOf(reported), opts()).action, 'idle')
})

test('active stage maps to its step', () => {
  for (const [stage, action] of [
    ['triaging', 'triage_issue'], ['fixing', 'fix_issue'],
    ['publishing', 'publish_pr'], ['revising', 'process_review'],
  ]) {
    assert.equal(planNext(stateOf(rec(stage)), opts()).action, action)
  }
})

test('stale *_started event sets the recovery note (L10)', () => {
  const stale = rec('fixing', { events: [{ type: 'fix_started', at: iso(NOW - 90 * 60_000) }] })
  const a = planNext(stateOf(stale), opts())
  assert.equal(a.action, 'fix_issue')
  assert.equal(a.recovery, true)
  assert.match(a.instructions, /RECOVERY/)

  const fresh = rec('fixing', { events: [{ type: 'fix_started', at: iso(NOW - 60_000) }] })
  assert.equal(planNext(stateOf(fresh), opts()).recovery, false)

  // A *_finished latest event is never stale, regardless of age.
  const done = rec('fixing', { events: [{ type: 'triage_accepted', at: iso(NOW - 90 * 60_000) }] })
  assert.equal(planNext(stateOf(done), opts()).recovery, false)
})

test('fix_failed retries under the round cap, then parks (Q11)', () => {
  const retry = planNext(stateOf(rec('fix_failed', { fix_rounds: 1 })), opts())
  assert.equal(retry.action, 'fix_issue')

  let saved = null
  const park = planNext(
    stateOf(rec('fix_failed', { number: 3, fix_rounds: 2, notified: ['needs_human'] })),
    opts({ save: s => { saved = s } }),
  )
  assert.equal(park.action, 'needs_human')
  assert.equal(park.issue_number, 3)
  assert.equal(stageOf(saved.tickets['github-issue:3']), 'needs_human') // derived from the parked fact
  assert.equal(saved.tickets['github-issue:3'].stage, undefined) // no stored stage since v4
  assert.ok(saved.tickets['github-issue:3'].notified.includes('needs_human')) // one-shot mail marker rides the same save
})

test('review poll fires only when due', () => {
  const due = planNext(stateOf(rec('pr_open', { pr_number: 9, last_review_check: iso(NOW - 3600_000) })), opts())
  assert.equal(due.action, 'process_review')
  const fresh = planNext(stateOf(rec('pr_open', { pr_number: 9, last_review_check: iso(NOW - 60_000) })), opts())
  assert.equal(fresh.action, 'idle')
})

test('ready_observe publishes when mode flipped to auto (L5)', () => {
  const obs = rec('ready_observe', { number: 4 })
  assert.equal(planNext(stateOf(obs), opts()).action, 'publish_pr')
  const o = opts({ config: { publishMode: 'observe' } })
  assert.equal(planNext(stateOf(obs), o).action, 'idle')
})

test('discovered issues admitted oldest-first (Q10)', () => {
  const s = stateOf(
    rec('discovered', { number: 11, created_at: iso(NOW - 1000) }),
    rec('discovered', { number: 10, created_at: iso(NOW - 2000) }),
  )
  const a = planNext(s, opts())
  assert.equal(a.action, 'triage_issue')
  assert.equal(a.issue_number, 10)
})

test('empty state idles', () => {
  assert.equal(planNext(stateOf(), opts()).action, 'idle')
})

// --- design-v3 step 3: preview + recovery_note ------------------------------------

test('preview: true never parks (panel / next_action stay read-only)', () => {
  let saved = null
  const exhausted = rec('fix_failed', { number: 5, fix_rounds: 2 })
  const a = planNext(stateOf(exhausted), { ...opts(), preview: true, save: s => { saved = s } })
  assert.equal(a.action, 'needs_human')
  assert.equal(a.parked, false) // reported, not performed
  assert.equal(saved, null)     // zero mutation
  assert.equal(stageOf(stateOf(exhausted).tickets['github-issue:5']), 'fix_failed') // ticket untouched
})

test('non-preview park persists through the injected save (tick behavior)', () => {
  let saved = null
  const exhausted = rec('fix_failed', { number: 5, fix_rounds: 2 })
  const a = planNext(stateOf(exhausted), { ...opts(), save: s => { saved = s } })
  assert.equal(a.action, 'needs_human')
  assert.equal(a.parked, true)
  assert.equal(stageOf(saved.tickets['github-issue:5']), 'needs_human')
})

test('stale fixing returns a structured recovery_note (L10, reaches the agent now)', () => {
  const stale = rec('fixing', { events: [{ type: 'fix_started', at: iso(NOW - 90 * 60_000) }] })
  const a = planNext(stateOf(stale), opts())
  assert.equal(a.action, 'fix_issue')
  assert.equal(a.recovery, true)
  assert.match(a.recovery_note, /RECOVERY/)
  assert.match(a.recovery_note, /sessions/) // points the agent at its own archives
  const fresh = planNext(stateOf(rec('fixing', { events: [{ type: 'fix_started', at: iso(NOW - 60_000) }] })), opts())
  assert.equal(fresh.recovery_note, null)
})
