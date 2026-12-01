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
import { OutboxWorker } from './application/outbox.js';
import { KnowledgeService } from './application/knowledge.js';
import path from 'node:path';
import { withTaskWorkspace } from './runtime/git-snapshot.js';
import { verifyLlvmPatch } from './runtime/llvm-verifier.js';
import { runtimeConfig } from './runtime/runtime-config.js';
import { ensureLaepUpstreamSynced } from './runtime/upstream.js';
import {
    workspaceSlug,
    ensureWorkspace,
    auditWorktrees,
    reclaimWorktree,
} from './runtime/workspace.js';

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
    return new WorkflowRunner(
        getRuntime().service,
        { runTask: executor },
        {
            withWorkspace: async (item, task, patch, use) => {
                const implementationDisabled =
                    task.task_type === 'implementation' &&
                    process.env.LAEP_ENABLE_AGENT_WRITES !== '1';
                const verificationDisabled =
                    task.task_type === 'verification' &&
                    process.env.LAEP_ENABLE_LOCAL_VERIFICATION !== '1';
                if (implementationDisabled || verificationDisabled) return use();
                if (!item.workspace_path) {
                    // P2（2026-12-01 设计评审）：无 workspace 不再直接等人工 ——
                    // 自动 provision（基线同步 30min 节流；同名冲突/他人引用显式
                    // 报错不静默复用）。provision 失败才落 waiting_human，消息带原因。
                    try {
                        const provisioned = await provisionLaepWorkspace(item);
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
                return withTaskWorkspace(runtimeConfig().mainCheckout, item, task, patch, use);
            },
            verifier: (input) =>
                process.env.LAEP_ENABLE_LOCAL_VERIFICATION === '1'
                    ? verifyLlvmPatch(input, { target: runtimeConfig().litTarget })
                    : null,
        },
    );
}

// P2：工单工作区自动 provision。slug 确定性（workspaceSlug）保证幂等；新建与
// adopt（provision 崩溃后的落账断档恢复）都经 setWorkItemWorkspace 落账。
// 基线：refs/laep/upstream-main，由 LAEP 自己从 GitHub 只读同步。
export async function provisionLaepWorkspace(item) {
    if (item.workspace_path)
        return {
            workspace_path: item.workspace_path,
            workspace_branch: item.workspace_branch ?? null,
        };
    const cfg = runtimeConfig();
    ensureLaepUpstreamSynced(cfg);
    const rt = getRuntime();
    const referenced = [];
    for (const w of Object.values(rt.store.read().work_items ?? {})) {
        if (w.workspace_path && w.id !== item.id) referenced.push(w.workspace_path);
    }
    const ws = ensureWorkspace({
        mainCheckout: cfg.mainCheckout,
        worktreesRoot: cfg.worktreesRoot,
        slug: workspaceSlug(item.id),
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
        const item = await service.createWorkItem({
            title: template.title || schedule.name,
            kind: template.kind || 'bug',
            priority: template.priority || 'P2',
            description: template.description || schedule.description || '',
            workspace_path: template.workspace_path,
            source_ref: { system: 'laep-schedule', id: schedule.id },
            dedupe_key: key,
            created_by: 'scheduler',
        });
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
            },
        });
        RUNTIME = {
            store,
            registry,
            service,
            knowledge,
            runner: httpRunner(service),
            scheduler,
            outbox,
        };
    }
    return RUNTIME;
}

export async function tickLaepScheduler() {
    return getRuntime().scheduler.tick();
}
export async function tickLaepOutbox() {
    return getRuntime().outbox.drain({ limit: 20 });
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
    return auditWorktrees({ store: getRuntime().store, ...worktreeAuditArgs() });
}

export async function reclaimLaepWorktree(target) {
    return reclaimWorktree({ store: getRuntime().store, ...worktreeAuditArgs(), target });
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
