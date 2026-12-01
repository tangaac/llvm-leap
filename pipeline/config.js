// Pipeline configuration. Priority (agreed UI design, 2026-11-24): ui-config.json > env > built-in default.
// The file is re-read on access (short TTL cache) so UI edits take effect without a DSH restart.
// The GitLab token deliberately does NOT live here: it stays in GITLAB_TOKEN env or
// ~/.llvm-pipeline-gitlab-token (0600), and the UI never echoes it in full.
import { homedir } from 'node:os';
import path from 'node:path';
import { readFileSync, writeFileSync, renameSync, mkdirSync, statSync } from 'node:fs';

const env = (name, fallback) => process.env[name] ?? fallback;

export const pipelineHomeDefault = path.join(homedir(), 'tangyan', 'llvm-pipeline');

// Where the UI config file itself lives. Chicken-and-egg: resolved from env only
// (the file cannot move itself), so LLVM_PIPELINE_HOME remains env-only.
const uiConfigFile = () =>
    path.join(env('LLVM_PIPELINE_HOME', pipelineHomeDefault), 'ui-config.json');
export const uiConfigFilePath = uiConfigFile;

// Schema: every overridable key with its type, default and UI grouping.
// groups: connection (UI top level), advanced (UI collapsed), readonly (display only).
const SCHEMA = {
    upstreamRepo: {
        type: 'string',
        default: 'llvm/llvm-project',
        group: 'advanced',
        label: '上游仓库',
    },
    gitlabUrl: {
        type: 'string',
        default: 'http://ai-gitlab.loongnix.cn',
        group: 'connection',
        label: 'GitLab 地址',
    },
    gitlabProject: {
        type: 'string',
        default: 'sysdev-compiler-team/llvm-project',
        group: 'connection',
        label: 'GitLab 项目',
    },
    gitlabTargetBranch: {
        type: 'string',
        default: 'main',
        group: 'connection',
        label: 'MR 目标分支',
    },
    // L5 (superagent accept mode off/observe/auto): off refuses to publish; observe
    // generates the package + local commit but never touches the remote (proactive
    // work recorded, not done); auto is the normal path.
    publishMode: {
        type: 'string',
        default: 'auto',
        group: 'connection',
        label: '发布模式（auto / observe / off）',
    },
    pipelineHome: {
        type: 'string',
        default: pipelineHomeDefault,
        group: 'advanced',
        label: '流水线数据目录',
    },
    mainCheckout: {
        type: 'string',
        default: path.join(homedir(), 'tangyan', 'llvm-project'),
        group: 'advanced',
        label: '主检出目录',
    },
    buildRoot: {
        type: 'string',
        default: path.join(pipelineHomeDefault, 'builds'),
        group: 'advanced',
        label: '构建目录根',
    },
    issuePollMinutes: {
        type: 'number',
        default: 360,
        group: 'advanced',
        label: 'issue 轮询间隔（分）',
    },
    // supersedeCheckMinutes was removed (2026-11-27): the supersede check rides
    // every process_review (webhook nudge or review poll) — a separate cadence
    // would only DELAY dup-PR detection, so the key was dead config.
    // Q6 (webhook design 2026-11-25): the webhook accelerates review pickup to
    // seconds; this poll is now only the FALLBACK (worst-case latency if the hook
    // silently dies), so it loosened 15 → 60.
    reviewPollMinutes: {
        type: 'number',
        default: 60,
        group: 'advanced',
        label: 'MR 审阅轮询间隔（分）',
    },
    // worktree 生命周期（2026-12-01 设计评审）：孤儿工作树首见后到可回收的宽限
    // 期；dirty 树永不自动回收，宽限期内只能看。P3 对账/回收的调参入口。
    worktreeGraceDays: {
        type: 'number',
        default: 7,
        group: 'advanced',
        label: '工作树回收宽限期（天）',
    },
    // Webhook (webhook-design.md@git-history): the URL the operator pastes into GitLab
    // Settings → Webhooks. Shown/copyable in the panel; editable because the host
    // IP/port may change.
    webhookPublicUrl: {
        type: 'string',
        default: 'http://10.40.61.241:5869/llvm-pipeline/api/gitlab-webhook',
        group: 'connection',
        label: 'Webhook 回调 URL（GitLab → 本机）',
    },
    // IM notifications (dsbot-lessons §1.5): outbound-only group-bot webhook.
    // Feishu/DingTalk/WeCom all accept a plain HTTPS POST; empty URL = disabled.
    imWebhookUrl: {
        type: 'string',
        default: '',
        group: 'connection',
        label: 'IM webhook 地址（飞书/钉钉/企微机器人，留空禁用）',
        nullable: true,
    },
    imWebhookKind: {
        type: 'string',
        default: 'feishu',
        group: 'connection',
        label: 'IM 机器人类型（feishu / dingtalk / wecom）',
    },
    labels: {
        type: 'string',
        default: 'backend:loongarch',
        group: 'advanced',
        label: 'GitHub labels（逗号分隔）',
    },
    keyword: { type: 'string', default: 'LoongArch', group: 'advanced', label: '标题关键词' },
    maxAutoFixRounds: { type: 'number', default: 2, group: 'advanced', label: '自动修复轮数上限' },
    issueBudgetUsd: {
        type: 'number',
        default: 20,
        group: 'advanced',
        label: '单 issue 预算（USD）',
    },
    litTarget: {
        type: 'string',
        default: 'check-llvm-codegen-loongarch',
        group: 'advanced',
        label: 'lit 质量门目标',
    },
    // Per-role model routes (Q23-B, design-v3 §3: three roles). "provider/model",
    // empty = inherit the parent session. Wired via SubagentStartRequest.agentOptions.
    model_gate: {
        type: 'string',
        default: '',
        group: 'workshop',
        label: 'gate 模型路由（provider/model@思考档位，留空继承）',
    },
    model_worker: {
        type: 'string',
        default: '',
        group: 'workshop',
        label: 'worker 模型路由（provider/model@思考档位，留空继承）',
    },
    model_checker: {
        type: 'string',
        default: '',
        group: 'workshop',
        label: 'checker 模型路由（provider/model@思考档位，留空继承）',
    },
    // Email notifications (Q14-C/Q28-C): local mailx delivery verified; set a real
    // address/relay here when one is available. Empty = disabled (outbox fallback only).
    notify_email_to: {
        type: 'string',
        default: 'llvm-ci@localhost',
        group: 'advanced',
        label: '通知邮箱收件地址（留空禁用）',
        nullable: true,
    },
    notify_email_from: {
        type: 'string',
        default: 'llvm-pipeline@localhost',
        group: 'advanced',
        label: '通知邮箱发件地址',
    },
    // L1 (jwangkun fork lesson): the pipeline's own GitLab account. Its MR notes never
    // drive revision rounds — an agent must never be woken by its own output.
    ciBotLogin: {
        type: 'string',
        default: 'llvm-la-ci',
        group: 'advanced',
        label: 'CI 账号用户名（MR 轮询忽略其评论）',
    },
    // L10: an active stage whose latest *_started event is older than this is treated
    // as an interrupted run; the next agent prompt carries a recovery note.
    recoveryStaleMinutes: {
        type: 'number',
        default: 30,
        group: 'advanced',
        label: '中断恢复判定阈值（分钟）',
    },
    // L4: pause dispatch but keep recording. Toggled from the panel button (ui-api
    // pause.set); group 'hidden' keeps it out of the config form (a boolean text
    // field invites typos).
    paused: {
        type: 'boolean',
        default: false,
        group: 'hidden',
        label: '暂停流水线（记录照常，分发停止）',
    },
    // Env-only or constant: shown read-only in the UI, never written to the file.
    gitUserName: {
        type: 'string',
        default: 'llvm-la-ci',
        group: 'readonly',
        label: '提交用户名',
        envName: 'LLVM_PIPELINE_GIT_USER',
    },
    gitUserEmail: {
        type: 'string',
        default: 'ci@llvm-la.org',
        group: 'readonly',
        label: '提交邮箱',
        envName: 'LLVM_PIPELINE_GIT_EMAIL',
    },
    revisionNoDiffStop: {
        type: 'boolean',
        default: true,
        group: 'readonly',
        label: '修订无实质 diff 即停（Q11）',
    },
};

// Env var names that map to editable keys (file wins over env).
const ENV_NAMES = {
    upstreamRepo: 'LLVM_PIPELINE_UPSTREAM_REPO',
    gitlabUrl: 'LLVM_PIPELINE_GITLAB_URL',
    gitlabProject: 'LLVM_PIPELINE_GITLAB_PROJECT',
    gitlabTargetBranch: 'LLVM_PIPELINE_GITLAB_TARGET_BRANCH',
    pipelineHome: 'LLVM_PIPELINE_HOME',
    mainCheckout: 'LLVM_PIPELINE_MAIN_CHECKOUT',
    buildRoot: 'LLVM_PIPELINE_BUILD_ROOT',
    issuePollMinutes: 'LLVM_PIPELINE_ISSUE_POLL_MINUTES',
    reviewPollMinutes: 'LLVM_PIPELINE_REVIEW_POLL_MINUTES',
    worktreeGraceDays: 'LLVM_PIPELINE_WORKTREE_GRACE_DAYS',
    webhookPublicUrl: 'LLVM_PIPELINE_WEBHOOK_PUBLIC_URL',
    imWebhookUrl: 'LLVM_PIPELINE_IM_WEBHOOK_URL',
    imWebhookKind: 'LLVM_PIPELINE_IM_WEBHOOK_KIND',
    labels: 'LLVM_PIPELINE_LABELS',
    keyword: 'LLVM_PIPELINE_KEYWORD',
    maxAutoFixRounds: 'LLVM_PIPELINE_MAX_AUTO_FIX_ROUNDS',
    issueBudgetUsd: 'LLVM_PIPELINE_ISSUE_BUDGET_USD',
    litTarget: 'LLVM_PIPELINE_LIT_TARGET',
    publishMode: 'LLVM_PIPELINE_PUBLISH_MODE',
    ciBotLogin: 'LLVM_PIPELINE_CI_BOT_LOGIN',
    recoveryStaleMinutes: 'LLVM_PIPELINE_RECOVERY_STALE_MINUTES',
};

const cast = {
    string: (v) => String(v),
    number: (v) => Number(v),
    boolean: (v) => Boolean(v),
};

function coerce(key, raw) {
    const spec = SCHEMA[key];
    if (raw === '' && spec.nullable) return ''; // "leave empty to disable" keys keep ''
    if (spec.type === 'number') {
        const n = Number(raw);
        return Number.isFinite(n) ? n : spec.default;
    }
    if (spec.type === 'boolean') return Boolean(raw);
    const s = String(raw);
    return s === '' ? spec.default : s;
}

// Derived keys that depend on other keys (labels split, buildRoot default tracks
// pipelineHome, publishMode clamped to the known set).
function derive(merged) {
    return {
        ...merged,
        labels: String(merged.labels)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        buildRoot: String(merged.buildRoot).trim() || path.join(merged.pipelineHome, 'builds'),
        publishMode: ['auto', 'observe', 'off'].includes(merged.publishMode)
            ? merged.publishMode
            : 'auto',
    };
}

let cache = { at: 0, config: null, fileValues: null };
const CACHE_MS = 1000;

// Raw file values (only keys actually written by the UI).
export function readUiConfigRaw() {
    try {
        const parsed = JSON.parse(readFileSync(uiConfigFile(), 'utf8'));
        const out = {};
        for (const key of Object.keys(SCHEMA)) {
            if (parsed[key] !== undefined) out[key] = coerce(key, parsed[key]);
        }
        return out;
    } catch {
        return {};
    }
}

function fileMtime() {
    try {
        return statSync(uiConfigFile()).mtimeMs;
    } catch {
        return 0;
    }
}

export function loadConfig() {
    const mtime = fileMtime();
    if (cache.config && mtime === cache.at) return cache.config;
    const fileValues = readUiConfigRaw();
    const merged = {};
    for (const [key, spec] of Object.entries(SCHEMA)) {
        if (spec.group === 'readonly') {
            // readonly keys are env-or-default only (never persisted).
            merged[key] = spec.envName
                ? cast[spec.type](env(spec.envName, spec.default))
                : spec.default;
            continue;
        }
        const fromFile = fileValues[key];
        if (fromFile !== undefined) {
            merged[key] = fromFile;
            continue;
        }
        const envName = ENV_NAMES[key];
        if (envName && process.env[envName] !== undefined && process.env[envName] !== '') {
            merged[key] = coerce(key, process.env[envName]);
            continue;
        }
        merged[key] = cast[spec.type](spec.default);
    }
    const config = derive(merged);
    cache = { at: mtime, config, fileValues };
    return config;
}

// Write UI values to ui-config.json (atomic-ish). Only editable keys are accepted.
export function writeUiConfig(values) {
    const current = readUiConfigRaw();
    for (const [key, raw] of Object.entries(values ?? {})) {
        const spec = SCHEMA[key];
        if (!spec || spec.group === 'readonly') continue;
        current[key] = coerce(key, raw);
    }
    const file = uiConfigFile();
    mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + '.tmp';
    writeFileSync(tmp, JSON.stringify(current, null, 2) + '\n');
    renameSync(tmp, file);
    cache = { at: 0, config: null, fileValues: null };
    return readUiConfigRaw();
}

// Live view: every `import { config } from './config.js'` keeps working, but each
// property access reflects the current file (UI edits apply immediately).
export const config = new Proxy(
    {},
    {
        get(_target, key) {
            if (typeof key !== 'string') return undefined;
            if (key === 'then') return undefined; // stay thenable-free
            const c = loadConfig();
            return c[key];
        },
        has(_target, key) {
            return key in loadConfig();
        },
        ownKeys() {
            return Reflect.ownKeys(loadConfig());
        },
        getOwnPropertyDescriptor(_t, key) {
            const c = loadConfig();
            if (!(key in c)) return undefined;
            return { configurable: true, enumerable: true, value: c[key] };
        },
    },
);

export { SCHEMA, ENV_NAMES };

export const stateFile = () => path.join(loadConfig().pipelineHome, 'pipeline-state.json');
export const worktreeDir = (issue) =>
    path.join(loadConfig().pipelineHome, 'worktrees', `issue-${issue}`);
export const branchName = (issue) => `ai/llvm-issue-${issue}`;
export const issueDir = (issue) => path.join(loadConfig().pipelineHome, 'issues', String(issue));
// Internal requirement cards land here as .json/.md files (Q15-A); poll ingests them.
export const inboxDir = () => path.join(loadConfig().pipelineHome, 'inbox');
// Internal cards use a 900000+ number namespace that cannot collide with GitHub issues.
export const INTERNAL_NUMBER_BASE = 900000;
