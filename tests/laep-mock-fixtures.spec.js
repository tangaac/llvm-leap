import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonStore } from '../platform/application/store.js';
import { PlatformService } from '../platform/application/service.js';
import { WorkflowRegistry } from '../platform/workflows/registry.js';
import { seedMockFixtures } from '../platform/mock-fixtures.js';

test('broad mock fixtures cover LAEP screens and seed idempotently', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-fixtures-test-'));
    try {
        const first = await seedMockFixtures(home);
        const second = await seedMockFixtures(home);
        assert.equal(first.already_seeded, false);
        assert.equal(second.already_seeded, true);
        assert.equal(second.work_items, 14);
        assert.deepEqual(
            Object.keys(second.runs_by_status).sort(),
            ['cancelled', 'failed', 'paused', 'queued', 'running', 'waiting_human'],
        );
        assert.equal(second.schedules, 4);
        assert.equal(second.knowledge_entries, 3);
        assert.deepEqual(second.outbox_by_status, { done: 8, pending: 1, dead: 1, processing: 1 });

        const store = new JsonStore(home);
        const state = store.read();
        const service = new PlatformService(store, new WorkflowRegistry());
        const gates = await Promise.all(
            Object.keys(state.patchsets).map((id) => service.patchsetDetail(id)),
        );
        assert.ok(gates.some((x) => x.gate.reviewed && x.gate.checks_passed && !x.gate.approved));
        assert.ok(gates.some((x) => x.gate.blocking_findings > 0));
        assert.equal(Object.keys(state.work_items).length, 14);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});
