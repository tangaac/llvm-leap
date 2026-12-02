import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// laepDispatch 的纯逻辑测试：不监听端口，用假 req/res 模拟 DSH webServer 调用。
const testHome = mkdtempSync(path.join(os.tmpdir(), 'laep-webapi-'));
process.env.LAEP_HOME = path.join(testHome, 'laep');
const { laepDispatch } = await import('../platform/web-api.js');
const { getRuntime, runnerFor } = await import('../platform/runtime.js');

function fakeReq(method, url, body) {
    const chunks =
        body === undefined
            ? []
            : [Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))];
    return {
        method,
        url,
        headers: {},
        async *[Symbol.asyncIterator]() {
            for (const c of chunks) yield c;
        },
    };
}
function fakeRes() {
    // laepDispatch 的 send 是同步调用，无需 Promise 包装
    return {
        status: null,
        payload: null,
        writeHead(s) {
            this.status = s;
        },
        end(buf) {
            this.payload = JSON.parse(buf.toString());
        },
    };
}

test('web-api: GET command-center / workflows / roles', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/command-center'), res);
    assert.equal(res.status, 200);
    assert.equal(res.payload.counts.work_items, 0);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/workflows'), res);
    // listCurrent 只暴露每个 workflow 的最新版本：引入 v3 后即 v3（含 published contract）。
    const pilot = res.payload.find((row) => row.id === 'llvm.issue-fix');
    assert.equal(pilot.version, 3);
    assert.equal(res.payload.some((row) => row.id === 'llvm.issue-fix' && row.version === 1), false);
    assert.match(pilot.published_contract.digest, /^[a-f0-9]{64}$/);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/roles'), res);
    // v2 起角色目录只暴露已发布 release 的固定角色（triage/implementation/
    // independent_review，v3 加 delivery）；完整 catalog 见 platform/team/roles.json。
    assert.ok(Array.isArray(res.payload) && res.payload.length >= 3);
    assert.ok(res.payload.some((row) => row.id === 'llvm_tech_lead'));
    // 角色目录跟随 latest：v3 起 delivery_automation 也在列。
    assert.ok(res.payload.some((row) => row.id === 'delivery_automation'));
    assert.ok(res.payload.every((row) => Array.isArray(row.tools) && row.preset));
});

test('web-api: create work item + start run + expand run detail', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/work-items', {
            title: '面板冒烟工单',
            kind: 'bug',
            priority: 'P1',
            // 显式 pin v2：本用例验证 5 任务 DAG 的基本推进，不随 latest 版本演进。
            workflow_version: 2,
            start_workflow: 'llvm.issue-fix',
        }),
        res,
    );
    assert.equal(res.status, 200);
    const { work_item, run, tasks } = res.payload;
    assert.equal(tasks.length, 5);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', `/laep/api/runs/${run.id}`), res);
    assert.equal(res.status, 200);
    assert.equal(res.payload.tasks.length, 5);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', `/laep/api/work-items/${work_item.id}`), res);
    assert.equal(res.payload.runs.length, 1);
});

test('web-api: advance requires DSH and preserves the queued task', async () => {
    const cc = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/command-center'), cc);
    const run = cc.payload.runs[0];
    let res = fakeRes();
    await laepDispatch(fakeReq('POST', `/laep/api/runs/${run.id}/pause`, {}), res);
    assert.equal(res.payload.status, 'paused');
    res = fakeRes();
    await laepDispatch(fakeReq('POST', `/laep/api/runs/${run.id}/resume`, {}), res);
    assert.equal(res.payload.status, 'queued');
    res = fakeRes();
    await laepDispatch(fakeReq('POST', `/laep/api/runs/${run.id}/advance`, {}), res);
    assert.equal(res.payload.status, 'requires_dsh');
    const detail = await getRuntime().service.getRun(run.id);
    assert.equal(detail.status, 'queued');
    assert.ok(detail.tasks.every((t) => t.status === 'pending' && t.attempt_count === 0));
    res = fakeRes();
    await laepDispatch(fakeReq('POST', `/laep/api/tasks/${detail.tasks[0].id}/complete`, {}), res);
    assert.equal(res.status, 409);
});

test('web-api: patchset review / check / approval gate over HTTP', async () => {
    const cc = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/command-center'), cc);
    const wi = cc.payload.work_items[0];
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/patchsets', {
            work_item_id: wi.id,
            base_commit_sha: 'b',
            head_commit_sha: 'h',
            diff: 'd1',
            changed_files: ['x'],
        }),
        res,
    );
    const p = res.payload;
    res = fakeRes();
    await laepDispatch(
        fakeReq('POST', `/laep/api/patchsets/${p.id}/reviews`, {
            kind: 'human',
            status: 'accepted',
            findings: [],
            summary: 'ok',
        }),
        res,
    );
    assert.equal(res.payload.patch_sha256, p.diff_sha256);
    res = fakeRes();
    await laepDispatch(
        fakeReq('POST', `/laep/api/patchsets/${p.id}/checks`, {
            status: 'passed',
            evidence: ['lit'],
        }),
        res,
    );
    assert.equal(res.payload.status, 'passed');
    res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/approvals', {
            subject_type: 'patchset',
            subject_id: p.id,
            subject_version: 'wrong',
            decision: 'approved',
            actor_id: 'm',
        }),
        res,
    );
    assert.equal(res.status, 409); // SHA 不匹配 → STALE_VERSION
    res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/approvals', {
            subject_type: 'patchset',
            subject_id: p.id,
            subject_version: p.diff_sha256,
            decision: 'approved',
            actor_id: 'm',
            actor_role: 'maintainer',
        }),
        res,
    );
    assert.equal(res.status, 200);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', `/laep/api/patchsets/${p.id}`), res);
    assert.equal(res.payload.gate.ready, true);
});

test('web-api: issue detail includes workflow tasks, event history, sessions and audit context', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/work-items', {
            title: 'Inspectable issue',
            kind: 'bug',
            priority: 'P1',
            workflow_version: 2,
            start_workflow: 'llvm.issue-fix',
        }),
        res,
    );
    const id = res.payload.work_item.id;
    const runId = res.payload.run.id;
    res = fakeRes();
    await laepDispatch(fakeReq('GET', `/laep/api/work-items/${id}`), res);
    assert.equal(res.status, 200);
    assert.equal(res.payload.runs.length, 1);
    assert.equal(res.payload.runs[0].tasks.length, 5);
    assert.ok(res.payload.events.some((e) => e.type === 'WorkflowRunStarted'));
    assert.ok(res.payload.audit.some((e) => e.action === 'workflow.start'));
    res = fakeRes();
    await laepDispatch(fakeReq('GET', `/laep/api/runs/${runId}`), res);
    assert.equal(res.payload.definition.id, 'llvm.issue-fix');
    assert.equal(res.payload.tasks.length, 5);
});

test('web-api: task session without a captured transcript still returns task evidence', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/work-items', {
            title: 'Session fallback issue',
            kind: 'bug',
            source_ref: { system: 'github', id: '9876' },
            start_workflow: 'llvm.issue-fix',
        }),
        res,
    );
    const task = res.payload.tasks[0],
        run = res.payload.run;
    await runnerFor(async () => ({
        status: 'succeeded',
        session_id: 'dsh-session-9876',
        summary: 'structured result',
    })).advance(run.id);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/sessions/by-id/dsh-session-9876'), res);
    assert.equal(res.status, 200);
    assert.equal(res.payload.task.id, task.id);
    assert.match(res.payload.message, /未提供此会话的原始消息流/);
});

test('web-api: prompt catalog exposes the released fixed-role source files', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/prompts'), res);
    // v2 起提示词目录来自已发布 release 资产（不再是 legacy gate/worker/checker）。
    assert.deepEqual(res.payload.map((x) => x.id).sort(), [
        'implement-role',
        'implement-task',
        'review-role',
        'review-task',
        'shared',
        'triage-role',
        'triage-task',
    ]);
    assert.ok(res.payload.some((x) => x.id === 'shared' && x.content.includes('You are')));
});

test('web-api: bad route 404 and invalid body 400', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/nope'), res);
    assert.equal(res.status, 404);
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/work-items', Buffer.from('not json')), res);
    assert.equal(res.status, 400);
});

test('web-api: cancel duplicate work item and inspect delivery routes (ADR-003)', async () => {
    const { service } = getRuntime();
    const canonical = await service.createWorkItem({ title: '路由测试 canonical' });
    const dupe = await service.createWorkItem({ title: '路由测试 duplicate' });
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', `/laep/api/work-items/${dupe.id}/cancel`, {
            reason: 'duplicate',
            superseded_by: canonical.id,
        }),
        res,
    );
    assert.equal(res.status, 200);
    assert.equal(res.payload.status, 'cancelled');
    assert.equal(res.payload.superseded_by, canonical.id);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/deliveries'), res);
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.payload));
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/deliveries?status=done'), res);
    assert.equal(res.status, 200);
    assert.ok(res.payload.every((row) => row.status === 'done'));
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/deliveries/ob_missing'), res);
    assert.equal(res.status, 404);
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/deliveries/ob_missing/retry', {}), res);
    assert.equal(res.status, 404);
    assert.match(res.payload.error, /delivery not found/);
});

test('web-api: persistent schedules support create/list/update/delete', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/schedules', {
            name: 'LAEP scheduled workflow',
            kind: 'interval',
            interval_minutes: 15,
            timezone: 'Asia/Shanghai',
            dsh_task_id: 'dsh-schedule-1',
        }),
        res,
    );
    assert.equal(res.status, 201);
    const schedule = res.payload;
    assert.ok(schedule.next_run_at);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/schedules'), res);
    assert.equal(res.payload.length, 1);
    res = fakeRes();
    await laepDispatch(
        fakeReq('POST', `/laep/api/schedules/${schedule.id}`, { enabled: false }),
        res,
    );
    assert.equal(res.payload.enabled, false);
    assert.equal(res.payload.next_run_at, null);
    res = fakeRes();
    await laepDispatch(fakeReq('DELETE', `/laep/api/schedules/${schedule.id}`), res);
    assert.equal(res.payload.ok, true);
});

test('web-api: unified GitLab config and Session registry endpoints are available', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/integrations/gitlab'), res);
    assert.equal(res.status, 200);
    assert.ok(res.payload.entries.gitlabUrl);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/sessions'), res);
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.payload));
});

test('web-api: persistent workflow definitions, analytics, audit and event feed', async () => {
    const definition = {
        id: 'llvm.api-custom',
        version: 1,
        name: 'API Custom Workflow',
        description: 'test',
        tasks: [
            {
                id: 'inspect',
                type: 'analysis',
                title: 'Inspect',
                role: 'llvm_tech_lead',
                depends_on: [],
                acceptance: [],
            },
        ],
    };
    let res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/workflows', definition), res);
    assert.equal(res.status, 201);
    assert.equal(res.payload.id, definition.id);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/workflows'), res);
    assert.ok(res.payload.some((x) => x.id === definition.id));
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/analytics'), res);
    assert.ok(res.payload.work_items && res.payload.runs);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/audit?limit=10'), res);
    assert.ok(Array.isArray(res.payload));
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/events?limit=10'), res);
    assert.ok(Array.isArray(res.payload));
});

test('web-api: automatic workflow execution switch is persistent', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/automation'), res);
    assert.equal(res.payload.auto_fix_enabled, false);
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/automation', { auto_fix_enabled: true }), res);
    assert.equal(res.payload.auto_fix_enabled, true);
});

test('web-api: knowledge base lifecycle and GitLab project routes are registered', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/knowledge', {
            title: 'TableGen guideline',
            content: 'Keep patterns narrowly scoped.',
            category: 'llvm',
            tags: ['tablegen'],
        }),
        res,
    );
    assert.equal(res.status, 201);
    const entry = res.payload;
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/knowledge?status=all'), res);
    assert.ok(res.payload.some((x) => x.id === entry.id));
    res = fakeRes();
    await laepDispatch(
        fakeReq('POST', `/laep/api/knowledge/${entry.id}/approve`, { actor: 'maintainer' }),
        res,
    );
    assert.equal(res.payload.status, 'approved');
});

test('web-api: workflow schedule creates a unified WorkItem and Run through persistent dispatch', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/schedules', {
            name: 'Scheduled issue fix',
            target_type: 'workflow',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 1,
            kind: 'interval',
            interval_minutes: 30,
            timezone: 'Asia/Shanghai',
            work_item_template: {
                title: 'Scheduled LLVM triage',
                kind: 'bug',
                priority: 'P2',
                description: 'scheduled',
                workspace_path: '/fake/llvm/worktree',
            },
        }),
        res,
    );
    assert.equal(res.status, 201);
    const schedule = res.payload;
    res = fakeRes();
    await laepDispatch(fakeReq('POST', `/laep/api/schedules/${schedule.id}/run`, {}), res);
    assert.equal(res.status, 200);
    assert.equal(res.payload.ok, true);
    assert.equal(res.payload.result.status, 'queued');
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/command-center'), res);
    assert.equal(
        res.payload.work_items.find((x) => x.title === 'Scheduled LLVM triage')?.workspace_path,
        '/fake/llvm/worktree',
    );
    assert.ok(
        res.payload.runs.some(
            (x) =>
                x.id ===
                res.payload.work_items.find((w) => w.title === 'Scheduled LLVM triage')?.id,
        ) === false,
    );
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/outbox/drain', { limit: 20 }), res);
    assert.equal(res.status, 200);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/outbox?status=done'), res);
    assert.ok(res.payload.some((x) => x.kind === 'workflow.run_requested'));
});

test('DSH scheduled claim tracks Outbox readiness, auto-fix and a single execution slot', async () => {
    const { scheduler, service, outbox } = getRuntime();
    // 去重复盘（2026-12-01 #244525）：同一 schedule 重触发现在收敛到同一工单，
    // 活跃 run 闸门让重触发 skip，不再产生第二个 run。为保留“多 run 单执行
    // 槽”的老验证意图，另建独立 schedule 触发第二个 run。
    const first = (await scheduler.list()).find((row) => row.name === 'Scheduled issue fix');
    const reTriggered = await scheduler.runNow(first.id);
    assert.equal(reTriggered.result.status, 'skipped');
    assert.equal(reTriggered.result.reason, 'work_item_has_active_run');
    const schedule = await scheduler.create({
        name: 'Scheduled issue fix B',
        target_type: 'workflow',
        workflow_id: 'llvm.issue-fix',
        workflow_version: 1,
        kind: 'interval',
        interval_minutes: 30,
        timezone: 'Asia/Shanghai',
        work_item_template: {
            title: 'Scheduled LLVM triage B',
            kind: 'bug',
            priority: 'P2',
            description: 'scheduled B',
            workspace_path: '/fake/llvm/worktree-b',
        },
    });
    const added = await scheduler.runNow(schedule.id);
    const newRun = added.result.run_id;
    assert.notEqual(newRun, reTriggered.result.run_id);
    await service.updateAutomationSettings({ auto_fix_enabled: false });
    let release, started;
    const held = new Promise((resolve) => {
        release = resolve;
    });
    const startedRun = new Promise((resolve) => {
        started = resolve;
    });
    const runner = runnerFor(async ({ context }) => {
        started(context.run.id);
        await held;
        return { status: 'succeeded' };
    });
    assert.equal((await runner.advanceNextScheduled()).status, 'idle');
    await service.updateAutomationSettings({ auto_fix_enabled: true });
    const inFlight = runner.advanceNextScheduled();
    let oldRun;
    try {
        oldRun = await Promise.race([startedRun, inFlight]);
        assert.equal(typeof oldRun, 'string');
        assert.notEqual(oldRun, newRun);
        await outbox.drain();
        assert.equal((await runner.advanceNextScheduled()).status, 'idle');
        assert.equal((await service.getRun(newRun)).tasks[0].attempt_count, 0);
    } finally {
        release();
        await inFlight;
    }
    await service.pauseRun(oldRun);
    assert.equal((await runner.advanceNextScheduled()).run_id, newRun);
    assert.equal((await service.getRun(newRun)).tasks[0].status, 'succeeded');
});

test('web-api: retry attempts retain their own verdict and session identity', async () => {
    const { dshExecutor } = await import('../platform/runtime/dsh-executor.js');
    const { service } = getRuntime();
    let calls = 0;
    const runtime = {
        list: () => ['spawn'],
        getProvider: () => ({}),
        async startActivation({ childId }) {
            const number = ++calls;
            return {
                childId,
                result: Promise.resolve(
                    number === 1
                        ? { stopReason: 'error', diagnostic: 'temporary failure' }
                        : {
                              stopReason: 'completed',
                              structured: {
                                  status: 'completed',
                                  summary: 'Recovered',
                                  blockers: [],
                              },
                          },
                ),
            };
        },
    };
    const exec = {
        agent: { ctx: { get: () => runtime } },
    };
    const item = await service.createWorkItem({
        title: 'Native retry case',
        description: 'api_key=fixture-prompt-secret-that-must-be-redacted',
    });
    const {
        run,
        tasks: [task],
    } = await service.startRun(item.id, 'llvm.issue-fix');
    const runner = runnerFor(dshExecutor(exec));
    assert.equal((await runner.advance(run.id)).status, 'retry_scheduled');
    await runner.advance(run.id);
    const result = fakeRes();
    await laepDispatch(fakeReq('GET', `/laep/api/work-items/${item.id}`), result);
    assert.equal(result.status, 200);
    const attempts = result.payload.tasks.find((row) => row.id === task.id).attempts;
    assert.deepEqual(
        attempts.map((row) => [row.number, row.status, row.retry_scheduled]),
        [
            [1, 'failed', true],
            [2, 'succeeded', false],
        ],
    );
    assert.ok(
        attempts.every(
            (row) => row.duration_ms >= 0 && Array.isArray(row.input_summary.acceptance_criteria),
        ),
    );
    assert.notEqual(attempts[0].session_id, attempts[1].session_id);
    const index = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/sessions'), index);
    assert.ok(
        attempts.every((row) =>
            index.payload.some(
                (session) => session.id === row.session_id && session.run_id === run.id,
            ),
        ),
    );
    // v2 起不再有 transcript 事件流；会话详情返回任务输入/输出与 LAEP 事件。
    // 释放契约下的提示词证据（来源/版本/脱敏）由 laep-platform.spec.js 单独覆盖。
    for (const attempt of attempts) {
        assert.equal(attempt.output.summary, attempt.number === 1 ? 'temporary failure' : 'Recovered');
    }
});

after(() => rmSync(testHome, { recursive: true, force: true }));
