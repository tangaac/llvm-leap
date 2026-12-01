// tests/sources.spec.js — design-v3 step 5 (E3): source adapters.
// The inbox source owns its read side completely: card parsing, 900000+ numbering,
// the processed/ read position and the issue.json artifact. Facts are applied by
// the CALLER through engine.discovered — the source never writes pipeline state.
// Ingest is two-phase (2026-11-27): discover() is READ-ONLY (facts + cards);
// commit() runs after the state tx saved the card_file claim, so a crash anywhere
// heals on the next poll instead of losing the card.
// The github-issues source is network-backed; only its shape is asserted here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-src-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const {
    inbox,
    commit: inboxCommit,
    backfillArtifacts: inboxBackfill,
} = await import('../pipeline/sources/inbox.js');
const { githubIssues } = await import('../pipeline/sources/github-issues.js');
const { reopenCandidates } = await import('../pipeline/tools.js');
const { withTx, readTicket } = await import('../pipeline/engine.js');
const { stateFile } = await import('../pipeline/config.js');
const { stageOf } = await import('../pipeline/stage.js');

function dropCard(name, content) {
    mkdirSync(path.join(HOME, 'inbox'), { recursive: true });
    writeFileSync(path.join(HOME, 'inbox', name), content);
}

// One full ingest round: scan (read-only) → apply facts in a tx → commit.
function ingestRound() {
    return withTx((tx) => {
        const { facts, cards, stale, errors } = inbox.discover(tx.state);
        assert.ok(!errors.length, `unexpected card errors: ${JSON.stringify(errors)}`);
        for (const f of facts) tx.discovered(f.trigger, f.card);
        if (cards.length) tx.log('inbox_ingested', { count: cards.length });
        inboxCommit([...cards, ...stale]); // phase 2 runs after the tx body, before save — fine for tests
        return [...cards, ...stale];
    });
}

test('source names follow the E3 convention', () => {
    assert.equal(inbox.name, 'inbox');
    assert.equal(githubIssues.name, 'github-issue');
    assert.equal(typeof githubIssues.discover, 'function');
    assert.equal(typeof githubIssues.commentsSince, 'function');
});

test('inbox source: cards become facts; the caller applies them via engine', () => {
    dropCard('req-a.md', '# 修链接跳转\n正文说明');
    dropCard('req-b.json', JSON.stringify({ title: 'json 卡片', body: '描述' }));
    dropCard('notes.txt', 'not a card — wrong extension');

    // phase 1 is READ-ONLY: no move, no artifact yet
    const scan = withTx((tx) => inbox.discover(tx.state));
    assert.equal(scan.cards.length, 2);
    assert.ok(
        !existsSync(path.join(HOME, 'inbox', 'processed', 'req-a.md')),
        'discover must not move files',
    );

    const applied = ingestRound();
    assert.equal(applied.length, 2);
    const titles = applied.map((x) => x.title).sort();
    assert.deepEqual(titles, ['json 卡片', '修链接跳转']); // readdir order is not guaranteed
    const a = readTicket(applied.find((x) => x.title === '修链接跳转').number);
    assert.match(a.id, /^inbox:900\d{3}$/); // 900000+ namespace, composite id
    assert.equal(a.work_type, 'fix_issue');
    assert.equal(a.card_file, 'req-a.md'); // the claim that makes re-scan a no-op
    // read position: cards moved to processed/, artifact written
    assert.ok(existsSync(path.join(HOME, 'inbox', 'processed', 'req-a.md')));
    assert.ok(!existsSync(path.join(HOME, 'inbox', 'req-a.md')));
    const artifact = JSON.parse(
        readFileSync(path.join(HOME, 'issues', String(a.number), 'issue.json'), 'utf8'),
    );
    assert.equal(artifact.source, 'internal'); // artifact shape unchanged
    // txt file untouched (not a card)
    assert.ok(existsSync(path.join(HOME, 'inbox', 'notes.txt')));
});

test('inbox source: re-discover after apply yields nothing (no replay, claim by card_file)', () => {
    withTx((tx) => {
        const { facts, cards } = inbox.discover(tx.state);
        assert.deepEqual(facts, []);
        assert.deepEqual(cards, []);
    });
});

test('inbox source: a torn ingest heals (artifact backfilled, stale card moved)', () => {
    // simulate a crash AFTER the state tx but BEFORE commit(): delete the artifact
    // and put the card back into inbox/ (as if the rename never happened)
    const recA = Object.values(withTx((tx) => tx.state).tickets).find(
        (t) => t.card_file === 'req-a.md',
    );
    assert.ok(recA, 'the req-a ticket exists with its card_file claim');
    rmSync(path.join(HOME, 'issues', String(recA.number), 'issue.json'));
    mkdirSync(path.join(HOME, 'inbox'), { recursive: true });
    writeFileSync(path.join(HOME, 'inbox', 'req-a.md'), '# 修链接跳转\n正文说明');

    const state = withTx((tx) => tx.state); // current state, then heal outside a tx
    inboxBackfill(state);
    assert.ok(
        readFileSync(path.join(HOME, 'issues', String(recA.number), 'issue.json'), 'utf8').includes(
            '修链接跳转',
        ),
        'artifact restored from the card',
    );

    withTx((tx) => {
        const { facts, stale } = inbox.discover(tx.state);
        assert.deepEqual(facts, [], 'a claimed card is never re-ingested');
        assert.equal(stale.length, 1, 'the interrupted move is reported as stale');
        assert.equal(stale[0].number, recA.number);
        inboxCommit(stale);
    });
    assert.ok(
        existsSync(path.join(HOME, 'inbox', 'processed', 'req-a.md')),
        'commit finishes the interrupted move',
    );
    assert.ok(!existsSync(path.join(HOME, 'inbox', 'req-a.md')));
});

test('inbox source: a bad card is reported, never thrown', () => {
    dropCard('broken.json', '{ not json');
    withTx((tx) => {
        const { facts, errors } = inbox.discover(tx.state);
        assert.deepEqual(facts, []);
        assert.equal(errors.length, 1);
        assert.match(errors[0].error, /JSON|position|Unexpected/i);
    });
});

test('inbox source: a title-less json card is skipped with a reason', () => {
    // (.md without a heading falls back to the filename as title — by design;
    // only a title-less .json card is rejected.)
    dropCard('empty.json', JSON.stringify({ body: 'no title field' }));
    withTx((tx) => {
        const { facts, errors } = inbox.discover(tx.state);
        assert.deepEqual(facts, []);
        const mine = errors.filter((e) => e.file === 'empty.json');
        assert.equal(mine.length, 1);
        assert.equal(mine[0].error, 'card has no title');
    });
});

test('reopenCandidates: a superseded ticket whose upstream issue is open again is re-admitted', () => {
    const mk = (number, events) => ({
        id: `github-issue:${number}`,
        number,
        source: 'github-issue',
        title: 't',
        created_at: '2026-01-01T00:00:00Z',
        updated_at: '2026-01-01T00:00:00Z',
        events,
    });
    const state = {
        tickets: {
            supersededOne: mk(5001, [{ type: 'discovered' }, { type: 'superseded_issue_closed' }]),
            mergedOne: mk(5002, [{ type: 'discovered' }, { type: 'mr_merged' }]),
            openOne: mk(5003, [{ type: 'discovered' }, { type: 'triage_accepted' }]),
        },
        history: [],
    };
    assert.equal(stageOf(state.tickets.supersededOne), 'superseded');
    const items = [{ number: 5001 }, { number: 5002 }, { number: 5003 }, { number: 9999 }];
    assert.deepEqual(
        reopenCandidates(items, state).map((i) => i.number),
        [5001],
        'only superseded re-opens; merged is terminal success, pr_open is already tracked, unknown is new',
    );
});

test('state file stays engine-owned: the source modules never import state writers', () => {
    const src = readFileSync(new URL('../pipeline/sources/inbox.js', import.meta.url), 'utf8');
    assert.ok(
        !/saveState|upsertIssue|logEvent/.test(src),
        'inbox.js must not write pipeline state',
    );
    const gh = readFileSync(
        new URL('../pipeline/sources/github-issues.js', import.meta.url),
        'utf8',
    );
    assert.ok(
        !/saveState|upsertIssue|logEvent/.test(gh),
        'github-issues.js must not write pipeline state',
    );
});

// cleanup the temp home after the process exits (node:test runs these in-process)
process.on('exit', () => {
    try {
        rmSync(HOME, { recursive: true, force: true });
    } catch {}
});
void stateFile;
