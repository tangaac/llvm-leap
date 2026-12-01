// Deterministic git/worktree operations for the fix pipeline (agreed Q10: per-issue worktree).
// Forward-mode upstream sync (mirror abandoned 2026-11-24): fetch upstream main into
// refs/pipeline/upstream-main, then force-push it to the internal GitLab project's main.
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { config, worktreeDir, branchName } from './config.js';
import { pushMainToGitlab } from './gitlab.js';

const git = (args, opts = {}) =>
    execFileSync('git', args, {
        encoding: 'utf8',
        timeout: opts.timeoutMs ?? 120_000,
        cwd: opts.cwd,
        maxBuffer: 64 * 1024 * 1024,
    });

const FETCH_STAMP = () => config.pipelineHome + '/.last-upstream-fetch';
const STALE_MS = 30 * 60 * 1000;

function upstreamRefExists() {
    try {
        git(['rev-parse', '--verify', 'refs/pipeline/upstream-main'], { cwd: config.mainCheckout });
        return true;
    } catch {
        return false;
    }
}

// Fetch + forward-sync, throttled to once per 30 min. Best-effort: a stale baseline
// beats a hard failure; only a totally missing baseline is fatal.
export function ensureUpstreamSynced() {
    const stamp = FETCH_STAMP();
    const fresh =
        existsSync(stamp) && Date.now() - Number(readFileSync(stamp, 'utf8').trim()) < STALE_MS;
    if (fresh) return { synced: false, reason: 'fresh' };
    mkdirSync(config.pipelineHome, { recursive: true });
    let fetchOutcome = 'fetched';
    try {
        git(
            [
                'fetch',
                '--no-tags',
                `https://github.com/${config.upstreamRepo}.git`,
                'main:refs/pipeline/upstream-main',
            ],
            { cwd: config.mainCheckout, timeoutMs: 1_800_000 },
        );
    } catch (err) {
        if (!upstreamRefExists())
            throw new Error(`upstream fetch failed and no baseline exists: ${err.message}`);
        // Stale baseline is still newer than whatever GitLab last got — keep going and push it.
        fetchOutcome = 'fetch-failed-using-stale-baseline';
    }
    writeFileSync(stamp, String(Date.now()));
    let pushOutcome = 'pushed';
    try {
        pushMainToGitlab();
    } catch (err) {
        pushOutcome = `gitlab-main-push-failed: ${String(err.message).slice(0, 200)}`;
    }
    return {
        synced: pushOutcome === 'pushed',
        reason: fetchOutcome === 'fetched' ? pushOutcome : `${fetchOutcome}; ${pushOutcome}`,
    };
}

// Ensure the issue worktree exists and is clean.
//
// Q11 safety rule: a DIRTY worktree is refused — the pipeline never silently
// throws away human or worker edits. But when the previous run was INTERRUPTED
// (host restart, killed activation) the dirt is that run's own unfinished work:
// refusing it would strand the ticket forever. `allowDirty` (recovery mode)
// hands the dirty worktree to the worker together with the recovery note
// ("inspect the worktree, continue from there") instead of refusing.
export function ensureWorktree(issue, { allowDirty = false } = {}) {
    const dir = worktreeDir(issue);
    const branch = branchName(issue);
    mkdirSync(config.pipelineHome + '/worktrees', { recursive: true });
    if (existsSync(dir + '/.git')) {
        git(['worktree', 'prune'], { cwd: config.mainCheckout });
        if (!existsSync(dir + '/.git'))
            throw new Error(`worktree ${dir} is broken; remove it manually and retry`);
        const clean = git(['status', '--porcelain'], { cwd: dir }).trim() === '';
        if (!clean && !allowDirty)
            throw new Error(`worktree ${dir} is dirty; refusing to touch it (agreed Q11)`);
        hardenWorktreePush(dir);
        return { dir, branch, reused: true, dirty: !clean };
    }
    if (branchExistsEverywhere(branch))
        throw new Error(
            `branch ${branch} already exists; refusing to reuse (agreed with old plugin safety rules)`,
        );
    ensureUpstreamSynced();
    if (!upstreamRefExists())
        throw new Error('no upstream baseline available (fetch failed); cannot create worktree');
    git(['worktree', 'add', '-b', branch, dir, 'refs/pipeline/upstream-main'], {
        cwd: config.mainCheckout,
    });
    git(['config', 'user.name', config.gitUserName], { cwd: dir });
    git(['config', 'user.email', config.gitUserEmail], { cwd: dir });
    hardenWorktreePush(dir);
    return { dir, branch, reused: false };
}

// L6 (superagent: "wrappers establish defaults, not a security boundary"): the
// prompt-level "do not push" is a soft rule, so the worktree's push target is
// pointed at a deliberately invalid URL — a worker that tries `git push` fails
// loudly instead of reaching any remote. Our own pushes (pushBranch /
// pushMainToGitlab) pass an explicit URL and are unaffected. Per-worktree config
// (extensions.worktreeConfig) keeps the override local to each worktree; the
// shared main checkout keeps its own settings.
function hardenWorktreePush(dir) {
    try {
        git(['config', 'extensions.worktreeConfig', 'true'], { cwd: dir });
        git(['config', '--worktree', 'remote.origin.pushurl', 'no-push-by-design'], { cwd: dir });
    } catch {
        /* very old git without worktree config: the prompt-level rule remains */
    }
}

export function branchExistsEverywhere(branch) {
    try {
        const out = git(['branch', '--list', branch, '--format', '%(refname)'], {
            cwd: config.mainCheckout,
        });
        if (out.includes(branch)) return true;
    } catch {
        /* ignore */
    }
    try {
        git(['rev-parse', '--verify', '--quiet', branch], { cwd: config.mainCheckout });
        return true;
    } catch {
        return false;
    }
}

// Commit the working changes on the pipeline branch. Allowed per agreed Q4 (push to ai/* on the fork).
export function commitAll({ dir, message }) {
    git(['add', '-A'], { cwd: dir });
    const staged = git(['diff', '--cached', '--name-only'], { cwd: dir }).trim();
    if (!staged) throw new Error('nothing to commit');
    git(['commit', '-m', message], { cwd: dir });
    return git(['diff', '--stat', 'HEAD~1', 'HEAD'], { cwd: dir });
}

export function diffStat(dir) {
    try {
        return git(['diff', '--stat'], { cwd: dir });
    } catch {
        return '';
    }
}

// Structured per-file change list for the UI detail page: one row per (path ×
// side), carrying the porcelain status letter and numstat counts. 学自
// dsh-better-sidebar §changes（staged/unstaged 两侧各自成行、porcelain 状态 +
// numstat）—— 它把这份列表折成目录树，我们面板行数少，先平铺。Read-only；坏仓
// 库/无 git 返回 []（UI 块降级回一行摘要，不抛错）。
export function changeList(dir) {
    let porcelain;
    try {
        porcelain = git(['status', '--porcelain', '--untracked-files=all'], { cwd: dir });
    } catch {
        return [];
    }
    const numstat = (args) => {
        const map = new Map();
        try {
            for (const line of git(args, { cwd: dir }).split('\n')) {
                if (!line) continue;
                const parts = line.split('\t');
                if (parts.length < 3) continue;
                // rename 行（实测 git 2.34+，无 -z）：路径字段是 `old => new` 或
                // `dir/{old => new}/rest` —— 取最后一个 ' => ' 之后并剥掉可能残留
                // 的 '}'，还原成 porcelain 的新路径；剥不干净就落空（该行 ± 数缺
                // 失仍渲染，状态字母不受影响）。
                let p = parts[parts.length - 1];
                const arrow = p.lastIndexOf(' => ');
                if (arrow >= 0) p = p.slice(arrow + 4).replace('}', '');
                map.set(p, {
                    additions: parts[0] === '-' ? null : Number(parts[0]),
                    deletions: parts[1] === '-' ? null : Number(parts[1]),
                });
            }
        } catch {
            /* 该侧计数缺失；行本身仍渲染 */
        }
        return map;
    };
    const unstaged = numstat(['diff', '--numstat']);
    const staged = numstat(['diff', '--cached', '--numstat']);
    const out = [];
    for (const line of porcelain.split('\n')) {
        if (!line) continue;
        const x = line[0];
        const y = line[1];
        let rest = line.slice(3);
        // porcelain rename：`R  old -> new` —— 身份取新路径。
        const arrow = rest.indexOf(' -> ');
        const p = arrow >= 0 ? rest.slice(arrow + 4) : rest;
        if (x === '?' && y === '?') {
            out.push({
                path: p,
                status: '?',
                staged: false,
                untracked: true,
                additions: null,
                deletions: null,
            });
            continue;
        }
        if (x !== ' ' && x !== '?' && x !== '!')
            out.push({
                path: p,
                status: x,
                staged: true,
                untracked: false,
                ...(staged.get(p) ?? { additions: null, deletions: null }),
            });
        if (y !== ' ' && y !== '?' && y !== '!')
            out.push({
                path: p,
                status: y,
                staged: false,
                untracked: false,
                ...(unstaged.get(p) ?? { additions: null, deletions: null }),
            });
    }
    return out;
}

// True when the worktree has any staged/unstaged/untracked changes.
export function isDirty(dir) {
    return git(['status', '--porcelain'], { cwd: dir }).trim() !== '';
}

// Archive-and-reset for automated RETRY rounds (2026-11-27, Q11 失败保留 + 重试可行性):
// a reported-failed round leaves uncommitted edits in the worktree, and Q11's
// dirty-tree refusal (a human-protection rule) would otherwise make every retry
// impossible — round 2 could never run. The abandoned diff (untracked content
// included, via add -A + diff --cached) is returned for archival, THEN the tree
// is reset to HEAD. Never call this on a worktree a human may have edited: the
// rescue path (resumeIssue) does not.
export function snapshotAndReset(dir) {
    if (!isDirty(dir)) return null;
    git(['add', '-A'], { cwd: dir });
    const diff = git(['diff', '--cached', 'HEAD'], { cwd: dir });
    git(['reset', '--quiet'], { cwd: dir });
    git(['checkout', '--', '.'], { cwd: dir });
    git(['clean', '-fd'], { cwd: dir });
    return `--- git diff HEAD (abandoned round) ---\n${diff || '(empty)'}\n`;
}

// True when the branch tip differs from the upstream baseline — i.e. the branch
// carries at least one pipeline commit (a crashed publish already committed).
// Used by publishPr to distinguish "zero-diff patch" (park for the human) from
// "commit already landed" (continue with the recorded push/MR intent).
export function branchHasCommits(dir) {
    const head = git(['rev-parse', 'HEAD'], { cwd: dir }).trim();
    try {
        const base = git(['rev-parse', 'refs/pipeline/upstream-main'], { cwd: dir }).trim();
        return head !== base;
    } catch {
        return true; // baseline unresolvable → assume committed work; the push decides
    }
}
