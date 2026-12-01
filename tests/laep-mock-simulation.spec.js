import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runMockSimulation } from '../platform/mock-simulation.js';

test('full mock lifecycle uses isolated LAEP state and completes exact PatchSet gate', async () => {
    const home = mkdtempSync(path.join(tmpdir(), 'laep-mock-test-'));
    try {
        const report = await runMockSimulation({ home });
        assert.equal(report.run_status, 'succeeded');
        assert.equal(report.no_network, true);
        assert.deepEqual(report.patchset_gate_before_approval, {
            patchset_id: report.patchset_id,
            reviewed: true,
            checks_passed: true,
            approved: false,
            blocking_findings: 0,
            ready: false,
        });
        assert.equal(report.patchset_gate_after_approval.ready, true);
        assert.deepEqual(report.tasks.map((x) => x.status), Array(5).fill('succeeded'));
        assert.deepEqual(report.outbox.map((x) => x.status), ['done']);
        const state = JSON.parse(readFileSync(path.join(home, 'platform-state.json'), 'utf8'));
        assert.equal(Object.keys(state.work_items).length, 1);
        assert.equal(Object.keys(state.patchsets).length, 1);
        assert.equal(state.quality_checks[Object.keys(state.quality_checks)[0]].status, 'passed');
        assert.equal(Object.values(state.approvals)[0].verified_operator, true);
    } finally {
        rmSync(home, { recursive: true, force: true });
    }
});
