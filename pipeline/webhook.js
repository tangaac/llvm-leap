// pipeline/webhook.js (webhook-design.md@git-history, 2026-11-25): receive internal-GitLab
// webhooks and turn them into the smallest possible FACT — "there is fresh review
// input on MR #iid" — then let the existing tick/planner machinery act on it.
//
// Architecture rules honored here:
//   - engine is the only state writer: the nudge lands via withLock + withTx +
//     tx.step (same precedent as the rescue_requested flag the UI writes);
//   - webhook payloads are SIGNALS ONLY ("go look"): MR state/content in the
//     payload is never trusted for business decisions — process_review re-reads
//     everything over the API;
//   - an agent must never be woken by its own output (ciBotLogin filter, the
//     jwangkun lesson, same rule as filterNewNotes);
//   - GitLab retries deliveries (timeout / non-2xx): note-id dedupe on the ticket
//     plus a constant-time secret check make redelivery a harmless no-op.
//   - anything we will not process answers 200 immediately (only a bad secret gets
//     401) — a non-2xx answer would make GitLab retry-storm the endpoint.
import {
    readFileSync,
    writeFileSync,
    renameSync,
    mkdirSync,
    statSync,
    existsSync,
    unlinkSync,
    chmodSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { config } from './config.js';
import { withTx } from './engine.js';
import { stageOf } from './stage.js';
import { record as recordHealth } from './health.js';

// --- Secret (same treatment as the GitLab PAT: 0600 file, env override, UI mask) ---

// Default lives next to the PAT file; LLVM_PIPELINE_WEBHOOK_SECRET_FILE exists so
// tests (and ops experiments) never touch the operator's real secret.
const secretFile = () =>
    process.env.LLVM_PIPELINE_WEBHOOK_SECRET_FILE ||
    path.join(homedir(), '.llvm-pipeline-gitlab-webhook-secret');

export function readWebhookSecret() {
    const envTok = process.env.GITLAB_WEBHOOK_SECRET;
    if (envTok) return envTok;
    try {
        return readFileSync(secretFile(), 'utf8').trim() || null;
    } catch {
        return null;
    }
}

export function webhookConfigured() {
    return Boolean(readWebhookSecret());
}

export function setWebhookSecret(secret) {
    const s = String(secret ?? '').trim();
    if (!s) throw new Error('webhook secret 为空');
    writeFileSync(secretFile(), s + '\n', { mode: 0o600 });
    chmodSync(secretFile(), 0o600); // writeFileSync mode only applies at creation; keep an existing file at 0600
    return { ok: true, masked: maskSecret(s) };
}

export function generateSecret() {
    return randomBytes(24).toString('hex');
}

export const maskSecret = (s) => (s ? `****${s.slice(-4)}` : null);

// Constant-time comparison: the endpoint is LAN-reachable, so token guessing must
// not leak timing information.
export function verifyToken(received, expected) {
    if (!expected) return false;
    const a = Buffer.from(String(received ?? ''));
    const b = Buffer.from(String(expected));
    if (a.length !== b.length) {
        // Length mismatch would end early — burn one comparison to keep the shape.
        timingSafeEqual(b, b);
        return false;
    }
    return timingSafeEqual(a, b);
}

// --- Pure classification (unit-tested in tests/webhook.spec.js) --------------------

// Filter a webhook note the same way filterNewNotes filters API notes: system
// notes and the CI account's own notes never drive revision rounds.
export function isRelevantNote(payload, ciLogin) {
    const oa = payload?.object_attributes ?? {};
    const ci = String(ciLogin ?? '')
        .trim()
        .toLowerCase();
    if (oa.system) return false;
    if (
        ci &&
        String(oa.author?.username ?? '')
            .trim()
            .toLowerCase() === ci
    )
        return false;
    if (!oa.id) return false;
    return true;
}

// Dedupe + freshness: a note is NEW for this ticket iff we never nudged for it
// (webhook_note_ids) AND it was authored after the last API review check (a note
// the poller already fetched must not re-nudge — webhooks may arrive out of order
// or be redelivered after we already processed the comment).
export function freshNoteIds(rec, payload) {
    const oa = payload?.object_attributes ?? {};
    const id = oa.id;
    if (!id) return [];
    const seen = new Set(rec?.webhook_note_ids ?? []);
    if (seen.has(id)) return [];
    const since = rec?.last_review_check ? new Date(rec.last_review_check).getTime() : 0;
    const at = oa.created_at ? new Date(oa.created_at).getTime() : Date.now();
    if (Number.isFinite(at) && Number.isFinite(since) && at <= since) return [];
    return [id];
}

// True iff this MR-event payload signals a STATE transition (open/close/reopen/
// merge). Title/description edits and branch pushes also fire merge_request
// events — nudging on those would wake the pipeline for cosmetic changes.
export function isMrStateChange(payload) {
    return (
        Boolean(payload?.changes?.state_id) ||
        ['closed', 'merged'].includes(String(payload?.object_attributes?.state ?? ''))
    );
}

// Map an MR iid to the one ticket whose review lifecycle this MR belongs to.
// Only pr_open / revising tickets accept nudges; an MR for anything else (or a
// human-created MR with no ticket) is just logged.
export function selectTicketForEvent(state, iid, stage = stageOf) {
    if (iid == null) return null;
    const hits = Object.values(state.tickets ?? {}).filter((t) => t.pr_number === iid);
    const nudgeable = hits.filter((t) => ['pr_open', 'revising'].includes(stage(t)));
    return (
        nudgeable.sort((a, b) => String(b.updated_at).localeCompare(String(a.updated_at)))[0] ??
        null
    );
}

// --- Event log (the future-facing side of "subscribe to everything") --------------
// Every received event lands here — even ignored ones — so future features
// (CI-status-driven logic, GitLab-issue requirement cards) only ever add a
// consumer, never a receiver. Capped at ~2MB, rotated to .1.

const eventLogPath = () => path.join(config.pipelineHome, 'webhook-events.jsonl');
const LOG_MAX_BYTES = 2 * 1024 * 1024;

export function logWebhookEvent(entry) {
    try {
        mkdirSync(config.pipelineHome, { recursive: true });
        const file = eventLogPath();
        let size = 0;
        try {
            size = statSync(file).size;
        } catch {
            /* first line */
        }
        if (size > LOG_MAX_BYTES) {
            try {
                unlinkSync(file + '.1');
            } catch {
                /* no old rotation */
            }
            renameSync(file, file + '.1');
        }
        writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n', {
            flag: 'a',
        });
    } catch {
        /* logging must never break the webhook */
    }
}

// Panel view: last received event + 24h counters, derived ONLY from the log
// (one source of truth, no second counter state to keep in sync).
export function webhookRecentEvents(limit = 100) {
    try {
        const file = eventLogPath();
        if (!existsSync(file)) return [];
        return readFileSync(file, 'utf8')
            .split('\n')
            .filter(Boolean)
            .slice(-Math.min(1000, Math.max(1, Number(limit) || 100)))
            .reverse()
            .flatMap((line) => {
                try {
                    const x = JSON.parse(line);
                    return [
                        {
                            at: x.at ?? null,
                            object_kind: x.object_kind ?? null,
                            project: x.project ?? null,
                            iid: x.iid ?? null,
                            note_id: x.note_id ?? null,
                            author: x.author ?? null,
                            action: x.action ?? null,
                        },
                    ];
                } catch {
                    return [];
                }
            });
    } catch {
        return [];
    }
}

export function webhookStats() {
    try {
        const file = eventLogPath();
        if (!existsSync(file))
            return { configured: webhookConfigured(), last_at: null, count_24h: 0, by_kind: {} };
        const lines = readFileSync(file, 'utf8').split('\n').filter(Boolean);
        const dayAgo = Date.now() - 24 * 3600_000;
        let last_at = null;
        let count_24h = 0;
        const by_kind = {};
        for (const line of lines) {
            try {
                const e = JSON.parse(line);
                last_at = e.at ?? last_at;
                const t = new Date(e.at ?? 0).getTime();
                if (Number.isFinite(t) && t >= dayAgo) {
                    count_24h++;
                    const k = e.object_kind ?? 'unknown';
                    by_kind[k] = (by_kind[k] ?? 0) + 1;
                }
            } catch {
                /* torn line after a crash — skip */
            }
        }
        return { configured: webhookConfigured(), last_at, count_24h, by_kind };
    } catch {
        return { configured: webhookConfigured(), last_at: null, count_24h: 0, by_kind: {} };
    }
}

// --- Tick-trigger coalescing (in-memory by design: a host restart losing it just
// means one extra tick — the process_review step is idempotent) --------------------

const TICK_COALESCE_MS = 60_000;
let lastTickTriggerAt = 0;

export function shouldTriggerTick() {
    const now = Date.now();
    if (now - lastTickTriggerAt < TICK_COALESCE_MS) return false;
    lastTickTriggerAt = now;
    return true;
}

export function _resetCoalescingForTests() {
    lastTickTriggerAt = 0;
}

// --- Orchestrator (called from ui-api dispatch; never throws) ----------------------
// Returns { __status, ...body }: __status is honored by the index.js HTTP wrapper,
// everything else rides the normal JSON response.

export async function handleWebhook(payload, tokenHeader) {
    const secret = readWebhookSecret();
    if (!verifyToken(tokenHeader, secret)) {
        recordHealth(
            'gitlab_webhook',
            false,
            'webhook secret 校验失败（X-Gitlab-Token 不匹配或未配置）',
        );
        logWebhookEvent({ object_kind: payload?.object_kind ?? null, action: 'rejected_secret' });
        return { __status: 401, ok: false, error: 'invalid token' };
    }
    recordHealth('gitlab_webhook', true);

    const kind = String(payload?.object_kind ?? 'unknown');
    const projectPath = payload?.project?.path_with_namespace ?? null;
    // Defense in depth: the hook is registered per-project, but the payload must
    // still name OUR project (the URL could be reused/copied to another project).
    if (config.gitlabProject && projectPath && projectPath !== config.gitlabProject) {
        logWebhookEvent({
            object_kind: kind,
            project: projectPath,
            action: 'ignored_foreign_project',
        });
        return { ok: true, action: 'ignored', reason: 'foreign project' };
    }

    const iid = payload?.merge_request?.iid ?? null;
    const noteId = payload?.object_attributes?.id ?? null;
    const author = payload?.object_attributes?.author?.username ?? payload?.user?.username ?? null;
    logWebhookEvent({ object_kind: kind, project: projectPath, iid, note_id: noteId, author });

    // Signal-only kinds (pipeline CI, gitlab issues, push, tag, ...): the JSONL log
    // IS the feature for now — no business logic, by consensus (webhook-design.md@git-history).
    if (kind !== 'note' && kind !== 'merge_request') {
        return { ok: true, action: 'logged', object_kind: kind };
    }

    // Project identity is known-good; resolve the MR to a reviewable ticket.
    const state = (await import('./state.js')).loadState();
    const rec = selectTicketForEvent(state, iid);
    if (!rec) {
        return {
            ok: true,
            action: 'ignored',
            reason: `MR !${iid} 没有处于 pr_open/revising 的工单`,
        };
    }

    // Note events need a RELEVANT note that is also FRESH (unseen id + newer than
    // the last API check) — relevance alone would let a GitLab redelivery wake the
    // pipeline again. MR events need an actual STATE change. Otherwise: log-only,
    // answer 200, nobody wakes up.
    const freshIds = kind === 'note' ? freshNoteIds(rec, payload) : [];
    const relevant =
        kind === 'note'
            ? isRelevantNote(payload, config.ciBotLogin) && freshIds.length > 0
            : isMrStateChange(payload);
    if (!relevant) {
        return {
            ok: true,
            action: 'ignored',
            reason: kind === 'note' ? 'system/CI/self or already-seen note' : 'non-state MR update',
        };
    }

    // Record the fact. The engine tx also carries the note ids so redelivery of the
    // same comment is a no-op even if the poller's last_review_check has moved on.
    const now = new Date().toISOString();
    withTx((tx) => {
        tx.step(rec.id, {
            review_nudge: { at: now, kind, note_ids: freshIds },
            webhook_note_ids: [...(rec.webhook_note_ids ?? []), ...freshIds].slice(-50),
            event: { type: 'review_nudge', kind, iid, note_ids: freshIds },
        });
    });

    const willTrigger = shouldTriggerTick();
    return {
        ok: true,
        action: 'nudged',
        number: rec.number,
        kind,
        tick: willTrigger ? 'triggered' : 'coalesced',
    };
}
