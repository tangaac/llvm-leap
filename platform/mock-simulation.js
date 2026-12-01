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

export async function runMockSimulation({ home, keep = false } = {}) {
    const isolatedHome = home ? path.resolve(home) : mkdtempSync(path.join(tmpdir(), 'laep-mock-'));
    const ownsHome = !home;
    const store = new JsonStore(isolatedHome);
    const registry = new WorkflowRegistry();
    const service = new PlatformService(store, registry);
    const harnessCalls = [];
    const harness = {
        async runTask({ role, task, workItem, context }) {
            harnessCalls.push({ role, task_type: task.task_type, work_item_id: workItem.id });
            const scripted = {
                triage: {
                    status: 'succeeded',
                    summary: '确认 LoongArch LSX fperm codegen 回归，计划增加边界用例并修正选择逻辑。',
                    session_id: 'mock-session-triage-001',
                },
                implementation: {
                    status: 'succeeded',
                    summary: '已在隔离尝试中修正 fperm 选择逻辑并补充回归测试。',
                    session_id: 'mock-session-implementation-001',
                },
                independent_review: {
                    status: 'succeeded',
                    summary: '补丁范围符合计划；未发现阻断问题。',
                    findings: [],
                    session_id: 'mock-session-review-001',
                },
            }[task.task_type];
            if (!scripted) throw new Error(`unexpected mock task: ${task.task_type}`);
            if (task.task_type === 'implementation') {
                context.mock_snapshot = {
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
            return scripted;
        },
    };
    const runner = new WorkflowRunner(service, harness, {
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
        const started = await service.startRun(item.id, 'llvm.issue-fix', 1, {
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
    }
}
