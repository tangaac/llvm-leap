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

test('web-api: issue detail includes workflow tasks, event history, sessions and audit context', async () => {
  let res = fakeRes()
  await laepDispatch(fakeReq('POST', '/laep/api/work-items', { title: 'Inspectable issue', kind: 'bug', priority: 'P1', start_workflow: 'llvm.issue-fix' }), res)
  const id = res.payload.work_item.id
  const runId = res.payload.run.id
  res = fakeRes(); await laepDispatch(fakeReq('GET', `/laep/api/work-items/${id}`), res)
  assert.equal(res.status, 200)
  assert.equal(res.payload.runs.length, 1)
  assert.equal(res.payload.runs[0].tasks.length, 5)
  assert.ok(res.payload.events.some(e => e.type === 'WorkflowRunStarted'))
  assert.ok(res.payload.audit.some(e => e.action === 'workflow.start'))
  res = fakeRes(); await laepDispatch(fakeReq('GET', `/laep/api/runs/${runId}`), res)
  assert.equal(res.payload.definition.id, 'llvm.issue-fix')
  assert.equal(res.payload.tasks.length, 5)
})

test('web-api: task session without a captured transcript still returns task evidence', async () => {
  let res=fakeRes(); await laepDispatch(fakeReq('POST','/laep/api/work-items',{title:'Session fallback issue',kind:'bug',source_ref:{system:'github',id:'9876'},start_workflow:'llvm.issue-fix'}),res)
  const workItem=res.payload.work_item, task=res.payload.tasks[0], run=res.payload.run
  res=fakeRes(); await laepDispatch(fakeReq('POST',`/laep/api/runs/${run.id}/advance`,{}),res)
  res=fakeRes(); await laepDispatch(fakeReq('POST',`/laep/api/tasks/${task.id}/complete`,{decision:'succeeded',session_id:'dsh-session-9876',output:{summary:'structured result'}}),res)
  res=fakeRes(); await laepDispatch(fakeReq('GET','/laep/api/sessions/by-id/dsh-session-9876'),res)
  assert.equal(res.status,200); assert.equal(res.payload.task.id,task.id); assert.match(res.payload.message,/未提供该会话的原始消息流/)
})

test('web-api: prompt catalog exposes the actual gate / worker / checker source files', async () => {
  let res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/prompts'), res)
  assert.deepEqual(res.payload.map(x => x.id).sort(), ['checker', 'gate', 'worker'])
  assert.ok(res.payload.every(x => x.content.includes('You are')))
})

test('web-api: bad route 404 and invalid body 400', async () => {
	let res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/nope'), res)
	assert.equal(res.status, 404)
	res = fakeRes(); await laepDispatch(fakeReq('POST', '/laep/api/work-items', Buffer.from('not json')), res)
	assert.equal(res.status, 400)
})

test('web-api: persistent schedules support create/list/update/delete', async () => {
	let res = fakeRes()
	await laepDispatch(fakeReq('POST', '/laep/api/schedules', { name: 'Issue Scan', kind: 'interval', interval_minutes: 15, timezone: 'Asia/Shanghai', dsh_task_id: 'dsh-schedule-1' }), res)
	assert.equal(res.status, 201)
	const schedule = res.payload
	assert.ok(schedule.next_run_at)
	res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/schedules'), res)
	assert.equal(res.payload.length, 1)
	res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/schedules/${schedule.id}`, { enabled: false }), res)
	assert.equal(res.payload.enabled, false)
	assert.equal(res.payload.next_run_at, null)
	res = fakeRes(); await laepDispatch(fakeReq('DELETE', `/laep/api/schedules/${schedule.id}`), res)
	assert.equal(res.payload.ok, true)
})

test('web-api: unified GitLab config and Session registry endpoints are available', async () => {
	let res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/integrations/gitlab'), res)
	assert.equal(res.status, 200); assert.ok(res.payload.entries.gitlabUrl)
	res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/sessions'), res)
	assert.equal(res.status, 200); assert.ok(Array.isArray(res.payload))
})

test('web-api: persistent workflow definitions, analytics, audit and event feed', async () => {
  const definition = { id: 'llvm.api-custom', version: 1, name: 'API Custom Workflow', description: 'test', tasks: [{ id: 'inspect', type: 'analysis', title: 'Inspect', role: 'llvm_tech_lead', depends_on: [], acceptance: [] }] }
  let res = fakeRes(); await laepDispatch(fakeReq('POST', '/laep/api/workflows', definition), res)
  assert.equal(res.status, 201); assert.equal(res.payload.id, definition.id)
  res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/workflows'), res)
  assert.ok(res.payload.some(x => x.id === definition.id))
  res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/analytics'), res)
  assert.ok(res.payload.work_items && res.payload.runs)
  res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/audit?limit=10'), res)
  assert.ok(Array.isArray(res.payload))
  res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/events?limit=10'), res)
  assert.ok(Array.isArray(res.payload))
})

test('web-api: automatic issue scan and AI fix switches are persistent and independent', async () => {
  let res=fakeRes(); await laepDispatch(fakeReq('GET','/laep/api/automation'),res); assert.equal(res.payload.issue_scan_enabled,true); assert.equal(res.payload.auto_fix_enabled,false)
  res=fakeRes(); await laepDispatch(fakeReq('POST','/laep/api/automation',{issue_scan_enabled:false}),res); assert.equal(res.payload.issue_scan_enabled,false); assert.equal(res.payload.auto_fix_enabled,false)
  res=fakeRes(); await laepDispatch(fakeReq('POST','/laep/api/automation',{auto_fix_enabled:true}),res); assert.equal(res.payload.issue_scan_enabled,false); assert.equal(res.payload.auto_fix_enabled,true)
})

test('web-api: knowledge base lifecycle and GitLab project routes are registered', async () => {
  let res=fakeRes(); await laepDispatch(fakeReq('POST','/laep/api/knowledge',{title:'TableGen guideline',content:'Keep patterns narrowly scoped.',category:'llvm',tags:['tablegen']}),res)
  assert.equal(res.status,201); const entry=res.payload
  res=fakeRes(); await laepDispatch(fakeReq('GET','/laep/api/knowledge?status=all'),res); assert.ok(res.payload.some(x=>x.id===entry.id))
  res=fakeRes(); await laepDispatch(fakeReq('POST',`/laep/api/knowledge/${entry.id}/approve`,{actor:'maintainer'}),res); assert.equal(res.payload.status,'approved')
})

test('web-api: workflow schedule creates a unified WorkItem and Run through persistent dispatch', async () => {
  let res = fakeRes()
  await laepDispatch(fakeReq('POST', '/laep/api/schedules', { name: 'Scheduled issue fix', target_type: 'workflow', workflow_id: 'llvm.issue-fix', workflow_version: 1, kind: 'interval', interval_minutes: 30, timezone: 'Asia/Shanghai', work_item_template: { title: 'Scheduled LLVM triage', kind: 'bug', priority: 'P2', description: 'scheduled' } }), res)
  assert.equal(res.status, 201)
  const schedule = res.payload
  res = fakeRes(); await laepDispatch(fakeReq('POST', `/laep/api/schedules/${schedule.id}/run`, {}), res)
  assert.equal(res.status, 200); assert.equal(res.payload.ok, true); assert.equal(res.payload.result.status, 'queued')
  res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/command-center'), res)
  assert.ok(res.payload.work_items.some(x => x.title === 'Scheduled LLVM triage'))
  assert.ok(res.payload.runs.some(x => x.id === res.payload.work_items.find(w => w.title === 'Scheduled LLVM triage')?.id) === false)
  res = fakeRes(); await laepDispatch(fakeReq('POST', '/laep/api/outbox/drain', { limit: 20 }), res)
  assert.equal(res.status, 200)
  res = fakeRes(); await laepDispatch(fakeReq('GET', '/laep/api/outbox?status=done'), res)
  assert.ok(res.payload.some(x => x.kind === 'workflow.run_requested'))
})

test('cleanup', () => rmSync(process.env.LAEP_HOME, { recursive: true, force: true }))
