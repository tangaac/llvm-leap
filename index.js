import { installRolePolicies as installIssueFixV2Policies } from './platform/workflows/releases/llvm.issue-fix.v2/dsh-policy.js';
import { installRolePolicies as installIssueFixV3Policies } from './platform/workflows/releases/llvm.issue-fix.v3/dsh-policy.js';
import { installRolePolicies as installIssueFixV4Policies } from './platform/workflows/releases/llvm.issue-fix.v4/dsh-policy.js';
import { installSessionObservability } from './platform/runtime/session-observability.js';
import { WorkflowRegistry } from './platform/workflows/registry.js';
import { defineLaepTools } from './platform/dsh-tools.js';
import { laepDispatch } from './platform/web-api.js';
import {
    configureLaepScheduleDispatch,
    tickLaepScheduler,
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
    // 每个“经 Git 发布”的工作流版本都要装自己的固定角色策略（v3 在 v2 基础上
    // 增加 publish_mr 投递步骤）。已发布 release 缺失时跳过并告警，不让宿主起不来。
    const registry = new WorkflowRegistry();
    for (const [install, version] of [
        [installIssueFixV2Policies, 2],
        [installIssueFixV3Policies, 3],
        [installIssueFixV4Policies, 4],
    ]) {
        const release = registry.release('llvm.issue-fix', version);
        if (release) install(ctx, release.roles);
        else console.warn(`LAEP release llvm.issue-fix@${version} unavailable; role policies skipped`);
    }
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
        // Resolve the schedule seam lazily at call time (the service may start
        // after this plugin's effect runs — eager ctx.get here used to cache null
        // forever and left integrations/dsh-schedules stuck at available:false).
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
        const timer = setInterval(() => {
            tickLaepScheduler().catch((err) => console.warn('LAEP scheduler tick failed:', err));
            tickLaepOutbox().catch((err) => console.warn('LAEP outbox tick failed:', err));
        }, 5000);
        // worktree 对账（P3）：孤儿首见时间戳落账，宽限期从首见起算。30min 节流，
        // 只在有新增/翻转时写盘（workspace.js 内部判定）。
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

    // LAEP control-plane API (/laep/api/*) for the LAEP panel in the client half.
    // GET reads, POST commands; no agent execution over HTTP unless the operator
    // sets LAEP_ENABLE_HTTP_EXECUTION=1 — then a synthetic exec wrapping this
    // plugin's root ctx enables POST /laep/api/runner/advance-next (the role
    // agents resolve through ctx.get('subagents'), which the plugin injects).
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
            // DSH owns the access policy of the embedded panel; its WebServer seam
            // does not supply a per-user principal for this plugin route.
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
