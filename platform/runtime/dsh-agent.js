import { randomUUID } from 'node:crypto';
import { readObservedChildRuntime } from './session-observability.js';

async function readObservedRuntime(parent, childSessionId, signal) {
    const fromRoleSession = readObservedChildRuntime(childSessionId);
    if (fromRoleSession) return fromRoleSession;
    return { observedModel: null, usage: null, toolCalls: [] };
}

function resolveRuntime(exec) {
    const parent = exec?.agent;
    const runtime = parent?.ctx?.get?.('subagents');
    if (!runtime || typeof runtime.startActivation !== 'function')
        throw new Error('DSH subagents service is unavailable in this execution context.');
    const providers =
        typeof runtime.list === 'function'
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

// Encapsulates DSH's subagents (spawn), agentPresets, tools.guard, and
// sessionProjections behind a clean provider interface.
export class DshSubagentProvider {
    constructor(exec) {
        this.exec = exec;
    }

    isAvailable() {
        try {
            resolveRuntime(this.exec);
            return true;
        } catch {
            return false;
        }
    }

    async spawn({ label, prompt, schema, cwd, roleSession, signal: externalSignal, sessionId: requestedId }) {
        return runDshAgent({
            exec: externalSignal ? { ...this.exec, signal: externalSignal } : this.exec,
            label,
            prompt,
            schema,
            cwd,
            roleSession,
            sessionId: requestedId,
        });
    }
}

export async function runDshAgent({
    exec,
    label,
    prompt,
    schema,
    cwd,
    roleSession,
    sessionId: requestedSessionId = null,
}) {
    const { parent, runtime, provider } = resolveRuntime(exec);
    const sessionId = requestedSessionId ?? `laep-${randomUUID()}`;
    const request = {
        prompt: [{ type: 'text', text: prompt }],
        parent,
        ...(cwd ? { cwd } : {}),
        ...(schema ? { outputSchema: schema } : {}),
        ...(roleSession ? { agentPreset: roleSession.preset } : {}),
    };
    const binding = roleSession?.bind(sessionId);
    const baseSignal = exec?.signal;
    const signal =
        roleSession && baseSignal
            ? AbortSignal.any([baseSignal, AbortSignal.timeout(55 * 60 * 1000)])
            : (baseSignal ?? AbortSignal.timeout(55 * 60 * 1000));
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
            toolCalls: observability.toolCalls ?? [],
        };
    } catch (error) {
        throw Object.assign(new Error(String(error?.message ?? error), { cause: error }), {
            sessionId: actualSessionId,
        });
    } finally {
        binding?.release();
    }
}
