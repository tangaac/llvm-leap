import path from 'node:path';
import { homedir } from 'node:os';

export function runtimeConfig({ repoPath = null, upstreamRepo = null, baseBranch = null } = {}) {
    const home = path.resolve(process.env.LAEP_HOME ?? path.join(homedir(), 'tangyan', 'laep'));
    const mainCheckout = path.resolve(
        repoPath ??
            process.env.LAEP_REPO_CHECKOUT ??
            process.env.LAEP_LLVM_CHECKOUT ??
            process.env.LLVM_MAIN_CHECKOUT ??
            path.join(homedir(), 'tangyan', 'llvm-project'),
    );
    return {
        home,
        mainCheckout,
        repoCheckout: mainCheckout,
        upstreamRepo: upstreamRepo ?? process.env.LAEP_UPSTREAM_REPO ?? 'llvm/llvm-project',
        baseBranch: baseBranch ?? process.env.LAEP_BASE_BRANCH ?? 'main',
        workspaceProvider: process.env.LAEP_WORKSPACE_PROVIDER ?? 'local-git-worktree',
        litTarget: process.env.LAEP_LIT_TARGET ?? 'check-llvm-codegen-loongarch',
        worktreesRoot: path.join(home, 'worktrees'),
        worktreeGraceDays: Math.max(1, Number(process.env.LAEP_WORKTREE_GRACE_DAYS ?? 7)),
    };
}
