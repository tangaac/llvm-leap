import { validateExecutorAdapter, normalizeExecutorResult } from './executor-contract.js';
import { runDshAgent } from './dsh-agent.js';

export function createDshExecutorAdapter({ runAgent = runDshAgent } = {}) {
    return {
        id: 'dsh',
        name: 'DeepSeek Harness (DSH)',
        status: 'active',
        description:
            'Primary host-integrated executor backed by DSH subagents (spawn), agentPresets, tools.guard, and sessionProjections.',
        capabilities: {
            subagents: true,
            structured_output: true,
            tool_guards: true,
            session_projections: true,
            steering: true,
            streaming: true,
        },
        async execute(request) {
            const startedAt = Date.now();
            const raw = await runAgent(request);
            return normalizeExecutorResult(
                { ...raw, durationMs: Date.now() - startedAt },
                { executor: 'dsh', sessionId: raw?.sessionId ?? null },
            );
        },
        healthCheck(exec) {
            const subagents = exec?.agent?.ctx?.get?.('subagents');
            return {
                ok: Boolean(subagents && typeof subagents.startActivation === 'function'),
                executor: 'dsh',
                reason: subagents ? 'connected' : 'dsh_context_not_bound',
            };
        },
    };
}

function createStandbyAdapter({ id, name, description, envFlag }) {
    return {
        id,
        name,
        status: 'standby',
        description,
        capabilities: {
            subagents: true,
            structured_output: true,
            tool_guards: true,
            session_projections: false,
            steering: true,
            streaming: false,
        },
        async execute(request) {
            if (typeof request?.customRunner === 'function') {
                const startedAt = Date.now();
                const raw = await request.customRunner(request);
                return normalizeExecutorResult(
                    { ...raw, durationMs: Date.now() - startedAt },
                    { executor: id },
                );
            }
            const configured = Boolean(process.env[envFlag]);
            throw Object.assign(
                new Error(
                    configured
                        ? `Executor "${id}" transport is not attached in this process.`
                        : `Executor "${id}" is in standby mode. Set ${envFlag} or register a concrete adapter via ExecutorRegistry.register().`,
                ),
                { code: 'EXECUTOR_UNAVAILABLE', executor: id },
            );
        },
        healthCheck() {
            return {
                ok: Boolean(process.env[envFlag]),
                executor: id,
                status: 'standby',
                reason: process.env[envFlag] ? 'configured_external' : 'adapter_standby',
            };
        },
    };
}

export class ExecutorRegistry {
    #adapters = new Map();
    #defaultId = 'dsh';

    constructor(initialAdapters = []) {
        for (const adapter of initialAdapters) this.register(adapter);
    }

    register(adapter) {
        validateExecutorAdapter(adapter);
        this.#adapters.set(adapter.id, adapter);
        return adapter;
    }

    setDefault(id) {
        if (!this.#adapters.has(id)) {
            throw Object.assign(new Error(`executor "${id}" is not registered`), {
                code: 'NOT_FOUND',
            });
        }
        this.#defaultId = id;
    }

    defaultId() {
        return this.#defaultId;
    }

    get(id) {
        return this.#adapters.get(id) ?? null;
    }

    resolve(preferredId = null) {
        const targetId = preferredId || this.#defaultId;
        const adapter = this.#adapters.get(targetId);
        if (!adapter) {
            throw Object.assign(new Error(`unknown executor "${targetId}"`), {
                code: 'NOT_FOUND',
            });
        }
        return adapter;
    }

    list() {
        return [...this.#adapters.values()].map((adapter) => ({
            id: adapter.id,
            name: adapter.name,
            status: adapter.status ?? 'active',
            default: adapter.id === this.#defaultId,
            description: adapter.description ?? '',
            capabilities: { ...(adapter.capabilities ?? {}) },
        }));
    }
}

export function createDefaultExecutorRegistry({ runDshAgent: customDshRunner } = {}) {
    const registry = new ExecutorRegistry([
        createDshExecutorAdapter(customDshRunner ? { runAgent: customDshRunner } : {}),
        createStandbyAdapter({
            id: 'pi',
            name: 'Pi Coding Agent (Adapter)',
            description:
                'Reserved AgentExecutor adapter slot for Pi coding agent with .agents/skills compatibility.',
            envFlag: 'LAEP_PI_EXECUTOR_BIN',
        }),
        createStandbyAdapter({
            id: 'codex',
            name: 'OpenAI Codex CLI (Adapter)',
            description:
                'Reserved AgentExecutor adapter slot for Codex CLI sandboxed execution.',
            envFlag: 'LAEP_CODEX_EXECUTOR_BIN',
        }),
    ]);
    registry.setDefault('dsh');
    return registry;
}
