import { assert, id } from '../domain/model.js';
import { redactSessionText } from '../runtime/redaction.js';
import { nextCronAt } from '../domain/cron.js';
import { audit, emit } from './store.js';
import { automationLeaseIsLive } from '../domain/automation-lease.js';
import {
    createWorkItemInState,
    issueFromAutomationEvent,
    normalizeIssueRepository,
} from './work-items.js';

const workflowOutcomes = { succeeded: 'completed', failed: 'failed', cancelled: 'cancelled' };
const terminal = new Set(['completed', 'failed', 'cancelled']);
const defaultLeaseMs = 30000;
const defaultTimeoutSeconds = 3600;
const maxRecoveries = 3;
const iso = (time = Date.now()) => new Date(time).toISOString();
const rows = (record) => Object.values(record);
const text = (value, field, maximum = 160) => {
    assert(
        typeof value === 'string' && value.trim().length > 0 && value.length <= maximum,
        `Invalid ${field}`,
        'VALIDATION_ERROR',
    );
    return value.trim();
};

function normalizeTrigger(input, time) {
    assert(input && ['manual', 'cron', 'event'].includes(input.type), 'Invalid trigger type');
    if (input.type === 'manual') return { type: 'manual' };
    if (input.type === 'cron') {
        const schedule = text(input.schedule, 'cron expression');
        const timezone = text(input.timezone ?? 'UTC', 'timezone');
        nextCronAt(schedule, timezone, new Date(time));
        return { type: 'cron', schedule, timezone };
    }
    assert(['github', 'gitlab'].includes(input.source), 'Invalid event source');
    const on = text(input.on, 'event name');
    assert(/^[a-zA-Z0-9_.-]+\*?$|^\*$/.test(on), 'Use an event name or a trailing wildcard');
    const equals = input.equals ?? {};
    assert(
        equals &&
            typeof equals === 'object' &&
            !Array.isArray(equals) &&
            Object.keys(equals).length <= 20 &&
            Object.entries(equals).every(
                ([key, value]) =>
                    /^[\w-]+(\.[\w-]+)*$/.test(key) &&
                    (value === null || ['boolean', 'number', 'string'].includes(typeof value)),
            ),
        'Invalid event field filters',
    );
    return { type: 'event', source: input.source, on, equals };
}

function matches(trigger, source, name, payload) {
    if (trigger.type !== 'event' || trigger.source !== source) return false;
    const nameMatches = trigger.on.endsWith('*')
        ? name.startsWith(trigger.on.slice(0, -1))
        : name === trigger.on;
    return (
        nameMatches &&
        Object.entries(trigger.equals).every(
            ([path, expected]) =>
                path
                    .split('.')
                    .reduce(
                        (value, key) =>
                            value != null && Object.hasOwn(value, key) ? value[key] : undefined,
                        payload,
                    ) === expected,
        )
    );
}

function nextFire(trigger, now) {
    return trigger.type === 'cron'
        ? nextCronAt(trigger.schedule, trigger.timezone, new Date(now))
        : null;
}

function queue(state, automation, trigger, now, { key = null, item = null } = {}) {
    const existing =
        key == null
            ? null
            : rows(state.automation_runs).find(
                  (run) => run.automation_id === automation.id && run.trigger_key === key,
              );
    if (existing) {
        assert(
            !item || existing.action.work_item_id === item.id,
            'Idempotency key already used for a different work item',
            'CONFLICT',
        );
        return existing;
    }
    const action = structuredClone(automation.action);
    if (item) {
        delete action.work_item;
        action.work_item_id = item.id;
    }
    const run = {
        id: id('arun'),
        automation_id: automation.id,
        definition_revision: automation.revision,
        action,
        ...(item ? { issue: item.source_ref } : {}),
        timeout_seconds: automation.timeout_seconds ?? defaultTimeoutSeconds,
        recovery_count: 0,
        recovery_streak: 0,
        trigger,
        trigger_key: key,
        status: 'pending',
        workflow_run_id: null,
        created_at: iso(now),
        updated_at: iso(now),
        lease: null,
    };
    state.automation_runs[run.id] = run;
    emit(state, 'AutomationRunQueued', run.id, { automation_id: automation.id, trigger });
    return run;
}

export class AutomationService {
    constructor(store, { workflows, scripts, clock = Date.now, leaseMs = defaultLeaseMs }) {
        this.store = store;
        this.workflows = workflows;
        this.scripts = scripts;
        this.clock = clock;
        this.leaseMs = leaseMs;
    }

    list() {
        return rows(this.store.read().automation_definitions);
    }

    get(automationId) {
        const definitions = this.store.read().automation_definitions;
        assert(Object.hasOwn(definitions, automationId), 'Automation not found', 'NOT_FOUND');
        return definitions[automationId];
    }

    listRuns(automationId = null) {
        return rows(this.store.read().automation_runs)
            .filter((run) => !automationId || run.automation_id === automationId)
            .reverse()
            .slice(0, 100);
    }

    #action(state, input, trigger) {
        assert(
            input && ['workflow', 'agent', 'script'].includes(input.type),
            'Invalid action type',
        );
        if (input.type === 'script') {
            assert(this.scripts.has(input.script), 'Unknown registered script');
            return { type: 'script', script: input.script };
        }
        let target;
        if (input.work_item != null) {
            assert(
                trigger.type === 'event' &&
                    input.work_item.type === 'event_issue' &&
                    input.work_item_id == null,
                'An event issue target requires an event trigger and no fixed work item',
            );
            const repository = normalizeIssueRepository(trigger.source, input.work_item.repository);
            assert(
                repository,
                'An event issue target requires a repository such as llvm/llvm-project',
            );
            target = { work_item: { type: 'event_issue', repository } };
        } else {
            const work_item_id = text(input.work_item_id, 'work item id');
            assert(
                Object.hasOwn(state.work_items, work_item_id),
                'Work item not found',
                'NOT_FOUND',
            );
            target = { work_item_id };
        }
        if (input.type === 'agent') {
            const profile = this.workflows.packs.agentProfile(input.agent_profile);
            assert(
                profile?.task_type === 'triage' &&
                    profile.policy === 'read-only' &&
                    profile.toolGuard,
                'Agent actions require a guarded read-only triage profile',
            );
            return {
                type: 'agent',
                ...target,
                agent_profile: profile.id,
                instructions: text(input.instructions, 'agent instructions', 16000),
            };
        }
        const workflow_id = text(input.workflow_id, 'workflow id');
        const workflow_version =
            input.workflow_version ?? this.workflows.latestVersion(workflow_id);
        const recipe = this.workflows.get(workflow_id, workflow_version);
        assert(
            recipe.tasks.every(
                (task) =>
                    ['verification', 'delivery', 'human_checkpoint'].includes(task.type) ||
                    this.workflows.packs.agentProfile(task.agent_profile)?.toolGuard,
            ),
            'Automation recipes require a guarded profile for each agent task',
        );
        return { type: 'workflow', workflow_id, workflow_version, ...target };
    }

    async save(input, { automationId = null, actor = 'operator', now = this.clock() } = {}) {
        return this.store.transaction((state) => {
            const previous =
                automationId && Object.hasOwn(state.automation_definitions, automationId)
                    ? state.automation_definitions[automationId]
                    : null;
            if (automationId) assert(previous, 'Automation not found', 'NOT_FOUND');
            const trigger =
                input.trigger === undefined && previous
                    ? previous.trigger
                    : normalizeTrigger(input.trigger, now);
            const action =
                input.action === undefined && previous && input.trigger === undefined
                    ? previous.action
                    : this.#action(state, input.action ?? previous?.action, trigger);
            const timeout =
                input.timeout_seconds ?? previous?.timeout_seconds ?? defaultTimeoutSeconds;
            assert(
                Number.isInteger(timeout) && timeout >= 1 && timeout <= 3600,
                'timeout_seconds must be an integer between 1 and 3600',
            );
            const enabled = input.enabled ?? previous?.enabled ?? false;
            assert(typeof enabled === 'boolean', 'enabled must be a boolean');
            const unchangedSchedule =
                previous?.enabled &&
                enabled &&
                JSON.stringify(previous.trigger) === JSON.stringify(trigger);
            const automation = {
                id: previous?.id ?? id('auto'),
                name: text(input.name ?? previous?.name, 'name'),
                trigger,
                action,
                timeout_seconds: timeout,
                enabled,
                revision: (previous?.revision ?? 0) + 1,
                next_fire_at: enabled
                    ? unchangedSchedule
                        ? previous.next_fire_at
                        : nextFire(trigger, now)
                    : null,
                created_at: previous?.created_at ?? iso(now),
                updated_at: iso(now),
            };
            state.automation_definitions[automation.id] = automation;
            audit(
                state,
                actor,
                previous ? 'automation.update' : 'automation.create',
                'automation',
                automation.id,
                { revision: automation.revision },
            );
            return automation;
        });
    }

    async dispatch(automationId, { key = null, workItemId = null, now = this.clock() } = {}) {
        if (key !== null) key = text(key, 'idempotency key', 255);
        return this.store.transaction((state) => {
            assert(
                Object.hasOwn(state.automation_definitions, automationId),
                'Automation not found',
                'NOT_FOUND',
            );
            const automation = state.automation_definitions[automationId];
            let item = null;
            if (automation.action.work_item?.type === 'event_issue') {
                const id = text(workItemId, 'work_item_id for a manual run');
                assert(Object.hasOwn(state.work_items, id), 'Work item not found', 'NOT_FOUND');
                item = state.work_items[id];
            }
            return queue(state, automation, 'manual', now, {
                item,
                key: key === null ? null : `manual:${key}`,
            });
        });
    }

    async ingest({ source, name, deliveryId, payload }, now = this.clock()) {
        assert(['github', 'gitlab'].includes(source), 'Invalid event source');
        name = text(name, 'event name');
        deliveryId = text(deliveryId, 'delivery id', 255);
        const key = `event:${source}:${deliveryId}`;
        return this.store.transaction((state) => {
            if (Object.hasOwn(state.automation_deliveries, key))
                return state.automation_deliveries[key].run_ids.map(
                    (id) => state.automation_runs[id],
                );
            const issue = issueFromAutomationEvent(source, name, payload);
            const runs = [];
            for (const automation of rows(state.automation_definitions)) {
                if (!automation.enabled || !matches(automation.trigger, source, name, payload))
                    continue;
                let item = null;
                const target = automation.action.work_item;
                if (target?.type === 'event_issue') {
                    if (!issue || issue.source_ref.repo !== target.repository) continue;
                    const ref = issue.source_ref;
                    item = createWorkItemInState(state, {
                        ...issue,
                        kind: 'bug',
                        pack_id:
                            automation.action.type === 'workflow'
                                ? this.workflows.packFor(automation.action.workflow_id)?.id
                                : this.workflows.packs.agentProfile(automation.action.agent_profile)
                                      ?.pack_id,
                        dedupe_key: `issue:${ref.system}:${ref.repo}:${ref.id}`,
                        created_by: `automation:${source}`,
                    });
                }
                runs.push(queue(state, automation, name, now, { key, item }));
            }
            state.automation_deliveries[key] = {
                received_at: iso(now),
                run_ids: runs.map((run) => run.id),
            };
            return runs;
        });
    }

    async schedule(now = Date.now()) {
        const due = (automation) =>
            automation.enabled &&
            automation.next_fire_at &&
            Date.parse(automation.next_fire_at) <= now;
        if (!this.list().some(due)) return [];
        return this.store.transaction((state) =>
            rows(state.automation_definitions)
                .filter(due)
                .map((automation) => {
                    const run = queue(state, automation, 'cron', now, {
                        key: `cron:${automation.next_fire_at}`,
                    });
                    automation.next_fire_at = nextFire(automation.trigger, now);
                    return run;
                }),
        );
    }

    async reconcile() {
        const statusOf = (state, run) =>
            workflowOutcomes[state.workflow_runs[run.workflow_run_id]?.status];
        const needsUpdate = (state, run) =>
            run.workflow_run_id &&
            !terminal.has(run.status) &&
            run.status !== 'running' &&
            statusOf(state, run);
        const snapshot = this.store.read();
        if (!rows(snapshot.automation_runs).some((run) => needsUpdate(snapshot, run))) return;
        await this.store.transaction((state) => {
            for (const run of rows(state.automation_runs)) {
                if (!needsUpdate(state, run)) continue;
                run.status = statusOf(state, run);
                run.updated_at = run.finished_at = iso();
                emit(state, 'AutomationRunFinished', run.id, { status: run.status });
            }
        });
    }

    #runnable(state, run, now) {
        if (run.status === 'waiting_human') {
            const workflow = state.workflow_runs[run.workflow_run_id];
            return workflow && ['queued', 'running'].includes(workflow.status);
        }
        return (
            run.status === 'pending' &&
            (!run.next_attempt_at || Date.parse(run.next_attempt_at) <= now)
        );
    }

    hasAgentWork(now = this.clock()) {
        const state = this.store.read();
        const runs = rows(state.automation_runs).filter((run) => run.action.type !== 'script');
        if (runs.some((run) => automationLeaseIsLive(run, now))) return false;
        return runs.some((run) => this.#runnable(state, run, now));
    }

    #complete(state, run, outcome, time) {
        Object.assign(run, outcome, { lease: null, updated_at: iso(time) });
        if (terminal.has(run.status)) {
            run.finished_at = run.updated_at;
            emit(state, 'AutomationRunFinished', run.id, {
                status: run.status,
                error: run.error ?? null,
            });
        }
    }

    #recover(state, run, time, reason) {
        run.recovery_count = (run.recovery_count ?? 0) + 1;
        run.recovery_streak = (run.recovery_streak ?? 0) + 1;
        const workflow = state.workflow_runs[run.workflow_run_id];
        const workflowStatus = workflowOutcomes[workflow?.status];
        if (workflowStatus) {
            this.#complete(state, run, { status: workflowStatus, error: null }, time);
            return;
        }
        const beforeExecution = run.lease?.deadline_at && !run.lease.execution_at;
        const replaySafe =
            beforeExecution ||
            run.action.type !== 'script' ||
            this.scripts.get(run.action.script)?.replaySafe === true;
        // The workflow service has its own per-task retry limits. Always let a linked
        // workflow reach that recovery path, including reconciliation of delivery intents.
        const requeue = replaySafe && (Boolean(workflow) || run.recovery_streak <= maxRecoveries);
        const error = !replaySafe
            ? `${reason}; script outcome unknown, inspect it before re-running`
            : requeue
              ? reason
              : `${reason}; recovery limit reached`;
        this.#complete(
            state,
            run,
            {
                status: requeue ? 'pending' : 'failed',
                error,
                next_attempt_at: requeue
                    ? iso(time + 1000 * 2 ** Math.min(run.recovery_streak - 1, 5))
                    : null,
            },
            time,
        );
        emit(state, 'AutomationRunInterrupted', run.id, { reason, requeued: requeue });
    }

    async #recoverExpired() {
        const expired = (run, time) =>
            run.status === 'running' && !automationLeaseIsLive(run, time);
        if (!rows(this.store.read().automation_runs).some((run) => expired(run, this.clock())))
            return;
        await this.store.transaction((state) => {
            const time = this.clock();
            for (const run of rows(state.automation_runs)) {
                if (!expired(run, time)) continue;
                const timedOut = Date.parse(run.lease?.deadline_at) <= time;
                this.#recover(
                    state,
                    run,
                    time,
                    timedOut ? 'Execution timed out' : 'Worker lease expired',
                );
            }
        });
    }

    async #claim(available) {
        const runnable = (state, run, now) => available(run) && this.#runnable(state, run, now);
        const snapshot = this.store.read();
        if (!rows(snapshot.automation_runs).some((run) => runnable(snapshot, run, this.clock())))
            return null;
        return this.store.transaction((state) => {
            const now = this.clock();
            const runs = rows(state.automation_runs);
            const run = runs.find((candidate) => {
                if (!runnable(state, candidate, now)) return false;
                return !runs.some(
                    (other) =>
                        other.id !== candidate.id &&
                        automationLeaseIsLive(other, now) &&
                        (other.automation_id === candidate.automation_id ||
                            (candidate.action.type !== 'script' && other.action.type !== 'script')),
                );
            });
            if (!run) return null;
            const duration = (run.timeout_seconds ?? defaultTimeoutSeconds) * 1000;
            run.status = 'running';
            run.lease = {
                id: id('lease'),
                expires_at: iso(now + Math.min(duration, this.leaseMs)),
                deadline_at: iso(now + duration),
            };
            run.next_attempt_at = null;
            run.updated_at = iso(now);
            run.started_at ??= iso(now);
            run.dispatch_count = (run.dispatch_count ?? 0) + 1;
            emit(state, 'AutomationRunClaimed', run.id, { dispatch_count: run.dispatch_count });
            return run;
        });
    }

    async #beginExecution(run) {
        return this.store.transaction((state) => {
            const current = state.automation_runs[run.id];
            const time = this.clock();
            if (!automationLeaseIsLive(current, time, run.lease.id)) return false;
            current.lease.execution_at = iso(time);
            return true;
        });
    }

    async #renew(run) {
        return this.store.transaction((state) => {
            const current = state.automation_runs[run.id];
            const time = this.clock();
            if (!automationLeaseIsLive(current, time, run.lease.id)) return false;
            const expires = iso(
                Math.min(time + this.leaseMs, Date.parse(current.lease.deadline_at)),
            );
            current.lease.expires_at = expires;
            current.heartbeat_at = iso(time);
            const task = state.tasks[current.lease.task_id];
            if (task?.status === 'running' && task.automation_claim?.leaseId === run.lease.id)
                task.lease_expires_at = expires;
            return true;
        });
    }

    async tick({ workflow = null, agent = null, scripts = true, now = this.clock(), signal } = {}) {
        await this.#recoverExpired();
        await this.reconcile();
        await this.schedule(now);
        if (signal?.aborted) return null;
        const available = { workflow: Boolean(workflow), agent: Boolean(agent), script: scripts };
        const run = await this.#claim((r) => available[r.action.type]);
        if (!run) return null;

        const leaseControl = new AbortController();
        const timeLimit = AbortSignal.timeout(
            Math.max(1, Date.parse(run.lease.deadline_at) - this.clock()),
        );
        const abort = AbortSignal.any([
            leaseControl.signal,
            timeLimit,
            ...(signal ? [signal] : []),
        ]);
        let renewing = false;
        const heartbeat = setInterval(
            async () => {
                if (renewing || abort.aborted) return;
                renewing = true;
                try {
                    if (!(await this.#renew(run))) leaseControl.abort();
                } catch {
                    // A transient store failure can be retried until the persisted lease expires.
                } finally {
                    renewing = false;
                }
            },
            Math.max(1, Math.floor(this.leaseMs / 3)),
        );
        heartbeat.unref();

        let onAbort;
        let outcome;
        try {
            const cancelled = new Promise((_resolve, reject) => {
                onAbort = () => reject(abort.reason);
                if (abort.aborted) onAbort();
                else abort.addEventListener('abort', onAbort, { once: true });
            });
            outcome = await Promise.race([
                cancelled,
                Promise.resolve().then(async () => {
                    abort.throwIfAborted();
                    if (!(await this.#beginExecution(run))) leaseControl.abort();
                    abort.throwIfAborted();
                    const context = { signal: abort };
                    if (run.action.type === 'workflow') return workflow(run, context);
                    if (run.action.type === 'agent') return agent(run, context);
                    const entry = this.scripts.get(run.action.script);
                    const script = typeof entry === 'function' ? entry : entry?.run;
                    assert(script, 'Registered script is unavailable');
                    return { status: 'completed', result: await script(context) };
                }),
            ]);
            assert(
                ['pending', 'waiting_human', 'completed', 'failed', 'cancelled'].includes(
                    outcome?.status,
                ),
                'Invalid dispatch result',
            );
        } catch (error) {
            outcome = {
                status: 'failed',
                error: redactSessionText(String(error?.message ?? error)).slice(0, 500),
            };
        } finally {
            clearInterval(heartbeat);
            abort.removeEventListener('abort', onAbort);
        }
        return this.store.transaction((state) => {
            const current = state.automation_runs[run.id];
            const time = this.clock();
            if (current.lease?.id !== run.lease.id) return current;
            const timedOut = timeLimit.aborted || Date.parse(current.lease.deadline_at) <= time;
            if (
                abort.aborted ||
                !current.lease.execution_at ||
                !automationLeaseIsLive(current, time, run.lease.id)
            ) {
                this.#recover(
                    state,
                    current,
                    time,
                    timedOut
                        ? 'Execution timed out'
                        : signal?.aborted || !current.lease.execution_at
                          ? 'Dispatch interrupted'
                          : 'Worker lease expired',
                );
            } else {
                this.#complete(
                    state,
                    current,
                    { error: null, recovery_streak: 0, ...outcome },
                    time,
                );
            }
            return current;
        });
    }

    async cancel(runId, actor = 'operator') {
        return this.store.transaction((state) => {
            assert(
                Object.hasOwn(state.automation_runs, runId),
                'Automation Run not found',
                'NOT_FOUND',
            );
            const run = state.automation_runs[runId];
            assert(
                !run.workflow_run_id && run.status === 'pending',
                'Cancel the linked workflow using its run controls',
                'CONFLICT',
            );
            run.status = 'cancelled';
            run.updated_at = run.finished_at = iso();
            audit(state, actor, 'automation.cancel', 'automation_run', runId, {});
            emit(state, 'AutomationRunFinished', runId, { status: run.status });
            return run;
        });
    }
}
