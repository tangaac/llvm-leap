import path from 'node:path';
import { homedir } from 'node:os';

export function runtimeConfig() {
    const home = path.resolve(process.env.LAEP_HOME ?? path.join(homedir(), 'tangyan', 'laep'));
    return {
        home,
        mainCheckout: path.resolve(
            process.env.LAEP_LLVM_CHECKOUT ??
                process.env.LLVM_MAIN_CHECKOUT ??
                path.join(homedir(), 'tangyan', 'llvm-project'),
        ),
        upstreamRepo: process.env.LAEP_UPSTREAM_REPO ?? 'llvm/llvm-project',
        litTarget: process.env.LAEP_LIT_TARGET ?? 'check-llvm-codegen-loongarch',
        worktreesRoot: path.join(home, 'worktrees'),
        worktreeGraceDays: Math.max(1, Number(process.env.LAEP_WORKTREE_GRACE_DAYS ?? 7)),
    };
}
