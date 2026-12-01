import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// laepDispatch 的纯逻辑测试：不监听端口，用假 req/res 模拟 DSH webServer 调用。
const testHome = mkdtempSync(path.join(os.tmpdir(), 'laep-webapi-'));
process.env.LAEP_HOME = path.join(testHome, 'laep');
process.env.LLVM_PIPELINE_HOME = path.join(testHome, 'pipeline');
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
    assert.ok(res.payload.some((row) => row.id === 'llvm.issue-fix' && row.version === 1));
    const pilot = res.payload.find((row) => row.id === 'llvm.issue-fix' && row.version === 2);
    assert.match(pilot.published_contract.digest, /^[a-f0-9]{64}$/);
    res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/roles'), res);
    assert.ok(Array.isArray(res.payload) && res.payload.length >= 10);
});

test('web-api: create work item + start run + expand run detail', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/work-items', {
            title: '面板冒烟工单',
            kind: 'bug',
            priority: 'P1',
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
    assert.match(res.payload.message, /未提供该会话的原始消息流/);
});

test('web-api: prompt catalog exposes the actual gate / worker / checker source files', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/prompts'), res);
    assert.deepEqual(res.payload.map((x) => x.id).sort(), ['checker', 'gate', 'worker']);
    assert.ok(res.payload.every((x) => x.content.includes('You are')));
});

test('web-api: bad route 404 and invalid body 400', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/nope'), res);
    assert.equal(res.status, 404);
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/work-items', Buffer.from('not json')), res);
    assert.equal(res.status, 400);
});

test('web-api: persistent schedules support create/list/update/delete', async () => {
    let res = fakeRes();
    await laepDispatch(
        fakeReq('POST', '/laep/api/schedules', {
            name: 'Issue Scan',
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

test('web-api: automatic issue scan and AI fix switches are persistent and independent', async () => {
    let res = fakeRes();
    await laepDispatch(fakeReq('GET', '/laep/api/automation'), res);
    assert.equal(res.payload.issue_scan_enabled, true);
    assert.equal(res.payload.auto_fix_enabled, false);
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/automation', { issue_scan_enabled: false }), res);
    assert.equal(res.payload.issue_scan_enabled, false);
    assert.equal(res.payload.auto_fix_enabled, false);
    res = fakeRes();
    await laepDispatch(fakeReq('POST', '/laep/api/automation', { auto_fix_enabled: true }), res);
    assert.equal(res.payload.issue_scan_enabled, false);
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
    const schedule = (await scheduler.list()).find((row) => row.name === 'Scheduled issue fix');
    const added = await scheduler.runNow(schedule.id);
    const newRun = added.result.run_id;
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

test('web-api: retry attempts retain their own prompt, verdict and matching transcript', async () => {
    const { dshExecutor } = await import('../platform/runtime/dsh-executor.js');
    const { service } = getRuntime();
    const fakeSecret = 'fixture-prompt-secret-that-must-be-redacted';
    const roleContext = new Map();
    let calls = 0;
    const runtime = {
        list: () => ['spawn'],
        getProvider: () => ({}),
        async startActivation({ childId, request }) {
            const number = ++calls;
            assert.ok(request.prompt[0].text.includes(fakeSecret));
            const child = { id: childId, header: {} };
            const emit = (type, seq, time, data) =>
                roleContext.get('session/event')(child, { type, seq, time, data });
            roleContext.get('session/created')(child);
            const started = Date.now();
            emit('assistant/message', 1, started, {
                usage: { inputTokens: 12, cacheReadTokens: 3, outputTokens: 4 },
                message: { content: [{ type: 'text', text: 'Inspect the LLVM regression' }] },
            });
            emit('tool/call', 2, started + 1, { callId: 'c1', name: 'rg' });
            emit('tool/result', 3, started + 7, {
                message: { toolCallId: 'c1', isError: number === 1 },
            });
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
                                  findings: [],
                              },
                          },
                ),
            };
        },
    };
    const exec = {
        agent: {
            ctx: {
                get: () => runtime,
                on: (name, listener) => {
                    roleContext.set(name, listener);
                    return () => roleContext.delete(name);
                },
            },
        },
    };
    const item = await service.createWorkItem({
        title: 'Native retry case',
        description: 'api_key=' + fakeSecret,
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
    for (const attempt of attempts) {
        const detail = fakeRes();
        await laepDispatch(
            fakeReq('GET', `/laep/api/sessions/by-id/${attempt.session_id}?limit=2`),
            detail,
        );
        assert.equal(detail.status, 200);
        assert.equal(detail.payload.attempt.number, attempt.number);
        assert.equal(
            detail.payload.attempt.output.summary,
            attempt.number === 1 ? 'temporary failure' : 'Recovered',
        );
        assert.match(detail.payload.prompt.text, /api_key=\[redacted\]/);
        assert.doesNotMatch(detail.payload.prompt.text, new RegExp(fakeSecret));
        assert.equal(detail.payload.prompt.path, 'platform/runtime/dsh-executor.js');
        assert.equal(detail.payload.next_offset, 2);
        assert.deepEqual(detail.payload.metrics.usage, { input_tokens: 15, output_tokens: 4 });
        assert.equal(detail.payload.tool_calls[0].duration_ms, 6);
    }
});

test('web-api: legacy sessions stay separate from newer runs on the same issue', async () => {
    const { service } = getRuntime();
    const item = await service.createWorkItem({
        title: 'Imported item',
        source_ref: { system: 'github', id: '112233' },
    });
    await service.store.transaction((state) => {
        state.work_items[item.id].pipeline_ticket_id = 'github-issue:112233';
    });
    await service.startRun(item.id, 'llvm.issue-fix');
    const sessionId = 'llvm-issue-112233-gate-r1-fixture';
    const sessionsDir = path.join(process.env.LLVM_PIPELINE_HOME, 'issues', '112233', 'sessions');
    mkdirSync(sessionsDir, { recursive: true });
    writeFileSync(
        path.join(sessionsDir, sessionId + '.jsonl'),
        JSON.stringify({ type: 'session/created', time: Date.now() }),
    );
    const rows = await service.listSessions();
    assert.deepEqual(
        rows
            .filter((row) => row.id === sessionId)
            .map((row) => [row.work_item_id, row.run_id, row.source]),
        [[item.id, null, 'pipeline']],
    );
});

after(() => rmSync(testHome, { recursive: true, force: true }));
