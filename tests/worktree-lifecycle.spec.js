// tests/worktree-lifecycle.spec.js — worktree 生命周期（P2 provision + P3 对账/回收）。
// 2026-12-01 设计评审定案的护栏：referenced / dirty / grace 三重拒绝；adopt 仅限
// 「合法 linked ai/ worktree 但 state 断档」的崩溃恢复；dirty 永不自动回收（Q11）。
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync, existsSync, realpathSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const HOME = mkdtempSync(path.join(os.tmpdir(), 'lpi-wtlc-'));
process.env.LLVM_PIPELINE_HOME = path.join(HOME, 'pipeline');
process.env.LAEP_HOME = path.join(HOME, 'laep');
process.env.LLVM_PIPELINE_WORKTREE_GRACE_DAYS = '7';

const git = (args, cwd) =>
    execFileSync('git', args, { encoding: 'utf8', cwd, maxBuffer: 16 * 1024 * 1024 });

// fixture 主检出：main 提交 + upstream 基线 ref（免 fetch）+ 新鲜 FETCH_STAMP
const MAIN = path.join(HOME, 'llvm-project');
mkdirSync(MAIN, { recursive: true });
git(['init', '-q', '--initial-branch=main'], MAIN);
git(['config', 'user.email', 't@t'], MAIN);
git(['config', 'user.name', 't'], MAIN);
writeFileSync(path.join(MAIN, 'a.cpp'), 'a\n');
git(['add', '.'], MAIN);
git(['commit', '-qm', 'base'], MAIN);
git(['update-ref', 'refs/pipeline/upstream-main', 'HEAD'], MAIN);

const WTROOT = path.join(HOME, 'pipeline', 'worktrees');
mkdirSync(WTROOT, { recursive: true });
// 硬规则 6 教训（2026-12-01）：P2 provision 内部走 loadConfig().mainCheckout，
// env 不指向 fixture 就会漏到真实主检出（曾致真实 llvm-project 注册了 8 个
// tmp 路径 worktree）。mainCheckout 也必须隔离。
process.env.LLVM_PIPELINE_MAIN_CHECKOUT = MAIN;
// 新鲜 fetch 戳 → provision 内的 ensureUpstreamSynced 跳过真实 fetch（测试隔离）
writeFileSync(path.join(HOME, 'pipeline', '.last-upstream-fetch'), String(Date.now()));

const { workspaceSlug, ensureWorkspace, auditWorktrees, reclaimWorktree, worktreeList } =
    await import('../platform/runtime/workspace.js');

after(() => {
    try {
        rmSync(HOME, { recursive: true, force: true });
    } catch {
        /* mkdtemp 竞态可忽略 */
    }
});

const referencedOf = (map) => map; // {absPath: 'work_item:wi_x'} 形状
const canonicalPath = (value) => realpathSync.native(value);

test('workspaceSlug: deterministic wi-<hex10> from wi_ ids', () => {
    assert.equal(workspaceSlug('wi_1d287368d4b742a9951163637cb6403b'), 'wi-1d287368d4');
    assert.equal(workspaceSlug('wi_1d287368d4b742a9951163637cb6403b'), workspaceSlug('wi_1d287368d4b742a9951163637cb6403b'));
});

test('ensureWorkspace: create → adopt (crash-recovery) → explicit conflicts', () => {
    const args = { mainCheckout: MAIN, worktreesRoot: WTROOT, baseRef: 'refs/pipeline/upstream-main' };

    const ws = ensureWorkspace({ ...args, slug: workspaceSlug('wi_aabbccdd11223344') });
    assert.equal(ws.created, true);
    assert.ok(ws.path.startsWith(WTROOT));
    assert.ok(ws.branch.startsWith('ai/laep-'));
    assert.ok(existsSync(ws.path));

    // 幂等重建：已被引用（自己落账后）→ adopt 路径只在无人引用时走；
    // 这里测「存在但无引用」= 断档恢复
    const again = ensureWorkspace({ ...args, slug: workspaceSlug('wi_aabbccdd11223344') });
    assert.equal(again.created, false);
    assert.equal(again.adopted, true);
    assert.equal(again.branch, ws.branch);

    // 目录存在但不是 worktree → 显式报错（不静默复用）
    mkdirSync(path.join(WTROOT, 'wi_straydir'), { recursive: true });
    assert.throws(
        () => ensureWorkspace({ ...args, slug: 'wi_straydir' }),
        /not a linked worktree/,
    );

    // 分支不在 ai/ 命名空间 → 显式报错
    git(['worktree', 'add', path.join(WTROOT, 'wi_foreign'), '-b', 'feature/x', 'HEAD'], MAIN);
    assert.throws(
        () => ensureWorkspace({ ...args, slug: 'wi_foreign' }),
        /only ai\/\* branches/,
    );

    // 被其他工单引用 → 显式报错
    assert.throws(
        () =>
            ensureWorkspace({
                ...args,
                slug: workspaceSlug('wi_aabbccdd11223344'),
                referencedPaths: [ws.path],
            }),
        /referenced by another work item/,
    );

    // 基线缺失 → 显式报错
    assert.throws(
        () =>
            ensureWorkspace({
                ...args,
                slug: 'wi_nobase',
                baseRef: 'refs/pipeline/missing-baseline',
            }),
        /refs\/pipeline\/missing-baseline/,
    );
});

test('auditWorktrees: referenced / orphan / orphan_dirty classification + grace', () => {
    // 引用中的：A（LAEP 工单）+ legacy ticket 的 worktree
    const wsA = path.join(WTROOT, 'wi-aabbccdd11'); // workspaceSlug('wi_aabbccdd11223344') 的真实目录名
    const dirtyTree = path.join(WTROOT, 'wi_dirtytree');
    ensureWorkspace({ mainCheckout: MAIN, worktreesRoot: WTROOT, slug: 'wi_dirtytree' });
    writeFileSync(path.join(dirtyTree, 'scratch.txt'), 'leftover\n');

    const referencedMap = referencedOf({
        [path.resolve(wsA)]: 'work_item:wi_aabbccdd11223344',
    });
    const store = {
        // 内存 store 桩：只带 worktree_orphans 事务语义（audit 只读写这一个键）
        _o: {},
        transaction(fn) {
            const s = { worktree_orphans: this._o };
            fn(s);
            this._o = s.worktree_orphans;
        },
        read() {
            return { worktree_orphans: this._o };
        },
    };
    const audit = auditWorktrees({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
    });
    const byPath = new Map(audit.entries.map((e) => [e.path, e]));
    const refA = byPath.get(canonicalPath(wsA));
    assert.equal(refA.status, 'referenced');
    assert.equal(refA.referenced_by, 'work_item:wi_aabbccdd11223344');
    assert.equal(refA.reclaimable, false);

    const dirty = byPath.get(canonicalPath(dirtyTree));
    assert.equal(dirty.status, 'orphan_dirty');
    assert.equal(dirty.dirty, true);
    assert.equal(dirty.reclaimable, false);

    // 主检出本身也在 worktree list 里：不在 worktreesRoot 下 → outside（不算
    // 孤儿、不记首见、永不回收）
    const mainRow = byPath.get(canonicalPath(MAIN));
    assert.equal(mainRow.status, 'outside');
    assert.equal(mainRow.in_root, false);
    assert.equal(mainRow.reclaimable, false);

    // stats 汇总
    assert.equal(audit.stats.total >= 3, true);
    assert.equal(audit.stats.referenced >= 1, true);
    assert.equal(audit.stats.orphan_dirty >= 1, true);

    // 宽限期：首见=now → 7 天后可回收，现在拒
    const clean = path.join(WTROOT, 'wi_cleanorphan');
    ensureWorkspace({ mainCheckout: MAIN, worktreesRoot: WTROOT, slug: 'wi_cleanorphan' });
    const cleanAbs = canonicalPath(clean);
    const audit2 = auditWorktrees({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
    });
    const cleanRow = audit2.entries.find((e) => e.path === cleanAbs);
    assert.equal(cleanRow.status, 'orphan');
    assert.equal(cleanRow.reclaimable, false);
    assert.ok(cleanRow.grace_remaining_days >= 1, 'grace window not elapsed');

    // 时间伪造：首见推到 8 天前 → reclaimable
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 3600 * 1000).toISOString();
    store.transaction((s) => {
        s.worktree_orphans[cleanAbs] = {
            first_seen_at: eightDaysAgo,
            dirty: false,
        };
    });
    const audit3 = auditWorktrees({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
    });
    assert.equal(
        audit3.entries.find((e) => e.path === cleanAbs).reclaimable,
        true,
    );

    // --- reclaim 三重护栏 ---
    // referenced 拒
    const ref1 = reclaimWorktree({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
        target: wsA,
    });
    assert.equal(ref1.ok, false);
    assert.equal(ref1.reason, 'referenced');

    // dirty 拒（且不删目录）
    const ref2 = reclaimWorktree({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
        target: dirtyTree,
    });
    assert.equal(ref2.ok, false);
    assert.equal(ref2.reason, 'dirty');
    assert.ok(existsSync(dirtyTree), 'dirty tree must survive');

    // grace 未到拒（用还没首见的树 → not_registered_orphan；再用已过期的 clean → ok）
    const ref3 = reclaimWorktree({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
        target: path.join(WTROOT, 'wi_dirtytree2'), // 不存在的目标
    });
    assert.equal(ref3.ok, false);
    assert.equal(ref3.reason, 'not_a_linked_worktree');

    // worktreesRoot 之外的路径拒（防任意路径）
    const ref4 = reclaimWorktree({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
        target: path.join(HOME, 'llvm-project'),
    });
    assert.equal(ref4.ok, false);
    assert.equal(ref4.reason, 'outside_worktrees_root');

    // 过了宽限期的 clean 孤儿 → 回收成功，目录消失，orphan 记录清除，分支保留
    const ref5 = reclaimWorktree({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
        target: clean,
    });
    assert.equal(ref5.ok, true);
    assert.equal(ref5.removed, true);
    assert.ok(!existsSync(clean), 'worktree dir removed');
    assert.equal(ref5.branch, 'ai/laep-wi_cleanorphan');
    assert.ok(
        git(['branch', '--list', 'ai/laep-wi_cleanorphan'], MAIN).trim() !== '',
        'branch is kept (artifacts audit trail)',
    );
    assert.equal(store.read().worktree_orphans[cleanAbs], undefined);

    // 非 worktree 路径拒
    const ref6 = reclaimWorktree({
        store,
        mainCheckout: MAIN,
        worktreesRoot: WTROOT,
        graceDays: 7,
        referencedMap,
        target: path.join(WTROOT, 'wi_straydir'),
    });
    assert.equal(ref6.ok, false);
    assert.equal(ref6.reason, 'not_a_linked_worktree');
});

test('worktreeList: porcelain entries include main checkout and provisioned trees', () => {
    const list = worktreeList(MAIN);
    assert.ok(list.some((x) => x.path === canonicalPath(MAIN)));
    assert.ok(list.some((x) => x.branch === 'ai/laep-wi-aabbccdd11'));
});

// ---- P2 端到端：真实 runtime 组装 → createWorkItem → provision 落账 ----------
test('provisionLaepWorkspace: creates + persists workspace on a work item (idempotent)', async () => {
    const { configureLaepHome, provisionLaepWorkspace } = await import(
        '../platform/runtime.js'
    );
    configureLaepHome(path.join(HOME, 'laep'));
    const { getRuntime } = await import('../platform/runtime.js');
    const service = getRuntime().service;

    const wi = await service.createWorkItem({
        title: 'P2 provision 冒烟工单',
        kind: 'bug',
    });
    assert.equal(wi.workspace_path, null, 'precondition: no workspace yet');

    const ws = await provisionLaepWorkspace(wi);
    assert.ok(ws.workspace_path.startsWith(WTROOT), 'workspace under worktrees root');
    assert.ok(ws.workspace_branch.startsWith('ai/laep-wi-'));
    assert.ok(existsSync(ws.workspace_path));

    // 落账断言（真实写路径：setWorkItemWorkspace 事务）
    const after = await service.getWorkItem(wi.id);
    assert.equal(after.workspace_path, ws.workspace_path);
    assert.equal(after.workspace_branch, ws.workspace_branch);
    assert.ok(after.workspace_provisioned_at);

    // 幂等：再次 provision 同一工单 → 同一 workspace，不改绑
    const again = await provisionLaepWorkspace(after);
    assert.equal(again.workspace_path, ws.workspace_path);

    // 改绑拒绝：换 id 的工单不可绑到已被占用的 workspace
    const other = await service.createWorkItem({ title: '另一单', kind: 'bug' });
    await assert.rejects(
        () => service.setWorkItemWorkspace(other.id, { path: ws.workspace_path, branch: 'x' }),
        /already bound to/,
    );
});
