// tests/worktree-changes.spec.js — 工单详情的工作树块（2026-12，深链 better-sidebar）:
// server 半边 = pipeline/git.js 的 changeList（porcelain 状态 × 两侧 + numstat）
// 和 ui-api issueDetail 里的 worktree.changes / repo_root。client 半边的深链
// （ctx.betterSidebar openTab/openFile）是浏览器侧代码，测试只锁数据契约。
// 学自 dsh-better-sidebar §changes（staged/unstaged 各自成行）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HOME = mkdtempSync(path.join(os.tmpdir(), 'lpi-wtchanges-'));
process.env.LLVM_PIPELINE_HOME = path.join(HOME, 'pipeline');

const git = (args, cwd) =>
    execFileSync('git', args, { encoding: 'utf8', cwd, maxBuffer: 16 * 1024 * 1024 });

// 测试隔离（硬规则 6）：一切都在 mkdtemp 里，绝不碰真实主检出。
const ROOT = path.join(HOME, 'repo');
mkdirSync(ROOT, { recursive: true });
git(['init', '-q', '--initial-branch=main'], ROOT);
git(['config', 'user.email', 't@t'], ROOT);
git(['config', 'user.name', 't'], ROOT);
writeFileSync(path.join(ROOT, 'base.txt'), 'base\n');
writeFileSync(path.join(ROOT, 'renamed-src.txt'), 'r1\n');
git(['add', '.'], ROOT);
git(['commit', '-qm', 'base'], ROOT);

// linked worktree —— 与 pipeline/git.js ensureWorktree 的挂法同构（git worktree add）。
const WT = path.join(HOME, 'wt');
git(['worktree', 'add', '-b', 'ai/llvm-issue-4242', WT, 'main'], ROOT);

// —— 在 worktree 里构造四类变更 ——
// 1) 未暂存修改（numstat 有计数）
writeFileSync(path.join(WT, 'base.txt'), 'base\nchanged\n');
// 2) 已暂存新增（porcelain A + cached numstat）
writeFileSync(path.join(WT, 'added.cpp'), 'int main() { return 0; }\n');
git(['add', 'added.cpp'], WT);
// 3) 未跟踪文件（porcelain ??，无 numstat）
writeFileSync(path.join(WT, 'scratch.md'), '# scratch\n');
// 4) 已暂存重命名（porcelain R  old -> new；numstat 路径字段是 `old => new`）
git(['mv', 'renamed-src.txt', 'renamed-dst.txt'], WT);

const { changeList } = await import('../pipeline/git.js');

after(() => {
    try {
        rmSync(HOME, { recursive: true, force: true });
    } catch {
        /* CI 里 mkdtemp 竞态可忽略 */
    }
});

test('changeList: one row per (path × side) with porcelain status + numstat', () => {
    const rows = changeList(WT);
    const byKey = new Map(rows.map((r) => [`${r.staged ? 's' : 'u'}:${r.path}`, r]));

    // 未暂存修改：status M、unstaged、计数来自 worktree 侧 numstat
    const mod = byKey.get('u:base.txt');
    assert.ok(mod, 'unstaged base.txt row exists');
    assert.equal(mod.status, 'M');
    assert.equal(mod.staged, false);
    assert.equal(mod.additions, 1);
    assert.equal(mod.deletions, 0);
    assert.equal(mod.untracked, false);

    // 已暂存新增：status A、staged、计数来自 cached numstat
    const add = byKey.get('s:added.cpp');
    assert.ok(add, 'staged added.cpp row exists');
    assert.equal(add.status, 'A');
    assert.equal(add.staged, true);
    assert.equal(add.additions, 1);

    // 未跟踪：status ?、无计数
    const untracked = byKey.get('u:scratch.md');
    assert.ok(untracked, 'untracked scratch.md row exists');
    assert.equal(untracked.status, '?');
    assert.equal(untracked.untracked, true);
    assert.equal(untracked.additions, null);

    // 重命名：身份取新路径、status R
    const ren = byKey.get('s:renamed-dst.txt');
    assert.ok(ren, 'rename row uses the NEW path');
    assert.equal(ren.status, 'R');
    assert.equal(ren.staged, true);

    // 同一文件两侧各改 → 各成一行（学自 better-sidebar：组内带各自的读数）
    writeFileSync(path.join(WT, 'added.cpp'), 'int main() { return 1; }\n');
    const rows2 = changeList(WT);
    assert.equal(
        rows2.filter((r) => r.path === 'added.cpp').length,
        2,
        'a path changed on both sides lands twice (staged + unstaged)',
    );
});

test('changeList: a broken/non-git dir yields [] instead of throwing', () => {
    const empty = mkdtempSync(path.join(os.tmpdir(), 'lpi-nogit-'));
    try {
        assert.deepEqual(changeList(empty), []);
    } finally {
        rmSync(empty, { recursive: true, force: true });
    }
});

test('ui-api issueDetail: worktree.changes + repo_root ride the worktree block', async () => {
    const { withTx } = await import('../pipeline/engine.js');
    const { dispatch } = await import('../pipeline/ui-api.js');

    const NUMBER = 4242;
    withTx((tx) => {
        const rec = tx.discovered({ source: 'inbox', key: NUMBER }, { title: 'wt detail' });
        tx.step(rec.id, { event: { type: 'fix_started', round: 1 } });
        // workerReported 是真实写路径：worktree/branch 字段由此落账（硬规则 4）。
        tx.workerReported(rec.id, {
            round: 1,
            status: 'ok',
            result: {},
            ok: true,
            branch: 'ai/llvm-issue-4242',
            worktree: WT,
        });
    });

    const detail = await dispatch('issue', { number: NUMBER }, {});
    assert.equal(detail.worktree.dir, WT);
    assert.equal(detail.worktree.branch, 'ai/llvm-issue-4242');
    assert.ok(Array.isArray(detail.worktree.changes));
    assert.ok(detail.worktree.changes.length >= 4, 'all four crafted changes are listed');
    assert.equal(detail.worktree.repo_root, WT);
    const untracked = detail.worktree.changes.find((c) => c.path === 'scratch.md');
    assert.equal(untracked?.untracked, true);

    // diff deep-link 需要的字段一个不能少（client 端 SidebarDiffRef 的种子）
    const row = detail.worktree.changes.find((c) => c.path === 'base.txt');
    for (const key of ['path', 'staged', 'untracked', 'status', 'additions', 'deletions'])
        assert.ok(key in row, `change row carries ${key}`);
});
