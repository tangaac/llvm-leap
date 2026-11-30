// Client half of dsh-llvm-issue-workflow: LAEP (LLVM AI Engineering Platform)
// panel for the DSH host shell. Hand-rolled in the DSH client module-loader
// format (the same shape tsdown emits), so this package needs no frontend
// build chain. JSX is unavailable here — React is used via createElement (h).
//
// v0.2.0 (2026-11-30): the old llvm-pipeline dashboard (总览/救援/车间/配置)
// was retired together with the pipeline's UI-only state; this panel covers
// the LAEP control plane instead — work items, workflow runs, patch review
// workbench, roles. The automation pipeline itself keeps running headless
// (scheduled ticks + /llvm-pipeline/api/* stay up for the webhook).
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
		function PrimButton({ variant = "outline", busy = false, disabled, onClick, title, children, style }) {
			if (PRIM) return h(PRIM.Button, { variant, size: "sm", disabled: disabled || !!busy, onClick, title, style }, busy ? "…" : children);
			return h("button", { onClick, disabled: disabled || !!busy, title, style: { ...btnBase(variant), ...(style || {}) } }, busy ? "…" : children);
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
			const [view, setView] = useState("dash"); // dash | review | team
			const [cc, setCc] = useState(null);       // command-center payload
			const [wfs, setWfs] = useState([]);
			const [roles, setRoles] = useState([]);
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
					const [d, w, r] = await Promise.all([api("command-center"), api("workflows"), api("roles")]);
					setCc(d); setWfs(w); setRoles(r); setError("");
				} catch (e) { setError(String(e.message ?? e)); }
				finally { if (!quiet) setBusy(null); }
			}, []);

			useEffect(() => { refresh(); const t = setInterval(() => refresh(true), 20000); return () => clearInterval(t); }, [refresh]);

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

			const tabs = [["dash", "总览"], ["review", "评审台"], ["team", "团队"]];
			let viewEl = null;
			if (!cc && !error) viewEl = h("div", { style: { color: T.fg3, padding: 20 } }, "加载中…");
			else if (view === "dash") viewEl = h("div", null,
				statsRow(),
				h("div", { style: { display: "grid", gridTemplateColumns: narrow ? "1fr" : "1.2fr 1fr", gap: 12, marginTop: 12 } },
					h(Card, { title: "工作流运行" + (cc?.runs?.length ? `（${cc.runs.length}）` : "") },
						cc?.runs?.length ? cc.runs.map(runRow) : h("div", { style: { color: T.fg3, fontSize: 12, padding: "8px 0" } }, "暂无运行。左侧「新建工单」创建并启动。")),
					h(Card, { title: "工程工单" + (cc?.work_items?.length ? `（${cc.work_items.length}）` : "") },
						cc?.work_items?.length ? cc.work_items.map(workItemRow) : h("div", { style: { color: T.fg3, fontSize: 12, padding: "8px 0" } }, "还没有工单。"))));
			else if (view === "review") viewEl = h("div", null,
				h(Card, { title: "Patch Review Workbench" + (cc?.patchsets?.length ? `（${cc.patchsets.length}）` : "") },
					cc?.patchsets?.length ? cc.patchsets.map(patchCard)
						: h("div", { style: { color: T.fg3, fontSize: 12, padding: "8px 0" } }, "暂无 PatchSet。issue-fix 工作流的实施任务完成后会自动登记。")));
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
