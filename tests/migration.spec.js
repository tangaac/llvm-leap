// tests/migration.spec.js — design-v3 schema migrations.
// step 2: → v4 strips the stored `stage` field (stageOf is the only definition).
// The v1/v2 upgrade path was retired on 2026-11-30 (ticket store reset; pre-v3
// files are rejected loudly — see the tests below). The migration stays idempotent
// (current files pass through). Pure functions, no disk IO.
// 2026-11-27: loadState quarantine tests — a corrupt state file must be renamed
// aside and FAIL LOUDLY, never silently reset (the next save would otherwise
// overwrite the real state: every ticket forgotten, worktrees/MRs survive).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

process.env.LLVM_PIPELINE_HOME = mkdtempSync(path.join(tmpdir(), 'lpi-mig-'));

const { migrateState, SCHEMA_VERSION, loadState, saveState } = await import('../pipeline/state.js');

// SCHEMA_VERSION 本身不再单独断言：v3→v4 升级、幂等与“更新版本响拒”三个行为测试
// 已隐式锁死当前值；改版本号的人必然要改这三个测试。

test('v3 files upgrade to v4: only the stored stage is stripped', () => {
    const v3 = {
        schema_version: 3,
        tickets: {
            'github-issue:1': {
                id: 'github-issue:1',
                number: 1,
                source: 'github-issue',
                work_type: 'fix_issue',
                stage: 'fixing',
                events: [{ type: 'fix_started' }],
            },
        },
        history: [],
    };
    const v4 = migrateState(v3);
    assert.equal(v4.schema_version, 4);
    const rec = v4.tickets['github-issue:1'];
    assert.equal(rec.stage, undefined);
    assert.equal(rec.work_type, 'fix_issue'); // untouched
    assert.equal(rec.events[0].type, 'fix_started'); // facts untouched (stageOf derives 'fixing')
    assert.equal(v4.stage_shadow, undefined);
});

test('a file already on v4 passes through untouched (idempotent)', () => {
    const v4 = {
        schema_version: 4,
        tickets: {
            'github-pr:5': {
                id: 'github-pr:5',
                number: 5,
                source: 'github-pr',
                work_type: 'review_pr',
                events: [{ type: 'discovered' }],
            },
        },
        history: [],
    };
    const out = migrateState(v4);
    assert.equal(out.schema_version, 4);
    assert.equal(out.tickets['github-pr:5'].work_type, 'review_pr'); // E2 field rides along
    assert.equal(out.issues, undefined);
});

test('a newer schema is rejected loudly', () => {
    assert.throws(
        () => migrateState({ schema_version: SCHEMA_VERSION + 1, tickets: {} }),
        /newer than this plugin supports/,
    );
});

test('pre-v3 files are rejected loudly (v1/v2 upgrade path retired 2026-11-30)', () => {
    // Old generations of this repo produced files without schema_version (v1), with
    // bare-number issue dicts (v2). They are no longer migrated — fail loudly with
    // recovery instructions instead of silently reshaping unknown data.
    assert.throws(
        () => migrateState({ schema_version: 2, issues: { 12345: { number: 12345 } } }),
        /predates the composite-id ticket store/,
    );
    assert.throws(
        () => migrateState({ issues: { 9: { number: 9, stage: 'skipped' } } }),
        /predates the composite-id ticket store/,
    );
    assert.throws(
        () => migrateState({ schema_version: 1, tickets: {} }),
        /predates the composite-id ticket store/,
    );
});

// --- loadState disk behavior (2026-11-27) -------------------------------------

test('loadState: missing file → fresh state (first run)', () => {
    assert.deepEqual(loadState(), { schema_version: 4, version: 1, tickets: {}, history: [] });
});

test('loadState: a corrupt file is QUARANTINED and throws, never silently reset', async () => {
    saveState({
        schema_version: 4,
        version: 1,
        tickets: { 'github-issue:1': { id: 'github-issue:1', number: 1 } },
        history: [],
    });
    const file = path.join(process.env.LLVM_PIPELINE_HOME, 'pipeline-state.json');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(file, '{ this is not json');
    assert.throws(() => loadState(), /corrupt.*quarantined/i);
    // the original file is renamed aside, not deleted/overwritten
    const entries = readdirSync(process.env.LLVM_PIPELINE_HOME).filter((n) =>
        n.startsWith('pipeline-state.json.corrupt-'),
    );
    assert.equal(entries.length, 1, 'exactly one quarantine copy exists');
    assert.ok(
        readFileSync(path.join(process.env.LLVM_PIPELINE_HOME, entries[0]), 'utf8').includes(
            'this is not json',
        ),
        'the corrupt bytes survive for inspection',
    );
    assert.equal(
        existsSync(file),
        false,
        'the live file is gone (renamed), so no silent-reset save can clobber it',
    );
    // a fresh loadState now sees no file → fresh state (and the quarantine copy stays)
    assert.deepEqual(loadState().tickets, {});
});
