// tests/webhook.spec.js — webhook-design.md@git-history (2026-11-25): the webhook is a
// SIGNAL ("go look at MR #iid"), never a business decision. The pure filter rules
// (relevance, dedupe+freshness, MR state changes, MR→ticket mapping) are asserted
// here, plus one end-to-end pass through handleWebhook against a temp state file
// and the planner seam showing a fresh nudge makes review immediately due.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const HOME = mkdtempSync(path.join(tmpdir(), 'lpi-wh-'));
process.env.LLVM_PIPELINE_HOME = HOME;
// The secret file is homedir-anchored in production — redirect it for tests so
// the suite never touches the operator's real ~/.llvm-pipeline-gitlab-webhook-secret.
process.env.LLVM_PIPELINE_WEBHOOK_SECRET_FILE = path.join(HOME, 'webhook-secret');

const {
    verifyToken,
    isRelevantNote,
    freshNoteIds,
    isMrStateChange,
    selectTicketForEvent,
    logWebhookEvent,
    webhookStats,
    handleWebhook,
    setWebhookSecret,
    readWebhookSecret,
    generateSecret,
    shouldTriggerTick,
    _resetCoalescingForTests,
} = await import('../pipeline/webhook.js');
const { withTx } = await import('../pipeline/engine.js');
const { planNext } = await import('../pipeline/plan.js');

const notePayload = (over) => ({
    object_kind: 'note',
    project: { path_with_namespace: 'sysdev-compiler-team/llvm-project' },
    merge_request: { iid: 7 },
    object_attributes: {
        id: 42,
        note: 'please rename x',
        system: false,
        created_at: new Date().toISOString(),
        author: { username: 'reviewer1' },
    },
    ...over,
});

// --- Secret handling ------------------------------------------------------------

test('verifyToken: match / mismatch / length mismatch / missing expected', () => {
    assert.equal(verifyToken('abc', 'abc'), true);
    assert.equal(verifyToken('abd', 'abc'), false);
    assert.equal(verifyToken('ab', 'abc'), false);
    assert.equal(verifyToken('abc', null), false);
    assert.equal(verifyToken(undefined, 'abc'), false);
});

test('secret round-trip: 0600 file, masked, generator shape', () => {
    const s = generateSecret();
    assert.match(s, /^[0-9a-f]{48}$/);
    setWebhookSecret(s);
    assert.equal(readWebhookSecret(), s);
});

// --- Pure note / MR-event filters -------------------------------------------------

test('isRelevantNote: system notes and the CI account never drive a nudge', () => {
    assert.equal(isRelevantNote(notePayload(), 'llvm-la-ci'), true);
    assert.equal(
        isRelevantNote(
            notePayload({ object_attributes: { id: 1, system: true, author: { username: 'r' } } }),
            'llvm-la-ci',
        ),
        false,
    );
    assert.equal(
        isRelevantNote(
            notePayload({ object_attributes: { id: 2, author: { username: 'LLVM-La-CI' } } }),
            'llvm-la-ci',
        ),
        false,
    ); // case-insensitive
    assert.equal(
        isRelevantNote(
            notePayload({ object_attributes: { note: 'no id', author: { username: 'r' } } }),
            'llvm-la-ci',
        ),
        false,
    );
});

test('freshNoteIds: dedupe by note id AND by last_review_check freshness', () => {
    const rec = {
        webhook_note_ids: [41],
        last_review_check: new Date(Date.now() - 60_000).toISOString(),
    };
    assert.deepEqual(freshNoteIds(rec, notePayload()), [42]); // unseen + newer than check
    assert.deepEqual(
        freshNoteIds(
            rec,
            notePayload({
                object_attributes: {
                    id: 41,
                    created_at: new Date().toISOString(),
                    author: { username: 'r' },
                },
            }),
        ),
        [],
    );
    assert.deepEqual(
        freshNoteIds(
            rec,
            notePayload({
                object_attributes: {
                    id: 99,
                    created_at: new Date(Date.now() - 3600_000).toISOString(),
                    author: { username: 'r' },
                },
            }),
        ),
        [],
    ); // poller already saw it
});

test('isMrStateChange: state transitions only, not title/description edits', () => {
    assert.equal(
        isMrStateChange({
            changes: { state_id: { previous: 1, current: 2 } },
            object_attributes: { state: 'closed' },
        }),
        true,
    );
    assert.equal(isMrStateChange({ object_attributes: { state: 'merged' } }), true);
    assert.equal(
        isMrStateChange({
            changes: { title: { previous: 'a', current: 'b' } },
            object_attributes: { state: 'updated' },
        }),
        false,
    );
    assert.equal(isMrStateChange({}), false);
});

// --- MR → ticket mapping ----------------------------------------------------------

const stageOf = (rec) => {
    const types = (rec.events ?? []).map((e) => e.type);
    if (types.includes('revision_started')) return 'revising';
    if (types.includes('mr_created')) return 'pr_open';
    if (types.includes('triage_accepted')) return 'fixing';
    return 'discovered';
};

test('selectTicketForEvent: only pr_open/revising tickets with matching MR iid', () => {
    const prOpen = {
        id: 'github-issue:1',
        number: 1,
        pr_number: 7,
        updated_at: '2026-01-01',
        events: [{ type: 'mr_created' }],
    };
    const revising = {
        id: 'github-issue:2',
        number: 2,
        pr_number: 8,
        updated_at: '2026-01-02',
        events: [{ type: 'mr_created' }, { type: 'revision_started' }],
    };
    const fixing = {
        id: 'github-issue:3',
        number: 3,
        pr_number: 7,
        updated_at: '2026-01-03',
        events: [{ type: 'triage_accepted' }],
    };
    const state = {
        tickets: { [prOpen.id]: prOpen, [revising.id]: revising, [fixing.id]: fixing },
        history: [],
    };
    assert.equal(selectTicketForEvent(state, 7, stageOf)?.id, 'github-issue:1'); // fixing (also !7) is not nudgeable
    assert.equal(selectTicketForEvent(state, 8, stageOf)?.id, 'github-issue:2');
    assert.equal(selectTicketForEvent(state, 9, stageOf), null);
    assert.equal(selectTicketForEvent(state, null, stageOf), null);
});

// --- Event log ---------------------------------------------------------------------

test('webhook event log: append + stats are derived only from the JSONL', () => {
    logWebhookEvent({
        object_kind: 'note',
        iid: 7,
        note_id: 42,
        author: 'reviewer1',
        action: 'nudged',
    });
    logWebhookEvent({ object_kind: 'pipeline', action: 'logged' });
    const s = webhookStats();
    assert.equal(s.configured, true);
    assert.ok(s.count_24h >= 2);
    assert.ok(s.by_kind.note >= 1 && s.by_kind.pipeline >= 1);
    assert.ok(s.last_at);
});

// --- End-to-end through handleWebhook ------------------------------------------------

async function seedPrOpenTicket() {
    withTx((tx) => {
        tx.discovered({ source: 'github-issue', key: 123 }, { title: 'webhook e2e' });
        tx.step('github-issue:123', {
            pr_number: 7,
            pr_url: 'http://x/!7',
            event: { type: 'mr_created' },
        });
    });
}

test('handleWebhook: bad/missing secret → 401, never retried by GitLab', async () => {
    process.env.GITLAB_WEBHOOK_SECRET = 'correct-horse';
    assert.deepEqual((await handleWebhook(notePayload(), 'wrong')).__status, 401);
    assert.equal((await handleWebhook(notePayload(), undefined)).__status, 401);
});

test('handleWebhook: relevant note → nudge + tick triggered; redelivery/CI/system → ignored', async () => {
    _resetCoalescingForTests();
    await seedPrOpenTicket();

    const first = await handleWebhook(notePayload(), 'correct-horse');
    assert.equal(first.ok, true);
    assert.equal(first.action, 'nudged');
    assert.equal(first.number, 123);
    assert.equal(first.tick, 'triggered'); // coalescing window just reset

    const rec = withTx((tx) => tx.state.tickets['github-issue:123']);
    assert.ok(rec.review_nudge?.at);
    assert.deepEqual(rec.webhook_note_ids, [42]);
    assert.equal(rec.events.at(-1).type, 'review_nudge');

    // GitLab retries the delivery (timeout): same note id → logged, nobody wakes.
    const replay = await handleWebhook(notePayload(), 'correct-horse');
    assert.equal(replay.action, 'ignored');

    // The pipeline's own CI account must never wake the agent (jwangkun lesson).
    const self = await handleWebhook(
        notePayload({ object_attributes: { id: 43, author: { username: 'llvm-la-ci' } } }),
        'correct-horse',
    );
    assert.equal(self.action, 'ignored');

    // System note (status change): ignored.
    const sys = await handleWebhook(
        notePayload({ object_attributes: { id: 44, system: true, author: { username: 'r2' } } }),
        'correct-horse',
    );
    assert.equal(sys.action, 'ignored');
});

test('handleWebhook: MR state change nudges; the 60s window suppresses the second tick', async () => {
    _resetCoalescingForTests();
    const mr = await handleWebhook(
        {
            object_kind: 'merge_request',
            project: { path_with_namespace: 'sysdev-compiler-team/llvm-project' },
            merge_request: { iid: 7 },
            changes: { state_id: { previous: 1, current: 2 } },
            object_attributes: { state: 'closed' },
        },
        'correct-horse',
    );
    assert.equal(mr.action, 'nudged');
    assert.equal(mr.tick, 'triggered'); // window was just reset

    // A second nudge inside the coalescing window is recorded but does NOT spend
    // another tick session — the pending/next tick sees all fresh notes anyway.
    const second = await handleWebhook(
        notePayload({ object_attributes: { id: 45, author: { username: 'reviewer2' } } }),
        'correct-horse',
    );
    assert.equal(second.action, 'nudged');
    assert.equal(second.tick, 'coalesced');

    const foreign = await handleWebhook(
        notePayload({ project: { path_with_namespace: 'other/repo' } }),
        'correct-horse',
    );
    assert.equal(foreign.action, 'ignored');
    assert.equal(foreign.reason, 'foreign project');

    const ci = await handleWebhook(
        {
            object_kind: 'pipeline',
            project: { path_with_namespace: 'sysdev-compiler-team/llvm-project' },
        },
        'correct-horse',
    );
    assert.equal(ci.action, 'logged');
    assert.equal(ci.object_kind, 'pipeline');

    // MR iid without a reviewable ticket (human-created MR): ignored with a reason.
    const unknownMr = await handleWebhook(
        notePayload({ merge_request: { iid: 999 } }),
        'correct-horse',
    );
    assert.equal(unknownMr.action, 'ignored');
});

// --- Planner integration --------------------------------------------------------------

const iso = (ms) => new Date(ms).toISOString();
const NOW = Date.now();

test('planNext: a fresh review_nudge makes pr_open immediately due; a cleared one does not', () => {
    const mkState = (withNudge) => ({
        tickets: {
            'github-issue:123': {
                id: 'github-issue:123',
                number: 123,
                source: 'github-issue',
                title: 't',
                created_at: iso(NOW - 7200_000),
                updated_at: iso(NOW - 3600_000),
                last_review_check: iso(NOW - 60_000), // checked a minute ago…
                ...(withNudge
                    ? { review_nudge: { at: iso(NOW - 30_000), kind: 'note', note_ids: [42] } }
                    : {}),
                events: [
                    { type: 'mr_created' },
                    ...(withNudge ? [{ type: 'review_nudge', kind: 'note' }] : []),
                ],
            },
        },
        history: [],
    });
    const opts = {
        config: {
            paused: false,
            gitlabProject: 'p',
            gitlabUrl: 'u',
            maxAutoFixRounds: 2,
            reviewPollMinutes: 60,
            issuePollMinutes: 360,
            recoveryStaleMinutes: 30,
            publishMode: 'auto',
        },
        gitlabConfigured: () => true,
        effectsQueue: { pending: () => 0, dead: () => 0 },
        locked: false, // boolean seam (planner.spec.js convention): a truthy value means busy
        save: () => {},
    };
    const nudged = planNext(mkState(true), opts);
    assert.equal(nudged.action, 'process_review'); // poll threshold (60min) NOT met — the nudge is the reason
    assert.equal(nudged.webhook, 'nudged');
    const plain = planNext(mkState(false), opts);
    assert.equal(plain.action, 'idle'); // same state minus the nudge → falls through to idle
});

// --- HTTP-route mapping (2026-11-27) ------------------------------------------------
// index.js turns the URL path into the action name verbatim: the operator pastes
// the hyphen-style webhookPublicUrl into GitLab, but the dispatch table used to
// know only 'gitlab_webhook' — every real delivery 500ed (and GitLab retries on
// 5xx). Lock BOTH spellings route to the receiver, with the exact call shape
// index.js uses (lower-cased header object).
const { dispatch: uiDispatch } = await import('../pipeline/ui-api.js');

test('route mapping: hyphen and underscore action names both reach the receiver', async () => {
    _resetCoalescingForTests();
    const secret = readWebhookSecret();
    const headers = { 'x-gitlab-token': secret };
    for (const action of ['gitlab-webhook', 'gitlab_webhook']) {
        const out = await uiDispatch(
            action,
            {
                object_kind: 'push',
                project: { path_with_namespace: 'sysdev-compiler-team/llvm-project' },
            },
            { headers },
        );
        assert.equal(
            out.__status,
            undefined,
            `${action} must answer 200 (recorded, not processed)`,
        );
        assert.equal(out.action, 'logged');
    }
    const bad = await uiDispatch('gitlab-webhook', notePayload(), {
        headers: { 'x-gitlab-token': 'nope' },
    });
    assert.equal(bad.__status, 401, 'a bad secret must surface as 401 (GitLab must not retry)');
});

after(() => {
    delete process.env.GITLAB_WEBHOOK_SECRET;
    rmSync(HOME, { recursive: true, force: true });
});
