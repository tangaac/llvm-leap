// pipeline-state.json persistence primitives (design-v3 §4): load/save with atomic
// rename + schema migration + the per-issue artifact directory IO.
//
// Ownership rule (design-v3 step 1): pipeline/engine.js is the ONLY caller of
// loadState/saveState for business transitions. Tools, the UI API and the planner
// never patch state directly — they go through engine commands. This file stays a
// dumb primitive layer: it knows the file format, not the state machine.
//
// v3 (design-v3 §7 E1/E2): the ticket dict is `tickets`, keyed by composite id
// `source:key` (`github-issue:12345`, `inbox:900001`) so GitHub issues, GitHub PRs
// and internal GitLab issues can never collide on a bare number. Every record keeps
// its display `number`; `work_type` (`fix_issue` | `review_pr`, E2) is set at
// discovery. v1/v2 files (issues keyed by bare number) migrate on load.
// v4 (design-v3 step 2): the stored `stage` field is GONE — stageOf(rec) in stage.js
// is the only stage definition; migration strips it from every record.
import { mkdirSync, readFileSync, writeFileSync, renameSync, existsSync, appendFileSync } from 'node:fs'
import path from 'node:path'
import { config, stateFile, issueDir } from './config.js'
import { stageOf } from './stage.js'

export const SCHEMA_VERSION = 4

// Legacy namespace: v1/v2 records only carried `source: 'internal' | undefined`.
const legacySource = rec => (rec?.source === 'internal' ? 'inbox' : 'github-issue')

function migrateState(parsed) {
  const v = Number(parsed?.schema_version ?? 1)
  if (v > SCHEMA_VERSION) {
    throw new Error(`pipeline-state.json schema_version ${v} is newer than this plugin supports (${SCHEMA_VERSION}); upgrade dsh-llvm-issue-workflow first`)
  }
  const next = v >= 3
    ? { version: 1, tickets: {}, history: [], ...parsed }
    : migrateLegacy(parsed) // v1/v2: re-key by composite id + stamp fields
  // → v4 (design-v3 step 2): stored stages leave the file; stageOf derives them.
  for (const rec of Object.values(next.tickets)) delete rec.stage
  delete next.stage_shadow // v2/v3 shadow scaffolding, removed with the stored stage
  delete next.issues // legacy dict (v1/v2 files), replaced by tickets
  next.schema_version = SCHEMA_VERSION
  return next
}

// @internal exported for tests/migration.spec.js (loadState is disk-backed; the
// migration itself is pure and tested directly).
export { migrateState }

// v1/v2 → v4: re-key the issue dict by composite id, stamp each record.
function migrateLegacy(parsed) {
  const tickets = {}
  for (const [key, rec] of Object.entries(parsed?.issues ?? {})) {
    const id = `${legacySource(rec)}:${rec?.number ?? key}`
    // work_type backfill (E2): every v1/v2 record is issue-repair work; review_pr
    // only arrives via a github-pr source, which cannot exist in a v2 file.
    tickets[id] = { ...rec, id, source: legacySource(rec), number: Number(rec?.number ?? key), work_type: rec?.work_type ?? 'fix_issue' }
  }
  return { ...parsed, tickets, history: parsed?.history ?? [] }
}

function freshState() {
  return { schema_version: SCHEMA_VERSION, version: 1, tickets: {}, history: [] }
}

// Corrupt-file quarantine: rename the unreadable file aside and fail loudly.
// Returning a fresh state here (the old behavior) would let the NEXT save
// overwrite the real state file — every ticket forgotten while worktrees, MRs
// and branches survive (2026-11-27).
function quarantineStateFile() {
  try {
    const to = `${stateFile()}.corrupt-${Date.now()}`
    renameSync(stateFile(), to)
    return to
  } catch { return null }
}

export function loadState() {
  let raw
  try {
    raw = readFileSync(stateFile(), 'utf8')
  } catch (err) {
    if (err?.code === 'ENOENT') return freshState() // first run — legitimately empty
    throw err // unreadable (permissions, ...) — fail loudly, never silently wipe
  }
  let parsed
  try {
    parsed = JSON.parse(raw)
  } catch (err) {
    const quarantined = quarantineStateFile()
    throw new Error(`pipeline-state.json is corrupt (${err.message}); quarantined to ${quarantined ?? '(rename failed — inspect manually)'}. Fix or remove it, then retry.`)
  }
  return migrateState(parsed)
}

export function saveState(state) {
  state.schema_version = SCHEMA_VERSION
  mkdirSync(config.pipelineHome, { recursive: true })
  const tmp = stateFile() + '.tmp'
  writeFileSync(tmp, JSON.stringify(state, null, 2) + '\n')
  renameSync(tmp, stateFile())
}

export function logEvent(state, type, detail) {
  state.history = [...(state.history ?? []), { at: new Date().toISOString(), type, detail }].slice(-500)
}

// --- Per-issue artifact directory (file IO, not state — stays here by design) ----

export function ensureIssueDir(number) {
  const dir = issueDir(number)
  mkdirSync(dir, { recursive: true })
  return dir
}

export function appendIssueLog(number, text) {
  const dir = ensureIssueDir(number)
  appendFileSync(path.join(dir, 'log.md'), `\n## ${new Date().toISOString()}\n${text}\n`)
}

export function readIssueFile(number, name) {
  const p = path.join(issueDir(number), name)
  return existsSync(p) ? readFileSync(p, 'utf8') : null
}

export function writeIssueFile(number, name, content) {
  const dir = ensureIssueDir(number)
  const p = path.join(dir, name)
  writeFileSync(p, typeof content === 'string' ? content : JSON.stringify(content, null, 2))
  return p
}

// --- Read helpers over the v3 shape ----------------------------------------------

// Serial queue: at most one ticket in an active stage at any time (agreed Q10).
// Reads the derived stage (design-v3 step 2).
export const ACTIVE_STAGES = ['triaging', 'fixing', 'revising', 'publishing']

export function findActiveTicket(state) {
  return Object.values(state.tickets).find(i => ACTIVE_STAGES.includes(stageOf(i))) ?? null
}
