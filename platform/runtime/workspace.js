// platform/runtime/workspace.js — LAEP work item 工作区的自动 provision（P2）
// 与 worktree 对账/回收的纯 git 逻辑（P3）。2026-12-01 设计评审定案：
//
// 不变量（评审结论）：
//   I1 work item 开始执行前必须持有 workspace 标记（workspace_path，缺失由
//      runtime.js 的 provision 兜底，见 platform/runtime.js withWorkspace）。
//   I2 标记的路径必须真实满足：主检出的 linked worktree + ai/ 分支命名空间
//      （与 git-snapshot.js validateWorktree 同一套纪律）。
//   I3 产物唯一事实是 patchset 快照（refs/laep/patchsets）；worktree 是可再生
//      工作台 —— 因此 clean 孤儿树可安全回收（分支与快照 ref 永不随树删除）；
//      dirty 的树绝不自动回收（转人工，Q11 精神）。
//
// 冲突纪律（同一次评审）：目录存在但不是合法 linked worktree / 已被其他工单
// 引用 / 分支不在 ai/ 命名空间 —— 一律显式报错，不静默复用。唯一例外是
// 「合法 linked ai/ worktree 但无人引用」的落账断档恢复（provision 在
// git worktree add 与事务写回之间崩溃），adopt 时显式记 created:false。
//
// Baseline synchronization runs in runtime.js before ensureWorkspace; this
// module only consumes the prepared baseline ref.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { audit } from '../application/store.js';
import { captureWorktreePatch, withTaskWorkspace } from './git-snapshot.js';

const git = (args, opts = {}) =>
    execFileSync('git', args, {
        encoding: 'utf8',
        cwd: opts.cwd,
        timeout: opts.timeoutMs ?? 60_000,
        maxBuffer: 16 * 1024 * 1024,
    });

// macOS may report /private/var/... from Git even when the caller used the
// equivalent /var/... path. Canonicalize existing paths (or a missing leaf's
// parent) before comparing Git output with persisted references.
function canonicalPath(value) {
    const absolute = path.resolve(String(value ?? ''));
    try {
        return realpathSync.native(absolute);
    } catch {
        try {
            return path.join(realpathSync.native(path.dirname(absolute)), path.basename(absolute));
        } catch {
            return absolute;
        }
    }
}

// work item id（wi_<hex32>）→ 短工作区名 wi-<前10位hex>。确定性：同 id 永远
// 得到同 slug，provision 幂等的根基。
export function workspaceSlug(workItemId) {
    const m = /^wi[_-]?([0-9a-f]{8,})/i.exec(String(workItemId));
    const key = (m ? m[1] : String(workItemId).replace(/[^0-9a-zA-Z._-]/g, '')).slice(0, 10);
    if (!key) throw new Error(`cannot derive workspace slug from work item id ${workItemId}`);
    return `wi-${key.toLowerCase()}`;
}

// `git worktree list --porcelain` 解析（学自 dsh-better-sidebar §worktrees 的
// porcelain 记录法：worktree/branch/HEAD/bare/detached 行块）。
export function worktreeList(mainCheckout) {
    const raw = git(['worktree', 'list', '--porcelain'], { cwd: mainCheckout });
    const out = [];
    let cur = null;
    for (const line of raw.split('\n')) {
        if (!line) {
            if (cur) out.push({ ...cur, path: canonicalPath(cur.path) });
            cur = null;
            continue;
        }
        if (line.startsWith('worktree ')) {
            if (cur) out.push({ ...cur, path: canonicalPath(cur.path) });
            cur = { path: line.slice(9), branch: null, head: null, detached: false, bare: false };
        } else if (line.startsWith('HEAD ')) {
            cur.head = line.slice(5);
        } else if (line.startsWith('branch ')) {
            cur.branch = line.slice(7).replace(/^refs\/heads\//, '');
        } else if (line === 'detached') {
            cur.detached = true;
        } else if (line === 'bare') {
            cur.bare = true;
        }
    }
    if (cur) out.push({ ...cur, path: canonicalPath(cur.path) });
    return out;
}

/**
 * 幂等 provision 一个 work item 的执行工作树。
 * @returns {{path, branch, created: boolean, adopted: boolean}}
 *   created  = 新建；adopted = 目录已是合法 linked ai/ worktree 但 state 没落账
 *   （provision 崩溃恢复）；两者都照常落账。
 * @throws 目录存在但非 worktree / 被其他工单引用 / 分支不在 ai/ 命名空间 / 基线缺失
 */
export function ensureWorkspace({
    mainCheckout,
    worktreesRoot,
    slug,
    baseRef = 'refs/laep/upstream-main',
    referencedPaths = [],
}) {
    mkdirSync(worktreesRoot, { recursive: true });
    const dir = path.join(worktreesRoot, slug);
    const branch = `ai/laep-${slug}`;
    const want = canonicalPath(dir);

    const referenced = new Set(referencedPaths.map(canonicalPath));
    if (referenced.has(want))
        throw new Error(`workspace ${dir} is already referenced by another work item; refusing to reuse`);

    const existing = worktreeList(mainCheckout).find((x) => path.resolve(x.path) === want);
    if (existing) {
        if (existing.bare || existing.detached || !existing.branch?.startsWith('ai/'))
            throw new Error(
                `workspace ${dir} exists as a worktree with branch ${
                    existing.branch ?? '(detached/bare)'
                }; only ai/* branches are provisionable — refusing to reuse`,
            );
        return { path: dir, branch: existing.branch, created: false, adopted: true };
    }
    if (existsSync(dir))
        throw new Error(`workspace ${dir} exists but is not a linked worktree; remove it manually and retry`);

    const base = git(['rev-parse', '--verify', baseRef], { cwd: mainCheckout }).trim();
    git(['worktree', 'add', '-b', branch, dir, base], { cwd: mainCheckout });
    // Rewrite pushurl to a dead address as a hard guard; prompt rules alone are soft.
    // per-worktree config 让覆盖只作用于本树。
    try {
        git(['config', 'extensions.worktreeConfig', 'true'], { cwd: dir });
        git(['config', '--worktree', 'remote.origin.pushurl', 'no-push-by-design'], { cwd: dir });
    } catch {
        /* 极旧 git 无 worktree config：退回 prompt 层软规则 */
    }
    return { path: dir, branch, created: true, adopted: false };
}

/**
 * 对账：把 `git worktree list` 与 LAEP WorkItem 引用比对，分类
 * referenced / orphan / orphan_dirty。
 * 纯读 + 一次 store 事务写（仅新增/变化孤儿的首见时间戳）。
 */
export function auditWorktrees({
    store,
    mainCheckout,
    worktreesRoot,
    graceDays = 7,
    referencedMap = {},
}) {
    const rootAbs = canonicalPath(worktreesRoot);
    const canonicalReferences = new Map(
        Object.entries(referencedMap).map(([p, id]) => [canonicalPath(p), id]),
    );
    const listed = worktreeList(mainCheckout).filter((x) => !x.bare);
    const now = Date.now();
    const graceMs = Math.max(0, graceDays) * 24 * 60 * 60 * 1000;

    const rows = [];
    const seenOrphan = {};
    for (const entry of listed) {
        const abs = entry.path;
        const inRoot = abs.startsWith(rootAbs + path.sep);
        const refBy = canonicalReferences.get(abs) ?? null;
        let dirty = false;
        try {
            dirty = git(['status', '--porcelain'], { cwd: abs }).trim() !== '';
        } catch {
            dirty = true; // 读不了的树按脏处理（最安全）
        }
        const status = refBy
            ? 'referenced'
            : !inRoot
              ? 'outside' // worktreesRoot 之外的树（如主检出）不算孤儿，永不回收
              : dirty
                ? 'orphan_dirty'
                : 'orphan';
        rows.push({
            path: abs,
            branch: entry.branch,
            head: entry.head?.slice(0, 10) ?? null,
            in_root: inRoot,
            status,
            dirty,
            referenced_by: refBy,
        });
        if (!refBy && inRoot) seenOrphan[abs] = { dirty };
    }

    // 孤儿首见时间戳（事务；只在有新增/状态翻转时写，避免 30min tick 空转写盘）
    let orphans = {};
    let wrote = false;
    store.transaction((s) => {
        orphans = { ...(s.worktree_orphans ?? {}) };
        for (const [p, info] of Object.entries(seenOrphan)) {
            const prev = orphans[p];
            if (!prev || prev.dirty !== info.dirty) {
                orphans[p] = {
                    first_seen_at: prev?.first_seen_at ?? new Date().toISOString(),
                    dirty: info.dirty,
                };
                wrote = true;
            }
        }
        for (const p of Object.keys(orphans)) {
            if (!seenOrphan[p]) {
                delete orphans[p];
                wrote = true;
            }
        }
        if (wrote) s.worktree_orphans = orphans;
    });

    const entries = rows.map((r) => {
        const firstSeen = orphans[r.path]?.first_seen_at ?? null;
        const elapsed = firstSeen ? now - Date.parse(firstSeen) : 0;
        const graceLeft = r.status === 'orphan' ? Math.max(0, graceMs - elapsed) : null;
        return {
            ...r,
            first_seen_orphan_at: firstSeen,
            reclaimable:
                r.status === 'orphan' && r.in_root && graceLeft !== null && graceLeft === 0,
            grace_remaining_days:
                graceLeft === null ? null : Math.ceil(graceLeft / (24 * 60 * 60 * 1000)),
        };
    });
    return {
        entries,
        stats: {
            total: entries.length,
            referenced: entries.filter((e) => e.status === 'referenced').length,
            orphans: entries.filter((e) => e.status === 'orphan').length,
            orphan_dirty: entries.filter((e) => e.status === 'orphan_dirty').length,
            reclaimable: entries.filter((e) => e.reclaimable).length,
            grace_days: graceDays,
        },
        checked_at: new Date().toISOString(),
    };
}

/**
 * 回收一个孤儿工作树。护栏（全部满足才动手）：
 *   1) 目标在 worktreesRoot 下且确实是 linked worktree（防任意路径）
 *   2) 无任何工单/票引用（referenced 拒）
 *   3) clean（dirty 拒 —— dirty 树转人工，Q11）
 *   4) 孤儿宽限期已过
 * 分支与 refs/laep/patchsets 快照永不删除（I3）。
 */
export function reclaimWorktree({
    store,
    mainCheckout,
    worktreesRoot,
    referencedMap = {},
    graceDays = 7,
    target,
}) {
    const rootAbs = canonicalPath(worktreesRoot);
    const abs = canonicalPath(target);
    const canonicalReferences = new Map(
        Object.entries(referencedMap).map(([p, id]) => [canonicalPath(p), id]),
    );
    const fail = (reason, detail) => ({ ok: false, path: abs, reason, ...(detail ? { detail } : {}) });

    if (!abs.startsWith(rootAbs + path.sep))
        return fail('outside_worktrees_root', { detail: rootAbs });
    const listed = worktreeList(mainCheckout).find((x) => x.path === abs);
    if (!listed) return fail('not_a_linked_worktree');
    if (listed.bare) return fail('bare_worktree');
    const refBy = canonicalReferences.get(abs) ?? null;
    if (refBy) return fail('referenced', { detail: refBy });
    let dirty = false;
    try {
        dirty = git(['status', '--porcelain'], { cwd: abs }).trim() !== '';
    } catch (e) {
        return fail('unreadable', { detail: String(e.message).slice(0, 200) });
    }
    if (dirty) return fail('dirty');

    const orphans = store.read().worktree_orphans ?? {};
    const firstSeen = orphans[abs]?.first_seen_at;
    if (!firstSeen) return fail('not_registered_orphan');
    const graceMs = Math.max(0, graceDays) * 24 * 60 * 60 * 1000;
    if (Date.now() - Date.parse(firstSeen) < graceMs)
        return fail('grace_not_elapsed', {
            detail: `first_seen_at=${firstSeen} grace_days=${graceDays}`,
        });

    git(['worktree', 'remove', abs], { cwd: mainCheckout });
    store.transaction((s) => {
        if (s.worktree_orphans) {
            delete s.worktree_orphans[abs];
        }
        audit(s, 'laep-operator', 'worktree.reclaim', 'worktree', abs, {
            branch: listed.branch,
        });
    });
    return { ok: true, path: abs, branch: listed.branch, removed: true };
}

// ---- Pluggable WorkspaceProvider abstraction (OpenHands V1 aligned) --------
// Contract: provision, withAttemptCheckout, capturePatch, audit, reclaim.
export function validateWorkspaceProvider(provider) {
    for (const method of ['provision', 'withAttemptCheckout', 'capturePatch', 'audit', 'reclaim']) {
        if (typeof provider?.[method] !== 'function') {
            throw new Error(`WorkspaceProvider "${provider?.id ?? 'unknown'}" must implement ${method}()`);
        }
    }
    return provider;
}

export class LocalGitWorktreeWorkspace {
    constructor({ mainCheckout = null, worktreesRoot = null, graceDays = 7 } = {}) {
        this.id = 'local-git-worktree';
        this.name = 'Local Git Worktree Workspace';
        this.mainCheckout = mainCheckout;
        this.worktreesRoot = worktreesRoot;
        this.graceDays = graceDays;
    }

    #repoFor(options = {}) {
        return options.mainCheckout ?? options.repoPath ?? this.mainCheckout;
    }

    provision({
        mainCheckout,
        repoPath,
        worktreesRoot = this.worktreesRoot,
        slug,
        baseRef = 'HEAD',
        referencedPaths = [],
    }) {
        const repo = this.#repoFor({ mainCheckout, repoPath });
        return ensureWorkspace({
            mainCheckout: repo,
            worktreesRoot,
            slug,
            baseRef,
            referencedPaths,
        });
    }

    withAttemptCheckout(workItem, task, patch, use, { mainCheckout, repoPath, signal } = {}) {
        const repo = this.#repoFor({
            mainCheckout: mainCheckout ?? workItem?.repo_config?.repo_path,
            repoPath,
        });
        return withTaskWorkspace(repo, workItem, task, patch, use, { signal });
    }

    capturePatch(workspacePath, runId, { mainCheckout, repoPath } = {}) {
        const repo = this.#repoFor({ mainCheckout, repoPath });
        return captureWorktreePatch(workspacePath, repo, runId);
    }

    audit({ store, mainCheckout, repoPath, worktreesRoot = this.worktreesRoot, graceDays = this.graceDays, referencedMap = {} }) {
        const repo = this.#repoFor({ mainCheckout, repoPath });
        return auditWorktrees({
            store,
            mainCheckout: repo,
            worktreesRoot,
            graceDays,
            referencedMap,
        });
    }

    reclaim({ store, mainCheckout, repoPath, worktreesRoot = this.worktreesRoot, graceDays = this.graceDays, referencedMap = {}, target }) {
        const repo = this.#repoFor({ mainCheckout, repoPath });
        return reclaimWorktree({
            store,
            mainCheckout: repo,
            worktreesRoot,
            graceDays,
            referencedMap,
            target,
        });
    }
}

// Extension point for containerized execution (OpenHands DockerWorkspace pattern).
export class DockerWorkspace {
    constructor({ image = 'node:24-slim', mountRoot = '/workspace', networkMode = 'none' } = {}) {
        this.id = 'docker';
        this.name = 'Docker Container Workspace (Extension Point)';
        this.image = image;
        this.mountRoot = mountRoot;
        this.networkMode = networkMode;
        this.status = 'extension_point';
    }

    provision() {
        throw Object.assign(
            new Error(`DockerWorkspace (image=${this.image}) requires a configured Docker runtime adapter.`),
            { code: 'WORKSPACE_UNAVAILABLE' },
        );
    }

    withAttemptCheckout() {
        throw Object.assign(
            new Error(`DockerWorkspace (image=${this.image}) requires a configured Docker runtime adapter.`),
            { code: 'WORKSPACE_UNAVAILABLE' },
        );
    }

    capturePatch() {
        throw Object.assign(
            new Error(`DockerWorkspace (image=${this.image}) requires a configured Docker runtime adapter.`),
            { code: 'WORKSPACE_UNAVAILABLE' },
        );
    }

    audit() {
        return {
            provider: this.id,
            entries: [],
            stats: { total: 0, referenced: 0, orphans: 0, orphan_dirty: 0, reclaimable: 0, grace_days: 0 },
            checked_at: new Date().toISOString(),
        };
    }

    reclaim({ target }) {
        return { ok: false, path: target, reason: 'docker_runtime_not_attached' };
    }
}

