import { installSessionObservability } from './platform/runtime/session-observability.js';
import { WorkflowRegistry } from './platform/workflows/registry.js';
import { defineLaepTools } from './platform/dsh-tools.js';
import { laepDispatch } from './platform/web-api.js';
import {
    configureLaepScheduleDispatch,
    getRuntime,
    tickLaepScheduler,
    tickLaepAutomations,
    tickLaepOutbox,
    tickLaepWorktreeAudit,
} from './platform/runtime.js';

export const name = 'llvm-issue-workflow';
// `subagents` seam runs the role agents; the host workflow engine is broken in
// DSH 0.2.2-rc.1 (fails on any script with "Node.js is not compiled with
// TypeScript support"), so it is deliberately NOT injected.
// `webServer` serves the LAEP Control Plane at /laep/api/*.
export const inject = ['tools', 'subagents', 'webServer', 'llm'];

export function apply(ctx) {
    const groups = new Map();
    for (const profile of new WorkflowRegistry().packs.listAgentProfiles()) {
        if (!profile.toolGuard) continue;
        if (!groups.has(profile.toolGuard)) groups.set(profile.toolGuard, {});
        groups.get(profile.toolGuard)[profile.id] = profile;
    }
    for (const [guard, profiles] of groups) guard.installRolePolicies(ctx, profiles);
    // 角色子会话观测（模型/用量，AGENTS §5）：与角色策略同一公共事件 seam，
    // 但不属于钉住的执行契约。presets 缺失时静默降级，读取端标记缺失。
    try {
        installSessionObservability(ctx);
    } catch (error) {
        console.warn('LAEP session observability unavailable:', error?.message ?? error);
    }
    for (const tool of defineLaepTools()) ctx.tools.register(tool);

    // Persistent LAEP schedules dispatch through DSH when a schedule targets a
    // DSH task. The browser never owns a timer.
    ctx.effect(() => {
        const safeGetSchedule = () => {
            try {
                return ctx.get('schedule');
            } catch {
                return null;
            }
        };
        configureLaepScheduleDispatch(
            async ({ id }) => {
                const schedule = safeGetSchedule();
                if (!schedule?.run)
                    throw new Error('DSH Schedule Service unavailable in this profile');
                const result = await schedule.run({ id });
                if (
                    result &&
                    typeof result === 'object' &&
                    result.code === 'schedule_execution_pending'
                )
                    throw new Error('DSH scheduled task is already running');
                return result;
            },
            async () => {
                const schedule = safeGetSchedule();
                if (!schedule?.list) return { available: false, items: [] };
                const page = await schedule.list({ active: true, limit: 100 });
                return {
                    available: true,
                    items: (page?.items ?? []).map((x) => ({
                        id: x.id,
                        title: x.title ?? x.name ?? x.id,
                    })),
                };
            },
        );
        const dispatcherTask = process.env.LAEP_AUTOMATION_DSH_TASK_ID?.trim();
        let lastKickoff = 0;
        let kickingOff = false;
        const tickAutomations = async () => {
            await tickLaepAutomations();
            const schedule = dispatcherTask && safeGetSchedule();
            if (!schedule?.run || kickingOff || Date.now() - lastKickoff < 30000
                || !getRuntime().automations.hasAgentWork()) return;
            kickingOff = true;
            lastKickoff = Date.now();
            try {
                await schedule.run({ id: dispatcherTask });
            } finally {
                kickingOff = false;
            }
        };
        const timer = setInterval(() => {
            tickAutomations().catch((err) => console.warn('LAEP automation tick failed:', err));
            tickLaepScheduler().catch((err) => console.warn('LAEP scheduler tick failed:', err));
            tickLaepOutbox().catch((err) => console.warn('LAEP outbox tick failed:', err));
        }, 5000);
        const auditTimer = setInterval(
            () =>
                tickLaepWorktreeAudit().catch((err) =>
                    console.warn('LAEP worktree audit failed:', err),
                ),
            30 * 60 * 1000,
        );
        return () => {
            clearInterval(timer);
            clearInterval(auditTimer);
        };
    }, 'laep: persistent scheduler worker');

    ctx.effect(() => {
        const safeGetSchedule = () => {
            try {
                return ctx.get('schedule');
            } catch {
                return null;
            }
        };
        return ctx.webServer.register({
            kind: 'prefix',
            path: '/laep/api',
            handler: (req, res) =>
                laepDispatch(req, res, {
                    operator: { id: 'dsh-operator', role: 'maintainer' },
                    schedule: safeGetSchedule(),
                    ...(process.env.LAEP_ENABLE_HTTP_EXECUTION === '1'
                        ? {
                              exec: {
                                  agent: { ctx },
                                  signal: AbortSignal.timeout(55 * 60 * 1000),
                              },
                          }
                        : {}),
                }),
        });
    }, 'laep: control-plane api routes');
}
