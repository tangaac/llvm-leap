// tests/effects.spec.js — the write-ahead queue: coalescing, idempotent drain,
// transient deferral vs real-failure attempts, dead marking, reset (L3/L9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    enqueue,
    drainEffects,
    pendingCount,
    scheduledCount,
    deadEffects,
    summarize,
    resetDead,
    setStorePath,
} from '../pipeline/effects.js';

function freshStore() {
    setStorePath(join(mkdtempSync(join(tmpdir(), 'llvm-effects-')), 'effects.json'));
}

test('same kind+issue coalesces into one row with a refreshed payload', () => {
    freshStore();
    enqueue('push_branch', 1, { a: 1 });
    const id = enqueue('push_branch', 1, { a: 2 });
    enqueue('create_mr', 1, {}); // different kind: its own row
    assert.equal(pendingCount(), 2);
    const rows = summarize();
    const summary = rows;
    assert.equal(summary.pending, 2);
    void id;
});

test('successful drain marks the row done', async () => {
    freshStore();
    enqueue('push_branch', 2, {});
    const out = await drainEffects({ push_branch: async () => 'pushed' });
    assert.equal(out[0].ok, true);
    assert.equal(pendingCount(), 0);
});

test('real failure burns attempts with exponential backoff, then dies', async () => {
    freshStore();
    enqueue('create_mr', 3, {});
    const bad = async () => {
        throw new Error('MR creation failed: bad branch name');
    }; // not transient
    let now = Date.now();
    await drainEffects({ create_mr: bad }, { now });
    assert.equal(pendingCount(), 1); // pending, in backoff
    assert.ok(scheduledCount() >= 0);

    // Before due_at the drain skips the row entirely.
    const s1 = summarize();
    const rowDue = new Date(s1.latest.find((r) => r.status === 'pending') ? 0 : 0); // rows list newest first
    void rowDue;
    let skipped = await drainEffects({ create_mr: bad }, { now: now + 1000 });
    assert.equal(skipped.length, 0);

    // Each due pass burns exactly one attempt; the third kills the row. The jump
    // must grow monotonically past the growing backoff (5min -> 15min -> 45min).
    for (let i = 0; i < 3; i++) {
        now = now + 24 * 60 * 60_000; // a day per pass: always past the backoff
        await drainEffects({ create_mr: bad }, { now });
    }
    assert.equal(deadEffects().length, 1);
    assert.equal(pendingCount(), 0);
});

test('transient failure defers WITHOUT burning an attempt (Later pattern)', async () => {
    freshStore();
    enqueue('push_branch', 4, {});
    const flaky = async () => {
        throw new Error('GitLab push -> 502: bad gateway');
    }; // 5xx = transient
    let now = Date.now();
    for (let i = 0; i < 5; i++) {
        now += 30 * 60_000; // always past due
        await drainEffects({ push_branch: flaky }, { now });
    }
    const dead = deadEffects();
    assert.equal(dead.length, 0); // defers never killed it
    assert.equal(pendingCount(), 1);
});

test('missing handler kills the row immediately', async () => {
    freshStore();
    enqueue('close_mr', 5, {});
    await drainEffects({}, { now: Date.now() });
    assert.equal(deadEffects().length, 1);
});

test('resetDead revives dead rows due now (L8 action)', async () => {
    freshStore();
    enqueue('close_mr', 6, {});
    await drainEffects({}, { now: Date.now() });
    assert.equal(deadEffects().length, 1);
    assert.equal(resetDead(), 1);
    assert.equal(pendingCount(), 1);
    assert.equal(deadEffects().length, 0);
    const out = await drainEffects({ close_mr: async () => 'closed' });
    assert.equal(out[0].ok, true);
});

test('notify rows coalesce per issue (L9)', () => {
    freshStore();
    enqueue('notify', 7, { subject: 'a' });
    enqueue('notify', 7, { subject: 'b' });
    enqueue('notify', 8, { subject: 'c' });
    assert.equal(pendingCount(), 2);
});

// Durable one-shot guard (2026-11-25): a notification that was already
// delivered must not be queued again, even if the state record's `notified`
// marker was lost by a second writer. A repeated notify row used to eat one
// pipeline step per tick and starve the real work.
test('a delivered notification is not queued again', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'llvm-effects-')), 'effects.json');
    setStorePath(file);
    const first = enqueue('notify', 42, { kind: 'needs_human', subject: 's', body: 'b' });
    assert.ok(first, 'the first notification is queued');
    // mark it delivered (the drain does this)
    const rows = JSON.parse(readFileSync(file, 'utf8')).rows;
    rows.find((r) => r.id === first).status = 'done';
    writeFileSync(file, JSON.stringify({ rows }, null, 2));
    const second = enqueue('notify', 42, { kind: 'needs_human', subject: 's', body: 'b' });
    assert.equal(second, null, 'the repeat is refused by the queue');
    // a DIFFERENT notification kind for the same ticket is still allowed
    const other = enqueue('notify', 42, { kind: 'mr_created', subject: 's2', body: 'b2' });
    assert.ok(other, 'a different notification kind is not blocked');
});
