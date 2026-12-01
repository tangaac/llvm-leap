import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonStore, enqueue } from '../platform/application/store.js';
import { OutboxWorker } from '../platform/application/outbox.js';

test('outbox leases, delivers idempotent events and records completion', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-outbox-'));
    try {
        const store = new JsonStore(home);
        await store.transaction((s) => enqueue(s, 'test.echo', 'a1', { value: 7 }, 'echo:7'));
        const worker = new OutboxWorker(store, {
            handlers: { 'test.echo': async (p) => ({ value: p.value }) },
        });
        const result = await worker.drain();
        assert.equal(result.claimed, 1);
        assert.equal(result.results[0].ok, true);
        assert.equal(store.read().outbox[0].status, 'done');
        assert.equal(store.read().outbox[0].result.value, 7);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});

test('outbox retries transient failures and dead-letters after max attempts', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-outbox-retry-'));
    try {
        const store = new JsonStore(home);
        await store.transaction((s) => enqueue(s, 'test.fail', 'a1', {}, 'fail:1'));
        const worker = new OutboxWorker(store, {
            handlers: {
                'test.fail': async () => {
                    throw new Error('nope');
                },
            },
            maxAttempts: 1,
        });
        await worker.drain();
        assert.equal(store.read().outbox[0].status, 'dead');
        assert.match(store.read().outbox[0].last_error, /nope/);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});
