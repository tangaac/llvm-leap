// 角色子会话观测（AGENTS §5：执行记录按运行/任务/尝试/会话关联，用量与
// 模型注明来源，缺失数据明确标记）。
//
// 通过插件根上下文订阅 DSH 的公共 `agent/created` 事件（与
// releases/*/dsh-policy.js 的角色策略装配同一 seam，但不属于钉住的执行
// 契约）：以 preset 前缀识别 LAEP 角色子会话，保留子 agent 引用与根上下
// 文；任务完成后从会话事件（request/header 的 provider/model）与会话投影
// （tokenUsage/modelSelection，Provider 上报）提取观测值。
//
// 不可达或投影缺失时返回 null（缺失标记），不臆造数值。
const observations = new Map();
const PRESET_PREFIX = 'laep-issue-fix-';

export function installSessionObservability(ctx) {
    ctx.inject(['agentPresets'], (scope) => {
        scope.effect(() => () => observations.clear());
        scope.on('agent/created', ({ agent }) => {
            try {
                const preset = scope.agentPresets.presetForSession(agent.session);
                if (preset?.startsWith(PRESET_PREFIX)) {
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

// 读取并清理单次观测（每任务完成时调用一次）。读取失败不保留会话引用
// 之外的额外状态；映射随会话结束清理，验证期体量下可控。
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
            projectionValues = projections?.snapshot?.(session, ['tokenUsage', 'modelSelection'])
                ?.values ?? null;
        }
    } catch {
        projectionValues = null;
    }
    const observedModel =
        projectionValues?.modelSelection?.lastUsed?.model
            ? {
                  model: projectionValues.modelSelection.lastUsed.model,
                  provider: projectionValues.modelSelection.lastUsed.provider ?? null,
                  source: 'dsh_provider_response',
              }
            : Array.isArray(events)
              ? observedModelFromSessionEvents(events)
              : null;
    const usage = usageFromProjectionSnapshot(projectionValues);
    if (observedModel || usage) observations.delete(sessionId);
    return observedModel || usage ? { observedModel, usage } : null;
}
