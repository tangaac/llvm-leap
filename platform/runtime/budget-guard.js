import { makeExecutionEvent } from './executor-contract.js';

export const DEFAULT_MODEL_ROUTES = Object.freeze({
    // Lightweight / fast models for exploration, triage, condensation, and docs
    triage: { tier: 'fast', model: 'deepseek-chat', reason: 'Fast issue analysis and repository exploration' },
    exploration: { tier: 'fast', model: 'deepseek-chat', reason: 'Read-only search and context gathering' },
    condenser: { tier: 'fast', model: 'deepseek-chat', reason: 'Context summarization and log compression' },
    documentation_engineer: { tier: 'fast', model: 'deepseek-chat', reason: 'Documentation synthesis' },
    // Strong reasoning models for code implementation, review, and security
    implementation: { tier: 'strong', model: 'deepseek-reasoner', reason: 'Multi-file implementation and test verification' },
    independent_review: { tier: 'strong', model: 'deepseek-reasoner', reason: 'Independent correctness and regression review' },
    security_reviewer: { tier: 'strong', model: 'deepseek-reasoner', reason: 'Security boundary and vulnerability audit' },
    architect: { tier: 'strong', model: 'deepseek-reasoner', reason: 'Cross-module architectural design' },
});

// Indicative per-1M-token USD pricing table for cost estimation when provider
// does not report explicit monetary cost. Always annotated with source='estimated'.
export const DEFAULT_PRICING_PER_1M = Object.freeze({
    'deepseek-chat': { input: 0.27, output: 1.1 },
    'deepseek-reasoner': { input: 0.55, output: 2.19 },
    default: { input: 0.5, output: 1.5 },
});

export class ModelRouter {
    #routes;
    #pricing;

    constructor({ routes = {}, pricing = {} } = {}) {
        this.#routes = { ...DEFAULT_MODEL_ROUTES, ...routes };
        this.#pricing = { ...DEFAULT_PRICING_PER_1M, ...pricing };
    }

    route({ role = null, taskType = null, stage = null, explicitRoute = null, policy = null } = {}) {
        if (explicitRoute && typeof explicitRoute === 'string') {
            return {
                model: explicitRoute,
                tier: 'explicit',
                source: 'task_override',
                reason: 'Explicit model route configured on task/subagent',
            };
        }
        if (policy && typeof policy === 'object') {
            const byTask = taskType ? policy[taskType] : null;
            const byRole = role ? policy[role] : null;
            const matched = byTask ?? byRole ?? policy.default;
            if (typeof matched === 'string') {
                return {
                    model: matched,
                    tier: 'policy',
                    source: 'run_model_policy',
                    reason: `Matched run model_policy for ${taskType ?? role ?? 'default'}`,
                };
            }
            if (matched && typeof matched === 'object' && matched.model) {
                return { ...matched, source: 'run_model_policy' };
            }
        }
        const entry =
            (stage && this.#routes[stage]) ||
            (taskType && this.#routes[taskType]) ||
            (role && this.#routes[role]) ||
            this.#routes.triage;
        return {
            model: entry.model,
            tier: entry.tier,
            source: 'platform_router',
            reason: entry.reason,
        };
    }

    estimateCostUsd(model, usage) {
        if (!usage || typeof usage !== 'object') return 0;
        const inputTokens = Number(usage.input_tokens ?? usage.inputTokens ?? 0);
        const outputTokens = Number(usage.output_tokens ?? usage.outputTokens ?? 0);
        const rate = this.#pricing[model] ?? this.#pricing.default;
        const cost = (inputTokens / 1_000_000) * rate.input + (outputTokens / 1_000_000) * rate.output;
        return Math.round(cost * 1_000_000) / 1_000_000;
    }

    listRoutes() {
        return structuredClone(this.#routes);
    }
}

export class BudgetGuard {
    #scopes = new Map();
    #router;
    #defaultLimits;

    constructor({
        router = new ModelRouter(),
        maxTokensPerRun = Number(process.env.LAEP_MAX_TOKENS_PER_RUN ?? 500_000),
        maxCostUsdPerRun = Number(process.env.LAEP_MAX_COST_USD_PER_RUN ?? 5.0),
        maxTokensPerAttempt = Number(process.env.LAEP_MAX_TOKENS_PER_ATTEMPT ?? 200_000),
        maxCostUsdPerAttempt = Number(process.env.LAEP_MAX_COST_USD_PER_ATTEMPT ?? 2.0),
        warningRatio = 0.8,
    } = {}) {
        this.#router = router;
        this.#defaultLimits = {
            max_tokens_per_run: maxTokensPerRun,
            max_cost_usd_per_run: maxCostUsdPerRun,
            max_tokens_per_attempt: maxTokensPerAttempt,
            max_cost_usd_per_attempt: maxCostUsdPerAttempt,
            warning_ratio: warningRatio,
        };
    }

    #ensureScope(scopeId, limits = {}) {
        let entry = this.#scopes.get(scopeId);
        if (!entry) {
            entry = {
                scope_id: scopeId,
                input_tokens: 0,
                output_tokens: 0,
                total_tokens: 0,
                estimated_cost_usd: 0,
                calls: 0,
                limits: {
                    max_tokens:
                        limits.max_tokens ??
                        limits.maxTokens ??
                        this.#defaultLimits.max_tokens_per_run,
                    max_cost_usd:
                        limits.max_cost_usd ??
                        limits.maxCostUsd ??
                        this.#defaultLimits.max_cost_usd_per_run,
                    warning_ratio: limits.warning_ratio ?? this.#defaultLimits.warning_ratio,
                },
                warning_emitted: false,
                tripped: false,
                trip_reason: null,
                alerts: [],
            };
            this.#scopes.set(scopeId, entry);
        } else if (limits && (limits.max_tokens != null || limits.max_cost_usd != null)) {
            if (limits.max_tokens != null) entry.limits.max_tokens = Number(limits.max_tokens);
            if (limits.max_cost_usd != null) entry.limits.max_cost_usd = Number(limits.max_cost_usd);
        }
        return entry;
    }

    configure(scopeId, limits) {
        return this.#ensureScope(scopeId, limits);
    }

    check(scopeId, limits = {}) {
        const s = this.#ensureScope(scopeId, limits);
        const tokenRatio = s.limits.max_tokens > 0 ? s.total_tokens / s.limits.max_tokens : 0;
        const costRatio = s.limits.max_cost_usd > 0 ? s.estimated_cost_usd / s.limits.max_cost_usd : 0;
        const exceededTokens = s.limits.max_tokens > 0 && s.total_tokens >= s.limits.max_tokens;
        const exceededCost = s.limits.max_cost_usd > 0 && s.estimated_cost_usd >= s.limits.max_cost_usd;
        if (exceededTokens || exceededCost) {
            s.tripped = true;
            s.trip_reason = exceededTokens
                ? `Token budget exceeded (${s.total_tokens} >= ${s.limits.max_tokens})`
                : `Cost budget exceeded ($${s.estimated_cost_usd.toFixed(4)} >= $${s.limits.max_cost_usd.toFixed(4)})`;
        }
        return {
            allowed: !s.tripped,
            tripped: s.tripped,
            reason: s.trip_reason,
            warning: !s.tripped && Math.max(tokenRatio, costRatio) >= s.limits.warning_ratio,
            snapshot: this.snapshot(scopeId),
        };
    }

    recordUsage(
        scopeId,
        {
            usage = null,
            model = 'default',
            costUsd = null,
            limits = {},
            runId = null,
            taskId = null,
            attemptId = null,
            childSessionId = null,
            role = null,
            executor = 'dsh',
        } = {},
    ) {
        const s = this.#ensureScope(scopeId, limits);
        const input = Number(usage?.input_tokens ?? usage?.inputTokens ?? 0);
        const output = Number(usage?.output_tokens ?? usage?.outputTokens ?? 0);
        const explicitCost = typeof costUsd === 'number' ? costUsd : Number(usage?.cost_usd ?? 0);
        const cost =
            explicitCost > 0
                ? explicitCost
                : this.#router.estimateCostUsd(model, { input_tokens: input, output_tokens: output });

        s.input_tokens += input;
        s.output_tokens += output;
        s.total_tokens += input + output;
        s.estimated_cost_usd = Math.round((s.estimated_cost_usd + cost) * 1_000_000) / 1_000_000;
        s.calls += 1;

        const events = [
            makeExecutionEvent({
                type: 'usage.recorded',
                runId,
                taskId,
                attemptId,
                childSessionId,
                executor,
                role,
                payload: {
                    scope_id: scopeId,
                    model,
                    input_tokens: input,
                    output_tokens: output,
                    estimated_cost_usd: cost,
                    cost_source: explicitCost > 0 ? 'provider' : 'estimated',
                    totals: {
                        total_tokens: s.total_tokens,
                        estimated_cost_usd: s.estimated_cost_usd,
                    },
                },
            }),
        ];

        const status = this.check(scopeId);
        if (status.tripped) {
            const ev = makeExecutionEvent({
                type: 'budget.exceeded',
                runId,
                taskId,
                attemptId,
                childSessionId,
                executor,
                role,
                payload: {
                    scope_id: scopeId,
                    reason: status.reason,
                    total_tokens: s.total_tokens,
                    estimated_cost_usd: s.estimated_cost_usd,
                    limits: s.limits,
                },
            });
            s.alerts.push(ev);
            events.push(ev);
        } else if (status.warning && !s.warning_emitted) {
            s.warning_emitted = true;
            const ev = makeExecutionEvent({
                type: 'budget.warning',
                runId,
                taskId,
                attemptId,
                childSessionId,
                executor,
                role,
                payload: {
                    scope_id: scopeId,
                    total_tokens: s.total_tokens,
                    estimated_cost_usd: s.estimated_cost_usd,
                    limits: s.limits,
                },
            });
            s.alerts.push(ev);
            events.push(ev);
        }

        return { ...status, events };
    }

    snapshot(scopeId) {
        const s = this.#scopes.get(scopeId);
        if (!s) return null;
        return structuredClone(s);
    }

    listSnapshots() {
        return [...this.#scopes.values()].map((s) => structuredClone(s));
    }

    reset(scopeId) {
        this.#scopes.delete(scopeId);
    }
}
