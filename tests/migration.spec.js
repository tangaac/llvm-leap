// tests/migration.spec.js — design-v3 schema migrations.
// step 1 (E1/E2): v1/v2 → composite-id tickets + work_type backfill.
// step 2: → v4 strips the stored `stage` field (stageOf is the only definition).
// The migration must be lossless (every legacy record survives under its composite
// id) and idempotent (current files pass through). Pure functions, no disk IO.
// 2026-11-27: loadState quarantine tests — a corrupt state file must be renamed
// aside and FAIL LOUDLY, never silently reset (the next save would otherwise
// overwrite the real state: every ticket forgotten, worktrees/MRs survive).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'

process.env.LLVM_PIPELINE_HOME = mkdtempSync(path.join(tmpdir(), 'lpi-mig-'))

const { migrateState, SCHEMA_VERSION, loadState, saveState } = await import('../pipeline/state.js')

test('SCHEMA_VERSION is 4 (design-v3 step 2)', () => {
  assert.equal(SCHEMA_VERSION, 4)
})

test('v2 issues dict re-keys to tickets by composite id, stages stripped', () => {
  const v2 = {
    schema_version: 2,
    issues: {
      '12345': { number: 12345, stage: 'pr_open', title: 'upstream', pr_number: 7 },
      '900001': { number: 900001, stage: 'discovered', title: 'internal', source: 'internal' },
    },
    history: [{ at: 't', type: 'poll_issues' }],
    stage_shadow: { at: 't', mismatch_count: 0, diffs: [] },
  }
  const v4 = migrateState(v2)
  assert.equal(v4.schema_version, 4)
  assert.deepEqual(Object.keys(v4.tickets).sort(), ['github-issue:12345', 'inbox:900001'])
  const up = v4.tickets['github-issue:12345']
  assert.equal(up.id, 'github-issue:12345')
  assert.equal(up.source, 'github-issue')
  assert.equal(up.number, 12345)
  assert.equal(up.stage, undefined) // v4: derived, never stored
  assert.equal(up.pr_number, 7) // payload survives verbatim
  assert.equal(up.work_type, 'fix_issue') // E2 backfill
  const inbox = v4.tickets['inbox:900001']
  assert.equal(inbox.source, 'inbox') // v2 'internal' maps to the inbox namespace
  assert.deepEqual(v4.history, v2.history) // history preserved
  assert.equal(v4.issues, undefined) // old dict gone
  assert.equal(v4.stage_shadow, undefined) // v2 scaffolding dropped
})

test('missing number falls back to the old dict key', () => {
  const v4 = migrateState({ schema_version: 1, issues: { '777': { stage: 'discovered' } } })
  assert.equal(v4.tickets['github-issue:777'].number, 777)
  assert.equal(v4.tickets['github-issue:777'].stage, undefined)
})

test('v3 files upgrade to v4: only the stored stage is stripped', () => {
  const v3 = {
    schema_version: 3,
    tickets: {
      'github-issue:1': { id: 'github-issue:1', number: 1, source: 'github-issue', work_type: 'fix_issue', stage: 'fixing', events: [{ type: 'fix_started' }] },
    },
    history: [],
  }
  const v4 = migrateState(v3)
  assert.equal(v4.schema_version, 4)
  const rec = v4.tickets['github-issue:1']
  assert.equal(rec.stage, undefined)
  assert.equal(rec.work_type, 'fix_issue') // untouched
  assert.equal(rec.events[0].type, 'fix_started') // facts untouched (stageOf derives 'fixing')
  assert.equal(v4.stage_shadow, undefined)
})

test('a file already on v4 passes through untouched (idempotent)', () => {
  const v4 = {
    schema_version: 4,
    tickets: { 'github-pr:5': { id: 'github-pr:5', number: 5, source: 'github-pr', work_type: 'review_pr', events: [{ type: 'discovered' }] } },
    history: [],
  }
  const out = migrateState(v4)
  assert.equal(out.schema_version, 4)
  assert.equal(out.tickets['github-pr:5'].work_type, 'review_pr') // E2 field rides along
  assert.equal(out.issues, undefined)
})

test('a newer schema is rejected loudly', () => {
  assert.throws(() => migrateState({ schema_version: SCHEMA_VERSION + 1, tickets: {} }), /newer than this plugin supports/)
})

test('legacy unknown versions migrate like v2', () => {
  const out = migrateState({ issues: { '9': { number: 9, stage: 'skipped' } } }) // no schema_version at all
  assert.equal(out.tickets['github-issue:9'].stage, undefined)
  assert.equal(out.tickets['github-issue:9'].events, undefined) // legacy record kept verbatim apart from stamps
})

test('migration backfills work_type=fix_issue on legacy records (E2)', () => {
  const out = migrateState({ schema_version: 2, issues: { '1': { number: 1, stage: 'fixing' } } })
  assert.equal(out.tickets['github-issue:1'].work_type, 'fix_issue')
})

// --- loadState disk behavior (2026-11-27) -------------------------------------

test('loadState: missing file → fresh state (first run)', () => {
  assert.deepEqual(loadState(), { schema_version: 4, version: 1, tickets: {}, history: [] })
})

test('loadState: a corrupt file is QUARANTINED and throws, never silently reset', async () => {
  saveState({ schema_version: 4, version: 1, tickets: { 'github-issue:1': { id: 'github-issue:1', number: 1 } }, history: [] })
  const file = path.join(process.env.LLVM_PIPELINE_HOME, 'pipeline-state.json')
  const { writeFileSync } = await import('node:fs')
  writeFileSync(file, '{ this is not json')
  assert.throws(() => loadState(), /corrupt.*quarantined/i)
  // the original file is renamed aside, not deleted/overwritten
  const entries = readdirSync(process.env.LLVM_PIPELINE_HOME).filter(n => n.startsWith('pipeline-state.json.corrupt-'))
  assert.equal(entries.length, 1, 'exactly one quarantine copy exists')
  assert.ok(readFileSync(path.join(process.env.LLVM_PIPELINE_HOME, entries[0]), 'utf8').includes('this is not json'), 'the corrupt bytes survive for inspection')
  assert.equal(existsSync(file), false, 'the live file is gone (renamed), so no silent-reset save can clobber it')
  // a fresh loadState now sees no file → fresh state (and the quarantine copy stays)
  assert.deepEqual(loadState().tickets, {})
})
