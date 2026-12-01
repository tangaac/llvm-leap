// tests/notes.spec.js — the MR-note filter (L1, jwangkun-fork lesson): only HUMAN
// comments from OTHER accounts drive revision rounds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterNewNotes } from '../pipeline/gitlab.js';

const note = (over = {}) => ({
    system: false,
    author: { username: 'reviewer1' },
    created_at: '2026-11-25T12:00:00Z',
    body: 'please fix the nit',
    ...over,
});

test('system notes never drive revisions', () => {
    const out = filterNewNotes([note({ system: true })], '2026-11-25T00:00:00Z', 'llvm-la-ci');
    assert.equal(out.length, 0);
});

test('the CI account never wakes itself (self-trigger guard)', () => {
    const out = filterNewNotes(
        [
            note({ author: { username: 'llvm-la-ci' }, body: 'pipeline: revision 2 pushed' }),
            note({ author: { username: 'LLVM-LA-CI' }, body: 'case-insensitive' }),
            note({ author: { username: 'human' }, body: 'lgTM' }),
        ],
        '2026-11-25T00:00:00Z',
        'llvm-la-ci',
    );
    assert.equal(out.length, 1);
    assert.equal(out[0].author, 'human');
});

test('empty ciLogin keeps self notes (filter disabled)', () => {
    const out = filterNewNotes(
        [note({ author: { username: 'llvm-la-ci' } })],
        '2026-11-25T00:00:00Z',
        '',
    );
    assert.equal(out.length, 1);
});

test('only notes newer than since survive; mapping shapes the row', () => {
    const out = filterNewNotes(
        [
            note({ created_at: '2026-11-25T11:00:00Z' }),
            note({ created_at: '2026-11-25T13:00:00Z', body: 'new' }),
        ],
        '2026-11-25T12:00:00Z',
        'llvm-la-ci',
    );
    assert.equal(out.length, 1);
    assert.deepEqual(out[0], { author: 'reviewer1', at: '2026-11-25T13:00:00Z', body: 'new' });
});
