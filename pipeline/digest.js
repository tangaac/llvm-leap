// Digest snapshot (dsbot-lessons.md §1.1@git-history, from the DS-Bot issue-triage skill):
// build a compact, evidence-first digest of a ticket BEFORE any model call, so the
// gate judges from a structured summary instead of a raw title+body. One file per
// ticket: issues/<N>/digest.md — regenerated on every triage because facts go stale
// (new comments, new referencing PRs, state flips).
//
// Boundary we keep (differs from DS-Bot on purpose): our upstream is READ-ONLY.
// DS-Bot's "needs-info → ask + 14d deadline" and "duplicate → close with link"
// actions degrade here into classification facts (skip_reason + evidence) for the
// human to act on — we never post upstream comments and never close upstream issues.
//
// Structure: renderDigest(facts) is pure (unit-tested); buildDigest(rec, deps)
// fetches and writes, with the GitHub reads injectable so tests run offline.
import { readIssueFile, writeIssueFile } from './state.js';
import { githubIssues } from './sources/github-issues.js';

const BODY_CAP = 1200;
const COMMENT_EXCERPT_CAP = 280;
const COMMENT_MAX = 10;

const excerpt = (text, cap) => {
    const s = String(text ?? '')
        .replace(/\r/g, '')
        .trim();
    if (!s) return '(empty)';
    return s.length > cap ? s.slice(0, cap) + '…[truncated]' : s;
};

const relDays = (iso) => {
    const t = new Date(iso).getTime();
    if (!Number.isFinite(t)) return null;
    return Math.max(0, Math.round((Date.now() - t) / 86_400_000));
};

// Pure renderer: facts → markdown. Sections mirror the DS-Bot digest:
// identity / labels+age / body excerpt / comments / referencing PRs / state.
export function renderDigest(facts) {
    const L = [];
    L.push(`# 分诊摘要 #${facts.number} ${facts.title ?? ''}`.trim());
    L.push('');
    L.push(`- 来源：${facts.internal ? '内部需求单（inbox）' : `上游 ${facts.url ?? '(未知)'}`}`);
    if (!facts.internal) {
        L.push(
            `- 上游状态：${facts.upstream_state ?? '未知'} · 建龄 ${facts.age_days ?? '?'} 天 · 最后活动 ${facts.last_activity ?? '无评论记录'}`,
        );
        if ((facts.labels ?? []).length > 0) L.push(`- 上游标签：${facts.labels.join(', ')}`);
    }
    L.push('');
    L.push('## 正文摘录');
    L.push('');
    L.push(excerpt(facts.body, BODY_CAP));
    if ((facts.comments ?? []).length > 0) {
        L.push('');
        L.push(`## 评论（${facts.comments.length} 条，新→旧）`);
        L.push('');
        for (const c of facts.comments) {
            L.push(`### ${c.user} · ${c.at}`);
            L.push('');
            L.push(excerpt(c.body, COMMENT_EXCERPT_CAP));
            L.push('');
        }
    }
    if (!facts.internal) {
        L.push('## 引用它的 open PR（上游搜索）');
        L.push('');
        if ((facts.referenced_prs ?? []).length === 0) {
            L.push('（无 —— 目前没有 open PR 引用这个 issue）');
        } else {
            for (const p of facts.referenced_prs) {
                L.push(`- #${p.number} ${p.title} ${p.url}`);
            }
            L.push('');
            L.push(
                '注意：这些 PR 只是「引用了 issue」，是否真的修复了它由你判断（见动作表 already_fixed）。',
            );
        }
    }
    L.push('');
    return L.join('\n');
}

// Fetch + render + persist. deps: { issues, fixPRs, comments } default to the
// githubIssues source adapter; tests pass stubs. Returns { md, facts }.
export async function buildDigest(rec, deps = {}) {
    const internal = rec.source === 'inbox';
    const issueData = JSON.parse(readIssueFile(rec.number, 'issue.json') ?? '{}');
    const facts = {
        number: rec.number,
        title: issueData.title ?? rec.title,
        internal,
        body: issueData.body ?? '',
        labels: [],
        url: null,
        upstream_state: null,
        age_days: null,
        last_activity: null,
        comments: [],
        referenced_prs: [],
    };
    if (!internal) {
        const issues = deps.issues ?? githubIssues;
        const prs = deps.fixPRs ? await deps.fixPRs(rec.number) : await issues.fixPRs(rec.number);
        let comments = deps.comments;
        if (!comments) {
            try {
                // Full thread (since=epoch): the digest wants the whole conversation,
                // unlike the L7 incremental re-triage read.
                comments = await issues.commentsSince({
                    number: rec.number,
                    last_upstream_comment_check: null,
                    updated_at: '1970-01-01T00:00:00Z',
                });
                comments = comments.comments ?? [];
            } catch {
                comments = [];
            } // comment read failure must not block triage; state read already happened in the gate
        }
        facts.url = issueData.url ?? rec.url;
        facts.labels = issueData.labels ?? [];
        facts.upstream_state = issueData.state ?? null;
        facts.age_days = relDays(issueData.created_at);
        facts.comments = comments
            .slice()
            .sort((a, b) => String(b.at).localeCompare(String(a.at)))
            .slice(0, COMMENT_MAX)
            .map((c) => ({ at: c.at, user: c.user, body: c.body }));
        facts.last_activity = facts.comments[0]?.at ?? issueData.updated_at ?? null;
        facts.referenced_prs = prs.byIssue ?? [];
    }
    const md = renderDigest(facts);
    try {
        writeIssueFile(rec.number, 'digest.md', md);
    } catch {
        /* best effort */
    }
    return { md, facts };
}

// Verdict self-check (DS-Bot: "关闭必须有证据；证据不够就留着做，不要猜着关").
// Pure: a structured gate verdict → list of problems (empty = clean). The caller
// logs problems into the issue log; nothing is auto-corrected.
const SKIP_REASONS = new Set([
    'not_loongarch',
    'feature_or_rfc',
    'no_reproduction',
    'already_fixed',
    'duplicate',
    'needs_maintainer',
    'beyond_automation',
    'uncertain',
]);
const TYPES = new Set(['bug', 'enhancement', 'documentation', 'question', 'build']);
const PRIORITIES = new Set(['P0', 'P1', 'P2', 'P3']);

export function verdictProblems(verdict) {
    const v = verdict ?? {};
    const out = [];
    if (v.verdict === 'skip') {
        if (!v.skip_reason) out.push('skip 缺 skip_reason（动作表必填）');
        else if (!SKIP_REASONS.has(v.skip_reason))
            out.push(`skip_reason 越界：${v.skip_reason}（不在固定词表）`);
        if (v.skip_reason === 'duplicate' && !v.duplicate_of)
            out.push('动作 duplicate 需要给出 duplicate_of（主单号）');
        if (v.skip_reason === 'already_fixed' && !v.fixed_by)
            out.push('动作 already_fixed 需要给出 fixed_by（PR/commit 引用）');
        if (!Array.isArray(v.evidence) || v.evidence.filter(Boolean).length === 0) {
            out.push('skip 无 evidence：关单级判断必须有证据（PR 号 / 评论引用 / 正文摘录）');
        }
    } else if (v.verdict === 'accept') {
        if (!Array.isArray(v.evidence) || v.evidence.filter(Boolean).length === 0) {
            out.push('accept 无 evidence：复现证据要在 evidence 里指出来');
        }
    }
    if (v.type && !TYPES.has(v.type)) out.push(`type 越界：${v.type}`);
    if (v.priority && !PRIORITIES.has(v.priority)) out.push(`priority 越界：${v.priority}`);
    if (v.area && !/^[a-z0-9-]{1,32}$/.test(String(v.area)))
        out.push(`area 需要是短 slug（小写字母数字连字符）：${v.area}`);
    return out;
}

// Coordinates extracted from a verdict for the flat `triage_coords` record field
// (UI badges + filtering). null fields stay null so the shape is stable.
export function coordsFromVerdict(verdict) {
    const v = verdict ?? {};
    return {
        type: v.type ?? null,
        priority: v.priority ?? null,
        area: v.area ?? null,
        skip_reason: v.skip_reason ?? null,
        duplicate_of: v.duplicate_of ?? null,
        fixed_by: v.fixed_by ?? null,
        evidence: Array.isArray(v.evidence) ? v.evidence.filter(Boolean).slice(0, 5) : [],
    };
}
