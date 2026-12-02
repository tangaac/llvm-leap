import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JsonStore } from '../platform/application/store.js';
import { WorkflowRegistry } from '../platform/workflows/registry.js';
import { PlatformService } from '../platform/application/service.js';
import { WorkflowRunner } from '../platform/application/runner.js';
import { validateDefinition } from '../platform/domain/workflow.js';
import { patchsetGate } from '../platform/domain/review.js';
import { dshExecutor } from '../platform/runtime/dsh-executor.js';
import { KnowledgeService } from '../platform/application/knowledge.js';

let home, store, registry, service;
before(() => {
    home = mkdtempSync(path.join(os.tmpdir(), 'laep-'));
    store = new JsonStore(home);
    registry = new WorkflowRegistry();
    service = new PlatformService(store, registry);
});
test('workflow registry loads versioned issue-fix and review DAGs', () => {
    assert.ok(registry.get('llvm.issue-fix', 1));
    assert.ok(registry.get('llvm.patch-review', 1));
    const pilot = registry.get('llvm.issue-fix', 2);
    assert.equal(pilot.tasks.length, 5);
    assert.throws(() => registry.register({ ...pilot, name: 'overwrite' }), { code: 'CONFLICT' });
    assert.throws(() => registry.register({ ...pilot, version: 4 }), /through Git/);
});
test('workflow v3 adds outbox-driven GitLab delivery before the maintainer checkpoint', () => {
    const v3 = registry.get('llvm.issue-fix', 3);
    const order = v3.tasks.map((t) => t.id);
    assert.deepEqual(order, [
        'triage',
        'implement',
        'verify',
        'review',
        'publish_mr',
        'maintainer',
    ]);
    assert.deepEqual(v3.tasks.find((t) => t.id === 'maintainer').depends_on, ['publish_mr']);
    const release = registry.release('llvm.issue-fix', 3);
    assert.match(release.digest, /^[a-f0-9]{64}$/);
    assert.equal(release.roles.delivery.role, 'delivery_automation');
    assert.deepEqual(release.roles.delivery.inputs, []);
});
test('released fixed-role prompt evidence redacts secrets and pins its source', async () => {
    const { installRolePolicies } = await import(
        '../platform/workflows/releases/llvm.issue-fix.v2/dsh-policy.js'
    );
    // 让 rolePoliciesAvailable 认为当前执行上下文已装载角色策略（最小 fake scope）。
    await installRolePolicies(
        {
            inject: async (_seams, fn) =>
                fn({
                    agentPresets: {
                        register: async () => null,
                        presetForSession: () => null,
                    },
                    effect: () => {},
                    tools: { guard: () => {} },
                    on: () => {},
                }),
        },
        {},
    );
    const release = registry.release('llvm.issue-fix', 3);
    const secret = 'fixture-evidence-secret-xyz';
    const workItem = {
        title: 'Evidence redaction',
        description: 'api_key=' + secret,
        kind: 'bug',
        priority: 'P2',
    };
    const task = {
        task_type: 'triage',
        owner_role: 'llvm_tech_lead',
        tool_policy_id: 'read-only',
        title: 'Triage',
        acceptance_criteria: [],
        attempt_count: 1,
    };
    const executor = dshExecutor(
        {
            agent: {
                session: { id: 'fake-role-session' },
                ctx: {
                    get: (name) =>
                        name === 'subagents'
                            ? {
                                  list: () => ['spawn'],
                                  getProvider: () => ({
                                      capabilities: { agentPreset: true, outputSchema: true },
                                  }),
                              }
                            : { fake: 'presets' },
                },
            },
        },
        {
            runAgent: async () => ({
                ok: true,
                structured: {
                    status: 'completed',
                    summary: 'planned',
                    blockers: [],
                    implementation_plan: {
                        reproduction: 'r',
                        suspected_cause: 'c',
                        steps: ['s'],
                        proposed_checks: ['p'],
                    },
                },
                sessionId: 'laep-evidence',
            }),
        },
    );
    const out = await executor({
        role: 'llvm_tech_lead',
        task,
        workItem,
        context: { release, run: { id: 'run_x', tasks: [] }, artifacts: {} },
    });
    assert.equal(out.status, 'succeeded');
    const ev = out.execution_evidence;
    assert.match(ev.contract_sha256, /^[a-f0-9]{64}$/);
    assert.equal(ev.preset, 'laep-issue-fix-v3-triage');
    assert.match(ev.prompt.path, /llvm\.issue-fix\.v3\/$/);
    assert.match(ev.prompt.text, /api_key=\[redacted\]/);
    assert.doesNotMatch(ev.prompt.text, new RegExp(secret));
});
test('workflow definition rejects cycles and missing dependencies', () => {
    assert.throws(
        () =>
            validateDefinition({
                id: 'x.workflow',
                version: 1,
                name: 'Invalid test',
                tasks: [
                    { id: 'a', type: 'analysis', title: 'A', depends_on: ['b'] },
                    { id: 'b', type: 'analysis', title: 'B', depends_on: ['a'] },
                ],
            }),
        /cycle/,
    );
    assert.throws(
        () =>
            validateDefinition({
                id: 'x.workflow',
                version: 1,
                name: 'Invalid test',
                tasks: [{ id: 'a', type: 'analysis', title: 'A', depends_on: ['z'] }],
            }),
        /unknown dependency/,
    );
});
test('create WorkItem is idempotent by dedupe key', async () => {
    const a = await service.createWorkItem({ title: 'LoongArch issue', dedupe_key: 'gh:123' });
    const b = await service.createWorkItem({ title: 'Different title', dedupe_key: 'gh:123' });
    assert.equal(a.id, b.id);
    assert.equal((await service.commandCenter()).counts.work_items, 1);
    globalThis.workItem = a;
});
test('start workflow creates dependency-linked tasks and emits event', async () => {
    const { run, tasks } = await service.startRun(globalThis.workItem.id, 'llvm.issue-fix', 1);
    assert.equal(tasks.length, 5);
    assert.equal(tasks[1].depends_on[0], tasks[0].id);
    assert.equal(run.status, 'queued');
    globalThis.runId = run.id;
});
test('start workflow idempotency key returns the original run', async () => {
    const a = await service.startRun(globalThis.workItem.id, 'llvm.patch-review', 1, {
        idempotency_key: 'start-once',
    });
    const b = await service.startRun(globalThis.workItem.id, 'llvm.patch-review', 1, {
        idempotency_key: 'start-once',
    });
    assert.equal(a.run.id, b.run.id);
    assert.equal(b.replayed, true);
});
test('runner advances task DAG and pauses safely at maintainer checkpoint', async () => {
    const { run } = await service.startRun(globalThis.workItem.id, 'llvm.patch-review', 1);
    globalThis.runId = run.id;
    const runner = new WorkflowRunner(service, {
        runTask: async ({ role }) =>
            role === 'maintainer'
                ? { status: 'waiting_human', summary: 'Approval required' }
                : { status: 'succeeded', summary: 'done' },
    });
    let result;
    for (let i = 0; i < 4; i++) {
        result = await runner.advance(globalThis.runId);
        if (result.status === 'waiting_human') break;
    }
    assert.equal(result.status, 'waiting_human');
    const current = await service.getRun(globalThis.runId);
    assert.equal(current.tasks.filter((t) => t.status === 'succeeded').length, 2);
    assert.equal(current.tasks.at(-1).status, 'waiting_human');
    const human = current.tasks.at(-1);
    const completed = await service.completeHumanTask(human.id, 'succeeded', 'approved in test');
    assert.equal(completed.task.status, 'succeeded');
    assert.equal(completed.run.status, 'succeeded');
});
test('PatchSet is immutable and review/approval bind to its exact diff hash', async () => {
    const p = await service.createPatchSet({
        work_item_id: globalThis.workItem.id,
        base_commit_sha: 'base123',
        head_commit_sha: 'head456',
        diff: 'diff --git a/a b/a\n+ok',
        changed_files: ['a'],
    });
    globalThis.patch = p;
    await assert.rejects(
        () =>
            service.approval({
                subject_type: 'patchset',
                subject_id: p.id,
                subject_version: p.diff_sha256,
                decision: 'approved',
                actor_id: 'maintainer',
            }),
        /accepted review/,
    );
    const review = await service.review(p.id, {
        kind: 'human',
        reviewer_id: 'maintainer',
        status: 'accepted',
        summary: 'Looks good',
        findings: [],
    });
    assert.equal(review.patch_sha256, p.diff_sha256);
    await assert.rejects(
        () =>
            service.approval({
                subject_type: 'patchset',
                subject_id: p.id,
                subject_version: p.diff_sha256,
                decision: 'approved',
                actor_id: 'maintainer',
            }),
        /passed quality check/,
    );
    await assert.rejects(
        () => service.recordQualityCheck(p.id, { status: 'passed', summary: 'missing evidence' }),
        /require evidence/,
    );
    await service.recordQualityCheck(p.id, {
        status: 'passed',
        summary: 'lit passed',
        evidence: ['ninja check-llvm'],
    });
    await assert.rejects(
        () =>
            service.approval({
                subject_type: 'patchset',
                subject_id: p.id,
                subject_version: 'wrong',
                decision: 'approved',
            }),
        /does not match/,
    );
    await service.approval({
        subject_type: 'patchset',
        subject_id: p.id,
        subject_version: p.diff_sha256,
        decision: 'approved',
        actor_id: 'maintainer',
        actor_role: 'maintainer',
    });
    const state = store.read();
    assert.deepEqual(patchsetGate(state, p.id), {
        patchset_id: p.id,
        reviewed: true,
        checks_passed: true,
        approved: true,
        blocking_findings: 0,
        ready: true,
    });
});
test('new PatchSet invalidates old review and approval bindings', async () => {
    const p2 = await service.createPatchSet({
        work_item_id: globalThis.workItem.id,
        base_commit_sha: 'base123',
        head_commit_sha: 'head789',
        diff: 'different diff',
    });
    assert.notEqual(p2.diff_sha256, globalThis.patch.diff_sha256);
    assert.equal(patchsetGate(store.read(), p2.id).ready, false);
});
test('human checkpoint task can be completed by a human command', async () => {
    const w = await service.createWorkItem({ title: 'human checkpoint test' });
    const { run, tasks } = await service.startRun(w.id, 'llvm.patch-review', 1);
    const t = tasks.find((x) => x.task_type === 'human_checkpoint');
    await service.transitionTask(t.id, 'ready');
    await service.transitionTask(t.id, 'running');
    await service.transitionTask(t.id, 'waiting_human');
    const done = await service.completeHumanTask(t.id, 'succeeded', 'maintainer approved');
    assert.equal(done.task.status, 'succeeded');
});

test('DSH implementation adapter refuses write execution without isolated workspace', async () => {
    const execTask = dshExecutor(null);
    const result = await execTask({
        role: 'loongarch_backend_engineer',
        task: { title: 'implement', task_type: 'implementation' },
        workItem: {
            title: 'unsafe test',
            kind: 'bug',
            priority: 'P2',
            description: '',
            workspace_path: null,
        },
        context: {},
    });
    assert.equal(result.status, 'waiting_human');
});

const inWorkspace = (_item, task, _patch, use) =>
    use({
        path: '/fake/snapshot',
        capture:
            task.task_type === 'implementation'
                ? () => ({ base_commit_sha: 'base', head_commit_sha: 'head', diff: '+fix' })
                : undefined,
    });

test('issue-fix pins evidence and approval to the same Run PatchSet', async () => {
    const w = await service.createWorkItem({
        title: 'runner integration',
        workspace_path: '/fake/worktree',
    });
    const { run } = await service.startRun(w.id, 'llvm.issue-fix');
    const other = await service.startRun(w.id, 'llvm.issue-fix');
    let reviewed;
    const runner = new WorkflowRunner(
        service,
        {
            runTask: async ({ task, context }) => {
                if (task.task_type === 'independent_review')
                    reviewed = [context.patch.id, context.workspacePath];
                return { status: 'succeeded', findings: [] };
            },
        },
        {
            withWorkspace: inWorkspace,
            verifier: async ({ patch, path: checkout }) => {
                assert.equal(checkout, '/fake/snapshot');
                return {
                    status: 'passed',
                    head_commit_sha: patch.head_commit_sha,
                    exit_code: 0,
                    command: 'ninja check-llvm',
                    environment_fingerprint: 'host',
                    evidence: [{ exit_code: 0 }],
                };
            },
        },
    );
    await runner.advance(run.id);
    const { patchset: patch } = await runner.advance(run.id);
    const newer = await service.createPatchSet({
        work_item_id: w.id,
        run_id: other.run.id,
        base_commit_sha: 'base',
        head_commit_sha: 'other',
        diff: '+different',
    });
    const manual = await service.recordQualityCheck(patch.id, {
        status: 'passed',
        command: 'lit',
        evidence: ['claimed'],
        exit_code: 0,
        task_id: (await service.getRun(run.id)).tasks[2].id,
        head_commit_sha: patch.head_commit_sha,
    });
    assert.equal(manual.task_id, null);
    assert.equal((await service.patchsetDetail(patch.id)).gate.checks_passed, false);

    const verify = await runner.advance(run.id);
    assert.equal(verify.quality_check.patchset_id, patch.id);
    assert.equal(verify.quality_check.head_commit_sha, patch.head_commit_sha);
    assert.equal(verify.quality_check.exit_code, 0);
    assert.deepEqual((await service.patchsetDetail(newer.id)).quality_checks, []);
    const review = await runner.advance(run.id);
    assert.equal(review.review.patchset_id, patch.id);
    assert.deepEqual(reviewed, [patch.id, '/fake/snapshot']);
    const checkpoint = await runner.advance(run.id);
    await assert.rejects(service.completeHumanTask(checkpoint.task.id), { code: 'APPROVAL_GATE' });
    const approval = {
        subject_type: 'patchset',
        subject_id: patch.id,
        subject_version: patch.diff_sha256,
        decision: 'approved',
        actor_id: 'request-body',
    };
    const operator = { id: 'operator-channel', role: 'maintainer' };
    await assert.rejects(service.approval(approval), { code: 'FORBIDDEN' });
    assert.equal((await service.approval(approval, operator)).actor_id, operator.id);
    await service.approval({ ...approval, decision: 'rejected' }, operator);
    await assert.rejects(service.completeHumanTask(checkpoint.task.id), { code: 'APPROVAL_GATE' });
    await service.approval(approval, operator);
    assert.equal((await service.completeHumanTask(checkpoint.task.id)).run.status, 'succeeded');
});

test('an Agent claim cannot substitute for a trusted verification result', async () => {
    const w = await service.createWorkItem({
        title: 'missing verifier',
        workspace_path: '/fake/worktree',
    });
    const { run } = await service.startRun(w.id, 'llvm.issue-fix');
    const agent = {
        runTask: async () => ({ status: 'succeeded', tests: ['claimed lit results'] }),
    };
    const runner = new WorkflowRunner(service, agent, { withWorkspace: inWorkspace });
    await runner.advance(run.id);
    const { patchset } = await runner.advance(run.id);
    const verification = await runner.advance(run.id);
    assert.equal(verification.task.status, 'waiting_human');
    assert.equal((await service.patchsetDetail(patchset.id)).gate.checks_passed, false);
    await assert.rejects(service.completeHumanTask(verification.task.id), {
        code: 'INVALID_TRANSITION',
    });
});

test('DSH timeouts and unknown Agent statuses consume a retry, not a successful task', async () => {
    const w = await service.createWorkItem({ title: 'adapter failure' });
    const { run } = await service.startRun(w.id, 'llvm.patch-review');
    const dsh = dshExecutor({}, { runAgent: async () => ({ ok: false, stopReason: 'timeout' }) });
    const first = await new WorkflowRunner(service, { runTask: dsh }).advance(run.id);
    assert.equal(first.status, 'retry_scheduled');
    assert.equal(first.task.status, 'pending');
    const next = await new WorkflowRunner(service, {
        runTask: async () => ({ status: 'blocked' }),
    }).advance(run.id);
    assert.equal(next.task.status, 'failed');
});

test('approval rejects unresolved critical or high review findings', async () => {
    const p = await service.createPatchSet({
        work_item_id: globalThis.workItem.id,
        base_commit_sha: 'base-block',
        head_commit_sha: 'head-block',
        diff: 'blocking finding diff',
    });
    const review = await service.review(p.id, {
        kind: 'human',
        status: 'accepted',
        findings: [{ severity: 'high', title: 'Unsafe change' }],
    });
    await service.recordQualityCheck(p.id, { status: 'passed', evidence: ['llvm-lit test'] });
    await assert.rejects(
        () =>
            service.approval({
                subject_type: 'patchset',
                subject_id: p.id,
                subject_version: p.diff_sha256,
                decision: 'approved',
                actor_id: 'maintainer',
            }),
        /unresolved critical\/high findings/,
    );
    await service.resolveFinding(review.id, review.findings[0].id, 'resolved');
    await service.approval({
        subject_type: 'patchset',
        subject_id: p.id,
        subject_version: p.diff_sha256,
        decision: 'approved',
        actor_id: 'maintainer',
    });
    assert.equal((await service.patchsetDetail(p.id)).gate.ready, true);
});

test('runner without a wired snapshotter degrades to waiting_human with patch_capture_error', async () => {
    const w = await service.createWorkItem({
        title: 'snapshot not wired',
        workspace_path: '/fake/worktree',
    });
    const { run } = await service.startRun(w.id, 'llvm.issue-fix', 1);
    const runner = new WorkflowRunner(service, {
        runTask: async () => ({ status: 'succeeded', summary: 'ok' }),
    });
    await runner.advance(run.id);
    const impl = await runner.advance(run.id);
    assert.equal(impl.status, 'waiting_human');
    assert.match(impl.output.patch_capture_error, /snapshot capture/);
});

test('task claim is atomic and expired worker leases are recovered', async () => {
    const w = await service.createWorkItem({ title: 'lease recovery' });
    const { run, tasks } = await service.startRun(w.id, 'llvm.patch-review', 1);
    const first = await service.claimNextTask(run.id, { owner: 'worker-a', leaseMs: 60000 });
    assert.equal(first.id, tasks[0].id);
    const second = await service.claimNextTask(run.id, { owner: 'worker-b', leaseMs: 1000 });
    assert.equal(second, null);
    await store.transaction((s) => {
        s.tasks[first.id].lease_expires_at = new Date(Date.now() - 1000).toISOString();
    });
    const recovered = await service.claimNextTask(run.id, { owner: 'worker-b', leaseMs: 1000 });
    assert.equal(recovered.id, first.id);
    assert.equal(recovered.attempt_count, 2);
    assert.equal(recovered.lease_owner, 'worker-b');
    assert.notEqual(first.lease_id, recovered.lease_id);
    const late = await service.finishTask(first.id, first.lease_id, 'succeeded', {
        output: { summary: 'stale' },
    });
    assert.equal(late.ignored, true);
    assert.equal(late.task.status, 'running');
    const done = await service.finishTask(recovered.id, recovered.lease_id, 'succeeded', {
        output: { summary: 'current' },
    });
    assert.equal(done.task.output.summary, 'current');
});
test('runner retries a failed task within its attempt budget', async () => {
    const w = await service.createWorkItem({ title: 'task retry' });
    const { run, tasks } = await service.startRun(w.id, 'llvm.patch-review', 1);
    let calls = 0;
    const runner = new WorkflowRunner(service, {
        runTask: async () => {
            calls++;
            return calls === 1
                ? { status: 'failed', summary: 'temporary error' }
                : { status: 'succeeded', summary: 'recovered' };
        },
    });
    const first = await runner.advance(run.id);
    assert.equal(first.status, 'retry_scheduled');
    assert.equal(first.task.status, 'pending');
    const second = await runner.advance(run.id);
    assert.equal(second.task.status, 'succeeded');
    assert.equal(second.task.attempt_count, 2);
    assert.equal(calls, 2);
});
test('pause preserves paused state when an in-flight task returns', async () => {
    const w = await service.createWorkItem({ title: 'pause race' });
    const { run } = await service.startRun(w.id, 'llvm.patch-review', 1);
    const task = await service.claimNextTask(run.id);
    await service.pauseRun(run.id);
    const result = await service.finishTask(task.id, task.lease_id, 'succeeded', {
        output: { summary: 'finished' },
    });
    assert.equal(result.run.status, 'paused');
    assert.equal((await service.getRun(run.id)).status, 'paused');
    await service.resumeRun(run.id);
    assert.equal((await service.getRun(run.id)).status, 'queued');
});
test('late task result cannot revive a cancelled workflow run', async () => {
    const w = await service.createWorkItem({ title: 'cancel race' });
    const { run } = await service.startRun(w.id, 'llvm.patch-review', 1);
    const task = await service.claimNextTask(run.id);
    await service.cancelRun(run.id);
    const result = await service.finishTask(
        task.id,
        task.lease_id,
        'succeeded',
        { output: { summary: 'late result' } },
        { snapshot: { base_commit_sha: 'base', head_commit_sha: 'stale', diff: 'ignored' } },
    );
    assert.equal(result.ignored, true);
    assert.equal((await service.getRun(run.id)).status, 'cancelled');
    assert.deepEqual((await service.getWorkItem(w.id)).patchsets, []);
});
test('task Session IDs are registered against their WorkItem and Run', async () => {
    const w = await service.createWorkItem({
        title: 'Session registry test',
        source_ref: { system: 'github', id: '54321' },
    });
    const { run, tasks } = await service.startRun(w.id, 'llvm.patch-review', 1);
    const t = tasks[0];
    await service.transitionTask(t.id, 'ready');
    await service.transitionTask(t.id, 'running', {
        session_id: 'llvm-issue-54321-gate-r1-sessionabc',
    });
    const row = store.read().sessions['llvm-issue-54321-gate-r1-sessionabc'];
    assert.equal(row.work_item_id, w.id);
    assert.equal(row.run_id, run.id);
    assert.equal(row.task_id, t.id);
});
test('session read models live behind the LAEP service interface', async () => {
    const w = await service.createWorkItem({ title: 'session read model' });
    const { run, tasks } = await service.startRun(w.id, 'llvm.patch-review', 1);
    const t = tasks[0];
    await service.transitionTask(t.id, 'ready');
    await service.transitionTask(t.id, 'running', { session_id: 'laep-session-rm-1' });
    const rows = await service.listSessions();
    const row = rows.find((x) => x.id === 'laep-session-rm-1');
    assert.ok(row);
    assert.equal(row.source, 'laep');
    assert.equal(row.label, t.owner_role);
    assert.equal((await service.sessionDetail('laep-session-rm-1')).meta.id, 'laep-session-rm-1');
    assert.match((await service.sessionDetail('laep-session-rm-1')).message, /原始消息流/);
    assert.equal(await service.sessionDetail('missing-session'), null);
    assert.deepEqual(await service.listScheduleRuns(), []);
});
test('knowledge entries require approval before Agent search and edits return to draft', async () => {
    const knowledge = new KnowledgeService(store);
    const k = await knowledge.createKnowledge({
        title: 'LoongArch ABI note',
        content: 'ABI argument passing and register rules.',
        category: 'abi',
        tags: ['LoongArch', 'ABI'],
    });
    assert.equal(k.status, 'draft');
    assert.equal(
        (await knowledge.listKnowledge({ query: 'argument', status: 'approved' })).length,
        0,
    );
    const approved = await knowledge.approveKnowledge(k.id, 'maintainer');
    assert.equal(approved.status, 'approved');
    assert.equal(
        (await knowledge.listKnowledge({ query: 'argument', status: 'approved' })).length,
        1,
    );
    const edited = await knowledge.updateKnowledge(k.id, {
        expected_version: approved.version,
        content: 'Updated ABI note.',
    });
    assert.equal(edited.status, 'draft');
    await assert.rejects(
        () => knowledge.updateKnowledge(k.id, { expected_version: 1, title: 'stale' }),
        /changed/,
    );
    assert.equal((await knowledge.listKnowledge({ status: 'approved' })).length, 0);
});
test('analytics and audit log expose aggregate metrics without secrets', async () => {
    const a = await service.analytics();
    assert.ok(a.work_items.total >= 1);
    assert.ok(a.runs.total >= 1);
    const logs = await service.auditLog();
    assert.ok(Array.isArray(logs));
});

after(() => rmSync(home, { recursive: true, force: true }));
