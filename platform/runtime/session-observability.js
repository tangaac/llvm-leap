// 角色子会话观测（AGENTS §5：执行记录按运行/任务/尝试/会话关联，用量与
// 模型注明来源，缺失数据明确标记）。
//
// 通过插件根上下文订阅 DSH 的公共 `agent/created` 事件，支持任意 Domain Pack
// 注册的 preset 前缀（移除 `laep-issue-fix-` 硬编码），同时记录平台级
// ExecutionEvent 与父子会话树索引（run_id -> task_id -> attempt_id ->
// parent_session_id -> child_session_id）。
const observations = new Map();
const presetPrefixes = new Set(['laep-']);
const hierarchyIndex = new Map();
const executionEvents = [];
const MAX_EVENTS = 10_000;

export function registerObservablePresetPrefix(prefix) {
    if (typeof prefix === 'string' && prefix.trim()) {
        presetPrefixes.add(prefix.trim());
    }
}

export function isObservablePreset(preset) {
    if (typeof preset !== 'string' || !preset) return false;
    for (const prefix of presetPrefixes) {
        if (preset.startsWith(prefix)) return true;
    }
    return false;
}

export function registerSessionHierarchy({
    sessionId,
    runId = null,
    taskId = null,
    attemptId = null,
    parentSessionId = null,
    role = null,
    executor = 'dsh',
    modelRoute = null,
    toolPolicy = null,
    skills = [],
} = {}) {
    if (!sessionId) return;
    hierarchyIndex.set(sessionId, {
        session_id: sessionId,
        run_id: runId,
        task_id: taskId,
        attempt_id: attemptId,
        parent_session_id: parentSessionId,
        role,
        executor,
        model_route: modelRoute,
        tool_policy: toolPolicy,
        skills: [...skills],
        registered_at: new Date().toISOString(),
    });
}

export function recordExecutionEvent(event) {
    if (!event) return;
    executionEvents.push(event);
    if (executionEvents.length > MAX_EVENTS) {
        executionEvents.splice(0, executionEvents.length - MAX_EVENTS);
    }
}

export function getExecutionEvents({ runId = null, taskId = null, sessionId = null, limit = 200 } = {}) {
    return executionEvents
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

export function getSessionHierarchyTree({ runId = null } = {}) {
    const rows = [...hierarchyIndex.values()].filter((x) => !runId || x.run_id === runId);
    const byId = new Map(rows.map((r) => [r.session_id, { ...r, children: [] }]));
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

export function installSessionObservability(ctx) {
    ctx.inject(['agentPresets'], (scope) => {
        scope.effect(() => () => observations.clear());
        scope.on('agent/created', ({ agent }) => {
            try {
                const preset = scope.agentPresets.presetForSession(agent.session);
                if (isObservablePreset(preset) || hierarchyIndex.has(agent.session.id)) {
                    observations.set(agent.session.id, { agent, ctx });
                }
            } catch {
                // preset 解析失败时跳过该会话；观测缺失由读取端标记。
            }
        });
    });
}

function observedModelFromSessionEvents(events) {
    for (let i = events.length - 1; i >= 0; i--) {
        const event = events[i];
        if (event?.type !== 'request/header') continue;
        const config = event.data?.header?.config ?? event.data;
        if (config?.model) {
            return {
                model: config.model,
                provider: config.provider ?? null,
                source: 'dsh_provider_response',
            };
        }
    }
    return null;
}

function usageFromProjectionSnapshot(values) {
    const totals = values?.tokenUsage;
    if (!totals || typeof totals !== 'object') return null;
    const input =
        Number(totals.uncachedInputTokens ?? 0) +
        Number(totals.cacheReadTokens ?? 0) +
        Number(totals.cacheWriteTokens ?? 0);
    const output = Number(totals.outputTokens ?? 0);
    if (input === 0 && output === 0) return null;
    return { input_tokens: input, output_tokens: output, source: 'dsh_session_projection' };
}

function toolCallsFromSessionEvents(events) {
    if (!Array.isArray(events)) return [];
    const calls = new Map();
    const paired = [];
    for (const ev of events) {
        if (ev?.type === 'tool/call' || ev?.type === 'tool_use') {
            const callId = ev.data?.id ?? ev.id ?? `call_${paired.length}`;
            const entry = {
                call_id: callId,
                name: ev.data?.name ?? ev.name ?? 'unknown',
                started_at: ev.timestamp ?? null,
                result: null,
                ok: null,
            };
            calls.set(callId, entry);
            paired.push(entry);
        } else if (ev?.type === 'tool/result' || ev?.type === 'tool_result') {
            const callId = ev.data?.callId ?? ev.data?.id ?? ev.id;
            const entry = calls.get(callId);
            if (entry) {
                entry.ok = ev.data?.isError ? false : true;
                entry.finished_at = ev.timestamp ?? null;
            }
        }
    }
    return paired;
}

export function readObservedChildRuntime(sessionId) {
    const entry = observations.get(sessionId);
    if (!entry) return null;
    const { agent, ctx } = entry;
    let events = null;
    let projectionValues = null;
    try {
        events = agent.session?.snapshotEvents?.();
    } catch {
        events = null;
    }
    try {
        const session = agent.session;
        if (session && typeof ctx?.get === 'function') {
            const projections = ctx.get('sessionProjections');
            projectionValues =
                projections?.snapshot?.(session, ['tokenUsage', 'modelSelection'])?.values ?? null;
        }
    } catch {
        projectionValues = null;
    }
    const observedModel = projectionValues?.modelSelection?.lastUsed?.model
        ? {
              model: projectionValues.modelSelection.lastUsed.model,
              provider: projectionValues.modelSelection.lastUsed.provider ?? null,
              source: 'dsh_provider_response',
          }
        : Array.isArray(events)
          ? observedModelFromSessionEvents(events)
          : null;
    const usage = usageFromProjectionSnapshot(projectionValues);
    const toolCalls = toolCallsFromSessionEvents(events);
    if (observedModel || usage) observations.delete(sessionId);
    return observedModel || usage || toolCalls.length
        ? { observedModel, usage, toolCalls }
        : null;
}
