// An interrupted fix run (host restart, killed activation) produced no
// conclusion — it must not burn one of the two auto-fix rounds, but it may not
// retry the same round forever either.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nextFixRound } from '../pipeline/tools.js';

const rec = (fields = {}) => ({
    fix_rounds: 1,
    interrupted_attempts: 0,
    events: [{ at: '2026-11-25T08:30:18.914Z', type: 'fix_started', round: 1 }],
    ...fields,
});

test('a normal attempt advances the round', () => {
    const r = nextFixRound({ fix_rounds: 0, events: [{ type: 'update' }] });
    assert.equal(r.round, 1);
    assert.equal(r.interrupted, false);
});

test('an interrupted attempt retries the same round', () => {
    const r = nextFixRound(rec());
    assert.equal(r.round, 1);
    assert.equal(r.interrupted, true);
});

test('a repeatedly crashing worker eventually advances the round', () => {
    // two interruptions of the same round already happened → the next attempt
    // must move on, or the pipeline would loop on one round forever
    const r = nextFixRound(rec({ interrupted_attempts: 2 }));
    assert.equal(r.round, 2);
    assert.equal(r.interrupted, false);
});

test('a finished run advances the round', () => {
    const r = nextFixRound(rec({ events: [{ type: 'fix_finished', round: 1 }] }));
    assert.equal(r.round, 2);
    assert.equal(r.interrupted, false);
});

test('a worktree error is an interrupted attempt too (no conclusion, no round burned)', () => {
    const r = nextFixRound({
        fix_rounds: 1,
        interrupted_attempts: 0,
        events: [{ type: 'worktree_error' }],
    });
    assert.equal(r.round, 1);
    assert.equal(r.interrupted, true);
});

// --- git-level tests (2026-11-27 fixes): retryable worktrees + publish resume --
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const { snapshotAndReset, branchHasCommits } = await import('../pipeline/git.js');

function git(dir, ...args) {
    return execFileSync('git', args, { cwd: dir, encoding: 'utf8' });
}
function tempRepo() {
    const dir = mkdtempSync('lpi-git-');
    git(dir, 'init', '-q', '-b', 'main');
    git(dir, 'config', 'user.name', 't');
    git(dir, 'config', 'user.email', 't@t');
    writeFileSync(dir + '/base.txt', 'base\n');
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', 'base');
    git(dir, 'update-ref', 'refs/pipeline/upstream-main', 'HEAD'); // the pipeline's baseline ref
    return dir;
}

test('snapshotAndReset: archived diff includes new files, tree ends clean, second call is a no-op', () => {
    const dir = tempRepo();
    try {
        writeFileSync(dir + '/modified.txt', 'changed\n');
        writeFileSync(dir + '/new-test.mir', 'untracked content\n');
        const snap = snapshotAndReset(dir);
        assert.ok(snap, 'a dirty tree produces a snapshot');
        assert.match(snap, /modified\.txt/);
        assert.match(
            snap,
            /new-test\.mir/,
            'untracked files are IN the archived diff (add -A first)',
        );
        assert.match(snap, /untracked content/, 'their content survives in the archive');
        assert.equal(git(dir, 'status', '--porcelain').trim(), '', 'tree is clean after the reset');
        assert.equal(snapshotAndReset(dir), null, 'a clean tree is a no-op (null)');
        assert.equal(git(dir, 'status', '--porcelain').trim(), '');
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test('branchHasCommits: tip vs baseline ref decides', () => {
    const dir = tempRepo();
    try {
        assert.equal(branchHasCommits(dir), false, 'tip == baseline → no pipeline commit yet');
        writeFileSync(dir + '/fix.txt', 'fix\n');
        git(dir, 'add', '-A');
        git(dir, 'commit', '-q', '-m', 'fix');
        assert.equal(
            branchHasCommits(dir),
            true,
            'tip beyond baseline → commit present (crashed-publish resume path)',
        );
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
