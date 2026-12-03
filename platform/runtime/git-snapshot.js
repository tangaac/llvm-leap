import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';
import { lstatSync, mkdtempSync, realpathSync, rmSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const exec = promisify(execFile);
const worktreeGit = (args, cwd, signal) => exec('git', args, {
    cwd, signal, encoding: 'utf8', maxBuffer: 12 * 1024 * 1024,
});

function git(args, cwd, env = process.env) {
    return execFileSync('git', args, {
        cwd,
        env,
        encoding: 'utf8',
        maxBuffer: 12 * 1024 * 1024,
        stdio: ['ignore', 'pipe', 'pipe'],
    }).trimEnd();
}
export function validateWorktree(workspacePath, mainCheckout) {
    const workspace = realpathSync(workspacePath),
        main = realpathSync(mainCheckout);
    if (
        workspace === main ||
        workspace.startsWith(main + path.sep) ||
        main.startsWith(workspace + path.sep)
    )
        throw new Error('workspace must be separate from the main repository checkout');
    if (!lstatSync(path.join(workspace, '.git')).isFile())
        throw new Error('workspace must be a linked Git worktree (.git file), not a primary clone');
    const root = realpathSync(git(['rev-parse', '--show-toplevel'], workspace));
    if (root !== workspace) throw new Error('workspace_path must point to the Git worktree root');
    const commonDir = (dir) =>
        realpathSync(git(['rev-parse', '--path-format=absolute', '--git-common-dir'], dir));
    if (commonDir(workspace) !== commonDir(main))
        throw new Error('workspace must belong to the configured repository checkout');
    const branch = git(['branch', '--show-current'], workspace);
    if (!branch.startsWith('ai/')) throw new Error('worktree branch must use the ai/ namespace');
    return { workspace, branch };
}
export function captureWorktreePatch(workspacePath, mainCheckout, runId) {
    const { workspace, branch } = validateWorktree(workspacePath, mainCheckout);
    return capturePatch(workspace, branch, runId);
}

function capturePatch(workspace, branch, snapshotId, expectedBase = null) {
    const base = git(['rev-parse', 'HEAD'], workspace);
    if (expectedBase && base !== expectedBase)
        throw new Error('attempt moved HEAD away from its baseline');
    const index = path.join(tmpdir(), `laep-index-${randomUUID()}`);
    const env = { ...process.env, GIT_INDEX_FILE: index };
    try {
        git(['read-tree', 'HEAD'], workspace, env);
        git(['add', '-A', '--', '.'], workspace, env);
        const tree = git(['write-tree'], workspace, env);
        const head = git(
            [
                '-c',
                'user.name=LAEP Snapshot',
                '-c',
                'user.email=laep-snapshot@localhost',
                'commit-tree',
                tree,
                '-p',
                base,
                '-m',
                `LAEP PatchSet snapshot ${snapshotId}`,
            ],
            workspace,
            env,
        );
        const safeRunId = String(snapshotId).replace(/[^A-Za-z0-9._-]/g, '_');
        const snapshot_ref = `refs/laep/patchsets/${safeRunId}`;
        const diff = git(['diff', '--binary', base, head], workspace);
        if (!diff) return null;
        if (Buffer.byteLength(diff, 'utf8') > 2 * 1024 * 1024)
            throw new Error(
                'patch exceeds 2 MiB inline limit; configure external artifact storage before proceeding',
            );
        git(['update-ref', snapshot_ref, head], workspace);
        const changed = git(['diff', '--name-only', base, head], workspace)
            .split('\n')
            .filter(Boolean);
        const numstat = git(['diff', '--numstat', base, head], workspace)
            .split('\n')
            .filter(Boolean);
        let insertions = 0,
            deletions = 0;
        for (const line of numstat) {
            const [a, b] = line.split('\t');
            if (a !== '-') insertions += Number(a) || 0;
            if (b !== '-') deletions += Number(b) || 0;
        }
        return {
            base_commit_sha: base,
            head_commit_sha: head,
            snapshot_ref,
            diff,
            branch,
            changed_files: changed,
            insertions,
            deletions,
        };
    } finally {
        try {
            unlinkSync(index);
        } catch {}
        try {
            unlinkSync(index + '.lock');
        } catch {}
    }
}

// Each attempt owns its checkout. A cancelled or expired DSH writer can keep
// running without modifying another attempt or the operator's source worktree.
export async function withTaskWorkspace(mainCheckout, workItem, task, patch, use, { signal } = {}) {
    signal?.throwIfAborted();
    const { workspace, branch } = validateWorktree(workItem.workspace_path, mainCheckout);
    const implementation = task.task_type === 'implementation';
    if (implementation && git(['status', '--porcelain'], workspace)) {
        if (task.agent_profile)
            throw new Error('The source worktree must be clean before creating an implementation attempt.');
        // AI-dedicated worktree (ai/ branch, owned by this LAEP attempt): a crashed
        // attempt or a read-only role regression may leave residue. Reset to the
        // committed baseline instead of failing the attempt — every landed attempt
        // snapshot lives in refs/laep/patchsets, so nothing durable is lost.
        console.warn(
            `[laep] worktree ${workspace} dirty before implementation, auto-resetting:\n${git(['status', '--porcelain'], workspace)}`,
        );
        git(['reset', '--hard'], workspace);
        git(['clean', '-fd'], workspace);
    }
    // Triage runs before any PatchSet exists; pin it to the committed baseline too.
    const commit = patch ? patch.head_commit_sha : git(['rev-parse', 'HEAD'], workspace);
    if (!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(commit)) throw new Error('invalid PatchSet commit');
    if (patch && !implementation) {
        if (
            !/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(patch.base_commit_sha) ||
            git(['diff', '--binary', patch.base_commit_sha, commit], workspace) !== patch.diff
        ) {
            throw new Error('PatchSet diff does not match its Git commits');
        }
    }
    const root = mkdtempSync(path.join(path.dirname(workspace), '.laep-attempt-'));
    const checkout = path.join(root, 'source');
    let added = false;
    try {
        // An interrupted checkout may have already registered a worktree.
        try {
            await worktreeGit(
                ['-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--detach', checkout, commit],
                workspace,
                signal,
            );
            added = true;
        } catch (error) {
            await worktreeGit(['worktree', 'remove', '--force', checkout], workspace).catch(() => {});
            throw error;
        }
        const capture = implementation
            ? () => capturePatch(checkout, branch, `${task.run_id}-${task.lease_id}`, commit)
            : undefined;
        return await use({ path: checkout, capture });
    } finally {
        try {
            if (added) await worktreeGit(['worktree', 'remove', '--force', checkout], workspace);
        } finally {
            rmSync(root, { recursive: true, force: true });
        }
    }
}
