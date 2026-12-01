// Transcript capture/rendering (design-v4 C1「看」): the operator must be able to
// see WHAT the role agent did, not only its verdict.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

// The pipeline home is read lazily from the env — point it at a scratch dir
// before the modules touch it.
process.env.LLVM_PIPELINE_HOME = mkdtempSync(path.join(tmpdir(), 'llvm-transcript-'));

const { sessionIdFor, issueNumberOf, renderTimeline, readTranscript, attachSessionCapture } =
    await import('../pipeline/transcript.js');

test('session id round trip: the issue number is recoverable from the id', () => {
    const id = sessionIdFor(243704, 'worker', 2, 'abcd1234');
    assert.equal(id, 'llvm-issue-243704-worker-r2-abcd1234');
    assert.equal(issueNumberOf(id), 243704);
    // inbox tickets use the 900000+ namespace — same shape
    assert.equal(issueNumberOf(sessionIdFor(900001, 'gate', 1, 'ffff0000')), 900001);
});

test('ids we do not own are never captured', () => {
    assert.equal(issueNumberOf('session-abc'), null);
    assert.equal(issueNumberOf(''), null);
    assert.equal(issueNumberOf(null), null);
});

test('renderTimeline shows reasoning, tool calls and results', () => {
    const md = renderTimeline([
        { type: 'session/created', data: { cwd: '/work/issue-1', preset: 'standard' } },
        { type: 'user/message', data: { content: [{ type: 'text', text: 'fix the bug' }] } },
        {
            type: 'assistant/message',
            data: {
                message: {
                    role: 'assistant',
                    content: [{ type: 'reasoning', text: 'Look at the CMake target first' }],
                },
            },
        },
        { type: 'tool/call', data: { name: 'grep', arguments: '{"pattern":"RISCV"}' } },
        {
            type: 'tool/result',
            data: { message: { content: [{ type: 'text', text: 'no match' }] } },
        },
    ]);
    assert.match(md, /会话建立 · 工作目录 `\/work\/issue-1`/);
    assert.match(md, /\*\*用户消息\*\*/);
    assert.match(md, /> \*\*思考\*\*/);
    assert.match(md, /\*\*工具\*\* `grep`/);
    assert.match(md, /↩ \*\*结果\*\*/);
    assert.match(md, /no match/);
});

test('long tool output is clipped but says so', () => {
    const long = 'x'.repeat(5000);
    const md = renderTimeline(
        [{ type: 'tool/result', data: { message: { content: [{ type: 'text', text: long }] } } }],
        { maxText: 100 },
    );
    assert.ok(md.length < 500);
    assert.match(md, /已截断/);
});

test('readTranscript parses the captured event stream and tolerates a torn line', () => {
    const number = 4242;
    const id = sessionIdFor(number, 'checker', 1, 'aaaabbbb');
    const dir = path.join(process.env.LLVM_PIPELINE_HOME, 'issues', String(number), 'sessions');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
        path.join(dir, `${id}.jsonl`),
        JSON.stringify({ type: 'assistant/message', data: { message: { content: [] } } }) +
            '\n' +
            '{"type":"tool/call","data":{"name":"ls"}}\n' +
            '{broken line\n',
    );
    const events = readTranscript(number, id);
    assert.equal(events.length, 2);
    assert.equal(events[1].type, 'tool/call');
    // unknown session → empty, never throws
    assert.deepEqual(readTranscript(number, 'llvm-issue-4242-worker-r9-zzzzzzzz'), []);
});

// Two scopes may see the same child session (plugin scope + parent agent scope);
// the sequence number keeps the capture from writing an event twice.
test('overlapping listeners write each event exactly once', () => {
    const number = 5555;
    const id = sessionIdFor(number, 'worker', 1, 'ccccdddd');
    const fakeCtx = () => {
        const listeners = [];
        return {
            listeners,
            on(name, fn) {
                listeners.push([name, fn]);
                return () => {};
            },
        };
    };
    const a = fakeCtx();
    const b = fakeCtx();
    attachSessionCapture(a);
    attachSessionCapture(b);
    const session = {
        id,
        header: { cwd: '/work', parentSession: 'session-parent', agentPreset: 'standard' },
    };
    const events = [
        {
            type: 'assistant/message',
            seq: 1,
            time: 1,
            data: { message: { content: [{ type: 'text', text: 'hi' }] } },
        },
        { type: 'tool/call', seq: 2, time: 2, data: { name: 'grep', arguments: '{}' } },
    ];
    for (const ctx of [a, b]) {
        for (const [name, fn] of ctx.listeners) {
            if (name === 'session/created') fn(session);
            if (name === 'session/event') for (const ev of events) fn(session, ev);
        }
    }
    const written = readTranscript(number, id);
    // created + 2 events, each written once
    assert.equal(written.length, 3);
    assert.equal(written.filter((e) => e.type === 'tool/call').length, 1);
});

// design-v4 C3: the operator must be able to jump INTO a role session. The
// deep link needs the parent session (the tick session that ran the role) and
// the subagent mode — both come from the captured header events.
test('readSessionMeta extracts the deep-link metadata from a captured transcript', async () => {
    const { readSessionMeta, deepLinkTarget, roleOf } = await import('../pipeline/transcript.js');
    const id = sessionIdFor(244168, 'gate', 1, 'ea61bfd3');
    const dir = path.join(process.env.LLVM_PIPELINE_HOME, 'issues', '244168', 'sessions');
    mkdirSync(dir, { recursive: true });
    writeFileSync(
        path.join(dir, `${id}.jsonl`),
        [
            JSON.stringify({
                type: 'session/created',
                seq: -1,
                time: 1795593097698,
                data: {
                    cwd: '/home/llvm-ci/tangyan',
                    parent: 'session-0d634d3c',
                    origin: 'subagent',
                },
            }),
            JSON.stringify({
                type: 'subagent/descriptor',
                seq: 0,
                time: 1795593097701,
                data: { mode: 'continuable', label: 'Gate 接单判断' },
            }),
            JSON.stringify({
                type: 'session/title',
                seq: 18,
                time: 1795593097850,
                data: { title: 'You are the Pipeline Gate' },
            }),
            JSON.stringify({
                type: 'tool/call',
                seq: 20,
                time: 1795593097900,
                data: { name: 'grep' },
            }),
        ].join('\n') + '\n',
    );

    const meta = readSessionMeta(244168, id);
    assert.equal(meta.role, 'gate');
    assert.equal(meta.round, 1);
    assert.equal(meta.parent, 'session-0d634d3c');
    assert.equal(meta.mode, 'continuable');
    assert.equal(meta.label, 'Gate 接单判断');
    assert.equal(meta.title, 'You are the Pipeline Gate');
    assert.equal(meta.events, 4);
    assert.ok(meta.started_at);

    // the navigation target addresses the child through its DIRECT parent
    const target = deepLinkTarget(meta);
    assert.equal(target.parentSessionId, 'session-0d634d3c');
    assert.equal(target.childSessionId, id);
    assert.equal(target.mode, 'continuable');

    // role parsing
    assert.deepEqual(roleOf(id), { number: 244168, role: 'gate', round: 1 });
    assert.equal(roleOf('session-abc'), null);
});

test('a session without a parent falls back to the plain session id', async () => {
    const { readSessionMeta, deepLinkTarget } = await import('../pipeline/transcript.js');
    const meta = readSessionMeta(244168, 'llvm-issue-244168-worker-r1-nosuch');
    assert.equal(meta.parent, null);
    assert.equal(deepLinkTarget(meta), 'llvm-issue-244168-worker-r1-nosuch');
});
