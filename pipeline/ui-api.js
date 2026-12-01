// UI HTTP API for the pipeline dashboard (agreed 2026-11-24 design).
// One implementation rule: every method delegates to the same pipeline/ modules the
// llvm_pipeline_* tools use — the UI never reads state files by a second path.
// Mounted by index.js via ctx.webServer.register({ kind: 'prefix', path: '/llvm-pipeline/api' }).
import { readFileSync, existsSync, readdirSync, writeFileSync, chmodSync, statSync } from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import {
    loadConfig,
    writeUiConfig,
    readUiConfigRaw,
    SCHEMA,
    ENV_NAMES,
    uiConfigFilePath,
} from './config.js';
import { loadState } from './state.js';
import { resolveTicket, withTx } from './engine.js';
import { stageOf } from './stage.js';
import { latestStatus } from './status.js';
import { listUpstreamIssues } from './github.js';
import { githubIssues } from './sources/github-issues.js';
import { getProject, readGitlabToken, gitlabConfigured } from './gitlab.js';
import {
    handleWebhook,
    webhookStats,
    readWebhookSecret,
    setWebhookSecret,
    generateSecret,
    maskSecret,
} from './webhook.js';
import { diffStat, changeList } from './git.js';
import { pollUpstreamIssues } from './tools.js';
import { planNext } from './plan.js';
import { listPromptRoles, readPromptSource } from './prompts.js';
import { summarize as effectsSummary, resetDead } from './effects.js';
import { withLock, lockInfo } from './lock.js';
import { problems as healthProblems, snapshot as healthSnapshot } from './health.js';
import { readSessionMeta, deepLinkTarget, readTranscript } from './transcript.js';
import {
    readSessionEvidence,
    redactSessionText,
    validSessionKey,
    validSessionId,
    sessionUsage,
} from './session-evidence.js';

function sessionArchiveIds(files) {
    return [
        ...new Set(
            files.flatMap((file) => {
                const match = /^(.*)\.(?:jsonl|evidence\.json)$/.exec(file);
                return match && validSessionId(match[1]) ? [match[1]] : [];
            }),
        ),
    ];
}

function listedSession(key, id) {
    const meta = readSessionMeta(key, id);
    if (meta.events) return meta;
    const evidence = readSessionEvidence(key, id);
    return evidence
        ? { ...meta, role: evidence.role, round: evidence.round, started_at: evidence.started_at }
        : meta;
}

export function capturedSessionDetail(key, id) {
    if (!validSessionKey(key) || !validSessionId(id)) throw new Error('invalid session id');
    const events = readTranscript(key, id);
    const evidence = readSessionEvidence(key, id);
    const meta = readSessionMeta(key, id, events);
    meta.role ??= evidence?.role ?? null;
    meta.round ??= evidence?.round ?? null;
    meta.started_at ??= evidence?.started_at ?? null;
    const tool_calls = [];
    const activeCalls = new Map();
    const counters = new Map();
    let modelCalls = 0;
    const timeline = events.map((event) => {
        const data = event.data ?? {};
        const stamp = new Date(event.time ?? NaN);
        const time = Number.isFinite(stamp.getTime()) ? stamp.toISOString() : null;
        const callId =
            data.toolCallId ??
            data.callId ??
            data.tool_call_id ??
            data.message?.toolCallId ??
            data.message?.tool_call_id;
        let summary = event.type;
        if (event.type === 'tool/call') {
            const name = redactSessionText(data.name ?? 'unknown');
            summary = `调用工具：${name}`;
            const call = {
                name,
                started_at: time,
                finished_at: null,
                duration_ms: null,
                status: null,
            };
            tool_calls.push(call);
            if (callId != null) activeCalls.set(callId, call);
        } else if (event.type === 'tool/result') {
            summary = '工具执行完成（详细参数与原始输出未在控制台展开）';
            const call = activeCalls.get(callId);
            if (call) {
                call.finished_at = time;
                if (time && call.started_at)
                    call.duration_ms = Math.max(0, Date.parse(time) - Date.parse(call.started_at));
                call.status = data.error || data.message?.isError ? 'failed' : 'succeeded';
                activeCalls.delete(callId);
            }
        } else if (event.type === 'assistant/message') {
            modelCalls++;
            for (const [key, value] of Object.entries(sessionUsage(data.usage) ?? {})) {
                const current = counters.get(key) ?? { count: 0, total: 0 };
                counters.set(key, { count: current.count + 1, total: current.total + value });
            }
            summary =
                redactSessionText(
                    (data.message?.content ?? [])
                        .filter((c) => c?.type === 'text' && c.text)
                        .map((c) => String(c.text))
                        .join(' '),
                ).slice(0, 600) || 'Agent 消息（无可展示文本）';
        } else if (event.type === 'session/created') {
            summary = '会话创建';
        } else if (event.type === 'subagent/descriptor') {
            summary = `Agent：${redactSessionText(data.label ?? '未命名')}`;
        } else if (event.type === 'session/title') {
            summary = `标题：${redactSessionText(data.title ?? '').slice(0, 180)}`;
        }
        return { type: event.type, time, summary };
    });
    const usage = { ...evidence?.usage };
    let partial = false;
    for (const [key, field] of counters) {
        if (usage[key] != null) continue;
        // A partial sum of cost is misleading. Token subtotals are marked explicitly.
        if (key === 'cost_usd' && field.count < modelCalls) continue;
        usage[key] = field.total;
        partial ||= field.count < modelCalls;
    }
    if (partial) usage.partial = true;
    return {
        meta,
        target: events.length ? deepLinkTarget(meta) : null,
        timeline,
        tool_calls,
        prompt: evidence?.prompt ?? null,
        metrics:
            evidence || Object.keys(usage).length
                ? {
                      duration_ms: evidence?.duration_ms ?? null,
                      model_route: evidence?.model_route ?? null,
                      usage: Object.keys(usage).length ? usage : null,
                  }
                : null,
    };
}

const STAGE_ORDER = [
    'needs_human',
    'ready_observe',
    'triaging',
    'fixing',
    'fix_failed',
    'revising',
    'publishing',
    'pr_open',
    'discovered',
    'triage_error',
    'skipped',
    'superseded',
    'merged',
];

const maskToken = (tok) => (tok ? `glpat-****${tok.slice(-4)}` : null);

// Workshop page (UI v4): prompt cards are presentational metadata; the full
// text stays file-backed (prompts.source). Descriptions mirror the mode
// sections sliced by renderPrompt (worker: fix|revise, checker: fix|rescue).
const WORKSHOP_PROMPTS = {
    gate: [{ tag: 'gate', desc: '可修 / 不受理 / 转人工' }],
    worker: [
        { tag: 'fix', desc: '从零调查并实现' },
        { tag: 'revise', desc: '按审查意见改' },
    ],
    checker: [
        { tag: 'fix', desc: 'lit + 独立审查' },
        { tag: 'rescue', desc: '复核人工改动' },
    ],
};

// Latest archived session per role: newest <role>-r<N>-<stamp>.md across all
// issues. Reads only the front-matter block (ok/duration_ms/at/note).
function latestSessionByRole() {
    const cfg = loadConfig();
    const issuesDir = path.join(cfg.pipelineHome, 'issues');
    let dirs = [];
    try {
        dirs = readdirSync(issuesDir, { withFileTypes: true })
            .filter((d) => d.isDirectory() && /^\d+$/.test(d.name))
            .map((d) => d.name);
    } catch {
        return {};
    }
    const best = {};
    for (const n of dirs) {
        const sdir = path.join(issuesDir, n, 'sessions');
        let files = [];
        try {
            files = readdirSync(sdir).filter(
                (f) =>
                    /^(gate|worker|checker)-r\d+-\d{4}-\d{2}-\d{2}T/.test(f) && f.endsWith('.md'),
            );
        } catch {
            continue;
        }
        for (const f of files) {
            const role = f.slice(0, f.indexOf('-'));
            const p = path.join(sdir, f);
            let mtimeMs = 0;
            try {
                mtimeMs = statSync(p).mtimeMs;
            } catch {
                continue;
            }
            if (!best[role] || mtimeMs > best[role].mtimeMs)
                best[role] = { mtimeMs, number: Number(n), file: f, path: p };
        }
    }
    const out = {};
    for (const role of ['gate', 'worker', 'checker']) {
        const b = best[role];
        if (!b) {
            out[role] = null;
            continue;
        }
        const meta = { ok: null, duration_ms: null, at: null, note: '', model_route: '' };
        try {
            for (const line of readFileSync(b.path, 'utf8').split('\n').slice(0, 14)) {
                const m = line.match(/^(ok|duration_ms|at|note|model_route):\s?(.*)$/);
                if (m) meta[m[1]] = m[2];
            }
            if (meta.ok !== null) meta.ok = meta.ok === 'true';
        } catch {
            /* archiving is best-effort; display tolerates gaps */
        }
        out[role] = {
            number: b.number,
            file: b.file,
            ok: meta.ok,
            at: meta.at,
            duration_ms:
                meta.duration_ms != null && meta.duration_ms !== ''
                    ? Number(meta.duration_ms)
                    : null,
            note: meta.note,
            model_route: meta.model_route,
        };
    }
    return out;
}

async function workshopGet(services) {
    const cfg = loadConfig();
    const catalog = await providersCatalog(services.llm);
    return {
        providers: catalog.providers,
        note: catalog.note ?? null,
        routes: {
            gate: cfg.model_gate ?? '',
            worker: cfg.model_worker ?? '',
            checker: cfg.model_checker ?? '',
        },
        prompts: WORKSHOP_PROMPTS,
        sessions: latestSessionByRole(),
    };
}

async function providersCatalog(llm) {
    if (!llm || typeof llm.listProviders !== 'function') {
        return { providers: [], note: 'llm 服务不可用，模型列表来自 DSH 已配置的模型' };
    }
    const list = llm.listProviders() ?? [];
    const providers = await Promise.all(
        list.map(async (p) => {
            let models = [];
            try {
                models = await llm.listModels(p.id);
            } catch {
                models = [];
            }
            return {
                id: p.id,
                name: p.name || p.id,
                models: (models ?? []).map((m) => ({
                    id: m.id,
                    name: m.name || m.id,
                    reasoning: !!m.reasoning,
                })),
            };
        }),
    );
    return { providers };
}

function issueSummary(rec) {
    return {
        number: rec.number,
        title: rec.title,
        stage: stageOf(rec), // derived (design-v3 step 2): the stored field is gone
        url: rec.url,
        mr_url: rec.pr_url,
        fix_rounds: rec.fix_rounds ?? 0,
        revision_rounds: rec.revision_rounds ?? 0,
        updated_at: rec.updated_at,
        created_at: rec.created_at,
        last_error: rec.last_error ?? null,
        triage_verdict: rec.triage?.verdict ?? null,
        // v4 triage coordinates (dsbot-lessons §1.1): flat shape from digest.js
        // coordsFromVerdict — list-row P badge + detail coords line read this.
        triage_coords: rec.triage_coords ?? null,
        // Derived recent-activity line (status.js): the list row's second line.
        // stage says what the ticket waits for; status says what happened last.
        status: latestStatus(rec),
    };
}

function overview() {
    const state = loadState();
    const cfg = loadConfig();
    const issues = Object.values(state.tickets);
    const stages = {};
    for (const i of issues) {
        const st = stageOf(i);
        stages[st] = (stages[st] ?? 0) + 1;
    }
    const sorted = issues.sort(
        (a, b) =>
            STAGE_ORDER.indexOf(stageOf(a)) - STAGE_ORDER.indexOf(stageOf(b)) ||
            b.updated_at.localeCompare(a.updated_at),
    );
    return {
        stages,
        issues: sorted.map(issueSummary),
        active:
            issues.find((i) =>
                ['triaging', 'fixing', 'revising', 'publishing'].includes(stageOf(i)),
            ) ?? null,
        next_action: planNext(loadState()), // read-only: the panel view never advances/parks
        history: (state.history ?? []).slice(-10).reverse(),
        auth: { gitlab: gitlabConfigured() ? 'token-present' : 'token-missing' },
        paused: Boolean(cfg.paused),
        publish_mode: String(cfg.publishMode ?? 'auto'),
        lock: lockInfo(),
        // L8 (HealthBoard lesson): only entries with >=3 consecutive failures surface;
        // the next success clears each entry.
        problems: healthProblems(),
        // Write-ahead effects queue (design-v2 §7 item 8): pending/dead counts for the
        // health strip; dead rows need the human.
        effects: effectsSummary(),
        // review-watch (no-admin pull path, webhook-design.md@git-history §备选): last
        // successful cron check from the health entry; the strip flags staleness
        // when the crontab dies (accelerant gone → only the 60min poll remains).
        review_watch: (() => {
            const e = healthSnapshot().review_watch;
            return e
                ? { seen: true, last_ok_at: e.last_ok_at ?? null, fails: e.fails ?? 0 }
                : { seen: false };
        })(),
        // Webhook (webhook-design.md@git-history): last received + 24h counters from the
        // event log; warn = secret set, an MR is open, but nothing arrived for
        // 2× the (fallback) review poll — the hook is probably misconfigured.
        webhook: (() => {
            const ws = webhookStats();
            const openMR = issues.some((i) => stageOf(i) === 'pr_open');
            const staleMs = 2 * (cfg.reviewPollMinutes ?? 60) * 60_000;
            const last = ws.last_at ? new Date(ws.last_at).getTime() : 0;
            return {
                ...ws,
                url: cfg.webhookPublicUrl,
                warn: Boolean(ws.configured && openMR && (!last || Date.now() - last > staleMs)),
            };
        })(),
        config: {
            upstream: cfg.upstreamRepo,
            gitlab: `${cfg.gitlabUrl}/${cfg.gitlabProject}`,
            lit_target: cfg.litTarget,
            poll_minutes: { issue: cfg.issuePollMinutes, review: cfg.reviewPollMinutes },
        },
        generated_at: new Date().toISOString(),
    };
}

function issueDetail(number) {
    const state = loadState();
    const rec = resolveTicket(state, number);
    if (!rec) throw new Error(`issue #${number} not in pipeline state`);
    const logPath = path.join(loadConfig().pipelineHome, 'issues', String(number), 'log.md');
    let log = null;
    try {
        log = existsSync(logPath) ? readFileSync(logPath, 'utf8') : null;
    } catch {
        /* ignore */
    }
    // Worktree artifacts (only present once a fix has started).
    let worktree = {
        dir: rec.worktree ?? null,
        branch: rec.branch ?? null,
        diff_stat: null,
        changed_files: 0,
        // Structured rows for the detail-page worktree block (path × side, with
        // porcelain status + numstat) — the diff deep-link seeds per row.
        changes: [],
        // repo_root: better-sidebar 的 SidebarDiffRef 用它把仓库相对路径落到
        // 磁盘；linked worktree 本身就是 repo root，指向 worktree 自身最准确。
        repo_root: null,
    };
    if (rec.worktree && existsSync(rec.worktree)) {
        try {
            const stat = diffStat(rec.worktree);
            worktree.diff_stat = stat || null;
            worktree.changed_files = stat ? stat.trimEnd().split('\n').length : 0;
            worktree.changes = changeList(rec.worktree);
            worktree.repo_root = rec.worktree;
        } catch {
            /* worktree broken; keep nulls */
        }
    }
    // Files in the issue dir (issue.json, upstream-package.md, ...)
    const dir = path.join(loadConfig().pipelineHome, 'issues', String(number));
    const files = (() => {
        try {
            return existsSync(dir) ? readdirSync(dir) : [];
        } catch {
            return [];
        }
    })();
    // Session archives (Q31): newest first, read-only via the 'session' method.
    // design-v4 C1: .md archives carry the rendered trajectory; the matching .jsonl
    // files are the raw event streams (same session id).
    const sessionsDir = path.join(dir, 'sessions');
    const sessionFiles = (() => {
        try {
            return existsSync(sessionsDir) ? readdirSync(sessionsDir) : [];
        } catch {
            return [];
        }
    })();
    const sessions = sessionFiles
        .filter((f) => f.endsWith('.md'))
        .sort()
        .reverse();
    const transcripts = sessionFiles
        .filter((f) => f.endsWith('.jsonl'))
        .sort()
        .reverse();
    // design-v4 C3: the role sessions with everything the client needs to open
    // one in the DSH workspace (deep link). Metadata comes from the captured
    // header events, so old transcripts work too.
    const roleSessions = sessionArchiveIds(sessionFiles)
        .map((id) => {
            const meta = listedSession(number, id);
            let bytes = 0;
            try {
                bytes = statSync(path.join(sessionsDir, `${id}.jsonl`)).size;
            } catch {
                /* gone */
            }
            return { ...meta, bytes, target: deepLinkTarget(meta) };
        })
        .sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)));
    return {
        ...rec,
        stage: stageOf(rec),
        status: latestStatus(rec),
        events: (rec.events ?? []).slice().reverse(),
        log,
        worktree,
        issue_files: files,
        sessions,
        transcripts,
        role_sessions: roleSessions,
    };
}

function configGet() {
    const cfg = loadConfig();
    const fileValues = readUiConfigRaw();
    const entries = {};
    for (const [key, spec] of Object.entries(SCHEMA)) {
        const value =
            spec.group === 'readonly'
                ? spec.envName
                    ? (process.env[spec.envName] ?? spec.default)
                    : spec.default
                : cfg[key];
        entries[key] = {
            label: spec.label,
            group: spec.group,
            type: spec.type,
            value: String(value),
            from:
                spec.group === 'readonly'
                    ? 'readonly'
                    : fileValues[key] !== undefined
                      ? 'file'
                      : ENV_NAMES[key] && process.env[ENV_NAMES[key]]
                        ? 'env'
                        : 'default',
            env_name: ENV_NAMES[key] ?? spec.envName ?? null,
            editable: spec.group !== 'readonly',
        };
    }
    return {
        entries,
        token: {
            masked: maskToken(readGitlabToken()),
            file: homedir() + '/.llvm-pipeline-gitlab-token',
        },
        webhook: {
            masked: maskSecret(readWebhookSecret()),
            file: homedir() + '/.llvm-pipeline-gitlab-webhook-secret',
            url: cfg.webhookPublicUrl,
        },
        config_file: uiConfigFilePath(),
    };
}

async function configTest() {
    const cfg = loadConfig();
    const results = await Promise.allSettled([
        (async () => {
            const items = await listUpstreamIssues();
            return {
                name: 'GitHub (匿名 REST)',
                ok: true,
                detail: `可达，搜索返回 ${items.length} 条候选 issue`,
            };
        })(),
        (async () => {
            if (!readGitlabToken())
                throw new Error(
                    'token 缺失：请写入 ~/.llvm-pipeline-gitlab-token 或设置 GITLAB_TOKEN',
                );
            const project = await getProject();
            return {
                name: 'GitLab (PAT)',
                ok: true,
                detail: `项目可达：${project.path_with_namespace} (id ${project.id})`,
            };
        })(),
        (async () => {
            if (!readWebhookSecret())
                throw new Error(
                    'webhook secret 缺失：配置页可一键生成并写入 ~/.llvm-pipeline-gitlab-webhook-secret',
                );
            return {
                name: 'Webhook secret (本地)',
                ok: true,
                detail: '已配置；GitLab 侧需在项目 Settings → Webhooks 填同一 secret',
            };
        })(),
        (async () => {
            // IM (dsbot-lessons §1.5): presence/shape check only — a probe would spam
            // the whole group chat. Real delivery health lives on the 'im' health entry.
            const url = String(cfg.imWebhookUrl ?? '').trim();
            const kind = String(cfg.imWebhookKind ?? 'feishu').trim();
            if (!url)
                return { name: 'IM 通知', ok: true, detail: '未配置（留空禁用，仅邮件通道）' };
            if (!['feishu', 'dingtalk', 'wecom'].includes(kind))
                throw new Error(`IM 机器人类型未知：${kind}（支持 feishu/dingtalk/wecom）`);
            if (!/^https?:\/\//.test(url)) throw new Error('IM webhook 地址需要是 http(s) URL');
            return {
                name: `IM 通知（${kind}）`,
                ok: true,
                detail: '已配置；投递状态看总览系统问题的 im 项',
            };
        })(),
    ]);
    return results.map((r) =>
        r.status === 'fulfilled'
            ? r.value
            : {
                  name: String(r.reason?.message ?? '').includes('webhook')
                      ? 'Webhook secret (本地)'
                      : String(r.reason?.message ?? '').includes('IM ')
                        ? 'IM 通知'
                        : r.reason?.message?.includes('token')
                          ? 'GitLab (PAT)'
                          : 'GitHub (匿名 REST)',
                  ok: false,
                  detail: String(r.reason?.message ?? r.reason).slice(0, 300),
              },
    );
}

// Advance one step (agreed Q18, option a): manually deliver the pipeline session's
// own tick prompt by running its existing scheduled task — identical effect to
// waiting for the 6h tick, minus the wait. Auto-detects the task by its prompt
// mentioning llvm_pipeline_next_action, unless body.taskId names one explicitly.
async function advance(schedule, body = {}) {
    if (!schedule) {
        return {
            ok: false,
            reason: 'schedule service unavailable in this profile (need the web profile bundle)',
        };
    }
    let task = null;
    if (body.taskId) {
        const view = await schedule.view({ id: body.taskId }).catch(() => null);
        task = view && view.id === body.taskId ? view : null;
    } else {
        const page = await schedule.list({ active: true, limit: 100 });
        // design-v3 step 3: the tick prompt should call llvm_pipeline_tick; the old
        // next_action prompt still drives (minus the park transition) and is accepted.
        task =
            (page.items ?? []).find((t) =>
                /llvm_pipeline_(tick|next_action)/.test(t.prompt ?? ''),
            ) ?? null;
    }
    if (!task) {
        return {
            ok: false,
            reason: '未找到流水线 tick 任务（prompt 需包含 llvm_pipeline_tick，或旧的 llvm_pipeline_next_action）；请在设置里为本 UI 建一个 15min tick 任务',
        };
    }
    const result = await schedule.run({ id: task.id });
    if (result && typeof result === 'object' && result.code === 'schedule_execution_pending') {
        return {
            ok: false,
            reason: '该任务的上一次投递仍在执行中，稍后再试',
            task: { id: task.id, title: task.title },
        };
    }
    return {
        ok: true,
        task: { id: task.id, title: task.title },
        delivered_at: result?.scheduledAt ?? null,
    };
}

function setToken(token) {
    if (!token) throw new Error('token 为空');
    const file = homedir() + '/.llvm-pipeline-gitlab-token';
    writeFileSync(file, token + '\n', { mode: 0o600 });
    chmodSync(file, 0o600); // writeFileSync mode only applies at creation; keep an existing file at 0600
    return { ok: true, masked: maskToken(readGitlabToken()) };
}

export async function dispatch(method, body = {}, services = {}) {
    switch (method) {
        case 'status':
            return overview();
        case 'issue':
            return issueDetail(Number(body.number));
        // Model catalog for the workshop route pickers: registered LLM providers +
        // their advertised models (ctx.llm.listModels is adapter-backed and may fail
        // per provider — degrade to an empty list, the UI falls back to free text).
        case 'providers':
            return providersCatalog(services.llm);
        case 'config.get':
            return configGet();
        case 'config.set':
            return { saved: writeUiConfig(body.values) };
        // Token never rides in ui-config.json (agreed Q13): written to the 0600 file,
        // never read back in full — the UI only ever sees the masked form.
        case 'config.setToken':
            return setToken(String(body.token ?? '').trim());
        case 'config.test':
            return configTest();
        case 'poll':
            return pollUpstreamIssues();
        case 'advance':
            return advance(services.schedule, body);
        // GitLab webhook receiver (webhook-design.md@git-history): verify secret → log →
        // nudge the matching ticket → try to deliver a tick immediately via the
        // panel's own advance() path (same scheduled task, same effect as waiting).
        // Non-200 statuses ride __status; the index.js wrapper unwraps it.
        // Alias: the externally configured URL path is hyphen style (webhookPublicUrl
        // default http://…/api/gitlab-webhook, and the operator pastes that URL into
        // GitLab verbatim) while action names are underscore style. Without the alias
        // every real webhook delivery 500s — which GitLab retries, per design.
        case 'gitlab_webhook':
        case 'gitlab-webhook': {
            const out = await handleWebhook(body, services.headers?.['x-gitlab-token']);
            if (out.action === 'nudged' && out.tick === 'triggered') {
                out.tick_delivery = await advance(services.schedule, {});
            }
            return out;
        }
        // Secret management: paste-your-own or one-click generate. The plaintext is
        // shown ONCE in the response (the operator must paste it into GitLab) and
        // never echoed again — afterwards only the masked form exists.
        case 'config.setWebhookSecret':
            return setWebhookSecret(String(body.secret ?? ''));
        case 'config.generateWebhookSecret': {
            const secret = generateSecret();
            const saved = setWebhookSecret(secret);
            return { ...saved, secret };
        }
        // Rescue (Q20-A): UI marks the request; the tick session picks it up via
        // computeNextAction (action: resume_issue) — the UI never runs agents itself.
        case 'resume': {
            // L2: the flag write races with tick sessions' save cycles — take the lock.
            return withLock(
                async () => {
                    const rec = resolveTicket(loadState(), Number(body.number));
                    if (!rec) throw new Error(`issue #${body.number} not in pipeline state`);
                    // stageOf, not rec.stage: the stored stage field is GONE since schema v4
                    // (migration deletes it), so the old rec.stage check compared undefined
                    // and the rescue button failed 100% of the time (2026-11-27).
                    const stage = stageOf(rec);
                    if (stage !== 'needs_human')
                        throw new Error(
                            `issue #${body.number} is at stage ${stage}; only needs_human can be resumed`,
                        );
                    withTx((tx) => tx.rescueRequested(rec.id, String(body.note ?? '')));
                    return {
                        ok: true,
                        number: Number(body.number),
                        next_tick_will: 'resume_issue',
                    };
                },
                { timeoutMs: 5000 },
            );
        }
        // L4: paused is a normal (hidden-group) config key; the panel button writes it
        // through the same file path as every other setting — one write path.
        case 'pause.set': {
            writeUiConfig({ paused: Boolean(body.paused) });
            return { ok: true, paused: Boolean(body.paused) };
        }
        // L8 action: reset dead effect rows to pending; the next tick re-drives them.
        case 'effects.retry':
            return { ok: true, reset: await withLock(() => resetDead(), { timeoutMs: 5000 }) };
        case 'summary': {
            const { dailySummary } = await import('./notify.js');
            return dailySummary();
        }
        // Workshop page (Q24/Q29): prompts are file-backed; UI is read-only and shows
        // the git-tracked source with mtime — editing happens in the files themselves.
        case 'prompts.list':
            return { roles: listPromptRoles() };
        case 'workshop.get':
            return workshopGet(services);
        case 'prompts.source': {
            const source = readPromptSource(String(body.role ?? ''));
            if (source === null) throw new Error(`no prompt file for role ${body.role}`);
            return { role: body.role, source };
        }
        case 'reader': {
            // Content reader (UI v4): the full text of ONE issue artifact, rendered as
            // markdown in the panel's third column. kinds: log | pr | card | session.
            // 'card' for an inbox ticket reads the local card artifact; for a github
            // ticket it fetches the upstream issue body on demand (read-only REST).
            if (String(body.kind ?? 'log') === 'prompt') {
                // Workshop prompt view: raw file text (comments + mode markers included, Q29-A).
                const role = String(body.role ?? '');
                const src = readPromptSource(role);
                return {
                    kind: 'prompt',
                    role,
                    title: `Prompt — ${role}`,
                    md: src ?? `# Prompt — ${role}\n\n（提示词文件不存在：${role}）`,
                };
            }
            const number = Number(body.number);
            const state = loadState();
            const rec = resolveTicket(state, number);
            if (!rec) throw new Error(`issue #${number} not in pipeline state`);
            const dir = path.join(loadConfig().pipelineHome, 'issues', String(number));
            const read = (p) => {
                try {
                    return existsSync(p) ? readFileSync(p, 'utf8') : null;
                } catch {
                    return null;
                }
            };
            const kind = String(body.kind ?? 'log');
            if (kind === 'log') {
                const md = read(path.join(dir, 'log.md'));
                return {
                    number,
                    kind,
                    title: `修复日志 — #${number}`,
                    md: md ?? `# 修复日志 — #${number}\n\n（尚无 log.md：还没有跑过修复轮。）`,
                };
            }
            if (kind === 'digest') {
                // v4 triage digest (dsbot-lessons §1.1): the evidence-first snapshot the
                // gate judged from — regenerated on every triage.
                const md = read(path.join(dir, 'digest.md'));
                return {
                    number,
                    kind,
                    title: `分诊摘要 — #${number}`,
                    md: md ?? `# 分诊摘要 — #${number}\n\n（尚未生成：分诊时自动产出。）`,
                };
            }
            if (kind === 'pr') {
                const md = read(path.join(dir, 'upstream-pr.md'));
                return {
                    number,
                    kind,
                    title: `PR 材料 — #${number}`,
                    md: md ?? `# PR 材料 — #${number}\n\n（尚未生成：进入发布阶段后自动产出。）`,
                };
            }
            if (kind === 'card') {
                if (rec.source === 'inbox' || rec.source === 'internal') {
                    let md = null;
                    const raw = read(path.join(dir, 'issue.json'));
                    if (raw) {
                        try {
                            const j = JSON.parse(raw);
                            md = `# ${j.title ?? '#' + number}\n\n${j.body ?? ''}`;
                        } catch {
                            /* ignore */
                        }
                    }
                    return {
                        number,
                        kind,
                        title: `需求原文 — #${number}`,
                        md: md ?? `# 需求原文 — #${number}\n\n（本地卡片缺失。）`,
                    };
                }
                const up = await githubIssues.issueState(number).catch(() => null);
                return {
                    number,
                    kind,
                    title: `需求原文 — #${number}`,
                    md: up
                        ? `# ${up.title ?? ''}\n\n${up.body ?? '（上游 issue 无正文。）'}`
                        : `# 需求原文 — #${number}\n\n（上游读取失败，稍后再试。）`,
                };
            }
            if (kind === 'session') {
                const name = String(body.file ?? '');
                if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error('bad session file name');
                const p = path.join(dir, 'sessions', name);
                if (!existsSync(p)) throw new Error('session file not found');
                // design-v4 C1: a .jsonl file is the RAW event stream of one role session
                // (reasoning / tool calls / tool results) — show it verbatim, capped.
                if (name.endsWith('.jsonl')) {
                    const raw = readFileSync(p, 'utf8');
                    const lines = raw.split('\n').filter(Boolean);
                    const shown = lines.slice(0, 400).join('\n');
                    const md =
                        `# 原始事件流 — ${name}\n\n` +
                        `共 ${lines.length} 条事件（显示前 ${Math.min(lines.length, 400)} 条）。\n\n` +
                        '```json\n' +
                        shown +
                        '\n```\n';
                    return { number, kind, file: name, title: `原始事件 — ${name}`, md };
                }
                return {
                    number,
                    kind,
                    file: name,
                    title: `${name} — #${number}`,
                    md: readFileSync(p, 'utf8'),
                };
            }
            throw new Error(`unknown reader kind ${kind}`);
        }
        case 'sessions': {
            const cfg = loadConfig();
            const state = loadState();
            let dirs = [];
            try {
                dirs = readdirSync(path.join(cfg.pipelineHome, 'issues'), { withFileTypes: true })
                    .filter((d) => d.isDirectory() && /^\d+$/.test(d.name))
                    .map((d) => Number(d.name));
            } catch {}
            const out = [];
            for (const number of dirs) {
                const dir = path.join(cfg.pipelineHome, 'issues', String(number), 'sessions');
                let files = [];
                try {
                    files = readdirSync(dir);
                } catch {
                    continue;
                }
                const rec = Object.values(state.tickets).find((x) => Number(x.number) === number);
                for (const id of sessionArchiveIds(files)) {
                    const meta = listedSession(number, id);
                    out.push({
                        ...meta,
                        number,
                        issue_title: rec?.title ?? `LLVM Issue #${number}`,
                        target: deepLinkTarget(meta),
                        file: meta.events ? `${id}.jsonl` : null,
                    });
                }
            }
            return out.sort((a, b) =>
                String(b.started_at ?? '').localeCompare(String(a.started_at ?? '')),
            );
        }
        case 'session_detail': {
            const number = Number(body.number);
            const sessionId = String(body.session_id ?? '');
            if (!Number.isSafeInteger(number) || number < 0 || !validSessionId(sessionId))
                throw new Error('invalid session id');
            const detail = capturedSessionDetail(number, sessionId);
            if (
                !['gate', 'worker', 'checker'].includes(detail.meta.role) ||
                (!detail.timeline.length &&
                    !detail.prompt &&
                    !sessionId.startsWith(`llvm-issue-${number}-`))
            )
                throw new Error('invalid session id');
            return detail;
        }
        case 'session': {
            // Read-only replay of one archived agent session (Q31).
            const number = Number(body.number);
            const name = String(body.file ?? '');
            if (!/^[A-Za-z0-9._-]+$/.test(name)) throw new Error('bad session file name');
            const p = path.join(
                loadConfig().pipelineHome,
                'issues',
                String(number),
                'sessions',
                name,
            );
            if (!existsSync(p)) throw new Error('session file not found');
            return { number, file: name, content: readFileSync(p, 'utf8') };
        }
        default:
            throw new Error(`unknown method ${method}`);
    }
}
