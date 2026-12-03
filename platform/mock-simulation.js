// Deterministic LAEP lifecycle simulation. All persistence is confined to a
// caller-provided isolated home; only the Harness/verifier/snapshot seams are mocked.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonStore } from './application/store.js';
import { WorkflowRegistry } from './workflows/registry.js';
import { PlatformService } from './application/service.js';
import { WorkflowRunner } from './application/runner.js';
import { OutboxWorker } from './application/outbox.js';
import { dshExecutor } from './runtime/dsh-executor.js';
import assert from 'node:assert/strict';

export async function runMockSimulation({ home, keep = false } = {}) {
    const isolatedHome = home ? path.resolve(home) : mkdtempSync(path.join(tmpdir(), 'laep-mock-'));
    const ownsHome = !home;
    // v4 实现角色是 buildCapable 发布（ADR-004），执行器要求显式启用构建执行；
    // 演练全程不触网，gate 证据由 mock 的策略 attempt 记录（见 runAgent）。
    const prevAgentBuilds = process.env.LAEP_ENABLE_AGENT_BUILDS;
    process.env.LAEP_ENABLE_AGENT_BUILDS = '1';
    const store = new JsonStore(isolatedHome);
    const registry = new WorkflowRegistry();
    const service = new PlatformService(store, registry);
    const harnessCalls = [];
    const runTask = dshExecutor({}, {
        writesEnabled: () => true,
        policiesAvailable: () => true,
        runAgent: async ({ role, prompt, schema, roleSession, issueNumber }) => {
            const output = { status: 'completed', blockers: [] };
            const data = JSON.parse(prompt.split('\n\nInput data (JSON):\n\n').at(-1));
            const type = data.task.type;
            harnessCalls.push({ role, task_type: type, work_item_id: issueNumber, preset: roleSession.preset });
            if (type === 'triage') {
                assert.deepEqual(data.artifacts, {});
                output.summary = '确认 LoongArch LSX fperm codegen 回归。';
                output.implementation_plan = {
                    reproduction: 'Compile the supplied LSX fperm regression fixture with llc.',
                    suspected_cause: 'Wrong operand selection in the LoongArch LSX fperm path.',
                    steps: ['Correct operand selection and add the regression case.'],
                    proposed_checks: ['Run LoongArch CodeGen checks.'],
                };
            } else if (type === 'implementation') {
                assert.deepEqual(Object.keys(data.artifacts), ['implementation_plan']);
                assert.equal(data.artifacts.implementation_plan.proposed_checks[0], 'Run LoongArch CodeGen checks.');
                output.summary = '已修正 fperm 选择逻辑并补充回归测试。';
                output.changed_files = ['llvm/test/CodeGen/LoongArch/lsx-fperm.ll'];
                output.tests = [];
                // v4（ADR-004）：实现 gate 证据必须由平台捕获。演练经真实策略
                // attempt 记录一次通过的 gate 条目；写序号 0/0 表示其后无源码
                // 编辑（真实链路由 laep_build_test 在隔离工作区产生同一结构）。
                if (roleSession?.bind) {
                    const handle = roleSession.bind(`mock-session-implementation-001`);
                    handle.__attempt?.record({
                        step: 'gate',
                        argv: 'mock: ninja -C build check-llvm-codegen-loongarch',
                        exit_code: 0,
                        timed_out: false,
                        duration_ms: 1,
                        output_sha256: '2'.repeat(64),
                        tail: 'ok',
                        at: Date.now(),
                        start_write_serial: 0,
                        end_write_serial: 0,
                    });
                }
            } else if (type === 'independent_review') {
                assert.deepEqual(Object.keys(data.artifacts), ['patchset', 'verification']);
                assert.equal(data.artifacts.patchset.head_commit_sha, data.artifacts.verification.head_commit_sha);
                assert.equal(data.artifacts.patchset.diff_sha256, data.artifacts.verification.patch_sha256);
                output.summary = '补丁范围符合计划。';
                output.findings = [];
            } else throw new Error(`unexpected mock task: ${type}`);
            assert.equal(schema.type, 'object');
            return { ok: true, structured: output, sessionId: `mock-session-${type}-001`, observedModel: null };
        },
    });
    const runner = new WorkflowRunner(service, { runTask }, {
        withWorkspace: async (_item, task, _patch, use) =>
            use({ path: isolatedHome, capture: () => ({ ...harnessSnapshot(task) }) }),
        verifier: async ({ patch }) => ({
            status: 'passed',
            head_commit_sha: patch.head_commit_sha,
            exit_code: 0,
            command: 'mock: ninja -C build check-llvm-codegen-loongarch',
            environment_fingerprint: 'mock-environment-sha256',
            summary: 'Mock LLVM verification passed',
            evidence: [
                {
                    command: 'mock: ninja -C build check-llvm-codegen-loongarch',
                    exit_code: 0,
                    output_sha256: '3'.repeat(64),
                },
            ],
        }),
        // v4 publish_mr（ADR-003）：登记投递意图 → drain → 按 final 状态产出结果，
        // 与组合根 deliverPatch 同构；无网 GitLab 由上面的 mock handler 完成。
        deliver: async ({ task, run, workItem, patch }) => {
            const event = await service.requestGitlabMr({
                patchset_id: patch.id,
                task_id: task.id,
                work_item_id: workItem.id,
                branch: patch.branch,
                title: String(workItem.title).slice(0, 200),
                body: `[MOCK] ${run.id} delivery simulation.`,
            });
            await outbox.drain({ limit: 5 });
            const fresh = store.read().outbox.find((x) => x.id === event.id);
            if (fresh?.status === 'done')
                return {
                    output: {
                        status: 'succeeded',
                        summary: `mock GitLab MR 已就绪：${fresh.result?.mr?.url ?? ''}`,
                        mr_url: fresh.result?.mr?.url ?? null,
                        delivery_event_id: fresh.id,
                    },
                };
            return {
                output: {
                    status: 'waiting_human',
                    summary: `mock 投递未完成（${fresh?.status}）`,
                    delivery_event_id: fresh?.id ?? event.id,
                },
            };
        },
    });
    function harnessSnapshot(task) {
        const row = harnessCalls.findLast((x) => x.task_type === task.task_type);
        if (!row) throw new Error('mock implementation did not run');
        return {
            base_commit_sha: '1'.repeat(40),
            head_commit_sha: '2'.repeat(40),
            diff: 'diff --git a/llvm/test/CodeGen/LoongArch/lsx-fperm.ll b/llvm/test/CodeGen/LoongArch/lsx-fperm.ll\n+; mock regression fixture\n',
            files: [{ path: 'llvm/test/CodeGen/LoongArch/lsx-fperm.ll', status: 'added' }],
            additions: 8,
            deletions: 0,
            branch: 'ai/mock-lsx-fperm',
            created_by: 'mock-agent',
        };
    }
    const outbox = new OutboxWorker(store, { handlers: {
        'workflow.run_requested': async ({ run_id }) => {
            await store.transaction((s) => {
                if (s.workflow_runs[run_id]) s.workflow_runs[run_id].dispatch_status = 'ready';
            });
            return { run_id, status: 'ready_for_mock_execution' };
        },
        // v4 的 publish_mr 经 ADR-003 投递意图。演练用确定性 mock handler
        // 完成“登记 → drain → done”闭环，不触网（交付语义由 delivery.spec 覆盖）。
        'gitlab.create_mr': async (payload) => ({
            mr: { iid: 1, url: `mock://gitlab/mr-1 (${payload.branch})` },
            adopted: false,
        }),
    }});

    try {
        const item = await service.createWorkItem({
            kind: 'bug',
            title: '[MOCK] LoongArch LSX fperm codegen 回归',
            description: '固定演练数据：回归测试失败，llc 输出与预期不一致。所有内容均为模拟。',
            priority: 'P1',
            source_ref: { system: 'mock', id: 'llvm-issue-900001' },
            dedupe_key: 'mock:llvm-issue-900001',
            created_by: 'mock-fixture',
        });
        const started = await service.startRun(item.id, 'llvm.issue-fix', 4, {
            created_by: 'mock-fixture',
            idempotency_key: 'mock-run:llvm-issue-900001',
        });
        await outbox.drain({ limit: 20 });
        await store.transaction((s) => {
            s.workflow_runs[started.run.id].dispatch_status = 'ready';
        });
        const steps = [];
        for (let i = 0; i < 4; i++) {
            const result = await runner.advance(started.run.id);
            steps.push({ task_type: result.task?.task_type ?? null, status: result.status });
        }
        const detailBeforeApproval = await service.getRun(started.run.id);
        const patch = store.read().patchsets[detailBeforeApproval.patchset_id];
        const gateBeforeApproval = (await service.patchsetDetail(patch.id)).gate;
        const approval = await service.approval(
            {
                subject_type: 'patchset',
                subject_id: patch.id,
                subject_version: patch.diff_sha256,
                decision: 'approved',
                reason: 'Mock maintainer approval for lifecycle simulation.',
            },
            { role: 'maintainer', id: 'mock-maintainer' },
        );
        let checkpoint = detailBeforeApproval.tasks.find((t) => t.task_type === 'human_checkpoint');
        await runner.advance(started.run.id);
        checkpoint = (await service.getRun(started.run.id)).tasks.find((t) => t.id === checkpoint.id);
        await service.completeHumanTask(checkpoint.id, 'succeeded', 'Mock maintainer approved PatchSet.', {
            actor_id: 'mock-maintainer',
            actor_role: 'maintainer',
        });
        const finalRun = await service.getRun(started.run.id);
        const finalPatch = await service.patchsetDetail(patch.id);
        const report = {
            mode: 'mock',
            isolated_home: isolatedHome,
            kept: keep || !ownsHome,
            work_item_id: item.id,
            run_id: started.run.id,
            run_status: finalRun.status,
            workflow_version: finalRun.workflow_version,
            execution_contract_sha256: finalRun.execution_contract.digest,
            patchset_id: patch.id,
            patchset_gate_before_approval: gateBeforeApproval,
            patchset_gate_after_approval: finalPatch.gate,
            approval_id: approval.id,
            steps: [...steps, { task_type: 'human_checkpoint', status: 'succeeded' }],
            tasks: finalRun.tasks.map((t) => ({ type: t.task_type, status: t.status, session_id: t.session_id })),
            harness_calls: harnessCalls,
            outbox: store.read().outbox.map((x) => ({ kind: x.kind, status: x.status, attempts: x.attempts })),
            events: store.read().events.map((e) => e.type),
            audit_actions: store.read().audit_log.map((a) => a.action),
            no_network: true,
            no_real_agent: true,
            no_real_git_or_build: true,
        };
        if (finalRun.status !== 'succeeded' || !finalPatch.gate.ready)
            throw new Error(`mock lifecycle did not complete: ${JSON.stringify(report)}`);
        if (ownsHome && !keep) rmSync(isolatedHome, { recursive: true, force: true });
        return report;
    } catch (error) {
        if (ownsHome && !keep) rmSync(isolatedHome, { recursive: true, force: true });
        throw error;
    } finally {
        if (prevAgentBuilds === undefined) delete process.env.LAEP_ENABLE_AGENT_BUILDS;
        else process.env.LAEP_ENABLE_AGENT_BUILDS = prevAgentBuilds;
    }
}
