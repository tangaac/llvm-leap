// tests/ui-resume.spec.js — the rescue button's server half (2026-11-27 fix):
// ui-api 'resume' compared `rec.stage` against 'needs_human', but the stored
// stage field is GONE since schema v4 (migration deletes it; engine refuses to
// write one). rec.stage was always undefined → the panel's「送回质量门」button
// failed 100% of the time. The route must judge from the DERIVED stage (stageOf).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-resume-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { dispatch } = await import('../pipeline/ui-api.js');
const { withTx, readTicket } = await import('../pipeline/engine.js');
const { stageOf } = await import('../pipeline/stage.js');

const seed = (number, events) =>
    withTx((tx) => {
        const rec = tx.discovered({ source: 'inbox', key: number }, { title: `t${number}` });
        for (const e of events) tx.step(rec.id, { event: e });
        return rec;
    });

test('resume: a needs_human ticket is marked for rescue (derived-stage judgment)', async () => {
    seed(910001, [
        { type: 'triage_accepted' },
        { type: 'fix_started', round: 1 },
        { type: 'auto_fix_exhausted' },
    ]);
    const rec = readTicket(910001);
    assert.equal(stageOf(rec), 'needs_human');
    assert.equal(rec.stage, undefined, 'precondition: no stored stage field exists (schema v4)');

    const out = await dispatch('resume', { number: 910001 }, {});
    assert.deepEqual(out, { ok: true, number: 910001, next_tick_will: 'resume_issue' });
    const after = readTicket(910001);
    assert.equal(
        after.resume_requested,
        true,
        'the tick will pick this up (planNext rescue branch)',
    );
});

test('resume: a non-parked ticket is rejected with the DERIVED stage in the message', async () => {
    seed(910002, [{ type: 'triage_accepted' }]);
    await assert.rejects(
        () => dispatch('resume', { number: 910002 }, {}),
        /is at stage fixing/,
        'the error names the derived stage, not "undefined"',
    );
});

process.on('exit', () => {
    try {
        rmSync(HOME, { recursive: true, force: true });
    } catch {}
});
