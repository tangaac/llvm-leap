import { randomUUID } from 'node:crypto';

function resolveRuntime(exec) {
    const parent = exec?.agent;
    const runtime = parent?.ctx?.get?.('subagents');
    if (!runtime || typeof runtime.startActivation !== 'function')
        throw new Error('DSH subagents service is unavailable in this execution context.');
    const providers = typeof runtime.list === 'function' ? runtime.list() : [];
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
            observedModel: null,
            usage: null,
        };
    } catch (error) {
        throw Object.assign(new Error(String(error?.message ?? error), { cause: error }), {
            sessionId: actualSessionId,
        });
    } finally {
        binding?.release();
    }
}
