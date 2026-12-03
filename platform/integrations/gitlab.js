import { chmodSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const runGit = promisify(execFile);

const tokenFile = () => path.join(homedir(), '.laep-gitlab-token');
const defaults = {
    gitlabUrl: 'http://ai-gitlab.loongnix.cn',
    gitlabProject: 'sysdev-compiler-team/llvm-project',
    gitlabTargetBranch: 'main',
};

export function readGitlabToken() {
    if (process.env.GITLAB_TOKEN) return process.env.GITLAB_TOKEN;
    try {
        return readFileSync(tokenFile(), 'utf8').trim() || null;
    } catch {
        return null;
    }
}

export function setGitlabToken(token) {
    const value = String(token ?? '').trim();
    if (!value) throw new Error('GitLab token is empty.');
    writeFileSync(tokenFile(), value + '\n', { mode: 0o600 });
    chmodSync(tokenFile(), 0o600);
    return { ok: true, masked: `****${value.slice(-4)}` };
}

export function gitlabConfig(store) {
    const saved = store.read().integrations?.gitlab ?? {};
    const values = { ...defaults, ...saved };
    const token = readGitlabToken();
    return {
        entries: Object.fromEntries(
            Object.entries(values).map(([key, value]) => [key, { value, group: 'connection' }]),
        ),
        token: { configured: Boolean(token), masked: token ? `****${token.slice(-4)}` : null },
    };
}

export async function updateGitlabConfig(store, values = {}) {
    const allowed = ['gitlabUrl', 'gitlabProject', 'gitlabTargetBranch'];
    const next = Object.fromEntries(
        allowed.filter((key) => values[key] !== undefined).map((key) => [key, String(values[key]).trim()]),
    );
    if (next.gitlabUrl && !/^https?:\/\//i.test(next.gitlabUrl))
        throw new Error('GitLab URL must use HTTP or HTTPS.');
    if (next.gitlabProject && !next.gitlabProject.trim())
        throw new Error('GitLab project path is required.');
    return store.transaction((state) => {
        state.integrations ??= {};
        state.integrations.gitlab = { ...(state.integrations.gitlab ?? {}), ...next };
        return gitlabConfig({ read: () => state });
    });
}

function projectEndpoint(store, suffix = '') {
    const saved = store.read().integrations?.gitlab ?? {};
    const config = { ...defaults, ...saved };
    const base = String(config.gitlabUrl).replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) throw new Error('GitLab URL must use HTTP or HTTPS.');
    return `${base}/api/v4/projects/${encodeURIComponent(config.gitlabProject)}${suffix}`;
}

async function request(store, method, endpoint, body) {
    const token = readGitlabToken();
    if (!token) throw new Error('GitLab access token is not configured.');
    const response = await fetch(projectEndpoint(store, endpoint), {
        method,
        headers: { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
    });
    const raw = await response.text();
    if (!response.ok)
        throw new Error(`GitLab API ${method} returned ${response.status}: ${raw.slice(0, 300)}`);
    return raw ? JSON.parse(raw) : null;
}

export async function testGitlabConnection(store) {
    const project = await request(store, 'GET', '');
    return { ok: true, project: project.path_with_namespace ?? project.name };
}

export async function listMergeRequests(store, { state = 'all', perPage = 50 } = {}) {
    const rows = await request(
        store,
        'GET',
        `/merge_requests?state=${encodeURIComponent(state)}&per_page=${Math.min(100, Math.max(1, Number(perPage) || 50))}&order_by=updated_at&sort=desc`,
    );
    return (rows ?? []).map((row) => ({
        id: row.id,
        iid: row.iid,
        title: row.title,
        state: row.state,
        draft: row.draft,
        web_url: row.web_url,
        source_branch: row.source_branch,
        target_branch: row.target_branch,
        author: row.author?.username ?? null,
        updated_at: row.updated_at,
        created_at: row.created_at,
        merge_status: row.merge_status,
        detailed_merge_status: row.detailed_merge_status,
    }));
}

// ---- 远程写操作（ADR-003 GitLab 投递）------------------------------------
// 唯一允许的远端写：push ai/* 分支 + 在内部 GitLab 开 MR；上游 GitHub 永不写。
// 按 AGENTS 规范 2，这些函数只由组合根（platform/runtime.js）注入的 outbox
// handler 调用 —— 意图必须先经 PlatformService.requestGitlabMr 在事务内登记。
// 失败直接抛出，交给 OutboxWorker 退避/死信；凭据不落入日志（错误串只含 API 响应片段）。

function gitlabPushConfig(store) {
    const saved = store.read().integrations?.gitlab ?? {};
    const config = { ...defaults, ...saved };
    const token = readGitlabToken();
    if (!token) throw new Error('GitLab access token is not configured.');
    const url = new URL(config.gitlabUrl);
    return {
        // Do not report command arguments: the remote URL contains the credential.
        remote: `${url.protocol}//oauth2:${encodeURIComponent(token)}@${url.host}/${config.gitlabProject}.git`,
        targetBranch: config.gitlabTargetBranch,
    };
}

export function pushBranch(store, { worktree, branch, headCommitSha }) {
    if (!branch || !String(branch).startsWith('ai/'))
        throw new Error(`refusing to push non-ai branch ${branch} (ADR-003)`);
    const { remote } = gitlabPushConfig(store);
    // BUG-006（2026-12-02 实机发现）：工作分支从不被 attempt 推进（agent 写入不
    // commit，快照经 commit-tree 挂在 refs/laep/patchsets），推工作分支只会送出
    // baseline。必须显式推快照 head commit；同一快照重推幂等（内容寻址）。
    const source = (() => {
        if (!headCommitSha) return branch;
        if (!/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(String(headCommitSha)))
            throw new Error('invalid PatchSet head commit for delivery push');
        return String(headCommitSha);
    })();
    return runGit(
        'git',
        [
            '-C',
            worktree,
            'push',
            remote,
            headCommitSha ? `+${source}:refs/heads/${branch}` : `${branch}:${branch}`,
            ...(headCommitSha ? [] : ['--force-with-lease']),
        ],
        { encoding: 'utf8', timeout: 600_000, maxBuffer: 64 * 1024 * 1024 },
    ).then(
        () => ({ pushed: branch, head: headCommitSha ?? null }),
        (error) => { throw new Error(`GitLab branch push failed (${error.code ?? error.signal ?? 'git error'})`); },
    );
}

export async function createMergeRequest(store, { branch, title, body }) {
    const { targetBranch } = gitlabPushConfig(store);
    const mr = await request(store, 'POST', '/merge_requests', {
        source_branch: branch,
        target_branch: targetBranch,
        title,
        description: body,
        remove_source_branch: false,
    });
    return { iid: mr.iid, url: mr.web_url, branch };
}

// 同分支已开放 MR（create MR 幂等：崩溃重试后采纳，不重复开）。
export async function findOpenMergeRequestByBranch(store, branch) {
    const { targetBranch } = gitlabPushConfig(store);
    const params = new URLSearchParams({ source_branch: branch, target_branch: targetBranch,
        state: 'opened', per_page: '20' });
    const mrs = await request(store, 'GET', `/merge_requests?${params}`);
    const mr = (mrs ?? [])[0];
    return mr ? { iid: mr.iid, url: mr.web_url, branch, head_commit_sha: mr.sha ?? mr.diff_refs?.head_sha ?? null } : null;
}

// A separate outbox operation lets the review be retried without recreating the MR.
export async function publishMergeRequestReview(store, { mr_iid, patchset_id, head_commit_sha, body }) {
    if (!Number.isSafeInteger(mr_iid) || mr_iid < 1 ||
        !/^patch_[a-f0-9]+$/.test(patchset_id) ||
        !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(head_commit_sha))
        throw new Error('Invalid GitLab review destination');
    const endpoint = `/merge_requests/${mr_iid}`;
    const marker = `<!-- laep-review:${patchset_id} -->`;
    for (let page = 1; page <= 20; page++) {
        const notes = await request(store, 'GET', `${endpoint}/notes?per_page=100&sort=desc&order_by=created_at&page=${page}`);
        if (!Array.isArray(notes)) throw new Error('GitLab returned an invalid MR notes list');
        const existing = notes.find((note) => note.body?.startsWith(marker + '\n'));
        if (existing) return { note_id: existing.id, reused: true };
        if (notes.length < 100) break;
        if (page === 20) throw new Error('Cannot deduplicate the review against the complete MR notes list');
    }
    const mr = await request(store, 'GET', endpoint);
    const head = mr.sha ?? mr.diff_refs?.head_sha;
    if (!head) throw new Error('GitLab has not reported the MR head commit');
    if (head !== head_commit_sha) return { skipped: 'head_changed' };
    const note = await request(store, 'POST', `${endpoint}/notes`, { body: marker + '\n' + body });
    return { note_id: note.id, reused: false };
}

// 投递基线防呆（2026-12-02 实机演练发现）：PatchSet 的 base 若不是目标分支的
// 祖先（例如快照取自领先于内网 main 的上游检出），MR diff 会混入上游中间提交
// 噪音，维护者无法语义化评审。compare from=target to=base 的 commits 非空
// 即表示 base 领先目标分支 —— 拒绝投递并指引人工处置（同步目标分支或调整基线）。
export async function assertBaseReachable(store, { baseCommitSha, targetBranch }) {
    if (!/^[a-f0-9]{40}$|^[a-f0-9]{64}$/.test(String(baseCommitSha ?? '')))
        throw new Error('invalid PatchSet base commit for delivery');
    const compare = await request(
        store,
        'GET',
        `/repository/compare?from=${encodeURIComponent(targetBranch)}&to=${encodeURIComponent(baseCommitSha)}`,
    );
    const ahead = (compare?.commits ?? []).length;
    if (ahead > 0)
        throw new Error(
            `PatchSet base ${String(baseCommitSha).slice(0, 12)} is not an ancestor of the internal GitLab target branch '${targetBranch}' (ahead by ${ahead} commit(s)); delivery would produce an MR with unrelated upstream diffs. Sync the internal target branch to the upstream baseline first, or rebase the PatchSet onto a commit reachable from it.`,
        );
    return { reachable: true };
}

export async function listAccessibleProjects(store, { search = '' } = {}) {
    const token = readGitlabToken();
    if (!token) throw new Error('GitLab access token is not configured.');
    const saved = store.read().integrations?.gitlab ?? {};
    const base = String(saved.gitlabUrl ?? defaults.gitlabUrl).replace(/\/+$/, '');
    const url = new URL(`${base}/api/v4/projects`);
    url.searchParams.set('membership', 'true');
    url.searchParams.set('per_page', '100');
    if (search) url.searchParams.set('search', String(search).slice(0, 100));
    const response = await fetch(url, {
        headers: { 'PRIVATE-TOKEN': token },
        signal: AbortSignal.timeout(20_000),
    });
    const raw = await response.text();
    if (!response.ok) throw new Error(`GitLab projects returned ${response.status}: ${raw.slice(0, 300)}`);
    return (raw ? JSON.parse(raw) : []).map((row) => ({
        id: row.id,
        name: row.name,
        path_with_namespace: row.path_with_namespace,
        web_url: row.web_url,
        default_branch: row.default_branch,
    }));
}
