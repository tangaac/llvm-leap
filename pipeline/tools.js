// Pipeline tool layer + step implementations (design-v3 §6).
// Steps are plain functions in `steps`; the DSH tools are thin wrappers, and
// tick.js drives them directly. Flow: poll_issues → [tick: triage → fix → publish
// → process_review] → human files the upstream PR.
// Upstream issues: GitHub (anonymous REST). Review platform: internal GitLab MRs.
// Role agents run via the subagents seam (the host workflow engine is broken in this DSH build).
//
// design-v3 step 1: every state write goes through pipeline/engine.js transactions.
// design-v3 step 3: the decision table moved to pipeline/plan.js; llvm_pipeline_tick
// is THE driver, llvm_pipeline_next_action is a read-only preview of it.
import { config, branchName, worktreeDir } from './config.js';
import { loadState, appendIssueLog, readIssueFile, writeIssueFile } from './state.js';
import { stageOf } from './stage.js';
import { withTx, readTicket } from './engine.js';
import { planNext } from './plan.js';
import { upstreamIssueUrl } from './github.js';
import { githubIssues } from './sources/github-issues.js';
import {
    inbox,
    commit as inboxCommit,
    backfillArtifacts as inboxBackfill,
} from './sources/inbox.js';
import {
    gitlabConfigured,
    pushBranch,
    createMR,
    getMR,
    closeMR,
    listNewMRNotes,
} from './gitlab.js';
import {
    ensureWorktree,
    commitAll,
    ensureUpstreamSynced,
    isDirty,
    snapshotAndReset,
    branchHasCommits,
} from './git.js';
import { writeUpstreamPackage, readUpstreamPackage } from './upstream-package.js';
import { runGate, runWorker, runChecker } from './agents.js';
import { sendMail } from './notify.js';
import { sendIM } from './im.js';
import { INTERNAL_NUMBER_BASE, inboxDir } from './config.js';
import {
    enqueue,
    drainEffects,
    pendingCount,
    deadEffects,
    summarize as effectsSummary,
} from './effects.js';
import { withLock, lockInfo } from './lock.js';
import { record as recordHealth, problems as healthProblems } from './health.js';
import { findOpenMRByBranch } from './gitlab.js';
import { recoveryNote, rescuePending } from './plan.js';
import { buildDigest, verdictProblems } from './digest.js';
import { memoryBlock } from './memory.js';
import { readdirSync, readFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';

// Effect handlers (design-v2 §7 item 8): the only places that touch the remote.
// Each is idempotent so a re-drain after a crash can never double-apply.
export function effectHandlers() {
    return {
        push_branch: (row) => {
            pushBranch({ worktree: row.payload.worktree, branch: row.payload.branch });
        },
        create_mr: async (row) => {
            const existing = await findOpenMRByBranch(row.payload.branch);
            if (existing) return existing; // idempotent: MR already open for this branch
            return createMR({
                branch: row.payload.branch,
                title: row.payload.title,
                body: row.payload.body,
            });
        },
        close_mr: async (row) => {
            await closeMR(row.payload.iid, row.payload.reason);
        },
        // L9 (outbox lesson): email rides the same write-ahead queue — a failed send is
        // retried with backoff instead of being lost. sendMail writes the .eml fallback
        // itself on every failed attempt, so a retry can never lose the content.
        notify: async (row) => {
            const p = row.payload ?? {};
            const out = sendMail({ subject: p.subject, body: p.body });
            recordHealth('mail', out.sent, out.why ?? null);
            if (!out.sent) throw new Error(out.why ?? 'mail send failed'); // retried by the effects queue
            return out;
        },
        // IM channel (dsbot-lessons §1.5): Feishu/DingTalk/WeCom group-bot webhook,
        // same queue, same retry/dead lifecycle as mail. An unconfigured channel is
        // a no-op that settles the row (disabled ≠ failing: the health board stays
        // clean), so turning IM on later never replays old notifications.
        notify_im: async (row) => {
            const p = row.payload ?? {};
            const out = await sendIM({
                text: p.text,
                url: config.imWebhookUrl,
                kind: config.imWebhookKind,
            });
            const noop = !out.sent && String(out.why ?? '').includes('未配置');
            recordHealth('im', out.sent || noop, noop ? null : (out.why ?? null));
            if (!out.sent && !noop) throw new Error(out.why ?? 'IM send failed'); // retried by the effects queue
            return out;
        },
    };
}

// Drain the write-ahead queue once (shared by the drain tool and tick.js).
export async function drainOnce() {
    const results = await drainEffects(effectHandlers());
    const dead = results.filter((r) => r.dead);
    const failed = results.filter((r) => !r.ok);
    if (failed.length > 0)
        recordHealth(
            'effects_drain',
            false,
            failed
                .map((f) => f.error)
                .join(' | ')
                .slice(0, 300),
        );
    else if (results.length > 0) recordHealth('effects_drain', true);
    if (dead.length > 0) {
        withTx((tx) => tx.log('effects_dead', { count: dead.length, ids: dead.map((d) => d.id) }));
    }
    return {
        drained: results.length,
        ok: results.filter((r) => r.ok).length,
        failed: failed.length,
        deferred: results.filter((r) => r.deferred).length,
        dead: dead.length,
        // Which kinds were settled — the tick uses this to tell housekeeping
        // (a notification) from real work (a push / an MR).
        kinds: [...new Set(results.map((r) => r.kind))],
    };
}

const textOut = (value) => JSON.stringify(value, null, 2);

// ============================================================================
// Step implementations (design-v3 §6): one function per state-machine action.
// Signature: (exec, issueNumber, opts) → result object. tick.js calls these
// directly; the DSH tools wrap them for manual driving.
// ============================================================================

export async function triageIssue(exec, issueNumber, { recovery } = {}) {
    return withLock(async () => {
        const rec = readTicket(issueNumber);
        if (!rec)
            throw new Error(
                `issue #${issueNumber} not in pipeline state; run llvm_pipeline_poll_issues first`,
            );
        if (!['discovered', 'triaging'].includes(stageOf(rec)))
            throw new Error(
                `issue #${issueNumber} is at stage ${stageOf(rec)}, triage not applicable`,
            );

        const issueData = JSON.parse(readIssueFile(issueNumber, 'issue.json') ?? '{}');

        // Code gate FIRST (design-v2 §2, superagent lesson #1): deterministic checks
        // never burn a model call. Gate owns `no_duplicate_upstream_pr`; the model
        // judges only the three judgement criteria. Inbox cards (900000+) skip the
        // GitHub checks entirely — there is no upstream to check.
        const gate = { issue_state: null, open_dup_prs: [], passed: false, reasons: [] };
        let byIssue = [],
            byTitle = [];
        if (rec.source === 'inbox') {
            gate.issue_state = 'internal';
            gate.passed = true;
        } else {
            try {
                const upstream = await githubIssues.issueState(issueNumber);
                gate.issue_state = upstream.state;
                if (upstream.state !== 'open')
                    gate.reasons.push(`upstream issue is ${upstream.state}`);
            } catch (err) {
                gate.issue_state = `lookup-failed: ${String(err.message).slice(0, 80)}`;
            }
            const found = await githubIssues.fixPRs(issueNumber);
            byIssue = found.byIssue;
            byTitle = found.byTitle;
            gate.open_dup_prs = byIssue.filter((p) => p.state === 'open');
            if (gate.open_dup_prs.length > 0)
                gate.reasons.push(
                    `${gate.open_dup_prs.length} open upstream PR(s) already reference this issue`,
                );
            gate.passed = gate.reasons.length === 0;
        }

        withTx((tx) =>
            tx.step(rec.id, { triage_gate: gate, event: { type: 'triage_started', gate } }),
        );

        if (!gate.passed) {
            withTx((tx) => tx.gateRejected(rec.id, gate));
            appendIssueLog(
                issueNumber,
                `Gate rejected (no model call): ${gate.reasons.join('; ')}`,
            );
            return { issue_number: issueNumber, accepted: false, skipped_by: 'gate', gate };
        }

        // Digest snapshot (dsbot-lessons §1.1): evidence-first summary written to
        // issues/<N>/digest.md BEFORE the model call — the gate judges from it.
        // A comment-read failure inside buildDigest is non-fatal (body + PRs remain).
        let digestMd;
        try {
            digestMd = (await buildDigest(rec)).md;
        } catch (err) {
            appendIssueLog(issueNumber, `Digest build failed (continuing without): ${err.message}`);
            digestMd = undefined;
        }

        let verdict;
        try {
            verdict = await runGate(exec, {
                number: issueNumber,
                title: issueData.title,
                body: issueData.body,
                url: issueData.url,
                duplicate_prs: [...byIssue, ...byTitle],
                digest_md: digestMd,
                memory_md: memoryBlock(String(issueData.title ?? '')),
                gate_note: `issue state: open; ${gate.open_dup_prs.length} open upstream PR(s) referencing the issue (0 means the duplicate criterion holds).`,
                recovery,
            });
        } catch (err) {
            withTx((tx) => tx.gateFailed(rec.id, err.message));
            throw err;
        }

        const allPass =
            verdict?.verdict === 'accept' &&
            verdict?.criteria &&
            Object.values(verdict.criteria).every(Boolean);
        withTx((tx) =>
            tx.gateDecided(rec.id, {
                verdict,
                criteria: verdict?.criteria,
                rationale: verdict?.rationale,
                accepted: allPass,
            }),
        );
        appendIssueLog(
            issueNumber,
            `Triage: ${verdict?.verdict}${verdict?.skip_reason && verdict.skip_reason !== 'none' ? ` (${verdict.skip_reason})` : ''}${verdict?.priority ? ` · ${verdict.priority} ${verdict?.type ?? ''} ${verdict?.area ?? ''}` : ''}\n${verdict?.rationale}`,
        );
        // Verdict self-check (dsbot-lessons §1.1: 关闭必须有证据)。Log-only: a
        // malformed verdict still lands (the model call was already spent), but the
        // problem is visible in the issue log and the UI.
        const problems = verdictProblems(verdict);
        if (problems.length > 0)
            appendIssueLog(issueNumber, `Verdict 自检告警：\n- ${problems.join('\n- ')}`);
        return {
            issue_number: issueNumber,
            accepted: allPass,
            verdict,
            verdict_problems: problems,
        };
    });
}

// Which fix round a new attempt belongs to.
//
// A run that DIED before reporting (host restart, model timeout, killed
// activation) leaves the last event at `fix_started`. Such an attempt
// produced no conclusion, so it must not consume a retry round: the same
// round is retried. The cap keeps a repeatedly crashing worker from looping
// forever on one round.
export function nextFixRound(rec, { maxInterruptedRetries = 2 } = {}) {
    const events = rec?.events ?? [];
    const lastEvent = events[events.length - 1];
    const interrupted =
        lastEvent?.type === 'fix_started' ||
        lastEvent?.type === 'rescue_started' ||
        lastEvent?.type === 'worktree_error';
    const attempts = rec?.interrupted_attempts ?? 0;
    if (interrupted && attempts < maxInterruptedRetries) {
        return { round: Math.max(1, rec.fix_rounds ?? 1), interrupted: true };
    }
    return { round: (rec?.fix_rounds ?? 0) + 1, interrupted: false };
}

// A revision round that STARTED but never reported (host restart mid-model-call)
// would strand the ticket in `revising` forever AND block the whole pipeline
// (planNext always returns the active ticket first — dsbot-lessons §1.8 重启对账
// 不留僵尸任务). The interrupted round resumes with the SAME round number (an
// interrupted attempt must not burn a round — same rule as nextFixRound) and the
// comments re-fetched from just before it started (the dead attempt consumed the
// fresh-notes window). Pure: exported for tests.
export function interruptedRevision(rec) {
    if (!rec || stageOf(rec) !== 'revising') return null;
    const starts = (rec.events ?? []).filter((e) => e.type === 'revision_started');
    const last = starts[starts.length - 1];
    if (!last?.at) return null;
    return {
        round: (rec.revision_rounds ?? 0) + 1,
        startedAt: last.at,
        comments:
            Array.isArray(rec.revision_comments) && rec.revision_comments.length > 0
                ? rec.revision_comments
                : null,
    };
}

// Backfill fallback (rounds started before revision_comments existed): the trigger
// comments were consumed by the check stamp INSIDE the same run as the
// revision_started (stamp → ~30s of upstream checks → start), so the resume
// window must skip that stamp and take the PREVIOUS last_review_check value.
// Update events' `at` is the stamp value written (same ISO at write time).
export function resumeWindowStart(rec) {
    const events = rec?.events ?? [];
    const startIdx = events.findLastIndex((e) => e.type === 'revision_started');
    if (startIdx < 0) return null;
    const startAt = new Date(events[startIdx].at).getTime();
    let stamps = [];
    for (let i = startIdx - 1; i >= 0; i--) {
        const e = events[i];
        if (e.type === 'update' && String(e.detail ?? '').includes('last_review_check'))
            stamps.push(new Date(e.at).getTime());
    }
    const sameRun = stamps.find((t) => startAt - t < 3 * 60_000);
    const prev = stamps.filter((t) => t !== sameRun)[0];
    return prev ? new Date(prev - 1000).toISOString() : null;
}

export async function fixIssue(exec, issueNumber, { recovery } = {}) {
    return withLock(async () => {
        const rec = readTicket(issueNumber);
        if (!rec || !['fixing', 'fix_failed'].includes(stageOf(rec))) {
            throw new Error(
                `issue #${issueNumber} not in a fixable stage (current: ${rec ? stageOf(rec) : 'unknown'})`,
            );
        }
        const { round: useRound, interrupted } = nextFixRound(rec);
        withTx((tx) => tx.workerStarted(rec.id, { round: useRound, interrupted }));

        // A fresh retry after a REPORTED failure starts from a clean baseline
        // (2026-11-27): the previous round's uncommitted edits are dead work (they
        // failed the gate), and Q11's dirty-tree refusal would otherwise make every
        // retry impossible — round 2 could never run because round 1 always left the
        // tree dirty. The abandoned diff is archived first (Q11 失败保留), then the
        // tree resets. Interrupted rounds keep the allowDirty recovery path below —
        // a crashed run's edits may be resumable, and rescue/human work is never
        // touched (resumeIssue has its own path).
        if (!interrupted) {
            const wtDir = worktreeDir(issueNumber);
            if (existsSync(wtDir + '/.git')) {
                const abandoned = snapshotAndReset(wtDir);
                if (abandoned) {
                    const file = `round-${rec.fix_rounds ?? 1}-abandoned.diff`;
                    writeIssueFile(issueNumber, file, abandoned);
                    appendIssueLog(
                        issueNumber,
                        `Round ${rec.fix_rounds ?? 1} left uncommitted edits; archived to ${file} and the worktree reset — retry starts from a clean baseline.`,
                    );
                }
            }
        }

        // Recovery mode: the previous run died mid-flight, so the worktree may
        // hold ITS unfinished edits. The Q11 "never touch a dirty worktree" rule
        // exists to protect human edits — but here refusing would strand the
        // ticket forever. The worker gets the dirty worktree plus the recovery
        // note ("inspect the worktree, continue from there").
        const recoveryNoteText = interrupted ? recoveryNote(rec) : (recovery ?? null);

        let wt;
        try {
            wt = ensureWorktree(issueNumber, { allowDirty: interrupted });
        } catch (err) {
            withTx((tx) => tx.worktreeFailed(rec.id, err.message));
            throw err;
        }

        const issueData = JSON.parse(readIssueFile(issueNumber, 'issue.json') ?? '{}');
        const issue = {
            number: issueNumber,
            title: issueData.title,
            body: issueData.body,
            url: issueData.url,
        };
        let result;
        try {
            // design-v3 §3: worker owns investigate+implement+verify in one session;
            // checker is the independent gate (Q25-B: conclusion without the reasoning).
            const worker = await runWorker(exec, {
                issueNumber,
                round: useRound,
                mode: 'fix',
                issue,
                worktree: wt.dir,
                buildDir: config.buildRoot + '/issue-' + issueNumber,
                litTarget: config.litTarget,
                recovery: recoveryNoteText,
                memory_md: memoryBlock(String(issue?.title ?? '')),
            });
            if (!worker || worker.status !== 'completed') {
                result = {
                    status: worker ? `implementation_${worker.status}` : 'implementation_failed',
                    worker,
                };
            } else if (!worker.tests_passed) {
                result = { status: 'tests_failed', worker };
            } else {
                const conclusion = {
                    summary: worker.summary,
                    root_cause_hypothesis: worker.root_cause_hypothesis,
                    relevant_lit_tests: worker.relevant_lit_tests,
                    implementation: {
                        summary: worker.summary,
                        changed_files: worker.changed_files,
                        lit_command: worker.lit_command,
                        lit_output_tail: worker.lit_output_tail,
                        tests_passed: worker.tests_passed,
                        test_notes: worker.test_notes,
                    },
                };
                const review = await runChecker(exec, {
                    issueNumber,
                    round: useRound,
                    mode: 'fix',
                    issue,
                    worktree: wt.dir,
                    buildDir: config.buildRoot + '/issue-' + issueNumber,
                    litTarget: config.litTarget,
                    conclusion,
                    memory_md: memoryBlock(String(issue?.title ?? '')),
                });
                result = review
                    ? {
                          status:
                              review.verdict === 'approve'
                                  ? 'ready_for_pr'
                                  : 'ai_review_changes_requested',
                          worker,
                          review,
                      }
                    : { status: 'ai_review_blocked', worker, review: null };
            }
        } catch (err) {
            withTx((tx) => tx.workerFailed(rec.id, err.message, useRound));
            throw err;
        }

        const ok = result.status === 'ready_for_pr';
        withTx((tx) =>
            tx.workerReported(rec.id, {
                round: useRound,
                status: result.status,
                result,
                ok,
                branch: wt.branch,
                worktree: wt.dir,
                commitMessage: ok
                    ? `[LoongArch] ${summarize(result.worker?.summary ?? issueData.title)}`
                    : undefined,
            }),
        );
        appendIssueLog(
            issueNumber,
            `Fix round ${useRound}: ${result.status}\n${JSON.stringify(result, null, 2).slice(0, 4000)}`,
        );
        return {
            issue_number: issueNumber,
            round: useRound,
            ...result,
            branch: wt.branch,
            worktree: wt.dir,
        };
    });
}

export async function publishPr(exec, issueNumber) {
    return withLock(async () => {
        const rec = readTicket(issueNumber);
        if (!rec || !['publishing', 'ready_observe'].includes(stageOf(rec)))
            throw new Error(
                `issue #${issueNumber} not ready to publish (stage: ${rec ? stageOf(rec) : 'unknown'})`,
            );

        // L5 (superagent accept modes): off refuses to publish at all; observe does
        // everything up to the remote (package + local commit) and parks the issue —
        // proactive work recorded, not done; auto is the normal path.
        const mode = String(config.publishMode ?? 'auto');
        if (mode === 'off') {
            return {
                issue_number: issueNumber,
                action: 'publish_disabled',
                mode,
                note: 'publishMode=off：不推送、不开 MR。',
            };
        }

        // Crash-recovery path (design-v2 item 8): if the MR already exists for this
        // branch, a previous publish got at least that far — adopt it instead of
        // creating a duplicate.
        const existingMR = await findOpenMRByBranch(rec.branch).catch(() => null);
        if (existingMR) {
            withTx((tx) =>
                tx.mrCreated(rec.id, {
                    iid: existingMR.number,
                    url: existingMR.url,
                    adopted: true,
                }),
            );
            return {
                issue_number: issueNumber,
                mr_iid: existingMR.number,
                mr_url: existingMR.url,
                adopted: true,
            };
        }

        const last = rec.last_fix ?? {};
        const { commitMessage } = writeUpstreamPackage({
            issue: { number: issueNumber, title: rec.title },
            worker: last.worker,
            review: last.review,
        });
        const cm = last.commit_message ?? commitMessage;
        let stat;
        try {
            stat = commitAll({
                dir: rec.worktree,
                message: `${cm}\n\nFixes #${issueNumber}\n\n${upstreamIssueUrl(issueNumber)}`,
            });
        } catch (err) {
            if (!/nothing to commit/i.test(String(err?.message ?? err))) throw err;
            if (!branchHasCommits(rec.worktree)) {
                // Zero-diff patch approved end to end: nothing to publish. Park for the
                // human (2026-11-27) — publishing is an ACTIVE stage, so leaving it
                // untouched livelocked every future tick and blocked the whole serial
                // queue (publish had no stale-recovery path of its own).
                withTx((tx) => {
                    const r = tx.step(rec.id, {
                        last_error: 'zero-diff patch: the worktree has no changes to publish',
                        event: { type: 'publish_zero_diff' },
                    });
                    tx.notify(r, 'needs_human');
                });
                appendIssueLog(
                    issueNumber,
                    'Publish aborted: nothing to commit (zero-diff patch) → needs_human.',
                );
                return {
                    issue_number: issueNumber,
                    action: 'needs_human',
                    reason: 'zero-diff patch: nothing to commit',
                };
            }
            // A previous publish attempt already committed the worktree (crash between
            // commit and enqueue): keep going — the write-ahead rows below re-drive the
            // push/MR, and the MR-adopt path dedupes. No more permanent livelock.
            stat = '(commit already present from an interrupted publish)';
            appendIssueLog(
                issueNumber,
                'Publish resumed: the commit from a previous attempt is already on the branch; re-driving push/MR.',
            );
        }

        if (mode === 'observe') {
            withTx((tx) =>
                tx.step(rec.id, { event: { type: 'publish_observed', mode: 'observe' } }),
            );
            appendIssueLog(
                issueNumber,
                `Observe mode: package + local commit generated, push/MR suppressed (publishMode=observe).\n${stat}`,
            );
            return {
                issue_number: issueNumber,
                action: 'publish_observed',
                mode,
                note: '材料已生成并提交到本地分支；未推送。确认无误后在配置页把 publishMode 切回 auto，下一 tick 自动发布。',
            };
        }

        // Remote side effects go through the write-ahead queue (design-v2 item 8):
        // both intents are recorded BEFORE any remote call; drain runs them in order,
        // idempotently. A crash leaves pending rows the next tick re-drives.
        enqueue('push_branch', issueNumber, { worktree: rec.worktree, branch: rec.branch });
        enqueue('create_mr', issueNumber, {
            branch: rec.branch,
            title: cm,
            body: readUpstreamPackage(issueNumber).prBody,
        });
        const results = await drainEffects(effectHandlers());
        // Issue-scoped: another ticket may have settled rows in the same drain — its
        // outcome must not decide THIS publish (2026-11-27).
        const mrResult = results.find((r) => r.kind === 'create_mr' && r.issue === issueNumber);
        if (!mrResult?.ok) {
            withTx((tx) =>
                tx.step(rec.id, {
                    last_error: `publish interrupted: pending effects remain (${pendingCount()}); they will be re-driven on the next tick`,
                    event: {
                        type: 'publish_interrupted',
                        done: results.filter((r) => r.ok).length,
                        failed: results.filter((r) => !r.ok).length,
                    },
                }),
            );
            return { issue_number: issueNumber, action: 'publish_interrupted', effects: results };
        }
        const mr = mrResult.out;
        withTx((tx) => {
            tx.mrCreated(rec.id, { iid: mr.number, url: mr.url });
            tx.log('mr_published', { issue: issueNumber, mr: mr.number, url: mr.url });
        });
        appendIssueLog(issueNumber, `MR published: ${mr.url}\nDiff stat:\n${stat}`);
        return { issue_number: issueNumber, mr_iid: mr.number, mr_url: mr.url, commit_message: cm };
    });
}

export async function processReview(exec, issueNumber) {
    return withLock(async () => {
        const rec = readTicket(issueNumber);
        if (!rec || !['pr_open', 'revising'].includes(stageOf(rec)))
            throw new Error(
                `issue #${issueNumber} has no open MR (stage: ${rec ? stageOf(rec) : 'unknown'})`,
            );

        // Supersede check against the upstream GitHub issue (agreed Q19). Inbox cards
        // have no upstream: they are never superseded this way.
        if (rec.source !== 'inbox') {
            const upstream = await githubIssues.issueState(issueNumber);
            if (upstream.state === 'closed') {
                // close_mr goes through the write-ahead queue: a crash before GitLab
                // answers leaves a pending row that re-drives (close is idempotent-ish).
                enqueue('close_mr', issueNumber, {
                    iid: rec.pr_number,
                    reason: 'Upstream issue closed; abandoning automated work.',
                });
                const drained = await drainEffects(effectHandlers());
                // Issue-scoped decision (2026-11-27): rows of OTHER tickets in the same
                // drain must not turn this supersede into a spurious supersede_pending.
                const closeRow = drained.find(
                    (r) => r.kind === 'close_mr' && r.issue === issueNumber,
                );
                if (closeRow?.ok) {
                    withTx((tx) => tx.superseded(rec.id, { type: 'superseded_issue_closed' }));
                    appendIssueLog(issueNumber, 'Superseded: upstream issue closed.');
                    return {
                        issue_number: issueNumber,
                        action: 'superseded',
                        reason: 'upstream issue closed',
                    };
                }
                withTx((tx) =>
                    tx.step(rec.id, {
                        last_error: 'supersede close_mr pending; will re-drive next tick',
                        event: { type: 'supersede_pending' },
                    }),
                );
                return { issue_number: issueNumber, action: 'supersede_pending', effects: drained };
            }
            // Supersede only on a strong signal: an open upstream PR referencing this issue number.
            const { byIssue } = await githubIssues.fixPRs(issueNumber);
            const foreign = byIssue.filter((p) => p.state === 'open');
            if (foreign.length > 0) {
                enqueue('close_mr', issueNumber, {
                    iid: rec.pr_number,
                    reason: `Another upstream PR appears to fix this issue: ${foreign.map((p) => p.url).join(', ')}`,
                });
                const drained = await drainEffects(effectHandlers());
                const closeRow = drained.find(
                    (r) => r.kind === 'close_mr' && r.issue === issueNumber,
                );
                if (closeRow?.ok) {
                    withTx((tx) =>
                        tx.superseded(rec.id, {
                            type: 'superseded_duplicate_pr',
                            prs: foreign.map((p) => p.url),
                        }),
                    );
                    return {
                        issue_number: issueNumber,
                        action: 'superseded',
                        reason: 'duplicate upstream PRs',
                        prs: foreign.map((p) => p.url),
                    };
                }
                withTx((tx) =>
                    tx.step(rec.id, {
                        last_error: 'supersede close_mr pending; will re-drive next tick',
                        event: { type: 'supersede_pending' },
                    }),
                );
                return { issue_number: issueNumber, action: 'supersede_pending', effects: drained };
            }
        }

        // MR notes (review comments) since the last check (agreed Q16). Clears any
        // webhook review_nudge (webhook-design.md@git-history) in the same atomic step —
        // the nudge's only job was to make THIS check happen early.
        const mr = await getMR(rec.pr_number);
        const since = rec.last_review_check ?? rec.updated_at;
        const fresh = await listNewMRNotes(rec.pr_number, since);
        withTx((tx) =>
            tx.step(rec.id, { last_review_check: new Date().toISOString(), review_nudge: null }),
        );

        // Terminal: the internal MR was merged — the human files the upstream PR from
        // the internal repo now (one mail reminder; stage `merged` stops the polling).
        if (mr.state === 'merged') {
            withTx((tx) => {
                const recMerged = tx.step(rec.id, { event: { type: 'mr_merged', url: mr.url } });
                tx.notify(recMerged, 'mr_merged');
            });
            appendIssueLog(issueNumber, `Internal MR merged: ${mr.url} — 请提交上游 PR。`);
            return {
                issue_number: issueNumber,
                action: 'merged',
                mr_url: mr.url,
                next: '从内部 GitLab 提交上游 PR',
            };
        }
        if (mr.state === 'closed') {
            withTx((tx) => tx.mrClosedManually(rec.id));
            return {
                issue_number: issueNumber,
                action: 'needs_human',
                reason: 'MR closed manually',
            };
        }
        // Resume an interrupted revision BEFORE the fresh-notes path (dsbot-lessons
        // §1.8): a started-but-unreported round must not strand the ticket in
        // `revising` — it blocked every later step since planNext returns the active
        // ticket first. Same round, comments re-fetched from just before it started.
        if (stageOf(rec) === 'revising') {
            const pending = interruptedRevision(rec);
            if (!pending) {
                return parkStuckRevision(
                    rec,
                    'revision round pending but its start record is missing',
                );
            }
            let comments = pending.comments;
            let windowNote = 'stored comments';
            if (!comments) {
                const since = resumeWindowStart(rec);
                if (!since) {
                    return parkStuckRevision(
                        rec,
                        'revision round pending but no prior review-check stamp exists to rebuild its comment window',
                    );
                }
                comments = await listNewMRNotes(rec.pr_number, since);
                windowNote = `comments re-fetched from the previous review stamp ${since}`;
            }
            if (comments.length === 0) {
                return parkStuckRevision(
                    rec,
                    `revise round r${pending.round} was interrupted and its trigger comments can no longer be re-fetched from the MR, cannot automatically recover`,
                );
            }
            appendIssueLog(
                issueNumber,
                `恢复被中断的 revise 轮 r${pending.round}（中断不烧轮次；评论来源：${windowNote}，共 ${comments.length} 条）。`,
            );
            return runRevisionRound(exec, rec, {
                round: pending.round,
                comments,
                record: false,
                recoveryNote:
                    '前一次 revise 轮在宿主重启中被中断（未回报即死）。检查工作区/分支现状，接着做完，不要从头重做。',
            });
        }

        if (fresh.length === 0) {
            return {
                issue_number: issueNumber,
                action: 'none',
                new_comments: 0,
                mr_state: mr.state,
            };
        }

        // Revision round (agreed Q11: must produce substantive diff, else stop).
        return runRevisionRound(exec, rec, {
            round: (rec.revision_rounds ?? 0) + 1,
            comments: fresh,
            record: true,
        });
    });
}

// Unrecoverable revising state: park for the human (revision_noop → needs_human)
// instead of spinning empty stamps forever and starving every later step.
function parkStuckRevision(rec, reason) {
    withTx((tx) => {
        const r = tx.step(rec.id, { last_error: reason, event: { type: 'revision_noop' } });
        tx.notify(r, 'needs_human');
    });
    appendIssueLog(rec.number, `Revise 轮无法恢复：${reason} → 转人工。`);
    return { issue_number: rec.number, action: 'needs_human', reason };
}

// One revise round (agreed Q11: must produce substantive diff, else stop).
// record=false on resume: the interrupted attempt already recorded its start.
async function runRevisionRound(
    exec,
    rec,
    { round: revisionRound, comments, recoveryNote, record },
) {
    const issueNumber = rec.number;
    if (record)
        withTx((tx) =>
            tx.revisionStarted(rec.id, {
                round: revisionRound,
                comments: comments.length,
                notes: comments,
            }),
        );
    let result;
    try {
        result = await runWorker(exec, {
            issueNumber,
            round: revisionRound,
            mode: 'revise',
            comments,
            context: {
                issue: { number: issueNumber, title: rec.title },
                last_fix: rec.last_fix,
                revision_round: revisionRound,
            },
            worktree: rec.worktree,
            branch: rec.branch,
            litTarget: config.litTarget,
            memory_md: memoryBlock(String(rec.title ?? '')),
            buildDir: config.buildRoot + '/issue-' + issueNumber,
            recovery: recoveryNote,
        });
    } catch (err) {
        withTx((tx) =>
            tx.step(rec.id, { last_error: String(err.message), event: { type: 'revision_error' } }),
        );
        throw err;
    }
    if (!result) {
        withTx((tx) =>
            tx.step(rec.id, {
                last_error: 'revision agent produced no valid structured result',
                event: { type: 'revision_agent_failed' },
            }),
        );
        return {
            issue_number: issueNumber,
            action: 'revision_failed',
            reason: 'agent produced no valid structured result; comments remain flagged for the next poll',
        };
    }

    if (result.status === 'completed' && result.tests_passed) {
        // Reconcile with git reality before recording the round (dsbot-lessons §1.8):
        // a resumed round may find the interrupted attempt already committed (dirty
        // check — commitAll used to throw "nothing to commit" and kill the whole
        // step with no revision event) or already pushed (push is idempotent,
        // --force-with-lease no-ops when remote matches). Commit only what exists,
        // always push, then report the round — all three shapes converge here.
        let stat = '';
        if (isDirty(rec.worktree)) {
            stat = commitAll({
                dir: rec.worktree,
                message: `${rec.last_fix?.commit_message ?? `[LoongArch] fix issue #${issueNumber}`} (revision ${revisionRound})`,
            });
        }
        // The push rides the write-ahead queue (AGENTS.md 硬规则 5, 2026-11-27):
        // the intent is on disk before the state transition, and a failed push
        // retries via the queue's backoff instead of burning another worker model
        // call on the interrupted-revision resume path (the old direct pushBranch
        // call threw out of the step and stranded the round in revising).
        enqueue('push_branch', issueNumber, { worktree: rec.worktree, branch: rec.branch });
        withTx((tx) => tx.revisionReported(rec.id, { round: revisionRound, result }));
        const drained = await drainEffects(effectHandlers());
        const push = drained.find((r) => r.kind === 'push_branch' && r.issue === issueNumber);
        const pushPending = Boolean(push && !push.ok);
        appendIssueLog(
            issueNumber,
            `Revision ${revisionRound} reported; push ${pushPending ? 'PENDING (re-driving via the effects queue)' : 'settled'}.
${JSON.stringify(result, null, 2).slice(0, 3000)}`,
        );
        return {
            issue_number: issueNumber,
            action: 'revision_pushed',
            round: revisionRound,
            summary: result.summary,
            diff_stat: result.diff_stat || stat,
            push_pending: pushPending,
        };
    }
    withTx((tx) => tx.revisionReported(rec.id, { round: revisionRound, result }));
    const noOp = result.status === 'no_substantive_change';
    return { issue_number: issueNumber, action: noOp ? 'needs_human' : 'tests_failed', result };
}

export async function resumeIssue(exec, issueNumber, note) {
    return withLock(async () => {
        const rec = readTicket(issueNumber);
        if (!rec) throw new Error(`issue #${issueNumber} not in pipeline state`);
        // Entry stages: needs_human (a fresh rescue request) OR fixing with a pending
        // rescue (planNext routes an interrupted rescue_started here — 2026-11-27;
        // the old guard only accepted needs_human, so a crashed rescue could only be
        // picked up as a fix round, silently dropping the rescue mode and the note).
        const pending = rescuePending(rec);
        const stage = stageOf(rec);
        if (stage !== 'needs_human' && !(stage === 'fixing' && pending)) {
            throw new Error(
                `issue #${issueNumber} is at stage ${stage}; resume applies to needs_human (or an interrupted rescue round)`,
            );
        }
        // Crash-loop cap (same budget as nextFixRound's interrupted attempts): a
        // rescue gate that died before reporting twice must not be re-driven blindly
        // forever — park it; a fresh rescue request from the panel starts over.
        if (pending && (rec.interrupted_attempts ?? 0) >= 2) {
            withTx((tx) =>
                tx.step(rec.id, {
                    last_error:
                        'rescue gate was interrupted 3 times without reporting; parked — inspect the host, then click 送回质量门 to start a fresh rescue',
                    event: { type: 'rescue_failed' },
                }),
            );
            appendIssueLog(
                issueNumber,
                'Rescue parked: the gate kept dying before reporting (interrupted-attempt cap).',
            );
            return {
                issue_number: issueNumber,
                rescue: 'parked',
                next: 'needs_human',
                reason: 'interrupted too many times',
            };
        }
        if (!rec.worktree || !existsSync(rec.worktree))
            throw new Error(`issue #${issueNumber} has no worktree to verify`);
        const issueData = JSON.parse(readIssueFile(issueNumber, 'issue.json') ?? '{}');
        // Round numbering: an interrupted rescue resumes its SAME round (an
        // interrupted attempt must not burn a round — same rule as nextFixRound); a
        // fresh rescue allocates the next round.
        const round = pending ? Math.max(1, rec.fix_rounds ?? 1) : (rec.fix_rounds ?? 0) + 1;
        // The rescue note lives on the rescue_started event: a resume after a host
        // restart recovers the human's handoff note from there instead of losing it.
        const lastRescue = [...(rec.events ?? [])]
            .reverse()
            .find((e) => e.type === 'rescue_started');
        const noteText = note ?? lastRescue?.note ?? rec.last_error ?? undefined;
        withTx((tx) =>
            tx.workerStarted(rec.id, { round, rescue: true, note: noteText, interrupted: pending }),
        );

        const issue = {
            number: issueNumber,
            title: issueData.title,
            body: issueData.body,
            url: issueData.url,
        };
        let verdict;
        try {
            verdict = await runChecker(exec, {
                issueNumber,
                round,
                mode: 'rescue',
                issue,
                worktree: rec.worktree,
                buildDir: config.buildRoot + '/issue-' + issueNumber,
                litTarget: config.litTarget,
                rescueNote: noteText,
                memory_md: memoryBlock(String(issueData.title ?? '')),
            });
        } catch (err) {
            withTx((tx) =>
                tx.step(rec.id, {
                    last_error: `rescue gate errored: ${err.message}`,
                    event: { type: 'rescue_failed' },
                }),
            );
            throw err;
        }
        const pass = verdict?.verdict === 'approve' && verdict?.tests_passed === true;
        withTx((tx) => tx.rescueResult(rec.id, { pass, verdict }));
        appendIssueLog(
            issueNumber,
            `Rescue gate: ${pass ? 'PASSED' : 'FAILED'}\n${JSON.stringify(verdict, null, 2).slice(0, 3000)}`,
        );
        return {
            issue_number: issueNumber,
            rescue: pass ? 'passed' : 'failed',
            next: pass ? 'publish_pr' : 'needs_human',
            verdict,
        };
    });
}

// The step registry tick.js dispatches on (design-v3 §6).
export const steps = {
    triage_issue: triageIssue,
    fix_issue: fixIssue,
    publish_pr: publishPr,
    process_review: processReview,
    resume_issue: resumeIssue,
};

// ============================================================================
// Upstream issue poll (shared by the poll tool and the UI API: one implementation,
// two entry points). L2: runs under the pipeline lock (it writes state).
// ============================================================================

// L7-adjacent (2026-11-27): an upstream issue that was closed (→ superseded) and
// later REOPENED becomes visible in discovery again — re-admit it once via the
// bounded-retriage event, or it would stay superseded forever (L7 only covers
// skipped/needs_human). No loop: a re-superseded ticket lands in skipped (dup-PR
// gate) which discovery never re-opens; 'merged' is terminal success and is
// deliberately NOT re-admitted. Pure: exported for tests/sources.spec.js.
export function reopenCandidates(items, state) {
    const byNumber = new Map();
    for (const t of Object.values(state.tickets ?? {})) byNumber.set(t.number, t);
    return items.filter((i) => stageOf(byNumber.get(i.number) ?? {}) === 'superseded');
}

export async function pollUpstreamIssues() {
    return withLock(async () => {
        // Inbox source, two-phase commit (2026-11-27): phase 1 applies the
        // discovered-facts (the card_file claim becomes durable here); phase 2
        // (after the state tx saved) writes the artifact and moves the card to
        // processed/. A crash anywhere heals on the next poll: discover() skips
        // claimed files, backfillArtifacts() rewrites the artifact from the card,
        // commit() finishes the interrupted move. The old flow renamed the card
        // INSIDE the tx — a crash between rename and save lost the card.
        inboxBackfill(loadState());
        const inboxResult = withTx((tx) => {
            const { facts, cards, stale, errors } = inbox.discover(tx.state);
            for (const f of facts) tx.discovered(f.trigger, f.card);
            if (cards.length)
                tx.log('inbox_ingested', {
                    count: cards.length,
                    items: cards.map((c) => ({ number: c.number, title: c.title, file: c.file })),
                });
            return { ingested: [...cards, ...stale], errors };
        });
        inboxCommit(inboxResult.ingested);
        let items = [];
        try {
            items = await githubIssues.discover();
            recordHealth('github_api', true);
        } catch (err) {
            // ghJson already records per-call; this covers the poll round as a whole.
            recordHealth('github_api', false, err.message);
            throw err;
        }
        const fresh = withTx((tx) => {
            const known = new Set(Object.values(tx.state.tickets).map((t) => t.number));
            const added = items.filter((i) => !known.has(i.number));
            for (const i of added) {
                tx.discovered(
                    { source: 'github-issue', key: i.number },
                    { title: i.title, url: i.url, event: { title: i.title } },
                );
                writeIssueFile(i.number, 'issue.json', i);
            }
            // (see reopenCandidates for the no-loop argument). Applied in the same tx
            // as the poll bookkeeping.
            const reopened = reopenCandidates(items, tx.state);
            for (const i of reopened) {
                tx.step(`github-issue:${i.number}`, {
                    event: {
                        type: 'retriage_queued',
                        comments: 0,
                        reason: 'upstream issue is open again — re-admitted from superseded',
                    },
                });
            }
            if (reopened.length)
                tx.log('superseded_reopened', { items: reopened.map((i) => i.number) });
            tx.log('poll_issues', {
                seen: items.length,
                added: added.length,
                reopened: reopened.length,
            });
            return { added, reopened };
        });
        await retriageFromUpstreamActivity();
        // Forward-mode upstream sync (throttled to 30 min inside): GitLab main follows upstream.
        let sync = { synced: false, reason: 'skipped' };
        try {
            sync = ensureUpstreamSynced();
            recordHealth('main_sync', sync.synced, sync.reason);
        } catch (err) {
            sync = { synced: false, reason: String(err.message).slice(0, 200) };
            recordHealth('main_sync', false, sync.reason);
        }
        return {
            polled: items.length,
            added: fresh.added.map((i) => ({ number: i.number, title: i.title })),
            reopened: fresh.reopened.map((i) => i.number),
            gitlab_main_sync: sync,
            inbox: inboxResult,
        };
    });
}

// L7 (superagent lesson: new messages on a thread can re-open evaluation, bounded):
// skipped / needs_human upstream tickets get their fresh comments folded in. A
// skipped ticket with new evidence goes back to the queue ONCE (retriage_count cap
// keeps this loop-free); a needs_human ticket gets the comments into its rescue
// handoff materials via log.md. Per-ticket read failures stay local to the ticket.
async function retriageFromUpstreamActivity() {
    const candidates = Object.values(loadState().tickets).filter(
        (rec) =>
            rec.source !== 'inbox' &&
            ['skipped', 'needs_human'].includes(stageOf(rec)) &&
            rec.number >= 0 &&
            rec.number < INTERNAL_NUMBER_BASE,
    );
    for (const rec of candidates) {
        try {
            const { since, comments } = await githubIssues.commentsSince(rec);
            withTx((tx) => {
                tx.step(rec.id, {
                    last_upstream_comment_check: new Date().toISOString(),
                    ...(comments.length === 0
                        ? {}
                        : stageOf(rec) === 'skipped' && (rec.retriage_count ?? 0) < 1
                          ? {
                                retriage_count: (rec.retriage_count ?? 0) + 1,
                                event: { type: 'retriage_queued', comments: comments.length },
                            }
                          : { event: { type: 'upstream_activity', comments: comments.length } }),
                });
            });
            if (comments.length) {
                appendIssueLog(
                    rec.number,
                    `Upstream comments since ${since}:\n` +
                        comments.map((c) => `- ${c.at} @${c.user}: ${c.body}`).join('\n'),
                );
            }
        } catch (err) {
            withTx((tx) =>
                tx.step(rec.id, { last_upstream_error: String(err.message).slice(0, 160) }),
            );
        }
    }
}

// ============================================================================
// DSH tool wrappers: thin — parse args, call the step / plan / poll, print JSON.
// ============================================================================

export function definePipelineTools(defineToolRaw) {
    // dsh-tools' defineTool requires an output spec unconditionally (reads output.render
    // at line ~314); give every pipeline tool a plain-text output by default.
    const stringOutput = {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: String(value) }],
    };
    const defineTool = (def) => defineToolRaw({ ...def, output: def.output ?? stringOutput });
    return [
        defineTool({
            name: 'llvm_pipeline_tick',
            description:
                'THE pipeline driver (design-v3 §6): advance exactly one step. Drains pending remote effects first, then executes the single next action chosen by the decision table (triage / fix / publish / process_review / rescue). ' +
                'Scheduled tick prompts only need to call this and report the returned `action` — no routing judgment, no other tool.',
            parameters: {},
            async execute(_args, exec) {
                const { tick } = await import('./tick.js');
                return textOut(await tick(exec));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_next_action',
            description:
                'READ-ONLY preview of what llvm_pipeline_tick would do next (same decision table, zero state changes). ' +
                'Use it to inspect the pipeline or pre-verify a manual step; to actually advance, call llvm_pipeline_tick. ' +
                'Possible actions: paused, busy, configure_gitlab, drain_effects, triage_issue, fix_issue, resume_issue, publish_pr, process_review, needs_human, idle.',
            parameters: {},
            async execute(_args, _exec) {
                // Same output contract as every other pipeline tool: a JSON string. A raw
                // object fails the default string output schema ("value" must be a string).
                return textOut(planNext(loadState()));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_poll_issues',
            description: `Poll upstream ${config.upstreamRepo} for open LoongArch bug issues (labels: ${config.labels.join(', ')}), dedupe against pipeline state, add new candidates as 'discovered'. Does NOT triage. Anonymous GitHub REST, no token needed.`,
            parameters: {},
            async execute(_args, _exec) {
                return textOut(await pollUpstreamIssues());
            },
        }),

        defineTool({
            name: 'llvm_pipeline_triage_issue',
            description: `Triage one discovered upstream issue against the four agreed criteria (LoongArch backend bug / not feature or RFC / reproduction evidence / no duplicate upstream PR). Verdict and rationale are recorded in pipeline state for audit.`,
            parameters: {
                issue_number: {
                    type: 'number',
                    required: true,
                    description: 'Upstream issue number',
                },
            },
            async execute(args, exec) {
                return textOut(await triageIssue(exec, args.issue_number));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_fix_issue',
            description: `Fix one accepted issue in its dedicated worktree (branch ${'ai/llvm-issue-N'}): analyst -> implementer (runs the lit quality gate, target: ${config.litTarget}) -> independent AI review. On success the branch is ready to publish; on failure the branch is preserved and state allows up to ${config.maxAutoFixRounds} rounds.`,
            parameters: {
                issue_number: {
                    type: 'number',
                    required: true,
                    description: 'Upstream issue number',
                },
            },
            async execute(args, exec) {
                return textOut(await fixIssue(exec, args.issue_number));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_publish_pr',
            description: `Commit the reviewed patch on its ai/* branch, push it to ${config.gitlabProject} on ${config.gitlabUrl} (GitLab PAT), open a Merge Request against ${config.gitlabTargetBranch}, and generate the upstream submission package (commit message + PR description) for human review. Never touches the upstream repo; the upstream description contains no internal links.`,
            parameters: {
                issue_number: {
                    type: 'number',
                    required: true,
                    description: 'Upstream issue number',
                },
            },
            async execute(args, exec) {
                return textOut(await publishPr(exec, args.issue_number));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_process_review',
            description: `Check the open MR for one issue: (a) supersede check — upstream GitHub issue closed or fixed by someone else => abandon, close the MR, mark superseded; (b) fetch new MR notes since the last check; if any, run the revision workflow, commit and push the update; otherwise report clean. Also detects a merged MR (terminal: file the upstream PR).`,
            parameters: {
                issue_number: {
                    type: 'number',
                    required: true,
                    description: 'Upstream issue number',
                },
            },
            async execute(args, exec) {
                return textOut(await processReview(exec, args.issue_number));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_resume_issue',
            description: `Rescue protocol (Q20-A): a human edited the worktree of a needs_human issue. Re-run the quality gate — build + ${'lit'} + independent rescue review — on the current worktree state; the gate is NOT exempted because a human wrote the code. On pass the issue moves to publishing; on fail it returns to needs_human with the findings.`,
            parameters: {
                issue_number: {
                    type: 'number',
                    required: true,
                    description: 'Upstream issue number (or internal 900000+ number)',
                },
                note: {
                    type: 'string',
                    description:
                        'What the human changed / where to look; passed to the rescue reviewer',
                },
            },
            async execute(args, exec) {
                return textOut(await resumeIssue(exec, args.issue_number, args.note));
            },
        }),

        defineTool({
            name: 'llvm_pipeline_daily_summary',
            description:
                'Send the daily digest email (Q14-C): stage distribution, items waiting for the human, items ready for upstream submission, fixing queue, and recent events. Also returns the digest as JSON.',
            parameters: {},
            async execute(_args, _exec) {
                const { dailySummary } = await import('./notify.js');
                const result = await dailySummary();
                return textOut(result);
            },
        }),

        defineTool({
            name: 'llvm_pipeline_drain_effects',
            description:
                'Re-drive the pending write-ahead side effects (push_branch / create_mr / close_mr / notify / notify_im) left by an interrupted publish, supersede or notification. All handlers are idempotent: an already-open MR short-circuits, an already-pushed branch is up-to-date; rows in backoff (due_at in the future) are skipped until due.',
            parameters: {},
            async execute(_args, _exec) {
                return withLock(async () => textOut(await drainOnce()));
            },
        }),

        defineTool({
            // Pipeline memory (dsbot-lessons §1.8, 按需读): list/add/retire/restore.
            // The operator (or the tick session, told in natural language) records past
            // lessons here; gate/worker/checker prompts get capped recall automatically.
            name: 'llvm_pipeline_memory',
            description:
                'Pipeline memory: past lessons injected into every role prompt. action=list (default; shows pinned/active/retired counts + entries), add (text, optional until ISO date, optional pinned=true — 常驻条目进每个提示词，慎用), retire (id — soft archive, undoable), restore (id — bring back from the archive).',
            parameters: {
                // DSH value-schema DSL (property map, NOT raw JSON Schema — the object form
                // fails schema compilation and the whole plugin fails to activate).
                action: {
                    type: 'string',
                    enum: ['list', 'add', 'retire', 'restore'],
                    description: 'default list',
                },
                text: { type: 'string', description: 'add: 教训正文（≤240 字，自动截断）' },
                until: { type: 'string', description: 'add: 可选 ISO 过期时间，到期自动软归档' },
                pinned: {
                    type: 'boolean',
                    description: 'add: true = 常驻条目（进每个提示词，慎用）',
                },
                id: { type: 'string', description: 'retire/restore: 条目 id（mem-…）' },
            },
            async execute(args = {}) {
                const mem = await import('./memory.js');
                const action = String(args.action ?? 'list');
                if (action === 'add')
                    return textOut(
                        mem.appendMemory(args.text, {
                            source: 'tick-session',
                            until: args.until ?? null,
                            pinned: Boolean(args.pinned),
                        }),
                    );
                if (action === 'retire') return textOut(mem.retireMemory(String(args.id ?? '')));
                if (action === 'restore') return textOut(mem.restoreMemory(String(args.id ?? '')));
                return textOut(mem.memorySummary());
            },
        }),

        defineTool({
            name: 'llvm_pipeline_status',
            description:
                'Summarize the whole pipeline: per-issue stage table, recent history, and anything that needs the human.',
            parameters: {},
            async execute(_args, _exec) {
                const state = loadState();
                const tickets = Object.values(state.tickets).map((i) => ({
                    number: i.number,
                    title: i.title,
                    stage: stageOf(i),
                    mr: i.pr_url,
                    rounds: { fix: i.fix_rounds ?? 0, revision: i.revision_rounds ?? 0 },
                    updated_at: i.updated_at,
                }));
                const needsHuman = tickets.filter((i) => i.stage === 'needs_human');
                return textOut({
                    config: {
                        upstream: config.upstreamRepo,
                        gitlab: `${config.gitlabUrl}/${config.gitlabProject}`,
                        lit_target: config.litTarget,
                        serial_queue: true,
                    },
                    auth: {
                        gitlab: gitlabConfigured() ? 'token-present' : 'token-missing',
                    },
                    paused: Boolean(config.paused),
                    publish_mode: String(config.publishMode ?? 'auto'),
                    lock: lockInfo(),
                    problems: healthProblems(),
                    issues: tickets,
                    needsHuman,
                    effects: effectsSummary(),
                    recent_history: (state.history ?? []).slice(-10),
                    state_file: config.pipelineHome + '/pipeline-state.json',
                });
            },
        }),
    ];
}

function summarize(text) {
    const first = String(text ?? '')
        .split(/[.\n。]/)[0]
        .trim();
    return first.length > 72 ? first.slice(0, 69) + '...' : first || 'fix issue';
}
