// Client half of dsh-llvm-issue-workflow: LAEP (LLVM AI Engineering Platform)
// panel for the DSH host shell. Hand-rolled in the DSH client module-loader
// format (the same shape tsdown emits), so this package needs no frontend
// build chain. JSX is unavailable here — React is used via createElement (h).
//
// v0.3.0 (2026-11-30): productized operator workspace with Issue Center,
// persistent Schedules, GitLab integration, Session Workbench, Workflow Runs,
// Knowledge Base, Analytics, Logs/Audit and Settings. The legacy pipeline
// remains available behind the unified LAEP control plane.
//
// Data path: the browser cannot call ctx.tools, so reads/writes go to the
// host route /laep/api/* (platform/web-api.js), which delegates to the same
// platform/ modules the laep_* tools use. Agent task execution has no HTTP
// entry — advancing a run is done via the laep_run_next_task tool in a DSH
// session, and the panel says so.
window.__ModuleLoader__.load({
	id: "dsh-llvm-issue-workflow",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const React = require("react");
		const h = React.createElement;
		const { useState, useEffect, useRef, useCallback } = React;

		let PRIM = null;
		try { PRIM = require("@deepseek-ai/dsh-client-ui-primitives"); } catch { PRIM = null; }
		let PORTAL = null;
		try { PORTAL = require("react-dom").createPortal; } catch { PORTAL = null; }
		if (!PORTAL) PORTAL = (node) => node;
		const ICON = name => (PRIM && PRIM[name]) ? h(PRIM[name], { size: 14 }) : null;

		function PrimInput(props) {
			return PRIM ? h(PRIM.Input, props) : h("input", { className: "__laep-in", style: inputStyle, ...props });
		}
		function PrimButton({ variant = "outline", busy = false, disabled, onClick, title, children, style, type = "button" }) {
			if (PRIM) return h(PRIM.Button, { variant, size: "sm", type, disabled: disabled || !!busy, onClick, title, style }, busy ? "…" : children);
			return h("button", { type, onClick, disabled: disabled || !!busy, title, style: { ...btnBase(variant), ...(style || {}) } }, busy ? "…" : children);
		}

		// ---------------------------------------------------------------- utilities

		function directoryBase() {
			const url = new URL(document.baseURI || "http://dsh.internal/", "http://dsh.internal/");
			url.search = ""; url.hash = "";
			if (!url.pathname.endsWith("/")) url.pathname += "/";
			return url;
		}

		async function api(path, opts = {}) {
			const res = await fetch(new URL("laep/api/" + path, directoryBase()), {
				method: opts.method || (opts.body ? "POST" : "GET"),
				headers: { "content-type": "application/json", ...(opts.headers || {}) },
				body: opts.body ? JSON.stringify(opts.body) : undefined,
			});
			let payload;
			try { payload = await res.json(); } catch { payload = { error: `HTTP ${res.status}` }; }
			if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
			return payload;
		}

		function relTime(iso) {
			if (!iso) return "";
			const ms = Date.now() - new Date(iso).getTime();
			const m = Math.round(ms / 60000);
			if (m < 1) return "刚刚";
			if (m < 60) return `${m} 分钟前`;
			const hr = Math.round(m / 60);
			if (hr < 24) return `${hr} 小时前`;
			return `${Math.round(hr / 24)} 天前`;
		}

		function useNarrow() {
			const [narrow, setNarrow] = useState(() => window.matchMedia("(max-width: 540px)").matches);
			useEffect(() => {
				const mq = window.matchMedia("(max-width: 540px)");
				const on = e => setNarrow(e.matches);
				mq.addEventListener("change", on);
				return () => mq.removeEventListener("change", on);
			}, []);
			return narrow;
		}

		// ---------------------------------------------------------------- tokens
		// Host dsw alias tokens first, standalone fallbacks second: the panel must
		// survive being rendered outside the themed shell without going unreadable.
		const T = {
			fg: "var(--dsw-alias-label-primary, #e7e9ee)",
			fg2: "var(--dsw-alias-label-secondary, #9aa2ad)",
			fg3: "var(--dsw-alias-label-tertiary, #7a818c)",
			link: "var(--dsw-alias-link, #7aaaff)",
			border: "var(--dsw-alias-border-l2, rgba(128,128,128,.22))",
			borderSoft: "var(--dsw-alias-border-l1, rgba(128,128,128,.13))",
			layer1: "var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))",
			layer2: "var(--dsw-alias-bg-layer-2, rgba(128,128,128,.14))",
			hover: "var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))",
			accent: "var(--dsw-alias-state-business-primary, #6f9dff)",
			ok: "var(--dsw-alias-state-success-primary, #3bd584)",
			warn: "var(--dsw-alias-state-warn-primary, #f7ad31)",
			err: "var(--dsw-alias-state-error-primary, #f25a5a)",
			violet: "var(--dsw-alias-state-done-primary, #a78bfa)",
		};

		const mono = { font: "12px ui-monospace, SFMono-Regular, Menlo, monospace", overflowWrap: "anywhere" };

		// status → color + 中文标签
		const STATUS = {
			queued: ["queued", T.fg3], pending: ["待执行", T.fg3], ready: ["就绪", T.ext || T.fg2],
			running: ["执行中", T.accent], waiting_human: ["等待人工", T.warn],
			succeeded: ["完成", T.ok], failed: ["失败", T.err], cancelled: ["已取消", T.fg3], skipped: ["跳过", T.fg3],
			paused: ["已暂停", T.warn], "not-runnable": ["不可执行", T.fg3],
			new: ["新建", T.fg2], accepted: ["已受理", T.accent], active: ["进行中", T.accent],
			blocked: ["阻塞", T.err], done: ["完成", T.ok],
			submitted: ["已提交", T.accent], changes_requested: ["要求修改", T.err], rejected: ["拒绝", T.err],
			passed: ["通过", T.ok], approved: ["已批准", T.ok], open: ["未解决", T.err],
			resolved: ["已解决", T.ok], wont_fix: ["不修", T.fg3], false_positive: ["误报", T.fg3], accepted_risk: ["接受风险", T.warn],
			gate_ready: ["READY", T.ok], gate_blocked: ["BLOCKED", T.warn],
		};
		const KIND_LABEL = { bug: "Bug", feature: "功能", review: "评审", performance: "性能", research: "调研", ci_failure: "CI 故障", docs: "文档", tech_debt: "技术债" };
		const PRIO_COLOR = { P0: T.err, P1: T.warn, P2: T.accent, P3: T.fg3 };
		const SEV_COLOR = { critical: T.err, high: T.err, medium: T.warn, low: T.fg2, info: T.fg3 };

		function Pill({ s, color }) {
			const [label, c] = STATUS[s] ?? [s, T.fg2];
			return h("span", { style: {
				display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, padding: "1px 8px",
				borderRadius: 10, background: T.layer1, border: `1px solid ${T.borderSoft}`,
				color: color || c, whiteSpace: "nowrap",
			} }, h(Dot, { color: color || c, size: 6 }), label);
		}
		function Dot({ color, size = 7 }) {
			return h("span", { style: { width: size, height: size, borderRadius: "50%", background: color, flex: "0 0 auto" } });
		}
		const inputStyle = {
			background: T.layer1, border: `1px solid ${T.border}`, borderRadius: 7, color: T.fg,
			padding: "6px 9px", font: "inherit", width: "100%", boxSizing: "border-box",
		};
		function btnBase(kind) {
			return {
				border: `1px solid ${kind === "primary" ? "transparent" : T.border}`, cursor: "pointer",
				borderRadius: 7, padding: "5px 12px", font: "inherit", fontSize: 12,
				background: kind === "primary" ? T.accent : kind === "danger" ? "transparent" : T.layer1,
				color: kind === "primary" ? "#fff" : T.fg,
			};
		}
		function Card({ title, extra, children, style }) {
			return h("div", { style: { background: T.layer1, border: `1px solid ${T.borderSoft}`, borderRadius: 10, padding: 14, ...(style || {}) } },
				title && h("div", { style: { display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 } },
					h("span", { style: { fontSize: 12, fontWeight: 600, color: T.fg2 } }, title), extra),
				children);
		}

		// ---------------------------------------------------------------- app

		function App(props) {
			const narrow = useNarrow(); // hooks 必须无条件调用，先取后用
			const [view, setView] = useState("dash"); // LAEP control-plane views
			const [cc, setCc] = useState(null);       // command-center payload
			const [wfs, setWfs] = useState([]);
			const [roles, setRoles] = useState([]);
			const [schedules, setSchedules] = useState([]);
			const [editingSchedule, setEditingSchedule] = useState(null);
			const [dshSchedules, setDshSchedules] = useState({ available: false, items: [] });
			const [gitlabConfig, setGitlabConfig] = useState(null);
			const [gitlabTest, setGitlabTest] = useState(null);
			const [newWebhookSecret, setNewWebhookSecret] = useState("");
			const [sessions, setSessions] = useState([]);
			const [analytics, setAnalytics] = useState(null);
			const [automation, setAutomation] = useState({issue_scan_enabled:true,auto_fix_enabled:false});
			const [runs, setRuns] = useState([]);
			const [auditRows, setAuditRows] = useState([]);
			const [eventRows, setEventRows] = useState([]);
			const [scheduleRuns, setScheduleRuns] = useState([]);
			const [gitlabHooks, setGitlabHooks] = useState([]);
			const [webhookInfo, setWebhookInfo] = useState(null);
			const [issueQuery, setIssueQuery] = useState("");
			const [mergeRequests, setMergeRequests] = useState([]);
			const [gitlabProjects, setGitlabProjects] = useState([]);
			const [workflowJson, setWorkflowJson] = useState("");
			const [knowledgeEntries, setKnowledgeEntries] = useState([]);
			const [knowledgeQuery, setKnowledgeQuery] = useState("");
			const [sessionDetail, setSessionDetail] = useState(null);
			const [selectedSession, setSelectedSession] = useState(null);
			const [runTasks, setRunTasks] = useState({});  // run id → detail (tasks)
			const [patchDetails, setPatchDetails] = useState({}); // patchset id → detail
			const [expanded, setExpanded] = useState({});  // id → bool (runs / patchsets)
			const [creating, setCreating] = useState(false);
			const [busy, setBusy] = useState(null);
			const [toast, setToast] = useState("");
			const [error, setError] = useState("");
			const toastTimer = useRef(null);

			const say = useCallback((msg) => {
				setToast(msg);
				clearTimeout(toastTimer.current);
				toastTimer.current = setTimeout(() => setToast(""), 3500);
			}, []);

			const refresh = useCallback(async (quiet) => {
				if (!quiet) setBusy("refresh");
				try {
					const [d, w, r, sc, gl, ss, ds, an, rr, au, ev, sr, kn, auto] = await Promise.all([api("command-center"), api("workflows"), api("roles"), api("schedules"), api("integrations/gitlab"), api("sessions"), api("integrations/dsh-schedules"), api("analytics"), api("runs?limit=200"), api("audit?limit=100"), api("events?limit=100"), api("schedule-runs"), api("knowledge?status=all"), api("automation")]);
					setCc(d); setWfs(w); setRoles(r); setSchedules(sc); setGitlabConfig(gl); setSessions(ss); setDshSchedules(ds); setAnalytics(an); setRuns(rr); setAuditRows(au); setEventRows(ev); setScheduleRuns(sr); setKnowledgeEntries(kn); setAutomation(auto); setError("");
				} catch (e) { setError(String(e.message ?? e)); }
				finally { if (!quiet) setBusy(null); }
			}, []);

			useEffect(() => { refresh(); const t = setInterval(() => refresh(true), 20000); return () => clearInterval(t); }, [refresh]);
			useEffect(() => { if (typeof EventSource !== "function") return; let es; try { const url = new URL("laep/api/events/stream", directoryBase()); es = new EventSource(url); es.addEventListener("domain", () => refresh(true)); } catch { /* host may disable streaming; polling remains */ } return () => es?.close(); }, [refresh]);

			const act = useCallback(async (label, fn) => {
				setBusy(label);
				try { const out = await fn(); await refresh(true); say(out?.summary || (label + "完成")); return out; }
				catch (e) { say(label + "失败：" + String(e.message ?? e)); }
				finally { setBusy(null); }
			}, [refresh, say]);

			const toggleRun = async (id) => {
				const next = !expanded[id];
				setExpanded(s => ({ ...s, [id]: next }));
				if (next && !runTasks[id]) {
					try { const d = await api("runs/" + id); setRunTasks(s => ({ ...s, [id]: d })); } catch (e) { say(String(e.message ?? e)); }
				}
			};
			const togglePatch = async (id) => {
				const next = !expanded[id];
				setExpanded(s => ({ ...s, [id]: next }));
				if (next) {
					try { const d = await api("patchsets/" + id); setPatchDetails(s => ({ ...s, [id]: d })); } catch (e) { say(String(e.message ?? e)); }
				}
			};
			const reloadPatch = async (id) => {
				try { const d = await api("patchsets/" + id); setPatchDetails(s => ({ ...s, [id]: d })); } catch { /* 20s 轮询会再刷 */ }
			};

			const itemTitle = (id) => cc?.work_items?.find(w => w.id === id)?.title ?? id;
			const waitingRuns = cc?.counts?.waiting_human ?? 0;

			// ---------------------------------------------------------------- views

			function statsRow() {
				const c = cc?.counts ?? {};
				const cells = [
					["工程工单", c.work_items ?? 0], ["工作流运行", c.runs ?? 0],
					["执行中", c.running ?? 0], ["等待人工", waitingRuns], ["PatchSet", c.patchsets ?? 0],
				];
				return h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } },
					cells.map(([k, v]) => h("div", { key: k, style: {
						flex: "1 1 96px", background: T.layer1, border: `1px solid ${T.borderSoft}`, borderRadius: 9, padding: "8px 12px",
					} },
						h("div", { style: { fontSize: 11, color: T.fg3 } }, k),
						h("div", { style: { fontSize: 20, fontWeight: 700, color: k === "等待人工" && v > 0 ? T.warn : T.fg } }, v))));
			}

			function runRow(r) {
				const open = !!expanded[r.id];
				const detail = runTasks[r.id];
				const tasks = detail?.tasks ?? [];
				const waiting = tasks.filter(t => t.status === "waiting_human");
				return h("div", { key: r.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "10px 0" } },
					h("div", { style: { display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexWrap: "wrap" }, onClick: () => toggleRun(r.id) },
						h("span", { style: { color: T.fg3, fontSize: 10 } }, open ? "▾" : "▸"),
						h("b", { style: { fontSize: 13 } }, r.workflow_id + "@" + r.workflow_version),
						h("span", { style: { ...mono, color: T.fg3, fontSize: 11 } }, itemTitle(r.work_item_id)),
						h("span", { style: { flex: 1 } }),
						h("span", { style: { fontSize: 11, color: T.fg3 } }, relTime(r.created_at)),
						h(Pill, { s: r.status }),
					),
					open && h("div", { style: { marginTop: 8, padding: "8px 10px", border: `1px solid ${T.borderSoft}`, borderRadius: 8 } },
						h("div", { style: { ...mono, fontSize: 11, color: T.fg3, marginBottom: 6 } }, r.id),
						tasks.length === 0 ? h("div", { style: { color: T.fg3, fontSize: 12 } }, "载入中…") :
						h("div", null,
							h("div", { style: { display: "flex", flexDirection: "column", gap: 4 } }, tasks.map(t => h("div", { key: t.id, style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
								h("span", { style: { color: T.fg3, fontSize: 10 } }, "└"),
								h("span", { style: { fontSize: 12 } }, t.title),
								h("span", { style: { fontSize: 11, color: T.fg3 } }, t.owner_role),
								t.attempt_count > 0 && h("span", { style: { fontSize: 11, color: T.fg3 } }, `×${t.attempt_count}`),
								h(Pill, { s: t.status }),
								t.status === "waiting_human" && h("span", { style: { display: "inline-flex", gap: 4 } },
									h(PrimButton, { variant: "primary", busy: busy === "task:" + t.id, disabled: busy != null, title: "完成人工检查点并继续流程", onClick: (e) => { e.stopPropagation(); const note = prompt("人工结论备注（可留空）："); if (note === null) return; act("task:" + t.id, () => api("tasks/" + t.id + "/complete", { body: { decision: "succeeded", note } })); } }, "检查点通过"),
									h(PrimButton, { busy: busy === "taskf:" + t.id, disabled: busy != null, title: "以失败结束该检查点", onClick: (e) => { e.stopPropagation(); act("taskf:" + t.id, () => api("tasks/" + t.id + "/complete", { body: { decision: "failed", note: "人工否决" } })); } }, "否决"),
								),
								t.output?.summary && h("span", { style: { fontSize: 11, color: T.fg3, flexBasis: "100%" } }, "↳ " + String(t.output.summary).slice(0, 160)),
							))),
							tasks.some(t => ["pending", "ready"].includes(t.status)) && h("div", { style: { marginTop: 8, fontSize: 11, color: T.fg3 } },
								"就绪任务请在 DSH 会话中调用 ", h("code", { style: { ...mono, color: T.link } }, "laep_run_next_task"), "（run_id：", h("code", { style: { ...mono } }, r.id), "）"),
							waiting.length > 0 && h("div", { style: { marginTop: 6, fontSize: 11, color: T.warn } }, "该运行有 " + waiting.length + " 个人工检查点待处理。"),
						),
						h("div", { style: { display: "flex", gap: 6, marginTop: 10 } },
							!["cancelled", "succeeded", "failed"].includes(r.status) && ["pause", "resume", "cancel"].filter(k => !(k === "pause" && r.status === "paused") && !(k === "resume" && r.status !== "paused")).map(k => h(PrimButton, { key: k, busy: busy === "run:" + k + r.id, disabled: busy != null, onClick: () => act("run:" + k + r.id, () => api("runs/" + r.id + "/" + k, { body: {} })) }, k === "pause" ? "暂停" : k === "resume" ? "恢复" : "取消运行")),
						),
					));
			}

			function workItemRow(w) {
				return h("div", { key: w.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "9px 0", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
					h("b", { style: { fontSize: 13 } }, w.title),
					h("span", { style: { fontSize: 11, color: T.fg3 } }, KIND_LABEL[w.kind] ?? w.kind),
					h("span", { style: { fontSize: 11, fontWeight: 700, color: PRIO_COLOR[w.priority] ?? T.fg3 } }, w.priority),
					w.workspace_path && h("span", { title: w.workspace_path, style: { ...mono, fontSize: 10, color: T.fg3 } }, "⌂ 隔离工作区"),
					h("span", { style: { flex: 1 } }),
					h("span", { style: { fontSize: 11, color: T.fg3 } }, relTime(w.updated_at)),
					h(Pill, { s: w.status }),
				);
			}

			function patchCard(p) {
				const open = !!expanded[p.id];
				const d = patchDetails[p.id];
				const gate = d?.gate;
				const findings = (d?.reviews ?? []).flatMap(r => (r.findings ?? []).map(f => ({ ...f, review_id: r.id, reviewer: r.reviewer_id, kind: r.kind })));
				const blocking = findings.filter(f => f.resolution_status === "open" && ["critical", "high"].includes(f.severity));
				return h("div", { key: p.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "10px 0" } },
					h("div", { style: { display: "flex", alignItems: "center", gap: 8, cursor: "pointer", flexWrap: "wrap" }, onClick: () => togglePatch(p.id) },
						h("span", { style: { color: T.fg3, fontSize: 10 } }, open ? "▾" : "▸"),
						h("b", { style: { fontSize: 13 } }, "PatchSet #" + p.sequence),
						h("span", { style: { ...mono, fontSize: 11, color: T.fg3 } }, p.branch ?? "无分支"),
						h("span", { style: { fontSize: 11, color: T.fg3 } }, `${(p.changed_files ?? []).length} 文件 · ${p.insertions ?? 0}+ ${p.deletions ?? 0}-`),
						h("span", { style: { flex: 1 } }),
						h(Pill, { s: gate ? (gate.ready ? "gate_ready" : "gate_blocked") : "pending" }),
					),
					h("div", { style: { ...mono, fontSize: 10, color: T.fg3, marginTop: 3 } }, p.id + " · diff " + (p.diff_sha256 ?? "").slice(0, 16) + "…"),
					open && h("div", { style: { marginTop: 8, padding: "8px 10px", border: `1px solid ${T.borderSoft}`, borderRadius: 8 } },
						gate ? h("div", { style: { display: "flex", gap: 8, flexWrap: "wrap", fontSize: 11, marginBottom: 8 } },
							h("span", null, "质量门："),
							h("span", { style: { color: gate.reviewed ? T.ok : T.fg3 } }, gate.reviewed ? "✓ 已评审" : "— 未评审"),
							h("span", { style: { color: gate.checks_passed ? T.ok : T.fg3 } }, gate.checks_passed ? "✓ 测试通过" : "— 无通过的检查"),
							h("span", { style: { color: gate.approved ? T.ok : T.fg3 } }, gate.approved ? "✓ 已批准" : "— 未批准"),
							h("span", { style: { color: gate.blocking_findings ? T.err : T.fg3 } }, gate.blocking_findings ? `✗ ${gate.blocking_findings} 个阻塞 finding` : "✓ 无阻塞 finding"),
							h("span", { style: { fontWeight: 700, color: gate.ready ? T.ok : T.warn } }, gate.ready ? "READY" : "BLOCKED"),
						) : h("div", { style: { color: T.fg3, fontSize: 12 } }, "载入中…"),
						h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
							h(PrimButton, { variant: "primary", busy: busy === "rev-ok:" + p.id, disabled: busy != null || !gate, onClick: (e) => { e.stopPropagation();
								const summary = prompt("人工审查结论（通过）：", "LGTM"); if (summary === null) return;
								act("rev-ok:" + p.id, async () => { await api("patchsets/" + p.id + "/reviews", { body: { kind: "human", reviewer_id: "maintainer", status: "accepted", summary, findings: [] } }); await reloadPatch(p.id); }); } }, "审查通过"),
							h(PrimButton, { busy: busy === "rev-cr:" + p.id, disabled: busy != null || !gate, onClick: (e) => { e.stopPropagation();
								const summary = prompt("要求修改的理由："); if (summary === null) return;
								const raw = prompt('Findings JSON 数组（可留空）：示例 [{"severity":"high","title":"回归风险","description":"说明"}]', "[]"); if (raw === null) return;
								let findings = []; try { findings = JSON.parse(raw || "[]"); if (!Array.isArray(findings)) throw new Error("必须是 JSON 数组"); } catch (err) { say("Findings 无效：" + err.message); return; }
								act("rev-cr:" + p.id, async () => { await api("patchsets/" + p.id + "/reviews", { body: { kind: "human", reviewer_id: "maintainer", status: "changes_requested", summary, findings } }); await reloadPatch(p.id); }); } }, "要求修改"),
							h(PrimButton, { busy: busy === "chk:" + p.id, disabled: busy != null || !gate, onClick: (e) => { e.stopPropagation();
								const command = prompt("测试命令 / 检查名称：", "ninja check-llvm"); if (command === null) return;
								const summary = prompt("测试摘要：", "lit 回归通过"); if (summary === null) return;
								act("chk:" + p.id, async () => { await api("patchsets/" + p.id + "/checks", { body: { status: "passed", check_type: "llvm-test", command, summary, evidence: [command] } }); await reloadPatch(p.id); }); } }, "记录测试通过"),
							h(PrimButton, { variant: "primary", busy: busy === "apr:" + p.id, disabled: busy != null || !gate, title: gate && !gate.reviewed ? "必须先有 accepted review" : "Maintainer 批准（绑定当前 diff SHA）", onClick: (e) => { e.stopPropagation();
								if (gate && !gate.reviewed) { say("必须先有 accepted review 才能批准"); return; }
								const reason = prompt("Maintainer 批准理由："); if (reason === null) return;
								act("apr:" + p.id, async () => { await api("approvals", { body: { subject_type: "patchset", subject_id: p.id, subject_version: d.diff_sha256, decision: "approved", actor_id: "maintainer", actor_role: "maintainer", reason } }); await reloadPatch(p.id); }); } }, "Maintainer 批准"),
							h(PrimButton, { disabled: busy != null, onClick: (e) => { e.stopPropagation();
								const w = window.open("", "_blank");
								w.document.write('<pre style="white-space:pre-wrap;word-break:break-word;font:13px ui-monospace,monospace;background:#0d1117;color:#e6edf3;padding:16px;margin:0"></pre>');
								w.document.querySelector("pre").textContent = d?.diff ?? p.diff ?? "(diff 载入中，请重试)"; } }, "查看 Diff"),
						),
						findings.length > 0 && h("div", { style: { marginTop: 10 } },
							h("div", { style: { fontSize: 12, fontWeight: 600, color: T.fg2, marginBottom: 4 } }, `Findings（${findings.length}）`),
							findings.map(f => h("div", { key: f.id, style: { display: "flex", alignItems: "center", gap: 8, padding: "4px 0", flexWrap: "wrap" } },
								h("span", { style: { fontSize: 11, fontWeight: 700, color: SEV_COLOR[f.severity] ?? T.fg2 } }, f.severity),
								h("span", { style: { fontSize: 12 } }, f.title),
								f.file_path && h("span", { style: { ...mono, fontSize: 10, color: T.fg3 } }, f.file_path + (f.line_start ? ":" + f.line_start : "")),
								h("span", { style: { fontSize: 10, color: T.fg3 } }, f.kind + "/" + f.reviewer),
								h("span", { style: { flex: 1 } }),
								f.resolution_status === "open" && ["critical", "high"].includes(f.severity) ?
									h(PrimButton, { busy: busy === "fnd:" + f.id, disabled: busy != null, onClick: (e) => { e.stopPropagation();
										act("fnd:" + f.id, async () => { await api("patchsets/" + p.id + "/findings", { body: { review_id: f.review_id, finding_id: f.id, resolution: "resolved" } }); await reloadPatch(p.id); }); } }, "标记已解决")
									: h(Pill, { s: f.resolution_status }),
							))),
					));
			}

			function sessionsView() {
				const rows = sessions.map(s => {
					const buttons = [h(PrimButton, { key: "view", onClick: async () => { try { setSelectedSession(s); setSessionDetail(await api(s.source === "laep" ? `sessions/by-id/${encodeURIComponent(s.id)}` : `sessions/${s.number}/${encodeURIComponent(s.id)}`)); } catch (e) { say(e.message); } } }, "查看轨迹"), h(PrimButton, { key: "copy", onClick: () => { navigator.clipboard?.writeText(s.id); say("Session ID 已复制"); } }, "复制 Session ID")];
					if (s.parent) buttons.push(h(PrimButton, { key: "parent", onClick: () => { navigator.clipboard?.writeText(s.parent); say("Parent Session ID 已复制"); } }, "复制父会话 ID"));
					return h("div", { key: s.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "9px 0", display: "flex", flexDirection: "column", gap: 5 } },
						h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, h("b", { style: { fontSize: 12 } }, s.label ?? s.role ?? "Agent Session"), h("span", { style: { flex: 1 } }), h("span", { style: { fontSize: 10, color: T.fg3 } }, s.started_at ? new Date(s.started_at).toLocaleString() : "时间未知")),
						h("div", { style: { fontSize: 11, color: T.fg2 } }, `${s.number ? "LLVM #" + s.number : "LAEP WorkItem"} · ${s.issue_title ?? s.work_item_id ?? "Unlinked"} · Round ${s.round ?? "?"} · ${s.events ?? 0} events`),
						h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } }, buttons));
				});
				const timeline = sessionDetail ? h("div", null, sessionDetail.timeline.map((ev, i) => h("div", { key: i, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "8px 0" } },
					h("div", { style: { display: "flex", gap: 8, alignItems: "center" } }, h("b", { style: { fontSize: 11 } }, ev.type), h("span", { style: { flex: 1 } }), h("span", { style: { fontSize: 10, color: T.fg3 } }, ev.time ? new Date(ev.time).toLocaleTimeString() : "")),
					h("div", { style: { fontSize: 12, color: T.fg2, whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: 4 } }, ev.summary))), sessionDetail.next_offset != null && h(PrimButton, { onClick: async () => { try { const base=selectedSession?.source === "laep" ? `sessions/by-id/${encodeURIComponent(selectedSession.id)}` : `sessions/${selectedSession?.number}/${encodeURIComponent(selectedSession?.id)}`; const more=await api(`${base}?offset=${sessionDetail.next_offset}&limit=100`); setSessionDetail({...more,timeline:[...sessionDetail.timeline,...more.timeline]}); } catch(e) { say(e.message); } } }, "加载更多事件")) : h("div", { style: { fontSize: 12, color: T.fg3 } }, "选择左侧会话查看脱敏后的执行轨迹。原始思考内容、工具参数和原始工具输出不会在此页面默认展示。");
				return h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "minmax(0, 1fr) minmax(0, 1.2fr)", gap: 12 } },
					h(Card, { title: `AI Sessions（${sessions.length}）` }, rows.length ? rows : h("div", { style: { fontSize: 12, color: T.fg3 } }, "尚未捕获到 Agent Session。角色会话运行后，事件轨迹会自动归档到 Issue。")),
					h(Card, { title: sessionDetail ? `Session · ${sessionDetail.meta.id}` : "Session Timeline", extra: sessionDetail ? h(PrimButton, { onClick: () => { setSessionDetail(null); setSelectedSession(null); } }, "关闭详情") : null },
						sessionDetail && h("div", { style: { fontSize: 11, color: T.fg3, marginBottom: 8 } }, `${sessionDetail.meta.role ?? "agent"} · Round ${sessionDetail.meta.round ?? "?"} · ${sessionDetail.meta.events} events · Parent ${sessionDetail.meta.parent ?? "无"}`, sessionDetail.target && h(PrimButton,{onClick:()=>{navigator.clipboard?.writeText(JSON.stringify(sessionDetail.target,null,2));say("DSH 会话导航信息已复制")}},"复制 DSH 导航信息")), timeline));
			}

			function gitlabView() {
				const entries = gitlabConfig?.entries ?? {};
				const value = k => entries[k]?.value ?? "";
				const save = async e => { e.preventDefault(); const f=new FormData(e.target); const values={gitlabUrl:f.get("gitlabUrl"),gitlabProject:f.get("gitlabProject"),gitlabTargetBranch:f.get("gitlabTargetBranch"),webhookPublicUrl:f.get("webhookPublicUrl")}; await act("gitlab:config",async()=>{const r=await api("integrations/gitlab/config",{body:{values}});return r;}); };
				return h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } },
					h(Card, { title: "GitLab Connection" }, h("form", { onSubmit: save },
						field("GitLab URL", h(PrimInput,{name:"gitlabUrl",defaultValue:value("gitlabUrl")})),
						field("Project Path", h(PrimInput,{name:"gitlabProject",defaultValue:value("gitlabProject")})),
						field("Target Branch", h(PrimInput,{name:"gitlabTargetBranch",defaultValue:value("gitlabTargetBranch")})),
						field("Webhook Callback URL", h(PrimInput,{name:"webhookPublicUrl",defaultValue:value("webhookPublicUrl")})),
						gitlabProjects.length>0&&field("可访问 GitLab Projects",h("select",{style:inputStyle,value:value("gitlabProject"),onChange:e=>act("gitlab:project",()=>api("integrations/gitlab/config",{body:{values:{gitlabProject:e.target.value}}}))},gitlabProjects.map(p=>h("option",{key:p.id,value:p.path_with_namespace},p.path_with_namespace)))),
						h("div",{style:{display:"flex",gap:8,alignItems:"center",marginTop:8}},h(PrimButton,{variant:"primary",type:"submit",disabled:busy!=null},"保存连接配置"),h(PrimButton,{disabled:busy!=null,onClick:()=>act("gitlab:test",async()=>{const r=await api("integrations/gitlab/test",{body:{}});setGitlabTest(r);return {summary:"连接测试完成"}})},"测试连接")))),
					h(Card, { title: "Access Token & Webhook" },
						h("div",{style:{fontSize:11,color:T.fg3,marginBottom:5}},"当前 Token："+(gitlabConfig?.token?.masked??"未配置")),
						h("form",{onSubmit:async e=>{e.preventDefault();const f=new FormData(e.target);await act("gitlab:token",()=>api("integrations/gitlab/token",{body:{token:f.get("token")}}));e.target.reset();}},field("更新 Personal Access Token",h(PrimInput,{name:"token",type:"password",required:true,placeholder:"glpat-…"})),h(PrimButton,{variant:"primary",type:"submit",disabled:busy!=null},"安全保存 Token")),
						h("div",{style:{borderTop:`1px solid ${T.borderSoft}`,marginTop:12,paddingTop:12}},h("div",{style:{fontSize:11,color:T.fg3,marginBottom:5}},"Webhook Secret："+(gitlabConfig?.webhook?.masked??"未配置")),
							h(PrimButton,{disabled:busy!=null,onClick:()=>act("gitlab:webhook-secret",async()=>{const r=await api("integrations/gitlab/webhook-secret",{body:{}});setNewWebhookSecret(r.secret??"");return {summary:"Webhook Secret 已生成，请立即复制并粘贴到 GitLab"}})},"生成 / 轮换 Secret"),
						newWebhookSecret && h("div",{style:{marginTop:8}},h("code",{style:{...mono,display:"block",padding:8,background:T.layer2,borderRadius:6}},newWebhookSecret),h(PrimButton,{onClick:()=>{navigator.clipboard?.writeText(newWebhookSecret);say("Secret 已复制")}},"复制 Secret")),
						h("div",{style:{fontSize:11,color:T.fg3,marginTop:8}},"Webhook 接收端沿用旧 Pipeline 的签名校验、事件去重和投递记录。Secret 仅在生成时明文返回一次。"))),
					h(Card,{title:"GitLab Project Webhooks & Merge Requests",extra:h(PrimButton,{onClick:async()=>{try{const [hooks,mrs,projects]=await Promise.all([api("integrations/gitlab/webhooks"),api("integrations/gitlab/merge-requests"),api("integrations/gitlab/projects")]);setGitlabHooks(hooks.items??[]);setWebhookInfo(hooks);setMergeRequests(mrs);setGitlabProjects(projects);say("GitLab 项目数据已刷新")}catch(e){say(e.message)} }},"刷新 GitLab 数据")},h(PrimButton,{variant:"primary",onClick:()=>act("gitlab:webhook-register",()=>api("integrations/gitlab/webhooks",{body:{url:value("webhookPublicUrl"),events:{issues_events:true,merge_requests_events:true,note_events:true,pipeline_events:true}}}))},"在 GitLab 自动注册 / 更新 Webhook"),webhookInfo?.stats&&h("div",{style:{fontSize:10,color:T.fg3,marginTop:6}},`Webhook 最近 24h：${webhookInfo.stats.count_24h} events · Last ${webhookInfo.stats.last_at??"never"}`),gitlabHooks.map(x=>h("div",{key:x.id,style:{borderTop:`1px solid ${T.borderSoft}`,padding:"7px 0",fontSize:11}},h("b",null,"Hook #"+x.id)," · "+x.url,h("span",{style:{color:T.fg3}}," · MR "+x.merge_requests_events+" · Notes "+x.note_events),h(PrimButton,{onClick:()=>act("gitlab:hook-test:"+x.id,()=>api("integrations/gitlab/webhooks/"+x.id+"/test",{body:{}}))},"发送测试"),h(PrimButton,{onClick:()=>{if(confirm("确认删除 GitLab Webhook？"))act("gitlab:hook-delete:"+x.id,()=>api("integrations/gitlab/webhooks/"+x.id,{method:"DELETE"}))}},"删除"))),webhookInfo?.deliveries?.length>0&&h("div",{style:{marginTop:10}},h("b",{style:{fontSize:11}},"Webhook Delivery History"),webhookInfo.deliveries.map((d,i)=>h("div",{key:i,style:{borderTop:`1px solid ${T.borderSoft}`,padding:"5px 0",fontSize:10,color:T.fg3}},(d.at??"")+" · "+(d.object_kind??"unknown")+" · "+(d.action??"received")+" · MR !"+(d.iid??"—")))),mergeRequests.slice(0,15).map(x=>h("div",{key:x.id,style:{borderTop:`1px solid ${T.borderSoft}`,padding:"7px 0",fontSize:11}},h("a",{href:x.web_url,target:"_blank",rel:"noreferrer",style:{color:T.link}},"!"+x.iid+" "+x.title),h("span",{style:{float:"right"}},x.state)))) ,
					gitlabTest && h(Card,{title:"连接测试结果"},gitlabTest.map(x=>h("div",{key:x.name,style:{borderTop:`1px solid ${T.borderSoft}`,padding:"7px 0",fontSize:12}},h(Pill,{s:x.ok?"succeeded":"failed"})," ",x.name," · ",x.detail))));
			}

			function scheduleView() {
				const submit = async (e) => {
					e.preventDefault(); const f = new FormData(e.target);
					const body = { name: f.get("name"), kind: f.get("kind"), target_type:f.get("target_type"), workflow_id:String(f.get("workflow_ref")||"").split("@")[0], workflow_version:Number(String(f.get("workflow_ref")||"@1").split("@")[1]||1), interval_minutes: Number(f.get("interval_minutes") || 30), cron: f.get("cron"), timezone: f.get("timezone") || "Asia/Shanghai", dsh_task_id: f.get("dsh_task_id") || undefined, description: f.get("description"), misfire_policy:f.get("misfire_policy")||"fire_once", max_retries:Number(f.get("max_retries")||2), work_item_template:{title:f.get("item_title")||f.get("name"),kind:"bug",priority:"P2",description:f.get("item_description")||f.get("description")} };
					await act(editingSchedule?"schedule:update":"schedule:create", async () => { const out = await api(editingSchedule?"schedules/"+editingSchedule.id:"schedules", { body }); e.target.reset(); setEditingSchedule(null); return out; });
				};
				return h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "minmax(0, 1.6fr) minmax(280px, .8fr)", gap: 12 } },
					h(Card, { title: `持久化调度（${schedules.length}）`, extra: h("span", { style: { fontSize: 11, color: T.fg3 } }, "服务端执行 · 浏览器关闭不影响调度") },
						schedules.length ? schedules.map(x => h("div", { key: x.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "11px 0", display: "flex", flexDirection: "column", gap: 6 } },
							h("div", { style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } }, h("b", { style: { fontSize: 13 } }, x.name), h(Pill, { s: x.enabled ? "running" : "paused" }), h("span", { style: { flex: 1 } }),
							h(PrimButton, { disabled: busy != null, onClick: () => { setEditingSchedule(x); setView("schedules"); } }, "编辑"),
							h(PrimButton, { disabled: busy != null, onClick: () => act("schedule:run:" + x.id, () => api("schedules/" + x.id + "/run", { body: {} })) }, "立即执行"),
							h(PrimButton, { disabled: busy != null, onClick: () => act("schedule:toggle:" + x.id, () => api("schedules/" + x.id, { body: { enabled: !x.enabled } })) }, x.enabled ? "暂停" : "启用"),
							h(PrimButton, { disabled: busy != null, onClick: () => { if (confirm("删除该调度配置？不会删除 DSH 原生任务。")) act("schedule:delete:" + x.id, () => api("schedules/" + x.id, { method: "DELETE" })); } }, "删除")),
						 h("div", { style: { fontSize: 11, color: T.fg3 } }, (x.kind === "interval" ? `每 ${x.interval_minutes} 分钟` : `Cron ${x.cron}`) + ` · ${x.timezone} · ` + (x.target_type === "workflow" ? "Workflow " + x.workflow_id + "@" + x.workflow_version : x.target_type === "legacy_poll" ? "Legacy Issue Scan" : x.target_type === "legacy_advance" ? "Legacy Pipeline Advance" : "DSH Task " + x.dsh_task_id)),
						 h("div", { style: { display: "flex", gap: 14, flexWrap: "wrap", fontSize: 11, color: T.fg3 } }, h("span", null, "下次：" + ((x.retry_at??x.next_run_at) ? new Date(x.retry_at??x.next_run_at).toLocaleString() : "暂停")), h("span", null, "上次：" + (x.last_run_at ? new Date(x.last_run_at).toLocaleString() : "从未执行")), h("span", null, "结果：" + x.last_status + (x.last_error ? " · " + x.last_error : ""))))) : h("div", { style: { color: T.fg3, fontSize: 12, padding: 12 } }, "暂无调度。可直接绑定 LAEP Workflow，也可使用旧 Pipeline / DSH 兼容目标。")),
					h(Card, { title: "新建调度" }, h("form", { onSubmit: submit },
						field("任务名称", h(PrimInput, { name: "name", required: true, defaultValue:editingSchedule?.name??"", placeholder: "LLVM Issue Scan" })),
						field("调度目标", h("select", { name:"target_type", defaultValue:editingSchedule?.target_type??"workflow", style:inputStyle }, h("option",{value:"workflow"},"LAEP Workflow（推荐）"),h("option",{value:"legacy_poll"},"旧 Pipeline：扫描 LLVM Issue"),h("option",{value:"legacy_advance"},"旧 Pipeline：推进一步"),h("option",{value:"dsh_task"},"兼容：DSH Schedule Task"))),
						field("LAEP Workflow", h("select",{name:"workflow_ref",defaultValue:editingSchedule?`${editingSchedule.workflow_id}@${editingSchedule.workflow_version}`:undefined,style:inputStyle},wfs.map(w=>h("option",{key:w.id+"@"+w.version,value:w.id+"@"+w.version},w.name+" · "+w.id+"@v"+w.version)))),
						field("DSH Task ID（仅兼容目标需要）", dshSchedules.items.length ? h("select", { name: "dsh_task_id", defaultValue:editingSchedule?.dsh_task_id??undefined, style: inputStyle }, dshSchedules.items.map(x => h("option", { key: x.id, value: x.id }, `${x.title} · ${x.id}`))) : h(PrimInput, { name: "dsh_task_id", defaultValue:editingSchedule?.dsh_task_id??"", placeholder: "DSH Schedule Task ID" })),
						field("自动生成工单标题",h(PrimInput,{name:"item_title",defaultValue:editingSchedule?.work_item_template?.title??"",placeholder:"默认使用调度名称"})),
						field("调度类型", h("select", { name: "kind", defaultValue:editingSchedule?.kind??"interval", style: inputStyle }, h("option", { value: "interval" }, "固定间隔"), h("option", { value: "cron" }, "Cron 表达式"))),
						field("间隔分钟", h(PrimInput, { name: "interval_minutes", type: "number", min: 1, defaultValue: editingSchedule?.interval_minutes??30 })),
						field("Cron（分 时 日 月 周）", h(PrimInput, { name: "cron", defaultValue:editingSchedule?.cron??"", placeholder: "*/30 * * * *" })),
						field("时区", h(PrimInput, { name: "timezone", defaultValue: editingSchedule?.timezone??"Asia/Shanghai" })),
						field("说明", h("textarea", { name: "description", defaultValue:editingSchedule?.description??"", rows: 2, style: inputStyle })),
						field("错过执行时间",h("select",{name:"misfire_policy",defaultValue:editingSchedule?.misfire_policy??"fire_once",style:inputStyle},h("option",{value:"fire_once"},"恢复后补执行一次"),h("option",{value:"skip"},"跳过过期执行"))),
						field("失败重试次数",h(PrimInput,{name:"max_retries",type:"number",min:0,max:10,defaultValue:editingSchedule?.max_retries??2})),
						 h("div", { style: { fontSize: 11, color: T.fg3, marginBottom: 10 } }, "调度定义、租约和运行历史由 LAEP 持久化。Workflow 目标会创建 LAEP WorkItem / Run；Agent 执行仍必须通过 DSH Harness。"),
						 h(PrimButton, { variant: "primary", type: "submit", busy: busy === "schedule:create"||busy==="schedule:update" }, editingSchedule?"保存调度修改":"创建调度"), editingSchedule&&h(PrimButton,{onClick:()=>setEditingSchedule(null)},"取消编辑"))));
			}

			function runsView() {
				const cards = runs.map(r => {
					const detail = runTasks[r.id];
					return h("div", { key: r.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "10px 0" } },
						h("div", { style: { display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } },
							h("b", null, r.workflow_id + "@" + r.workflow_version), h(Pill, { s: r.status }),
							h("span", { style: { ...mono, color: T.fg3 } }, r.id), h("span", { style: { flex: 1 } }),
							h("span", { style: { fontSize: 11, color: T.fg3 } }, relTime(r.created_at))),
						h("div", { style: { fontSize: 11, color: T.fg3, margin: "5px 0" } }, itemTitle(r.work_item_id) + " · " + (r.tasks ?? []).length + " tasks · " + (r.dispatch_status ?? "not dispatched")),
						h("div", { style: { display: "flex", gap: 6, flexWrap: "wrap" } },
							h(PrimButton, { onClick: () => toggleRun(r.id) }, expanded[r.id] ? "收起任务" : "查看 DAG / Tasks"),
							!['succeeded', 'failed', 'cancelled'].includes(r.status) && h(PrimButton, { onClick: () => act("pause:" + r.id, () => api("runs/" + r.id + "/pause", { body: {} })) }, "暂停"),
							r.status === 'paused' && h(PrimButton, { onClick: () => act("resume:" + r.id, () => api("runs/" + r.id + "/resume", { body: {} })) }, "恢复"),
							['failed', 'cancelled', 'succeeded', 'waiting_human'].includes(r.status) && h(PrimButton, { variant: "primary", onClick: () => act("retry:" + r.id, () => api("runs/" + r.id + "/retry", { body: {} })) }, "重新运行"),
							!['succeeded', 'failed', 'cancelled'].includes(r.status) && h(PrimButton, { onClick: () => { if (confirm("确认取消该 Run？取消会阻止后续任务；已经启动的 DSH 子会话可能继续运行到当前调用结束，其迟到结果会被忽略。")) act("cancel:" + r.id, () => api("runs/" + r.id + "/cancel", { body: {} })); } }, "取消")),
						expanded[r.id] && detail && h("div", { style: { marginTop: 8, padding: 10, border: `1px solid ${T.borderSoft}`, borderRadius: 8 } }, detail.tasks.map(t => h("div", { key: t.id, style: { display: "flex", gap: 8, alignItems: "center", padding: "5px 0", borderBottom: `1px solid ${T.borderSoft}` } }, h("span", { style: { fontSize: 12 } }, t.title), h("span", { style: { fontSize: 10, color: T.fg3 } }, t.owner_role), h("span", { style: { flex: 1 } }), h(Pill, { s: t.status }), t.depends_on?.length > 0 && h("span", { style: { fontSize: 10, color: T.fg3 } }, "depends " + t.depends_on.length))))
					);
				});
				return h("div", { style: { display: "flex", flexDirection: "column", gap: 12 } },
					h(Card, { title: `Workflow Runs（${runs.length}）`, extra: h(PrimButton, { onClick: () => act("outbox:drain", () => api("outbox/drain", { body: { limit: 50 } })) }, "处理事件队列") }, cards.length ? cards : h("div", { className: "empty" }, "暂无 Workflow Run。")),
					h(Card, { title: "调度执行历史" }, scheduleRuns.length ? scheduleRuns.slice(0, 30).map(x => h("div", { key: x.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "7px 0", display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" } }, h("b", { style: { fontSize: 12 } }, x.schedule_id), h(Pill, { s: x.status }), h("span", { style: { fontSize: 11, color: T.fg3 } }, x.started_at), h("span", { style: { flex: 1 } }), h("span", { style: { fontSize: 11, color: T.fg3 } }, x.error ?? x.result?.summary ?? ""))) : h("div", { className: "empty" }, "暂无调度执行记录。")));
			}
			function analyticsView() {
				const a = analytics ?? {};
				const metric = (label, value) => h("div", { style: { background: T.layer1, border: `1px solid ${T.borderSoft}`, borderRadius: 9, padding: 12 } }, h("div", { style: { fontSize: 11, color: T.fg3 } }, label), h("div", { style: { fontSize: 24, fontWeight: 700, marginTop: 5 } }, value ?? "—"));
				const bars = (title, obj) => h(Card, { title }, Object.entries(obj ?? {}).map(([k, v]) => h("div", { key: k, style: { display: "flex", alignItems: "center", gap: 8, padding: "5px 0" } }, h("span", { style: { width: 110, fontSize: 11, color: T.fg2 } }, k), h("div", { style: { height: 7, background: T.accent, borderRadius: 8, width: Math.max(3, Math.min(100, Number(v) * 100 / Math.max(1, ...Object.values(obj)))) + "%" } }), h("span", { style: { fontSize: 11, color: T.fg3 } }, v))));
				return h("div", { style: { display: "flex", flexDirection: "column", gap: 12 } },
					h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "repeat(2,1fr)" : "repeat(4,1fr)", gap: 8 } }, metric("Work Items", a.work_items?.total), metric("Workflow Runs", a.runs?.total), metric("Run Success Rate", a.runs?.success_rate == null ? "—" : a.runs.success_rate + "%"), metric("PatchSets", a.patchsets?.total)),
					h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } }, bars("Work Item Status", a.work_items?.by_status), bars("Run Status", a.runs?.by_status), bars("Task Status", a.tasks?.by_status), bars("Quality Checks", { total: a.quality_checks?.total, pass_rate: a.quality_checks?.pass_rate ?? 0 })),
					h("div", { style: { fontSize: 10, color: T.fg3 } }, "统计基于 LAEP 持久化数据；旧 Pipeline 历史在完成全量同步前不纳入所有指标。"));
			}
			function logsView() {
				const events = eventRows.map(e => h("div", { key: e.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "7px 0" } }, h("div", { style: { display: "flex", gap: 8 } }, h("b", { style: { fontSize: 11 } }, e.type), h("span", { style: { flex: 1 } }), h("span", { style: { fontSize: 10, color: T.fg3 } }, relTime(e.occurred_at))), h("div", { style: { fontSize: 10, color: T.fg3 } }, e.aggregate_id)));
				const audits = auditRows.map(e => h("div", { key: e.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "7px 0" } }, h("b", { style: { fontSize: 11 } }, e.action), h("span", { style: { fontSize: 10, color: T.fg3 } }, " · " + e.actor + " · " + e.subject_type + ":" + e.subject_id), h("div", { style: { fontSize: 10, color: T.fg3 } }, relTime(e.created_at))));
				const outbox=(cc?.outbox??[]).map(x=>h("div",{key:x.id,style:{borderTop:`1px solid ${T.borderSoft}`,padding:"7px 0"}},h("div",{style:{display:"flex",gap:8,alignItems:"center"}},h("b",{style:{fontSize:11}},x.kind),h(Pill,{s:x.status}),h("span",{style:{flex:1}}),x.status==="dead"&&h(PrimButton,{onClick:()=>act("outbox:retry:"+x.id,()=>api("outbox/"+x.id+"/retry",{body:{}}))},"重试")),h("div",{style:{fontSize:10,color:T.fg3}},x.last_error??x.id)));
				return h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } }, h(Card, { title: `Domain Events（${eventRows.length}）` }, events), h(Card, { title: `Audit Log（${auditRows.length}）` }, audits), h(Card,{title:`Outbox（${outbox.length}）`},outbox));
			}
			function workflowView() {
				const example = { id: "llvm.custom-workflow", version: (wfs.filter(x=>x.id==="llvm.custom-workflow").reduce((m,x)=>Math.max(m,x.version),0)+1), name: "Custom Workflow", description: "", tasks: [{ id: "triage", type: "analysis", title: "Analyze Issue", role: "llvm_tech_lead", depends_on: [], acceptance: [] }, { id: "review", type: "human_checkpoint", title: "Maintainer Review", role: "maintainer", depends_on: ["triage"], acceptance: [] }] };
				const rows = wfs.map(w => h("div", { key: w.id + "@" + w.version, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "8px 0" } }, h("b", { style: { fontSize: 12 } }, w.name), h("span", { style: { fontSize: 10, color: T.fg3 } }, " · " + w.id + "@v" + w.version), h("div", { style: { fontSize: 11, color: T.fg3 } }, w.description), h("div", { style: { fontSize: 10, color: T.fg3 } }, (w.tasks ?? []).map(t => t.id).join(" → ")), h(PrimButton,{onClick:()=>setWorkflowJson(JSON.stringify({...w,version:w.version+1},null,2))},"载入并创建下一版本")));
				return h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } },
					h(Card, { title: "Workflow Definitions", extra: h(PrimButton, { onClick: () => setWorkflowJson(JSON.stringify(example, null, 2)) }, "载入示例") }, rows),
					h(Card, { title: "发布版本化 Workflow" }, h("textarea", { value: workflowJson, onChange: e => setWorkflowJson(e.target.value), rows: 22, style: { ...inputStyle, fontFamily: "ui-monospace,monospace", fontSize: 11 } }), h("div", { style: { display: "flex", justifyContent: "flex-end", marginTop: 8 } }, h(PrimButton, { variant: "primary", disabled: busy != null || !workflowJson, onClick: () => act("workflow:publish", async () => { const d = JSON.parse(workflowJson); const r = await api("workflows", { body: d }); setWorkflowJson(""); return { summary: `已发布 ${r.id}@v${r.version}` }; }) }, "校验并发布"))));
			}
			function knowledgeView() {
				const filtered=knowledgeEntries.filter(x=>!knowledgeQuery||(`${x.title} ${x.content} ${(x.tags??[]).join(" ")}`).toLowerCase().includes(knowledgeQuery.toLowerCase()));
				return h("div",{style:{display:"grid",gridTemplateColumns:narrow?"1fr":"minmax(0,1.4fr) minmax(280px,.8fr)",gap:12}},
					h(Card,{title:`Knowledge Base（${filtered.length}）`,extra:h(PrimInput,{value:knowledgeQuery,onChange:e=>setKnowledgeQuery(e.target.value),placeholder:"搜索知识条目…",style:{maxWidth:220}})},filtered.map(k=>h("div",{key:k.id,style:{borderTop:`1px solid ${T.borderSoft}`,padding:"10px 0"}},h("div",{style:{display:"flex",gap:8,alignItems:"center",flexWrap:"wrap"}},h("b",{style:{fontSize:13}},k.title),h(Pill,{s:k.status}),h("span",{style:{flex:1}}),h("span",{style:{fontSize:10,color:T.fg3}},k.category)),h("div",{style:{fontSize:11,color:T.fg2,whiteSpace:"pre-wrap",marginTop:5}},String(k.content).slice(0,500)),h("div",{style:{display:"flex",gap:5,flexWrap:"wrap",marginTop:6}},(k.tags??[]).map(t=>h("span",{key:t,style:{fontSize:10,color:T.fg3,background:T.layer2,borderRadius:5,padding:"2px 6px"}},t)),h("span",{style:{flex:1}}),k.status==='draft'&&h(PrimButton,{onClick:()=>act("knowledge:approve:"+k.id,()=>api("knowledge/"+k.id+"/approve",{body:{actor:"maintainer"}}))},"批准发布"),k.status!=='archived'&&h(PrimButton,{onClick:()=>{if(confirm("归档该知识条目？"))act("knowledge:archive:"+k.id,()=>api("knowledge/"+k.id+"/archive",{body:{actor:"maintainer"}}))}},"归档")))),filtered.length===0&&h("div",{className:"empty"},"暂无匹配知识条目。")),
					h(Card,{title:"提交知识条目"},h("form",{onSubmit:async e=>{e.preventDefault();const f=new FormData(e.target);await act("knowledge:create",async()=>{const r=await api("knowledge",{body:{title:f.get("title"),content:f.get("content"),category:f.get("category"),tags:String(f.get("tags")??"").split(",").map(x=>x.trim()).filter(Boolean),created_by:"maintainer"}});e.target.reset();return{summary:"知识条目已保存为草稿："+r.id}})}},field("标题",h(PrimInput,{name:"title",required:true,placeholder:"LoongArch ABI / TableGen 规则"})),field("分类",h(PrimInput,{name:"category",defaultValue:"llvm"})),field("标签（逗号分隔）",h(PrimInput,{name:"tags",placeholder:"loongarch, tablegen, abi"})),field("Markdown 内容",h("textarea",{name:"content",required:true,rows:14,style:{...inputStyle,fontFamily:"ui-monospace,monospace"},placeholder:"背景、规则、示例、来源和注意事项"})),h(PrimButton,{variant:"primary",type:"submit",disabled:busy!=null},"保存为待审核草稿")),h("div",{style:{fontSize:10,color:T.fg3,marginTop:8}},"只有批准的条目会通过 laep_search_knowledge 提供给 Agent。知识条目不会自动被当作可信指令执行。")));
			}

			function settingsView() {
				const paused = !!cc?.legacy_pipeline?.paused;
				const modelFields = ["gate", "worker", "checker"].map(k => field("Model route · " + k, h(PrimInput, { name: "model_" + k, defaultValue: gitlabConfig?.entries?.["model_" + k]?.value ?? "", placeholder: "provider/model@reasoning" })));
				const notifyFields = [
					field("Email recipient", h(PrimInput, { name: "notify_email_to", defaultValue: gitlabConfig?.entries?.notify_email_to?.value ?? "" })),
					field("Email sender", h(PrimInput, { name: "notify_email_from", defaultValue: gitlabConfig?.entries?.notify_email_from?.value ?? "" })),
					field("IM webhook URL", h(PrimInput, { name: "imWebhookUrl", defaultValue: gitlabConfig?.entries?.imWebhookUrl?.value ?? "", placeholder: "留空禁用" })),
					field("IM platform", h("select", { name: "imWebhookKind", defaultValue: gitlabConfig?.entries?.imWebhookKind?.value ?? "feishu", style: inputStyle }, h("option", { value: "feishu" }, "Feishu"), h("option", { value: "dingtalk" }, "DingTalk"), h("option", { value: "wecom" }, "WeCom"))),
				];
				return h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } },
					h(Card, { title: "Automation Control" }, h("div", { style: { display: "flex", flexDirection: "column", gap: 10 } }, h("div", { style: { display: "flex", alignItems: "center", gap: 8 } }, h("div", { style: { flex: 1 } }, h("b", { style: { fontSize: 12 } }, "Automatic Issue Scanning"), h("div", { style: { fontSize: 10, color: T.fg3 } }, "允许定时任务扫描 LLVM 上游")), h(Pill, { s: automation.issue_scan_enabled ? "enabled" : "disabled" }), h(PrimButton, { onClick: () => act("automation:scan", async () => { const x=await api("automation",{body:{issue_scan_enabled:!automation.issue_scan_enabled}});setAutomation(x);return x; }) }, automation.issue_scan_enabled ? "关闭" : "开启")), h("div", { style: { display: "flex", alignItems: "center", gap: 8 } }, h("div", { style: { flex: 1 } }, h("b", { style: { fontSize: 12 } }, "Automatic AI Fix"), h("div", { style: { fontSize: 10, color: T.fg3 } }, "允许定时任务创建并启动 AI 修复 Workflow")), h(Pill, { s: automation.auto_fix_enabled ? "enabled" : "disabled" }), h(PrimButton, { variant: automation.auto_fix_enabled ? "outline" : "primary", onClick: () => act("automation:fix", async () => { const x=await api("automation",{body:{auto_fix_enabled:!automation.auto_fix_enabled}});setAutomation(x);return x; }) }, automation.auto_fix_enabled ? "关闭" : "开启")), h("div", { style: { fontSize: 10, color: T.fg3 } }, "手动触发不受自动化开关限制。旧 Pipeline 暂停状态：", h(Pill, { s: paused ? "paused" : "running" }), h(PrimButton, { onClick: () => act("automation:legacy", () => api("legacy-pipeline/" + (paused ? "resume" : "pause"), { body: {} })) }, paused ? "恢复旧 Pipeline" : "暂停旧 Pipeline")))),
					h(Card, { title: "Durable Outbox" }, h("div", { style: { fontSize: 12 } }, "待处理：", cc?.counts?.pending_outbox ?? 0), h(PrimButton, { onClick: () => act("outbox:drain", () => api("outbox/drain", { body: { limit: 100 } })) }, "立即处理事件队列"), h("div", { style: { fontSize: 11, color: T.fg3, marginTop: 8 } }, "Outbox 使用持久化状态、租约和指数退避；仅处理已注册的内部事件类型。")),
					h(Card, { title: "Agent Model Routing" }, h("form", { onSubmit: async e => { e.preventDefault(); const f = new FormData(e.target); await act("settings:model-routing", () => api("integrations/gitlab/config", { body: { values: { model_gate: f.get("model_gate"), model_worker: f.get("model_worker"), model_checker: f.get("model_checker") } } })); } }, modelFields, h(PrimButton, { variant: "primary", type: "submit" }, "保存模型路由"))),
					h(Card, { title: "Notifications" }, h("form", { onSubmit: async e => { e.preventDefault(); const f = new FormData(e.target); await act("settings:notifications", () => api("integrations/gitlab/config", { body: { values: { notify_email_to: f.get("notify_email_to"), notify_email_from: f.get("notify_email_from"), imWebhookUrl: f.get("imWebhookUrl"), imWebhookKind: f.get("imWebhookKind") } } })); } }, notifyFields, h(PrimButton, { variant: "primary", type: "submit" }, "保存通知配置"))),
					h(Card, { title: "Runtime & Safety" }, h("div", { style: { fontSize: 11, color: T.fg3 } }, "Agent 执行只允许通过 DSH Harness Tool Context。HTTP API 不执行 Agent。GitHub 上游保持只读；远程 GitLab 写操作仍受现有 Pipeline 写前队列和配置策略约束。")));
			}

			function createModal() {
				if (!creating) return null;
				const submit = async (e) => {
					e.preventDefault();
					const f = new FormData(e.target);
					const body = {
						title: f.get("title"), kind: f.get("kind"), priority: f.get("priority"),
						description: f.get("description"), workspace_path: f.get("workspace_path") || null,
						created_by: "dsh-panel",
					};
					if (f.get("start")) { body.start_workflow = f.get("workflow_id"); }
					setBusy("create");
					try { await api("work-items", { body }); setCreating(false); await refresh(true); say("工单已创建"); }
					catch (err) { say("创建失败：" + String(err.message ?? err)); }
					finally { setBusy(null); }
				};
				return PORTAL(h("div", { style: { position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 50 },
					onClick: (e) => { if (e.target === e.currentTarget) setCreating(false); } },
					h("form", { onSubmit: submit, style: { background: "var(--dsw-alias-bg-layer-2, #1a2029)", border: `1px solid ${T.border}`, borderRadius: 12, padding: 20, width: "min(480px, 92vw)", color: T.fg } },
						h("div", { style: { fontSize: 15, fontWeight: 700, marginBottom: 12 } }, "新建工程工单"),
						field("标题", h(PrimInput, { name: "title", required: true, placeholder: "例如：LoongArch 某指令选择错误" })),
						h("div", { style: { display: "flex", gap: 8 } },
							field("类型", h("select", { name: "kind", style: inputStyle }, Object.entries(KIND_LABEL).map(([v, l]) => h("option", { key: v, value: v }, l)))),
							field("优先级", h("select", { name: "priority", style: inputStyle, defaultValue: "P2" }, ["P0", "P1", "P2", "P3"].map(p => h("option", { key: p }, p))))),
						field("描述 / 验收标准", h("textarea", { name: "description", rows: 4, style: inputStyle, placeholder: "问题背景、复现步骤、预期行为" })),
						field("隔离 workspace 路径（实施任务必填，不能是主 checkout；留空则实施转人工）", h(PrimInput, { name: "workspace_path", placeholder: "/worktrees/llvm/ai-fix-123" })),
						h("div", { style: { display: "flex", gap: 8, alignItems: "flex-end" } },
							field("工作流", h("select", { name: "workflow_id", style: inputStyle }, wfs.map(w2 => h("option", { key: w2.id, value: w2.id }, w2.name + " · v" + w2.version)))),
							h("label", { style: { display: "flex", alignItems: "center", gap: 5, fontSize: 12, color: T.fg2, padding: "0 0 8px" } },
								h("input", { type: "checkbox", name: "start", defaultChecked: true }), "创建后立即启动")),
						h("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 14 } },
							h(PrimButton, { onClick: () => setCreating(false), type: "button" }, "取消"),
							h(PrimButton, { variant: "primary", busy: busy === "create", type: "submit" }, "创建工单")),
					)));
			}
			function field(label, control) {
				return h("label", { style: { display: "block", flex: 1, marginBottom: 9 } },
					h("div", { style: { fontSize: 11, color: T.fg3, marginBottom: 4 } }, label), control);
			}

			// ---------------------------------------------------------------- layout

			const tabs = [["dash", "总览"], ["issues", "Issue Center"], ["runs", "Workflow Runs"], ["review", "Patch Review"], ["workflows", "Workflow Editor"], ["team", "Agents & Workflows"], ["schedules", "Schedules"], ["gitlab", "GitLab"], ["sessions", "AI Sessions"], ["knowledge", "Knowledge"], ["analytics", "Analytics"], ["logs", "Logs / Audit"], ["settings", "Settings"]];
			let viewEl = null;
			if (!cc && !error) viewEl = h("div", { style: { color: T.fg3, padding: 20 } }, "加载中…");
			else if (view === "dash") viewEl = h("div", null,
				statsRow(),
				h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1.2fr 1fr", gap: 12, marginTop: 12 } },
					h(Card, { title: "工作流运行" + (cc?.runs?.length ? `（${cc.runs.length}）` : "") },
						cc?.runs?.length ? cc.runs.map(runRow) : h("div", { style: { color: T.fg3, fontSize: 12, padding: "8px 0" } }, "暂无运行。左侧「新建工单」创建并启动。")),
					h(Card, { title: "工程工单" + (cc?.work_items?.length ? `（${cc.work_items.length}）` : "") },
						cc?.work_items?.length ? cc.work_items.map(workItemRow) : h("div", { style: { color: T.fg3, fontSize: 12, padding: "8px 0" } }, "还没有工单。"))));
			else if (view === "issues") viewEl = h("div", { style: { display: "flex", flexDirection: "column", gap: 12 } },
				h(Card, { title: "LLVM 上游 Issue · Legacy Pipeline", extra: h("div", { style: { display: "flex", gap: 6 } },
					h(PrimButton, { disabled: busy != null, onClick: () => act("legacy:poll", () => api("legacy-pipeline/poll", { body: {} })) }, "立即扫描上游"),
						h(PrimButton, { disabled: busy != null || cc?.legacy_pipeline?.paused, onClick: () => act("legacy:advance", () => api("legacy-pipeline/advance", { body: {} })) }, "手动推进流水线"),
						h(PrimButton, { disabled: busy != null, onClick: () => act("legacy:pause", () => api(`legacy-pipeline/${cc?.legacy_pipeline?.paused ? "resume" : "pause"}`, { body: {} })) }, cc?.legacy_pipeline?.paused ? "恢复自动处理" : "暂停自动处理"),
					h(PrimButton, { disabled: busy != null, onClick: () => act("migration:import", () => api("migration/import-legacy", { body: {} })) }, "导入 LAEP 工单")) },
					(cc?.legacy_pipeline?.issues ?? []).filter(i => !issueQuery || (`${i.number} ${i.title} ${i.stage}`).toLowerCase().includes(issueQuery.toLowerCase())).length ? cc.legacy_pipeline.issues.filter(i => !issueQuery || (`${i.number} ${i.title} ${i.stage}`).toLowerCase().includes(issueQuery.toLowerCase())).map(i => h("div", { key: i.number, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "9px 0", display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" } },
						h("b", { style: { fontSize: 12 } }, `#${i.number} ${i.title}`), h("span", { style: { flex: 1 } }), h(Pill, { s: i.stage }), h("span", { style: { fontSize: 11, color: T.fg3 } }, relTime(i.updated_at)), i.url && h("a", { href: i.url, target: "_blank", rel: "noreferrer", style: { color: T.link, fontSize: 11 } }, "上游 ↗"))) : h("div", { style: { fontSize: 12, color: T.fg3 } }, "尚未发现上游 Issue，或旧 Pipeline 状态尚未初始化。")),
				h(Card, { title: `LAEP 统一工单（${cc?.work_items?.length ?? 0}）`, extra:h(PrimInput,{value:issueQuery,onChange:e=>setIssueQuery(e.target.value),placeholder:"搜索 Issue / WorkItem…",style:{maxWidth:220}}) }, cc?.work_items?.filter(w=>!issueQuery||(`${w.title} ${w.description} ${w.source_ref?.id??""}`).toLowerCase().includes(issueQuery.toLowerCase())).length ? cc.work_items.filter(w=>!issueQuery||(`${w.title} ${w.description} ${w.source_ref?.id??""}`).toLowerCase().includes(issueQuery.toLowerCase())).map(workItemRow) : h("div", { style: { fontSize: 12, color: T.fg3 } }, "尚无已迁移或新建的 LAEP 工单。")));
			else if (view === "runs") viewEl = runsView();
			else if (view === "analytics") viewEl = analyticsView();
			else if (view === "knowledge") viewEl = knowledgeView();
			else if (view === "logs") viewEl = logsView();
			else if (view === "settings") viewEl = settingsView();
			else if (view === "workflows") viewEl = workflowView();
			else if (view === "review") viewEl = h("div", null,
				h(Card, { title: "Patch Review Workbench" + (cc?.patchsets?.length ? `（${cc.patchsets.length}）` : "") },
					cc?.patchsets?.length ? cc.patchsets.map(patchCard)
						: h("div", { style: { color: T.fg3, fontSize: 12, padding: "8px 0" } }, "暂无 PatchSet。issue-fix 工作流的实施任务完成后会自动登记。")));
			else if (view === "schedules") viewEl = scheduleView();
			else if (view === "gitlab") viewEl = gitlabView();
			else if (view === "sessions") viewEl = sessionsView();
			else if (view === "team") viewEl = h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1fr 1fr", gap: 12 } },
				h(Card, { title: "工作流目录" }, wfs.map(w2 => h("div", { key: w2.id + "@" + w2.version, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "8px 0" } },
					h("b", { style: { fontSize: 13 } }, w2.name), h("span", { style: { ...mono, fontSize: 11, color: T.fg3 } }, `  ${w2.id}@v${w2.version}`),
					h("div", { style: { fontSize: 12, color: T.fg3, marginTop: 2 } }, w2.description),
					h("div", { style: { display: "flex", gap: 4, marginTop: 5, flexWrap: "wrap" } }, (w2.tasks ?? []).map(t => h("span", { key: t.id, style: { ...mono, fontSize: 10, color: T.fg2, background: T.layer2, borderRadius: 6, padding: "2px 6px" } }, t.id + "·" + (t.role ?? ""))))))),
				h(Card, { title: "团队角色" }, roles.map(r => h("div", { key: r.id, style: { borderTop: `1px solid ${T.borderSoft}`, padding: "8px 0" } },
					h("b", { style: { fontSize: 13 } }, r.name), h("span", { style: { ...mono, fontSize: 11, color: T.fg3 } }, `  ${r.id}`),
					h("div", { style: { fontSize: 12, color: T.fg3, marginTop: 2 } }, r.mission),
					r.forbidden?.length > 0 && h("div", { style: { fontSize: 11, color: T.fg3, marginTop: 3 } }, "禁止：" + r.forbidden.join(" / "))))));

			return h("div", { style: { display: "flex", flexDirection: "column", height: "100%", color: T.fg } },
				h("div", { key: "head", style: { display: "flex", alignItems: "center", gap: 10, padding: "8px 14px", borderBottom: `1px solid ${T.borderSoft}`, flexWrap: "wrap" } },
					h("b", { style: { fontSize: 13 } }, "LAEP 平台"),
					waitingRuns > 0 && h("span", { title: "有工单等待人工检查点", style: { display: "inline-flex", alignItems: "center", gap: 4, fontSize: 11, color: T.warn, cursor: "default", fontWeight: 600 } }, h(Dot, { color: T.warn, size: 6 }), `等待人工 ×${waitingRuns}`),
					cc && h("span", { style: { fontSize: 11, color: T.fg3 } }, `工单 ${cc.counts?.work_items ?? 0} · 运行 ${cc.counts?.runs ?? 0} · PatchSet ${cc.counts?.patchsets ?? 0}`),
					h("span", { style: { flex: 1 } }),
					h("div", { style: { display: "inline-flex", gap: 2 } }, tabs.map(([k, label]) => h("button", {
						key: k, onClick: () => setView(k),
						style: { border: "none", cursor: "pointer", fontSize: 12, padding: "4px 10px", borderRadius: 6, whiteSpace: "nowrap",
							background: view === k ? T.layer2 : "transparent", color: view === k ? T.fg : T.fg2, fontWeight: view === k ? 600 : 400 },
					}, label))),
					h(PrimButton, { variant: "primary", onClick: () => setCreating(true) }, "＋ 新建工单"),
					h("button", { onClick: () => refresh(), title: "手动刷新（每 20s 自动刷新）", disabled: busy != null,
						style: { border: "none", background: "transparent", color: T.fg2, cursor: busy != null ? "default" : "pointer", width: 26, height: 26, borderRadius: 7, fontSize: 13, opacity: busy != null ? .5 : 1 } }, busy === "refresh" ? "…" : "⟳"),
					error && h("span", { style: { color: T.err, fontSize: 11, flexBasis: "100%" } }, "API 加载失败：" + error),
				),
				h("div", { key: "body", style: { flex: "1 1 auto", minHeight: 0, overflowY: "auto", padding: "10px 14px 16px", boxSizing: "border-box" } },
					viewEl,
					toast && h("div", { style: { position: "sticky", bottom: 8, alignSelf: "center", background: T.layer2, color: T.fg, fontSize: 12, borderRadius: 8, padding: "8px 16px", maxWidth: "92%", whiteSpace: "pre-wrap", border: `1px solid ${T.border}` } }, toast),
				),
				createModal(),
			);
		}

		// ---------------------------------------------------------------- entry

		// Mount as a global main-area panel of the host shell (the same seam the
		// host's own 自动化任务/schedule page uses): one icon row in the left rail
		// (order 11 = directly under the schedule panel) + a "main" slot entry keyed
		// by the panel id. ctx.layout.selectPanel(id) swaps the center column to us.
		const PANEL_ID = "llvm-laep";
		const inject = ["slots"];

		function LaepRailIcon(props) {
			const size = props?.size ?? 18;
			// Platform glyph: stacked boards (work items / runs / patchsets).
			return h("svg", {
				viewBox: "0 0 20 20", width: size, height: size, "aria-hidden": true,
				fill: "none", stroke: "currentColor", strokeWidth: 1.5,
				strokeLinecap: "round", strokeLinejoin: "round",
			}, [
				h("rect", { key: 1, x: 2.5, y: 2.5, width: 15, height: 5, rx: 1.2 }),
				h("rect", { key: 2, x: 2.5, y: 11.5, width: 9.5, height: 5, rx: 1.2 }),
				h("path", { key: 3, d: "M14.8 12.6v3.2M13.2 14.2h3.2" }),
			]);
		}

		let HOST_CTX = null;
		function apply(ctx) {
			HOST_CTX = ctx;
			ctx.effect(() => {
				try {
					ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
						name: "sidebar.panellist",
						id: PANEL_ID,
						order: 11, // schedule (自动化任务) is 10 → we sit right below it
						label: "LAEP 平台",
					}, LaepRailIcon));
					ctx.slots.inject("main", () => ctx.slots.register({
						name: "main",
						key: PANEL_ID,
					}, (props) => h(App, { initialView: props?.initialView, initialSelect: props?.initialSelect })));
				} catch (err) {
					console.warn("llvm-issue-workflow: LAEP panel registration failed:", err);
				}
			}, "llvm-laep: main panel");
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	},
});
