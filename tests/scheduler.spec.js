import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonStore } from '../platform/application/store.js';
import { PersistentScheduler, nextCronAt } from '../platform/application/scheduler.js';

test('cron computes next occurrence in requested timezone', () => {
    const next = nextCronAt('0 9 * * *', 'Asia/Shanghai', new Date('2026-11-30T00:30:00.000Z'));
    assert.equal(next, '2026-11-30T01:00:00.000Z');
});

test('persistent schedule CRUD and manual delivery', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-scheduler-'));
    try {
        const store = new JsonStore(home);
        const calls = [];
        const scheduler = new PersistentScheduler(store, {
            dispatch: async (x) => {
                calls.push(x);
                return { delivered: true };
            },
        });
        const created = await scheduler.create({
            name: 'LLVM Scan',
            kind: 'interval',
            interval_minutes: 30,
            timezone: 'Asia/Shanghai',
            dsh_task_id: 'dsh-task-1',
        });
        assert.equal(created.enabled, true);
        assert.ok(created.next_run_at);
        const delivered = await scheduler.runNow(created.id);
        assert.equal(delivered.ok, true);
        assert.equal(calls.length, 1);
        const updated = await scheduler.update(created.id, { enabled: false });
        assert.equal(updated.enabled, false);
        assert.equal(updated.next_run_at, null);
        assert.deepEqual(await scheduler.remove(created.id), { ok: true, id: created.id });
        assert.equal((await scheduler.list()).length, 0);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('scheduler tick only delivers due enabled schedules once', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-scheduler-'));
    try {
        const store = new JsonStore(home),
            calls = [];
        const scheduler = new PersistentScheduler(store, {
            dispatch: async (x) => {
                calls.push(x);
                return true;
            },
        });
        const x = await scheduler.create({
            name: 'due',
            kind: 'interval',
            interval_minutes: 1,
            timezone: 'UTC',
            dsh_task_id: 'task',
        });
        await store.transaction((s) => {
            s.schedules[x.id].next_run_at = new Date(Date.now() - 1000).toISOString();
        });
        const result = await scheduler.tick();
        assert.equal(result.claimed, 1);
        assert.equal(calls.length, 1);
        assert.equal((await scheduler.tick()).claimed, 0);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('persistent scheduler accepts LAEP workflow targets without a DSH task id', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-scheduler-workflow-'));
    try {
        const store = new JsonStore(home),
            calls = [];
        const scheduler = new PersistentScheduler(store, {
            dispatch: async (x) => {
                calls.push(x);
                return { status: 'queued', run_id: 'run-1' };
            },
        });
        const x = await scheduler.create({
            name: 'Nightly LLVM triage',
            target_type: 'workflow',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 1,
            kind: 'cron',
            cron: '0 2 * * *',
            timezone: 'Asia/Shanghai',
        });
        assert.equal(x.target_type, 'workflow');
        assert.equal(x.dsh_task_id, null);
        const out = await scheduler.runNow(x.id);
        assert.equal(out.ok, true);
        assert.equal(calls[0].schedule.workflow_id, 'llvm.issue-fix');
        assert.ok(calls[0].idempotency_key.includes(x.id));
        const runs = Object.values(store.read().schedule_runs);
        assert.equal(runs.length, 1);
        assert.equal(runs[0].status, 'queued');
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('scheduler records retry intent after dispatch failure', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-scheduler-retry-'));
    try {
        const store = new JsonStore(home);
        const scheduler = new PersistentScheduler(store, {
            dispatch: async () => {
                throw new Error('temporary delivery failure');
            },
        });
        const x = await scheduler.create({
            name: 'Retry me',
            target_type: 'workflow',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 4,
            max_retries: 2,
        });
        const result = await scheduler.runNow(x.id);
        assert.equal(result.ok, false);
        const saved = (await scheduler.list()).find((y) => y.id === x.id);
        assert.equal(saved.last_status, 'retry_wait');
        assert.ok(saved.retry_at);
        assert.equal(saved.retry_attempts, 1);
        assert.equal(Object.values(store.read().schedule_runs)[0].status, 'failed');
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('misfire policy skip advances the next time without dispatching stale work', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-scheduler-misfire-'));
    try {
        const store = new JsonStore(home);
        let calls = 0;
        const scheduler = new PersistentScheduler(store, {
            dispatch: async () => {
                calls++;
                return { status: 'queued' };
            },
        });
        const x = await scheduler.create({
            name: 'Skip stale scan',
            target_type: 'workflow',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 4,
            kind: 'interval',
            interval_minutes: 1,
            misfire_policy: 'skip',
        });
        await store.transaction((s) => {
            s.schedules[x.id].next_run_at = new Date(Date.now() - 5 * 60000).toISOString();
        });
        const result = await scheduler.tick();
        assert.equal(calls, 0);
        assert.equal(result.results[0].skipped, true);
        assert.equal(
            (await scheduler.list()).find((y) => y.id === x.id).last_status,
            'misfire_skipped',
        );
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('workflow schedule templates validate and persist upstream_ref', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-scheduler-upstream-'));
    try {
        const store = new JsonStore(home);
        const scheduler = new PersistentScheduler(store, {
            dispatch: async () => ({ status: 'queued' }),
        });
        const created = await scheduler.create({
            name: 'Upstream scan',
            target_type: 'workflow',
            workflow_id: 'llvm.issue-fix',
            workflow_version: 1,
            kind: 'interval',
            interval_minutes: 30,
            timezone: 'Asia/Shanghai',
            work_item_template: {
                title: 'Upstream triage',
                upstream_ref: {
                    system: 'github-issue',
                    id: '244525',
                    url: 'https://github.com/llvm/llvm-project/issues/244525',
                },
            },
        });
        assert.deepEqual(created.work_item_template.upstream_ref, {
            system: 'github-issue',
            id: '244525',
            url: 'https://github.com/llvm/llvm-project/issues/244525',
        });
        // 缺 id / 缺 system 的形状在 create/update 时即拒绝（去重复盘 2026-12-01）。
        await assert.rejects(
            () =>
                scheduler.update(created.id, {
                    work_item_template: { upstream_ref: { system: 'github-issue' } },
                }),
            /requires non-empty system and id/,
        );
        await assert.rejects(
            () =>
                scheduler.update(created.id, {
                    work_item_template: { upstream_ref: 'github-issue:244525' },
                }),
            /must be an object/,
        );
        // 显式置 null 清空引用。
        const cleared = await scheduler.update(created.id, {
            work_item_template: { upstream_ref: null },
        });
        assert.equal(cleared.work_item_template.upstream_ref, null);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});
