import { makeWorkItem, makeRun, makeTask, makePatchSet, assert, now, id } from '../domain/model.js';
import { deriveRunStatus, assertTaskTransition } from '../domain/workflow.js';
import { submitReview, createApproval, patchsetGate } from '../domain/review.js';
import { emit, enqueue, audit } from './store.js';
import { stageOf } from '../../pipeline/stage.js';
const clearLease = (task) => {
    task.lease_id = null;
    task.lease_owner = null;
    task.lease_expires_at = null;
};

// Old runs predate run.patchset_id. An unambiguous run-local patch can be
// pinned on their next claim; a work item's newest patch is never a fallback.
function runPatch(state, run) {
    if (run.patchset_id) return state.patchsets[run.patchset_id];
    const patches = Object.values(state.patchsets).filter((p) => p.run_id === run.id);
    return patches.length === 1 ? patches[0] : null;
}

function isReady(state, task) {
    return (
        ['pending', 'ready'].includes(task.status) &&
        (task.depends_on ?? []).every((dep) =>
            ['succeeded', 'skipped'].includes(state.tasks[dep]?.status),
        )
    );
}

function createPatch(state, input) {
    assert(state.work_items[input.work_item_id], 'work item not found', 'NOT_FOUND');
    if (input.run_id) {
        const run = state.workflow_runs[input.run_id];
        assert(run, 'workflow run not found', 'NOT_FOUND');
        assert(
            run.work_item_id === input.work_item_id,
            'workflow run belongs to another work item',
        );
    }
    const prior = Object.values(state.patchsets)
        .filter((p) => p.work_item_id === input.work_item_id)
        .sort((a, b) => b.sequence - a.sequence)[0];
    const patch = makePatchSet({
        ...input,
        sequence: prior ? prior.sequence + 1 : 1,
        supersedes_patchset_id: prior?.id ?? null,
    });
    state.patchsets[patch.id] = patch;
    emit(state, 'PatchSetCreated', patch.id, {
        work_item_id: patch.work_item_id,
        diff_sha256: patch.diff_sha256,
        sequence: patch.sequence,
    });
    audit(state, input.created_by ?? 'system', 'patchset.create', 'patchset', patch.id, {
        work_item_id: patch.work_item_id,
        sequence: patch.sequence,
    });
    return patch;
}

function saveReview(state, patchsetId, input) {
    const row = submitReview(state, patchsetId, input);
    emit(state, 'ReviewSubmitted', row.id, {
        patchset_id: patchsetId,
        kind: row.kind,
        status: row.status,
    });
    return row;
}

function saveCheck(state, patchsetId, input, task = null) {
    const patch = state.patchsets[patchsetId];
    assert(patch, 'patchset not found', 'NOT_FOUND');
    assert(['passed', 'failed', 'skipped'].includes(input.status), 'invalid quality check status');
    assert(Array.isArray(input.evidence ?? []), 'quality check evidence must be an array');
    assert(
        input.status !== 'passed' || (input.evidence ?? []).length > 0,
        'passed quality checks require evidence',
        'QUALITY_EVIDENCE_REQUIRED',
    );
    const check = {
        id: id('check'),
        patchset_id: patchsetId,
        patch_sha256: patch.diff_sha256,
        check_type: input.check_type ?? 'llvm-test',
        status: input.status,
        command: input.command ?? '',
        head_commit_sha: task ? patch.head_commit_sha : null,
        task_id: task?.id ?? null,
        environment_fingerprint: input.environment_fingerprint ?? null,
        exit_code: input.exit_code ?? null,
        summary: input.summary ?? '',
        evidence: input.evidence ?? [],
        created_at: now(),
    };
    state.quality_checks[check.id] = check;
    emit(state, 'QualityCheckRecorded', check.id, {
        patchset_id: patchsetId,
        status: check.status,
        check_type: check.check_type,
    });
    return check;
}

// Ordered domain events are the source of attempt history, including old runs.
function taskAttempts(events) {
    const history = new Map();
    for (const event of events) {
        if (event.type !== 'TaskTransitioned') continue;
        const {
            from,
            to,
            attempt_count,
            input_summary,
            output,
            error,
            session_id,
            retry_scheduled,
        } = event.payload;
        if (to === 'running') {
            const attempts = history.get(event.aggregate_id) ?? [];
            attempts.push({
                number: attempt_count ?? attempts.length + 1,
                status: 'running',
                started_at: event.occurred_at,
                input_summary: input_summary ?? null,
            });
            history.set(event.aggregate_id, attempts);
        } else if (from === 'running') {
            const attempt = history.get(event.aggregate_id)?.at(-1);
            if (!attempt) continue;
            attempt.finished_at = event.occurred_at;
            attempt.duration_ms = Math.max(
                0,
                Date.parse(attempt.finished_at) - Date.parse(attempt.started_at),
            );
            attempt.status = to === 'pending' ? 'failed' : to;
            attempt.output = output ?? null;
            attempt.error = error ?? null;
            attempt.session_id = session_id ?? null;
            attempt.retry_scheduled = Boolean(retry_scheduled ?? to === 'pending');
        }
    }
    return history;
}

function updateTask(state, run, task, to, result) {
    assertTaskTransition(task.status, to);
    const from = task.status;
    const startedAt = from === 'running' ? task.updated_at : null;
    task.status = to;
    task.updated_at = now();
    if (to !== 'running') clearLease(task);
    if (to === 'running') task.attempt_count++;
    if (result.output !== undefined) task.output = result.output;
    if (result.error !== undefined) task.error = result.error;
    else if (to === 'succeeded') task.error = null;
    if (result.session_id) {
        task.session_id = result.session_id;
        state.sessions ??= {};
        state.sessions[result.session_id] = {
            id: result.session_id,
            work_item_id: run.work_item_id,
            run_id: task.run_id,
            task_id: task.id,
            agent_role: task.owner_role,
            started_at: startedAt,
            attempt_count: task.attempt_count || null,
            status: result.output?.status ?? to,
            created_at: state.sessions[result.session_id]?.created_at ?? now(),
            updated_at: now(),
        };
    }
    emit(state, 'TaskTransitioned', task.id, { from, to, ...result });
    const tasks = Object.values(state.tasks).filter((other) => other.run_id === task.run_id);
    if (run.status !== 'paused') run.status = deriveRunStatus(tasks);
    run.updated_at = now();
    if (run.status === 'running') run.started_at ??= now();
    if (['succeeded', 'failed', 'cancelled'].includes(run.status)) run.finished_at = now();
    return { task, run };
}

export class PlatformService {
    constructor(store, registry, pipelineLoader = null, pipelineIo = {}) {
        this.store = store;
        this.registry = registry;
        this.pipelineLoader = pipelineLoader;
        this.pipelineIo = pipelineIo;
    }
    async createWorkItem(input) {
        return this.store.transaction((s) => {
            if (input.dedupe_key) {
                const old = Object.values(s.work_items).find(
                    (x) => x.dedupe_key === input.dedupe_key,
                );
                if (old) return old;
            }
            const w = makeWorkItem(input);
            s.work_items[w.id] = w;
            emit(s, 'WorkItemCreated', w.id, { kind: w.kind, title: w.title });
            audit(s, w.created_by, 'work_item.create', 'work_item', w.id, {
                kind: w.kind,
                priority: w.priority,
            });
            return w;
        });
    }
    executionRelease(run) {
        const release = this.registry.release(run.workflow_id, run.workflow_version);
        assert((release?.digest ?? null) === (run.execution_contract?.digest ?? null),
            'the pinned execution contract is unavailable; restore its Git release', 'CONFLICT');
        return release;
    }
    async startRun(workItemId, workflowId, version = 1, opts = {}, { scheduled = false } = {}) {
        return this.store.transaction((s) => {
            if (opts.idempotency_key && s.idempotency[opts.idempotency_key]) {
                const existing = s.workflow_runs[s.idempotency[opts.idempotency_key]];
                if (existing)
                    return {
                        run: existing,
                        tasks: Object.values(s.tasks).filter((t) => t.run_id === existing.id),
                        replayed: true,
                    };
            }
            const w = s.work_items[workItemId];
            assert(w, 'work item not found', 'NOT_FOUND');
            assert(
                !['done', 'cancelled', 'archived'].includes(w.status),
                'work item is not active',
            );
            const d = this.registry.get(workflowId, version);
            const r = makeRun(w, d, opts);
            const release = this.registry.release(d.id, d.version);
            if (release) r.execution_contract = { digest: release.digest, manifest: release.manifest };
            if (opts.parent_run_id) {
                const parent = s.workflow_runs[opts.parent_run_id];
                assert(parent && parent.workflow_id === d.id && parent.workflow_version === d.version
                    && parent.work_item_id === w.id
                    && parent.execution_contract?.digest === r.execution_contract?.digest,
                    'retry must reuse the original execution contract', 'CONFLICT');
            }
            if (scheduled) r.scheduled_dispatch = true;
            s.workflow_runs[r.id] = r;
            if (opts.idempotency_key) s.idempotency[opts.idempotency_key] = r.id;
            const taskMap = new Map();
            for (const spec of d.tasks) {
                const t = makeTask(r, { ...spec, depends_on: [] });
                t.definition_task_id = spec.id;
                taskMap.set(spec.id, t);
                s.tasks[t.id] = t;
            }
            for (const spec of d.tasks) {
                const t = taskMap.get(spec.id);
                t.depends_on = (spec.depends_on ?? []).map((k) => taskMap.get(k).id);
            }
            w.status = 'active';
            w.version++;
            w.updated_at = now();
            emit(s, 'WorkflowRunStarted', r.id, {
                work_item_id: w.id,
                workflow_id: d.id,
                version: d.version,
            });
            audit(s, opts.created_by ?? 'system', 'workflow.start', 'workflow_run', r.id, {
                work_item_id: w.id,
                workflow_id: d.id,
                version: d.version,
            });
            enqueue(s, 'workflow.run_requested', r.id, { run_id: r.id }, `run:${r.id}:start`);
            return { run: r, tasks: Object.values(s.tasks).filter((t) => t.run_id === r.id) };
        });
    }
    async claimNextTask(
        runId,
        {
            owner = `worker-${process.pid}`,
            leaseMs = 60 * 60 * 1000,
            isolatedAttempt = false,
            scheduled = false,
        } = {},
    ) {
        return this.store.transaction((state) => {
            const time = Date.now();
            const allTasks = Object.values(state.tasks);
            if (scheduled) {
                if (!state.automation?.auto_fix_enabled) return null;
                if (
                    allTasks.some(
                        (t) =>
                            t.scheduled_claim &&
                            t.status === 'running' &&
                            Date.parse(t.lease_expires_at) > time,
                    )
                )
                    return null;
                const runnable = Object.values(state.workflow_runs)
                    .filter(
                        (run) =>
                            (run.scheduled_dispatch ||
                                state.schedule_runs?.[run.schedule_run_id]?.result?.run_id ===
                                    run.id) &&
                            run.dispatch_status === 'ready' &&
                            ['queued', 'running'].includes(run.status) &&
                            !state.work_items[run.work_item_id]?.pipeline_ticket_id,
                    )
                    .sort((a, b) => a.created_at.localeCompare(b.created_at));
                runId = runnable.find((run) => {
                    const tasks = allTasks.filter((task) => task.run_id === run.id);
                    const active = tasks.find((task) => task.status === 'running');
                    return active
                        ? !(Date.parse(active.lease_expires_at) > time)
                        : tasks.some((task) => isReady(state, task));
                })?.id;
                if (!runId) return null;
            }
            const run = state.workflow_runs[runId];
            assert(run, 'run not found', 'NOT_FOUND');
            if (
                ['paused', 'cancelled', 'succeeded', 'failed', 'waiting_human'].includes(run.status)
            )
                return null;
            const release = this.executionRelease(run);
            const tasks = allTasks.filter((t) => t.run_id === runId);
            const active = tasks.find((t) => t.status === 'running');
            if (active) {
                if (Date.parse(active.lease_expires_at) > time) return null;
                // Old implementation attempts shared the operator's worktree. Their late
                // processes may still be writing there, so require an operator decision.
                const legacyWriter =
                    active.task_type === 'implementation' && !active.isolated_attempt;
                const exhausted =
                    active.attempt_count >= Number(active.retry_policy?.max_attempts ?? 2);
                const status = legacyWriter ? 'waiting_human' : exhausted ? 'failed' : 'pending';
                updateTask(state, run, active, status, { error: 'task lease expired' });
                emit(state, 'TaskLeaseExpired', active.id, {
                    attempt_count: active.attempt_count,
                    exhausted,
                    requeued: status === 'pending',
                });
                if (status !== 'pending') return null;
            }
            const task = tasks.find((t) => isReady(state, t));
            if (!task) {
                run.status = deriveRunStatus(tasks);
                run.updated_at = now();
                return null;
            }
            const patch = runPatch(state, run);
            if (patch) run.patchset_id ??= patch.id;
            if (task.status === 'pending') updateTask(state, run, task, 'ready', {});
            task.lease_id = id('lease');
            task.lease_owner = owner;
            task.lease_expires_at = new Date(time + leaseMs).toISOString();
            task.patchset_id = patch?.id ?? null;
            task.isolated_attempt = isolatedAttempt;
            task.scheduled_claim = scheduled;
            const dependencies = (task.depends_on ?? [])
                .map((depId) => state.tasks[depId])
                .filter(Boolean);
            updateTask(state, run, task, 'running', {
                lease_owner: owner,
                attempt_count: task.attempt_count + 1,
                input_summary: {
                    acceptance_criteria: task.acceptance_criteria,
                    artifacts: task.input_artifacts,
                    dependencies: dependencies.map((dep) => ({
                        id: dep.id,
                        title: dep.title,
                        status: dep.status,
                    })),
                    patchset_id: patch?.id ?? null,
                },
            });
            const artifacts = {};
            for (const key of release?.roles[task.task_type]?.inputs ?? []) {
                if (key === 'implementation_plan') {
                    artifacts[key] = dependencies.find((dep) => dep.task_type === 'triage'
                        && dep.status === 'succeeded')?.output?.implementation_plan;
                } else if (key === 'patchset' && patch) {
                    const { id, base_commit_sha, head_commit_sha, diff_sha256, diff } = patch;
                    artifacts[key] = { id, base_commit_sha, head_commit_sha, diff_sha256, diff };
                } else if (key === 'verification' && patch) {
                    const verify = dependencies.find((dep) => dep.task_type === 'verification');
                    artifacts[key] = Object.values(state.quality_checks ?? {}).find((check) =>
                        check.patchset_id === patch.id && check.patch_sha256 === patch.diff_sha256
                        && check.head_commit_sha === patch.head_commit_sha && check.status === 'passed'
                        && verify?.status === 'succeeded' && check.task_id === verify.id);
                }
            }
            return { ...task, patchset: patch, artifacts, execution_contract_sha256: release?.digest };
        });
    }
    async transitionTask(taskId, to, result = {}) {
        return this.store.transaction((state) => {
            const task = state.tasks[taskId];
            assert(task, 'task not found', 'NOT_FOUND');
            const run = state.workflow_runs[task.run_id];
            if (run.status === 'cancelled') return { task, run, ignored: true };
            assert(!task.lease_id, 'leased task requires the current attempt', 'CONFLICT');
            if (to === 'succeeded' && run.workflow_id === 'llvm.issue-fix') {
                assert(
                    task.task_type === 'human_checkpoint',
                    'use the workflow runner to complete this task',
                    'INVALID_TRANSITION',
                );
                this.#assertPatchApproved(state, run, task);
            }
            return updateTask(state, run, task, to, result);
        });
    }
    async finishTask(taskId, leaseId, to, result, { snapshot, check, review } = {}) {
        return this.store.transaction((state) => {
            const task = state.tasks[taskId];
            assert(task, 'task not found', 'NOT_FOUND');
            const run = state.workflow_runs[task.run_id];
            // Match the current claim before recording artifacts, as in OutboxWorker.drain.
            if (
                run.status === 'cancelled' ||
                task.status !== 'running' ||
                !leaseId ||
                task.lease_id !== leaseId ||
                !(Date.parse(task.lease_expires_at) > Date.now())
            ) {
                return { task, run, ignored: true };
            }
            const patch = state.patchsets[task.patchset_id];
            if (check || review)
                assert(
                    patch && patch.run_id === run.id,
                    'task has no PatchSet for this run',
                    'CONFLICT',
                );
            if (snapshot)
                assert(
                    task.task_type === 'implementation' && to === 'succeeded',
                    'unexpected implementation snapshot',
                );
            if (check)
                assert(
                    task.task_type === 'verification' &&
                        check.head_commit_sha === patch.head_commit_sha,
                    'verification evidence is for a different task or commit',
                );
            if (review)
                assert(
                    task.task_type === 'independent_review' && to === 'succeeded',
                    'unexpected review result',
                );
            if (to === 'succeeded' && run.workflow_id === 'llvm.issue-fix') {
                const release = this.executionRelease(run);
                if (release && task.task_type === 'triage') {
                    assert(release.contract.validPlan(release.schemas.triage.properties.implementation_plan,
                        result.output?.implementation_plan), 'triage requires a valid implementation plan');
                }
                if (task.task_type === 'implementation')
                    assert(snapshot, 'implementation requires a PatchSet');
                if (task.task_type === 'verification')
                    assert(check?.status === 'passed', 'verification requires a passing check');
                if (task.task_type === 'independent_review')
                    assert(review, 'independent review requires a recorded result');
                if (task.task_type === 'human_checkpoint')
                    this.#assertPatchApproved(state, run, task);
            }
            let patchset;
            if (snapshot) {
                patchset = createPatch(state, {
                    ...snapshot,
                    work_item_id: run.work_item_id,
                    run_id: run.id,
                });
                run.patchset_id = patchset.id;
                task.patchset_id = patchset.id;
            }
            const quality_check = check ? saveCheck(state, patch.id, check, task) : null;
            const submittedReview = review ? saveReview(state, patch.id, review) : null;
            return {
                ...updateTask(state, run, task, to, result),
                patchset,
                quality_check,
                review: submittedReview,
            };
        });
    }
    async createPatchSet(input) {
        return this.store.transaction((state) => createPatch(state, input));
    }
    async review(patchsetId, input) {
        return this.store.transaction((state) => saveReview(state, patchsetId, input));
    }
    async recordQualityCheck(patchsetId, input) {
        return this.store.transaction((state) => saveCheck(state, patchsetId, input));
    }
    #assertPatchApproved(state, run, task) {
        const patch = runPatch(state, run);
        assert(
            patch &&
                (!task.patchset_id || task.patchset_id === patch.id) &&
                patchsetGate(state, patch.id).ready,
            'maintainer checkpoint requires an approved PatchSet with verified checks for this run',
            'APPROVAL_GATE',
        );
    }
    async approval(input, operator = null) {
        return this.store.transaction((state) => {
            const patch = state.patchsets[input.subject_id];
            const governed = state.workflow_runs[patch?.run_id]?.workflow_id === 'llvm.issue-fix';
            if (governed)
                assert(
                    operator?.role === 'maintainer' && operator.id,
                    'approval requires an authenticated maintainer channel',
                    'FORBIDDEN',
                );
            const approval = createApproval(
                state,
                governed
                    ? {
                          ...input,
                          actor_id: operator.id,
                          actor_role: operator.role,
                          verified_operator: true,
                      }
                    : { ...input, verified_operator: false },
            );
            emit(state, 'ApprovalRecorded', approval.id, {
                patchset_id: approval.subject_id,
                decision: approval.decision,
            });
            return approval;
        });
    }
    async resolveFinding(reviewId, findingId, resolution = 'resolved') {
        return this.store.transaction((s) => {
            const r = s.reviews[reviewId];
            assert(r, 'review not found', 'NOT_FOUND');
            const f = r.findings.find((x) => x.id === findingId);
            assert(f, 'finding not found', 'NOT_FOUND');
            assert(
                ['resolved', 'wont_fix', 'false_positive', 'accepted_risk', 'open'].includes(
                    resolution,
                ),
                'invalid finding resolution',
            );
            f.resolution_status = resolution;
            emit(s, 'FindingResolved', findingId, { review_id: reviewId, resolution });
            return f;
        });
    }
    async pauseRun(runId) {
        return this.#runState(runId, 'paused');
    }
    async resumeRun(runId) {
        return this.#runState(runId, 'queued');
    }
    async cancelRun(runId) {
        return this.store.transaction((s) => {
            const r = s.workflow_runs[runId];
            assert(r, 'run not found', 'NOT_FOUND');
            for (const t of Object.values(s.tasks).filter(
                (x) =>
                    x.run_id === runId && !['succeeded', 'skipped', 'cancelled'].includes(x.status),
            )) {
                const from = t.status;
                t.status = 'cancelled';
                clearLease(t);
                t.updated_at = now();
                if (from === 'running')
                    emit(s, 'TaskTransitioned', t.id, { from, to: 'cancelled' });
            }
            r.status = 'cancelled';
            r.finished_at = now();
            r.updated_at = now();
            emit(s, 'WorkflowRunCancelled', r.id, {});
            audit(s, 'web-user', 'workflow.cancel', 'workflow_run', r.id, {});
            return r;
        });
    }
    async completeHumanTask(taskId, decision = 'succeeded', note = '', meta = {}) {
        return this.store.transaction((state) => {
            const task = state.tasks[taskId];
            assert(task, 'task not found', 'NOT_FOUND');
            const run = state.workflow_runs[task.run_id];
            assert(
                task.status === 'waiting_human' && !task.lease_id,
                'task is not awaiting a human decision',
                'INVALID_TRANSITION',
            );
            assert(['succeeded', 'failed', 'pending'].includes(decision), 'invalid human decision');
            if (decision === 'succeeded' && run.workflow_id === 'llvm.issue-fix') {
                assert(
                    task.task_type === 'human_checkpoint',
                    'agent task must be retried through the workflow runner',
                    'INVALID_TRANSITION',
                );
                this.#assertPatchApproved(state, run, task);
            }
            return updateTask(state, run, task, decision, {
                output: meta.output ?? { human_decision: decision, note },
                session_id: meta.session_id,
            });
        });
    }
    async #runState(runId, status) {
        return this.store.transaction((s) => {
            const r = s.workflow_runs[runId];
            assert(r, 'run not found', 'NOT_FOUND');
            assert(
                ['queued', 'running', 'paused', 'waiting_human'].includes(r.status),
                'run is terminal',
            );
            r.status = status;
            r.updated_at = now();
            if (status === 'cancelled') r.finished_at = now();
            emit(s, 'WorkflowRun' + status[0].toUpperCase() + status.slice(1), r.id, {});
            audit(s, 'web-user', 'workflow.' + status, 'workflow_run', r.id, {});
            return r;
        });
    }
    async commandCenter() {
        const s = this.store.read();
        const runs = Object.values(s.workflow_runs);
        return {
            counts: {
                work_items: Object.keys(s.work_items).length,
                runs: runs.length,
                running: runs.filter((x) => x.status === 'running').length,
                waiting_human: runs.filter((x) => x.status === 'waiting_human').length,
                patchsets: Object.keys(s.patchsets).length,
                sessions: Object.keys(s.sessions ?? {}).length,
                pending_outbox: s.outbox.filter((x) => x.status === 'pending').length,
            },
            automation: s.automation ?? { issue_scan_enabled: true, auto_fix_enabled: false },
            patchsets: Object.values(s.patchsets)
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .slice(0, 50)
                .map((p) => ({ ...p, diff: undefined })),
            work_items: Object.values(s.work_items)
                .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
                .slice(0, 50),
            runs: runs.sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 30),
            events: s.events.slice(-50).reverse(),
            outbox: s.outbox
                .filter((x) => x.status !== 'done')
                .slice(-50)
                .reverse(),
        };
    }
    // Cross-store read models (candidate #3, architecture review 2026-11-30):
    // the /sessions pipeline+platform merge, the by-id replay fallback and the
    // schedule-run history used to live inline in the HTTP adapter; the interface
    // is the test surface. pipelineIo={sessions, sessionDetail} is injected by the
    // composition root; unconfigured (tests) → platform rows only / no replay.
    async listSessions() {
        const state = this.store.read();
        const rows = this.pipelineIo?.sessions ? await this.pipelineIo.sessions() : [];
        const registry = state.sessions ?? {};
        const captured = new Map(rows.map((row) => [row.id, row]));
        const items = Object.values(state.work_items);
        const platform = Object.values(registry).map((row) => {
            const transcript = captured.get(row.id);
            const item = state.work_items[row.work_item_id];
            const run = state.workflow_runs[row.run_id];
            const task = state.tasks[row.task_id];
            return {
                ...transcript,
                ...row,
                source: 'laep',
                issue_title: item?.title ?? row.work_item_id,
                role: row.agent_role,
                label: transcript?.label ?? row.agent_role,
                started_at: transcript?.started_at ?? row.started_at ?? row.created_at,
                workflow_id: run?.workflow_id,
                workflow_version: run?.workflow_version,
                task_title: task?.title,
            };
        });
        const pipelineRows = rows
            .filter((row) => !Object.hasOwn(registry, row.id))
            .map((row) => {
                const item = items.find(
                    (w) => w.pipeline_ticket_id && String(w.source_ref?.id) === String(row.number),
                );
                return { ...row, work_item_id: item?.id ?? null, run_id: null, source: 'pipeline' };
            });
        return [...platform, ...pipelineRows].sort((a, b) =>
            String(b.started_at ?? '').localeCompare(String(a.started_at ?? '')),
        );
    }
    async sessionDetail(sessionId) {
        const state = this.store.read();
        const row = state.sessions?.[sessionId];
        if (!row || !Object.hasOwn(state.sessions, sessionId)) return null;
        const task = state.tasks?.[row.task_id] ?? null;
        const events = (state.events ?? []).filter((event) => event.aggregate_id === row.task_id);
        const attempt =
            taskAttempts(events)
                .get(row.task_id)
                ?.find((entry) => entry.session_id === sessionId) ?? null;
        const item = state.work_items[row.work_item_id];
        const key = /^\d+$/.test(String(item?.source_ref?.id ?? ''))
            ? item.source_ref.id
            : item?.id;
        let detail;
        if (key) {
            try {
                detail = await this.pipelineIo?.sessionDetail?.(key, row.id);
            } catch {
                /* Some providers do not archive a transcript. */
            }
        }
        const timeline = detail?.timeline ?? [];
        return {
            ...detail,
            meta: {
                ...detail?.meta,
                ...row,
                started_at: detail?.meta?.started_at ?? attempt?.started_at ?? null,
            },
            target: detail?.target ?? null,
            timeline,
            total: timeline.length,
            task,
            attempt,
            events,
            source: 'laep',
            ...(timeline.length
                ? {}
                : {
                      message:
                          '当前 DSH 适配器未提供该会话的原始消息流；此处展示任务输入/输出、状态和可用事件。',
                  }),
        };
    }
    async listScheduleRuns({ limit = 200 } = {}) {
        return Object.values(this.store.read().schedule_runs ?? {})
            .sort((a, b) => b.started_at.localeCompare(a.started_at))
            .slice(0, limit);
    }
    // P2（2026-12-01 设计评审）：provision 结果落账。幂等：已一致则 no-op；
    // 已绑定不同 workspace 则显式拒绝（不静默改绑 —— worktree 与工单的绑定是
    // 建立在一次一次 attempt 之上的，换绑必须走人）。
    async setWorkItemWorkspace(id, ws) {
        return this.store.transaction((s) => {
            const w = s.work_items[id];
            assert(w, 'work item not found', 'NOT_FOUND');
            // workspace 已被其他工单绑定 → 拒（换绑必须走人，不静默改绑）
            const holder = Object.values(s.work_items).find(
                (x) => x.id !== id && x.workspace_path === ws.path,
            );
            if (holder)
                throw new Error(`workspace ${ws.path} is already bound to ${holder.id}`);
            if (w.workspace_path && w.workspace_path !== ws.path)
                throw new Error(`work item ${id} already binds workspace ${w.workspace_path}`);
            if (w.workspace_path === ws.path) return w;
            w.workspace_path = ws.path;
            w.workspace_branch = ws.branch;
            w.workspace_provisioned_at = new Date().toISOString();
            w.updated_at = w.workspace_provisioned_at;
            audit(s, 'laep-runner', 'work_item.workspace_provision', 'work_item', id, {
                path: ws.path,
                branch: ws.branch,
                created: !!ws.created,
                adopted: !!ws.adopted,
            });
            emit(s, 'WorkItemWorkspaceProvisioned', id, { path: ws.path, branch: ws.branch });
            return w;
        });
    }

    async getWorkItem(id) {
        const s = this.store.read(),
            w = s.work_items[id];
        assert(w, 'work item not found', 'NOT_FOUND');
        const runs = Object.values(s.workflow_runs)
            .filter((r) => r.work_item_id === id)
            .sort((a, b) => a.created_at.localeCompare(b.created_at));
        const runIds = new Set(runs.map((r) => r.id)),
            tasks = Object.values(s.tasks).filter((t) => runIds.has(t.run_id)),
            taskIds = new Set(tasks.map((t) => t.id));
        const patchsets = Object.values(s.patchsets)
            .filter((p) => p.work_item_id === id)
            .sort((a, b) => a.created_at.localeCompare(b.created_at));
        const patchIds = new Set(patchsets.map((p) => p.id)),
            sessionRows = Object.values(s.sessions ?? {}).filter((x) => x.work_item_id === id);
        const events = (s.events ?? [])
            .filter(
                (e) =>
                    e.aggregate_id === id ||
                    runIds.has(e.aggregate_id) ||
                    taskIds.has(e.aggregate_id) ||
                    patchIds.has(e.aggregate_id) ||
                    e.payload?.work_item_id === id,
            )
            .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)));
        const audit = (s.audit_log ?? [])
            .filter(
                (e) =>
                    e.subject_id === id || runIds.has(e.subject_id) || patchIds.has(e.subject_id),
            )
            .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));
        const history = taskAttempts(events);
        const taskRows = tasks.map((task) => ({ ...task, attempts: history.get(task.id) ?? [] }));
        return {
            ...w,
            runs: runs.map((r) => ({ ...r, tasks: taskRows.filter((t) => t.run_id === r.id) })),
            tasks: taskRows,
            patchsets,
            sessions: sessionRows,
            events,
            audit,
        };
    }
    async getRun(id) {
        const s = this.store.read(),
            r = s.workflow_runs[id];
        assert(r, 'run not found', 'NOT_FOUND');
        const tasks = Object.values(s.tasks).filter((t) => t.run_id === id);
        const definition = this.registry.get(r.workflow_id, r.workflow_version);
        this.executionRelease(r);
        const events = (s.events ?? [])
            .filter((e) => e.aggregate_id === id || tasks.some((t) => t.id === e.aggregate_id))
            .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)));
        const history = taskAttempts(events);
        return {
            ...r,
            definition,
            tasks: tasks.map((t) => ({
                ...t,
                attempts: history.get(t.id) ?? [],
                session: s.sessions?.[t.session_id] ?? null,
            })),
            sessions: Object.values(s.sessions ?? {}).filter((x) => x.run_id === id),
            events,
        };
    }
    async patchsetDetail(id) {
        const s = this.store.read(),
            p = s.patchsets[id];
        assert(p, 'patchset not found', 'NOT_FOUND');
        return {
            ...p,
            reviews: Object.values(s.reviews).filter((r) => r.patchset_id === id),
            quality_checks: Object.values(s.quality_checks ?? {}).filter(
                (c) => c.patchset_id === id,
            ),
            gate: patchsetGate(s, id),
            approvals: Object.values(s.approvals).filter((a) => a.subject_id === id),
        };
    }
    async syncPipelineTickets() {
        return this.store.transaction((s) => {
            assert(this.pipelineLoader, 'pipeline loader is not configured');
            const snapshot = this.pipelineLoader();
            let imported = 0,
                updated = 0,
                unchanged = 0;
            const seen = new Set();
            for (const rec of Object.values(snapshot.tickets ?? {})) {
                const externalId = String(rec.id ?? rec.number);
                const key = `pipeline:${externalId}`;
                seen.add(key);
                let w = Object.values(s.work_items).find((x) => x.dedupe_key === key);
                const latest = rec.events?.at(-1);
                const stage = rec.stage ?? stageOf(rec);
                const terminal =
                    ['merged', 'skipped', 'superseded', 'closed', 'archived'].includes(stage) ||
                    ['merged', 'skipped', 'superseded', 'closed', 'archived'].includes(
                        latest?.type,
                    );
                const nextStatus = terminal
                    ? 'done'
                    : ['needs_human', 'blocked', 'rescue_requested'].includes(stage)
                      ? 'blocked'
                      : 'active';
                if (!w) {
                    w = makeWorkItem({
                        kind: rec.work_type === 'review_pr' ? 'review' : 'bug',
                        title: rec.title ?? `LLVM issue #${rec.number}`,
                        description: rec.body ?? '',
                        priority: rec.triage?.priority ?? 'P2',
                        source_ref: {
                            system: rec.source ?? 'github',
                            id: String(rec.number),
                            url: rec.url ?? null,
                        },
                        dedupe_key: key,
                        created_by: 'pipeline-sync',
                    });
                    w.pipeline_ticket_id = externalId;
                    w.status = nextStatus;
                    s.work_items[w.id] = w;
                    emit(s, 'PipelineWorkItemImported', w.id, {
                        pipeline_ticket_id: externalId,
                        pipeline_stage: rec.stage ?? null,
                    });
                    imported++;
                    continue;
                }
                const changed =
                    w.title !== (rec.title ?? w.title) ||
                    w.description !== (rec.body ?? w.description) ||
                    w.status !== nextStatus ||
                    w.priority !== (rec.triage?.priority ?? w.priority);
                if (changed) {
                    w.title = rec.title ?? w.title;
                    w.description = rec.body ?? w.description;
                    w.status = nextStatus;
                    w.priority = rec.triage?.priority ?? w.priority;
                    w.version++;
                    w.updated_at = now();
                    w.pipeline_stage = rec.stage ?? null;
                    w.pipeline_event_count = (rec.events ?? []).length;
                    emit(s, 'PipelineWorkItemSynchronized', w.id, {
                        pipeline_ticket_id: externalId,
                        pipeline_stage: rec.stage ?? null,
                        event_count: w.pipeline_event_count,
                    });
                    updated++;
                } else unchanged++;
            }
            s.pipeline_sync ??= {};
            s.pipeline_sync.tickets = {
                last_sync_at: now(),
                ticket_count: seen.size,
                imported_total: (s.pipeline_sync.tickets?.imported_total ?? 0) + imported,
                updated_total: (s.pipeline_sync.tickets?.updated_total ?? 0) + updated,
            };
            emit(s, 'PipelineTicketsSynchronized', 'pipeline', {
                imported,
                updated,
                unchanged,
                total: seen.size,
            });
            audit(s, 'system', 'pipeline.sync', 'pipeline', 'pipeline', {
                imported,
                updated,
                unchanged,
            });
            return {
                imported,
                updated,
                unchanged,
                total: seen.size,
                last_sync_at: s.pipeline_sync.tickets.last_sync_at,
            };
        });
    }
    async retryRun(runId, opts = {}) {
        const run = await this.getRun(runId);
        assert(
            ['failed', 'cancelled', 'succeeded', 'waiting_human'].includes(run.status),
            'only a terminal or waiting run can be retried',
        );
        return this.startRun(run.work_item_id, run.workflow_id, run.workflow_version, {
            ...opts,
            config: run.config_snapshot,
            model_policy: run.model_policy_snapshot,
            budget: run.budget_snapshot,
            parent_run_id: run.id,
            idempotency_key: opts.idempotency_key,
        });
    }
    async listRuns({ status, work_item_id, limit = 100 } = {}) {
        const s = this.store.read();
        return Object.values(s.workflow_runs)
            .filter(
                (r) =>
                    (!status || r.status === status) &&
                    (!work_item_id || r.work_item_id === work_item_id),
            )
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, Math.min(500, Math.max(1, Number(limit) || 100)))
            .map((r) => ({ ...r, tasks: Object.values(s.tasks).filter((t) => t.run_id === r.id) }));
    }
    async listWorkItems({ status, kind, query, limit = 100 } = {}) {
        const s = this.store.read(),
            q = String(query ?? '')
                .trim()
                .toLowerCase();
        return Object.values(s.work_items)
            .filter(
                (w) =>
                    (!status || w.status === status) &&
                    (!kind || w.kind === kind) &&
                    (!q ||
                        `${w.title} ${w.description} ${w.source_ref?.id ?? ''}`
                            .toLowerCase()
                            .includes(q)),
            )
            .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
            .slice(0, Math.min(500, Math.max(1, Number(limit) || 100)));
    }
    async analytics() {
        const s = this.store.read(),
            items = Object.values(s.work_items),
            runs = Object.values(s.workflow_runs),
            tasks = Object.values(s.tasks),
            patches = Object.values(s.patchsets),
            checks = Object.values(s.quality_checks ?? {});
        const countBy = (rows, key) =>
            rows.reduce(
                (a, x) => ((a[x[key] ?? 'unknown'] = (a[x[key] ?? 'unknown'] ?? 0) + 1), a),
                {},
            );
        const done = runs.filter((x) => ['succeeded', 'failed'].includes(x.status));
        return {
            generated_at: now(),
            work_items: {
                total: items.length,
                by_status: countBy(items, 'status'),
                by_kind: countBy(items, 'kind'),
            },
            runs: {
                total: runs.length,
                by_status: countBy(runs, 'status'),
                success_rate: done.length
                    ? Math.round(
                          (done.filter((x) => x.status === 'succeeded').length / done.length) *
                              1000,
                      ) / 10
                    : null,
            },
            tasks: { total: tasks.length, by_status: countBy(tasks, 'status') },
            patchsets: { total: patches.length },
            quality_checks: {
                total: checks.length,
                pass_rate: checks.length
                    ? Math.round(
                          (checks.filter((x) => x.status === 'passed').length / checks.length) *
                              1000,
                      ) / 10
                    : null,
            },
            sessions: { total: Object.keys(s.sessions ?? {}).length },
            outbox: {
                pending: s.outbox.filter((x) => x.status === 'pending').length,
                failed: s.outbox.filter((x) => x.status === 'dead').length,
            },
        };
    }
    async automationSettings() {
        return (
            this.store.read().automation ?? { issue_scan_enabled: true, auto_fix_enabled: false }
        );
    }
    async updateAutomationSettings(patch, actor = 'web-user') {
        return this.store.transaction((s) => {
            s.automation ??= { issue_scan_enabled: true, auto_fix_enabled: false };
            for (const k of ['issue_scan_enabled', 'auto_fix_enabled'])
                if (patch[k] !== undefined) {
                    assert(typeof patch[k] === 'boolean', `${k} must be boolean`);
                    s.automation[k] = patch[k];
                }
            emit(s, 'AutomationSettingsUpdated', 'automation', s.automation);
            audit(s, actor, 'automation.settings.update', 'automation', 'global', s.automation);
            return s.automation;
        });
    }
    async outboxList({ status, limit = 100 } = {}) {
        const rows = this.store.read().outbox ?? [];
        return rows
            .filter((x) => !status || x.status === status)
            .slice(-Math.min(1000, Math.max(1, Number(limit) || 100)))
            .reverse();
    }
    async auditLog({ limit = 100, action } = {}) {
        const rows = this.store.read().audit_log ?? [];
        return rows
            .filter((x) => !action || x.action === action)
            .slice(-Math.min(1000, Math.max(1, Number(limit) || 100)))
            .reverse();
    }
    async eventFeed({ after, limit = 100 } = {}) {
        const rows = this.store.read().events ?? [];
        const index = after ? rows.findIndex((x) => x.id === after) : -1;
        const filtered = after && index >= 0 ? rows.slice(index + 1) : rows;
        return filtered.slice(-Math.min(1000, Math.max(1, Number(limit) || 100))).reverse();
    }
}
