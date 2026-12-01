// Health entries (superagent lesson: every kind of state has exactly ONE writer;
// a part reports its own entry; a problem is surfaced only after three CONSECUTIVE
// failures, and the next success clears it — a one-off network error is not a
// problem worth the operator's attention).
//
// Entries and their writers:
//   github_api   — github.js ghJson (every upstream REST call)
//   gitlab_api   — gitlab.js glJson (every internal GitLab API call)
//   main_sync    — git.js ensureUpstreamSynced (fetch + force-push of main)
//   mail         — the notify effect handler / daily digest (sendMail outcomes)
//   effects_drain— the llvm_pipeline_drain_effects tool (drain outcomes)
//
// Storage: health.json next to pipeline-state.json. record() never throws —
// health bookkeeping must not break the operation it observes.
import { readFileSync, writeFileSync, renameSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const THRESHOLD = 3;
const file = () => path.join(config.pipelineHome, 'health.json');

function load() {
    try {
        return JSON.parse(readFileSync(file(), 'utf8'));
    } catch {
        return {};
    }
}

function save(h) {
    try {
        mkdirSync(config.pipelineHome, { recursive: true });
        const tmp = file() + '.tmp';
        writeFileSync(tmp, JSON.stringify(h, null, 2) + '\n');
        renameSync(tmp, file());
    } catch {
        /* last resort: keep the in-memory call outcome, skip persistence */
    }
}

// Record one outcome for a health entry. ok=true clears the failure streak;
// ok=false increments it and stores the (truncated) error for the panel tooltip.
export function record(name, ok, detail = null) {
    try {
        const h = load();
        const prev = h[name] ?? { fails: 0 };
        const now = new Date().toISOString();
        h[name] = ok
            ? { ...prev, fails: 0, ok: true, last_ok_at: now, updated_at: now }
            : {
                  ...prev,
                  fails: (prev.fails ?? 0) + 1,
                  ok: false,
                  last_fail_at: now,
                  last_error: String(detail ?? 'failed').slice(0, 300),
                  updated_at: now,
              };
        save(h);
        return h[name];
    } catch {
        /* never break the observed operation */
    }
}

// Problems visible in the panel: entries with >= THRESHOLD consecutive failures.
export function problems() {
    try {
        return Object.entries(load())
            .filter(([, e]) => (e.fails ?? 0) >= THRESHOLD)
            .map(([name, e]) => ({
                name,
                fails: e.fails,
                since: e.last_fail_at,
                error: e.last_error,
            }));
    } catch {
        return [];
    }
}

export function snapshot() {
    try {
        return load();
    } catch {
        return {};
    }
}
