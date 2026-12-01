#!/usr/bin/env node
// pipeline/review-watch.js (webhook-design.md@git-history §备选 a): the no-admin PULL
// fallback for review events. STATUS: dormant since 2026-11-26 evening — the
// GitLab webhook is the primary path again; this file and its tests stay so the
// pull fallback is one crontab line away if the admin setting never lands. The
// crontab line below is NOT installed.
//
// Why this exists: GitLab blocks webhook URLs pointing at private IPs (default
// outbound policy; the admin opted out at first), so a lightweight cron job can
// PULL instead: a plain GitLab API check for fresh MR notes on open-review
// tickets → if (and only if) something is found, record the same review_nudge
// FACT the webhook writes and wake the pipeline tick via the panel's advance
// route. Empty polls cost milliseconds and zero model calls; the webhook gives
// seconds-level latency and takes precedence once its hook is configured.
//
// Install (see README step 4):
//   crontab -e
//   */5 * * * * node /home/llvm-ci/tangyan/dsh-plug/dsh-llvm-issue-workflow/pipeline/review-watch.js >> $HOME/tangyan/llvm-pipeline/review-watch.log 2>&1
//
// Architecture rules: same as webhook.js — the check is a SIGNAL, business logic
// stays in process_review; engine is the only state writer; an agent is never
// woken by its own output (listNewMRNotes already filters the CI account).
import { pathToFileURL } from 'node:url';
import { config } from './config.js';
import { loadState } from './state.js';
import { stageOf } from './stage.js';
import { nudgeFresh } from './plan.js';
import { withTx } from './engine.js';
import { listNewMRNotes, gitlabConfigured } from './gitlab.js';
import { record as recordHealth } from './health.js';

// POST the panel's own advance route (same DSH webServer as the webhook URL —
// only the path differs). This is exactly the panel「立即投递」button: it runs
// the pipeline's existing scheduled tick task via the schedule service.
async function defaultWake() {
    const base = new URL(config.webhookPublicUrl); // origin hosts /llvm-pipeline/api/*
    const res = await fetch(new URL('llvm-pipeline/api/advance', base.origin + '/'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
        signal: AbortSignal.timeout(15_000),
    });
    const text = await res.text();
    let body = null;
    try {
        body = JSON.parse(text);
    } catch {
        /* non-JSON error page */
    }
    return { http: res.status, ...(body ?? { raw: text.slice(0, 200) }) };
}

// One check pass. `gitlab` / `wake` / `configured` are injection seams for tests.
// Returns { ok, checked, nudged, woke, errors }:
//   checked — tickets actually queried (tickets with a pending nudge are skipped)
//   nudged  — ticket numbers that got a review_nudge fact
//   woke    — the advance-route response (only present when nudged.length > 0)
export async function checkOnce({
    gitlab = { listNewMRNotes },
    wake = defaultWake,
    configured = gitlabConfigured,
    state = loadState(),
} = {}) {
    if (!configured())
        return { ok: true, skipped: 'gitlab not configured', checked: 0, nudged: [] };
    const tickets = Object.values(state.tickets ?? {}).filter(
        (t) => ['pr_open', 'revising'].includes(stageOf(t)) && t.pr_number != null,
    );
    const nudged = [];
    const nudgedIds = [];
    const errors = [];
    let checked = 0;
    for (const rec of tickets) {
        if (nudgeFresh(rec)) continue; // a nudge is already pending — the (next) tick will look
        checked++;
        try {
            const notes = await gitlab.listNewMRNotes(
                rec.pr_number,
                rec.last_review_check ?? rec.updated_at,
            );
            if ((notes ?? []).length > 0) {
                nudged.push(rec.number);
                nudgedIds.push(rec.id);
            }
        } catch (err) {
            errors.push({ number: rec.number, error: String(err?.message ?? err).slice(0, 200) });
        }
    }
    let woke = null;
    if (nudgedIds.length > 0) {
        const now = new Date().toISOString();
        withTx((tx) => {
            for (const id of nudgedIds) {
                tx.step(id, {
                    review_nudge: { at: now, kind: 'review_watch', note_ids: [] },
                    event: { type: 'review_nudge', kind: 'review_watch' },
                });
            }
        });
        woke = await wake().catch((err) => ({
            ok: false,
            reason: String(err?.message ?? err).slice(0, 200),
        }));
    }
    const ok = errors.length === 0;
    recordHealth(
        'review_watch',
        ok,
        errors.map((e) => `#${e.number}: ${e.error}`).join('; ') || null,
    );
    return { ok, checked, nudged, woke, errors };
}

// Standalone entry: `node pipeline/review-watch.js` → one JSON summary line.
const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
    try {
        const out = await checkOnce();
        console.log(new Date().toISOString(), JSON.stringify(out));
    } catch (err) {
        console.error(new Date().toISOString(), 'review-watch fatal:', String(err?.message ?? err));
        process.exitCode = 1;
    }
}
