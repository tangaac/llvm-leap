import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { captureWorktreePatch, withTaskWorkspace } from '../platform/runtime/git-snapshot.js';
import { verifyLlvmPatch } from '../platform/runtime/llvm-verifier.js';
const git = (args, cwd) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
let root, main, worktree, base;
before(() => {
    root = mkdtempSync(path.join(os.tmpdir(), 'laep-git-'));
    main = path.join(root, 'llvm');
    worktree = path.join(root, 'worktree');
    execFileSync('git', ['init', main]);
    git(['config', 'user.name', 'Test'], main);
    git(['config', 'user.email', 'test@example.com'], main);
    writeFileSync(path.join(main, 'README.md'), 'base\n');
    git(['add', '.'], main);
    git(['commit', '-m', 'base'], main);
    base = git(['rev-parse', 'HEAD'], main);
    git(['worktree', 'add', '-b', 'ai/test', worktree], main);
});
test('capture PatchSet includes tracked and untracked files without changing branch/index', () => {
    writeFileSync(path.join(worktree, 'README.md'), 'base\nchanged\n');
    writeFileSync(path.join(worktree, 'new.cpp'), 'int main() {}\n');
    const before = git(['rev-parse', 'HEAD'], worktree);
    const snap = captureWorktreePatch(worktree, main, 'run_test');
    assert.equal(snap.base_commit_sha, base);
    assert.equal(snap.branch, 'ai/test');
    assert.ok(snap.head_commit_sha);
    assert.ok(snap.diff.includes('changed'));
    assert.ok(snap.diff.includes('new.cpp'));
    assert.deepEqual(snap.changed_files.sort(), ['README.md', 'new.cpp']);
    assert.equal(git(['rev-parse', 'HEAD'], worktree), before);
    assert.match(git(['status', '--short'], worktree), /README.md/);
    assert.equal(git(['cat-file', '-t', snap.head_commit_sha], worktree), 'commit');
    assert.equal(git(['rev-parse', snap.snapshot_ref], worktree), snap.head_commit_sha);
});
test('reject main checkout and non-ai branch', () => {
    assert.throws(() => captureWorktreePatch(main, main, 'run'), /separate/);
    git(['branch', 'feature/not-ai'], main);
    const alt = path.join(root, 'alt');
    git(['worktree', 'add', alt, 'feature/not-ai'], main);
    assert.throws(() => captureWorktreePatch(alt, main, 'run'), /ai\//);
});
test('implementation attempts and review use separate worktrees at their pinned commits', async () => {
    const clean = path.join(root, 'clean');
    git(['worktree', 'add', '-b', 'ai/clean', clean], main);
    const item = { workspace_path: clean };
    const implementation = { task_type: 'implementation', run_id: 'r1', lease_id: 'first' };
    const patch = await withTaskWorkspace(
        main,
        item,
        implementation,
        null,
        async ({ path: first, capture }) => {
            writeFileSync(path.join(first, 'README.md'), 'first attempt\n');
            await withTaskWorkspace(
                main,
                item,
                { ...implementation, lease_id: 'second' },
                null,
                ({ path: second }) => {
                    assert.notEqual(second, first);
                    assert.equal(readFileSync(path.join(second, 'README.md'), 'utf8'), 'base\n');
                },
            );
            return capture();
        },
    );
    assert.equal(git(['status', '--porcelain'], clean), '');
    assert.equal(git(['rev-parse', 'HEAD'], clean), base);
    await withTaskWorkspace(
        main,
        item,
        { task_type: 'independent_review' },
        patch,
        ({ path: review }) => {
            assert.equal(git(['rev-parse', 'HEAD'], review), patch.head_commit_sha);
            assert.equal(readFileSync(path.join(review, 'README.md'), 'utf8'), 'first attempt\n');
        },
    );
    await assert.rejects(
        withTaskWorkspace(
            main,
            item,
            { task_type: 'verification' },
            { ...patch, diff: 'forged' },
            () => {
                assert.fail('mismatched Git commits must not be checked out');
            },
        ),
        /diff does not match/,
    );
    assert.doesNotMatch(git(['worktree', 'list'], main), /\.laep-attempt-/);
});

test('LLVM verifier records exit status and stops after a failed command', async () => {
    const commands = [];
    const patch = { head_commit_sha: base };
    const result = await verifyLlvmPatch(
        { path: worktree, patch },
        {
            target: 'check-llvm-codegen-loongarch',
            run: async (command, args, cwd, env) => {
                commands.push(command);
                assert.equal(cwd, worktree);
                assert.deepEqual(Object.keys(env).sort(), ['LC_ALL', 'PATH', 'TMPDIR']);
                return {
                    command: [command, ...args].join(' '),
                    code: command === 'cmake' ? 1 : 0,
                    tail: command === 'git' ? base : 'build diagnostic',
                };
            },
        },
    );
    assert.deepEqual(commands, ['git', 'cmake']);
    assert.equal(result.status, 'failed');
    assert.equal(result.exit_code, 1);
    assert.equal(result.head_commit_sha, base);
    assert.match(result.evidence.at(-1).output_sha256, /^[a-f0-9]{64}$/);
});

after(() => rmSync(root, { recursive: true, force: true }));
