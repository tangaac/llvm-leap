import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLaepServer } from '../platform/api/server.js';
let home, app, base;
before(async () => {
    home = mkdtempSync(path.join(os.tmpdir(), 'laep-api-'));
    app = createLaepServer({ home, host: '127.0.0.1', port: 0 });
    const addr = await app.listen();
    base = `http://127.0.0.1:${addr.port}`;
});
test('health and console are served', async () => {
    const h = await fetch(base + '/healthz');
    assert.equal(h.status, 200);
    assert.equal((await h.json()).ok, true);
    const page = await fetch(base + '/');
    assert.match(await page.text(), /LLVM Engineering Platform|工单中心|Issue Center/);
});
test('API creates WorkItem and starts versioned workflow', async () => {
    let r = await fetch(base + '/api/work-items', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title: 'API smoke issue', kind: 'bug' }),
    });
    assert.equal(r.status, 200);
    const w = await r.json();
    r = await fetch(base + '/api/runs', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            work_item_id: w.id,
            workflow_id: 'llvm.issue-fix',
            workflow_version: 1,
        }),
    });
    assert.equal(r.status, 202);
    const run = await r.json();
    assert.equal(run.tasks.length, 5);
});
test('API returns command center with patchset collection', async () => {
    const r = await fetch(base + '/api/command-center');
    const d = await r.json();
    assert.equal(d.counts.work_items, 1);
    assert.ok(Array.isArray(d.patchsets));
});
test('API PatchSet review and approval are version-bound', async () => {
    const cc = await (await fetch(base + '/api/command-center')).json();
    const wi = cc.work_items[0];
    let r = await fetch(base + '/api/patchsets', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            work_item_id: wi.id,
            base_commit_sha: 'base',
            head_commit_sha: 'head',
            diff: 'diff contents',
        }),
    });
    assert.equal(r.status, 201);
    const p = await r.json();
    r = await fetch(base + '/api/patchsets/' + p.id + '/reviews', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            kind: 'human',
            status: 'accepted',
            findings: [],
            summary: 'Reviewed',
        }),
    });
    assert.equal(r.status, 200);
    r = await fetch(base + '/api/patchsets/' + p.id + '/checks', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ status: 'passed', summary: 'Tests passed', evidence: ['lit test'] }),
    });
    assert.equal(r.status, 200);
    r = await fetch(base + '/api/approvals', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            subject_type: 'patchset',
            subject_id: p.id,
            subject_version: p.diff_sha256,
            decision: 'approved',
            actor_id: 'maintainer',
        }),
    });
    assert.equal(r.status, 200);
    const detail = await (await fetch(base + '/api/patchsets/' + p.id)).json();
    assert.equal(detail.gate.ready, true);
});
test('issue-fix approvals use the authenticated standalone operator', async () => {
    const json = { 'content-type': 'application/json' };
    const post = (route, value, headers = json) =>
        fetch(base + '/api/' + route, { method: 'POST', headers, body: JSON.stringify(value) });
    const item = await (await post('work-items', { title: 'Governed approval' })).json();
    const { run } = await (
        await post('runs', { work_item_id: item.id, workflow_id: 'llvm.issue-fix' })
    ).json();
    const patch = await (
        await post('patchsets', {
            work_item_id: item.id,
            run_id: run.id,
            base_commit_sha: 'b',
            head_commit_sha: 'h',
            diff: '+change',
        })
    ).json();
    const input = {
        subject_type: 'patchset',
        subject_id: patch.id,
        subject_version: patch.diff_sha256,
        decision: 'rejected',
        actor_id: 'request-body',
    };
    assert.equal((await post('approvals', input)).status, 403);
    const reply = await post('approvals', input, { ...json, authorization: 'Bearer ' + app.token });
    assert.equal(reply.status, 200);
    assert.equal((await reply.json()).actor_id, 'standalone-operator');
});
after(() => {
    app.server.close();
    rmSync(home, { recursive: true, force: true });
});
