import { randomUUID } from 'node:crypto';
import { emit } from './store.js';

const iso = () => new Date().toISOString();
const id = () => `sch_${randomUUID().replaceAll('-', '')}`;
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

function cronParts(expr) {
    const fields = String(expr ?? '')
        .trim()
        .split(/\s+/);
    if (fields.length !== 5) throw new Error('Cron 必须是 5 段：分 时 日 月 周');
    const ranges = [
        [0, 59],
        [0, 23],
        [1, 31],
        [1, 12],
        [0, 7],
    ];
    return fields.map((field, i) => {
        const values = new Set();
        for (const token of field.split(',')) {
            const [base, stepText] = token.split('/');
            const step = stepText === undefined ? 1 : Number(stepText);
            if (!Number.isInteger(step) || step < 1) throw new Error(`Cron 步长无效：${token}`);
            let start = ranges[i][0],
                end = ranges[i][1];
            if (base !== '*') {
                const m = base.match(/^(\d+)(?:-(\d+))?$/);
                if (!m) throw new Error(`Cron 字段无效：${token}`);
                start = Number(m[1]);
                end = m[2] === undefined ? start : Number(m[2]);
            }
            if (start < ranges[i][0] || end > ranges[i][1] || start > end)
                throw new Error(`Cron 字段越界：${token}`);
            for (let n = start; n <= end; n += step) values.add(i === 4 && n === 7 ? 0 : n);
        }
        return values;
    });
}
function zonedParts(date, timezone) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        minute: 'numeric',
        hour: 'numeric',
        day: 'numeric',
        month: 'numeric',
        weekday: 'short',
        hourCycle: 'h23',
    }).formatToParts(date);
    const v = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    const dow = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 }[v.weekday];
    return [Number(v.minute), Number(v.hour), Number(v.day), Number(v.month), dow];
}
export function nextCronAt(expr, timezone = 'UTC', after = new Date()) {
    const sets = cronParts(expr);
    // Cron is minute-granular. Iterating UTC minutes naturally handles DST gaps/repeats.
    const cursor = new Date(Math.floor(after.getTime() / 60000) * 60000 + 60000);
    for (let i = 0; i < 527040; i++, cursor.setUTCMinutes(cursor.getUTCMinutes() + 1)) {
        const parts = zonedParts(cursor, timezone);
        const dayMatch = sets[2].has(parts[2]),
            weekMatch = sets[4].has(parts[4]);
        const dayOrWeek =
            sets[2].size === 31 || sets[4].size === 7
                ? dayMatch && weekMatch
                : dayMatch || weekMatch;
        if (sets[0].has(parts[0]) && sets[1].has(parts[1]) && dayOrWeek && sets[3].has(parts[3]))
            return cursor.toISOString();
    }
    throw new Error('未来一年内找不到 Cron 执行时间');
}
function nextAt(schedule, from = new Date()) {
    if (schedule.kind === 'interval')
        return new Date(
            from.getTime() + clamp(Number(schedule.interval_minutes), 1, 525600) * 60000,
        ).toISOString();
    return nextCronAt(schedule.cron, schedule.timezone, from);
}

function workspacePath(value) {
    if (value == null) return null;
    if (typeof value !== 'string') throw new Error('scheduled workspace_path must be a string');
    return value.trim() || null;
}

// 去重复盘（2026-12-01 #244525）：模板声明上游引用（如 github-issue:244525）
// 后，调度建单的 dedupe_key/source_ref 派生自上游 issue，手动重触发不再复制工单。
function upstreamRef(value) {
    if (value == null) return null;
    if (typeof value !== 'object' || Array.isArray(value))
        throw new Error('work_item_template.upstream_ref must be an object');
    const system = String(value.system ?? '').trim();
    const refId = String(value.id ?? '').trim();
    if (!system || !refId) throw new Error('upstream_ref requires non-empty system and id');
    const url = value.url == null ? null : String(value.url).trim() || null;
    return { system, id: refId, url };
}

export class PersistentScheduler {
    constructor(
        store,
        {
            dispatch = async () => {
                throw new Error('Scheduler dispatch adapter unavailable');
            },
            latestWorkflowVersion = () => undefined,
            leaseMs = 60_000,
        } = {},
    ) {
        this.store = store;
        this.dispatch = dispatch;
        this.latestWorkflowVersion = latestWorkflowVersion;
        this.leaseMs = leaseMs;
        this.busy = false;
    }
    async list() {
        const s = this.store.read();
        return Object.values(s.schedules ?? {}).sort((a, b) =>
            a.created_at.localeCompare(b.created_at),
        );
    }
    async create(input) {
        if (!String(input.name ?? '').trim()) throw new Error('调度名称不能为空');
        const targetType = input.target_type ?? (input.dsh_task_id ? 'dsh_task' : 'workflow');
        if (targetType === 'dsh_task' && !String(input.dsh_task_id ?? '').trim())
            throw new Error('DSH Schedule Task 目标必须绑定 task ID');
        if (targetType === 'workflow' && !String(input.workflow_id ?? '').trim())
            throw new Error('LAEP Workflow 目标必须选择 workflow_id');
        if (!['dsh_task', 'workflow'].includes(targetType))
            throw new Error('不支持的调度目标类型');
        const timezone = String(input.timezone ?? 'Asia/Shanghai');
        try {
            new Intl.DateTimeFormat('en-US', { timeZone: timezone });
        } catch {
            throw new Error(`无效时区：${timezone}`);
        }
        const kind = input.kind ?? 'interval';
        if (!['interval', 'cron'].includes(kind)) throw new Error('仅支持 interval / cron 调度');
        const workflowVersion =
            targetType === 'workflow'
                ? Number(input.workflow_version ?? this.latestWorkflowVersion(input.workflow_id))
                : null;
        if (
            targetType === 'workflow' &&
            (!Number.isInteger(workflowVersion) || workflowVersion < 1)
        )
            throw new Error('workflow_version 必须是正整数');
        const retryLimit = Number(input.max_retries ?? 2);
        if (!Number.isInteger(retryLimit) || retryLimit < 0 || retryLimit > 10)
            throw new Error('max_retries 必须是 0 到 10 的整数');
        const template = input.work_item_template ?? {};
        const itemKind = template.kind ?? 'bug';
        const itemPriority = template.priority ?? 'P2';
        if (
            ![
                'bug',
                'feature',
                'review',
                'performance',
                'research',
                'ci_failure',
                'docs',
                'tech_debt',
            ].includes(itemKind)
        )
            throw new Error('invalid scheduled WorkItem kind');
        if (!['P0', 'P1', 'P2', 'P3'].includes(itemPriority))
            throw new Error('invalid scheduled WorkItem priority');
        const interval = Number(input.interval_minutes ?? 30);
        if (
            kind === 'interval' &&
            (!Number.isInteger(interval) || interval < 1 || interval > 525600)
        )
            throw new Error('间隔分钟必须是 1 到 525600 的整数');
        if (kind === 'cron') nextCronAt(String(input.cron ?? '').trim(), timezone);
        const schedule = {
            id: id(),
            name: String(input.name).trim(),
            description: String(input.description ?? ''),
            kind,
            interval_minutes: kind === 'interval' ? interval : null,
            cron: kind === 'cron' ? String(input.cron ?? '').trim() : null,
            timezone,
            target_type: targetType,
            dsh_task_id: targetType === 'dsh_task' ? String(input.dsh_task_id).trim() : null,
            workflow_id: targetType === 'workflow' ? String(input.workflow_id).trim() : null,
            workflow_version: workflowVersion,
            work_item_template: {
                title: String(template.title ?? input.name).slice(0, 200),
                kind: itemKind,
                priority: itemPriority,
                description: String(template.description ?? input.description ?? '').slice(
                    0,
                    20000,
                ),
                workspace_path: workspacePath(template.workspace_path),
                upstream_ref: upstreamRef(template.upstream_ref),
            },
            overlap_policy: 'skip',
            misfire_policy: ['skip', 'fire_once'].includes(input.misfire_policy)
                ? input.misfire_policy
                : 'fire_once',
            max_retries: retryLimit,
            retry_attempts: 0,
            retry_at: null,
            retry_execution_key: null,
            enabled: input.enabled !== false,
            created_at: iso(),
            updated_at: iso(),
            next_run_at: null,
            last_run_at: null,
            last_status: 'never',
            last_error: null,
            lease: null,
            run_count: 0,
            run_ids: [],
        };
        if (!['interval', 'cron'].includes(kind)) throw new Error('仅支持 interval / cron 调度');
        schedule.next_run_at = nextAt(schedule);
        return this.store.transaction((s) => {
            s.schedules ??= {};
            s.schedules[schedule.id] = schedule;
            emit(s, 'ScheduleCreated', schedule.id, { name: schedule.name, kind });
            return schedule;
        });
    }
    async update(scheduleId, patch) {
        return this.store.transaction((s) => {
            const x = s.schedules?.[scheduleId];
            if (!x) throw Object.assign(new Error('schedule not found'), { code: 'NOT_FOUND' });
            if (patch.name !== undefined) {
                if (!String(patch.name).trim()) throw new Error('调度名称不能为空');
                x.name = String(patch.name).trim();
            }
            if (patch.description !== undefined) x.description = String(patch.description);
            if (patch.dsh_task_id !== undefined) x.dsh_task_id = String(patch.dsh_task_id).trim();
            if (patch.target_type !== undefined) {
                if (!['dsh_task', 'workflow'].includes(patch.target_type))
                    throw new Error('不支持的调度目标类型');
                x.target_type = patch.target_type;
            }
            if (patch.workflow_id !== undefined) x.workflow_id = String(patch.workflow_id).trim();
            if (patch.workflow_version !== undefined) {
                const n = Number(patch.workflow_version);
                if (!Number.isInteger(n) || n < 1) throw new Error('workflow_version 必须是正整数');
                x.workflow_version = n;
            }
            if (patch.work_item_template !== undefined) {
                const t = patch.work_item_template ?? {};
                const kind = t.kind ?? 'bug',
                    priority = t.priority ?? 'P2';
                if (
                    ![
                        'bug',
                        'feature',
                        'review',
                        'performance',
                        'research',
                        'ci_failure',
                        'docs',
                        'tech_debt',
                    ].includes(kind)
                )
                    throw new Error('invalid scheduled WorkItem kind');
                if (!['P0', 'P1', 'P2', 'P3'].includes(priority))
                    throw new Error('invalid scheduled WorkItem priority');
                x.work_item_template = {
                    title: String(t.title ?? x.name).slice(0, 200),
                    kind,
                    priority,
                    description: String(t.description ?? '').slice(0, 20000),
                    workspace_path:
                        t.workspace_path === undefined
                            ? (x.work_item_template?.workspace_path ?? null)
                            : workspacePath(t.workspace_path),
                    upstream_ref:
                        t.upstream_ref === undefined
                            ? (x.work_item_template?.upstream_ref ?? null)
                            : upstreamRef(t.upstream_ref),
                };
            }
            if (patch.overlap_policy !== undefined) x.overlap_policy = 'skip';
            if (patch.misfire_policy !== undefined) {
                if (!['skip', 'fire_once'].includes(patch.misfire_policy))
                    throw new Error('invalid misfire policy');
                x.misfire_policy = patch.misfire_policy;
            }
            if (patch.max_retries !== undefined) {
                const n = Number(patch.max_retries);
                if (!Number.isInteger(n) || n < 0 || n > 10)
                    throw new Error('max_retries 必须是 0 到 10 的整数');
                x.max_retries = n;
            }
            if (patch.timezone !== undefined) {
                new Intl.DateTimeFormat('en-US', { timeZone: patch.timezone });
                x.timezone = patch.timezone;
            }
            if (patch.kind !== undefined) {
                if (!['interval', 'cron'].includes(patch.kind))
                    throw new Error('仅支持 interval / cron 调度');
                x.kind = patch.kind;
            }
            if (patch.interval_minutes !== undefined) {
                const n = Number(patch.interval_minutes);
                if (!Number.isInteger(n) || n < 1 || n > 525600)
                    throw new Error('间隔分钟必须是 1 到 525600 的整数');
                x.interval_minutes = n;
            }
            if (patch.cron !== undefined) x.cron = String(patch.cron).trim();
            if (patch.enabled !== undefined) x.enabled = Boolean(patch.enabled);
            if (x.target_type === 'workflow' && !x.workflow_id)
                throw new Error('LAEP Workflow 目标必须选择 workflow_id');
            if (x.target_type === 'dsh_task' && !x.dsh_task_id)
                throw new Error('DSH Schedule Task 目标必须绑定 task ID');
            x.next_run_at = x.enabled ? nextAt(x) : null;
            x.updated_at = iso();
            emit(s, 'ScheduleUpdated', x.id, { enabled: x.enabled });
            return x;
        });
    }
    async remove(scheduleId) {
        return this.store.transaction((s) => {
            const x = s.schedules?.[scheduleId];
            if (!x) throw Object.assign(new Error('schedule not found'), { code: 'NOT_FOUND' });
            if (x.lease)
                throw Object.assign(
                    new Error('schedule is currently executing; pause or wait before deleting'),
                    { code: 'CONFLICT' },
                );
            delete s.schedules[scheduleId];
            emit(s, 'ScheduleDeleted', scheduleId, {});
            return { ok: true, id: scheduleId };
        });
    }
    async runNow(scheduleId) {
        const s = this.store.read(),
            x = s.schedules?.[scheduleId];
        if (!x) throw Object.assign(new Error('schedule not found'), { code: 'NOT_FOUND' });
        const result = await this.#execute(scheduleId, true);
        return result;
    }
    async tick(now = new Date()) {
        if (this.busy) return { claimed: 0, skipped: 'scheduler_busy' };
        this.busy = true;
        try {
            const due = Object.values(this.store.read().schedules ?? {}).filter(
                (x) =>
                    x.enabled &&
                    ((x.retry_at && Date.parse(x.retry_at) <= now.getTime()) ||
                        (x.next_run_at && Date.parse(x.next_run_at) <= now.getTime())) &&
                    (!x.lease || Date.parse(x.lease.expires_at) <= now.getTime()),
            );
            const results = [];
            for (const item of due) {
                const lateness = now.getTime() - Date.parse(item.next_run_at ?? now.toISOString());
                const intervalWindow =
                    item.kind === 'interval'
                        ? Math.max(60000, Number(item.interval_minutes ?? 1) * 60000)
                        : 60000;
                if (!item.retry_at && item.misfire_policy === 'skip' && lateness > intervalWindow) {
                    await this.store.transaction((s) => {
                        const x = s.schedules?.[item.id];
                        if (!x || !x.enabled || x.lease) return;
                        x.last_status = 'misfire_skipped';
                        x.last_run_at = iso();
                        x.next_run_at = nextAt(x, now);
                        x.updated_at = iso();
                        emit(s, 'ScheduleMisfireSkipped', x.id, {
                            lateness_ms: lateness,
                            policy: 'skip',
                        });
                    });
                    results.push({
                        schedule_id: item.id,
                        skipped: true,
                        reason: 'misfire_policy_skip',
                    });
                    continue;
                }
                results.push(await this.#execute(item.id, false, now));
            }
            return { claimed: results.filter((x) => !x.skipped).length, results };
        } finally {
            this.busy = false;
        }
    }
    async #execute(scheduleId, manual, now = new Date()) {
        const claim = await this.store.transaction((s) => {
            const x = s.schedules?.[scheduleId];
            if (!x || (!manual && !x.enabled)) return null;
            if (x.lease && Date.parse(x.lease.expires_at) > now.getTime()) return null;
            const leaseId = randomUUID();
            const runId = `srun_${randomUUID().replaceAll('-', '')}`;
            const retry = Boolean(x.retry_at && Date.parse(x.retry_at) <= now.getTime());
            const executionKey =
                x.retry_execution_key ??
                (manual ? `manual:${randomUUID()}` : `scheduled:${x.id}:${x.next_run_at}`);
            x.lease = {
                id: leaseId,
                run_id: runId,
                expires_at: new Date(now.getTime() + this.leaseMs).toISOString(),
            };
            s.schedule_runs ??= {};
            s.schedule_runs[runId] = {
                id: runId,
                schedule_id: x.id,
                status: 'dispatching',
                manual,
                retry,
                execution_key: executionKey,
                scheduled_for: retry ? x.retry_at : x.next_run_at,
                started_at: iso(),
                finished_at: null,
                attempt: (x.retry_attempts ?? 0) + 1,
                error: null,
                result: null,
            };
            const oldRuns = Object.values(s.schedule_runs).sort((a, b) =>
                b.started_at.localeCompare(a.started_at),
            );
            for (const old of oldRuns.slice(2000))
                if (old.status !== 'dispatching') delete s.schedule_runs[old.id];
            x.updated_at = iso();
            return {
                leaseId,
                runId,
                executionKey,
                retry,
                schedule: structuredClone(x),
                taskId: x.dsh_task_id,
                name: x.name,
            };
        });
        if (!claim) return { skipped: true, reason: 'not_claimed' };
        let result, error;
        try {
            result = await this.dispatch({
                id: claim.taskId,
                dsh_task_id: claim.taskId,
                schedule: claim.schedule,
                schedule_id: scheduleId,
                schedule_run_id: claim.runId,
                idempotency_key: `schedule:${scheduleId}:${claim.executionKey}`,
                manual,
            });
            if (result?.ok === false)
                error = String(result.error ?? result.reason ?? 'schedule dispatch rejected').slice(
                    0,
                    500,
                );
        } catch (e) {
            error = String(e?.message ?? e).slice(0, 500);
        }
        await this.store.transaction((s) => {
            const x = s.schedules?.[scheduleId];
            if (!x || x.lease?.id !== claim.leaseId) return;
            x.lease = null;
            x.last_run_at = iso();
            x.last_status = error ? 'failed' : (result?.status ?? 'delivered');
            x.last_error = error ?? null;
            x.run_count = (x.run_count ?? 0) + 1;
            x.run_ids ??= [];
            x.run_ids.push(claim.runId);
            x.run_ids = x.run_ids.slice(-200);
            x.updated_at = iso();
            const sr = s.schedule_runs?.[claim.runId];
            if (sr) {
                sr.status = error ? 'failed' : (result?.status ?? 'delivered');
                sr.finished_at = iso();
                sr.error = error ?? null;
                sr.result = result ?? null;
            }
            if (error && x.enabled && (x.retry_attempts ?? 0) < (x.max_retries ?? 0)) {
                x.retry_attempts = (x.retry_attempts ?? 0) + 1;
                x.retry_execution_key = claim.executionKey;
                x.retry_at = new Date(
                    Date.now() + 1000 * Math.min(3600, 2 ** (x.retry_attempts - 1)),
                ).toISOString();
                x.last_status = 'retry_wait';
            } else if (!error) {
                x.retry_attempts = 0;
                x.retry_at = null;
                x.retry_execution_key = null;
            }
            if (!manual && x.enabled)
                x.next_run_at = nextAt(
                    x,
                    new Date(
                        Math.max(now.getTime(), Date.parse(x.next_run_at ?? now.toISOString())),
                    ),
                );
            else if (manual && x.enabled && !x.next_run_at) x.next_run_at = nextAt(x);
            emit(s, error ? 'ScheduleRunFailed' : 'ScheduleRunDelivered', x.id, {
                manual,
                error,
                task_id: claim.taskId,
                workflow_id: claim.schedule.workflow_id,
                run_id: claim.runId,
            });
        });
        if (error) return { ok: false, error };
        return { ok: true, result };
    }
}
