import { randomUUID } from 'node:crypto';
import { assert, now } from '../domain/model.js';

export const EXECUTION_EVENT_TYPES = Object.freeze([
    'subagent.spawned',
    'subagent.completed',
    'subagent.failed',
    'subagent.cancelled',
    'subagent.paused',
    'subagent.resumed',
    'steering.injected',
    'tool.call',
    'tool.result',
    'file.write',
    'usage.recorded',
    'budget.warning',
    'budget.exceeded',
    'stuck.detected',
    'condenser.applied',
    'task_tracker.updated',
    'security.approval_required',
    'security.denied',
]);

export const TOOL_POLICY_PRESETS = Object.freeze({
    'read-only': {
        id: 'read-only',
        allowWrite: false,
        allowExec: false,
        allowNetwork: false,
        description: 'Strictly read-only repository exploration and code analysis.',
    },
    'workspace-write-no-push': {
        id: 'workspace-write-no-push',
        allowWrite: true,
        allowExec: true,
        allowNetwork: false,
        description: 'Isolated attempt workspace edits and whitelisted verification; no commit or push.',
    },
    'build-test-only': {
        id: 'build-test-only',
        allowWrite: false,
        allowExec: true,
        allowNetwork: false,
        description: 'Execute build and verification commands without modifying source files.',
    },
    'human-only': {
        id: 'human-only',
        allowWrite: false,
        allowExec: false,
        allowNetwork: false,
        description: 'Human checkpoint; no automated agent tool invocation.',
    },
});

export function makeExecutionEvent({
    type,
    runId = null,
    taskId = null,
    attemptId = null,
    parentSessionId = null,
    childSessionId = null,
    executor = 'dsh',
    role = null,
    payload = {},
} = {}) {
    assert(typeof type === 'string' && type.trim(), 'ExecutionEvent type is required');
    return {
        id: `xev_${randomUUID().replaceAll('-', '')}`,
        type,
        timestamp: now(),
        run_id: runId,
        task_id: taskId,
        attempt_id: attemptId,
        parent_session_id: parentSessionId,
        child_session_id: childSessionId,
        executor,
        role,
        payload,
    };
}

export function validateExecutorAdapter(adapter) {
    assert(adapter && typeof adapter === 'object', 'executor adapter must be an object');
    assert(
        typeof adapter.id === 'string' && /^[a-z0-9][a-z0-9._-]*$/.test(adapter.id),
        `invalid executor id: ${adapter?.id}`,
    );
    assert(typeof adapter.name === 'string' && adapter.name.trim(), `executor ${adapter.id} requires a name`);
    assert(typeof adapter.execute === 'function', `executor ${adapter.id} must implement execute(request)`);
    return adapter;
}

export function normalizeExecutorResult(raw, { executor = 'dsh', sessionId = null } = {}) {
    if (!raw || typeof raw !== 'object') {
        return {
            ok: false,
            executor,
            sessionId,
            stopReason: 'invalid_result',
            diagnostic: 'Executor returned an empty or non-object result.',
            observedModel: null,
            usage: null,
        };
    }
    return {
        ok: Boolean(raw.ok),
        executor: raw.executor ?? executor,
        sessionId: raw.sessionId ?? raw.session_id ?? sessionId,
        structured: raw.structured,
        output: raw.output,
        stopReason: raw.stopReason ?? raw.stop_reason ?? (raw.ok ? 'completed' : 'error'),
        diagnostic: raw.diagnostic ?? raw.error ?? null,
        observedModel: raw.observedModel ?? raw.observed_model ?? null,
        usage: raw.usage ?? null,
        toolCalls: Array.isArray(raw.toolCalls) ? raw.toolCalls : [],
        durationMs: typeof raw.durationMs === 'number' ? raw.durationMs : null,
    };
}
