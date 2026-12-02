import { makeExecutionEvent } from './executor-contract.js';

export const STUCK_DEFAULTS = Object.freeze({
    repeatedErrorThreshold: 3,
    consecutiveToolFailureThreshold: 4,
    repeatedFileWriteThreshold: 4,
    repeatedToolCallThreshold: 4,
    windowSize: 30,
});

function fingerprint(value) {
    return String(value ?? '')
        .trim()
        .replace(/\b[0-9a-f]{7,40}\b/gi, '<sha>')
        .replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[^\s]*/g, '<ts>')
        .replace(/line \d+/gi, 'line <n>')
        .slice(0, 240);
}

export class StuckDetector {
    #config;
    #history = new Map();
    #alerts = new Map();

    constructor(config = {}) {
        this.#config = { ...STUCK_DEFAULTS, ...config };
    }

    observe(event) {
        if (!event || typeof event !== 'object') return null;
        const key = event.attempt_id ?? event.child_session_id ?? event.run_id ?? 'global';
        const list = this.#history.get(key) ?? [];
        list.push(event);
        if (list.length > this.#config.windowSize) list.shift();
        this.#history.set(key, list);

        const finding =
            this.#detectRepeatedError(list) ??
            this.#detectConsecutiveToolFailures(list) ??
            this.#detectRepeatedFileWrites(list) ??
            this.#detectRepeatedToolCalls(list);

        if (!finding) return null;

        const prevAlerts = this.#alerts.get(key) ?? [];
        const severityLevel = prevAlerts.length;
        // Escalation ladder: first detection -> steer; second -> abort_attempt; third+ -> escalate_human
        const action =
            finding.action ??
            (severityLevel === 0
                ? 'steer'
                : severityLevel === 1
                  ? 'abort_attempt'
                  : 'escalate_human');

        const alert = {
            ...finding,
            action,
            scope_key: key,
            occurrences: prevAlerts.length + 1,
            steering_hint: this.#steeringHint(finding),
            event: makeExecutionEvent({
                type: 'stuck.detected',
                runId: event.run_id ?? null,
                taskId: event.task_id ?? null,
                attemptId: event.attempt_id ?? null,
                parentSessionId: event.parent_session_id ?? null,
                childSessionId: event.child_session_id ?? null,
                executor: event.executor ?? 'dsh',
                role: event.role ?? null,
                payload: {
                    kind: finding.kind,
                    action,
                    reason: finding.reason,
                    evidence: finding.evidence,
                    steering_hint: this.#steeringHint(finding),
                },
            }),
        };
        prevAlerts.push(alert);
        this.#alerts.set(key, prevAlerts);
        return alert;
    }

    #detectRepeatedError(list) {
        const errors = list
            .filter(
                (e) =>
                    (e.type === 'tool.result' && (e.payload?.ok === false || e.payload?.error)) ||
                    e.type === 'subagent.failed',
            )
            .map((e) => fingerprint(e.payload?.error ?? e.payload?.diagnostic ?? 'unknown_error'));
        if (errors.length < this.#config.repeatedErrorThreshold) return null;
        const tail = errors.slice(-this.#config.repeatedErrorThreshold);
        if (tail.every((fp) => fp && fp === tail[0])) {
            return {
                kind: 'repeated_error',
                reason: `Identical error repeated ${tail.length} times consecutively: ${tail[0]}`,
                evidence: { error_fingerprint: tail[0], count: tail.length },
            };
        }
        return null;
    }

    #detectConsecutiveToolFailures(list) {
        const results = list.filter((e) => e.type === 'tool.result');
        if (results.length < this.#config.consecutiveToolFailureThreshold) return null;
        const tail = results.slice(-this.#config.consecutiveToolFailureThreshold);
        if (tail.every((e) => e.payload?.ok === false || Boolean(e.payload?.error))) {
            return {
                kind: 'consecutive_tool_failures',
                reason: `${tail.length} consecutive tool calls failed without recovery.`,
                evidence: {
                    tools: tail.map((e) => e.payload?.tool ?? 'unknown'),
                    count: tail.length,
                },
            };
        }
        return null;
    }

    #detectRepeatedFileWrites(list) {
        const writes = list.filter((e) => e.type === 'file.write');
        if (writes.length < this.#config.repeatedFileWriteThreshold) return null;
        const tail = writes.slice(-this.#config.repeatedFileWriteThreshold);
        const target = tail[0]?.payload?.path;
        if (target && tail.every((e) => e.payload?.path === target)) {
            // Check whether any successful test/verification occurred between these writes
            const firstIdx = list.indexOf(tail[0]);
            const hadProgress = list
                .slice(firstIdx)
                .some((e) => e.type === 'tool.result' && e.payload?.passed === true);
            if (!hadProgress) {
                return {
                    kind: 'oscillating_file_edit',
                    reason: `File "${target}" edited ${tail.length} times consecutively without passing verification.`,
                    evidence: { path: target, edits: tail.length },
                };
            }
        }
        return null;
    }

    #detectRepeatedToolCalls(list) {
        const calls = list.filter((e) => e.type === 'tool.call');
        if (calls.length < this.#config.repeatedToolCallThreshold) return null;
        const tail = calls.slice(-this.#config.repeatedToolCallThreshold);
        const sig = (e) => `${e.payload?.tool ?? ''}:${fingerprint(JSON.stringify(e.payload?.args ?? {}))}`;
        const first = sig(tail[0]);
        if (first && tail.every((e) => sig(e) === first)) {
            return {
                kind: 'no_progress_loop',
                reason: `Identical tool invocation repeated ${tail.length} times: ${tail[0]?.payload?.tool ?? 'unknown'}`,
                evidence: { signature: first, count: tail.length },
            };
        }
        return null;
    }

    #steeringHint(finding) {
        switch (finding.kind) {
            case 'repeated_error':
                return 'You have hit the same error multiple times. Stop repeating the same command; inspect the root cause, check assumptions, or try an alternative approach.';
            case 'oscillating_file_edit':
                return `You have edited ${finding.evidence?.path ?? 'the same file'} repeatedly without passing checks. Re-read the full file and error trace before making another edit.`;
            case 'consecutive_tool_failures':
                return 'Multiple tool calls failed consecutively. Verify paths, arguments, and environment prerequisites before continuing.';
            case 'no_progress_loop':
                return 'You are invoking the exact same tool call repeatedly with no progress. Change strategy or return needs_human with a clear blocker summary.';
            default:
                return 'Execution appears stuck. Re-evaluate your plan or escalate to a human operator.';
        }
    }

    alerts(scopeKey = null) {
        if (scopeKey) return [...(this.#alerts.get(scopeKey) ?? [])];
        return [...this.#alerts.values()].flat();
    }

    clear(scopeKey = null) {
        if (scopeKey) {
            this.#history.delete(scopeKey);
            this.#alerts.delete(scopeKey);
        } else {
            this.#history.clear();
            this.#alerts.clear();
        }
    }
}
