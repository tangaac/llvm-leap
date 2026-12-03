import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const suiteHome = mkdtempSync(path.join(tmpdir(), 'laep-evo-home-'));
process.env.LAEP_HOME = path.join(suiteHome, 'laep');
after(() => rmSync(suiteHome, { recursive: true, force: true }));

const { PackRegistry, defaultPackRegistry } = await import('../platform/packs/registry.js');
const { WorkflowRegistry } = await import('../platform/workflows/registry.js');
const { JsonStore } = await import('../platform/application/store.js');
const { PlatformService } = await import('../platform/application/service.js');
const { WorkflowRunner } = await import('../platform/application/runner.js');
const { makeExecutionEvent } = await import('../platform/runtime/executor-contract.js');
const { ExecutorRegistry, createDefaultExecutorRegistry } = await import(
    '../platform/runtime/executor-registry.js'
);
const { ModelRouter, BudgetGuard } = await import('../platform/runtime/budget-guard.js');
const { StuckDetector } = await import('../platform/runtime/stuck-detector.js');
const { SubagentManager } = await import('../platform/runtime/subagents.js');
const { validateWorkspaceProvider, LocalGitWorktreeWorkspace, DockerWorkspace } = await import(
    '../platform/runtime/workspace.js'
);
const { VerifierRegistry, runVerifierProfile } = await import('../platform/runtime/verifier.js');
const { TaskTracker, createTaskTrackerTool } = await import('../platform/runtime/task-tracker.js');
const { parseSkillMarkdown, discoverSkillsInDir, SkillRegistry } = await import(
    '../platform/runtime/skills.js'
);
const { Condenser } = await import('../platform/runtime/condenser.js');
const { SecurityPolicy, ActionApprovalQueue } = await import(
    '../platform/runtime/security-policy.js'
);
const {
    verifyGitHubSignature,
    verifyGitLabToken,
    handleWebhookEvent,
    getWebhookRules,
    updateWebhookRules,
    listWebhookDeliveries,
} = await import('../platform/integrations/webhooks.js');
const { laepDispatch } = await import('../platform/web-api.js');

async function withTempDir(fn) {
    const dir = mkdtempSync(path.join(tmpdir(), 'laep-evo-'));
    try {
        return await fn(dir);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

function initDummyNodeRepo(root) {
    execFileSync('git', ['init', '-b', 'main'], { cwd: root, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'test@example.com'], { cwd: root });
    execFileSync('git', ['config', 'user.name', 'LAEP Test'], { cwd: root });
    writeFileSync(
        path.join(root, 'package.json'),
        JSON.stringify(
            {
                name: 'dummy-service',
                version: '1.0.0',
                scripts: {
                    test: 'node -e "process.exit(0)"',
                },
            },
            null,
            2,
        ),
    );
    writeFileSync(path.join(root, 'index.js'), 'export const add = (a, b) => a + b;\n');
    execFileSync('git', ['add', '.'], { cwd: root });
    execFileSync('git', ['commit', '-m', 'init'], { cwd: root, stdio: 'ignore' });
}

test('Phase 1 & 4: PackRegistry loads generic + llvm packs and supports custom packs', () => {
    const packs = defaultPackRegistry();
    const list = packs.list();
    assert.ok(list.some((p) => p.id === 'generic'));
    assert.ok(list.some((p) => p.id === 'llvm'));

    const genericGov = packs.governanceForWorkflow('repo.issue-fix', 1);
    assert.equal(genericGov.pack_id, 'generic');
    assert.equal(genericGov.require_patchset_approval, true);
    assert.equal(packs.get('generic').workflows[0].tasks.find((t) => t.type === 'implementation').requires_build_gate, true);

    const customReg = new PackRegistry([packs.get('generic')]);
    customReg.register({
        id: 'python-ml',
        name: 'Python ML Pack',
        workflows: [
            {
                id: 'ml.train-eval',
                version: 1,
                name: 'Train & Eval',
                tasks: [{ id: 't1', type: 'analysis', title: 'Inspect', role: 'ml_engineer' }],
            },
        ],
        roles: [{ id: 'ml_engineer', name: 'ML Engineer', mission: 'Evaluate models', tools: [] }],
    });
    assert.equal(customReg.packForWorkflow('ml.train-eval')?.id, 'python-ml');
    assert.equal(customReg.rolesForPack('python-ml').length, 1);
});

test('Phase 4: Generic pack repo.issue-fix@1 runs on a non-LLVM Node.js repo', async () => {
    await withTempDir(async (dir) => {
        const repoDir = path.join(dir, 'repo');
        mkdirSync(repoDir);
        initDummyNodeRepo(repoDir);

        const store = new JsonStore(path.join(dir, 'store'));
        const registry = new WorkflowRegistry();
        const service = new PlatformService(store, registry);

        const wf = registry.get('repo.issue-fix', 1);
        assert.equal(wf.pack_id, 'generic');
        assert.equal(wf.verifier_profile, 'node-npm');

        const item = await service.createWorkItem({
            title: 'Fix math utility edge case',
            description: 'Ensure add handles negative values properly',
            pack_id: 'generic',
            workspace_path: repoDir,
            repo_config: { base_branch: 'main', verifier_profile: 'node-npm' },
            created_by: 'tester',
        });
        assert.equal(item.pack_id, 'generic');

        const { run } = await service.startRun(item.id, 'repo.issue-fix', 1, {
            executor: 'dsh',
            verifier_profile: 'node-npm',
        });
        assert.equal(run.pack_id, 'generic');
        assert.equal(run.verifier_profile, 'node-npm');

        const runner = new WorkflowRunner(
            service,
            {
                runTask: async ({ task }) => {
                    if (task.task_type === 'analysis') {
                        return {
                            status: 'succeeded',
                            summary: 'Root cause located in index.js',
                        };
                    }
                    if (task.task_type === 'implementation') {
                        const ver = await runVerifierProfile(
                            new VerifierRegistry().get('node-npm'),
                            { path: repoDir, step: 'test' },
                        );
                        return {
                            status: 'succeeded',
                            summary: 'Implemented fix and verified with node-npm',
                            build_gate: ver,
                        };
                    }
                    if (task.task_type === 'independent_review') {
                        return {
                            status: 'succeeded',
                            summary: 'Clean minimal diff',
                            findings: [],
                        };
                    }
                    return { status: 'succeeded', summary: 'Delivered patchset' };
                },
            },
            {
                withWorkspace: async (_item, _task, _patch, use) =>
                    use({
                        capture: () => ({
                            base_commit_sha: 'abc1234',
                            head_commit_sha: 'def5678',
                            branch: 'ai/generic-fix',
                            diff: 'diff --git a/index.js b/index.js\n+export const ok = true;\n',
                            changed_files: ['index.js'],
                            insertions: 1,
                            deletions: 0,
                        }),
                    }),
                deliver: async () => ({
                    output: { status: 'succeeded', summary: 'Delivered MR via Outbox' },
                }),
            },
        );

        await runner.drain(run.id);
        const detail = await service.getRun(run.id);
        assert.equal(detail.status, 'waiting_human');
        const maintainerTask = detail.tasks.find((t) => t.task_type === 'human_checkpoint');
        assert.equal(maintainerTask.status, 'waiting_human');

        const itemDetail = await service.getWorkItem(item.id);
        assert.equal(itemDetail.patchsets.length, 1);
        const patch = await service.patchsetDetail(itemDetail.patchsets[0].id);
        assert.equal(patch.gate.checks_passed, true);
        assert.equal(patch.gate.reviewed, true);
        assert.equal(patch.gate.approved, false);

        await service.approval(
            {
                subject_type: 'patchset',
                subject_id: patch.id,
                subject_version: patch.diff_sha256,
                decision: 'approved',
                reason: 'Verified generic Node.js patch',
            },
            { id: 'maintainer-1', role: 'maintainer' },
        );

        await service.completeHumanTask(maintainerTask.id, 'succeeded', 'Approved and released', {
            operator: { id: 'maintainer-1', role: 'maintainer' },
        });
        const finalRun = await service.getRun(run.id);
        assert.equal(finalRun.status, 'succeeded');
    });
});

test('Phase 2: ExecutorRegistry registers dsh (active) and pi/codex (standby) + custom adapters', async () => {
    const registry = createDefaultExecutorRegistry();
    const list = registry.list();
    assert.equal(list.find((e) => e.id === 'dsh')?.status, 'active');
    assert.equal(list.find((e) => e.id === 'pi')?.status, 'standby');
    assert.equal(list.find((e) => e.id === 'codex')?.status, 'standby');

    await assert.rejects(
        () => registry.get('pi').execute({ prompt: 'hi' }),
        (err) => err.code === 'EXECUTOR_UNAVAILABLE',
    );

    const custom = new ExecutorRegistry();
    custom.register({
        id: 'mock-exec',
        name: 'Mock Executor',
        status: 'active',
        async execute(req) {
            return {
                status: 'succeeded',
                output: { echoed: req.prompt },
                usage: { input_tokens: 10, output_tokens: 5 },
            };
        },
        healthCheck() {
            return { ok: true, executor: 'mock-exec' };
        },
    });
    const out = await custom.get('mock-exec').execute({ prompt: 'hello' });
    assert.equal(out.status, 'succeeded');
    assert.equal(out.output.echoed, 'hello');
});

test('Phase 2: ModelRouter & BudgetGuard route models and trip hard circuit breakers', () => {
    const router = new ModelRouter();
    const fast = router.route({ taskType: 'triage' });
    const strong = router.route({ taskType: 'implementation' });
    assert.equal(fast.tier, 'fast');
    assert.equal(strong.tier, 'strong');
    assert.notEqual(fast.model, strong.model);

    const override = router.route({ explicitRoute: 'custom-model-v2' });
    assert.equal(override.model, 'custom-model-v2');

    const guard = new BudgetGuard({ router });
    guard.configure('run_budget_1', {
        max_tokens: 1000,
        max_cost_usd: 1.0,
        warning_ratio: 0.7,
    });
    const first = guard.recordUsage('run_budget_1', {
        model: 'deepseek-chat',
        usage: { input_tokens: 500, output_tokens: 250 },
    });
    assert.equal(first.tripped, false);
    assert.equal(first.warning, true);

    const second = guard.recordUsage('run_budget_1', {
        model: 'deepseek-chat',
        usage: { input_tokens: 400, output_tokens: 100 },
    });
    assert.equal(second.tripped, true);
    assert.equal(guard.check('run_budget_1').allowed, false);
});

test('Phase 2: StuckDetector detects repeated errors and escalates steer -> abort -> escalate_human', () => {
    const detector = new StuckDetector({ repeatedErrorThreshold: 2 });
    const makeErrEvent = () =>
        makeExecutionEvent({
            type: 'tool.result',
            runId: 'run_stuck',
            taskId: 'task_1',
            attemptId: 'att_1',
            childSessionId: 'sub_1',
            payload: { ok: false, error: 'ENOENT: missing foo.js' },
        });

    assert.equal(detector.observe(makeErrEvent()), null);
    const alert1 = detector.observe(makeErrEvent());
    assert.equal(alert1.kind, 'repeated_error');
    assert.equal(alert1.action, 'steer');

    const alert2 = detector.observe(makeErrEvent());
    assert.equal(alert2.action, 'abort_attempt');

    const alert3 = detector.observe(makeErrEvent());
    assert.equal(alert3.action, 'escalate_human');
});

test('Phase 2: SubagentManager supports Fan-out/Fan-in, pause/resume, steering, and cascading cancel', async () => {
    const executors = new ExecutorRegistry();
    executors.register({
        id: 'mock',
        name: 'Mock',
        status: 'active',
        async execute(req) {
            if (req.prompt.includes('slow')) {
                await new Promise((resolve, reject) => {
                    const timer = setTimeout(resolve, 2000);
                    req.signal?.addEventListener('abort', () => {
                        clearTimeout(timer);
                        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
                    });
                });
            }
            return {
                ok: true,
                text: JSON.stringify({ role: req.role, ok: true }),
                usage: { input_tokens: 100, output_tokens: 50 },
            };
        },
        healthCheck: () => ({ ok: true }),
    });

    const mgr = new SubagentManager({ executors });
    const handles = [
        mgr.spawn({
            runId: 'run_fan',
            taskId: 'task_rev',
            attemptId: 'att_1',
            parentSessionId: 'parent_1',
            executor: 'mock',
            role: 'independent_reviewer',
            prompt: 'review logic',
        }),
        mgr.spawn({
            runId: 'run_fan',
            taskId: 'task_rev',
            attemptId: 'att_1',
            parentSessionId: 'parent_1',
            executor: 'mock',
            role: 'security_reviewer',
            prompt: 'review security',
        }),
    ];
    const fanIn = await mgr.awaitAll(handles);
    assert.equal(fanIn.ok, true);
    assert.equal(fanIn.results.length, 2);
    assert.equal(fanIn.succeeded.length, 2);

    const tree = mgr.getTree({ runId: 'run_fan' });
    assert.ok(tree.length >= 1);

    const slow = mgr.spawn({
        runId: 'run_cancel',
        taskId: 'task_slow',
        executor: 'mock',
        role: 'software_engineer',
        prompt: 'slow work',
    });
    const paused = mgr.pause(slow.id);
    assert.deepEqual(paused.paused, [slow.id]);
    const steered = mgr.injectSteering(slow.id, 'Narrow your changes');
    assert.ok(steered);
    const resumed = mgr.resume(slow.id);
    assert.deepEqual(resumed.resumed, [slow.id]);
    mgr.cancel(slow.id, 'test_cancel');
    const cancelledOutcome = await slow.promise;
    assert.equal(cancelledOutcome.stopReason, 'cancelled');
});

test('Phase 3: WorkspaceProvider validates LocalGitWorktreeWorkspace & DockerWorkspace contracts', () => {
    const local = new LocalGitWorktreeWorkspace({ mainCheckout: '/tmp/repo' });
    assert.equal(validateWorkspaceProvider(local), local);
    const docker = new DockerWorkspace({ image: 'node:22-slim' });
    assert.equal(validateWorkspaceProvider(docker), docker);
    assert.throws(() => docker.provision(), /DockerWorkspace/);
});

test('Phase 3: VerifierProfile executes node-npm verification against an isolated repo', async () => {
    await withTempDir(async (dir) => {
        initDummyNodeRepo(dir);
        const reg = new VerifierRegistry();
        const profile = reg.get('node-npm');
        assert.ok(profile);
        const res = await runVerifierProfile(profile, { path: dir, step: 'test' });
        assert.equal(res.status, 'passed');
        assert.equal(res.exit_code, 0);
        assert.equal(res.check_type, 'node-test');
        assert.ok(res.environment_fingerprint);
    });
});

test('Phase 3: TaskTracker & TaskTrackerTool track subtask progress and emit events', async () => {
    const events = [];
    const tracker = new TaskTracker({ onEvent: (e) => events.push(e) });
    const tool = createTaskTrackerTool(tracker, {
        scopeId: 'task_demo',
        runId: 'run_demo',
        taskId: 'task_demo',
    });
    await tool.execute({
        action: 'plan',
        steps: [
            { id: 's1', title: 'Reproduce bug', status: 'in_progress' },
            { id: 's2', title: 'Fix & test', status: 'pending' },
        ],
    });
    await tool.execute({ action: 'update', step_id: 's1', status: 'completed', notes: 'Reproduced' });
    const summary = tracker.summary('task_demo');
    assert.equal(summary.total, 2);
    assert.equal(summary.completed, 1);
    assert.equal(summary.progress_pct, 50);
    assert.equal(events.length, 2);
});

test('Phase 3: SkillRegistry parses SKILL.md, discovers repo .agents/skills/, and matches context', () => {
    const parsed = parseSkillMarkdown(
        `---\nname: sample-skill\ndescription: Demo skill\nroles: [software_engineer]\nkeywords: [cache, race]\n---\n\nAlways check locks.`,
        { filePath: '/tmp/SKILL.md' },
    );
    assert.equal(parsed.name, 'sample-skill');
    assert.deepEqual(parsed.roles, ['software_engineer']);
    assert.deepEqual(parsed.keywords, ['cache', 'race']);
    assert.match(parsed.content, /Always check locks/);

    const repoSkills = discoverSkillsInDir(process.cwd());
    assert.ok(repoSkills.some((s) => s.name === 'generic-verification-hygiene'));

    const registry = new SkillRegistry({ roots: [process.cwd()] });
    const matched = registry.match({
        role: 'software_engineer',
        packId: 'generic',
        text: 'Please fix this bug and verify tests',
    });
    assert.ok(matched.some((s) => s.name === 'generic-verification-hygiene'));
    assert.ok(matched.find((s) => s.name === 'generic-verification-hygiene').content.length > 20);
});

test('Phase 3: Condenser compresses oversized logs while preserving salient error lines', () => {
    const condenser = new Condenser({
        maxLogLines: 20,
        headLines: 5,
        tailLines: 5,
        maxChars: 4000,
    });
    const lines = [];
    for (let i = 1; i <= 100; i++) {
        lines.push(i === 50 ? 'ERROR: assertion failed in test_cache' : `info: step ${i}`);
    }
    const result = condenser.condenseLog(lines.join('\n'));
    assert.equal(result.condensed, true);
    assert.match(result.text, /ERROR: assertion failed in test_cache/);
    assert.match(result.text, /Condenser omitted/);
});

test('Phase 3: SecurityPolicy & ActionApprovalQueue enforce allow/require_approval/deny + persistent decisions', async () => {
    await withTempDir(async (dir) => {
        const policy = new SecurityPolicy({ workspaceRoot: dir, allowWrite: true });
        assert.equal(
            policy.evaluatePath(path.join(dir, 'src/app.js'), { operation: 'write' }).decision,
            'allow',
        );
        assert.equal(policy.evaluatePath('/etc/passwd', { operation: 'read' }).decision, 'deny');
        assert.equal(
            policy.evaluatePath(path.join(dir, '.env'), { operation: 'read' }).decision,
            'deny',
        );
        assert.equal(policy.evaluateCommand('npm test').decision, 'allow');
        assert.equal(policy.evaluateCommand('rm -rf /').decision, 'deny');
        assert.equal(policy.evaluateCommand('npm install lodash').decision, 'require_approval');

        const store = new JsonStore(path.join(dir, 'store'));
        const queue = new ActionApprovalQueue(store);
        const req = await queue.requestApproval({
            run_id: 'run_sec',
            task_id: 'task_impl',
            tool: 'shell_command',
            action_summary: 'npm install lodash',
            command: 'npm install lodash',
            risk: 'high',
            reason: 'Package installation requires approval',
        });
        assert.equal(req.status, 'pending');
        assert.equal(queue.list({ status: 'pending' }).length, 1);

        const decided = await queue.decide(req.id, {
            decision: 'approved',
            actor: 'maintainer',
            note: 'Dependency vetted',
        });
        assert.equal(decided.status, 'approved');
        assert.equal(queue.list({ status: 'pending' }).length, 0);
    });
});

test('Phase 3: GitHub & GitLab Webhooks verify signatures, deduplicate deliveries, and trigger workflows', async () => {
    await withTempDir(async (dir) => {
        const store = new JsonStore(path.join(dir, 'store'));
        const registry = new WorkflowRegistry();
        const service = new PlatformService(store, registry);

        const secret = 'test-webhook-secret';
        const payload = {
            action: 'opened',
            repository: { full_name: 'acme/service' },
            issue: {
                number: 42,
                title: 'Fix flaky worker queue',
                body: 'Queue stalls under load',
                labels: [{ name: 'ai-fix' }],
                html_url: 'https://github.com/acme/service/issues/42',
            },
        };
        const rawBody = JSON.stringify(payload);
        const sig = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');

        assert.equal(verifyGitHubSignature(rawBody, sig, secret).ok, true);
        assert.equal(verifyGitHubSignature(rawBody, 'sha256=bad', secret).ok, false);
        assert.equal(verifyGitLabToken('tok123', 'tok123').ok, true);
        assert.equal(verifyGitLabToken('wrong', 'tok123').ok, false);

        await assert.rejects(
            () =>
                handleWebhookEvent({
                    provider: 'github',
                    headers: { 'x-github-event': 'issues', 'x-hub-signature-256': 'sha256=bad' },
                    rawBody,
                    payload,
                    store,
                    service,
                    registry,
                    secret,
                }),
            (err) => err.code === 'FORBIDDEN',
        );

        const first = await handleWebhookEvent({
            provider: 'github',
            headers: {
                'x-github-event': 'issues',
                'x-github-delivery': 'deliv-100',
                'x-hub-signature-256': sig,
            },
            rawBody,
            payload,
            store,
            service,
            registry,
            secret,
        });
        assert.equal(first.status, 'processed');
        assert.ok(first.work_item_id);
        assert.ok(first.run_id);

        const dup = await handleWebhookEvent({
            provider: 'github',
            headers: {
                'x-github-event': 'issues',
                'x-github-delivery': 'deliv-100',
                'x-hub-signature-256': sig,
            },
            rawBody,
            payload,
            store,
            service,
            registry,
            secret,
        });
        assert.equal(dup.duplicate, true);
        assert.equal(dup.work_item_id, first.work_item_id);

        const rules = await updateWebhookRules(store, { auto_start_workflow: false }, 'tester');
        assert.equal(getWebhookRules(store).auto_start_workflow, false);
        assert.equal(rules.auto_start_workflow, false);
        assert.equal(listWebhookDeliveries(store).length, 1);
    });
});

test('Phase 4: Web API exposes packs, executors, verifiers, skills, subagents, action-approvals, webhooks', async () => {
    const call = async (method, urlPath, body) => {
        const chunks = body === undefined ? [] : [Buffer.from(JSON.stringify(body))];
        const req = {
            method,
            url: `/laep/api/${urlPath}`,
            headers: { 'content-type': 'application/json' },
            async *[Symbol.asyncIterator]() {
                for (const c of chunks) yield c;
            },
        };
        const res = {
            status: null,
            json: null,
            writeHead(s) {
                this.status = s;
            },
            end(buf) {
                this.json = buf ? JSON.parse(buf.toString()) : null;
            },
        };
        await laepDispatch(req, res);
        return res;
    };

    const packsRes = await call('GET', 'packs');
    assert.equal(packsRes.status, 200);
    assert.ok(packsRes.json.some((p) => p.id === 'generic'));
    assert.ok(packsRes.json.some((p) => p.id === 'llvm'));

    const execRes = await call('GET', 'executors');
    assert.equal(execRes.status, 200);
    assert.ok(execRes.json.some((e) => e.id === 'dsh' && e.status === 'active'));
    assert.ok(execRes.json.some((e) => e.id === 'pi' && e.status === 'standby'));

    const verRes = await call('GET', 'verifiers');
    assert.equal(verRes.status, 200);
    assert.ok(verRes.json.some((v) => v.id === 'node-npm'));

    const skillsRes = await call('GET', 'skills');
    assert.equal(skillsRes.status, 200);
    assert.ok(skillsRes.json.some((s) => s.name === 'generic-verification-hygiene'));

    const subRes = await call('GET', 'subagents');
    assert.equal(subRes.status, 200);
    assert.ok(Array.isArray(subRes.json.tree));
    assert.ok(Array.isArray(subRes.json.sessions));

    const appRes = await call('GET', 'action-approvals');
    assert.equal(appRes.status, 200);
    assert.ok(Array.isArray(appRes.json));

    const whRulesRes = await call('GET', 'webhooks/rules');
    assert.equal(whRulesRes.status, 200);
    assert.equal(whRulesRes.json.default_pack_id, 'generic');

    const whLogsRes = await call('GET', 'webhooks/logs');
    assert.equal(whLogsRes.status, 200);
    assert.ok(Array.isArray(whLogsRes.json));
});
