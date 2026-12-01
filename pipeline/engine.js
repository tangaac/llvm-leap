// pipeline/engine.js (design-v3 §4): the ONLY writer of pipeline-state.json.
//
// Two layers live here:
//   tx.step(...)            — single-step primitive (fields + one event, atomic)
//   named commands          — compound transitions (branch + notify + multi-field),
//                             one per state-machine decision with real semantics:
//                             discovered, gateDecided, workerReported, autoFixExhausted,
//                             mrCreated, mrClosedManually, revisionReported, rescueResult
// Callers (tools / UI API / planner) never touch loadState/saveState; they open a
// transaction: withTx(tx => { ... }) = load → fn(tx) → save (fn must stay sync —
// agent runs happen BETWEEN transactions so crash-recovery state lands on disk
// before a 10-minute model call, exactly like the pre-engine flow did).
//
// design-v3 step 2: commands NEVER write a stage field. They record the FACTS (the
// transition event + fields); stageOf(rec) in stage.js derives the stage from them.
//
// Field conventions (Q7 of the design grill):
//   null       = delete the field   (clearing last_error on success paths)
//   undefined  = leave untouched
//   stage      = NOT writable — stageOf(rec) derives it (design-v3 step 2)
//
// applyCommand(state, name, n, args) is the pure form over a GIVEN state (no disk),
// which is what the planner's injected-save test seam (tests/planner.spec.js) uses.
import { loadState, saveState, logEvent } from './state.js';
import { notifyIssueEvent } from './notify.js';
import { coordsFromVerdict } from './digest.js';

// Resolve a ticket by display number ("12345") or composite id ("github-issue:12345").
// The 900000+ inbox namespace keeps numbers unique across sources; two hits on one
// number mean a corrupted state file — fail loudly instead of guessing.
export function resolveTicket(state, n) {
    const key = String(n);
    if (state.tickets[key]) return state.tickets[key];
    const hits = Object.values(state.tickets).filter((t) => String(t.number) === key);
    if (hits.length > 1)
        throw new Error(`ambiguous ticket number ${n}: ${hits.map((h) => h.id).join(', ')}`);
    return hits[0] ?? null;
}

const summarize = (text) => {
    const first = String(text ?? '')
        .split(/[.\n。]/)[0]
        .trim();
    return first.length > 72 ? first.slice(0, 69) + '...' : first || 'fix issue';
};

// Read helper for tools/UI: resolve by number or id against the current state file.
// Reads are allowed anywhere (only WRITES converge to engine transactions).
export function readTicket(n) {
    return resolveTicket(loadState(), n);
}

function makeTx(state) {
    const must = (n) => {
        const rec = resolveTicket(state, n);
        if (!rec) throw new Error(`ticket ${n} not in pipeline state`);
        return rec;
    };
    const tx = {
        state,
        log: (type, detail) => logEvent(state, type, detail),
        notify: (rec, kind) => notifyIssueEvent(rec, kind),
        ticket: must,

        // --- Single-step primitive -------------------------------------------------
        // One atomic transition: optional fields (null deletes), one appended event
        // (default `update` naming the touched fields). Passing `stage` is a bug: stages
        // are derived, so this fails loudly instead of silently re-creating the old
        // stored-field design.
        step(n, { stage, event, ...fields } = {}) {
            if (stage !== undefined)
                throw new Error(
                    'stage is derived since design-v3 step 2 — record the transition EVENT, not a stage',
                );
            const rec = must(n);
            const now = new Date().toISOString();
            for (const [k, v] of Object.entries(fields)) {
                if (v === null) delete rec[k];
                else if (v !== undefined) rec[k] = v;
            }
            rec.events = [
                ...(rec.events ?? []),
                {
                    at: now,
                    ...(event ?? { type: 'update', detail: Object.keys(fields).join(',') }),
                },
            ];
            rec.updated_at = now;
            return rec;
        },

        // --- Creation (the only command that mints a ticket) -----------------------
        // trigger: { source, key, work_type? }; card: { title, url?, event?, fields? }.
        // card.fields carries source-specific claim fields (e.g. the inbox source's
        // card_file), stamped onto the record at creation so a re-scan can skip
        // already-ingested items even before their artifacts exist.
        // Idempotent: an existing id is returned untouched (poll dedupe stays in tools;
        // this is the second line of defense against double-discovery).
        discovered(trigger, card = {}) {
            const source = trigger.source ?? 'github-issue';
            const id = `${source}:${trigger.key}`;
            if (state.tickets[id]) return state.tickets[id];
            const now = new Date().toISOString();
            const rec = {
                id,
                number: Number(trigger.key),
                source,
                work_type: trigger.work_type ?? 'fix_issue', // E2 (design-v3 §7): review_pr arrives with a github-pr source
                title: card.title ?? '',
                url: card.url ?? null,
                ...(card.fields ?? {}),
                created_at: now,
                updated_at: now,
                events: [{ at: now, type: 'discovered', ...(card.event ?? {}) }],
            };
            state.tickets[id] = rec;
            return rec;
        },

        // --- Gate (triage) ----------------------------------------------------------
        // Deterministic code-gate rejection: no model call was made (Q2/design-v2 §2).
        gateRejected(n, gate) {
            const reasons = gate?.reasons?.join('; ') ?? 'gate failed';
            return this.step(n, {
                last_error: `gate rejected: ${reasons}`,
                event: { type: 'triage_skipped', rationale: `code gate: ${reasons}` },
            });
        },

        // Model verdict landed: accept → fixing, skip → skipped. Records the triage
        // output verbatim (Q9 audit trail) plus the flat triage_coords (v4, from
        // digest.js coordsFromVerdict) for UI badges and filtering.
        gateDecided(n, { verdict, criteria, rationale, accepted }) {
            const v = verdict ?? {};
            const hasCoords = Boolean(v.type || v.priority || v.area || v.skip_reason);
            return this.step(n, {
                ...(hasCoords ? { triage_coords: coordsFromVerdict(verdict) } : {}),
                triage: verdict ?? {
                    verdict: 'skip',
                    criteria: {},
                    rationale: 'no valid structured result',
                },
                event: {
                    type: accepted ? 'triage_accepted' : 'triage_skipped',
                    rationale: rationale ?? 'triage agent produced no valid result',
                },
            });
        },

        // Each gate crash burns one bounded retry (plan.js re-drives triage_error
        // once); the counter lives on the record so the retry budget survives
        // restarts. A successful triage leaves it — history, not budget.
        gateFailed(n, error) {
            const rec = this.ticket(n);
            return this.step(n, {
                last_error: String(error),
                triage_retries: (rec.triage_retries ?? 0) + 1,
                event: { type: 'triage_error' },
            });
        },

        // Bounded gate retries spent → park for the human (mirror of autoFixExhausted).
        triageExhausted(n, reason) {
            const rec = this.step(n, {
                last_error: reason,
                event: { type: 'auto_triage_exhausted' },
            });
            notifyIssueEvent(rec, 'needs_human');
            return rec;
        },

        // --- Worker (fix) -------------------------------------------------------------
        workerStarted(n, { round, rescue = false, note, interrupted = false } = {}) {
            const rec = this.ticket(n);
            return this.step(n, {
                fix_rounds: round,
                // How often the CURRENT round died before it reported. A crashed run
                // (host restart, model timeout) must not burn a retry round, but it may
                // not retry forever either — see tools.js fixIssue.
                interrupted_attempts: interrupted ? (rec.interrupted_attempts ?? 0) + 1 : 0,
                ...(rescue ? { resume_requested: false } : {}),
                event: rescue
                    ? { type: 'rescue_started', note: String(note ?? '').slice(0, 300) }
                    : { type: 'fix_started', round },
            });
        },

        worktreeFailed(n, error) {
            return this.step(n, { last_error: String(error), event: { type: 'worktree_error' } });
        },

        workerFailed(n, error, round) {
            return this.step(n, {
                last_error: String(error),
                interrupted_attempts: 0,
                event: { type: 'fix_error', round },
            });
        },

        // The fix sequence reported: ok → publishing with last_fix archive; !ok →
        // fix_failed. null clears last_error/last_fix per the Q7 convention (the old
        // spread-undefined delete semantics, made explicit).
        // last_fix shape (2026-11-27): { worker, review, commit_message } — the exact
        // objects the publish step needs for the upstream package and the revise-mode
        // context. The old { analysis, implementation } keys never matched the actual
        // fixIssue result shape ({ status, worker, review }), so every consumer
        // (publishPr / revision context) silently read undefined.
        workerReported(n, { round, status, result, ok, branch, worktree, commitMessage }) {
            return this.step(n, {
                worktree,
                branch,
                interrupted_attempts: 0, // the round reported → the interruption streak ends
                last_fix: ok
                    ? {
                          worker: {
                              summary: result?.worker?.summary,
                              root_cause_hypothesis: result?.worker?.root_cause_hypothesis,
                              changed_files: result?.worker?.changed_files,
                              lit_command: result?.worker?.lit_command,
                              lit_output_tail: result?.worker?.lit_output_tail,
                              tests_passed: result?.worker?.tests_passed,
                              test_notes: result?.worker?.test_notes,
                          },
                          review: result?.review,
                          commit_message: commitMessage,
                      }
                    : null,
                last_error: ok ? null : `workflow status ${status}`,
                event: { type: 'fix_finished', round, status },
            });
        },

        // Planner transition (Q11): rounds exhausted → park for the human. Notifies.
        autoFixExhausted(n, reason) {
            const rec = this.step(n, { last_error: reason, event: { type: 'auto_fix_exhausted' } });
            notifyIssueEvent(rec, 'needs_human');
            return rec;
        },

        // --- Publishing / MR cycle ----------------------------------------------------
        // MR opened (or adopted after a crash): pr_open + materials-ready mail (Q14/Q28).
        mrCreated(n, { iid, url, adopted = false }) {
            const rec = this.step(n, {
                pr_number: iid,
                pr_url: url,
                last_review_check: new Date().toISOString(),
                event: { type: adopted ? 'mr_adopted' : 'mr_created', url },
            });
            notifyIssueEvent(rec, 'mr_created');
            return rec;
        },

        mrClosedManually(n) {
            const rec = this.step(n, {
                last_error: 'MR was closed manually',
                event: { type: 'mr_closed_manually' },
            });
            notifyIssueEvent(rec, 'needs_human');
            return rec;
        },

        superseded(n, event) {
            return this.step(n, { event });
        },

        // --- Revision (MR notes loop, Q11) ----------------------------------------------
        // revisionStarted: store the triggering comments on the record so an
        // interrupted round (host restart mid-model-call) can resume deterministically
        // without event archaeology (dsbot-lessons §1.8). Event keeps only the count.
        revisionStarted(n, { comments, notes }) {
            return this.step(n, {
                revision_comments: notes ?? null,
                event: { type: 'revision_started', comments },
            });
        },

        // Round outcome: pushed → pr_open; no substantive diff → needs_human (Q11 stop,
        // notified); tests failed → pr_open with the failure in last_error.
        revisionReported(n, { round, result }) {
            if (result?.status === 'completed' && result?.tests_passed) {
                return this.step(n, {
                    revision_rounds: round,
                    revision_comments: null,
                    event: { type: 'revision_pushed', round },
                });
            }
            const noOp = result?.status === 'no_substantive_change';
            const rec = this.step(n, {
                last_error: noOp
                    ? 'revision round produced no substantive change; stopping per Q11'
                    : String(result?.summary ?? ''),
                revision_comments: null,
                event: { type: noOp ? 'revision_noop' : 'revision_tests_failed', round },
            });
            if (noOp) notifyIssueEvent(rec, 'needs_human');
            return rec;
        },

        // --- Rescue (Q20-A) ---------------------------------------------------------------
        // UI "I fixed it, send it back to the gate" flag.
        rescueRequested(n, note) {
            return this.step(n, {
                resume_requested: true,
                event: { type: 'rescue_requested', note: String(note ?? '').slice(0, 300) },
            });
        },

        // Rescue gate verdict: pass → publishing (review archived into last_fix, stale
        // last_error cleared); fail → back to needs_human with the findings.
        rescueResult(n, { pass, verdict }) {
            const rec = must(n);
            const lastFix = pass
                ? {
                      ...(rec.last_fix ?? {}),
                      review: verdict,
                      commit_message:
                          rec.last_fix?.commit_message ?? `[LoongArch] ${summarize(rec.title)}`,
                  }
                : rec.last_fix;
            return this.step(n, {
                last_error: pass
                    ? null
                    : `rescue gate: ${verdict?.summary ?? 'no valid structured result'}`,
                last_fix: lastFix,
                event: {
                    type: pass ? 'rescue_passed' : 'rescue_failed',
                    verdict: verdict?.verdict,
                    tests_passed: verdict?.tests_passed,
                },
            });
        },
    };
    return tx;
}

// Pure command application over a GIVEN state (no disk IO) — the test/planner seam.
export function applyCommand(state, name, n, args) {
    const tx = makeTx(state);
    const fn = tx[name];
    if (typeof fn !== 'function') throw new Error(`unknown engine command: ${name}`);
    return fn.call(tx, n, args);
}

// One transaction = load → fn(tx) → save. fn MUST stay synchronous: model calls and
// remote effects happen between transactions, so the state on disk always says which
// step a crash interrupted (the pre-engine crash-recovery semantics, preserved).
export function withTx(fn) {
    const state = loadState();
    const out = fn(makeTx(state));
    saveState(state);
    return out;
}
