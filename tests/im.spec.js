// tests/im.spec.js — dsbot-lessons §1.5 (IM 通知): the Feishu/DingTalk/WeCom
// webhook transports (payload shapes, response-code checks, failure taxonomy),
// the notify_im one-shot guard, and the dual-channel enqueue on notifyIssueEvent.
// Real HTTP against a localhost stub server — no external calls.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';

const HOME = mkdtempSync(join(tmpdir(), 'lpi-im-'));
process.env.LLVM_PIPELINE_HOME = HOME;

const { imPayload, sendIM, imKinds } = await import('../pipeline/im.js');
const { enqueue, drainEffects, setStorePath, summarize } = await import('../pipeline/effects.js');
const { applyCommand, withTx } = await import('../pipeline/engine.js');
const { notifyIssueEvent } = await import('../pipeline/notify.js');

// --- payload shapes (pure) -------------------------------------------------------

test('imPayload: three platform shapes, unknown platform throws', () => {
    assert.deepEqual(imPayload('feishu', 'hi'), { msg_type: 'text', content: { text: 'hi' } });
    assert.deepEqual(imPayload('dingtalk', 'hi'), { msgtype: 'text', text: { content: 'hi' } });
    assert.deepEqual(imPayload('wecom', 'hi'), { msgtype: 'text', text: { content: 'hi' } });
    assert.throws(() => imPayload('slack', 'hi'), /unknown IM platform/);
    assert.deepEqual(imKinds(), ['feishu', 'dingtalk', 'wecom']);
});

// --- sendIM against a stub server ------------------------------------------------

let server, url, lastBody, respond;
before(async () => {
    server = createServer((req, res) => {
        let buf = '';
        req.on('data', (c) => {
            buf += c;
        });
        req.on('end', () => {
            lastBody = JSON.parse(buf || '{}');
            respond(res);
        });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    url = `http://127.0.0.1:${server.address().port}/hook`;
});

test('sendIM: feishu ok / platform-level rejection', async () => {
    respond = (res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ code: 0 }));
    };
    const out = await sendIM({ text: 'hello', url, kind: 'feishu' });
    assert.equal(out.sent, true);
    assert.equal(lastBody.msg_type, 'text');

    respond = (res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ code: 9499, msg: 'Bad Request' }));
    };
    const bad = await sendIM({ text: 'hello', url, kind: 'feishu' });
    assert.equal(bad.sent, false);
    assert.match(bad.why, /feishu code=9499/);
});

test('sendIM: dingtalk and wecom use errcode', async () => {
    respond = (res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ errcode: 0, errmsg: 'ok' }));
    };
    assert.equal((await sendIM({ text: 'x', url, kind: 'dingtalk' })).sent, true);
    assert.equal(lastBody.msgtype, 'text');
    assert.equal((await sendIM({ text: 'x', url, kind: 'wecom' })).sent, true);
    respond = (res) => {
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({ errcode: 310000, errmsg: 'sign not match' }));
    };
    const bad = await sendIM({ text: 'x', url, kind: 'dingtalk' });
    assert.equal(bad.sent, false);
    assert.match(bad.why, /310000/);
});

test('sendIM: HTTP failure and network refusal are worded for the effects retry', async () => {
    respond = (res) => {
        res.statusCode = 502;
        res.end('bad gateway');
    };
    const http = await sendIM({ text: 'x', url, kind: 'feishu' });
    assert.equal(http.sent, false);
    assert.match(http.why, /-> 502/);

    const down = await sendIM({ text: 'x', url: 'http://127.0.0.1:1/hook', kind: 'feishu' });
    assert.equal(down.sent, false);
    assert.match(down.why, /IM POST 失败|ECONNREFUSED|fetch failed/);
});

test('sendIM: unconfigured / malformed config is a clean no-op, not a crash', async () => {
    assert.equal(
        (await sendIM({ text: 'x', url: '', kind: 'feishu' })).why,
        'IM 未配置（留空禁用）',
    );
    assert.match(
        (await sendIM({ text: 'x', url: 'ftp://x', kind: 'feishu' })).why,
        /http\(s\) URL/,
    );
    assert.match((await sendIM({ text: 'x', url, kind: 'slack' })).why, /未知 IM 平台/);
});

// --- effects: notify_im one-shot guard ---------------------------------------------

test('notify_im rides the one-shot guard per (issue, notification kind)', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'lpi-im2-')), 'effects.json');
    setStorePath(file);
    const id1 = enqueue('notify_im', 7, { kind: 'needs_human', text: 't' });
    assert.ok(id1);
    const q = JSON.parse(readFileSync(file, 'utf8'));
    q.rows.find((r) => r.id === id1).status = 'done';
    writeFileSync(file, JSON.stringify(q));
    // same (issue, notification kind) already done → null (同一条绝不发两遍)
    assert.equal(enqueue('notify_im', 7, { kind: 'needs_human', text: 't' }), null);
    // different notification kind → its own row
    assert.ok(enqueue('notify_im', 7, { kind: 'mr_created', text: 't' }));
    // different issue → its own row
    assert.ok(enqueue('notify_im', 8, { kind: 'needs_human', text: 't' }));
});

// --- notifyIssueEvent: mail + IM ride the same event -------------------------------

test('notifyIssueEvent enqueues mail + IM rows; IM text is compact and secret-free', async () => {
    const store = join(mkdtempSync(join(tmpdir(), 'lpi-im3-')), 'effects.json');
    setStorePath(store);
    const state = { tickets: {}, history: [] };
    const rec = applyCommand(
        state,
        'discovered',
        { source: 'github-issue', key: 555 },
        { title: 'wrong vector shuffle' },
    );
    rec.last_error = 'checker blocked: assertion in LoongArchISelLowering';
    rec.branch = 'ai/loong-555';
    const out = notifyIssueEvent(rec, 'needs_human');
    assert.equal(out.queued, true);
    assert.ok(out.im_effect_id, 'IM effect enqueued alongside mail');

    const rows = JSON.parse(readFileSync(store, 'utf8')).rows;
    const imRow = rows.find((r) => r.kind === 'notify_im');
    const mailRow = rows.find((r) => r.kind === 'notify');
    assert.ok(imRow && mailRow);
    assert.equal(imRow.payload.kind, 'needs_human');
    assert.match(imRow.payload.text, /#555/);
    assert.match(imRow.payload.text, /需要人工/);
    // compact + no secrets/paths (dsbot-lessons §1.5: 密钥永不进 IM)
    assert.ok(imRow.payload.text.length < 200);
    assert.ok(!/glpat|token|secret/i.test(imRow.payload.text));
    assert.match(mailRow.payload.subject, /挂起待救援/);

    // Second call for the same (issue, kind): the rec.notified marker blocks it.
    const again = notifyIssueEvent(rec, 'needs_human');
    assert.equal(again.queued, undefined);
    assert.match(again.why, /already notified/);
});

test('notify_im unconfigured channel settles as done via the drain handler', async () => {
    setStorePath(join(mkdtempSync(join(tmpdir(), 'lpi-im4-')), 'effects.json'));
    enqueue('notify_im', 9, { kind: 'needs_human', text: 't' });
    const { effectHandlers } = await import('../pipeline/tools.js');
    const out = await drainEffects(effectHandlers());
    assert.equal(out[0].ok, true); // disabled ≠ failing: health board stays clean
    assert.deepEqual(summarize().pending, 0);
});

after(async () => {
    await new Promise((r) => server.close(r));
    rmSync(HOME, { recursive: true, force: true });
});
