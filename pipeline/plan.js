// pipeline/plan.js (design-v3 §6): the serial-queue decision table as a PURE function.
// One caller advances — tick.js executes exactly the returned step; the
// llvm_pipeline_next_action tool and the panel overview only PREVIEW it.
// The planner returns proposed transitions. The old planner parked fix-failed
// tickets as a side effect of being *viewed*; that transition lives in tick now.
//
// Injection seams (tests/planner.spec.js): state / config / gitlabConfigured /
// effectsQueue / locked. `locked` must be false for a caller that already
// holds the pipeline lock (tick).
import { config, branchName } from './config.js';
import { loadState, findActiveTicket } from './state.js';
import { stageOf } from './stage.js';
import { isLocked } from './lock.js';
import { pendingCount, scheduledCount, deadEffects } from './effects.js';
import { gitlabConfigured } from './gitlab.js';

// L10 helper: an active ticket whose latest event is a `*_started` older than the
// threshold is the signature of an interrupted run — the next agent prompt carries
// an explicit check-first instruction instead of blindly repeating an expensive
// fix/build. (Before tick.js this note only reached the tick session's narration;
// now tick passes recovery_note into the agent prompt itself.)
function staleRecovery(rec, cfg) {
    const events = rec.events ?? [];
    const last = events[events.length - 1];
    if (!last?.type || !last.type.endsWith('_started')) return false;
    const ageMin = (Date.now() - new Date(last.at ?? rec.updated_at).getTime()) / 60000;
    return Number.isFinite(ageMin) && ageMin >= (cfg.recoveryStaleMinutes ?? 30);
}

export function recoveryNote(rec) {
    const lastEv = (rec.events ?? []).slice(-1)[0];
    return (
        `RECOVERY: the previous run looks interrupted (last event ${lastEv?.type} at ${lastEv?.at}). ` +
        `Before redoing work: inspect the worktree (\`git log --oneline -5\`, \`git status\`), ` +
        `read the newest archive under issues/${rec.number}/sessions/, then continue from there.`
    );
}

// A webhook nudge (webhook-design.md@git-history) counts as "review due NOW" while it is
// newer than the last completed API check. process_review clears it in the same
// step that advances last_review_check, so it cannot loop. Exported for
// review-watch.js — the cron pull-path skips tickets whose nudge is still pending.
export function nudgeFresh(rec) {
    if (!rec?.review_nudge?.at) return false;
    const nudgeAt = new Date(rec.review_nudge.at).getTime();
    const checkedAt = rec.last_review_check ? new Date(rec.last_review_check).getTime() : 0;
    return Number.isFinite(nudgeAt) && nudgeAt > (Number.isFinite(checkedAt) ? checkedAt : 0);
}

// True when the ticket's latest TRANSITION event is rescue_started — a rescue
// gate that started but never reported (host restart mid-checker). These route
// back to resume_issue, not fix_issue: fix mode would re-run the whole worker,
// silently converting the human's rescue into an automated re-fix and dropping
// the rescue note (2026-11-27). Exported for tools.resumeIssue's entry guard.
export function rescuePending(rec) {
    const events = rec?.events ?? [];
    for (let i = events.length - 1; i >= 0; i--) {
        const t = events[i]?.type;
        if (t === 'rescue_started') return true;
        if (t === 'fix_started') return false;
    }
    return false;
}

export function planNext(state = loadState(), opts = {}) {
    const cfg = opts.config ?? config;
    const configured = opts.gitlabConfigured ?? gitlabConfigured();
    // Rows in backoff (due_at in the future) are pending but not actionable — only
    // DUE rows justify spending a step on draining (2026-11-27; the old pending-only
    // check let one backoff row eat 2–3 consecutive ticks doing nothing).
    const queue = opts.effectsQueue ?? {
        pending: pendingCount,
        scheduled: scheduledCount,
        dead: deadEffects,
    };
    const dueEffects = queue.pending() - (queue.scheduled?.() ?? 0);
    // L4 (superagent pause processing): a paused pipeline records but never dispatches.
    // Manual polls still run; resuming is one UI click (ui-config.json `paused` key).
    if (cfg.paused) {
        return {
            action: 'paused',
            instructions:
                '流水线已暂停（paused=true）。记录类操作（手动轮询）仍可执行；在面板点「恢复」或改配置后 tick 自动继续。',
        };
    }
    // L2: a held lock means another tick is mid-step — never queue a second run.
    // (tick.js holds the lock itself and passes locked: false.)
    if (opts.locked ?? isLocked()) {
        return {
            action: 'busy',
            instructions:
                '另一个流水线步骤正在执行（pipeline.lock 被持有）；等它结束后再投递 tick。',
        };
    }
    if (!configured) {
        return {
            action: 'configure_gitlab',
            instructions:
                `Waiting for GitLab setup. Needed: (1) an EMPTY project ${cfg.gitlabProject} on ${cfg.gitlabUrl} ` +
                `(no mirror needed — the pipeline fetches upstream main itself and pushes main); ` +
                `(2) a PAT with api + write_repository scope, written to ~/.llvm-pipeline-gitlab-token or exported as GITLAB_TOKEN. ` +
                'Until then the pipeline cannot sync main or publish MRs; upstream issue polling still works.',
        };
    }
    // Pending effects (design-v2 item 8): a crashed publish/supersede left write-ahead
    // rows. Draining is mechanical and quick — do it before anything else. Only rows
    // actually DUE count here; rows in backoff re-drive as soon as they come due.
    if (dueEffects > 0) {
        return {
            action: 'drain_effects',
            instructions:
                'Drain the pending remote side effects (write-ahead queue; rows in backoff retry when due).',
            pending: dueEffects,
        };
    }
    // Rescue requests (Q20-A): a human said "I fixed it, re-verify" (UI button or CLI).
    // Priority over everything except setup — the human is actively waiting.
    const rescue = Object.values(state.tickets)
        .filter((i) => stageOf(i) === 'needs_human' && i.resume_requested)
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))[0];
    if (rescue) {
        return {
            action: 'resume_issue',
            issue_number: rescue.number,
            instructions: `Run llvm_pipeline_resume_issue for issue #${rescue.number}: re-run the quality gate (lit + independent review) on the human-edited worktree, then publish if it passes.`,
        };
    }
    const active = findActiveTicket(state);
    if (active) {
        const stale = staleRecovery(active, cfg);
        const recovery = stale ? recoveryNote(active) : null;
        switch (stageOf(active)) {
            case 'triaging':
                return {
                    action: 'triage_issue',
                    issue_number: active.number,
                    recovery: stale,
                    recovery_note: recovery,
                    instructions: `Run llvm_pipeline_triage_issue for issue #${active.number}.${recovery ? ' ' + recovery : ''}`,
                };
            case 'fixing':
                // An interrupted rescue (crash after rescue_started) must resume the RESCUE
                // gate, not the fix worker — see rescuePending (2026-11-27).
                if (rescuePending(active)) {
                    return {
                        action: 'resume_issue',
                        issue_number: active.number,
                        recovery: stale,
                        recovery_note: recovery,
                        instructions: `Run llvm_pipeline_resume_issue for issue #${active.number}: an earlier rescue gate was interrupted before reporting; re-run the rescue verification (the human's note rides the rescue_started event).`,
                    };
                }
                return {
                    action: 'fix_issue',
                    issue_number: active.number,
                    recovery: stale,
                    recovery_note: recovery,
                    instructions: `Run llvm_pipeline_fix_issue for issue #${active.number} (auto-fix round ${active.fix_rounds ?? 1}/${cfg.maxAutoFixRounds}).${recovery ? ' ' + recovery : ''}`,
                };
            case 'publishing':
                return {
                    action: 'publish_pr',
                    issue_number: active.number,
                    instructions: `Run llvm_pipeline_publish_pr for issue #${active.number}.`,
                };
            case 'revising':
                return {
                    action: 'process_review',
                    issue_number: active.number,
                    instructions: `Run llvm_pipeline_process_review for issue #${active.number} (check MR notes, supersede status).`,
                };
            default:
                return {
                    action: 'needs_human',
                    issue_number: active.number,
                    reason: `unexpected stage ${stageOf(active)}`,
                };
        }
    }
    // fix_failed (serial: retry before admitting anything new; agreed Q11).
    const failed = Object.values(state.tickets)
        .filter((i) => stageOf(i) === 'fix_failed')
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))[0];
    if (failed) {
        if ((failed.fix_rounds ?? 1) < cfg.maxAutoFixRounds) {
            return {
                action: 'fix_issue',
                issue_number: failed.number,
                instructions: `Retry llvm_pipeline_fix_issue for #${failed.number} (round ${(failed.fix_rounds ?? 1) + 1}/${cfg.maxAutoFixRounds}).`,
            };
        }
        // Rounds exhausted → plan an engine command for tick to apply.
        const reason = failed.last_error ?? `exhausted ${cfg.maxAutoFixRounds} auto-fix rounds`;
        return {
            action: 'needs_human',
            issue_number: failed.number,
            reason,
            parked: false,
            park_command: 'autoFixExhausted',
            instructions: `Notify the user: issue #${failed.number} exhausted ${cfg.maxAutoFixRounds} auto-fix rounds. Branch preserved at ${branchName(failed.number)}.`,
        };
    }
    // Gate errors (triage_error): one bounded auto-retry, same serial-queue
    // fairness as fix_failed (retry before admitting anything new). The budget is
    // triage_retries (incremented by engine.gateFailed). A second consecutive
    // error parks for the human — a gate that fails twice is deterministic
    // (prompt/model/infra), blind re-tries would just churn (2026-11-28).
    const gateErr = Object.values(state.tickets)
        .filter((i) => stageOf(i) === 'triage_error')
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))[0];
    if (gateErr) {
        if ((gateErr.triage_retries ?? 0) < 1) {
            return {
                action: 'triage_issue',
                issue_number: gateErr.number,
                instructions: `Retry llvm_pipeline_triage_issue for #${gateErr.number} (gate errored: ${String(gateErr.last_error ?? 'unknown').slice(0, 120)}).`,
            };
        }
        const reason = gateErr.last_error ?? 'triage gate kept failing';
        return {
            action: 'needs_human',
            issue_number: gateErr.number,
            reason,
            parked: false,
            park_command: 'triageExhausted',
            instructions: `Notify the user: issue #${gateErr.number} triage failed twice (${reason}). Decide manually: retry triage or skip.`,
        };
    }
    // Review polling for open MRs (cheap API check, interleaves with fixing; agreed Q16).
    // Webhook path (webhook-design.md@git-history): a fresh review_nudge (newer than the
    // last API check) makes the ticket immediately due regardless of the (now much
    // looser, 60min) reviewPollMinutes fallback cadence — that is the whole point
    // of the webhook: seconds, not minutes, from human comment to revise round.
    const pollDue = Object.values(state.tickets)
        .filter(
            (i) =>
                stageOf(i) === 'pr_open' &&
                (nudgeFresh(i) ||
                    !i.last_review_check ||
                    Date.now() - new Date(i.last_review_check).getTime() >
                        cfg.reviewPollMinutes * 60_000),
        )
        .sort((a, b) =>
            (a.last_review_check ?? a.updated_at).localeCompare(
                b.last_review_check ?? b.updated_at,
            ),
        )[0];
    if (pollDue) {
        return {
            action: 'process_review',
            issue_number: pollDue.number,
            webhook: nudgeFresh(pollDue) ? 'nudged' : undefined,
            instructions: `Run llvm_pipeline_process_review for issue #${pollDue.number} (check MR notes, supersede status).`,
        };
    }
    // L5: an issue parked by observe mode publishes automatically once the operator
    // flips publishMode back to auto (the observe record stays in the log for review).
    const observed = Object.values(state.tickets)
        .filter((i) => stageOf(i) === 'ready_observe')
        .sort((a, b) => a.updated_at.localeCompare(b.updated_at))[0];
    if (observed && cfg.publishMode === 'auto') {
        return {
            action: 'publish_pr',
            issue_number: observed.number,
            instructions: `Issue #${observed.number} was parked by publishMode=observe; mode is now auto — run llvm_pipeline_publish_pr for issue #${observed.number}.`,
        };
    }
    // No active ticket: admit the oldest discovered one (serial queue, agreed Q10).
    const candidate = Object.values(state.tickets)
        .filter((i) => stageOf(i) === 'discovered')
        .sort((a, b) => a.created_at.localeCompare(b.created_at))[0];
    if (candidate) {
        return {
            action: 'triage_issue',
            issue_number: candidate.number,
            instructions: `Run llvm_pipeline_triage_issue for issue #${candidate.number}.`,
        };
    }
    return {
        action: 'idle',
        instructions: `No candidate issues. Next issue poll is every ${cfg.issuePollMinutes} min; review poll every ${cfg.reviewPollMinutes} min.`,
    };
}
