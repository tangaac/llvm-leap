// platform/runtime.js — THE composition root of the LAEP runtime.
//
// Architecture review 2026-11-30, candidate #1: platform/web-api.js and
// platform/dsh-tools.js each assembled their own object graph
// ({store, registry, service, runner, scheduler, outbox}) with different
// wiring — the HTTP path carried a fake executor, the inline outbox handler
// and the automation gate; the DSH tool path carried the real executor but no
// scheduler/outbox at all, and the automation gate only existed on the HTTP
// path. Behavior depended on the entry point (locality failure).
//
// Now this module is the only place that assembles the runtime. web-api.js and
// dsh-tools.js are thin transport adapters over it: they translate HTTP/tool
// calls, they do not assemble object graphs.
//
// Deliberate policy that lives HERE (one place, one test surface):
//   - "HTTP never executes agents": getRuntime() wires the no-agent runner;
//     real execution binds per-call via runnerFor(executor) in DSH tool
//     context (the tool's exec carries the subagent context).
//   - automation gate: non-manual workflow schedules are skipped unless
//     auto_fix_enabled allows them. Manual runs bypass the gate.
//   - outbox handler for workflow.run_requested only marks the run
//     dispatch-ready; it never executes an agent (same policy as HTTP).
//
// DSH, GitHub and GitLab access stays behind the runtime adapters below.
import { JsonStore, emit } from './application/store.js';
import { WorkflowRegistry } from './workflows/registry.js';
import { PlatformService } from './application/service.js';
import { WorkflowRunner } from './application/runner.js';
import { PersistentScheduler } from './application/scheduler.js';
import { deliveryTitle, renderHandoffMarkdown, stageReport, taskHandoff } from './domain/delivery-report.js';
import { AutomationService } from './application/automations.js';
import { dshExecutor } from './runtime/dsh-executor.js';
import { OutboxWorker } from './application/outbox.js';
import { KnowledgeService } from './application/knowledge.js';
import path from 'node:path';
import { runtimeConfig } from './runtime/runtime-config.js';
import { ensureLaepUpstreamSynced } from './runtime/upstream.js';
import {
    pushBranch,
    createMergeRequest,
    findOpenMergeRequestByBranch,
    publishMergeRequestReview,
    assertBaseReachable,
} from './integrations/gitlab.js';
import {
    workspaceSlug,
    LocalGitWorktreeWorkspace,
} from './runtime/workspace.js';
import { createDefaultExecutorRegistry } from './runtime/executor-registry.js';
import { ModelRouter, BudgetGuard } from './runtime/budget-guard.js';
import { StuckDetector } from './runtime/stuck-detector.js';
import { SubagentManager } from './runtime/subagents.js';
import { VerifierRegistry, runVerifierProfile } from './runtime/verifier.js';
import { SkillRegistry } from './runtime/skills.js';
import { Condenser } from './runtime/condenser.js';
import { TaskTracker } from './runtime/task-tracker.js';
import { ActionApprovalQueue } from './runtime/security-policy.js';

let RUNTIME = null;
let RUNTIME_HOME = null;
let SCHEDULE_DISPATCH = async () => {
    throw new Error('DSH Schedule Service unavailable in this profile');
};
let SCHEDULE_LIST = async () => ({ available: false, items: [] });

export function configureLaepHome(home) {
    const resolved = path.resolve(home);
    if (RUNTIME_HOME && RUNTIME_HOME !== resolved)
        throw new Error('LAEP runtime is already configured for another home');
    if (RUNTIME && RUNTIME_HOME !== resolved) throw new Error('LAEP runtime already initialized');
    RUNTIME_HOME = resolved;
}
export function configureLaepScheduleDispatch(dispatch, list) {
    SCHEDULE_DISPATCH = typeof dispatch === 'function' ? dispatch : SCHEDULE_DISPATCH;
    SCHEDULE_LIST = typeof list === 'function' ? list : SCHEDULE_LIST;
}
// Accessor for the DSH task execution adapter used by persistent schedules.
export function scheduleAdapters() {
    return { dispatch: SCHEDULE_DISPATCH, list: SCHEDULE_LIST };
}
export async function listDshSchedules() {
    try {
        return await SCHEDULE_LIST();
    } catch (e) {
        return { available: false, items: [], error: String(e?.message ?? e).slice(0, 200) };
    }
}

export function runnerFor(executor) {
    const rt = getRuntime();
    return new WorkflowRunner(
        rt.service,
        { runTask: executor },
        {
            withWorkspace: async (item, task, patch, use, { signal } = {}) => {
                signal?.throwIfAborted();
                const implementationDisabled =
                    task.task_type === 'implementation' &&
                    process.env.LAEP_ENABLE_AGENT_WRITES !== '1';
                const verificationDisabled =
                    task.task_type === 'verification' &&
                    process.env.LAEP_ENABLE_LOCAL_VERIFICATION !== '1';
                if (implementationDisabled || verificationDisabled) return use();
                if (!item.workspace_path) {
                    try {
                        const provisioned = await provisionLaepWorkspace(item, { signal });
                        item = { ...item, ...provisioned };
                    } catch (error) {
                        return {
                            output: {
                                status: 'waiting_human',
                                summary: `工作区自动创建失败：${String(error.message ?? error).slice(0, 300)}`,
                            },
                        };
                    }
                }
                const repoPath = item.repo_config?.repo_path ?? runtimeConfig().mainCheckout;
                return rt.workspaceProvider.withAttemptCheckout(item, task, patch, use, {
                    mainCheckout: repoPath, signal,
                });
            },
            verifier: async (input) => {
                if (process.env.LAEP_ENABLE_LOCAL_VERIFICATION !== '1') return null;
                const profileId =
                    input.task?.verifier_profile ??
                    input.run?.verifier_profile ??
                    input.workItem?.repo_config?.verifier_profile ??
                    'llvm-loongarch-lit';
                const profile =
                    rt.verifiers.get(profileId) ?? rt.verifiers.get('llvm-loongarch-lit');
                if (!profile) return null;
                return runVerifierProfile(profile, {
                    path: input.path,
                    patch: input.patch,
                    step: 'gate',
                    signal: input.signal,
                    env: { target: runtimeConfig().litTarget },
                });
            },
            deliver: deliverPatch,
        },
    );
}

// P2：工单工作区自动 provision。slug 确定性（workspaceSlug）保证幂等；新建与
// adopt（provision 崩溃后的落账断档恢复）都经 setWorkItemWorkspace 落账。
export async function provisionLaepWorkspace(item, { signal } = {}) {
    signal?.throwIfAborted();
    if (item.workspace_path)
        return {
            workspace_path: item.workspace_path,
            workspace_branch: item.workspace_branch ?? null,
        };
    const cfg = runtimeConfig({
        repoPath: item.repo_config?.repo_path ?? null,
        upstreamRepo: item.repo_config?.upstream_repo ?? null,
        baseBranch: item.repo_config?.base_branch ?? null,
    });
    const useCustomRepo = Boolean(item.repo_config?.repo_path);
    if (!useCustomRepo) await ensureLaepUpstreamSynced(cfg, { signal });
    signal?.throwIfAborted();
    const rt = getRuntime();
    const referenced = [];
    for (const w of Object.values(rt.store.read().work_items ?? {})) {
        if (w.workspace_path && w.id !== item.id) referenced.push(w.workspace_path);
    }
    const ws = rt.workspaceProvider.provision({
        mainCheckout: cfg.mainCheckout,
        worktreesRoot: cfg.worktreesRoot,
        slug: workspaceSlug(item.id),
        baseRef: useCustomRepo
            ? (item.repo_config?.base_branch ?? 'HEAD')
            : 'refs/laep/upstream-main',
        referencedPaths: referenced,
    });
    await rt.service.setWorkItemWorkspace(item.id, ws);
    return { workspace_path: ws.path, workspace_branch: ws.branch };
}

// HTTP can inspect work and record decisions. Only a DSH tool context can
// claim a step, including entering the final maintainer checkpoint.
const httpRunner = (service) => {
    const advance = async (runId) => ({
        run: await service.getRun(runId),
        status: 'requires_dsh',
        summary: '在 DSH 会话中调用 laep_run_next_task 推进工作流。',
    });
    return { advance, drain: async (runId) => [await advance(runId)] };
};

// ---- ADR-003：GitLab 投递（组合根是唯一 import integrations/gitlab 写操作的地方）
// 护栏：只写内部 GitLab（push ai/* 分支 + 开 MR）；幂等（先采纳同分支开放 MR）；
// 上游 GitHub 永不写。handler 只被 OutboxWorker 调用。
async function gitlabCreateMrHandler(payload, { id }) {
    const rt = getRuntime();
    const branch = payload.branch;
    if (!branch || !String(branch).startsWith('ai/'))
        throw new Error(`refusing to deliver non-ai branch ${branch} (ADR-003)`);
    const item = rt.store.read().work_items[payload.work_item_id];
    if (!item?.workspace_path)
        throw new Error(`work item ${payload.work_item_id} has no workspace to push from`);
    const open = await findOpenMergeRequestByBranch(rt.store, branch);
    if (open) {
        if (open.head_commit_sha && open.head_commit_sha !== payload.head_commit_sha)
            throw new Error('Existing internal MR is on a different commit. Resolve it before adopting the MR.');
        await rt.service.recordGitlabMrDelivery(id, open);
        return { mr: open, adopted: true };
    }
    // 基线防呆：base 必须是内网目标分支的祖先，否则 MR 会混入上游中间提交噪音。
    // 失败拋出 → Outbox 退避 → delivery 停待人工，指引同步内网分支或调整基线。
    await assertBaseReachable(rt.store, {
        baseCommitSha: payload.base_commit_sha,
        targetBranch: rt.store.read().integrations?.gitlab?.gitlabTargetBranch ?? 'main',
    });
    await pushBranch(rt.store, {
        worktree: item.workspace_path,
        branch,
        headCommitSha: payload.head_commit_sha,
    });
    const mr = await createMergeRequest(rt.store, {
        branch,
        title: payload.title,
        body: payload.body,
    });
    await rt.service.recordGitlabMrDelivery(id, mr);
    return { mr, adopted: false };
}

// runner 的 delivery 任务执行器（ADR-003）：登记意图 → 立即尝试 drain →
// 按 final 状态产出任务结果。失败不重试堆叠：意图每 PatchSet 幂等，后台 tick
// 会继续重试；超限死信后由人工 laep_retry_delivery / HTTP retry 重推。
async function deliverPatch({ task, workItem, patch, signal }) {
    signal?.throwIfAborted();
    const rt = getRuntime();
    const event = await rt.service.requestGitlabMr({
        patchset_id: patch.id,
        task_id: task.id,
        work_item_id: workItem.id,
        branch: patch.branch,
        title: deliveryTitle(workItem),
    }, { taskLeaseId: task.lease_id });
    signal?.throwIfAborted();
    if (event.status === 'pending' || event.status === 'processing')
        await rt.outbox.drain({ limit: 5 });
    await rt.service.reconcileGitlabDeliveries();
    const fresh = rt.store.read().outbox.find((x) => x.id === event.id);
    const mr = fresh?.result?.mr ?? null;
    if (fresh?.status === 'done')
        return {
            output: {
                status: 'succeeded',
                summary: `内部 GitLab MR 已就绪：${mr?.url ?? ''}${fresh.result?.adopted ? '（采纳已存在的开放 MR）' : ''}`,
                mr_url: mr?.url ?? null,
                mr_iid: mr?.iid ?? null,
                delivery_event_id: fresh.id,
            },
        };
    return {
        output: {
            status: 'waiting_human',
            summary: `GitLab 投递未完成（${fresh?.last_error ?? fresh?.status}）；投递意图已登记，后台将自动重试，死信后需人工 laep_retry_delivery。`,
            delivery_event_id: fresh?.id ?? event.id,
        },
    };
}

// Automation gate: one implementation, exercised by every dispatch path
// (previously inlined in the HTTP adapter only — dsh-side schedule dispatch
// never went through it).
async function automationGate(payload, service) {
    if (!payload.manual) {
        const schedule = payload.schedule ?? {};
        const automation = await service.automationSettings();
        if (schedule.target_type === 'workflow' && !automation.auto_fix_enabled)
            return { status: 'skipped', reason: 'automatic_ai_fix_disabled' };
    }
    return null;
}

async function dispatchScheduled(payload, service) {
    const gate = await automationGate(payload, service);
    if (gate) return gate;
    const schedule = payload.schedule ?? {};
    if (schedule.target_type === 'workflow') {
        const template = schedule.work_item_template ?? {};
        const key = payload.idempotency_key ?? `schedule:${schedule.id}:${payload.schedule_run_id}`;
        // 去重复盘（2026-12-01 #244525）：手动触发曾每次铸新 manual:<uuid> 键，
        // 同一上游 issue 重复建单。模板声明 upstream_ref 时，dedupe_key 与
        // source_ref 均派生自上游 issue，跨路径（同步/API/调度）收敛到同一工单；
        // 活跃 run 闸门阻止重复运行叠加。
        const upstream = template.upstream_ref ?? null;
        const dedupeKey = upstream ? `upstream-issue:${upstream.system}:${upstream.id}` : key;
        const sourceRef = upstream
            ? {
                  system: upstream.system,
                  id: upstream.id,
                  ...(upstream.url ? { url: upstream.url } : {}),
              }
            : { system: 'laep-schedule', id: schedule.id };
        const item = await service.createWorkItem({
            title: template.title || schedule.name,
            kind: template.kind || 'bug',
            priority: template.priority || 'P2',
            description: template.description || schedule.description || '',
            workspace_path: template.workspace_path,
            source_ref: sourceRef,
            dedupe_key: dedupeKey,
            created_by: 'scheduler',
        });
        if (!['new', 'accepted', 'active', 'blocked'].includes(item.status))
            return {
                status: 'skipped',
                reason: `work_item_${item.status}`,
                work_item_id: item.id,
            };
        const activeRun = Object.values(getRuntime().store.read().workflow_runs ?? {}).find(
            (r) =>
                r.work_item_id === item.id &&
                ['queued', 'running', 'paused', 'waiting_human'].includes(r.status),
        );
        if (activeRun)
            return {
                status: 'skipped',
                reason: 'work_item_has_active_run',
                work_item_id: item.id,
                run_id: activeRun.id,
            };
        const started = await service.startRun(
            item.id,
            schedule.workflow_id,
            schedule.workflow_version ?? getRuntime().registry.latestVersion(schedule.workflow_id),
            {
                idempotency_key: key,
                schedule_id: schedule.id,
                schedule_run_id: payload.schedule_run_id,
            },
            { scheduled: true },
        );
        return {
            status: 'queued',
            work_item_id: item.id,
            run_id: started.run.id,
            summary: `已创建 Workflow Run ${started.run.id}`,
        };
    }
    if (schedule.target_type === 'dsh_task') return SCHEDULE_DISPATCH(payload);
    throw new Error(`Unsupported schedule target: ${schedule.target_type ?? 'unknown'}`);
}

export function getRuntime() {
    if (!RUNTIME) {
        const store = new JsonStore(RUNTIME_HOME ?? undefined);
        const registry = new WorkflowRegistry();
        for (const d of Object.values(store.read().workflow_definitions ?? {})) {
            try {
                registry.register(d);
            } catch (e) {
                console.warn('LAEP stored workflow ignored:', e.message);
            }
        }
        const service = new PlatformService(store, registry);
        const knowledge = new KnowledgeService(store);
        const automations = new AutomationService(store, {
            workflows: registry,
            scripts: new Map([['worktree_audit', { run: auditLaepWorktrees, replaySafe: true }]]),
        });
        const scheduler = new PersistentScheduler(store, {
            dispatch: (payload) => dispatchScheduled(payload, service),
            latestWorkflowVersion: (id) => registry.latestVersion(id),
        });
        const outbox = new OutboxWorker(store, {
            handlers: {
                'workflow.run_requested': async ({ run_id }) => {
                    await store.transaction((s) => {
                        const r = s.workflow_runs[run_id];
                        if (!r) throw new Error('workflow run not found');
                        if (r.dispatch_status === 'ready') return;
                        r.dispatch_status = 'ready';
                        r.dispatch_ready_at = new Date().toISOString();
                        emit(s, 'WorkflowRunReadyForExecution', r.id, {});
                    });
                    return { run_id, status: 'ready_for_dsh_execution' };
                },
                // ADR-003：LAEP 唯一的远端写 handler（内部 GitLab）。组合根是
                // 唯一 import integrations/gitlab.js 写函数的地方；重试/去重/
                // 死信由 OutboxWorker 语义承担。
                'gitlab.create_mr': gitlabCreateMrHandler,
                'gitlab.publish_review': (payload) => publishMergeRequestReview(store, payload),
            },
        });
        const executors = createDefaultExecutorRegistry();
        const modelRouter = new ModelRouter();
        const budgetGuard = new BudgetGuard({ router: modelRouter });
        const stuckDetector = new StuckDetector();
        const subagents = new SubagentManager({
            executors,
            modelRouter,
            budgetGuard,
            stuckDetector,
        });
        const verifiers = new VerifierRegistry({ packRegistry: registry.packs });
        const skills = new SkillRegistry({ roots: [process.cwd()] });
        const condenser = new Condenser();
        const taskTracker = new TaskTracker();
        const actionApprovals = new ActionApprovalQueue(store);
        const cfg = runtimeConfig();
        const workspaceProvider = new LocalGitWorktreeWorkspace({
            mainCheckout: cfg.mainCheckout,
            worktreesRoot: cfg.worktreesRoot,
            graceDays: cfg.worktreeGraceDays,
        });
        RUNTIME = {
            store,
            registry,
            service,
            knowledge,
            automations,
            runner: httpRunner(service),
            scheduler,
            outbox,
            executors,
            modelRouter,
            budgetGuard,
            stuckDetector,
            subagents,
            verifiers,
            skills,
            condenser,
            taskTracker,
            actionApprovals,
            workspaceProvider,
        };
    }
    return RUNTIME;
}

export async function tickLaepAutomations(exec = null) {
    const rt = getRuntime();
    if (!exec) return rt.automations.tick();
    const execute = (signal) => dshExecutor({ ...exec, signal }, {
        modelRouter: rt.modelRouter,
        budgetGuard: rt.budgetGuard,
        skillRegistry: rt.skills,
        condenser: rt.condenser,
    });
    return rt.automations.tick({
        scripts: false,
        signal: exec.signal,
        agent: async ({ id, action, dispatch_count, trigger }, { signal }) => {
            const profile = rt.registry.packs.agentProfile(action.agent_profile);
            if (!profile?.toolGuard || profile.policy !== 'read-only' || profile.task_type !== 'triage')
                throw new Error('Read-only agent profile is unavailable');
            const workItem = await rt.service.getWorkItem(action.work_item_id);
            const task = {
                id,
                title: 'Automation triage',
                task_type: profile.task_type,
                owner_role: profile.role,
                tool_policy_id: profile.policy,
                instructions: action.instructions,
                attempt_count: dispatch_count,
                acceptance_criteria: [
                    '说明复现状态、原因判断和依据。',
                    '提供可执行的实施顺序和有明确通过条件的验证项。',
                ],
            };
            const handoff = taskHandoff({ task, workItem, run: { id }, attempt: dispatch_count, trigger });
            task.input_handoff_markdown = renderHandoffMarkdown(handoff);
            const output = await execute(signal)({ role: profile.role, task, workItem, context: { profile, artifacts: {} } });
            const result = {
                ...output,
                handoff_markdown: task.input_handoff_markdown,
                report: stageReport({ ...task, output }),
            };
            if (result.status === 'succeeded' && profile.validateSuccess?.(result) !== false)
                return { status: 'completed', result };
            return { status: 'failed', result, error: result.status === 'succeeded'
                ? 'Agent did not return valid structured evidence'
                : result.summary };
        },
        workflow: async (run, { signal }) => {
            const { action } = run;
            const automationClaim = { runId: run.id, leaseId: run.lease.id };
            signal.throwIfAborted();
            const workflowId = run.workflow_run_id ?? (await rt.service.startRun(
                action.work_item_id, action.workflow_id, action.workflow_version,
                {},
                { automationClaim },
            )).run.id;
            const current = await rt.service.getRun(workflowId);
            let step;
            if (['queued', 'running'].includes(current.status)) {
                step = await runnerFor(execute(signal)).advance(workflowId, { automationClaim, signal });
            }
            const after = await rt.service.getRun(workflowId);
            const status = {
                succeeded: 'completed', failed: 'failed', cancelled: 'cancelled',
                paused: 'waiting_human', waiting_human: 'waiting_human',
            }[after.status] ?? 'pending';
            const lastStep = after.tasks.find((task) => task.id === step?.task?.id)
                ?? after.tasks.find((task) => task.status === 'waiting_human');
            const next = after.tasks.find((task) => ['ready', 'pending'].includes(task.status) &&
                (task.depends_on ?? []).every((id) => after.tasks.some((dep) => dep.id === id &&
                    ['succeeded', 'skipped'].includes(dep.status))));
            const result = {
                step: lastStep?.title ?? null,
                summary: lastStep?.report?.summary ?? null,
                report: lastStep?.report ?? null,
                next_step: status === 'pending' ? next?.title ?? null : null,
                handoff_markdown: lastStep?.input_handoff_markdown ?? null,
            };
            return { status, workflow_run_id: workflowId, result };
        },
    });
}

export async function tickLaepScheduler() {
    return getRuntime().scheduler.tick();
}
export async function tickLaepOutbox() {
    const out = await getRuntime().outbox.drain({ limit: 20 });
    // ADR-003：崩溃恢复对账 —— 已投递事件补齐 publish_mr 任务/工单落账。
    const reconciled = await getRuntime().service.reconcileGitlabDeliveries();
    return { ...out, reconciled };
}
// ---- worktree 生命周期（P2 provision 见上；P3 对账/回收见下）----------------

// A workspace remains referenced while a LAEP WorkItem points to it.
function referencedWorkspaceMap(rt) {
    const map = {};
    for (const w of Object.values(rt.store.read().work_items ?? {})) {
        if (w.workspace_path) map[path.resolve(w.workspace_path)] = `work_item:${w.id}`;
    }
    return map;
}

function worktreeAuditArgs() {
    const cfg = runtimeConfig();
    return {
        mainCheckout: cfg.mainCheckout,
        worktreesRoot: cfg.worktreesRoot,
        graceDays: Number(cfg.worktreeGraceDays ?? 7),
        referencedMap: referencedWorkspaceMap(getRuntime()),
    };
}

export async function auditLaepWorktrees() {
    const rt = getRuntime();
    return rt.workspaceProvider.audit({ store: rt.store, ...worktreeAuditArgs() });
}

export async function reclaimLaepWorktree(target) {
    const rt = getRuntime();
    return rt.workspaceProvider.reclaim({ store: rt.store, ...worktreeAuditArgs(), target });
}

// tick 入口（index.js 挂 30min 定时器）：孤儿首见时间戳落账，供宽限期计算。
// 只在有新增/翻转时写盘（workspace.js auditWorktrees 内部判定）。
export async function tickLaepWorktreeAudit() {
    const r = await auditLaepWorktrees();
    return {
        stats: r.stats,
        orphans: r.stats.orphans + r.stats.orphan_dirty,
        checked_at: r.checked_at,
    };
}
