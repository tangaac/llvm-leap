import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { JsonStore } from '../platform/application/store.js';
import { WorkflowRegistry } from '../platform/workflows/registry.js';
import { PlatformService } from '../platform/application/service.js';
import { WorkflowRunner } from '../platform/application/runner.js';
import { configureLaepHome, getRuntime } from '../platform/runtime.js';

let home, store, registry, service;

// 推进一个 v3 run 直到 publish_mr 就绪（triage→implement→verify→review 全部成功）。
// 直接走 claim/finish，绕过 agent 执行器 —— 证据绑定与 release 契约校验仍在。
async function driveToPublishMr(item, run, tasks) {
    const [triage, impl, verify, review] = tasks;
    let claimed = await service.claimNextTask(run.id);
    assert.equal(claimed.id, triage.id);
    await service.finishTask(claimed.id, claimed.lease_id, 'succeeded', {
        output: {
            status: 'succeeded',
            summary: 'planned',
            implementation_plan: {
                reproduction: 'reproduced',
                suspected_cause: 'cause',
                steps: ['step'],
                proposed_checks: ['check'],
            },
        },
    });
    claimed = await service.claimNextTask(run.id);
    assert.equal(claimed.id, impl.id);
    await service.finishTask(claimed.id, claimed.lease_id, 'succeeded',
        { output: { status: 'succeeded', summary: 'patched' } },
        {
            snapshot: {
                base_commit_sha: 'base123',
                head_commit_sha: 'head456',
                diff: 'diff --git a/a b/a\n+fix',
                changed_files: ['a'],
                branch: 'ai/test-delivery',
                insertions: 1,
                deletions: 0,
            },
        });
    claimed = await service.claimNextTask(run.id);
    assert.equal(claimed.id, verify.id);
    const patch = claimed.patchset;
    await service.finishTask(claimed.id, claimed.lease_id, 'succeeded',
        { output: { status: 'succeeded', summary: 'verified' } },
        {
            check: {
                status: 'passed',
                head_commit_sha: patch.head_commit_sha,
                command: 'ninja check',
                exit_code: 0,
                environment_fingerprint: 'test-env',
                evidence: ['build log'],
                summary: 'passed',
            },
        });
    claimed = await service.claimNextTask(run.id);
    assert.equal(claimed.id, review.id);
    await service.finishTask(claimed.id, claimed.lease_id, 'succeeded',
        { output: { status: 'succeeded', summary: 'reviewed', findings: [] } },
        {
            review: {
                kind: 'ai',
                reviewer_id: 'independent_reviewer',
                status: 'accepted',
                summary: 'clean',
                findings: [],
            },
        });
    return patch;
}

before(() => {
    home = mkdtempSync(path.join(os.tmpdir(), 'laep-delivery-'));
    store = new JsonStore(home);
    registry = new WorkflowRegistry();
    service = new PlatformService(store, registry);
});
after(() => rmSync(home, { recursive: true, force: true }));

test('requestGitlabMr registers one idempotent intent per PatchSet in the outbox', async () => {
    const item = await service.createWorkItem({ title: 'Delivery intent' });
    const { run, tasks } = await service.startRun(item.id, 'llvm.issue-fix', 3);
    const patch = await driveToPublishMr(item, run, tasks);
    const first = await service.requestGitlabMr({
        patchset_id: patch.id,
        task_id: tasks[4].id,
        work_item_id: item.id,
        branch: 'ai/test-delivery',
        title: 'Delivery intent',
        body: 'body',
    });
    assert.equal(first.kind, 'gitlab.create_mr');
    assert.equal(first.status, 'pending');
    assert.equal(first.idempotency_key, `gitlab-mr:${patch.id}`);
    // 重复登记（runner 重试/人工重复触发）复用同一事件。
    const again = await service.requestGitlabMr({ patchset_id: patch.id });
    assert.equal(again.id, first.id);
    // 非 ai/* 分支在登记时即拒绝（ADR-003 护栏，远端写之前）。
    await assert.rejects(
        () =>
            service.requestGitlabMr({
                patchset_id: patch.id,
                branch: 'main',
            }),
        /non-ai branch/,
    );
    globalThis.deliveryItem = item;
    globalThis.deliveryRun = run;
    globalThis.deliveryTasks = tasks;
    globalThis.deliveryPatch = patch;
    globalThis.deliveryEvent = first;
});

test('recordGitlabMrDelivery writes MR info back to the work item idempotently', async () => {
    const { work_item } = await service.recordGitlabMrDelivery(globalThis.deliveryEvent.id, {
        iid: 7,
        url: 'https://gitlab.internal/mr/7',
        branch: 'ai/test-delivery',
    });
    assert.equal(work_item.delivery.mr_iid, 7);
    assert.equal(work_item.delivery.mr_url, 'https://gitlab.internal/mr/7');
    assert.equal(work_item.delivery.patchset_id, globalThis.deliveryPatch.id);
    // 幂等：同一事件重复回写不产生第二个版本跳跃。
    const version = work_item.version;
    const again = await service.recordGitlabMrDelivery(globalThis.deliveryEvent.id, {
        iid: 7,
        url: 'https://gitlab.internal/mr/7',
        branch: 'ai/test-delivery',
    });
    assert.equal(again.work_item.version, version);
});

test('publish_mr runner task completes through the wired deliver executor', async () => {
    const run = globalThis.deliveryRun;
    const tasks = globalThis.deliveryTasks;
    const delivered = [];
    const runner = new WorkflowRunner(
        service,
        { runTask: async () => ({ status: 'waiting_human', summary: 'agent task' }) },
        {
            deliver: async ({ task, patch }) => {
                delivered.push({ task: task.id, patch: patch.id });
                await service.requestGitlabMr({ patchset_id: patch.id, task_id: task.id });
                return {
                    output: {
                        status: 'succeeded',
                        summary: 'MR ok',
                        mr_url: 'https://gitlab.internal/mr/7',
                    },
                };
            },
        },
    );
    const result = await runner.advance(run.id);
    assert.deepEqual(delivered.length, 1);
    assert.equal(result.task.id, tasks[4].id);
    assert.equal(result.task.status, 'succeeded');
    // 不带 deliver 执行器时安全降级为 waiting_human。
    const bare = new WorkflowRunner(service, { runTask: async () => ({ status: 'succeeded' }) });
    const item2 = await service.createWorkItem({ title: 'Delivery unconfigured' });
    const run2 = await service.startRun(item2.id, 'llvm.issue-fix', 3);
    await driveToPublishMr(item2, run2.run, run2.tasks);
    const stalled = await bare.advance(run2.run.id);
    assert.equal(stalled.status, 'waiting_human');
    assert.match(stalled.output.summary, /未配置 GitLab 投递器/);
});

test('reconcileGitlabDeliveries completes parked publish_mr tasks after a crash', async () => {
    // 模拟崩溃窗口：事件已 done，但 publish_mr 任务停在 waiting_human。
    const item = await service.createWorkItem({ title: 'Delivery crash recovery' });
    const { run, tasks } = await service.startRun(item.id, 'llvm.issue-fix', 3);
    const patch = await driveToPublishMr(item, run, tasks);
    const event = await service.requestGitlabMr({
        patchset_id: patch.id,
        task_id: tasks[4].id,
        work_item_id: item.id,
        branch: 'ai/test-delivery',
    });
    // publish_mr 现在处于 ready（未 claim）；claim 后把它打到 waiting_human，
    // 再模拟 handler 已投递但落账断档（事件 done + result.mr）。
    const claimed = await service.claimNextTask(run.id);
    assert.equal(claimed.id, tasks[4].id);
    await store.transaction((s) => {
        const t = s.tasks[tasks[4].id];
        t.status = 'waiting_human';
        t.lease_id = null;
    });
    await store.transaction((s) => {
        const row = s.outbox.find((x) => x.id === event.id);
        row.status = 'done';
        row.result = { mr: { iid: 9, url: 'https://gitlab.internal/mr/9', branch: 'ai/test-delivery' } };
    });
    const healed = await service.reconcileGitlabDeliveries();
    assert.ok(healed.healed >= 1);
    const detail = await service.getWorkItem(item.id);
    const publish = detail.tasks.find((t) => t.id === tasks[4].id);
    assert.equal(publish.status, 'succeeded');
    assert.equal(publish.output.mr_url, 'https://gitlab.internal/mr/9');
});

test('gitlabDeliveryList exposes outbox delivery rows as a filtered view', async () => {
    const rows = await service.gitlabDeliveryList({ status: 'done' });
    assert.ok(rows.length >= 1);
    assert.deepEqual(Object.keys(rows[0]).sort(), [
        'attempts',
        'branch',
        'created_at',
        'id',
        'kind',
        'last_error',
        'mr',
        'next_attempt_at',
        'patchset_id',
        'status',
        'task_id',
        'title',
        'updated_at',
        'work_item_id',
    ]);
    const single = service.getGitlabDelivery(rows[0].id);
    assert.equal(single.id, rows[0].id);
    assert.throws(() => service.getGitlabDelivery('ob_missing'), { code: 'NOT_FOUND' });
});

test('createWorkItem converges on one active work item per source_ref', async () => {
    const a = await service.createWorkItem({
        title: 'Upstream 244525 via pipeline sync',
        source_ref: { system: 'github-issue', id: '244525' },
        dedupe_key: 'pipeline-issue:244525',
    });
    const b = await service.createWorkItem({
        title: 'Upstream 244525 via schedule',
        source_ref: { system: 'github-issue', id: '244525', url: 'https://github.com/llvm/llvm-project/issues/244525' },
        dedupe_key: 'upstream-issue:github-issue:244525',
    });
    assert.equal(a.id, b.id);
    // 已取消的工单不再参与收敛（允许重建）。
    await service.cancelWorkItem(a.id, { reason: 'duplicate disposal' });
    const c = await service.createWorkItem({
        title: 'Upstream 244525 recreated',
        source_ref: { system: 'github-issue', id: '244525' },
        dedupe_key: 'another:key',
    });
    assert.notEqual(c.id, a.id);
});

test('cancelWorkItem cascades to active runs and records the canonical pointer', async () => {
    const canonical = await service.createWorkItem({ title: 'Canonical' });
    const dupe = await service.createWorkItem({ title: 'Duplicate' });
    const { run, tasks } = await service.startRun(dupe.id, 'llvm.patch-review', 1);
    const cancelled = await service.cancelWorkItem(dupe.id, {
        reason: 'duplicate of canonical',
        superseded_by: canonical.id,
        operator: 'operator-console',
    });
    assert.equal(cancelled.status, 'cancelled');
    assert.equal(cancelled.superseded_by, canonical.id);
    assert.equal(cancelled.cancel_reason, 'duplicate of canonical');
    const runDetail = await service.getRun(run.id);
    assert.equal(runDetail.status, 'cancelled');
    assert.ok(runDetail.tasks.every((t) => t.status === 'cancelled'));
    // 幂等 + 自引用/未知 canonical 拒绝 + archived 拒绝（用未取消的工单测拒绝分支）。
    const again = await service.cancelWorkItem(dupe.id, {});
    assert.equal(again.status, 'cancelled');
    const third = await service.createWorkItem({ title: 'Third' });
    await assert.rejects(
        () => service.cancelWorkItem(third.id, { superseded_by: third.id }),
        /supersede itself/,
    );
    await assert.rejects(
        () => service.cancelWorkItem(third.id, { superseded_by: 'wi_missing' }),
        { code: 'NOT_FOUND' },
    );
});

test('scheduled dispatch with upstream_ref converges duplicate triggers onto one work item', async () => {
    // 组合根层验证（runtime.dispatchScheduled）：模板声明上游引用后，
    // dedupe_key/source_ref 派生自上游 issue，重触发不再复制工单/运行。
    const rtHome = mkdtempSync(path.join(os.tmpdir(), 'laep-dispatch-'));
    configureLaepHome(rtHome);
    try {
        const rt = getRuntime();
        const schedule = await rt.scheduler.create({
            name: 'Upstream scan',
            target_type: 'workflow',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 1,
            kind: 'interval',
            interval_minutes: 30,
            timezone: 'UTC',
            work_item_template: {
                title: 'Upstream triage',
                workspace_path: '/fake/llvm/worktree-upstream',
                upstream_ref: {
                    system: 'github-issue',
                    id: '999',
                    url: 'https://github.com/llvm/llvm-project/issues/999',
                },
            },
        });
        const first = await rt.scheduler.runNow(schedule.id);
        assert.equal(first.result.status, 'queued');
        const second = await rt.scheduler.runNow(schedule.id);
        assert.equal(second.result.status, 'skipped');
        assert.equal(second.result.reason, 'work_item_has_active_run');
        const items = await rt.service.listWorkItems({ limit: 50 });
        const converged = items.filter((w) => w.source_ref?.id === '999');
        assert.equal(converged.length, 1);
        assert.equal(converged[0].dedupe_key, 'upstream-issue:github-issue:999');
        assert.equal(converged[0].source_ref.system, 'github-issue');
    } finally {
        rmSync(rtHome, { recursive: true, force: true });
    }
});

test('assertBaseReachable rejects a PatchSet base that is ahead of the internal target branch', async () => {
    const { assertBaseReachable } = await import('../platform/integrations/gitlab.js');
    const realFetch = globalThis.fetch;
    // 远端请求已被 fetch 打桩；凭据检查仍会先执行，故注入测试凭据，
    // 使该用例不依赖开发机是否配置了真实 GitLab token（AGENTS §6）。
    const prevToken = process.env.GITLAB_TOKEN;
    process.env.GITLAB_TOKEN = 'test-token';
    try {
        // 非法 sha 直接拒绝（不发任何请求）。
        let fetchCalls = 0;
        globalThis.fetch = async () => {
            fetchCalls += 1;
            throw new Error('must not fetch for invalid sha');
        };
        await assert.rejects(
            () => assertBaseReachable(store, { baseCommitSha: 'not-a-sha', targetBranch: 'main' }),
            /invalid PatchSet base commit/,
        );
        assert.equal(fetchCalls, 0);
        // base 领先内网 main（compare commits 非空）→ 拒绝并给出处置指引。
        globalThis.fetch = async () => ({
            ok: true,
            text: async () =>
                JSON.stringify({ commits: [{ id: 'aaa' }, { id: 'bbb' }], compare_same_ref: false }),
        });
        await assert.rejects(
            () => assertBaseReachable(store, { baseCommitSha: 'a'.repeat(40), targetBranch: 'main' }),
            /not an ancestor.*Sync the internal target branch/s,
        );
        // base 是目标分支祖先（commits 为空）→ 放行。
        globalThis.fetch = async () => ({
            ok: true,
            text: async () => JSON.stringify({ commits: [] }),
        });
        const ok = await assertBaseReachable(store, { baseCommitSha: 'b'.repeat(40), targetBranch: 'main' });
        assert.equal(ok.reachable, true);
    } finally {
        globalThis.fetch = realFetch;
        if (prevToken === undefined) delete process.env.GITLAB_TOKEN;
        else process.env.GITLAB_TOKEN = prevToken;
    }
});

test('requestGitlabMr payload carries base_commit_sha for the delivery guard', async () => {
    const item = await service.createWorkItem({ title: 'Delivery guard payload' });
    const { run, tasks } = await service.startRun(item.id, 'llvm.issue-fix', 3);
    const patch = await driveToPublishMr(item, run, tasks);
    const event = await service.requestGitlabMr({
        patchset_id: patch.id,
        task_id: tasks[4].id,
        work_item_id: item.id,
        branch: 'ai/test-delivery',
    });
    const row = store.read().outbox.find((x) => x.id === event.id);
    assert.equal(row.payload.base_commit_sha, patch.base_commit_sha);
});

test('pushBranch validates branch policy and head commit before any remote contact (BUG-006)', async () => {
    const { pushBranch } = await import('../platform/integrations/gitlab.js');
    // 拒绝非 ai 分支仍生效；显式 head 时必须是合法 commit sha。
    // （推源切换的端到端行为由实机演练验证；此处不触碰远端/凭据。）
    const prevToken = process.env.GITLAB_TOKEN;
    delete process.env.GITLAB_TOKEN; // 未配 token 时先在凭据检查处拒绝，绝不接触远端
    try {
        assert.throws(
            () => pushBranch(store, { worktree: '/tmp', branch: 'main', headCommitSha: 'a'.repeat(40) }),
            /non-ai branch/,
        );
        const prevToken2 = process.env.GITLAB_TOKEN;
        process.env.GITLAB_TOKEN = 'test-token';
        try {
            assert.throws(
                () => pushBranch(store, { worktree: '/tmp', branch: 'ai/x', headCommitSha: 'nothex' }),
                /invalid PatchSet head commit/,
            );
        } finally {
            if (prevToken2 === undefined) delete process.env.GITLAB_TOKEN;
            else process.env.GITLAB_TOKEN = prevToken2;
        }
    } finally {
        if (prevToken === undefined) delete process.env.GITLAB_TOKEN;
        else process.env.GITLAB_TOKEN = prevToken;
    }
});
