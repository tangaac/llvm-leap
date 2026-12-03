import { makeRun, makeTask, makePatchSet, assert, now, id } from '../domain/model.js';
import { deriveRunStatus, assertTaskTransition } from '../domain/workflow.js';
import { submitReview, createApproval, patchsetGate } from '../domain/review.js';
import { emit, enqueue, audit } from './store.js';
import { renderHandoffMarkdown, renderIndependentReview, renderMergeRequest, stageReport, taskHandoff } from '../domain/delivery-report.js';
import { createWorkItemInState } from './work-items.js';
import { automationLeaseIsLive, ownsAutomationTask } from '../domain/automation-lease.js';
import { defaultPackRegistry } from '../packs/registry.js';
const clearLease = (task) => {
    task.lease_id = null;
    task.lease_owner = null;
    task.lease_expires_at = null;
    delete task.automation_claim;
};

// Outbox 事件 → 投递视图（工具/API 输出；不暴露 payload 原文里的 MR 描述全文）。
function gitlabDeliveryView(x) {
    return {
        id: x.id,
        kind: x.kind,
        status: x.status,
        patchset_id: x.payload?.patchset_id ?? null,
        work_item_id: x.payload?.work_item_id ?? null,
        task_id: x.payload?.task_id ?? null,
        branch: x.payload?.branch ?? null,
        title: x.payload?.title ?? null,
        attempts: x.attempts ?? 0,
        last_error: x.last_error ?? null,
        mr: x.result?.mr ?? null,
        next_attempt_at: x.next_attempt_at ?? null,
        created_at: x.created_at,
        updated_at: x.updated_at,
    };
}

// Old runs predate run.patchset_id. An unambiguous run-local patch can be
// pinned on their next claim; a work item's newest patch is never a fallback.
function runPatch(state, run) {
    if (run.patchset_id) return state.patchsets[run.patchset_id];
    const patches = Object.values(state.patchsets).filter((p) => p.run_id === run.id);
    return patches.length === 1 ? patches[0] : null;
}

function boundChecks(state, patch) {
    return Object.values(state.quality_checks ?? {}).filter((check) =>
        check.patchset_id === patch.id && check.patch_sha256 === patch.diff_sha256 &&
        (check.head_commit_sha == null || check.head_commit_sha === patch.head_commit_sha));
}

function independentReview(state, patch) {
    return Object.values(state.reviews).findLast((review) =>
        review.patchset_id === patch.id && review.patch_sha256 === patch.diff_sha256 && review.kind === 'ai');
}

function patchReportContext(state, patch) {
    const run = state.workflow_runs[patch.run_id];
    return {
        item: state.work_items[patch.work_item_id],
        patch,
        run,
        review: independentReview(state, patch),
        gate: patchsetGate(state, patch.id),
        tasks: Object.values(state.tasks).filter((task) => run && task.run_id === run.id),
        checks: boundChecks(state, patch),
    };
}

function taskWithReport(state, task) {
    const run = state.workflow_runs[task.run_id];
    const patch = state.patchsets[task.patchset_id] ?? (run ? runPatch(state, run) : null);
    const review = task.task_type === 'independent_review' && task.status === 'succeeded' && patch
        ? (state.reviews[task.output?.review_id] ?? independentReview(state, patch))
        : null;
    const approval = task.task_type === 'human_checkpoint' && patch
        ? Object.values(state.approvals).findLast((entry) =>
            entry.subject_id === patch.id && entry.subject_version === patch.diff_sha256 && !entry.revoked_at)
        : null;
    const delivery = state.work_items[run?.work_item_id]?.delivery;
    const report = stageReport(task, {
        patch,
        checks: patch ? boundChecks(state, patch).filter((check) => check.task_id === task.id) : [],
        review,
        approval,
        delivery: delivery?.patchset_id === patch?.id ? delivery : null,
    });
    return report ? { ...task, report } : task;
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

function saveCheck(state, patchsetId, input, task = null, defaultCheckType = 'verification') {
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
        check_type: input.check_type ?? defaultCheckType,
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
    constructor(store, registry) {
        this.store = store;
        this.registry = registry;
    }
    async createWorkItem(input) {
        return this.store.transaction((state) => createWorkItemInState(state, input));
    }
    #governance(run) {
        if (!run) return defaultPackRegistry().governanceForWorkflow(null, null);
        if (run.governance && typeof run.governance === 'object') return run.governance;
        if (typeof this.registry?.governanceFor === 'function')
            return this.registry.governanceFor(run.workflow_id, run.workflow_version);
        return defaultPackRegistry().governanceForWorkflow(run.workflow_id, run.workflow_version);
    }
    taskProfile(task, run) {
        // Older rows can resolve their profile from their recipe when they are resumed.
        const key = Object.hasOwn(task, 'agent_profile') ? task.agent_profile :
            this.registry.get(run.workflow_id, run.workflow_version).tasks
                .find((spec) => spec.id === task.definition_task_id)?.agent_profile;
        if (!key) return null;
        const profile = this.registry.packs.agentProfile(key);
        assert(profile?.role === task.owner_role && profile?.policy === task.tool_policy_id
            && profile?.task_type === task.task_type,
            'Task agent profile is unavailable or incompatible', 'CONFLICT');
        return profile;
    }
    async startRun(workItemId, workflowId, version = 1, opts = {}, { scheduled = false, automationClaim = null } = {}) {
        return this.store.transaction((s) => {
            const automationRun = automationClaim && Object.hasOwn(s.automation_runs, automationClaim.runId)
                ? s.automation_runs[automationClaim.runId]
                : null;
            if (automationClaim) {
                assert(automationLeaseIsLive(automationRun, Date.now(), automationClaim.leaseId) && automationClaim.leaseId,
                    'Automation lease expired', 'CONFLICT');
                if (automationRun.workflow_run_id) {
                    const existing = s.workflow_runs[automationRun.workflow_run_id];
                    assert(existing, 'Linked workflow is missing', 'CONFLICT');
                    return { run: existing, replayed: true };
                }
                assert(!Object.values(s.workflow_runs).some((run) => run.work_item_id === workItemId
                    && ['queued', 'running', 'waiting_human', 'paused'].includes(run.status)),
                    'Work item already has an active workflow run', 'CONFLICT');
            }
            if (!automationClaim && opts.idempotency_key && s.idempotency[opts.idempotency_key]) {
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
            const governance = this.registry.governanceFor?.(d.id, d.version) ??
                defaultPackRegistry().governanceForWorkflow(d.id, d.version);
            const pack = this.registry.packFor?.(d.id) ?? defaultPackRegistry().packForWorkflow(d.id);
            const r = makeRun(w, d, {
                ...opts,
                governance,
                pack_id: opts.pack_id ?? d.pack_id ?? pack?.id ?? w.pack_id ?? null,
                verifier_profile:
                    opts.verifier_profile ?? d.verifier_profile ?? pack?.defaultVerifierProfile ?? null,
            });
            if (opts.parent_run_id) {
                const parent = s.workflow_runs[opts.parent_run_id];
                assert(parent && parent.workflow_id === d.id && parent.workflow_version === d.version
                    && parent.work_item_id === w.id,
                    'retry must reuse the original recipe', 'CONFLICT');
            }
            if (scheduled) r.scheduled_dispatch = true;
            s.workflow_runs[r.id] = r;
            if (automationRun) {
                automationRun.workflow_run_id = r.id;
                r.automation_run_id = automationRun.id;
                r.dispatch_status = 'ready';
                r.dispatch_ready_at = now();
            }
            if (opts.idempotency_key) s.idempotency[opts.idempotency_key] = r.id;
            const taskMap = new Map();
            const patchTaskTypes = governance.requires_patch_task_types ?? [
                'verification',
                'independent_review',
                'delivery',
            ];
            for (const spec of d.tasks) {
                const t = makeTask(r, {
                    ...spec,
                    depends_on: [],
                    requires_patch:
                        spec.requires_patch !== undefined
                            ? Boolean(spec.requires_patch)
                            : Boolean(
                                  governance.enforce_runner_completion &&
                                      patchTaskTypes.includes(spec.type),
                              ),
                    requires_build_gate:
                        spec.requires_build_gate !== undefined
                            ? Boolean(spec.requires_build_gate)
                            : Boolean(
                                  spec.type === 'implementation' &&
                                      governance.implementation_includes_verification_gate,
                              ),
                });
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
            if (!automationRun) enqueue(s, 'workflow.run_requested', r.id, { run_id: r.id }, `run:${r.id}:start`);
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
            automationClaim = null,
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
                            ['queued', 'running'].includes(run.status),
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
            const automation = automationClaim && state.automation_runs[automationClaim.runId];
            if (automationClaim) {
                assert(automation?.workflow_run_id === runId && automationClaim.leaseId &&
                    automationLeaseIsLive(automation, time, automationClaim.leaseId),
                'Automation lease expired', 'CONFLICT');
            } else if (automationLeaseIsLive(state.automation_runs[run.automation_run_id], time)) {
                return null;
            }
            if (
                ['paused', 'cancelled', 'succeeded', 'failed', 'waiting_human'].includes(run.status)
            )
                return null;
            const tasks = allTasks.filter((t) => t.run_id === runId);
            const active = tasks.find((t) => t.status === 'running');
            if (active) {
                if (Date.parse(active.lease_expires_at) > time && ownsAutomationTask(state, active, time)) return null;
                // Pre-isolation implementation attempts shared the operator's worktree. Their late
                // processes may still be writing there, so require an operator decision.
                const unsafeSharedWorktreeAttempt =
                    active.task_type === 'implementation' && !active.isolated_attempt;
                const exhausted =
                    active.attempt_count >= Number(active.retry_policy?.max_attempts ?? 2);
                const deliveryInProgress = active.task_type === 'delivery' && state.outbox.some(
                    (entry) => entry.kind === 'gitlab.create_mr' && entry.payload?.task_id === active.id,
                );
                const status = unsafeSharedWorktreeAttempt || deliveryInProgress
                    ? 'waiting_human' : exhausted ? 'failed' : 'pending';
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
            task.lease_expires_at = automation ? automation.lease.expires_at : new Date(time + leaseMs).toISOString();
            if (automation) {
                task.automation_claim = automationClaim;
                automation.lease.task_id = task.id;
            }
            task.patchset_id = patch?.id ?? null;
            task.isolated_attempt = isolatedAttempt;
            task.scheduled_claim = scheduled;
            const dependencies = (task.depends_on ?? [])
                .map((depId) => state.tasks[depId])
                .filter(Boolean);
            const profile = this.taskProfile(task, run);
            const artifacts = {};
            for (const key of profile?.inputs ?? []) {
                if (key === 'implementation_plan') {
                    artifacts[key] = dependencies.find((dep) => dep.task_type === 'triage'
                        && dep.status === 'succeeded')?.output?.implementation_plan;
                } else if (key === 'patchset' && patch) {
                    const { id, base_commit_sha, head_commit_sha, diff_sha256, diff } = patch;
                    artifacts[key] = { id, base_commit_sha, head_commit_sha, diff_sha256, diff };
                } else if (key === 'verification' && patch) {
                    const gov = this.#governance(run);
                    const implGate =
                        Boolean(gov.implementation_includes_verification_gate) ||
                        dependencies.some((dep) => dep.requires_build_gate);
                    const gateTypes = implGate
                        ? ['verification', 'implementation']
                        : ['verification'];
                    const verify = dependencies.find((dep) => gateTypes.includes(dep.task_type));
                    artifacts[key] = Object.values(state.quality_checks ?? {}).find((check) =>
                        check.patchset_id === patch.id && check.patch_sha256 === patch.diff_sha256
                        && check.head_commit_sha === patch.head_commit_sha && check.status === 'passed'
                        && verify?.status === 'succeeded' && check.task_id === verify.id);
                }
            }
            const workItem = state.work_items[run.work_item_id];
            const delivery = patch && workItem.delivery?.patchset_id === patch.id ? workItem.delivery : null;
            const trigger = state.automation_runs[run.automation_run_id]?.trigger
                ?? (run.schedule_id ? 'schedule' : 'manual');
            const handoff = taskHandoff({
                task, run, workItem, patch,
                artifacts: patch ? { ...artifacts, patchset: patch } : artifacts,
                attempt: task.attempt_count + 1,
                required: [...new Set([...(profile?.inputs ?? []), ...(task.requires_patch ? ['patchset'] : [])])],
                dependencies: dependencies.map((entry) => taskWithReport(state, entry)),
                successors: tasks.filter((entry) => entry.depends_on?.includes(task.id)),
                gate: patch ? patchsetGate(state, patch.id) : null,
                checks: patch ? boundChecks(state, patch).filter((check) =>
                    check.head_commit_sha === patch.head_commit_sha) : [],
                delivery,
                trigger,
            });
            const handoffMarkdown = renderHandoffMarkdown(handoff);
            task.input_handoff_markdown = handoffMarkdown;
            updateTask(state, run, task, 'running', {
                lease_owner: owner,
                attempt_count: task.attempt_count + 1,
                input_summary: {
                    handoff_markdown: handoffMarkdown,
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
            return { ...task, patchset: patch, artifacts, agent_profile: profile?.id ?? null };
        });
    }
    async transitionTask(taskId, to, result = {}) {
        return this.store.transaction((state) => {
            const task = state.tasks[taskId];
            assert(task, 'task not found', 'NOT_FOUND');
            const run = state.workflow_runs[task.run_id];
            if (run.status === 'cancelled') return { task, run, ignored: true };
            assert(!task.lease_id, 'leased task requires the current attempt', 'CONFLICT');
            const gov = this.#governance(run);
            if (to === 'succeeded' && gov.enforce_runner_completion) {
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
                !(Date.parse(task.lease_expires_at) > Date.now()) ||
                !ownsAutomationTask(state, task)
            ) {
                return { task, run, ignored: true };
            }
            const patch = state.patchsets[task.patchset_id];
            if (review)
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
            if (review)
                assert(
                    task.task_type === 'independent_review' && to === 'succeeded',
                    'unexpected review result',
                );
            const gov = this.#governance(run);
            if (to === 'succeeded' && gov.enforce_runner_completion) {
                const profile = this.taskProfile(task, run);
                if (profile?.validateSuccess)
                    assert(profile.validateSuccess(result.output), 'Task requires valid structured evidence');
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
            const requiresBuildGate =
                Boolean(task.requires_build_gate) ||
                (task.task_type === 'implementation' &&
                    Boolean(gov.implementation_includes_verification_gate));
            if (check) {
                const boundPatch = patchset ?? patch;
                assert(
                    boundPatch && boundPatch.run_id === run.id,
                    'task has no PatchSet for this run',
                    'CONFLICT',
                );
                assert(
                    task.task_type === 'verification' || requiresBuildGate,
                    'quality checks are bound to verification or gated implementation tasks',
                    'CONFLICT',
                );
                assert(
                    check.head_commit_sha === boundPatch.head_commit_sha,
                    'verification evidence is for a different task or commit',
                );
            }
            if (to === 'succeeded' && task.task_type === 'implementation' && requiresBuildGate) {
                assert(
                    check?.status === 'passed',
                    'gated implementation requires a passing build-and-test gate',
                );
            }
            const boundPatch = patchset ?? patch;
            const quality_check = check
                ? saveCheck(state, boundPatch.id, check, task, gov.default_check_type ?? 'verification')
                : null;
            const submittedReview = review ? saveReview(state, boundPatch.id, review) : null;
            if (submittedReview && result.output)
                result = { ...result, output: { ...result.output, review_id: submittedReview.id } };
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
    async review(patchsetId, input, operator = null) {
        return this.store.transaction((state) => {
            const patch = state.patchsets[patchsetId];
            assert(patch, 'patchset not found', 'NOT_FOUND');
            const run = state.workflow_runs[patch.run_id] ?? null;
            const governed = Boolean(this.#governance(run).require_verified_operator);
            if (governed && input.kind === 'human')
                assert(
                    operator?.role === 'maintainer' && operator.id,
                    'human review requires an authenticated maintainer channel',
                    'FORBIDDEN',
                );
            return saveReview(
                state,
                patchsetId,
                input.kind === 'human' && operator?.id
                    ? { ...input, reviewer_id: operator.id }
                    : input,
            );
        });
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
            const run = state.workflow_runs[patch?.run_id] ?? null;
            const governed = Boolean(this.#governance(run).require_verified_operator);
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
            const gov = this.#governance(run);
            if (decision === 'succeeded' && gov.enforce_runner_completion) {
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
        const awaitingCheckpoints = new Set();
        for (const task of Object.values(s.tasks)) {
            if (task.task_type !== 'human_checkpoint' || task.status !== 'waiting_human') continue;
            const patchId = task.patchset_id ?? s.workflow_runs[task.run_id]?.patchset_id;
            if (s.patchsets[patchId]?.run_id === task.run_id) awaitingCheckpoints.add(patchId);
        }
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
            automation: s.automation ?? { auto_fix_enabled: false },
            patchsets: Object.values(s.patchsets)
                .sort((a, b) => b.created_at.localeCompare(a.created_at))
                .slice(0, 50)
                .map((p) => ({
                    ...p,
                    diff: undefined,
                    gate: patchsetGate(s, p.id),
                    awaiting_checkpoint: awaitingCheckpoints.has(p.id),
                })),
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
    async listSessions() {
        const state = this.store.read();
        const registry = state.sessions ?? {};
        return Object.values(registry).map((row) => {
            const item = state.work_items[row.work_item_id];
            const run = state.workflow_runs[row.run_id];
            const task = state.tasks[row.task_id];
            return {
                ...row,
                source: 'laep',
                issue_title: item?.title ?? row.work_item_id,
                role: row.agent_role,
                label: row.agent_role,
                started_at: row.started_at ?? row.created_at,
                workflow_id: run?.workflow_id,
                workflow_version: run?.workflow_version,
                task_title: task?.title,
            };
        }).sort((a, b) =>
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
        return {
            meta: {
                ...row,
                started_at: row.started_at ?? attempt?.started_at ?? null,
            },
            target: null,
            timeline: [],
            total: 0,
            task,
            attempt,
            events,
            source: 'laep',
            message:
                'DSH 未提供此会话的原始消息流；此处展示任务输入/输出、状态和 LAEP 事件。',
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

    async getWorkItem(id, { includeDiff = true } = {}) {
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
        const taskRows = tasks.map((task) => ({ ...taskWithReport(s, task), attempts: history.get(task.id) ?? [] }));
        const tasksByRun = Map.groupBy(taskRows, (task) => task.run_id);
        return {
            ...w,
            runs: runs.map((r) => ({ ...r, tasks: tasksByRun.get(r.id) ?? [] })),
            tasks: taskRows,
            patchsets: includeDiff ? patchsets : patchsets.map(({ diff, ...patch }) => patch),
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
        const events = (s.events ?? [])
            .filter((e) => e.aggregate_id === id || tasks.some((t) => t.id === e.aggregate_id))
            .sort((a, b) => String(a.occurred_at).localeCompare(String(b.occurred_at)));
        const history = taskAttempts(events);
        return {
            ...r,
            definition,
            tasks: tasks.map((t) => ({
                ...taskWithReport(s, t),
                attempts: history.get(t.id) ?? [],
                session: s.sessions?.[t.session_id] ?? null,
            })),
            sessions: Object.values(s.sessions ?? {}).filter((x) => x.run_id === id),
            events,
        };
    }
    async patchsetDiff(id) {
        const patches = this.store.read().patchsets;
        assert(Object.hasOwn(patches, id), 'patchset not found', 'NOT_FOUND');
        return patches[id].diff;
    }
    async patchsetDetail(id, { includeDiff = true } = {}) {
        const s = this.store.read(),
            p = s.patchsets[id];
        assert(p, 'patchset not found', 'NOT_FOUND');
        const report = patchReportContext(s, p);
        const mr = s.outbox.find((event) => event.idempotency_key === `gitlab-mr:${p.id}`);
        const note = s.outbox.find((event) => event.idempotency_key === `gitlab-review:${p.id}`);
        return {
            ...p,
            diff: includeDiff ? p.diff : undefined,
            merge_request_body: mr?.payload.body ?? (report.item ? renderMergeRequest(report) : null),
            review_body: note?.payload.body ?? renderIndependentReview(report),
            review_delivery: note ? { status: note.status, result: note.result ?? null } : null,
            reviews: Object.values(s.reviews).filter((r) => r.patchset_id === id),
            quality_checks: Object.values(s.quality_checks ?? {}).filter(
                (c) => c.patchset_id === id,
            ),
            gate: report.gate,
            approvals: Object.values(s.approvals).filter((a) => a.subject_id === id),
        };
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
            this.store.read().automation ?? { auto_fix_enabled: false }
        );
    }
    async updateAutomationSettings(patch, actor = 'web-user') {
        return this.store.transaction((s) => {
            s.automation ??= { auto_fix_enabled: false };
            for (const k of ['auto_fix_enabled'])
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

    // ---- GitLab 投递（ADR-003）：意图写前登记为 Outbox 事件，执行在组合根 handler

    // 登记投递意图：每 PatchSet 幂等（重复调用/重试复用同一 outbox 事件）。
    // 远端写只能由 outbox handler（组合根注入）执行 —— 这里只登记 + 审计。
    async requestGitlabMr({
        patchset_id,
        task_id,
        work_item_id,
        branch,
        title,
        body,
        created_by,
    }, { taskLeaseId = null } = {}) {
        return this.store.transaction((s) => {
            const task = s.tasks[task_id];
            if (task?.automation_claim || taskLeaseId) {
                assert(task?.lease_id === taskLeaseId && taskLeaseId && task.status === 'running' &&
                    Date.parse(task.lease_expires_at) > Date.now() && ownsAutomationTask(s, task),
                'Delivery task lease expired', 'CONFLICT');
            }
            const patch = s.patchsets[patchset_id];
            assert(patch, 'patchset not found', 'NOT_FOUND');
            if (branch && !String(branch).startsWith('ai/'))
                assert(
                    false,
                    `refusing to deliver non-ai branch ${branch} (ADR-003)`,
                    'VALIDATION_ERROR',
                );
            const item = s.work_items[work_item_id ?? patch.work_item_id];
            assert(item, 'work item not found', 'NOT_FOUND');
            assert(item.id === patch.work_item_id, 'Delivery work item does not own the PatchSet', 'CONFLICT');
            const report = patchReportContext(s, patch);
            const event = enqueue(
                s,
                'gitlab.create_mr',
                patch.id,
                {
                    patchset_id,
                    task_id: task_id ?? null,
                    work_item_id: item.id,
                    branch: branch ?? patch.branch ?? null,
                    base_commit_sha: patch.base_commit_sha ?? null,
                    head_commit_sha: patch.head_commit_sha ?? null,
                    title: title ?? item.title,
                    body: body ?? renderMergeRequest(report),
                    review_body: body == null ? renderIndependentReview(report) : null,
                },
                `gitlab-mr:${patchset_id}`,
            );
            if (event.attempts > 0 || event.status !== 'pending') return event;
            emit(s, 'GitlabDeliveryRequested', event.id, {
                patchset_id,
                work_item_id: item.id,
            });
            audit(s, created_by ?? 'workflow-runner', 'delivery.request', 'patchset', patch.id, {
                branch: branch ?? null,
                work_item_id: item.id,
            });
            return event;
        });
    }

    // outbox handler 成功后的工单回写（幂等）：MR 信息落到 w.delivery。
    // publish_mr 任务的完成由 runner 正常路径或 reconcile 补齐 —— 任务状态机
    // 归 WorkflowRunner 管，这里不碰。
    async recordGitlabMrDelivery(eventId, mr) {
        return this.store.transaction((s) => {
            const event = s.outbox.find(
                (x) => x.id === eventId && x.kind === 'gitlab.create_mr',
            );
            assert(event, 'delivery event not found', 'NOT_FOUND');
            const payload = event.payload ?? {};
            const w = s.work_items[payload.work_item_id];
            if (!w) return { work_item: null };
            if (payload.review_body && Number.isSafeInteger(mr?.iid) && mr.iid > 0) {
                enqueue(s, 'gitlab.publish_review', payload.patchset_id, {
                    patchset_id: payload.patchset_id,
                    head_commit_sha: payload.head_commit_sha,
                    mr_iid: mr.iid,
                    body: payload.review_body,
                }, `gitlab-review:${payload.patchset_id}`);
            }
            if (w.delivery && w.delivery.event_id === event.id && w.delivery.mr_iid != null) {
                w.delivery = { ...w.delivery, mr_url: mr?.url ?? w.delivery.mr_url };
                return { work_item: w };
            }
            w.delivery = {
                mr_iid: mr?.iid ?? null,
                mr_url: mr?.url ?? null,
                branch: mr?.branch ?? payload.branch ?? null,
                event_id: event.id,
                patchset_id: payload.patchset_id,
                delivered_at: now(),
            };
            w.version++;
            w.updated_at = now();
            emit(s, 'GitlabMrRecorded', event.id, {
                mr_url: w.delivery.mr_url,
                work_item_id: w.id,
            });
            audit(s, 'delivery-worker', 'delivery.record', 'work_item', w.id, {
                mr_url: w.delivery.mr_url,
                patchset_id: payload.patchset_id,
            });
            return { work_item: w };
        });
    }

    // 崩溃恢复对账：已投递（done）事件补齐 publish_mr 任务的落账与工单回写。
    // 任务停在 waiting_human（runner 登记后崩溃/退避中人工不可见）时补 succeeded。
    async reconcileGitlabDeliveries() {
        const events = (this.store.read().outbox ?? []).filter(
            (x) => x.kind === 'gitlab.create_mr' && x.status === 'done',
        );
        let healed = 0;
        for (const event of events) {
            const s = this.store.read();
            const payload = event.payload ?? {};
            const task = payload.task_id ? s.tasks[payload.task_id] : null;
            const run = task ? s.workflow_runs[task.run_id] : null;
            if (
                task &&
                task.status === 'waiting_human' &&
                !task.lease_id &&
                run &&
                run.status !== 'cancelled'
            ) {
                await this.store.transaction((s) => {
                    const t = s.tasks[payload.task_id];
                    const r = s.workflow_runs[t.run_id];
                    if (
                        t.status !== 'waiting_human' ||
                        t.lease_id ||
                        r.status === 'cancelled'
                    )
                        return;
                    const mr = event.result?.mr ?? null;
                    updateTask(s, r, t, 'succeeded', {
                        output: {
                            status: 'succeeded',
                            summary: `内部 GitLab MR 已就绪：${mr?.url ?? '（url 缺失）'}`,
                            mr_url: mr?.url ?? null,
                            mr_iid: mr?.iid ?? null,
                            delivery_event_id: event.id,
                        },
                    });
                    emit(s, 'GitlabDeliveryReconciled', event.id, { task_id: t.id });
                });
                healed++;
            }
            const w = s.work_items[payload.work_item_id];
            if (w && !w.delivery && event.result?.mr) {
                await this.recordGitlabMrDelivery(event.id, event.result.mr);
                healed++;
            }
        }
        return { checked: events.length, healed };
    }

    gitlabDeliveryList({ status, work_item_id, patchset_id, limit = 100 } = {}) {
        const s = this.store.read();
        return (s.outbox ?? [])
            .filter(
                (x) =>
                    x.kind === 'gitlab.create_mr' &&
                    (!status || x.status === status) &&
                    (!work_item_id || x.payload?.work_item_id === work_item_id) &&
                    (!patchset_id || x.payload?.patchset_id === patchset_id),
            )
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .slice(0, Math.min(500, Math.max(1, Number(limit) || 100)))
            .map(gitlabDeliveryView);
    }

    getGitlabDelivery(eventId) {
        const s = this.store.read();
        const row = (s.outbox ?? []).find(
            (x) => x.id === eventId && x.kind === 'gitlab.create_mr',
        );
        assert(row, 'delivery not found', 'NOT_FOUND');
        return gitlabDeliveryView(row);
    }

    // 工单收敛（2026-12-01 #244525 复盘决策）：重复建单的后来者取消并指向
    // canonical。级联取消活跃 run（与 cancelRun 同语义），终态工单拒绝重复操作。
    async cancelWorkItem(
        workItemId,
        { reason = '', superseded_by = null, operator = 'web-user' } = {},
    ) {
        return this.store.transaction((s) => {
            const w = s.work_items[workItemId];
            assert(w, 'work item not found', 'NOT_FOUND');
            if (w.status === 'cancelled') return w;
            assert(
                w.status !== 'archived',
                'archived work item cannot be cancelled',
                'INVALID_TRANSITION',
            );
            if (superseded_by) {
                assert(
                    s.work_items[superseded_by],
                    'superseding work item not found',
                    'NOT_FOUND',
                );
                assert(
                    superseded_by !== workItemId,
                    'work item cannot supersede itself',
                    'VALIDATION_ERROR',
                );
            }
            for (const r of Object.values(s.workflow_runs).filter(
                (x) =>
                    x.work_item_id === workItemId &&
                    ['queued', 'running', 'paused', 'waiting_human'].includes(x.status),
            )) {
                for (const t of Object.values(s.tasks).filter(
                    (x) =>
                        x.run_id === r.id &&
                        !['succeeded', 'skipped', 'cancelled'].includes(x.status),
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
            }
            w.status = 'cancelled';
            w.cancel_reason = String(reason ?? '').slice(0, 500);
            w.superseded_by = superseded_by;
            w.version++;
            w.updated_at = now();
            emit(s, 'WorkItemCancelled', w.id, {
                reason: w.cancel_reason,
                superseded_by: w.superseded_by,
            });
            audit(s, operator, 'work_item.cancel', 'work_item', w.id, {
                reason: w.cancel_reason,
                superseded_by: w.superseded_by,
            });
            return w;
        });
    }
}
