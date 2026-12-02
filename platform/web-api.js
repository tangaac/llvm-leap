// LAEP dashboard HTTP API, served through the DSH host webServer (prefix
// /laep/api — see index.js). The browser cannot call ctx.tools, so the panel
// talks to this route, which delegates to the same platform/ modules the
// laep_* tools use — one read/write path into the platform state.
//
// Reads are GET, commands are POST. Agent task execution deliberately has NO
// HTTP entry: advancing a run through DSH subagents requires the tool
// execution context, so the panel points people at laep_run_next_task.
//
// This module assembles NOTHING: the object graph ({store, registry, service,
// runner, scheduler, outbox}) comes from platform/runtime.js — the one
// composition root. This file is a transport adapter: HTTP shapes in, service
// calls out. (Architecture review 2026-11-30, candidate #1.)
import { audit } from './application/store.js';
import {
    getRuntime,
    listDshSchedules,
    runnerFor,
    auditLaepWorktrees,
    reclaimLaepWorktree,
} from './runtime.js';
import { readFileSync } from 'node:fs';
import {
    listMergeRequests,
    listAccessibleProjects,
    gitlabConfig,
    updateGitlabConfig,
    setGitlabToken,
    testGitlabConnection,
} from './integrations/gitlab.js';
import { laepPromptTemplate, dshExecutor } from './runtime/dsh-executor.js';

function pageSession(detail, url) {
    const query = new URL(url, 'http://dsh.internal').searchParams;
    const integer = (name, fallback, minimum, maximum) => {
        const value = Number(query.get(name) ?? fallback);
        return Number.isSafeInteger(value) ? Math.min(maximum, Math.max(minimum, value)) : fallback;
    };
    const offset = integer('offset', 0, 0, Number.MAX_SAFE_INTEGER);
    const limit = integer('limit', 100, 1, 500);
    const timeline = detail.timeline ?? [];
    return {
        ...detail,
        total: timeline.length,
        offset,
        limit,
        next_offset: offset + limit < timeline.length ? offset + limit : null,
        timeline: timeline.slice(offset, offset + limit),
    };
}

function roles() {
    // 跟随 llvm.issue-fix 的最新已发布版本（目录即最新契约的角色面）。
    const release = getRuntime().registry.release(
        'llvm.issue-fix',
        getRuntime().registry.latestVersion('llvm.issue-fix'),
    );
    if (!release) return [];
    const catalog = JSON.parse(
        readFileSync(new URL('./team/roles.json', import.meta.url), 'utf8'),
    );
    return Object.entries(release.roles).map(([taskType, role]) => {
        const source = catalog.find((entry) => entry.id === role.role) ?? {};
        return {
            ...source,
            id: role.role,
            tools: role.tools,
            policy: role.policy,
            preset: role.preset,
            task_type: taskType,
            prompt_file: role.prompt.join(', '),
            prompt: [release.assets['shared.md'], ...role.prompt.map((file) => release.assets[file])]
                .filter(Boolean)
                .join('\n\n'),
        };
    });
}

function releasedPrompts() {
    const release = getRuntime().registry.release(
        'llvm.issue-fix',
        getRuntime().registry.latestVersion('llvm.issue-fix'),
    );
    if (!release) return [];
    return Object.entries(release.assets)
        .filter(([file]) => file.endsWith('.md'))
        .map(([file, content]) => ({
            id: file.replace(/\.md$/, ''),
            file,
            content,
            version: release.digest,
        }));
}

const seg = (req) =>
    new URL(req.url, 'http://dsh.internal').pathname
        .replace(/^\/laep\/api\/?/, '')
        .replace(/\/+$/, '')
        .split('/')
        .filter(Boolean);

async function readBody(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
        size += chunk.length;
        if (size > 1024 * 1024) throw new Error('request body exceeds 1 MiB');
        chunks.push(chunk);
    }
    const raw = Buffer.concat(chunks).toString('utf8');
    return raw ? JSON.parse(raw) : {};
}

export async function laepDispatch(
    req,
    res,
    { operator = null, exec = null, schedule = null } = {},
) {
    const { service, runner, scheduler, knowledge } = getRuntime();
    const send = (status, payload) => {
        res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(payload));
    };
    const p = seg(req);
    try {
        if (
            req.method === 'GET' &&
            p[0] === 'events' &&
            p[1] === 'stream' &&
            typeof res.write === 'function'
        ) {
            const q = new URL(req.url, 'http://dsh.internal').searchParams;
            let cursor = q.get('after') ?? req.headers?.['last-event-id'] ?? null;
            let closed = false;
            res.writeHead(200, {
                'Content-Type': 'text/event-stream; charset=utf-8',
                'Cache-Control': 'no-cache, no-transform',
                Connection: 'keep-alive',
                'X-Accel-Buffering': 'no',
            });
            res.write(': laep event stream connected\n\n');
            const pump = () => {
                if (closed) return;
                try {
                    const rows = getRuntime().store.read().events ?? [];
                    let index = cursor ? rows.findIndex((e) => e.id === cursor) : -1;
                    const fresh = cursor && index >= 0 ? rows.slice(index + 1) : rows.slice(-100);
                    for (const e of fresh) {
                        cursor = e.id;
                        res.write(`id: ${e.id}\nevent: domain\ndata: ${JSON.stringify(e)}\n\n`);
                    }
                    if (!fresh.length) res.write(': keepalive\n\n');
                } catch {
                    closed = true;
                    clearInterval(timer);
                }
            };
            const timer = setInterval(pump, 1500);
            if (!cursor) {
                const rows = getRuntime().store.read().events ?? [];
                cursor = rows.at(-1)?.id ?? null;
            }
            pump();
            const close = () => {
                closed = true;
                clearInterval(timer);
            };
            res.on?.('close', close);
            return;
        }
        if (req.method === 'GET') {
            if (p[0] === 'health')
                return send(200, {
                    ok: true,
                    service: 'LAEP',
                    node: process.version,
                    storage: getRuntime().store.file,
                        workflows: getRuntime().registry.listCurrent().length,
                });
            // worktree 对账（P3）：孤儿/引用分类 + 宽限期；回收另走 POST。
            if (p[0] === 'worktrees' && p[1] === 'audit' && p.length === 2)
                return send(200, await auditLaepWorktrees());
            if (p.length === 0) return send(200, await service.commandCenter());
            if (p[0] === 'command-center') {
                const d = await service.commandCenter();
                d.schedules = await scheduler.list();
                d.counts.schedules = d.schedules.length;
                d.counts.enabled_schedules = d.schedules.filter((x) => x.enabled).length;
                return send(200, d);
            }
            if (p[0] === 'sessions' && p.length === 1)
                return send(200, await service.listSessions());
            if (p[0] === 'sessions' && p[1] === 'by-id' && p.length === 3) {
                const detail = await service.sessionDetail(p[2]);
                if (!detail) return send(404, { error: 'session not found' });
                return send(200, pageSession(detail, req.url));
            }
            if (p[0] === 'integrations' && p[1] === 'gitlab' && p.length === 2)
                return send(200, gitlabConfig(getRuntime().store));
            if (p[0] === 'integrations' && p[1] === 'dsh-schedules' && p.length === 2)
                return send(200, await listDshSchedules());
            if (p[0] === 'workflows') return send(200, getRuntime().registry.listCurrent());
            if (p[0] === 'roles') return send(200, roles());
            if (p[0] === 'prompts' && p[1] === 'laep' && p.length === 2)
                return send(200, laepPromptTemplate());
            if (p[0] === 'prompts') return send(200, releasedPrompts());
            if (p[0] === 'schedules' && p.length === 1) return send(200, await scheduler.list());
            if (p[0] === 'work-items' && p.length === 2)
                return send(200, await service.getWorkItem(p[1]));
            // ADR-003 投递查询：Outbox 中 gitlab.create_mr 事件的投递视图。
            if (p[0] === 'deliveries' && p.length === 1) {
                const q = new URL(req.url, 'http://dsh.internal').searchParams;
                return send(
                    200,
                    await service.gitlabDeliveryList({
                        status: q.get('status') ?? undefined,
                        work_item_id: q.get('work_item_id') ?? undefined,
                    }),
                );
            }
            if (p[0] === 'deliveries' && p.length === 2)
                return send(200, await service.getGitlabDelivery(p[1]));
            if (p[0] === 'runs' && p.length === 2) return send(200, await service.getRun(p[1]));
            if (p[0] === 'schedules' && p.length === 2) {
                const x = (await scheduler.list()).find((v) => v.id === p[1]);
                if (!x) return send(404, { error: 'schedule not found' });
                return send(200, x);
            }
            if (p[0] === 'knowledge' && p.length === 1) {
                const q = new URL(req.url, 'http://dsh.internal').searchParams;
                return send(
                    200,
                    await knowledge.listKnowledge({
                        query: q.get('q') ?? '',
                        category: q.get('category') ?? undefined,
                        status: q.get('status') ?? 'approved',
                        tag: q.get('tag') ?? undefined,
                        limit: q.get('limit') ?? 100,
                    }),
                );
            }
            if (p[0] === 'knowledge' && p.length === 2) {
                const row = knowledge.get(p[1]);
                if (!row) return send(404, { error: 'knowledge entry not found' });
                return send(200, row);
            }
            if (p[0] === 'patchsets' && p.length === 2)
                return send(200, await service.patchsetDetail(p[1]));
            if (p[0] === 'runs' && p.length === 1)
                return send(
                    200,
                    await service.listRuns({
                        status:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('status') ??
                            undefined,
                        work_item_id:
                            new URL(req.url, 'http://dsh.internal').searchParams.get(
                                'work_item_id',
                            ) ?? undefined,
                        limit:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ??
                            100,
                    }),
                );
            if (p[0] === 'work-items' && p.length === 1)
                return send(
                    200,
                    await service.listWorkItems({
                        status:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('status') ??
                            undefined,
                        kind:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('kind') ??
                            undefined,
                        query:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('q') ??
                            undefined,
                        limit:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ??
                            100,
                    }),
                );
            if (p[0] === 'analytics') return send(200, await service.analytics());
            if (p[0] === 'automation') return send(200, await service.automationSettings());
            if (p[0] === 'audit')
                return send(
                    200,
                    await service.auditLog({
                        limit:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ??
                            100,
                        action:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('action') ??
                            undefined,
                    }),
                );
            if (p[0] === 'outbox')
                return send(
                    200,
                    await service.outboxList({
                        status:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('status') ??
                            undefined,
                        limit:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ??
                            100,
                    }),
                );
            if (p[0] === 'events')
                return send(
                    200,
                    await service.eventFeed({
                        after:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('after') ??
                            undefined,
                        limit:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ??
                            100,
                    }),
                );
            if (p[0] === 'schedule-runs') return send(200, await service.listScheduleRuns());
            if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'projects')
                return send(
                    200,
                    await listAccessibleProjects(getRuntime().store, {
                        search: new URL(req.url, 'http://dsh.internal').searchParams.get('q') ?? '',
                    }),
                );
            if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'merge-requests')
                return send(
                    200,
                    await listMergeRequests(getRuntime().store, {
                        state:
                            new URL(req.url, 'http://dsh.internal').searchParams.get('state') ??
                            'all',
                    }),
                );
            return send(404, { error: 'route not found' });
        }
        if (req.method === 'DELETE' && p[0] === 'schedules' && p.length === 2) {
            const out = await scheduler.remove(p[1]);
            await getRuntime().store.transaction((s) =>
                audit(s, 'web-user', 'schedule.delete', 'schedule', p[1], {}),
            );
            return send(200, out);
        }
        if (req.method === 'POST') {
            const body = await readBody(req);
            if (p[0] === 'workflows' && p.length === 1) {
                if (
                    getRuntime()
                        .registry.list()
                        .some((x) => x.id === body.id && x.version === body.version)
                )
                    throw Object.assign(
                        new Error('workflow version is immutable; publish a new version'),
                        { code: 'CONFLICT' },
                    );
                const d = getRuntime().registry.register(body);
                await getRuntime().store.transaction((s) => {
                    s.workflow_definitions ??= {};
                    s.workflow_definitions[`${d.id}@${d.version}`] = structuredClone(d);
                    audit(s, 'web-user', 'workflow.publish', 'workflow', `${d.id}@${d.version}`, {
                        name: d.name,
                    });
                });
                return send(201, d);
            }
            if (p[0] === 'runs' && p.length === 3 && p[2] === 'retry')
                return send(
                    201,
                    await service.retryRun(p[1], { idempotency_key: body.idempotency_key }),
                );
            if (p[0] === 'automation' && p.length === 1)
                return send(200, await service.updateAutomationSettings(body));
            if (p[0] === 'knowledge' && p.length === 1)
                return send(201, await knowledge.createKnowledge(body));
            if (p[0] === 'knowledge' && p.length === 3 && p[2] === 'approve')
                return send(
                    200,
                    await knowledge.approveKnowledge(p[1], body.actor ?? 'maintainer'),
                );
            if (p[0] === 'knowledge' && p.length === 3 && p[2] === 'archive')
                return send(
                    200,
                    await knowledge.archiveKnowledge(p[1], body.actor ?? 'maintainer'),
                );
            if (p[0] === 'knowledge' && p.length === 2 && body.action === 'update')
                return send(200, await knowledge.updateKnowledge(p[1], body));
            if (p[0] === 'outbox' && p.length === 2 && p[1] === 'drain')
                return send(200, await getRuntime().outbox.drain({ limit: body.limit ?? 20 }));
            if (p[0] === 'outbox' && p.length === 3 && p[2] === 'retry')
                return send(200, await getRuntime().outbox.retry(p[1]));
            if (p[0] === 'integrations' && p[1] === 'gitlab' && p.length === 3) {
                let out;
                if (p[2] === 'config') out = await updateGitlabConfig(getRuntime().store, body.values);
                else if (p[2] === 'token') out = setGitlabToken(body.token);
                else if (p[2] === 'test') out = await testGitlabConnection(getRuntime().store);
                else return send(404, { error: 'unknown GitLab integration action' });
                if (p[2] !== 'test') await getRuntime().store.transaction((s) =>
                    audit(s, 'web-user', 'gitlab.' + p[2], 'integration', 'gitlab', { updated: true }),
                );
                return send(200, out);
            }
            if (p[0] === 'work-items' && p.length === 1) {
                const w = await service.createWorkItem(body);
                if (body.start_workflow) {
                    const started = await service.startRun(
                        w.id,
                        body.start_workflow,
                        body.workflow_version ??
                            getRuntime().registry.latestVersion(body.start_workflow),
                    );
                    return send(200, { work_item: w, ...started });
                }
                return send(200, w);
            }
            if (p[0] === 'runs' && p.length === 1)
                return send(
                    202,
                    await service.startRun(
                        body.work_item_id,
                        body.workflow_id,
                        body.workflow_version ??
                            getRuntime().registry.latestVersion(body.workflow_id),
                        body.options ?? {},
                    ),
                );
            if (p[0] === 'schedules' && p.length === 1) {
                let input = body;
                if (body.target_type === 'workflow') {
                    const workflowVersion =
                        body.workflow_version ??
                        getRuntime().registry.latestVersion(body.workflow_id);
                    getRuntime().registry.get(body.workflow_id, workflowVersion);
                    input = { ...body, workflow_version: workflowVersion };
                }
                const x = await scheduler.create(input);
                await getRuntime().store.transaction((s) =>
                    audit(s, 'web-user', 'schedule.create', 'schedule', x.id, {
                        name: x.name,
                        target_type: x.target_type,
                    }),
                );
                return send(201, x);
            }
            if (p[0] === 'schedules' && p.length === 3 && p[2] === 'run')
                return send(200, await scheduler.runNow(p[1]));
            if (p[0] === 'schedules' && p.length === 2 && req.method === 'POST') {
                const current = (await scheduler.list()).find((x) => x.id === p[1]);
                if (!current)
                    throw Object.assign(new Error('schedule not found'), { code: 'NOT_FOUND' });
                let input = body;
                if ((body.target_type ?? current.target_type) === 'workflow') {
                    const workflowId = body.workflow_id ?? current.workflow_id;
                    const workflowVersion =
                        body.workflow_version ??
                        current.workflow_version ??
                        getRuntime().registry.latestVersion(workflowId);
                    getRuntime().registry.get(
                        workflowId,
                        workflowVersion,
                    );
                    input = { ...body, workflow_version: workflowVersion };
                }
                const x = await scheduler.update(p[1], input);
                await getRuntime().store.transaction((s) =>
                    audit(s, 'web-user', 'schedule.update', 'schedule', x.id, {
                        enabled: x.enabled,
                    }),
                );
                return send(200, x);
            }
            if (p[0] === 'runs' && p.length === 3 && ['pause', 'resume', 'cancel'].includes(p[2]))
                return send(200, await service[`${p[2]}Run`](p[1]));
            // 工单收敛（ADR 复盘 2026-12-01）：重复建单取消并指向 canonical。
            // 只走应用服务（含级联取消活跃 run + 事件/审计），不直接改状态。
            if (p[0] === 'work-items' && p.length === 3 && p[2] === 'cancel')
                return send(
                    200,
                    await service.cancelWorkItem(p[1], {
                        reason: body?.reason ?? '',
                        superseded_by: body?.superseded_by ?? null,
                        operator: 'web-user',
                    }),
                );
            // ADR-003 投递运维：死信/退避行人工重推（与 laep_retry_delivery 同义）。
            if (p[0] === 'deliveries' && p.length === 3 && p[2] === 'retry') {
                service.getGitlabDelivery(p[1]); // 未知投递 → 404 delivery not found
                const { outbox } = getRuntime();
                await outbox.retry(p[1], 'web-user');
                await outbox.drain({ limit: 1 });
                await service.reconcileGitlabDeliveries();
                return send(200, service.getGitlabDelivery(p[1]));
            }
            // worktree 回收（P3）：护栏在 workspace.js（referenced/dirty/grace
            // 三重拒绝；目标路径必须落在 worktreesRoot 下）。本地 git 运维动作，
            // 非 agent 执行，不违反 HTTP 不执行 agent 的政策；audit_log 留痕。
            if (p[0] === 'worktrees' && p[1] === 'reclaim' && p.length === 2)
                return send(200, await reclaimLaepWorktree(body?.path));
            if (p[0] === 'runs' && p.length === 3 && p[2] === 'advance')
                return send(200, await runner.advance(p[1]));
            if (p[0] === 'runner' && p[1] === 'advance')
                return send(200, await runner.advance(body.run_id));
            // Opt-in HTTP execution channel (env LAEP_ENABLE_HTTP_EXECUTION=1 in the
            // host process): drive laep_run_next_scheduled_task without a chat
            // session. Default OFF — without exec this route is a loud 403, keeping
            // the "no agent execution over HTTP" posture for deployments that do not
            // explicitly request it.
            if (p[0] === 'runner' && p.length === 2 && p[1] === 'advance-next') {
                if (!exec)
                    throw Object.assign(
                        new Error(
                            'HTTP 执行通道未启用：需以 LAEP_ENABLE_HTTP_EXECUTION=1 启动 DSH，或在 DSH 会话中调用 laep_run_next_scheduled_task',
                        ),
                        { code: 'FORBIDDEN' },
                    );
                const out = await runnerFor(dshExecutor(exec)).advanceNextScheduled();
                await getRuntime().store.transaction((s) =>
                    audit(
                        s,
                        'web-user',
                        'runner.advanceNextScheduled',
                        'run',
                        out.run_id ?? '',
                        out,
                    ),
                );
                return send(200, out);
            }
            // Create a one-shot DSH Schedule Task (fresh session, delivered once by
            // DSH's own scheduler ~60s out). This is the supported unattended
            // execution channel: the delivered session has a live parent agent, so
            // its laep_run_next_scheduled_task calls spawn role agents normally —
            // no synthetic exec needed. No immediate run() here: it would deliver
            // twice (now + the scheduled occurrence).
            if (p[0] === 'dsh-tasks' && p.length === 1) {
                if (!schedule?.create)
                    throw Object.assign(
                        new Error('DSH Schedule Service unavailable in this profile'),
                        { code: 'UNAVAILABLE' },
                    );
                const title = String(body.title ?? 'LAEP task').slice(0, 120);
                const prompt = String(body.prompt ?? '').trim();
                if (!prompt)
                    throw Object.assign(new Error('prompt is required'), { code: 'INPUT_INVALID' });
                const afterSeconds =
                    Number.isSafeInteger(body.after_seconds) && body.after_seconds >= 60
                        ? body.after_seconds
                        : 60;
                const task = await schedule.create(
                    {
                        title,
                        prompt,
                        timing: { kind: 'after', after_seconds: afterSeconds },
                        target: { kind: 'new_once' },
                    },
                    operator?.id ?? 'dsh-operator',
                );
                await getRuntime().store.transaction((s) =>
                    audit(s, 'web-user', 'dsh-task.create', 'dsh-task', task?.id ?? '', {
                        title,
                        after_seconds: afterSeconds,
                    }),
                );
                return send(201, { task });
            }
            if (p[0] === 'runner' && p[1] === 'drain')
                return send(
                    200,
                    await runner.drain(body.run_id, { maxSteps: body.max_steps ?? 20 }),
                );
            if (p[0] === 'tasks' && p.length === 3 && p[2] === 'complete')
                return send(
                    200,
                    await service.completeHumanTask(
                        p[1],
                        body.decision ?? 'succeeded',
                        body.note ?? '',
                        { session_id: body.session_id, output: body.output },
                    ),
                );
            if (p[0] === 'patchsets' && p.length === 1)
                return send(201, await service.createPatchSet(body));
            if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'reviews')
                return send(200, await service.review(p[1], body, operator));
            if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'checks')
                return send(200, await service.recordQualityCheck(p[1], body));
            if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'findings')
                return send(
                    200,
                    await service.resolveFinding(
                        body.review_id,
                        body.finding_id,
                        body.resolution ?? 'resolved',
                    ),
                );
            if (p[0] === 'approvals' && p.length === 1)
                return send(200, await service.approval(body, operator));
            return send(404, { error: 'route not found' });
        }
        return send(405, { error: 'GET/POST only' });
    } catch (err) {
        const code = err?.code;
        const status =
            code === 'FORBIDDEN'
                ? 403
                : code === 'NOT_FOUND'
                  ? 404
                  : code === 'STALE_VERSION' || code === 'INVALID_TRANSITION' || code === 'CONFLICT'
                    ? 409
                    : 400;
        send(status, { error: String(err?.message ?? err).slice(0, 500), code: code ?? 'ERROR' });
    }
}
