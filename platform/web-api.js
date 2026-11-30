// LAEP dashboard HTTP API, served through the DSH host webServer (prefix
// /laep/api — see index.js). The browser cannot call ctx.tools, so the panel
// talks to this route, which delegates to the same platform/ modules the
// laep_* tools use — one read/write path into the platform state.
//
// Reads are GET, commands are POST. Agent task execution deliberately has NO
// HTTP entry: advancing a run through DSH subagents requires the tool
// execution context, so the panel points people at laep_run_next_task.
import { JsonStore } from './application/store.js'
import { WorkflowRegistry } from './workflows/registry.js'
import { PlatformService } from './application/service.js'
import { WorkflowRunner } from './application/runner.js'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

let RUNTIME = null
function runtime() {
	if (!RUNTIME) {
		const store = new JsonStore()
		const registry = new WorkflowRegistry()
		const service = new PlatformService(store, registry)
		// No harness executor on the HTTP path: advance() from the web stops at
		// human checkpoints instead of pretending to run agents.
		const runner = new WorkflowRunner(service, { runTask: async () => ({ status: 'waiting_human', summary: 'HTTP 通道不执行 Agent 任务；请在 DSH 会话中调用 laep_run_next_task。' }) })
		RUNTIME = { store, registry, service, runner }
	}
	return RUNTIME
}

function roles() {
	const here = path.dirname(fileURLToPath(import.meta.url))
	return JSON.parse(readFileSync(path.join(here, 'team/roles.json'), 'utf8'))
}

const seg = (req) => new URL(req.url, 'http://dsh.internal').pathname
	.replace(/^\/laep\/api\/?/, '').replace(/\/+$/, '').split('/').filter(Boolean)

async function readBody(req) {
	const chunks = []
	for await (const chunk of req) chunks.push(chunk)
	const raw = Buffer.concat(chunks).toString('utf8')
	return raw ? JSON.parse(raw) : {}
}

export async function laepDispatch(req, res) {
	const { service, runner } = runtime()
	const send = (status, payload) => {
		res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' })
		res.end(JSON.stringify(payload))
	}
	const p = seg(req)
	try {
		if (req.method === 'GET') {
			if (p.length === 0) return send(200, await service.commandCenter())
			if (p[0] === 'command-center') return send(200, await service.commandCenter())
			if (p[0] === 'workflows') return send(200, runtime().registry.list())
			if (p[0] === 'roles') return send(200, roles())
			if (p[0] === 'work-items' && p.length === 2) return send(200, await service.getWorkItem(p[1]))
			if (p[0] === 'runs' && p.length === 2) return send(200, await service.getRun(p[1]))
			if (p[0] === 'patchsets' && p.length === 2) return send(200, await service.patchsetDetail(p[1]))
			return send(404, { error: 'route not found' })
		}
		if (req.method === 'POST') {
			const body = await readBody(req)
			if (p[0] === 'work-items' && p.length === 1) {
				const w = await service.createWorkItem(body)
				if (body.start_workflow) {
					const started = await service.startRun(w.id, body.start_workflow, body.workflow_version ?? 1)
					return send(200, { work_item: w, ...started })
				}
				return send(200, w)
			}
			if (p[0] === 'runs' && p.length === 1) return send(200, await service.startRun(body.work_item_id, body.workflow_id, body.workflow_version ?? 1, body.options ?? {}))
			if (p[0] === 'runs' && p.length === 3 && ['pause', 'resume', 'cancel'].includes(p[2])) return send(200, await service[`${p[2]}Run`](p[1]))
			if (p[0] === 'runs' && p.length === 3 && p[2] === 'advance') return send(200, await runner.advance(p[1]))
			if (p[0] === 'tasks' && p.length === 3 && p[2] === 'complete') return send(200, await service.completeHumanTask(p[1], body.decision ?? 'succeeded', body.note ?? ''))
			if (p[0] === 'patchsets' && p.length === 1) return send(200, await service.createPatchSet(body))
			if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'reviews') return send(200, await service.review(p[1], body))
			if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'checks') return send(200, await service.recordQualityCheck(p[1], body))
			if (p[0] === 'patchsets' && p.length === 3 && p[2] === 'findings') return send(200, await service.resolveFinding(body.review_id, body.finding_id, body.resolution ?? 'resolved'))
			if (p[0] === 'approvals' && p.length === 1) return send(200, await service.approval(body))
			return send(404, { error: 'route not found' })
		}
		return send(405, { error: 'GET/POST only' })
	} catch (err) {
		const code = err?.code
		const status = code === 'NOT_FOUND' ? 404 : code === 'STALE_VERSION' || code === 'INVALID_TRANSITION' ? 409 : 400
		send(status, { error: String(err?.message ?? err).slice(0, 500), code: code ?? 'ERROR' })
	}
}
