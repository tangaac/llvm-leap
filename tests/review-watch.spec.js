// tests/review-watch.spec.js — webhook-design.md@git-history §备选方案 a (2026-11-26):
// the no-admin cron pull-path. GitLab blocks webhook targets on private IPs, so
// a plain API check replaces the push: fresh MR notes → the SAME review_nudge
// fact the webhook writes → wake the tick via the panel advance route. The
// injected seams (gitlab / wake / configured / state) keep every rule testable
// without network or an LLM.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-rw-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { checkOnce } = await import('../pipeline/review-watch.js');
const { withTx } = await import('../pipeline/engine.js');

const configured = () => true;
const prOpen = (over) => ({
    id: 'github-issue:123',
    number: 123,
    source: 'github-issue',
    title: 't',
    pr_number: 7,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    last_review_check: '2026-01-01T01:00:00Z',
    events: [{ type: 'mr_created' }],
    ...over,
});
const stateWith = (...recs) => ({
    tickets: Object.fromEntries(recs.map((r) => [r.id, r])),
    history: [],
});

test('fresh notes → the same review_nudge fact + exactly one wake', async () => {
    // The check may run on an injected state, but the WRITE goes through withTx
    // (engine is the only state writer, disk-backed) — so this test seeds the
    // real state file in the tmp HOME, exactly like production.
    withTx((tx) => {
        tx.discovered({ source: 'github-issue', key: 123 }, { title: 'review-watch e2e' });
        tx.step('github-issue:123', {
            pr_number: 7,
            last_review_check: '2026-01-01T01:00:00Z',
            event: { type: 'mr_created' },
        });
    });
    const gitlab = {
        listNewMRNotes: async () => [
            { author: 'r1', at: '2026-01-01T02:00:00Z', body: 'rename x' },
        ],
    };
    let wakes = 0;
    const out = await checkOnce({
        configured,
        gitlab,
        wake: async () => {
            wakes++;
            return { ok: true };
        },
    });
    assert.deepEqual(out.nudged, [123]);
    assert.equal(out.woke.ok, true);
    assert.equal(wakes, 1);
    const rec = withTx((tx) => tx.state.tickets['github-issue:123']);
    assert.equal(rec.review_nudge.kind, 'review_watch');
    assert.equal(rec.events.at(-1).type, 'review_nudge');
});

test('no fresh notes → no nudge, no wake (empty poll costs nothing)', async () => {
    const gitlab = { listNewMRNotes: async () => [] };
    let wakes = 0;
    const out = await checkOnce({
        configured,
        gitlab,
        wake: async () => {
            wakes++;
            return {};
        },
        state: stateWith(prOpen()),
    });
    assert.deepEqual(out.nudged, []);
    assert.equal(out.woke, null);
    assert.equal(wakes, 0);
});

test('a pending nudge (newer than last_review_check) skips the ticket entirely', async () => {
    const gitlab = {
        listNewMRNotes: async () => {
            throw new Error('must not be queried while a nudge is pending');
        },
    };
    const out = await checkOnce({
        configured,
        gitlab,
        wake: async () => {
            throw new Error('no second wake');
        },
        state: stateWith(
            prOpen({
                review_nudge: { at: '2026-01-01T02:00:00Z', kind: 'review_watch', note_ids: [] },
            }),
        ),
    });
    assert.equal(out.checked, 0);
    assert.deepEqual(out.nudged, []);
});

test('per-ticket API errors are recorded, never crash the pass', async () => {
    const gitlab = {
        listNewMRNotes: async () => {
            throw new Error('500 internal');
        },
    };
    const out = await checkOnce({
        configured,
        gitlab,
        wake: async () => ({}),
        state: stateWith(prOpen()),
    });
    assert.equal(out.ok, false);
    assert.equal(out.errors[0].number, 123);
    assert.match(out.errors[0].error, /500/);
});

test('unconfigured gitlab → clean skip, no health noise', async () => {
    const out = await checkOnce({ configured: () => false, state: stateWith(prOpen()) });
    assert.equal(out.skipped, 'gitlab not configured');
    assert.deepEqual(out.nudged, []);
});

after(() => {
    rmSync(HOME, { recursive: true, force: true });
});
