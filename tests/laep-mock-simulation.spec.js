import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonStore } from '../platform/application/store.js';
import { PlatformService } from '../platform/application/service.js';
import { WorkflowRegistry } from '../platform/workflows/registry.js';
import { runMockSimulation } from '../platform/mock-simulation.js';

test('full mock lifecycle uses isolated LAEP state and completes exact PatchSet gate', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-mock-test-'));
    try {
        const report = await runMockSimulation({ home });
        assert.equal(report.run_status, 'succeeded');
        assert.equal(report.workflow_version, 4);
        assert.match(report.execution_contract_sha256, /^[a-f0-9]{64}$/);
        const restarted = new PlatformService(new JsonStore(home), new WorkflowRegistry());
        const original = await restarted.getRun(report.run_id);
        const retried = await restarted.retryRun(original.id);
        assert.deepEqual(retried.run.execution_contract, original.execution_contract);
        for (const type of ['triage', 'implementation', 'independent_review']) {
            const task = original.tasks.find((row) => row.task_type === type);
            const evidence = task.attempts.at(-1).output.execution_evidence;
            assert.equal(evidence.contract_sha256, report.execution_contract_sha256);
            assert.equal(evidence.observed_model, null);
        }
        assert.equal(report.no_network, true);
        assert.deepEqual(report.patchset_gate_before_approval, {
            patchset_id: report.patchset_id,
            reviewed: true,
            checks_passed: true,
            approved: false,
            blocking_findings: 0,
            ready: false,
        });
        assert.equal(report.patchset_gate_after_approval.ready, true);
        assert.deepEqual(
            report.tasks.map((x) => x.status),
            Array(5).fill('succeeded'),
        );
        assert.deepEqual(
            report.outbox.map((x) => x.status),
            // workflow.run_requested + v4 publish_mr 的 gitlab.create_mr 投递意图。
            ['done', 'done'],
        );
        const state = JSON.parse(readFileSync(path.join(home, 'platform-state.json'), 'utf8'));
        assert.equal(Object.keys(state.work_items).length, 1);
        assert.equal(Object.keys(state.patchsets).length, 1);
        assert.equal(state.quality_checks[Object.keys(state.quality_checks)[0]].status, 'passed');
        assert.equal(Object.values(state.approvals)[0].verified_operator, true);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('pilot rejects invalid triage output and reuses the pinned contract on a new attempt', async () => {
    const { WorkflowRunner } = await import('../platform/application/runner.js');
    const { dshExecutor } = await import('../platform/runtime/dsh-executor.js');
    const home = mkdtempSync(path.join(tmpdir(), 'laep-v2-invalid-'));
    try {
        const store = new JsonStore(home);
        const registry = new WorkflowRegistry();
        const service = new PlatformService(store, registry);
        const item = await service.createWorkItem({
            title: 'Fixture',
            kind: 'bug',
            description: 'Synthetic api_key=example-sentinel-secret',
        });
        const v1Run = await service.startRun(item.id, 'llvm.issue-fix', 1);
        assert.equal(v1Run.run.execution_contract, undefined);
        const { run } = await service.startRun(item.id, 'llvm.issue-fix', 4);
        const runTask = dshExecutor(
            {},
            {
                policiesAvailable: () => true,
                runAgent: async ({ round, prompt, promptSource }) => {
                    assert.equal(prompt.includes('example-sentinel-secret'), false);
                    assert.equal(promptSource.version, run.execution_contract.digest);
                    return {
                        ok: true,
                        sessionId: 'fixture-attempt-' + round,
                        structured: {
                            status: 'completed',
                            summary: 'Fixture triage',
                            blockers: [],
                            ...(round === 2
                                ? {
                                      implementation_plan: {
                                          reproduction: 'Read fixture.',
                                          suspected_cause: 'Wrong marker.',
                                          steps: ['Update marker.'],
                                          proposed_checks: ['Compare marker.'],
                                      },
                                  }
                                : { implementation_plan: [] }),
                        },
                    };
                },
            },
        );
        const runner = new WorkflowRunner(service, { runTask });
        assert.equal((await runner.advance(run.id)).status, 'retry_scheduled');
        assert.equal((await runner.advance(run.id)).status, 'queued');
        const { tasks } = await service.getRun(run.id);
        const attempts = tasks[0].attempts;
        assert.deepEqual(
            attempts.map((attempt) => attempt.session_id),
            ['fixture-attempt-1', 'fixture-attempt-2'],
        );
        assert.deepEqual(
            attempts.map((attempt) => attempt.output.execution_evidence.contract_sha256),
            [run.execution_contract.digest, run.execution_contract.digest],
        );
        assert.deepEqual(
            attempts.map((attempt) => attempt.output.status),
            ['failed', 'succeeded'],
        );
        const stale = await service.finishTask(tasks[0].id, 'fixture-stale-lease', 'succeeded', {});
        assert.equal(stale.ignored, true);
        await service.cancelRun(v1Run.run.id);
        const v1Retry = await service.retryRun(v1Run.run.id);
        assert.equal(v1Retry.run.workflow_version, 1);
        assert.equal(v1Retry.run.execution_contract, undefined);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});
