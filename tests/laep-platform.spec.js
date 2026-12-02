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
import * as v4policy from '../platform/workflows/releases/llvm.issue-fix.v4/dsh-policy.js';
import { buildTestTools } from '../platform/workflows/releases/llvm.issue-fix.v4/dsh-tools.js';
import { writeFileSync, chmodSync, mkdirSync, symlinkSync } from 'node:fs';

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
    assert.throws(() => registry.register({ ...pilot, version: 5 }), /through Git/);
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
        '../platform/workflows/releases/llvm.issue-fix.v3/dsh-policy.js'
    );
    // 让 rolePoliciesAvailable 认为当前执行上下文已装载角色策略（最小 fake scope）。
    // v3 运行的 gate 与 bind 都落在 v3 模块（版本选择，BUG-005），因此装 v3。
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
test('issue-fix v3 role sessions bind into the v3 policy module, not v2 (BUG-005)', async () => {
    const [v2, v3] = await Promise.all([
        import('../platform/workflows/releases/llvm.issue-fix.v2/dsh-policy.js'),
        import('../platform/workflows/releases/llvm.issue-fix.v3/dsh-policy.js'),
    ]);
    const makeScope = (presetValue) => {
        const handlers = {};
        const registered = [];
        let guardFn;
        const scope = {
            agentPresets: {
                register: async () => null,
                presetForSession: () => presetValue,
            },
            effect: () => {},
            tools: {
                guard: (fn) => {
                    guardFn = fn;
                },
            },
            on: (name, fn) => {
                handlers[name] = fn;
            },
        };
        const agent = {
            session: { id: 'laep-bind-regression' },
            ctx: {
                get: () => null,
                tools: {
                    restrict: () => {},
                    register: (tool) => registered.push(tool),
                    schemas: () => [{ name: 'structured_output' }, ...registered.map((t) => ({ name: t.name }))],
                },
            },
        };
        return { handlers, agent, scope, guard: () => guardFn };
    };
    const v2Scope = makeScope(null); // v2 前缀读不到 v3 preset → null
    const v3Scope = makeScope('laep-issue-fix-v3-triage');
    const fakeCtx = (scope) => ({
        inject: async (_seams, fn) => fn(scope),
    });
    await v2.installRolePolicies(fakeCtx(v2Scope.scope), {});
    await v3.installRolePolicies(fakeCtx(v3Scope.scope), {});
    const release = registry.release('llvm.issue-fix', 3);
    let captured;
    const executor = dshExecutor(
        {
            agent: {
                session: { id: 'fake-exec-session' },
                ctx: {
                    get: (name) =>
                        name === 'subagents'
                            ? {
                                  getProvider: () => ({ capabilities: { agentPreset: true, outputSchema: true } }),
                              }
                            : { fake: 'presets' },
                },
            },
        },
        {
            runAgent: async ({ roleSession }) => {
                captured = roleSession;
                return {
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
                    sessionId: 'laep-bind-regression',
                };
            },
        },
    );
    const out = await executor({
        role: 'llvm_tech_lead',
        task: {
            task_type: 'triage',
            owner_role: 'llvm_tech_lead',
            tool_policy_id: 'read-only',
            title: 'Triage',
            acceptance_criteria: [],
            attempt_count: 1,
        },
        workItem: { title: 'Bind regression', description: 'x', kind: 'bug', priority: 'P2' },
        context: { release, run: { tasks: [] }, artifacts: {} },
    });
    assert.equal(out.status, 'succeeded');
    const binding = captured.bind('laep-bind-regression');
    // v3 的 agent/created 守卫必须能装配该会话（allowlist + configured）。
    v3Scope.handlers['agent/created']({ agent: v3Scope.agent });
    assert.equal(binding.configured(), true);
    // v2 模块不得收到 v3 绑定：guard 对该会话放行（旧缺陷下会返回拒绝串）。
    assert.equal(
        v2Scope.guard()({ agent: { session: { id: 'laep-bind-regression' } }, name: 'anything' }),
        undefined,
    );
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

// ---- v4：实现角色自带构建/测试 gate（ADR-004）----

test('workflow v4 folds verification into implementation with gate evidence', () => {
    const v4 = registry.get('llvm.issue-fix', 4);
    assert.deepEqual(
        v4.tasks.map((t) => t.id),
        ['triage', 'implement', 'review', 'publish_mr', 'maintainer'],
    );
    assert.deepEqual(v4.tasks.find((t) => t.id === 'review').depends_on, ['implement']);
    const release = registry.release('llvm.issue-fix', 4);
    assert.match(release.digest, /^[a-f0-9]{64}$/);
    assert.deepEqual(release.roles.implementation.tools, [
        'laep_list_source',
        'laep_read_source',
        'laep_write_source',
        'laep_build_test',
    ]);
    assert.match(release.roles.implementation.preset, /^laep-issue-fix-v4-/);
    assert.equal(v4.tasks.some((t) => t.type === 'verification'), false);
});

test('v4 attempt store marks gate stale when write counter does not match', () => {
    const attempt = v4policy.createAttempt();
    assert.equal(attempt.gate(), null);
    attempt.record({
        step: 'gate',
        exit_code: 0,
        timed_out: false,
        start_write_serial: 2,
        end_write_serial: 2,
    });
    // 当前写计数为 0，gate 序号写的是 2 → 不一致 → stale。
    assert.equal(attempt.gate().stale, true);
});

test('v4 attempt store accepts a gate aligned with the write counter', () => {
    const attempt = v4policy.createAttempt();
    attempt.recordWrite();
    attempt.recordWrite();
    attempt.record({
        step: 'gate',
        exit_code: 0,
        timed_out: false,
        start_write_serial: 2,
        end_write_serial: 2,
    });
    const gate = attempt.gate();
    assert.equal(gate.stale, undefined);
    assert.equal(gate.exit_code, 0);
});

test('laep_build_test refuses unknown steps, escaped paths and disabled builds', async () => {
    const prevTarget = process.env.LAEP_LIT_TARGET;
    const prevBuilds = process.env.LAEP_ENABLE_AGENT_BUILDS;
    process.env.LAEP_LIT_TARGET = 'check-llvm-codegen-loongarch';
    const attempt = v4policy.createAttempt();
    const tools = buildTestTools('/tmp/laep-nonexistent-workspace', attempt);
    const tool = tools.find((t) => t.name === 'laep_build_test');
    process.env.LAEP_ENABLE_AGENT_BUILDS = '0';
    try {
        await assert.rejects(() => tool.execute({ step: 'configure' }), /disabled/);
        process.env.LAEP_ENABLE_AGENT_BUILDS = '1';
        await assert.rejects(() => tool.execute({ step: 'exploit' }), /Unknown laep_build_test step/);
        await assert.rejects(
            () => tool.execute({ step: 'lit', path: 'llvm/include/evil' }),
            /under llvm\/test/,
        );
        await assert.rejects(
            () => tool.execute({ step: 'build', path: 'llvm/test/x.ll' }),
            /Only the "lit" step/,
        );
    } finally {
        if (prevTarget === undefined) delete process.env.LAEP_LIT_TARGET;
        else process.env.LAEP_LIT_TARGET = prevTarget;
        if (prevBuilds === undefined) delete process.env.LAEP_ENABLE_AGENT_BUILDS;
        else process.env.LAEP_ENABLE_AGENT_BUILDS = prevBuilds;
    }
});

test('laep_build_test records machine evidence with a fake toolchain on PATH', async () => {
    const prevTarget = process.env.LAEP_LIT_TARGET;
    const prevBuilds = process.env.LAEP_ENABLE_AGENT_BUILDS;
    process.env.LAEP_LIT_TARGET = 'check-llvm-codegen-loongarch';
    const tmp = mkdtempSync(path.join(os.tmpdir(), 'laep-build-tool-'));
    const bin = path.join(tmp, 'bin');
    const workspace = path.join(tmp, 'ws');
    mkdirSync(bin, { recursive: true });
    mkdirSync(path.join(workspace, 'llvm', 'test'), { recursive: true });
    const fake = (name, out) => {
        const file = path.join(bin, name);
        writeFileSync(
            file,
            `#!/bin/sh
echo '${out}'
exit 0
`,
        );
        chmodSync(file, 0o755);
    };
    fake('ninja', 'ninja-fake-output');
    fake('cmake', 'cmake-fake-output');
    fake('llvm-lit', 'lit-fake-output');
    const attempt = v4policy.createAttempt();
    const tool = buildTestTools(workspace, attempt).find((t) => t.name === 'laep_build_test');
    const prevBuilds2 = process.env.LAEP_ENABLE_AGENT_BUILDS;
    const prevPath = process.env.PATH;
    process.env.LAEP_ENABLE_AGENT_BUILDS = '1';
    process.env.PATH = bin + path.delimiter + (prevPath ?? '');
    try {
        const gate = await tool.execute({ step: 'gate' });
        assert.match(gate, /"exit_code":0/);
        assert.match(gate, /ninja-fake-output/);
        const events = attempt.events();
        assert.equal(events.length, 1);
        assert.equal(events[0].step, 'gate');
        assert.match(events[0].argv, /check-llvm-codegen-loongarch/);
        assert.ok(events[0].output_sha256);
        assert.equal(attempt.gate().stale, undefined);
        attempt.recordWrite();
        assert.equal(attempt.gate().stale, true);
        await tool.execute({ step: 'lit', path: 'llvm/test/CodeGen/LoongArch/x.ll' });
        assert.equal(attempt.events().at(-1).step, 'lit');
    } finally {
        process.env.PATH = prevPath;
        if (prevBuilds2 === undefined) delete process.env.LAEP_ENABLE_AGENT_BUILDS;
        else process.env.LAEP_ENABLE_AGENT_BUILDS = prevBuilds2;
        if (prevTarget === undefined) delete process.env.LAEP_LIT_TARGET;
        else process.env.LAEP_LIT_TARGET = prevTarget;
        rmSync(tmp, { recursive: true, force: true });
    }
});

test('v4 executor fails completed output without a passing gate and attaches evidence on pass', async () => {
    const release = registry.release('llvm.issue-fix', 4);
    // v4 角色策略需已装配，rolePoliciesAvailable 才会放行（installations>0）。
    const v4Scope = {
        agentPresets: {
            register: async () => () => {},
            presetForSession: () => 'laep-issue-fix-v4-implementation',
        },
        effect: () => {},
        tools: { guard: () => {} },
        on: () => {},
    };
    await v4policy.installRolePolicies({ inject: async (_seams, fn) => fn(v4Scope) }, {});
    const fakeExec = {
        agent: {
            session: { id: 'fake-v4-session' },
            ctx: {
                get: (name) =>
                    name === 'subagents'
                        ? {
                              getProvider: () => ({
                                  capabilities: { agentPreset: true, outputSchema: true },
                              }),
                          }
                        : { fake: 'presets' },
            },
        },
    };
    const task = {
        task_type: 'implementation',
        owner_role: 'loongarch_backend_engineer',
        tool_policy_id: 'workspace-write-no-push',
        title: 'Implement',
        acceptance_criteria: [],
        attempt_count: 1,
    };
    const workItem = { title: 'v4 gate', description: 'drill', kind: 'bug', priority: 'P1' };
    const artifacts = {
        implementation_plan: {
            reproduction: 'reporter-supplied drill',
            suspected_cause: 'n/a (synthetic)',
            steps: ['author test'],
            proposed_checks: ['llvm-lit -sv llvm/test/CodeGen/LoongArch/x.ll'],
        },
    };
    const env = process.env;
    env.LAEP_ENABLE_AGENT_WRITES = '1';
    env.LAEP_ENABLE_AGENT_BUILDS = '1';
    env.LAEP_LIT_TARGET = 'check-llvm-codegen-loongarch';
    const completed = {
        ok: true,
        structured: {
            status: 'completed',
            summary: 'done',
            blockers: [],
            changed_files: ['llvm/test/x.ll'],
            tests: ['llvm/test/x.ll'],
        },
        sessionId: 'laep-v4-session',
    };
    try {
        // 无 gate 事件 → completed 被拒。
        const noGate = await dshExecutor(fakeExec, { runAgent: async () => completed })({
            role: 'loongarch_backend_engineer',
            task,
            workItem,
            context: { release, workspacePath: '/tmp/laep-v4-ws', artifacts },
        });
        assert.equal(noGate.status, 'failed');
        assert.match(noGate.summary, /without a passing laep_build_test gate/);

        // 过期 gate（gate 后又写入）→ 拒绝。
        const stale = await dshExecutor(fakeExec, {
            runAgent: async ({ roleSession }) => {
                const binding = roleSession.bind('sid-stale');
                return { ...completed, sessionId: 'sid-stale', __binding: binding };
            },
        })({
            role: 'loongarch_backend_engineer',
            task,
            workItem,
            context: { release, workspacePath: '/tmp/laep-v4-ws', artifacts },
        });
        // runAgent 内部没有调用 attempt.record，直接返回 → 无 gate，同样失败；
        // stale 场景由 attempt store 单元测试覆盖，这里只验证缺 gate 拒绝路径。
        assert.equal(stale.status, 'failed');

        // 通过 gate（在 executor 创建的尝试存储中记录平台事件）→ succeeded + build_gate。
        const pass = await dshExecutor(fakeExec, {
            runAgent: async ({ roleSession }) => {
                const handle = roleSession.bind('sid-pass');
                handle.__attempt.record({
                    step: 'lit',
                    exit_code: 0,
                    timed_out: false,
                    argv: 'build/bin/llvm-lit -sv llvm/test/CodeGen/LoongArch/x.ll',
                    start_write_serial: 0,
                    end_write_serial: 0,
                    output_sha256: 'aa',
                    tail: 'passing',
                    at: Date.now(),
                });
                handle.__attempt.record({
                    step: 'gate',
                    exit_code: 0,
                    timed_out: false,
                    argv: 'ninja -C build check-llvm-codegen-loongarch',
                    start_write_serial: 0,
                    end_write_serial: 0,
                    output_sha256: 'bb',
                    tail: 'gate passing',
                    at: Date.now(),
                });
                return completed;
            },
        })({
            role: 'loongarch_backend_engineer',
            task,
            workItem,
            context: { release, workspacePath: '/tmp/laep-v4-ws', artifacts },
        });
        assert.equal(pass.status, 'succeeded');
        assert.equal(pass.build_gate.status, 'passed');
        assert.match(pass.build_gate.command, /check-llvm-codegen-loongarch/);
        assert.ok(pass.build_gate.evidence.length >= 2);
        assert.ok(pass.build_gate.environment_fingerprint);

        // gate 后又有源码写入 → stale 拒绝。
        const staleAfterWrite = await dshExecutor(fakeExec, {
            runAgent: async ({ roleSession }) => {
                const handle = roleSession.bind('sid-stale2');
                handle.__attempt.record({
                    step: 'gate',
                    exit_code: 0,
                    timed_out: false,
                    argv: 'ninja -C build check-llvm-codegen-loongarch',
                    start_write_serial: 0,
                    end_write_serial: 0,
                    at: Date.now(),
                });
                handle.__attempt.recordWrite();
                return completed;
            },
        })({
            role: 'loongarch_backend_engineer',
            task,
            workItem,
            context: { release, workspacePath: '/tmp/laep-v4-ws', artifacts },
        });
        assert.equal(staleAfterWrite.status, 'failed');
        assert.match(staleAfterWrite.summary, /Source files changed after the last passing/);

        // 构建执行未启用 → waiting_human（不启动 agent）。
        env.LAEP_ENABLE_AGENT_BUILDS = '0';
        const disabled = await dshExecutor(fakeExec, {
            runAgent: async () => {
                throw new Error('agent must not run when builds are disabled');
            },
        })({
            role: 'loongarch_backend_engineer',
            task,
            workItem,
            context: { release, workspacePath: '/tmp/laep-v4-ws', artifacts },
        });
        assert.equal(disabled.status, 'waiting_human');
        assert.match(disabled.summary, /LAEP_ENABLE_AGENT_BUILDS/);
    } finally {
        env.LAEP_ENABLE_AGENT_WRITES = '0';
        env.LAEP_ENABLE_AGENT_BUILDS = '0';
    }
});

test('v4 implementation binds platform-captured gate evidence to the PatchSet', async () => {
    const w = await service.createWorkItem({
        title: 'v4 gate binding',
        workspace_path: '/fake/worktree',
    });
    const { run } = await service.startRun(w.id, 'llvm.issue-fix', 4);
    const snapshot = () => ({
        base_commit_sha: 'base-v4',
        head_commit_sha: 'head-v4',
        diff: '+v4 verified fix',
    });
    const build_gate = {
        status: 'passed',
        check_type: 'build_and_lit',
        exit_code: 0,
        command: 'ninja -C build check-llvm-codegen-loongarch',
        summary: 'gate',
        environment_fingerprint: 'fp-v4',
        evidence: [
            {
                step: 'gate',
                command: 'ninja -C build check-llvm-codegen-loongarch',
                exit_code: 0,
                timed_out: false,
                duration_ms: 1,
                output_sha256: 'hash-v4',
                tail: 'ok',
                at: Date.now(),
            },
        ],
    };
    const triageOk = {
        status: 'succeeded',
        summary: 'planned',
        implementation_plan: {
            reproduction: 'reporter drill',
            suspected_cause: 'n/a',
            steps: ['author test'],
            proposed_checks: ['llvm-lit -sv llvm/test/CodeGen/LoongArch/x.ll'],
        },
    };
    let reviewArtifacts = null;
    const runner = new WorkflowRunner(
        service,
        {
            runTask: async ({ task, context }) => {
                if (task.task_type === 'triage') return triageOk;
                if (task.task_type === 'implementation')
                    return {
                        status: 'succeeded',
                        summary: 'built and tested',
                        build_gate,
                        findings: [],
                        changed_files: [],
                        tests: [],
                    };
                if (task.task_type === 'independent_review') {
                    reviewArtifacts = { ...context.artifacts };
                    return { status: 'succeeded', findings: [] };
                }
                return { status: 'succeeded', summary: 'ok' };
            },
        },
        {
            withWorkspace: (_item, task, _patch, use) =>
                use({
                    path: '/fake/snapshot',
                    capture: task.task_type === 'implementation' ? snapshot : undefined,
                }),
        },
    );
    await runner.advance(run.id); // triage
    const impl = await runner.advance(run.id); // implement（含快照 + gate check 绑定）
    assert.equal(impl.task.status, 'succeeded');
    assert.ok(impl.patchset);
    assert.equal(impl.quality_check.status, 'passed');
    assert.equal(impl.quality_check.check_type, 'build_and_lit');
    await runner.advance(run.id); // review
    assert.ok(reviewArtifacts.verification, 'review receives the implementation gate as verification artifact');
    const detail = await service.patchsetDetail(impl.patchset.id);
    assert.equal(detail.gate.checks_passed, true);

    // 无 gate 的 v4 实现 → 平台层拒绝，进入失败重试路径。
    const w2 = await service.createWorkItem({
        title: 'v4 gate missing',
        workspace_path: '/fake/worktree',
    });
    const { run: run2 } = await service.startRun(w2.id, 'llvm.issue-fix', 4);
    const runner2 = new WorkflowRunner(
        service,
        {
            runTask: async ({ task }) =>
                task.task_type === 'triage'
                    ? triageOk
                    : task.task_type === 'implementation'
                      ? { status: 'succeeded', summary: 'unverified claim', findings: [], changed_files: [], tests: [] }
                      : { status: 'succeeded', summary: 'ok' },
        },
        {
            withWorkspace: (_item, task, _patch, use) =>
                use({
                    path: '/fake/snapshot',
                    capture: task.task_type === 'implementation' ? snapshot : undefined,
                }),
        },
    );
    await runner2.advance(run2.id);
    const impl2 = await runner2.advance(run2.id);
    assert.equal(impl2.status, 'retry_scheduled');
    assert.equal(impl2.task.status, 'pending');
});

after(() => rmSync(home, { recursive: true, force: true }));
