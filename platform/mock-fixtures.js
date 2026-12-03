// Broad, repeatable UI fixture set. Rows are clearly marked as mock and all
// state changes go through JsonStore transactions or the application services.
import { JsonStore, audit, emit, enqueue } from './application/store.js';
import { PlatformService } from './application/service.js';
import { KnowledgeService } from './application/knowledge.js';
import { PersistentScheduler } from './application/scheduler.js';
import { WorkflowRegistry } from './workflows/registry.js';

const MARKER = 'laep-debug-fixtures-v2';
// 同一 LAEP_HOME 重复播种时，旧版本种子留下的运行仍要收敛（Outbox 投递），
// 因此按家族前缀识别调试种子，而不是硬编码某一个版本号。
const isDebugFixtureRun = (run) =>
    /^laep-debug-fixtures-v\d+$/.test(String(run.config_snapshot?.fixture ?? ''));
const sha = (n) => String(n).repeat(40);
const ago = (minutes) => new Date(Date.now() - minutes * 60_000).toISOString();
const future = (minutes) => new Date(Date.now() + minutes * 60_000).toISOString();

// 场景的任务状态按 v3 执行契约的 6 个任务顺序排列：
// triage → implementation → verification → independent_review → delivery → human_checkpoint。
// 数组长度按 v3 形态（6 任务）书写仍兼容 v4（5 任务）：循环以 runTasks 为准、
// 缺省 pending，多余项被忽略。维护者检查点保持收尾。
const scenarios = [
    {
        key: 'queued', kind: 'bug', priority: 'P1', workflow: 'llvm.issue-fix',
        title: '[MOCK][QUEUED] LSX fperm 选择逻辑回归', itemStatus: 'accepted', runStatus: 'queued',
        taskStates: ['pending', 'pending', 'pending', 'pending', 'pending', 'pending'],
        dispatch: 'ready',
    },
    {
        key: 'active', kind: 'performance', priority: 'P2', workflow: 'llvm.issue-fix',
        title: '[MOCK][ACTIVE] LoongArch 向量循环吞吐退化', itemStatus: 'active', runStatus: 'running',
        taskStates: ['succeeded', 'running', 'pending', 'pending', 'pending', 'pending'],
        activeTask: 1, dispatch: 'ready',
    },
    {
        key: 'approval', kind: 'bug', priority: 'P0', workflow: 'llvm.issue-fix',
        title: '[MOCK][APPROVAL] 原子指令序列修复待维护者确认', itemStatus: 'blocked', runStatus: 'waiting_human',
        taskStates: ['succeeded', 'succeeded', 'succeeded', 'succeeded', 'succeeded', 'waiting_human'],
        patch: 'passed-accepted', dispatch: 'ready',
    },
    {
        key: 'failed', kind: 'bug', priority: 'P1', workflow: 'llvm.issue-fix',
        title: '[MOCK][FAILED] 汇编器别名测试失败', itemStatus: 'blocked', runStatus: 'failed',
        taskStates: ['succeeded', 'failed', 'pending', 'pending', 'pending', 'pending'],
        failTask: 1, dispatch: 'ready',
    },
    {
        key: 'paused', kind: 'tech_debt', priority: 'P3', workflow: 'llvm.issue-fix',
        title: '[MOCK][PAUSED] TableGen 描述整理已暂停', itemStatus: 'active', runStatus: 'paused',
        taskStates: ['succeeded', 'pending', 'pending', 'pending', 'pending', 'pending'], dispatch: 'ready',
    },
    {
        key: 'cancelled', kind: 'research', priority: 'P3', workflow: 'llvm.issue-fix',
        title: '[MOCK][CANCELLED] 旧 ABI 兼容性调查已取消', itemStatus: 'cancelled', runStatus: 'cancelled',
        taskStates: ['cancelled', 'cancelled', 'cancelled', 'cancelled', 'cancelled', 'cancelled'], dispatch: 'ready',
    },
    {
        key: 'retry', kind: 'ci_failure', priority: 'P1', workflow: 'llvm.issue-fix',
        title: '[MOCK][RETRY] LoongArch 构建节点间歇性失败，等待重试', itemStatus: 'active', runStatus: 'queued',
        taskStates: ['succeeded', 'pending', 'pending', 'pending', 'pending', 'pending'], retryTask: 1, dispatch: 'ready',
    },
    {
        key: 'review', kind: 'review', priority: 'P1', workflow: 'llvm.patch-review',
        title: '[MOCK][REVIEW] LSX intrinsic 补丁需要修改', itemStatus: 'blocked', runStatus: 'waiting_human',
        taskStates: ['succeeded', 'waiting_human', 'pending'], patch: 'failed-changes-requested', dispatch: 'ready',
    },
];

export async function seedMockFixtures(home) {
    if (!home) throw new Error('mock fixture seeding requires an explicit isolated LAEP home');
    const store = new JsonStore(home);
    const registry = new WorkflowRegistry();
    const service = new PlatformService(store, registry);
    const knowledge = new KnowledgeService(store);
    const scheduler = new PersistentScheduler(store, {
        dispatch: async () => ({ status: 'mock_only' }),
        latestWorkflowVersion: (id) => registry.latestVersion(id),
    });
    const prior = store.read();
    if (prior.mock_fixture_version === MARKER) return summarize(store.read(), true);

    const created = [];
    for (const spec of scenarios) {
        const item = await service.createWorkItem({
            kind: spec.kind,
            title: spec.title,
            priority: spec.priority,
            risk_level: spec.key === 'approval' ? 'high' : 'medium',
            description: `Mock 调试样例 ${spec.key}：包含可用于验证筛选、状态展示和详情时间线的合成数据。无外部来源、无真实凭据。`,
            source_ref: { system: 'mock-suite', id: `fixture-${spec.key}` },
            dedupe_key: `mock-suite:v1:${spec.key}`,
            subsystem_tags: spec.key === 'review' ? ['lsx', 'review'] : ['loongarch', spec.kind],
            target_branches: ['main', 'release/21.x'],
            llvm_revision: `mock-rev-${spec.key}`,
            created_by: 'mock-fixture-seeder',
        });
        const started = await service.startRun(
            item.id,
            spec.workflow,
            // 统一种子到各 pack 的最新版本（llvm.issue-fix 现为 v4：实现角色
            // 自带构建 gate，ADR-004）。种子只摆放任务/补丁集状态，不完成
            // 实现任务，因此 v4 的 gate 绑定不参与种子路径。
            registry.latestVersion(spec.workflow),
            {
            created_by: 'mock-fixture-seeder',
            idempotency_key: `mock-suite:v1:run:${spec.key}`,
            config: { fixture: MARKER, scenario: spec.key },
            model_policy: { provider: 'mock', model: 'scripted-fixture', source: 'fixture' },
            budget: { input_tokens: 12000, output_tokens: 3000, cost_usd: 0, source: 'mock_fixture' },
        });
        created.push({ spec, item, run: started.run, tasks: started.tasks });
    }

    // Work-item-only rows exercise every kind and terminal/filter state without
    // manufacturing fake workflow history for issues that never entered LAEP.
    const standalone = [
        ['new-feature', 'feature', 'P2', 'new', '[MOCK][NEW] 新增 LSX rotate intrinsic'],
        ['new-docs', 'docs', 'P3', 'new', '[MOCK][DOCS] LoongArch ABI 文档待完善'],
        ['done-research', 'research', 'P2', 'done', '[MOCK][DONE] 指令延迟对比研究已归档'],
        ['archived-tech-debt', 'tech_debt', 'P3', 'archived', '[MOCK][ARCHIVED] 旧版指令别名清理'],
        ['feature-review', 'feature', 'P1', 'active', '[MOCK][FEATURE] 向量扩展特性设计'],
        ['performance', 'performance', 'P0', 'blocked', '[MOCK][PERFORMANCE] 调度器吞吐优化受阻'],
    ];
    for (const [key, kind, priority, status, title] of standalone) {
        const item = await service.createWorkItem({
            kind, priority, title,
            description: `Mock-only ${kind} 样例，用于 WorkItem 列表和状态筛选。`,
            source_ref: { system: 'mock-suite', id: `fixture-${key}` },
            dedupe_key: `mock-suite:v1:${key}`,
            created_by: 'mock-fixture-seeder',
        });
        await store.transaction((s) => {
            const row = s.work_items[item.id];
            row.status = status;
            row.updated_at = ago(15 + standalone.findIndex((x) => x[0] === key) * 9);
            emit(s, 'MockWorkItemStatusSeeded', row.id, { status, fixture: MARKER });
        });
    }

    for (const { spec, item, run, tasks } of created) {
        // 幂等：同一运行已有 PatchSet 就复用最新一个，不再重复创建；否则重复
        // 播种会让补丁集、质检与评审记录成倍增长（README 承诺播种幂等）。
        const existingPatch = Object.values(store.read().patchsets ?? {})
            .filter((p) => p.run_id === run.id)
            .sort((a, b) => b.sequence - a.sequence)[0];
        const patch = spec.patch
            ? existingPatch ??
              await service.createPatchSet({
                  work_item_id: item.id,
                  run_id: run.id,
                  base_commit_sha: sha(1),
                  head_commit_sha: sha(spec.key === 'review' ? 4 : 3),
                  branch: `ai/mock-${spec.key}`,
                  snapshot_ref: `mock-snapshot:${spec.key}`,
                  diff: `diff --git a/llvm/test/CodeGen/LoongArch/${spec.key}.ll b/llvm/test/CodeGen/LoongArch/${spec.key}.ll\n+; ${spec.key} fixture patch\n`,
                  changed_files: [{ path: `llvm/test/CodeGen/LoongArch/${spec.key}.ll`, status: 'added' }],
                  insertions: 9,
                  deletions: spec.key === 'review' ? 2 : 0,
                  created_by: 'mock-fixture-seeder',
              })
            : null;
        const patchState = () => store.read();
        const hasCheck = (patchsetId) =>
            Object.values(patchState().quality_checks ?? {}).some((c) => c.patchset_id === patchsetId);
        const hasReview = (patchsetId) =>
            Object.values(patchState().reviews ?? {}).some((r) => r.patchset_id === patchsetId);
        if (patch && spec.patch === 'passed-accepted') {
            if (!hasCheck(patch.id))
                await service.recordQualityCheck(patch.id, {
                    check_type: 'llvm-lit', status: 'passed', exit_code: 0,
                    command: 'mock: ninja -C build check-llvm-codegen-loongarch',
                    environment_fingerprint: 'mock-fixture-linux-x64-ninja',
                    summary: 'Mock verification passed with representative evidence.',
                    evidence: [{ command: 'mock: llvm-lit llvm/test/CodeGen/LoongArch', exit_code: 0, output_sha256: 'a'.repeat(64) }],
                });
            if (!hasReview(patch.id))
                await service.review(patch.id, {
                    kind: 'ai', reviewer_id: 'mock-independent-reviewer', status: 'accepted',
                    summary: 'Patch is focused and includes a regression test.', findings: [],
                });
        }
        if (patch && spec.patch === 'failed-changes-requested') {
            if (!hasCheck(patch.id))
                await service.recordQualityCheck(patch.id, {
                    check_type: 'llvm-lit', status: 'failed', exit_code: 1,
                    command: 'mock: ninja -C build check-llvm-codegen-loongarch',
                    environment_fingerprint: 'mock-fixture-linux-x64-ninja',
                    summary: 'Mock test failure: expected vshuf.b, observed vshuf.h.',
                    evidence: [{ command: 'mock: llvm-lit test/lsx-intrinsic.ll', exit_code: 1, output_sha256: 'b'.repeat(64) }],
                });
            if (!hasReview(patch.id))
                await service.review(patch.id, {
                    kind: 'security', reviewer_id: 'mock-security-reviewer', status: 'changes_requested',
                    summary: 'Please fix an incorrect lane-width assumption before approval.',
                    findings: [{
                        severity: 'high', category: 'correctness',
                        file_path: `llvm/test/CodeGen/LoongArch/${spec.key}.ll`, line_start: 18, line_end: 21,
                        title: 'Lane width expectation is inconsistent',
                        description: 'The test expects a byte shuffle while the implementation emits a halfword shuffle.',
                        evidence: 'Mock fixture: RUN output contains vshuf.h.',
                        suggestion: 'Correct the intrinsic operands and add a narrow-lane regression case.', confidence: 0.96,
                    }],
                });
        }

        await store.transaction((s) => {
            const currentRun = s.workflow_runs[run.id];
            const currentItem = s.work_items[item.id];
            const runTasks = tasks.map((t) => s.tasks[t.id]);
            currentRun.status = spec.runStatus;
            currentRun.started_at = ago(60 + created.indexOf(created.find((x) => x.spec.key === spec.key)) * 7);
            currentRun.finished_at = ['failed', 'cancelled'].includes(spec.runStatus) ? ago(8) : null;
            currentRun.updated_at = ago(2);
            currentRun.dispatch_status = spec.dispatch;
            currentRun.summary = `Mock scenario: ${spec.key}`;
            currentItem.status = spec.itemStatus;
            currentItem.updated_at = ago(3);
            for (let i = 0; i < runTasks.length; i++) {
                const t = runTasks[i];
                const from = t.status;
                // 场景数组短于工作流任务数时兜底为 pending：绝不给 task.status
                // 写入 undefined/null（非法领域状态，界面只能显示"未知"）。
                t.status = spec.taskStates[i] ?? 'pending';
                t.updated_at = ago(4 + i);
                if (t.status === 'succeeded') {
                    t.attempt_count = 1;
                    t.output = { status: 'succeeded', summary: `Mock ${spec.key} ${t.task_type} completed.` };
                    t.session_id = `mock-suite-${spec.key}-${t.task_type}`;
                    s.sessions[t.session_id] = {
                        id: t.session_id, work_item_id: item.id, run_id: run.id, task_id: t.id,
                        agent_role: t.owner_role, started_at: ago(10 + i), created_at: ago(10 + i),
                        updated_at: ago(4 + i), attempt_count: 1, status: 'succeeded', fixture: MARKER,
                    };
                }
                if (t.status === 'running') {
                    t.attempt_count = 1;
                    t.lease_id = `mock-lease-${spec.key}`;
                    t.lease_owner = 'mock-worker';
                    t.lease_expires_at = future(25);
                    t.output = null;
                }
                if (t.status === 'waiting_human') {
                    t.output = { status: 'waiting_human', summary: 'Mock checkpoint awaits maintainer action.' };
                }
                if (t.status === 'failed') {
                    t.attempt_count = 2;
                    t.error = spec.key === 'review' ? 'Mock quality gate failed.' : 'Mock agent task failed after retry budget.';
                    t.output = { status: 'failed', error: t.error, summary: t.error };
                }
                if (t.status === 'cancelled') t.output = { status: 'cancelled', summary: 'Cancelled in mock fixture.' };
                if (spec.retryTask === i) {
                    t.status = 'pending';
                    t.attempt_count = 1;
                    t.error = null;
                    t.last_attempt = { status: 'failed', error: 'Mock transient worker timeout; retry is ready.' };
                    t.output = { status: 'failed', error: 'Mock transient worker timeout.' };
                }
                if (from !== t.status || t.output) {
                    emit(s, 'TaskTransitioned', t.id, {
                        from, to: t.status, attempt_count: t.attempt_count,
                        output: t.output ?? null, error: t.error ?? null,
                        session_id: t.session_id ?? null, fixture: MARKER,
                    });
                }
            }
            if (spec.failTask !== undefined) currentRun.failure_code = 'MOCK_AGENT_FAILURE';
            currentRun.patchset_id = patch?.id ?? null;
            if (patch) {
                for (const t of runTasks) t.patchset_id = patch.id;
                if (spec.patch === 'passed-accepted') {
                    // v4（ADR-004）起 gate 证据载体是 implementation 任务；兼容
                    // 仍带独立 verification 任务的工作流形态。
                    const verificationTask = runTasks.find(
                        (t) => t.task_type === 'verification' || t.task_type === 'implementation',
                    );
                    const check = Object.values(s.quality_checks).find((x) => x.patchset_id === patch.id);
                    if (check && verificationTask) {
                        check.task_id = verificationTask.id;
                        check.head_commit_sha = patch.head_commit_sha;
                        verificationTask.patchset_id = patch.id;
                    }
                }
            }
            audit(s, 'mock-fixture-seeder', 'mock.scenario.seed', 'workflow_run', run.id, {
                scenario: spec.key, run_status: spec.runStatus, patchset_id: patch?.id ?? null,
            });
        });
    }

    const scheduleDefs = [
        { key: 'workflow', name: '[MOCK] 每日回归分诊', target_type: 'workflow', workflow_id: 'llvm.issue-fix', kind: 'cron', cron: '15 9 * * 1-5', timezone: 'Asia/Shanghai', enabled: true, misfire_policy: 'skip', work_item_template: { title: '[MOCK][SCHEDULED] 每日 LoongArch 回归巡检', kind: 'bug', priority: 'P2', description: 'Schedule fixture only; do not dispatch to external agents.' } },
        { key: 'disabled', name: '[MOCK][DISABLED] 发布前检查', target_type: 'workflow', workflow_id: 'llvm.patch-review', kind: 'interval', interval_minutes: 1440, enabled: false, work_item_template: { title: '[MOCK][SCHEDULED] 发布前补丁检查', kind: 'review', priority: 'P1' } },
        { key: 'dsh', name: '[MOCK] LAEP DSH 执行调度', target_type: 'dsh_task', dsh_task_id: 'mock-dsh-task-001', kind: 'interval', interval_minutes: 120, enabled: true },
    ];
    const scheduleRows = [];
    const priorSchedules = store.read().schedules;
    for (const def of scheduleDefs) {
        const old = Object.values(priorSchedules).find((x) => x.name === def.name);
        const row = old ?? await scheduler.create({ description: `Synthetic schedule fixture ${def.key}; never triggers external work during seeding.`, ...def });
        scheduleRows.push({ key: def.key, row });
    }

    const scheduleIds = Object.fromEntries(scheduleRows.map(({ key, row }) => [key, row.id]));
    await store.transaction((s) => {
        const entries = [
            ['lsx-selection-guide', 'LoongArch LSX 选择逻辑调试清单', '调试向量选择逻辑时，先记录 IR、合法化前后 DAG、最终汇编和目标特性。', ['loongarch', 'lsx', 'debug'], 'approved'],
            ['lit-test-guide', 'LLVM lit 回归用例约定', '回归测试应覆盖正向指令选择、边界 lane 行为和目标特性开关；命令与构建目录写入验证证据。', ['llvm', 'lit', 'testing'], 'draft'],
            ['abi-archive', '旧 ABI 兼容性调查记录', '仅供 mock UI 查看历史知识状态。', ['abi', 'archive'], 'archived'],
        ];
        for (const [key, title, content, tags, status] of entries) {
            const old = Object.values(s.knowledge_entries).find((x) => x.dedupe_key === `mock-suite:v1:${key}`);
            if (old) continue;
            const id = `know_mock_${key}`;
            const entry = {
                id, title, content, category: key === 'abi-archive' ? 'architecture' : 'llvm', tags,
                status, source_ref: { system: 'mock-suite', id: `knowledge-${key}` },
                dedupe_key: `mock-suite:v1:${key}`, fingerprint: `${title.toLowerCase()}\n${content}`,
                version: status === 'approved' ? 2 : status === 'archived' ? 2 : 1,
                created_by: 'mock-fixture-seeder', approved_by: status === 'approved' ? 'mock-maintainer' : null,
                approved_at: status === 'approved' ? ago(30) : null, created_at: ago(120), updated_at: ago(25),
            };
            s.knowledge_entries[id] = entry;
            emit(s, 'MockKnowledgeEntrySeeded', id, { status, fixture: MARKER });
            audit(s, 'mock-fixture-seeder', 'mock.knowledge.seed', 'knowledge', id, { status });
        }

        const when = (minutes) => ago(minutes);
        const existingOutbox = new Set(s.outbox.map((x) => x.idempotency_key));
        const addOutbox = (key, kind, status, attempts, error = null) => {
            if (existingOutbox.has(key)) return;
            const row = enqueue(s, kind, `mock:${key}`, { fixture: MARKER, scenario: key }, key);
            row.status = status;
            row.attempts = attempts;
            row.last_error = error;
            row.updated_at = when(2);
            if (status === 'done') row.completed_at = when(20);
            if (status === 'pending') row.next_attempt_at = future(10);
            if (status === 'dead') row.next_attempt_at = when(5);
            if (status === 'processing') row.lease = { id: `mock-lease:${key}`, expires_at: future(5) };
        };
        addOutbox('schedule-retry', 'schedule.dispatch_requested', 'pending', 1, 'Mock transient dispatch error; retry backoff active.');
        addOutbox('notification-dead', 'notification.send_requested', 'dead', 8, 'Mock terminal delivery error after retry budget.');
        for (const run of Object.values(s.workflow_runs)) {
            if (!isDebugFixtureRun(run) || run.dispatch_status !== 'ready') continue;
            const row = s.outbox.find((x) => x.kind === 'workflow.run_requested' && x.payload?.run_id === run.id);
            if (row && row.status !== 'done') {
                row.status = 'done';
                row.lease = null;
                row.last_error = null;
                row.result = { run_id: run.id, status: 'ready_for_mock_execution' };
                row.completed_at = when(30);
                row.updated_at = when(30);
                emit(s, 'OutboxDelivered', row.id, { kind: row.kind, fixture: MARKER });
            }
        }

        for (const [key, scheduleId] of Object.entries(scheduleIds)) {
            const schedule = s.schedules[scheduleId];
            if (key === 'workflow') {
                schedule.last_status = 'retry_wait'; schedule.run_count = 2; schedule.retry_attempts = 1;
                schedule.retry_at = future(4); schedule.last_error = 'Mock dispatch timeout; retry scheduled.';
                const id = 'srun_mock_workflow_retry';
                s.schedule_runs[id] ??= { id, schedule_id: scheduleId, status: 'failed', manual: true, retry: false, execution_key: `mock:${key}:retry`, scheduled_for: when(20), started_at: when(19), finished_at: when(18), attempt: 1, error: schedule.last_error, result: null };
                schedule.run_ids = [id];
            }
        }
        s.analytics_snapshots.push({ id: 'analytics_mock_v1', generated_at: when(10), source: 'mock_fixture', summary: { work_items: 15, runs: 9, quality_pass_rate: 50 } });
        s.mock_fixture_version = MARKER;
        s.automation = { auto_fix_enabled: false };
        emit(s, 'MockFixtureSetSeeded', MARKER, { work_items: 14, scenarios: scenarios.length, schedules: scheduleDefs.length });
        audit(s, 'mock-fixture-seeder', 'mock.fixture_set.seed', 'fixture_set', MARKER, { version: 2 });
    });
    return summarize(store.read(), false);
}

function summarize(state, alreadySeeded) {
    const countBy = (rows, key) => rows.reduce((a, row) => ((a[row[key]] = (a[row[key]] ?? 0) + 1), a), {});
    return {
        already_seeded: alreadySeeded,
        fixture_version: state.mock_fixture_version,
        work_items: Object.keys(state.work_items).length,
        work_items_by_status: countBy(Object.values(state.work_items), 'status'),
        runs: Object.keys(state.workflow_runs).length,
        runs_by_status: countBy(Object.values(state.workflow_runs), 'status'),
        tasks: Object.keys(state.tasks).length,
        patches: Object.keys(state.patchsets).length,
        checks: Object.keys(state.quality_checks ?? {}).length,
        reviews: Object.keys(state.reviews).length,
        approvals: Object.keys(state.approvals).length,
        schedules: Object.keys(state.schedules ?? {}).length,
        schedule_runs: Object.keys(state.schedule_runs ?? {}).length,
        knowledge_entries: Object.keys(state.knowledge_entries ?? {}).length,
        sessions: Object.keys(state.sessions ?? {}).length,
        outbox_by_status: countBy(state.outbox ?? [], 'status'),
        events: state.events.length,
        audit_entries: state.audit_log.length,
    };
}
