import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// laepDispatch 的纯逻辑测试：不监听端口，用假 req/res 模拟 DSH webServer 调用。
process.env.LAEP_HOME = mkdtempSync(path.join(os.tmpdir(), 'laep-webapi-'))
const { laepDispatch } = await import('../platform/web-api.js')

function fakeReq(method, url, body) {
	const chunks = body === undefined ? [] : [Buffer.isBuffer(body) ? body : Buffer.from(JSON.stringify(body))]
	return { method, url, headers: {}, async *[Symbol.asyncIterator]() { for (const c of chunks) yield c } }
}
function fakeRes() {
	// laepDispatch 的 send 是同步调用，无需 Promise 包装
	return { status: null, payload: null,
		writeHead(s) { this.status = s },
		end(buf) { this.payload = JSON.parse(buf.toString()) } }
}

test('web-api: GET command-center / workflows / roles', async () => {
	let res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/command-center'), res)
	assert.equal(res.status, 200); assert.equal(res.payload.counts.work_items, 0)
	res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/workflows'), res)
	assert.equal(res.payload.length, 2)
	res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/roles'), res)
	assert.ok(Array.isArray(res.payload) && res.payload.length >= 10)
})

test('web-api: create work item + start run + expand run detail', async () => {
	let res = fakeRes()
	await laepDispatch(fakeReq('POST', '/laep/api/work-items', { title: '面板冒烟工单', kind: 'bug', priority: 'P1', start_workflow: 'llvm.issue-fix' }), res)
	assert.equal(res.status, 200)
	const { work_item, run, tasks } = res.payload
	assert.equal(tasks.length, 5)
	res = fakeRes(); await laepDispatch(fakeReq('GET', `/laep/api/runs/${run.id}`), res)
	assert.equal(res.status, 200); assert.equal(res.payload.tasks.length, 5)
	res = fakeRes(); await laepDispatch(fakeReq('GET', `/laep/api/work-items/${work_item.id}`), res)
	assert.equal(res.payload.runs.length, 1)
})

test('web-api: pause/resume/cancel and human checkpoint completion', async () => {
	const cc = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/command-center'), cc)
	const run = cc.payload.runs[0]
	let res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/runs/${run.id}/pause`, {}), res)
	assert.equal(res.payload.status, 'paused')
	res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/runs/${run.id}/resume`, {}), res)
	assert.equal(res.payload.status, 'queued')
	// HTTP advance 不执行 Agent：安全停在 waiting_human
	res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/runs/${run.id}/advance`, {}), res)
	assert.equal(res.payload.status, 'waiting_human')
	const detail = fakeRes(); await laepDispatch(fakeReq('GET', `/laep/api/runs/${run.id}`), detail)
	const human = detail.payload.tasks.find(t => t.status === 'waiting_human')
	res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/tasks/${human.id}/complete`, { decision: 'succeeded', note: '面板通过' }), res)
	assert.equal(res.payload.task.status, 'succeeded')
})

test('web-api: patchset review / check / approval gate over HTTP', async () => {
	const cc = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/command-center'), cc)
	const wi = cc.payload.work_items[0]
	let res = fakeRes()
	await laepDispatch(fakeReq('POST', '/laep/api/patchsets', { work_item_id: wi.id, base_commit_sha: 'b', head_commit_sha: 'h', diff: 'd1', changed_files: ['x'] }), res)
	const p = res.payload
	res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/patchsets/${p.id}/reviews`, { kind: 'human', status: 'accepted', findings: [], summary: 'ok' }), res)
	assert.equal(res.payload.patch_sha256, p.diff_sha256)
	res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/patchsets/${p.id}/checks`, { status: 'passed', evidence: ['lit'] }), res)
	assert.equal(res.payload.status, 'passed')
	res = fakeRes()
	await laepDispatch(fakeReq('POST', '/laep/api/approvals', { subject_type: 'patchset', subject_id: p.id, subject_version: 'wrong', decision: 'approved', actor_id: 'm' }), res)
	assert.equal(res.status, 409) // SHA 不匹配 → STALE_VERSION
	res = fakeRes()
	await laepDispatch(fakeReq('POST', '/laep/api/approvals', { subject_type: 'patchset', subject_id: p.id, subject_version: p.diff_sha256, decision: 'approved', actor_id: 'm', actor_role: 'maintainer' }), res)
	assert.equal(res.status, 200)
	res = fakeRes(); await laepDispatch(fakeReq('GET', `/laep/api/patchsets/${p.id}`), res)
	assert.equal(res.payload.gate.ready, true)
})

test('web-api: bad route 404 and invalid body 400', async () => {
	let res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/nope'), res)
	assert.equal(res.status, 404)
	res = fakeRes(); await laepDispatch(fakeReq('POST', '/laep/api/work-items', Buffer.from('not json')), res)
	assert.equal(res.status, 400)
})

test('cleanup', () => rmSync(process.env.LAEP_HOME, { recursive: true, force: true }))
