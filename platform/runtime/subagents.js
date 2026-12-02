import { randomUUID } from 'node:crypto';
import { now } from '../domain/model.js';
import { makeExecutionEvent, TOOL_POLICY_PRESETS } from './executor-contract.js';
import { createDefaultExecutorRegistry } from './executor-registry.js';
import { BudgetGuard, ModelRouter } from './budget-guard.js';
import { StuckDetector } from './stuck-detector.js';
import { recordExecutionEvent, registerSessionHierarchy } from './session-observability.js';

export class SubagentManager {
    #executors;
    #modelRouter;
    #budgetGuard;
    #stuckDetector;
    #sessions = new Map();
    #events = [];
    #listeners = new Set();

    constructor({
        executors = createDefaultExecutorRegistry(),
        modelRouter = new ModelRouter(),
        budgetGuard = new BudgetGuard({ router: modelRouter }),
        stuckDetector = new StuckDetector(),
    } = {}) {
        this.#executors = executors;
        this.#modelRouter = modelRouter;
        this.#budgetGuard = budgetGuard;
        this.#stuckDetector = stuckDetector;
    }

    get executors() {
        return this.#executors;
    }
    get modelRouter() {
        return this.#modelRouter;
    }
    get budgetGuard() {
        return this.#budgetGuard;
    }
    get stuckDetector() {
        return this.#stuckDetector;
    }

    subscribe(listener) {
        this.#listeners.add(listener);
        return () => this.#listeners.delete(listener);
    }

    #emit(event) {
        this.#events.push(event);
        if (this.#events.length > 10_000) this.#events = this.#events.slice(-10_000);
        recordExecutionEvent(event);
        const stuckAlert = this.#stuckDetector.observe(event);
        if (stuckAlert) {
            this.#events.push(stuckAlert.event);
            recordExecutionEvent(stuckAlert.event);
            const session = event.child_session_id
                ? this.#sessions.get(event.child_session_id)
                : null;
            if (session) {
                session.stuck_alerts.push({
                    kind: stuckAlert.kind,
                    action: stuckAlert.action,
                    reason: stuckAlert.reason,
                    steering_hint: stuckAlert.steering_hint,
                    at: stuckAlert.event.timestamp,
                });
                if (stuckAlert.action === 'steer') {
                    session.steering_queue.push({
                        instruction: stuckAlert.steering_hint,
                        actor: 'stuck-detector',
                        at: stuckAlert.event.timestamp,
                    });
                } else if (stuckAlert.action === 'abort_attempt') {
                    this.cancel(session.id, `StuckDetector abort: ${stuckAlert.reason}`);
                } else if (stuckAlert.action === 'escalate_human') {
                    session.status = 'waiting_human';
                    session.paused = true;
                    session.escalation_reason = stuckAlert.reason;
                }
            }
            for (const fn of this.#listeners) {
                try {
                    fn(stuckAlert.event);
                } catch {}
            }
        }
        for (const fn of this.#listeners) {
            try {
                fn(event);
            } catch {}
        }
        return { event, stuckAlert };
    }

    recordEvent(input) {
        const event = makeExecutionEvent(input);
        return this.#emit(event);
    }

    spawn({
        role,
        prompt,
        skills = [],
        toolPolicy = 'read-only',
        workspacePath = null,
        outputSchema = null,
        parentSessionId = null,
        runId = null,
        taskId = null,
        attemptId = null,
        executor = null,
        modelRoute = null,
        modelPolicy = null,
        budget = null,
        timeoutMs = 55 * 60 * 1000,
        signal = null,
        label = null,
        cwd = null,
        exec = null,
        roleSession = null,
        taskType = null,
        customRunner = null,
    }) {
        const sessionId = `sub_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
        const adapter = this.#executors.resolve(executor);
        const route = this.#modelRouter.route({
            role,
            taskType,
            explicitRoute: modelRoute,
            policy: modelPolicy,
        });
        const policySpec =
            typeof toolPolicy === 'string'
                ? (TOOL_POLICY_PRESETS[toolPolicy] ?? { id: toolPolicy, allowWrite: false })
                : toolPolicy;

        const budgetScope = runId ?? attemptId ?? sessionId;
        if (budget) {
            this.#budgetGuard.configure(budgetScope, budget);
        }
        const preCheck = this.#budgetGuard.check(budgetScope, budget ?? {});

        const controller = new AbortController();
        const signals = [controller.signal];
        if (signal) signals.push(signal);
        if (timeoutMs > 0) signals.push(AbortSignal.timeout(timeoutMs));
        const combinedSignal =
            typeof AbortSignal.any === 'function' ? AbortSignal.any(signals) : controller.signal;

        let resumeResolver = null;
        const record = {
            id: sessionId,
            run_id: runId,
            task_id: taskId,
            attempt_id: attemptId,
            parent_session_id: parentSessionId,
            child_ids: [],
            role,
            task_type: taskType,
            label: label ?? `${role}:${taskType ?? 'subagent'}`,
            executor: adapter.id,
            model_route: route,
            tool_policy: policySpec,
            skills: Array.isArray(skills) ? [...skills] : [],
            workspace_path: workspacePath ?? cwd ?? null,
            status: 'running',
            paused: false,
            steering_queue: [],
            stuck_alerts: [],
            budget_scope: budgetScope,
            budget_tripped: false,
            escalation_reason: null,
            started_at: now(),
            finished_at: null,
            duration_ms: null,
            observed_model: null,
            usage: null,
            estimated_cost_usd: 0,
            error: null,
            result: null,
            _controller: controller,
            _waitIfPaused: async () => {
                if (!record.paused) return;
                await new Promise((resolve) => {
                    resumeResolver = resolve;
                });
            },
            _resolvePause: () => {
                if (resumeResolver) {
                    const fn = resumeResolver;
                    resumeResolver = null;
                    fn();
                }
            },
        };

        this.#sessions.set(sessionId, record);
        if (parentSessionId && this.#sessions.has(parentSessionId)) {
            this.#sessions.get(parentSessionId).child_ids.push(sessionId);
        }
        registerSessionHierarchy({
            sessionId,
            runId,
            taskId,
            attemptId,
            parentSessionId,
            role,
            executor: adapter.id,
            modelRoute: route,
            toolPolicy: policySpec.id ?? 'read-only',
            skills: record.skills,
        });

        this.#emit(
            makeExecutionEvent({
                type: 'subagent.spawned',
                runId,
                taskId,
                attemptId,
                parentSessionId,
                childSessionId: sessionId,
                executor: adapter.id,
                role,
                payload: {
                    label: record.label,
                    model_route: route,
                    tool_policy: policySpec.id ?? 'read-only',
                    skills: record.skills,
                    workspace_path: record.workspace_path,
                },
            }),
        );

        const promise = (async () => {
            if (!preCheck.allowed) {
                record.status = 'failed';
                record.budget_tripped = true;
                record.error = preCheck.reason;
                record.finished_at = now();
                record.duration_ms = 0;
                this.#emit(
                    makeExecutionEvent({
                        type: 'budget.exceeded',
                        runId,
                        taskId,
                        attemptId,
                        parentSessionId,
                        childSessionId: sessionId,
                        executor: adapter.id,
                        role,
                        payload: { reason: preCheck.reason, scope_id: budgetScope },
                    }),
                );
                return {
                    ok: false,
                    sessionId,
                    executor: adapter.id,
                    stopReason: 'budget_exceeded',
                    diagnostic: preCheck.reason,
                    observedModel: null,
                    usage: null,
                };
            }

            await record._waitIfPaused();
            if (combinedSignal.aborted) {
                record.status = 'cancelled';
                record.finished_at = now();
                return {
                    ok: false,
                    sessionId,
                    executor: adapter.id,
                    stopReason: 'cancelled',
                    diagnostic: record.error ?? 'Subagent cancelled before execution',
                    observedModel: null,
                    usage: null,
                };
            }

            const steeringPrefix = record.steering_queue.length
                ? `\n\n[Operator Steering Instructions]\n${record.steering_queue
                      .map((s) => `- (${s.actor}): ${s.instruction}`)
                      .join('\n')}`
                : '';

            const effectivePrompt = `${prompt}${steeringPrefix}`;
            const startedMs = Date.now();
            try {
                const res = await adapter.execute({
                    exec: exec ? { ...exec, signal: combinedSignal } : { signal: combinedSignal },
                    sessionId,
                    label: record.label,
                    role,
                    prompt: effectivePrompt,
                    schema: outputSchema,
                    cwd: workspacePath ?? cwd,
                    modelRoute: route.model,
                    toolPolicy: policySpec,
                    skills: record.skills,
                    roleSession,
                    signal: combinedSignal,
                    customRunner,
                });

                record.finished_at = now();
                record.duration_ms = Date.now() - startedMs;
                record.observed_model = res.observedModel ?? null;
                record.usage = res.usage ?? null;
                if (res.sessionId && res.sessionId !== sessionId) {
                    record.external_session_id = res.sessionId;
                }

                if (res.usage) {
                    const usageCheck = this.#budgetGuard.recordUsage(budgetScope, {
                        usage: res.usage,
                        model: res.observedModel?.model ?? route.model,
                        limits: budget ?? {},
                        runId,
                        taskId,
                        attemptId,
                        childSessionId: sessionId,
                        role,
                        executor: adapter.id,
                    });
                    record.estimated_cost_usd =
                        usageCheck.snapshot?.estimated_cost_usd ?? record.estimated_cost_usd;
                    for (const ev of usageCheck.events) this.#emit(ev);
                    if (usageCheck.tripped) {
                        record.budget_tripped = true;
                        record.status = 'failed';
                        record.error = usageCheck.reason;
                        return {
                            ...res,
                            ok: false,
                            sessionId: res.sessionId ?? sessionId,
                            stopReason: 'budget_exceeded',
                            diagnostic: usageCheck.reason,
                        };
                    }
                }

                if (record.status === 'cancelled') {
                    return {
                        ...res,
                        ok: false,
                        sessionId: res.sessionId ?? sessionId,
                        stopReason: 'cancelled',
                    };
                }

                record.status = res.ok ? 'completed' : 'failed';
                record.result = res;
                record.error = res.ok ? null : (res.diagnostic ?? 'Subagent failed');
                this.#emit(
                    makeExecutionEvent({
                        type: res.ok ? 'subagent.completed' : 'subagent.failed',
                        runId,
                        taskId,
                        attemptId,
                        parentSessionId,
                        childSessionId: sessionId,
                        executor: adapter.id,
                        role,
                        payload: {
                            stop_reason: res.stopReason,
                            duration_ms: record.duration_ms,
                            observed_model: record.observed_model,
                            usage: record.usage,
                            diagnostic: res.ok ? null : record.error,
                        },
                    }),
                );
                return { ...res, sessionId: res.sessionId ?? sessionId, subagentId: sessionId };
            } catch (err) {
                record.finished_at = now();
                record.duration_ms = Date.now() - startedMs;
                const cancelled = combinedSignal.aborted || record.status === 'cancelled';
                record.status = cancelled ? 'cancelled' : 'failed';
                record.error = String(err?.message ?? err);
                this.#emit(
                    makeExecutionEvent({
                        type: cancelled ? 'subagent.cancelled' : 'subagent.failed',
                        runId,
                        taskId,
                        attemptId,
                        parentSessionId,
                        childSessionId: sessionId,
                        executor: adapter.id,
                        role,
                        payload: { error: record.error, duration_ms: record.duration_ms },
                    }),
                );
                return {
                    ok: false,
                    sessionId: err?.sessionId ?? sessionId,
                    subagentId: sessionId,
                    executor: adapter.id,
                    stopReason: cancelled ? 'cancelled' : 'error',
                    diagnostic: record.error,
                    observedModel: null,
                    usage: null,
                };
            }
        })();

        return {
            id: sessionId,
            role,
            executor: adapter.id,
            modelRoute: route,
            promise,
            cancel: (reason) => this.cancel(sessionId, reason),
            pause: () => this.pause(sessionId),
            resume: () => this.resume(sessionId),
            injectSteering: (instruction, meta) => this.injectSteering(sessionId, instruction, meta),
        };
    }

    async awaitAll(handles, { failFast = false } = {}) {
        const list = Array.isArray(handles) ? handles : [];
        if (!failFast) {
            const settled = await Promise.all(list.map((h) => h.promise));
            return {
                ok: settled.every((r) => r?.ok),
                results: settled,
                succeeded: settled.filter((r) => r?.ok),
                failed: settled.filter((r) => !r?.ok),
            };
        }
        const results = [];
        try {
            for (const h of list) {
                const res = await h.promise;
                results.push(res);
                if (!res?.ok) {
                    for (const other of list) {
                        if (other !== h) other.cancel('Sibling subagent failed (failFast)');
                    }
                    break;
                }
            }
        } catch (err) {
            for (const h of list) h.cancel(String(err?.message ?? err));
            throw err;
        }
        return {
            ok: results.length === list.length && results.every((r) => r?.ok),
            results,
            succeeded: results.filter((r) => r?.ok),
            failed: results.filter((r) => !r?.ok),
        };
    }

    cancel(targetId, reason = 'Cancelled by operator') {
        const cancelledIds = [];
        const cancelOne = (id) => {
            const rec = this.#sessions.get(id);
            if (!rec) return;
            if (!['completed', 'failed', 'cancelled'].includes(rec.status)) {
                rec.status = 'cancelled';
                rec.paused = false;
                rec.error = reason;
                rec._resolvePause();
                try {
                    rec._controller.abort(new Error(reason));
                } catch {}
                cancelledIds.push(id);
                this.#emit(
                    makeExecutionEvent({
                        type: 'subagent.cancelled',
                        runId: rec.run_id,
                        taskId: rec.task_id,
                        attemptId: rec.attempt_id,
                        parentSessionId: rec.parent_session_id,
                        childSessionId: rec.id,
                        executor: rec.executor,
                        role: rec.role,
                        payload: { reason },
                    }),
                );
            }
            for (const childId of rec.child_ids) cancelOne(childId);
        };

        if (this.#sessions.has(targetId)) {
            cancelOne(targetId);
        } else {
            // Allow cancelling all subagents for a given run_id or task_id
            for (const rec of this.#sessions.values()) {
                if (rec.run_id === targetId || rec.task_id === targetId) cancelOne(rec.id);
            }
        }
        return { cancelled: cancelledIds };
    }

    pause(targetId, reason = 'Paused by operator') {
        const paused = [];
        for (const rec of this.#resolveTargets(targetId)) {
            if (rec.status === 'running' && !rec.paused) {
                rec.paused = true;
                rec.status = 'paused';
                paused.push(rec.id);
                this.#emit(
                    makeExecutionEvent({
                        type: 'subagent.paused',
                        runId: rec.run_id,
                        taskId: rec.task_id,
                        attemptId: rec.attempt_id,
                        parentSessionId: rec.parent_session_id,
                        childSessionId: rec.id,
                        executor: rec.executor,
                        role: rec.role,
                        payload: { reason },
                    }),
                );
            }
        }
        return { paused };
    }

    resume(targetId) {
        const resumed = [];
        for (const rec of this.#resolveTargets(targetId)) {
            if (rec.paused) {
                rec.paused = false;
                if (rec.status === 'paused' || rec.status === 'waiting_human') rec.status = 'running';
                rec._resolvePause();
                resumed.push(rec.id);
                this.#emit(
                    makeExecutionEvent({
                        type: 'subagent.resumed',
                        runId: rec.run_id,
                        taskId: rec.task_id,
                        attemptId: rec.attempt_id,
                        parentSessionId: rec.parent_session_id,
                        childSessionId: rec.id,
                        executor: rec.executor,
                        role: rec.role,
                        payload: {},
                    }),
                );
            }
        }
        return { resumed };
    }

    injectSteering(targetId, instruction, { actor = 'operator', resumeIfPaused = false } = {}) {
        const text = String(instruction ?? '').trim();
        if (!text) throw new Error('steering instruction is required');
        const targets = this.#resolveTargets(targetId);
        const injected = [];
        for (const rec of targets) {
            const entry = { instruction: text, actor, at: now() };
            rec.steering_queue.push(entry);
            injected.push(rec.id);
            this.#emit(
                makeExecutionEvent({
                    type: 'steering.injected',
                    runId: rec.run_id,
                    taskId: rec.task_id,
                    attemptId: rec.attempt_id,
                    parentSessionId: rec.parent_session_id,
                    childSessionId: rec.id,
                    executor: rec.executor,
                    role: rec.role,
                    payload: entry,
                }),
            );
            if (resumeIfPaused && rec.paused) this.resume(rec.id);
        }
        return { target_id: targetId, injected, instruction: text, actor };
    }

    #resolveTargets(targetId) {
        if (this.#sessions.has(targetId)) return [this.#sessions.get(targetId)];
        return [...this.#sessions.values()].filter(
            (r) =>
                r.run_id === targetId ||
                r.task_id === targetId ||
                r.external_session_id === targetId,
        );
    }

    #serialize(rec) {
        const {
            _controller: _c,
            _waitIfPaused: _w,
            _resolvePause: _r,
            result: _res,
            ...clean
        } = rec;
        return structuredClone(clean);
    }

    listSessions({ runId = null, taskId = null } = {}) {
        return [...this.#sessions.values()]
            .filter((r) => (!runId || r.run_id === runId) && (!taskId || r.task_id === taskId))
            .map((r) => this.#serialize(r));
    }

    getTree({ runId = null } = {}) {
        const rows = this.listSessions({ runId });
        const byId = new Map(rows.map((r) => [r.id, { ...r, children: [] }]));
        const roots = [];
        for (const node of byId.values()) {
            if (node.parent_session_id && byId.has(node.parent_session_id)) {
                byId.get(node.parent_session_id).children.push(node);
            } else {
                roots.push(node);
            }
        }
        return roots;
    }

    getEvents({ runId = null, taskId = null, sessionId = null, limit = 200 } = {}) {
        return this.#events
            .filter(
                (e) =>
                    (!runId || e.run_id === runId) &&
                    (!taskId || e.task_id === taskId) &&
                    (!sessionId ||
                        e.child_session_id === sessionId ||
                        e.parent_session_id === sessionId),
            )
            .slice(-limit);
    }
}
