// Agent execution via the subagents service (`agent.ctx.get('subagents')`).
// The host workflow engine is broken in DSH 0.2.2-rc.1 ("Node.js is not compiled with
// TypeScript support" — reproduced 2026-11-24), so the pipeline drives its role agents
// through SubagentRuntime.startActivation() — the same service path the `subagent`
// tool uses. It dispatches by provider kind: continuable in-process providers run via
// the local activation path (they do NOT implement provider.start), external ones via
// provider.start. `delivery: 'caller'` settles the result promise to this caller and
// skips the parent notification, which is what the synchronous tool flow needs.
//
// v2 (design-v2 §4): prompts live in pipeline/prompts/<role>.md (renderPrompt);
// each role has a configurable model route (config key model_<role>, format
// "provider/model", empty = inherit parent); every session is one-shot and its
// input status package + structured output + metadata are archived under
// issues/<N>/sessions/ (Q31: input package + output + metadata required, full
// transcript best-effort — startActivation does not expose intermediate steps).
import { mkdirSync, appendFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { config, issueDir } from './config.js';
import { renderPromptWithSource } from './prompts.js';
import {
    sessionIdFor,
    readTranscript,
    renderTimeline,
    attachSessionCapture,
} from './transcript.js';
import { archiveSessionEvidence, redactSessionText, sessionUsage, validSessionKey } from './session-evidence.js';

function resolveRuntime(exec, requiredProvider) {
    const parent = exec?.agent;
    const runtime = parent?.ctx?.get?.('subagents');
    if (!runtime || typeof runtime.startActivation !== 'function') {
        throw new Error(
            'subagents service unavailable via exec.agent.ctx — the subagent stack is not loaded in this composition',
        );
    }
    const names = typeof runtime.list === 'function' ? runtime.list() : [];
    const name = requiredProvider ?? (['spawn', 'fork'].find((n) => names.includes(n)) ?? names[0]);
    if (!name || !runtime.getProvider(name)) {
        throw new Error(`no subagent provider registered (registered: ${names.join(', ')})`);
    }
    return { runtime, name, parent };
}

// "zai-coding-cn/glm-5.3-flash" -> { provider, model } | null (empty/absent = inherit).
export function parseModelRoute(route) {
    const s = String(route ?? '').trim();
    if (!s) return null;
    // Workshop routes may carry a thinking level (DSH fixed vocabulary):
    // "provider/model@level", "model@level", or level-only "@level"
    // (model/provider inherit). Providers that ignore agentOptions.effort
    // degrade the same way as an ignored route (noted in the session archive).
    const at = s.indexOf('@');
    if (at === 0) return { effort: s.slice(1) };
    const base = at > 0 ? s.slice(0, at) : s;
    const level = at > 0 ? s.slice(at + 1) : '';
    const slash = base.indexOf('/');
    if (slash <= 0 || slash === base.length - 1) {
        const bare = { model: base };
        if (level) bare.effort = level;
        return bare;
    }
    const out = { provider: base.slice(0, slash), model: base.slice(slash + 1) };
    if (level) out.effort = level;
    return out;
}

function archiveSession({
    issueNumber,
    role,
    round,
    modelRoute,
    providerName,
    ok,
    prompt,
    result,
    durationMs,
    note,
    sessionId,
    transcript,
}) {
    if (!validSessionKey(issueNumber)) return;
    try {
        const dir = path.join(issueDir(issueNumber), 'sessions');
        mkdirSync(dir, { recursive: true });
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const file = path.join(dir, `${role}-r${round ?? 0}-${stamp}.md`);
        const body = [
            '---',
            `role: ${role}`,
            `issue: ${issueNumber}`,
            `round: ${round ?? 0}`,
            `model_route: ${modelRoute || '(inherit parent)'}`,
            `provider: ${providerName}`,
            `ok: ${ok}`,
            `duration_ms: ${durationMs}`,
            `at: ${new Date().toISOString()}`,
            ...(sessionId ? [`session_id: ${sessionId}`] : []),
            ...(note ? [`note: ${note}`] : []),
            '---',
            '',
            '## 输入状态包 (status package)',
            '',
            '```',
            prompt,
            '```',
            '',
            '## 对话轨迹 (reasoning + tool calls)',
            '',
            // design-v4 C1: the operator must be able to see WHAT the agent did, not
            // only its verdict. Empty means the transcript was not captured.
            transcript?.trim()
                ? transcript
                : '_（本次未捕获到对话轨迹：子会话已释放或 provider 未采用自定义会话 id。）_',
            '',
            '## 输出 (structured result)',
            '',
            '```json',
            JSON.stringify(
                ok
                    ? result
                    : {
                          stopReason: result?.stopReason,
                          diagnostic: result?.diagnostic,
                          output: result?.output,
                      },
                null,
                2,
            ),
            '```',
            '',
        ].join('\n');
        appendFileSync(file, redactSessionText(body), { mode: 0o600 });
    } catch {
        /* archiving must never break the pipeline */
    }
}

// design-v4 C1: read the captured event stream of a role session and render it.
// The child session is disposed when the activation settles, so the live
// capture (pipeline/transcript.js) is the only source; a short settle delay
// lets the last events land.
async function collectTranscript(issueNumber, sessionId) {
    if (!sessionId) return '';
    try {
        await new Promise((r) => setTimeout(r, 150));
        const events = readTranscript(issueNumber, sessionId);
        if (!events.length) return '';
        return renderTimeline(events);
    } catch {
        return '';
    }
}

/**
 * Run one role agent with a structured output schema (one-shot session; archived).
 * @returns structured result, or null when the child failed / produced no valid capture.
 */
export async function runAgent({
    exec,
    label,
    role,
    issueNumber,
    round,
    prompt,
    schema,
    cwd,
    modelRoute,
    recovery,
    promptSource,
    roleSession,
}) {
    const { runtime, name, parent } = resolveRuntime(exec, roleSession && 'spawn');
    // L10 (design-v3 step 3): the pipeline's recovery note reaches the agent prompt
    // itself (before tick.js it only reached the tick session's narration).
    const fullPrompt = recovery
        ? `CONTEXT — RECOVERY NOTE from the pipeline (read before the role prompt below;\ncheck first, do not blindly redo expensive work):\n\n${recovery}\n\n---\n\n${prompt}`
        : prompt;
    const request = {
        prompt: [{ type: 'text', text: fullPrompt }],
        parent,
        ...(cwd ? { cwd } : {}),
        ...(schema ? { outputSchema: schema } : {}),
        ...(roleSession ? { agentPreset: roleSession.preset } : {}),
    };
    let note;
    const route = parseModelRoute(modelRoute);
    if (route) {
        const caps = runtime.getProvider(name)?.capabilities;
        if (caps?.agentOptions) request.agentOptions = route;
        else note = `provider lacks agentOptions capability; route ${modelRoute} ignored`;
    }
    const started = Date.now();
    let result;
    let ok = false;
    // design-v4 C1: name the child session ourselves so the live capture knows
    // which events belong to this role run (and so the operator can find it).
    const sessionId = sessionIdFor(issueNumber, role, round, randomUUID().slice(0, 8));
    // Belt and braces: the plugin-scope capture may not see this child session
    // (scope filtering), so attach to the parent agent's scope as well. The
    // sequence-number dedupe in transcript.js makes the overlap harmless.
    const detachCapture = attachSessionCapture(parent?.ctx);
    const binding = roleSession?.bind(sessionId);
    const signal = roleSession
        ? AbortSignal.any([exec.signal, AbortSignal.timeout(55 * 60 * 1000)])
        : exec.signal;
    let activation;
    let actualSessionId = sessionId;
    let observedModel = null;
    let usage;
    try {
        try {
            activation = await runtime.startActivation({
                provider: name,
                label,
                ...(binding ? request : { request }),
                signal,
                delivery: 'caller',
                childId: sessionId,
            });
        } catch (err) {
            if (binding) throw err;
            // A backend that rejects our reserved id must not break the pipeline:
            // retry once without it (the transcript is then unavailable for this run).
            note = `自定义会话 id 被拒绝（${String(err.message ?? err).slice(0, 120)}）；本次不采集对话轨迹`;
            activation = await runtime.startActivation({
                provider: name,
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
        result = await activation.result;
        ok = result.stopReason === 'completed' && result.structured !== undefined;
        const transcript = await collectTranscript(issueNumber, actualSessionId);
        if (binding) {
            const events = readTranscript(issueNumber, actualSessionId);
            const messages = events.filter((event) => event.type === 'assistant/message');
            const response = messages.at(-1)?.data;
            const model = response?.stream?.findLast(({ chunk }) => chunk?.type === 'finish')
                ?.chunk.replayState?.response?.model;
            if (typeof model === 'string') {
                const request = events.findLast((event) => event.type === 'request/context'
                    && event.seq < messages.at(-1).seq)?.data;
                observedModel = { model, provider: request?.provider ?? null, source: 'dsh_provider_response' };
            }
            const rows = messages.map(({ data }) => sessionUsage(data?.usage));
            usage = Object.fromEntries(['input_tokens', 'output_tokens', 'cost_usd']
                .filter((key) => rows.length && rows.every((row) => Number.isFinite(row?.[key])))
                .map((key) => [key, rows.reduce((sum, row) => sum + row[key], 0)]));
        }
        archiveSession({
            issueNumber,
            role,
            round,
            modelRoute,
            providerName: name,
            ok,
            prompt: redactSessionText(fullPrompt),
            result,
            durationMs: Date.now() - started,
            note,
            sessionId: actualSessionId,
            transcript,
        });
    } catch (err) {
        archiveSession({
            issueNumber,
            role,
            round,
            modelRoute,
            providerName: name,
            ok: false,
            prompt: redactSessionText(fullPrompt),
            result: { stopReason: 'error', diagnostic: String(err.message) },
            durationMs: Date.now() - started,
            note,
            sessionId: actualSessionId,
        });
        throw Object.assign(new Error(String(err?.message ?? err), { cause: err }), {
            sessionId: actualSessionId,
        });
    } finally {
        archiveSessionEvidence(issueNumber, actualSessionId, {
            role,
            round,
            provider: name,
            model_route: modelRoute || null,
            ...(binding ? { observed_model: observedModel } : {}),
            started_at: new Date(started).toISOString(),
            duration_ms: Date.now() - started,
            prompt: { ...promptSource, text: fullPrompt },
            usage: binding ? usage : result?.usage,
        });
        binding?.release();
        detachCapture();
    }
    if (!ok) {
        return {
            ok: false,
            stopReason: result.stopReason,
            diagnostic: result.diagnostic,
            output: result.output,
            observedModel,
            usage: sessionUsage(usage),
            sessionId: actualSessionId,
        };
    }
    return {
        ok: true,
        structured: result.structured,
        sessionId: actualSessionId,
        observedModel,
        usage: sessionUsage(usage),
    };
}

// --- Role model routes from config (empty value = inherit parent) ------------

export function roleModelRoute(role) {
    return config[`model_${role}`] ?? '';
}

// --- Role schemas (design-v3 §3: gate | worker | checker) --------------------

// gate (v4, dsbot-lessons §1.1): accept/skip + three coordinates (type/priority/
// area) + action-table skip_reason + evidence[]. The three original criteria stay
// unchanged — tools.js accept logic depends on them. skip_reason mirrors the
// digest.js fixed vocabulary ('none' when accept); duplicate_of / fixed_by are
// required by the action table for duplicate / already_fixed.
export const gateSchema = {
    type: 'object',
    properties: {
        verdict: { type: 'string', enum: ['accept', 'skip'] },
        criteria: {
            type: 'object',
            properties: {
                is_loongarch_bug: { type: 'boolean' },
                not_feature_or_rfc: { type: 'boolean' },
                has_reproduction_evidence: { type: 'boolean' },
            },
            required: ['is_loongarch_bug', 'not_feature_or_rfc', 'has_reproduction_evidence'],
            additionalProperties: false,
        },
        type: {
            type: 'string',
            enum: ['bug', 'enhancement', 'documentation', 'question', 'build'],
        },
        priority: { type: 'string', enum: ['P0', 'P1', 'P2', 'P3'] },
        area: { type: 'string' },
        skip_reason: {
            type: 'string',
            enum: [
                'none',
                'not_loongarch',
                'feature_or_rfc',
                'no_reproduction',
                'already_fixed',
                'duplicate',
                'needs_maintainer',
                'beyond_automation',
                'uncertain',
            ],
        },
        duplicate_of: { type: 'number' },
        fixed_by: { type: 'string' },
        evidence: { type: 'array', items: { type: 'string' } },
        summary: { type: 'string' },
        rationale: { type: 'string' },
        suggested_validation: { type: 'array', items: { type: 'string' } },
    },
    required: [
        'verdict',
        'criteria',
        'type',
        'priority',
        'area',
        'skip_reason',
        'evidence',
        'summary',
        'rationale',
        'suggested_validation',
    ],
    additionalProperties: false,
};

// worker mode=fix: investigation + implementation merged into ONE structured output
// (design-v3 step 4: the analyst→fixer JSON handoff between one-shot activations is
// gone; investigation and implementation share one session's context).
export const workerFixSchema = {
    type: 'object',
    properties: {
        status: { type: 'string', enum: ['completed', 'blocked'] },
        // investigation
        root_cause_hypothesis: { type: 'string' },
        relevant_lit_tests: { type: 'array', items: { type: 'string' } },
        // implementation
        summary: { type: 'string' },
        changed_files: { type: 'array', items: { type: 'string' } },
        lit_command: { type: 'string' },
        lit_output_tail: { type: 'string' },
        tests_passed: { type: 'boolean' },
        test_notes: { type: 'string' },
        blockers: { type: 'array', items: { type: 'string' } },
    },
    required: [
        'status',
        'root_cause_hypothesis',
        'relevant_lit_tests',
        'summary',
        'changed_files',
        'lit_command',
        'lit_output_tail',
        'tests_passed',
        'test_notes',
        'blockers',
    ],
    additionalProperties: false,
};

// worker mode=revise: MR-comment rounds (Q11: substantive diff or stop).
export const revisionSchema = {
    type: 'object',
    properties: {
        status: { type: 'string', enum: ['completed', 'no_substantive_change', 'blocked'] },
        summary: { type: 'string' },
        addressed_comments: { type: 'array', items: { type: 'string' } },
        rejected_comments: { type: 'array', items: { type: 'string' } },
        changed_files: { type: 'array', items: { type: 'string' } },
        diff_stat: { type: 'string' },
        lit_command: { type: 'string' },
        tests_passed: { type: 'boolean' },
        test_notes: { type: 'string' },
        blockers: { type: 'array', items: { type: 'string' } },
    },
    required: [
        'status',
        'summary',
        'addressed_comments',
        'rejected_comments',
        'changed_files',
        'diff_stat',
        'lit_command',
        'tests_passed',
        'test_notes',
        'blockers',
    ],
    additionalProperties: false,
};

// checker (Q25-B: sees the root-cause CONCLUSION + test evidence, never the worker's
// reasoning — tools.js withholds worker.approach-style fields when building the input).
export const reviewSchema = {
    type: 'object',
    properties: {
        verdict: { type: 'string', enum: ['approve', 'request_changes', 'block'] },
        summary: { type: 'string' },
        findings: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                    file: { type: 'string' },
                    line: { type: 'number' },
                    finding: { type: 'string' },
                    suggested_fix: { type: 'string' },
                },
                required: ['severity', 'file', 'line', 'finding', 'suggested_fix'],
                additionalProperties: false,
            },
        },
    },
    required: ['verdict', 'summary', 'findings'],
    additionalProperties: false,
};

// checker mode=rescue (Q20-A: the gate is not exempted because a human wrote the code).
export const rescueSchema = {
    type: 'object',
    properties: {
        verdict: { type: 'string', enum: ['approve', 'request_changes', 'block'] },
        summary: { type: 'string' },
        lit_command: { type: 'string' },
        tests_passed: { type: 'boolean' },
        findings: {
            type: 'array',
            items: {
                type: 'object',
                properties: {
                    severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
                    finding: { type: 'string' },
                    suggested_fix: { type: 'string' },
                },
                required: ['severity', 'finding', 'suggested_fix'],
                additionalProperties: false,
            },
        },
    },
    required: ['verdict', 'summary', 'lit_command', 'tests_passed', 'findings'],
    additionalProperties: false,
};

// --- Role entry points ---------------------------------------------------------

// gate: should this ticket be accepted? (deterministic pre-gate already ran — the
// model judges only the three criteria; the duplicate-PR criterion is gate-owned).
export async function runGate(exec, args) {
    const { prompt, promptSource } = renderPromptWithSource('gate', {
        // v4: the digest snapshot (issues/N/digest.md) is the primary evidence —
        // the model reads it BEFORE judging (dsbot-lessons §1.1).
        digest_md: args.digest_md ?? '(digest unavailable — judge from the JSON below)',
        // v4 memory (dsbot-lessons §1.8): past triage lessons, capped injection.
        memory_md: args.memory_md ?? '(memory: no relevant entries)',
        issue_json: JSON.stringify({
            number: args.number,
            title: args.title,
            body: args.body,
            url: args.url,
        }),
        candidate_prs_json: JSON.stringify(args.duplicate_prs ?? []),
        gate_note: args.gate_note ?? 'gate passed',
    });
    const r = await runAgent({
        exec,
        label: 'Gate 接单判断',
        role: 'gate',
        issueNumber: args.number,
        round: 1,
        prompt,
        promptSource,
        schema: gateSchema,
        modelRoute: roleModelRoute('gate'),
        cwd: config.mainCheckout,
        recovery: args.recovery,
    });
    return r.ok ? r.structured : null;
}

// worker: mode=fix (investigate + implement + verify, one session) or mode=revise
// (address MR comments). Owns the worktree; the tool layer handles publishing.
export async function runWorker(
    exec,
    {
        issueNumber,
        round,
        mode = 'fix',
        issue,
        worktree,
        buildDir,
        litTarget,
        branch,
        comments,
        context,
        recovery,
        memory_md,
    },
) {
    if (mode === 'fix') {
        const { prompt, promptSource } = renderPromptWithSource('worker', {
            mode: 'fix',
            issue_json: JSON.stringify(issue),
            worktree,
            build_dir: buildDir,
            lit_target: litTarget,
            memory_md: memory_md,
        });
        const r = await runAgent({
            exec,
            label: `Worker 修理工 (fix r${round})`,
            role: 'worker',
            issueNumber,
            round,
            prompt,
            promptSource,
            schema: workerFixSchema,
            modelRoute: roleModelRoute('worker'),
            cwd: worktree,
            recovery,
        });
        return r.ok ? r.structured : null;
    }
    // mode = revise
    const { prompt, promptSource } = renderPromptWithSource('worker', {
        mode: 'revise',
        comments_json: JSON.stringify(comments ?? []),
        context_json: JSON.stringify(context ?? {}),
        worktree,
        branch,
        build_dir: buildDir,
        lit_target: litTarget,
        memory_md: memory_md,
    });
    const r = await runAgent({
        exec,
        label: `Worker 修理工 (revise r${round})`,
        role: 'worker',
        issueNumber,
        round,
        prompt,
        promptSource,
        schema: revisionSchema,
        modelRoute: roleModelRoute('worker'),
        cwd: worktree,
        recovery,
    });
    return r.ok ? r.structured : null;
}

// checker: the independent quality gate. mode=fix reviews the automation's patch
// against a withheld-reasoning conclusion; mode=rescue re-verifies a human-edited
// worktree end to end (same gate, Q20-A).
export async function runChecker(
    exec,
    {
        issueNumber,
        round,
        mode = 'fix',
        issue,
        worktree,
        buildDir,
        litTarget,
        conclusion,
        rescueNote,
        recovery,
        memory_md,
    },
) {
    if (mode === 'fix') {
        const { prompt, promptSource } = renderPromptWithSource('checker', {
            mode: 'fix',
            issue_json: JSON.stringify(issue),
            worktree,
            conclusion_json: JSON.stringify(conclusion),
            memory_md: memory_md,
        });
        const r = await runAgent({
            exec,
            label: 'Checker 质量门 (fix)',
            role: 'checker',
            issueNumber,
            round,
            prompt,
            promptSource,
            schema: reviewSchema,
            modelRoute: roleModelRoute('checker'),
            cwd: worktree,
            recovery,
        });
        return r.ok ? r.structured : null;
    }
    // mode = rescue
    const { prompt, promptSource } = renderPromptWithSource('checker', {
        mode: 'rescue',
        issue_json: JSON.stringify(issue),
        worktree,
        build_dir: buildDir,
        lit_target: litTarget,
        rescue_note: rescueNote ?? '(none)',
        memory_md: memory_md,
    });
    const r = await runAgent({
        exec,
        label: 'Checker 质量门 (rescue)',
        role: 'checker',
        issueNumber,
        round,
        prompt,
        promptSource,
        schema: rescueSchema,
        modelRoute: roleModelRoute('checker'),
        cwd: worktree,
        recovery,
    });
    return r.ok ? r.structured : null;
}
