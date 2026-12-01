import { randomUUID } from 'node:crypto';
import { getRuntime } from './project/platform/runtime.js';
import { fileURLToPath } from 'node:url';
export const inject = ['tools', 'agents', 'webServer'];
export function apply(ctx) {
    const route = ctx.webServer.register({
        kind: 'exact',
        path: '/laep-role-acceptance',
        async handler(_req, res) {
            let parent;
            try {
                const { service } = getRuntime();
                const item = await service.createWorkItem({
                    title: 'Synthetic LoongArch fperm fixture',
                    description: 'The toy fperm fixture needs a one-line correction.',
                    kind: 'bug',
                    workspace_path: fileURLToPath(new URL('./worktree', import.meta.url)),
                });
                const { run } = await service.startRun(item.id, 'llvm.issue-fix', 2);
                parent = await ctx.agents.create({
                    sessionId: 'laep-fixture-parent-' + randomUUID(),
                    agentOptions: { provider: 'deepseek-official', model: 'deepseek-flash' },
                });
                const steps = [];
                for (let i = 0; i < 4; i++) {
                    const batch = await ctx.tools.execute({
                        agent: parent.agent,
                        signal: AbortSignal.timeout(40_000),
                        calls: [
                            {
                                type: 'tool-call',
                                id: 'advance-' + i,
                                name: 'laep_run_next_task',
                                arguments: JSON.stringify({ run_id: run.id }),
                            },
                        ],
                    });
                    const result = batch.results[0].result;
                    steps.push({ isError: result.isError });
                    const detail = await service.getRun(run.id);
                    if (detail.tasks[i].status !== 'succeeded') break;
                }
                res.setHeader('content-type', 'application/json');
                res.end(JSON.stringify({ steps, run: await service.getRun(run.id) }));
            } catch (error) {
                res.statusCode = 500;
                res.end(String(error.stack));
            } finally {
                await parent?.dispose();
            }
        },
    });
    return route;
}
