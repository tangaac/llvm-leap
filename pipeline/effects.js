// Effects queue (design-v2 §7 item 8, superagent lesson #3): remote side effects are
// WRITTEN AHEAD of execution and drained idempotently. A crash between "decided" and
// "did" leaves a pending row that the next tick re-drives instead of losing the step —
// and a row is only marked done AFTER the remote call succeeded.
//
// Kinds and their idempotency:
//   push_branch — git push of an ai/* branch: naturally idempotent (same tip => up-to-date)
//   create_mr   — deduped: an open MR for the branch short-circuits to done
//   close_mr    — closing an already-closed MR is tolerated
//   notify      — an email (L9, outbox lesson): the .eml fallback is written by
//                 sendMail on every failed attempt, so a retry can never lose it
//
// Retry policy (L3, superagent lessons): rows carry due_at. A real failure backs off
// exponentially (5 min × 3^attempts, capped at 60 min); a TRANSIENT failure (HTTP
// 408/429/5xx, connection refused/reset/timeout, fetch failure) defers WITHOUT
// counting an attempt — the superagent `Later` pattern — up to MAX_DEFERS times,
// after which it is treated as a real failure and eventually dead (needs human).
// Rows: {id, kind, issue, payload, status pending|done|dead, attempts, defers,
//        due_at, error, created_at, updated_at}
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const MAX_ATTEMPTS = 3;
const MAX_DEFERS = 10;
const BASE_BACKOFF_MS = 5 * 60_000;
const MAX_BACKOFF_MS = 60 * 60_000;

// Transient = worth retrying later without burning an attempt (superagent: HTTP 408,
// 429, 5xx, refused/reset/timed-out connections are "passing failures").
const TRANSIENT =
    /(^|[^\d])(408|429|5\d\d)([^\d]|$)|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|fetch failed|network|timeout|aborted/i;

// Test seam (tests/effects.spec.js): redirect the queue file to a temp dir.
// Production always uses the default (config.pipelineHome/effects.json).
let storePath = null;
export function setStorePath(p) {
    storePath = p;
}

const effectsFile = () => storePath ?? path.join(config.pipelineHome, 'effects.json');

function loadEffects() {
    try {
        return JSON.parse(readFileSync(effectsFile(), 'utf8'));
    } catch {
        return { rows: [] };
    }
}

function saveEffects(q) {
    mkdirSync(path.dirname(effectsFile()), { recursive: true });
    const tmp = effectsFile() + '.tmp';
    writeFileSync(tmp, JSON.stringify(q, null, 2) + '\n');
    renameSync(tmp, effectsFile());
}

const isDue = (row) => !row.due_at || new Date(row.due_at).getTime() <= Date.now();
const backoffMs = (attempts) =>
    Math.min(BASE_BACKOFF_MS * 3 ** Math.max(0, attempts - 1), MAX_BACKOFF_MS);

// Write-ahead: record the intent BEFORE performing it. Coalescing: a pending row of
// the same kind+issue is reused (payload refreshed, due now) instead of duplicated —
// a retried publish must not stack rows.
//
// Durable one-shot guard for notifications (2026-11-25): a 'notify' row whose
// (issue, notification kind) was ALREADY delivered must not be queued again.
// The state record's `notified` marker is not enough: if the save that carried
// the marker is lost (a second writer overwriting the file), the pipeline would
// re-queue the same mail forever — and since a tick spends its step draining
// effects, that silently starves the real work. The queue remembers.
export function enqueue(kind, issue, payload = {}) {
    const q = loadEffects();
    const existing = q.rows.find(
        (r) => r.kind === kind && r.issue === issue && r.status === 'pending',
    );
    const now = new Date().toISOString();
    if (existing) {
        Object.assign(existing, { payload, due_at: now, updated_at: now });
        saveEffects(q);
        return existing.id;
    }
    // One-shot guard: this notification already went out for this ticket (mail and
    // IM both ride this rule; dsbot-lessons §1.5: 同一条绝不发两遍).
    if (
        (kind === 'notify' || kind === 'notify_im') &&
        q.rows.some(
            (r) =>
                r.kind === kind &&
                r.issue === issue &&
                r.status === 'done' &&
                (r.payload?.kind ?? null) === (payload.kind ?? null),
        )
    ) {
        return null;
    }
    const row = {
        id: `${kind}-${issue}-${Date.now()}`,
        kind,
        issue,
        payload,
        status: 'pending',
        attempts: 0,
        defers: 0,
        error: null,
        due_at: now,
        created_at: now,
        updated_at: now,
    };
    q.rows.push(row);
    saveEffects(q);
    return row.id;
}

function mark(id, patch) {
    const q = loadEffects();
    const row = q.rows.find((r) => r.id === id);
    if (row) Object.assign(row, patch, { updated_at: new Date().toISOString() });
    saveEffects(q);
}

// Every not-yet-done row, regardless of due_at (the planner re-drives whenever any
// pending work exists — a row in backoff re-drives as soon as it comes due).
export function pendingCount() {
    return loadEffects().rows.filter((r) => r.status === 'pending').length;
}

// Rows whose backoff has not elapsed yet.
export function scheduledCount() {
    return loadEffects().rows.filter((r) => r.status === 'pending' && !isDue(r)).length;
}

export function deadEffects() {
    return loadEffects().rows.filter((r) => r.status === 'dead');
}

// L8 action: reset every dead row to pending, due now, streaks cleared. The next
// drain re-drives it; if the underlying problem persists it dies again with a
// fresh error.
export function resetDead() {
    const q = loadEffects();
    let n = 0;
    for (const row of q.rows) {
        if (row.status !== 'dead') continue;
        Object.assign(row, {
            status: 'pending',
            attempts: 0,
            defers: 0,
            error: null,
            due_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
        });
        n++;
    }
    if (n) saveEffects(q);
    return n;
}

export function summarize() {
    const q = loadEffects();
    const rows = q.rows.slice(-200);
    const by = { pending: 0, scheduled: 0, done: 0, dead: 0 };
    for (const r of rows) {
        if (r.status === 'pending') {
            by.pending++;
            if (!isDue(r)) by.scheduled++;
        } else by[r.status] = (by[r.status] ?? 0) + 1;
    }
    return {
        ...by,
        latest: q.rows
            .slice(-5)
            .reverse()
            .map((r) => ({
                id: r.id,
                status: r.status,
                attempts: r.attempts,
                defers: r.defers,
                error: r.error,
            })),
    };
}

// Drain every actionable pending row, oldest first. Handlers are injected by the
// caller (tools.js) so this module stays free of git/gitlab imports.
// `opts.now` is a test seam for verifying backoff scheduling.
export async function drainEffects(handlers, opts = {}) {
    const now = opts.now ?? Date.now();
    const q = loadEffects();
    const results = [];
    for (const row of q.rows) {
        if (row.status !== 'pending') continue;
        if (row.due_at && new Date(row.due_at).getTime() > now) continue; // in backoff
        const handler = handlers[row.kind];
        if (!handler) {
            mark(row.id, { status: 'dead', error: `no handler for kind ${row.kind}` });
            continue;
        }
        if (row.attempts >= MAX_ATTEMPTS) {
            mark(row.id, { status: 'dead', error: row.error ?? 'max attempts' });
            continue;
        }
        try {
            const out = await handler(row);
            mark(row.id, { status: 'done', error: null });
            results.push({ id: row.id, kind: row.kind, issue: row.issue, ok: true, out });
        } catch (err) {
            const message = String(err?.message ?? err).slice(0, 300);
            const transient = TRANSIENT.test(message);
            if (transient && (row.defers ?? 0) < MAX_DEFERS) {
                // `Later` pattern: push the due date out, keep the attempt budget.
                mark(row.id, {
                    defers: (row.defers ?? 0) + 1,
                    due_at: new Date(
                        now + Math.min(2 * 60_000 * 2 ** (row.defers ?? 0), 30 * 60_000),
                    ).toISOString(),
                    error: message,
                });
                results.push({
                    id: row.id,
                    kind: row.kind,
                    issue: row.issue,
                    ok: false,
                    deferred: true,
                    error: message,
                });
                continue;
            }
            const attempts = (row.attempts ?? 0) + 1;
            const dead = attempts >= MAX_ATTEMPTS;
            mark(row.id, {
                attempts,
                status: dead ? 'dead' : 'pending',
                error: message,
                due_at: dead ? undefined : new Date(now + backoffMs(attempts)).toISOString(),
            });
            results.push({
                id: row.id,
                kind: row.kind,
                issue: row.issue,
                ok: false,
                error: message,
                dead,
            });
        }
    }
    return results;
}
