import { randomUUID } from 'node:crypto';
import { readObservedChildRuntime } from './session-observability.js';

// 观测数据采集：由 session-observability.js 经插件根上下文的 agent/created
// 公共事件保留角色子 agent 引用，任务完成后从其会话事件提取观测到的模型
// 与 Provider 用量（dsh_provider_response / 会话事件，缺失时明确置 null，
// 不臆造数据，AGENTS §5）。
async function readObservedRuntime(parent, childSessionId, signal) {
    const fromRoleSession = readObservedChildRuntime(childSessionId);
    if (fromRoleSession) return fromRoleSession;
    return { observedModel: null, usage: null };
}

function resolveRuntime(exec) {
    const parent = exec?.agent;
    const runtime = parent?.ctx?.get?.('subagents');
    if (!runtime || typeof runtime.startActivation !== 'function')
        throw new Error('DSH subagents service is unavailable in this execution context.');
    // Provider 枚举跨版本兼容：rc.1 提供 list()；rc.5 起移除 list()，改为
    // 暴露 providers Map 字段（registerProvider/getProvider 同在）。两者都
    // 不可用时回退到探测已知 provider 名，仍拿不到才报无 provider。
    const providers = typeof runtime.list === 'function'
        ? runtime.list()
        : runtime.providers instanceof Map
            ? [...runtime.providers.keys()]
            : ['spawn', 'fork'].filter((name) => {
                try {
                    return Boolean(runtime.getProvider?.(name));
                } catch {
                    return false;
                }
            });
    const provider = providers.includes('spawn') ? 'spawn' : providers[0];
    if (!provider || !runtime.getProvider(provider))
        throw new Error(`No DSH subagent provider is registered (${providers.join(', ')}).`);
    return { parent, runtime, provider };
}

export async function runDshAgent({ exec, label, prompt, schema, cwd, roleSession }) {
    const { parent, runtime, provider } = resolveRuntime(exec);
    const sessionId = `laep-${randomUUID()}`;
    const request = {
        prompt: [{ type: 'text', text: prompt }],
        parent,
        ...(cwd ? { cwd } : {}),
        ...(schema ? { outputSchema: schema } : {}),
        ...(roleSession ? { agentPreset: roleSession.preset } : {}),
    };
    const binding = roleSession?.bind(sessionId);
    const signal = roleSession
        ? AbortSignal.any([exec.signal, AbortSignal.timeout(55 * 60 * 1000)])
        : exec.signal;
    let activation;
    let actualSessionId = sessionId;
    try {
        try {
            activation = await runtime.startActivation({
                provider,
                label,
                ...(binding ? request : { request }),
                signal,
                delivery: 'caller',
                childId: sessionId,
            });
        } catch (error) {
            if (binding) throw error;
            activation = await runtime.startActivation({
                provider,
                label,
                request,
                signal,
                delivery: 'caller',
            });
        }
        actualSessionId = String(activation?.childId ?? sessionId);
        if (binding && (actualSessionId !== sessionId || !binding.configured())) {
            await activation.dispose();
            throw new Error('DSH did not bind the requested LAEP role session.');
        }
        const result = await activation.result;
        const observability = await readObservedRuntime(parent, actualSessionId, signal);
        const ok = result?.stopReason === 'completed' && result.structured !== undefined;
        return {
            ok,
            ...(ok ? { structured: result.structured } : {}),
            ...(!ok
                ? {
                      stopReason: result?.stopReason,
                      diagnostic: result?.diagnostic,
                      output: result?.output,
                  }
                : {}),
            sessionId: actualSessionId,
            observedModel: observability.observedModel,
            usage: observability.usage,
        };
    } catch (error) {
        throw Object.assign(new Error(String(error?.message ?? error), { cause: error }), {
            sessionId: actualSessionId,
        });
    } finally {
        binding?.release();
    }
}
