// LAEP dashboard HTTP API, served through the DSH host webServer (prefix
// /laep/api — see index.js). The browser cannot call ctx.tools, so the panel
// talks to this route, which delegates to the same platform/ modules the
// laep_* tools use — one read/write path into the platform state.
//
// Reads are GET, commands are POST. Agent task execution deliberately has NO
// HTTP entry: advancing a run through DSH subagents requires the tool
// execution context, so the panel points people at laep_run_next_task.
import { JsonStore, audit, emit } from './application/store.js'
import { WorkflowRegistry } from './workflows/registry.js'
import { PlatformService } from './application/service.js'
import { WorkflowRunner } from './application/runner.js'
import { PersistentScheduler } from './application/scheduler.js'
import { OutboxWorker } from './application/outbox.js'
import { loadState as loadLegacyPipelineState } from '../pipeline/state.js'
import { dispatch as legacyPipelineDispatch } from '../pipeline/ui-api.js'
import { readFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { listProjectWebhooks, ensureProjectWebhook, deleteProjectWebhook, testProjectWebhook, listMergeRequests, listAccessibleProjects } from '../pipeline/gitlab-integration.js'
import { webhookStats, webhookRecentEvents } from '../pipeline/webhook.js'
import { ROLES as PIPELINE_PROMPT_ROLES, readPromptSource } from '../pipeline/prompts.js'

let RUNTIME = null
let RUNTIME_HOME = null
let LEGACY_SYNC_BUSY = false
export function configureLaepHome(home) { const resolved=path.resolve(home); if(RUNTIME_HOME&&RUNTIME_HOME!==resolved)throw new Error('LAEP runtime is already configured for another home'); if(RUNTIME&&RUNTIME_HOME!==resolved)throw new Error('LAEP runtime already initialized'); RUNTIME_HOME=resolved }
let SCHEDULE_DISPATCH = async () => { throw new Error('DSH Schedule Service unavailable in this profile') }
let SCHEDULE_LIST = async () => ({ available: false, items: [] })
let LEGACY_ADVANCE = async () => ({ ok: false, reason: 'DSH Schedule Service unavailable in this profile' })
export function configureLaepScheduleDispatch(dispatch, list, legacyAdvance) { SCHEDULE_DISPATCH = typeof dispatch === 'function' ? dispatch : SCHEDULE_DISPATCH; SCHEDULE_LIST = typeof list === 'function' ? list : SCHEDULE_LIST; LEGACY_ADVANCE = typeof legacyAdvance === 'function' ? legacyAdvance : LEGACY_ADVANCE }
export async function listDshSchedules() { try { return await SCHEDULE_LIST() } catch (e) { return { available: false, items: [], error: String(e?.message ?? e).slice(0, 200) } } }
export async function tickLaepScheduler() { return runtime().scheduler.tick() }
export async function tickLaepOutbox() { return runtime().outbox.drain({ limit: 20 }) }
export async function tickLaepLegacySync() { if(LEGACY_SYNC_BUSY)return {skipped:'sync_busy'}; LEGACY_SYNC_BUSY=true; try{return await runtime().service.syncLegacyPipeline()}finally{LEGACY_SYNC_BUSY=false} }
function runtime() {
	if (!RUNTIME) {
		const store = new JsonStore(RUNTIME_HOME ?? undefined)
		const registry = new WorkflowRegistry()
		for (const d of Object.values(store.read().workflow_definitions ?? {})) { try { registry.register(d) } catch (e) { console.warn('LAEP stored workflow ignored:', e.message) } }
		const service = new PlatformService(store, registry, () => loadLegacyPipelineState())
		// No harness executor on the HTTP path: advance() from the web stops at
		// human checkpoints instead of pretending to run agents.
		const runner = new WorkflowRunner(service, { runTask: async () => ({ status: 'waiting_human', summary: 'HTTP 通道不执行 Agent 任务；请在 DSH 会话中调用 laep_run_next_task。' }) })
		const scheduler = new PersistentScheduler(store, { dispatch: payload => dispatchScheduled(payload, service) })
		const outbox = new OutboxWorker(store, { handlers: { 'workflow.run_requested': async ({ run_id }) => { await store.transaction(s => { const r=s.workflow_runs[run_id]; if(!r) throw new Error('workflow run not found'); if(r.dispatch_status==='ready') return; r.dispatch_status='ready'; r.dispatch_ready_at=new Date().toISOString(); emit(s,'WorkflowRunReadyForExecution',r.id,{}); }); return { run_id, status: 'ready_for_dsh_execution' } } } })
		RUNTIME = { store, registry, service, runner, scheduler, outbox }
	}
	return RUNTIME
}

async function dispatchScheduled(payload, service) {
	const schedule = payload.schedule ?? {}
	const automation=runtime().store.read().automation??{issue_scan_enabled:true,auto_fix_enabled:false}
	if(!payload.manual&&schedule.target_type==='legacy_poll'&&!automation.issue_scan_enabled)return{status:'skipped',reason:'automatic_issue_scanning_disabled'}
	if(!payload.manual&&['workflow','legacy_advance'].includes(schedule.target_type)&&!automation.auto_fix_enabled)return{status:'skipped',reason:'automatic_ai_fix_disabled'}
	if (schedule.target_type === 'workflow') {
		const template = schedule.work_item_template ?? {}
		const key = payload.idempotency_key ?? `schedule:${schedule.id}:${payload.schedule_run_id}`
		const item = await service.createWorkItem({ title: template.title || schedule.name, kind: template.kind || 'bug', priority: template.priority || 'P2', description: template.description || schedule.description || '', source_ref: { system: 'laep-schedule', id: schedule.id }, dedupe_key: key, created_by: 'scheduler' })
		const started = await service.startRun(item.id, schedule.workflow_id, schedule.workflow_version ?? 1, { idempotency_key: key, schedule_id: schedule.id, schedule_run_id: payload.schedule_run_id })
		return { status: 'queued', work_item_id: item.id, run_id: started.run.id, summary: `已创建 Workflow Run ${started.run.id}` }
	}
	if (schedule.target_type === 'legacy_poll') return legacyPipelineDispatch('poll')
	if (schedule.target_type === 'legacy_advance') return LEGACY_ADVANCE()
	return SCHEDULE_DISPATCH(payload)
}

function roles() {
	const here = path.dirname(fileURLToPath(import.meta.url))
	const rows = JSON.parse(readFileSync(path.join(here, 'team/roles.json'), 'utf8'))
	const promptsDir = path.resolve(here, '../pipeline/prompts')
	return rows.map(role => {
		const file = path.join(promptsDir, `${role.id}.md`)
		return { ...role, prompt_file: existsSync(file) ? `${role.id}.md` : null, prompt: existsSync(file) ? readFileSync(file, 'utf8') : null }
	})
}

const seg = (req) => new URL(req.url, 'http://dsh.internal').pathname
	.replace(/^\/laep\/api\/?/, '').replace(/\/+$/, '').split('/').filter(Boolean)

async function readBody(req) {
	const chunks = []; let size = 0
	for await (const chunk of req) { size += chunk.length; if (size > 1024 * 1024) throw new Error('request body exceeds 1 MiB'); chunks.push(chunk) }
	const raw = Buffer.concat(chunks).toString('utf8')
	return raw ? JSON.parse(raw) : {}
}

export async function laepDispatch(req, res) {
	const { service, runner, scheduler } = runtime()
	const send = (status, payload) => {
		res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
		res.end(JSON.stringify(payload))
	}
	const p = seg(req)
	try {
		if (req.method === 'GET' && p[0] === 'events' && p[1] === 'stream' && typeof res.write === 'function') {
			const q=new URL(req.url,'http://dsh.internal').searchParams; let cursor=q.get('after')??req.headers?.['last-event-id']??null; let closed=false
			res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache, no-transform','Connection':'keep-alive','X-Accel-Buffering':'no'}); res.write(': laep event stream connected\n\n')
			const pump=()=>{ if(closed)return; try { const rows=runtime().store.read().events??[]; let index=cursor?rows.findIndex(e=>e.id===cursor):-1; const fresh=cursor&&index>=0?rows.slice(index+1):rows.slice(-100); for(const e of fresh){cursor=e.id;res.write(`id: ${e.id}\nevent: domain\ndata: ${JSON.stringify(e)}\n\n`)} if(!fresh.length)res.write(': keepalive\n\n') } catch { closed=true;clearInterval(timer) } }
			const timer=setInterval(pump,1500); if(!cursor){const rows=runtime().store.read().events??[];cursor=rows.at(-1)?.id??null} pump(); const close=()=>{closed=true;clearInterval(timer)}; res.on?.('close',close); return
		}
		if (req.method === 'GET') {
			if (p[0] === 'health') return send(200,{ok:true,service:'LAEP',node:process.version,storage:runtime().store.file,workflows:runtime().registry.list().length})
			if (p.length === 0) return send(200, await service.commandCenter())
			if (p[0] === 'command-center') { const d=await service.commandCenter(); d.schedules=await scheduler.list(); d.counts.schedules=d.schedules.length; d.counts.enabled_schedules=d.schedules.filter(x=>x.enabled).length; try { const legacy=await legacyPipelineDispatch('status'); d.legacy_pipeline={stages:legacy.stages,issues:legacy.issues,active:legacy.active,next_action:legacy.next_action,paused:legacy.paused,webhook:legacy.webhook,config:legacy.config,generated_at:legacy.generated_at}; d.counts.legacy_issues=legacy.issues.length } catch(e) { d.legacy_pipeline={available:false,error:String(e.message??e)}; d.counts.legacy_issues=0 } return send(200,d) }
			if (p[0] === 'legacy-pipeline' && p.length === 1) return send(200, await legacyPipelineDispatch('status'))
			if (p[0] === 'legacy-pipeline' && p[1] === 'issues' && p.length === 3) return send(200, await legacyPipelineDispatch('issue', { number: Number(p[2]) }))
			if (p[0] === 'sessions' && p.length === 1) { const rows=await legacyPipelineDispatch('sessions'); const state=runtime().store.read(); const legacy=rows.map(x=>{ const w=Object.values(state.work_items).find(y=>String(y.source_ref?.id)===String(x.number)); const run=w?Object.values(state.workflow_runs).filter(r=>r.work_item_id===w.id).sort((a,b)=>b.created_at.localeCompare(a.created_at))[0]:null; return {...x,work_item_id:w?.id??null,run_id:run?.id??null,source:'legacy-pipeline'} }); const known=new Set(legacy.map(x=>x.id)); const platform=Object.values(state.sessions??{}).filter(x=>!known.has(x.id)).map(x=>({...x,number:/^\d+$/.test(String(state.work_items[x.work_item_id]?.source_ref?.id??''))?Number(state.work_items[x.work_item_id].source_ref.id):null,issue_title:state.work_items[x.work_item_id]?.title??x.work_item_id,role:x.agent_role,label:x.agent_role,events:(state.events??[]).filter(e=>e.aggregate_id===x.task_id).length,source:'laep',started_at:x.created_at})); return send(200,[...platform,...legacy].sort((a,b)=>String(b.started_at??'').localeCompare(String(a.started_at??'')))) }
			if (p[0] === 'sessions' && p[1] === 'by-id' && p.length === 3) {
				const state=runtime().store.read(),row=state.sessions?.[p[2]]; if(!row) return send(404,{error:'session not found'})
				const task=state.tasks?.[row.task_id]??null
				if(row.work_item_id && /^\d+$/.test(String(state.work_items[row.work_item_id]?.source_ref?.id??''))) {
					const n=state.work_items[row.work_item_id].source_ref.id
					try { const detail=await legacyPipelineDispatch('session_detail',{number:n,session_id:row.id}); return send(200,{meta:{...detail.meta,...row},target:detail.target??null,timeline:detail.timeline,total:detail.timeline.length,task,source:'laep'}) } catch { /* session exists in LAEP registry but no replayable transcript was captured */ }
				}
				return send(200,{meta:row,target:null,timeline:[],total:0,task,events:(state.events??[]).filter(e=>e.aggregate_id===row.task_id),source:'laep',message:'当前 DSH 适配器未提供该会话的原始消息流；此处展示任务输入/输出、状态和可用事件。'})
			}
			if (p[0] === 'sessions' && p.length === 3) { const detail=await legacyPipelineDispatch('session_detail', { number: p[1], session_id: p[2] }); const q=new URL(req.url,'http://dsh.internal').searchParams; const offset=Math.max(0,Number(q.get('offset')??0)),limit=Math.min(500,Math.max(1,Number(q.get('limit')??100))); const timeline=detail.timeline??[]; return send(200,{...detail,total:timeline.length,offset,limit,next_offset:offset+limit<timeline.length?offset+limit:null,timeline:timeline.slice(offset,offset+limit)}) }
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p.length === 2) return send(200, await legacyPipelineDispatch('config.get'))
			if (p[0] === 'integrations' && p[1] === 'dsh-schedules' && p.length === 2) return send(200, await listDshSchedules())
			if (p[0] === 'workflows') return send(200, runtime().registry.list())
			if (p[0] === 'roles') return send(200, roles())
			if (p[0] === 'prompts') return send(200, PIPELINE_PROMPT_ROLES.map(role => ({ id: role, file: `${role}.md`, content: readPromptSource(role) ?? '' })))
			if (p[0] === 'schedules' && p.length === 1) return send(200, await scheduler.list())
			if (p[0] === 'work-items' && p.length === 2) return send(200, await service.getWorkItem(p[1]))
			if (p[0] === 'runs' && p.length === 2) return send(200, await service.getRun(p[1]))
			if (p[0] === 'schedules' && p.length === 2) { const x=(await scheduler.list()).find(v=>v.id===p[1]); if(!x) return send(404,{error:'schedule not found'}); return send(200,x) }
			if (p[0] === 'knowledge' && p.length === 1) { const q=new URL(req.url,'http://dsh.internal').searchParams; return send(200,await service.listKnowledge({query:q.get('q')??'',category:q.get('category')??undefined,status:q.get('status')??'approved',tag:q.get('tag')??undefined,limit:q.get('limit')??100})) }
			if (p[0] === 'knowledge' && p.length === 2) { const row=Object.values(runtime().store.read().knowledge_entries??{}).find(x=>x.id===p[1]); if(!row)return send(404,{error:'knowledge entry not found'}); return send(200,row) }
			if (p[0] === 'patchsets' && p.length === 2) return send(200, await service.patchsetDetail(p[1]))
			if (p[0] === 'runs' && p.length === 1) return send(200, await service.listRuns({ status: new URL(req.url, 'http://dsh.internal').searchParams.get('status') ?? undefined, work_item_id: new URL(req.url, 'http://dsh.internal').searchParams.get('work_item_id') ?? undefined, limit: new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ?? 100 }))
			if (p[0] === 'work-items' && p.length === 1) return send(200, await service.listWorkItems({ status: new URL(req.url, 'http://dsh.internal').searchParams.get('status') ?? undefined, kind: new URL(req.url, 'http://dsh.internal').searchParams.get('kind') ?? undefined, query: new URL(req.url, 'http://dsh.internal').searchParams.get('q') ?? undefined, limit: new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ?? 100 }))
			if (p[0] === 'analytics') return send(200, await service.analytics())
			if (p[0] === 'automation') return send(200, await service.automationSettings())
			if (p[0] === 'audit') return send(200, await service.auditLog({ limit: new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ?? 100, action: new URL(req.url, 'http://dsh.internal').searchParams.get('action') ?? undefined }))
			if (p[0] === 'outbox') return send(200, await service.outboxList({ status: new URL(req.url, 'http://dsh.internal').searchParams.get('status') ?? undefined, limit: new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ?? 100 }))
			if (p[0] === 'events') return send(200, await service.eventFeed({ after: new URL(req.url, 'http://dsh.internal').searchParams.get('after') ?? undefined, limit: new URL(req.url, 'http://dsh.internal').searchParams.get('limit') ?? 100 }))
			if (p[0] === 'schedule-runs') return send(200, Object.values(runtime().store.read().schedule_runs ?? {}).sort((a,b)=>b.started_at.localeCompare(a.started_at)).slice(0,200))
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'webhooks') return send(200, { items: await listProjectWebhooks(), stats: webhookStats(), deliveries: webhookRecentEvents(100) })
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'projects') return send(200, await listAccessibleProjects({ search: new URL(req.url, 'http://dsh.internal').searchParams.get('q') ?? '' }))
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'merge-requests') return send(200, await listMergeRequests({ state: new URL(req.url, 'http://dsh.internal').searchParams.get('state') ?? 'all' }))
			return send(404, { error: 'route not found' })
		}
		if (req.method === 'DELETE' && p[0] === 'schedules' && p.length === 2) { const out=await scheduler.remove(p[1]); await runtime().store.transaction(s=>audit(s,'web-user','schedule.delete','schedule',p[1],{})); return send(200,out) }
		if (req.method === 'DELETE' && p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'webhooks' && p.length === 4) { const out=await deleteProjectWebhook(p[3]); await runtime().store.transaction(s=>audit(s,'web-user','gitlab.webhook.delete','webhook',p[3],{})); return send(200,out) }
		if (req.method === 'POST') {
			const body = await readBody(req)
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'webhooks' && p.length === 3) { const out=await ensureProjectWebhook(body); await runtime().store.transaction(s=>audit(s,'web-user','gitlab.webhook.ensure','webhook',out.id,{url:out.url})); return send(200,out) }
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p[2] === 'webhooks' && p[4] === 'test') return send(200, await testProjectWebhook(p[3]))

			if (p[0] === 'workflows' && p.length === 1) { if(runtime().registry.list().some(x=>x.id===body.id&&x.version===body.version)) throw Object.assign(new Error('workflow version is immutable; publish a new version'),{code:'CONFLICT'}); const d=runtime().registry.register(body); await runtime().store.transaction(s=>{ s.workflow_definitions??={}; s.workflow_definitions[`${d.id}@${d.version}`]=structuredClone(d); audit(s,'web-user','workflow.publish','workflow',`${d.id}@${d.version}`,{name:d.name}) }); return send(201,d) }
			if (p[0] === 'runs' && p.length === 3 && p[2] === 'retry') return send(201, await service.retryRun(p[1], { idempotency_key: body.idempotency_key }))
			if (p[0] === 'migration' && p[1] === 'import-legacy') return send(200, await service.importLegacyPipeline())
			if (p[0] === 'automation' && p.length === 1) return send(200, await service.updateAutomationSettings(body))
			if (p[0] === 'knowledge' && p.length === 1) return send(201, await service.createKnowledge(body))
			if (p[0] === 'knowledge' && p.length === 3 && p[2] === 'approve') return send(200, await service.approveKnowledge(p[1],body.actor??'maintainer'))
			if (p[0] === 'knowledge' && p.length === 3 && p[2] === 'archive') return send(200, await service.archiveKnowledge(p[1],body.actor??'maintainer'))
			if (p[0] === 'knowledge' && p.length === 2 && body.action === 'update') return send(200, await service.updateKnowledge(p[1],body))
			if (p[0] === 'outbox' && p.length === 2 && p[1] === 'drain') return send(200, await runtime().outbox.drain({ limit: body.limit ?? 20 }))
			if (p[0] === 'outbox' && p.length === 3 && p[2] === 'retry') return send(200, await runtime().outbox.retry(p[1]))
			if (p[0] === 'integrations' && p[1] === 'gitlab' && p.length === 3) { const methods={config:'config.set',token:'config.setToken', 'webhook-secret':'config.generateWebhookSecret', test:'config.test'}; const method=methods[p[2]]; if(!method) return send(404,{error:'unknown GitLab integration action'}); const out=await legacyPipelineDispatch(method, body); if(p[2]!=='test') await runtime().store.transaction(s=>audit(s,'web-user','gitlab.'+p[2],'integration','gitlab',{updated:true})); return send(200,out) }
			if (p[0] === 'legacy-pipeline' && p[1] === 'poll') return send(200, await legacyPipelineDispatch('poll'))
			if (p[0] === 'legacy-pipeline' && p[1] === 'advance') { const out=await LEGACY_ADVANCE(); if(!out?.ok) throw new Error(out?.reason ?? '旧 Pipeline 推进失败'); return send(200,out) }
			if (p[0] === 'legacy-pipeline' && p[1] === 'pause') return send(200, await legacyPipelineDispatch('config.set',{values:{paused:true}}))
			if (p[0] === 'legacy-pipeline' && p[1] === 'resume') return send(200, await legacyPipelineDispatch('config.set',{values:{paused:false}}))
			if (p[0] === 'work-items' && p.length === 1) {
				const w = await service.createWorkItem(body)
				if (body.start_workflow) {
					const started = await service.startRun(w.id, body.start_workflow, body.workflow_version ?? 1)
					return send(200, { work_item: w, ...started })
				}
				return send(200, w)
			}
			if (p[0] === 'runs' && p.length === 1) return send(202, await service.startRun(body.work_item_id, body.workflow_id, body.workflow_version ?? 1, body.options ?? {}))
			if (p[0] === 'schedules' && p.length === 1) { if(body.target_type==='workflow') runtime().registry.get(body.workflow_id,body.workflow_version??1); const x=await scheduler.create(body); await runtime().store.transaction(s=>audit(s,'web-user','schedule.create','schedule',x.id,{name:x.name,target_type:x.target_type})); return send(201,x) }
			if (p[0] === 'schedules' && p.length === 3 && p[2] === 'run') return send(200, await scheduler.runNow(p[1]))
			if (p[0] === 'schedules' && p.length === 2 && req.method === 'POST') { const current=(await scheduler.list()).find(x=>x.id===p[1]); if(!current) throw Object.assign(new Error('schedule not found'),{code:'NOT_FOUND'}); if((body.target_type??current.target_type)==='workflow') runtime().registry.get(body.workflow_id??current.workflow_id,body.workflow_version??current.workflow_version??1); const x=await scheduler.update(p[1],body); await runtime().store.transaction(s=>audit(s,'web-user','schedule.update','schedule',x.id,{enabled:x.enabled})); return send(200,x) }
			if (p[0] === 'runs' && p.length === 3 && ['pause', 'resume', 'cancel'].includes(p[2])) return send(200, await service[`${p[2]}Run`](p[1]))
			if (p[0] === 'runs' && p.length === 3 && p[2] === 'advance') return send(200, await runner.advance(p[1]))
			if (p[0] === 'runner' && p[1] === 'advance') return send(200, await runner.advance(body.run_id))
			if (p[0] === 'runner' && p[1] === 'drain') return send(200, await runner.drain(body.run_id,{maxSteps:body.max_steps??20}))
			if (p[0] === 'tasks' && p.length === 3 && p[2] === 'complete') return send(200, await service.completeHumanTask(p[1], body.decision ?? 'succeeded', body.note ?? '', { session_id: body.session_id, output: body.output }))
			if (p[0] === 'patchsets' && p.length === 1) return send(201, await service.createPatchSet(body))
			if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'reviews') return send(200, await service.review(p[1], body))
			if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'checks') return send(200, await service.recordQualityCheck(p[1], body))
			if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'findings') return send(200, await service.resolveFinding(body.review_id, body.finding_id, body.resolution ?? 'resolved'))
			if (p[0] === 'approvals' && p.length === 1) return send(200, await service.approval(body))
			return send(404, { error: 'route not found' })
		}
		return send(405, { error: 'GET/POST only' })
	} catch (err) {
		const code = err?.code
		const status = code === 'NOT_FOUND' ? 404 : code === 'STALE_VERSION' || code === 'INVALID_TRANSITION' || code === 'CONFLICT' ? 409 : 400
		send(status, { error: String(err?.message ?? err).slice(0, 500), code: code ?? 'ERROR' })
	}
}
