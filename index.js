import { defineTool } from '@deepseek-ai/dsh-tools';
import { definePipelineTools, pollUpstreamIssues } from './pipeline/tools.js';
import { dispatch as uiDispatch } from './pipeline/ui-api.js';
import { installTranscriptCapture } from './pipeline/transcript.js';
import { installRolePolicies } from './platform/workflows/releases/llvm.issue-fix.v2/dsh-policy.js';
import { WorkflowRegistry } from './platform/workflows/registry.js';
import { defineLaepTools } from './platform/dsh-tools.js';
import { laepDispatch } from './platform/web-api.js';
import {
    configureLaepScheduleDispatch,
    tickLaepScheduler,
    tickLaepOutbox,
    tickLaepPipelineSync,
    tickLaepWorktreeAudit,
} from './platform/runtime.js';

export const name = 'llvm-issue-workflow';
// `subagents` seam runs the role agents; the host workflow engine is broken in
// DSH 0.2.2-rc.1 (fails on any script with "Node.js is not compiled with
// TypeScript support"), so it is deliberately NOT injected.
// `webServer` serves the dashboard UI: /llvm-pipeline/api/* (see pipeline/ui-api.js).
export const inject = ['tools', 'subagents', 'webServer', 'llm'];

export function apply(ctx) {
    // design-v4 C1: capture the role agents' session event streams (reasoning,
    // tool calls, tool results) while they run — the child session is disposed
    // when the activation settles, so a later read would find nothing.
    installTranscriptCapture(ctx);
    installRolePolicies(ctx, new WorkflowRegistry().release('llvm.issue-fix', 2).roles);
    // Single-issue tool of the previous generation: it drove the broken workflow
    // engine. Keep the name
    // registered so old prompts fail loudly instead of mysteriously.
    ctx.tools.register(
        defineTool({
            name: 'llvm_issue_prepare_patch',
            description:
                'DEPRECATED: the host workflow engine this tool relied on is broken in the current DSH build. Use the llvm_pipeline_* tools instead (llvm_pipeline_poll_issues / llvm_pipeline_next_action and following).',
            parameters: {
                issue_number: {
                    type: 'number',
                    required: true,
                    description: 'Positive upstream issue number',
                },
                issue_title: {
                    type: 'string',
                    required: true,
                    description: 'Positive upstream issue title',
                },
                issue_body: {
                    type: 'string',
                    required: true,
                    description: 'Issue description and reproduction details',
                },
            },
            // dsh-tools' defineTool reads output.render unconditionally; without this
            // the whole plugin fails to activate with "Cannot read properties of
            // undefined (reading 'render')" (same workaround as pipeline/tools.js).
            output: {
                schema: { type: 'string' },
                render: () => [{ type: 'text', text: 'DEPRECATED — use llvm_pipeline_* tools.' }],
            },
            async execute() {
                throw new Error(
                    'llvm_issue_prepare_patch is deprecated: the host workflow engine is broken in this DSH build. Use the llvm_pipeline_* tools instead.',
                );
            },
        }),
    );

    // Automation pipeline tools (see pipeline/README.md and the grilling-consensus design).
    for (const tool of definePipelineTools(defineTool)) {
        ctx.tools.register(tool);
    }

    // LAEP Phase 0–5 domain/workflow/patch-review tools. The existing issue pipeline
    // remains available as a compatibility workflow while new work items use LAEP.
    for (const tool of defineLaepTools()) ctx.tools.register(tool);

    // Dashboard HTTP API. The client half fetches these routes directly (the browser
    // cannot call ctx.tools); uiDispatch delegates to the same pipeline/ modules the
    // tools use, so there is exactly one read path into the pipeline state.
    ctx.effect(
        () =>
            ctx.webServer.register({
                kind: 'prefix',
                path: '/llvm-pipeline/api',
                handler: async (req, res) => {
                    const send = (status, payload) => {
                        res.writeHead(status, {
                            'Content-Type': 'application/json; charset=utf-8',
                        });
                        res.end(JSON.stringify(payload));
                    };
                    if (req.method !== 'POST') {
                        send(405, { error: 'POST only' });
                        return;
                    }
                    const method = new URL(req.url, 'http://dsh.internal').pathname
                        .slice('/llvm-pipeline/api/'.length)
                        .replace(/\/+$/, '');
                    let body = {};
                    try {
                        const chunks = [];
                        for await (const chunk of req) chunks.push(chunk);
                        const raw = Buffer.concat(chunks).toString('utf8');
                        if (raw) body = JSON.parse(raw);
                    } catch {
                        send(400, { error: 'invalid JSON body' });
                        return;
                    }
                    try {
                        // 'poll' is a real pipeline mutation and runs long (git fetch); the rest are
                        // reads or local writes. Route them through the shared implementation.
                        // schedule is optional (web-profile only) — resolved lazily, not injected,
                        // so the plugin still loads on profiles without the schedule service.
                        // headers pass through for the webhook receiver's X-Gitlab-Token check;
                        // a __status field in the result overrides the HTTP status (401 for a
                        // bad webhook secret — GitLab must NOT retry on auth failures).
                        const out = await uiDispatch(method, body, {
                            schedule: ctx.get('schedule'),
                            llm: ctx.get('llm'),
                            headers: req.headers,
                        });
                        if (out && typeof out === 'object' && '__status' in out) {
                            const { __status, ...rest } = out;
                            send(Number(__status) || 200, rest);
                            return;
                        }
                        send(200, out);
                    } catch (err) {
                        send(500, { error: String(err?.message ?? err).slice(0, 500) });
                    }
                },
            }),
        'llvm-pipeline: dashboard api routes',
    );

    // Persistent LAEP scheduler. Schedule definitions and run leases live in the
    // LAEP store; DSH Schedule Service is used only as the execution delivery
    // adapter for the referenced DSH task. The browser never owns a timer.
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
                        prompt: String(x.prompt ?? '').slice(0, 180),
                    })),
                };
            },
            async () => uiDispatch('advance', {}, { schedule: safeGetSchedule() }),
        );
        const timer = setInterval(() => {
            tickLaepScheduler().catch((err) => console.warn('LAEP scheduler tick failed:', err));
            tickLaepOutbox().catch((err) => console.warn('LAEP outbox tick failed:', err));
        }, 5000);
        const syncTimer = setInterval(
            () =>
                tickLaepPipelineSync().catch((err) =>
                    console.warn('LAEP pipeline sync failed:', err),
                ),
            30000,
        );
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
            clearInterval(syncTimer);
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

// Kept for completeness: programmatic poll entry (used by tests / future schedulers).
export { pollUpstreamIssues };
