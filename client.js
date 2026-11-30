// Client half of dsh-llvm-issue-workflow: pipeline dashboard tab for dsh-better-sidebar.
// Hand-rolled in the DSH client module-loader format (the same shape tsdown emits),
// so this package needs no frontend build chain. JSX is unavailable here — React is
// used via createElement (`h`).
//
// Data path (agreed 2026-11-24 design): the browser cannot call ctx.tools, so every
// read goes to the plugin's own host routes (/llvm-pipeline/api/*), which delegate to
// the same pipeline/ modules the llvm_pipeline_* tools use.
//
// UI v3 (2026-11-24 polish): all presentation rides the host dsw alias tokens
// (--dsw-alias-*) so the panel adapts to the app's light/dark theme instead of
// hardcoding dark-mode colors. Status color only marks things that need action;
// numbers/branches/paths use the mono font; the cockpit stays quiet.
window.__ModuleLoader__.load({
	id: "dsh-llvm-issue-workflow",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

		const React = require("react");
		const h = React.createElement;
		const { useState, useEffect, useRef, useCallback } = React;

		// Native host primitives (dsh-client-ui-primitives): the same MenuSurface /
		// Input / Button components the app itself renders. Loaded through the client
		// module require; absent (older host) → hand-rolled controls stay as fallback.
		let PRIM = null;
		try { PRIM = require("@deepseek-ai/dsh-client-ui-primitives"); } catch { PRIM = null; }
		let PORTAL = null;
		try { PORTAL = require("react-dom").createPortal; } catch { PORTAL = null; }
		if (!PORTAL) PORTAL = (node) => node; // no react-dom seam: render inline
		const ICON = name => (PRIM && PRIM[name]) ? h(PRIM[name], { size: 14 }) : null;

		// Native control wrappers: primitives when present, hand-rolled otherwise.
		function PrimInput({ icon, ...rest }) {
			return PRIM ? h(PRIM.Input, { icon, ...rest }) : h("input", { className: "__lpi-in", style: inputStyle, ...rest });
		}
		function PrimButton({ variant = "outline", icon, busy = false, disabled, onClick, title, children, style }) {
			if (PRIM) return h(PRIM.Button, { variant, size: "sm", icon, disabled: disabled || !!busy, onClick, title, style }, busy || children);
			return h(Btn, { kind: variant === "primary" ? "primary" : "ghost", busy, disabled, onClick, title, style }, children);
		}

		// ---------------------------------------------------------------- utilities

		// The client-side Cordis context (set in apply()). It owns the DSH
		// navigation services: uiWorkspace.openSession() is how a deep link
		// into a role session is performed (design-v4 C3「进」).
		let HOST_CTX = null;

		// Open one role session in the DSH workspace. A child session is
		// addressed through its direct parent (the tick session) with the
		// subagent mode it was created in; if the client does not know that
		// address, fall back to the plain session id.
		function openRoleSession(meta, onToast) {
			const ctx = HOST_CTX;
			const ws = ctx?.get?.("uiWorkspace");
			if (!ws) { onToast?.("当前客户端没有导航服务，无法跳转会话"); return false; }
			// The client's own catalog knows the durable address best — prefer it
			// over the one the host computed for us.
			let target = meta?.target ?? meta?.id;
			try {
				const addr = ctx?.get?.("sessions")?.subagentAddress?.(meta?.id);
				if (addr) target = addr;
			} catch { /* the client does not know this session */ }
			try {
				ws.openSession(target);
				onToast?.(`已打开会话 ${meta?.id ?? ""}`);
				return true;
			} catch (err) {
				try {
					ws.openSession(meta?.id);
					onToast?.(`已打开会话 ${meta?.id ?? ""}`);
					return true;
				} catch (err2) {
					onToast?.("打开会话失败：" + String(err2?.message ?? err2));
					return false;
				}
			}
		}

		// Prefix-safe base (reverse-proxy directory proof), same idea as
		// dsh-better-sidebar's hostRouteUrl: resolve RELATIVE against the page base.
		function directoryBase() {
			const url = new URL(document.baseURI || "http://dsh.internal/", "http://dsh.internal/");
			url.search = "";
			url.hash = "";
			if (!url.pathname.endsWith("/")) url.pathname += "/";
			return url;
		}

		// Clipboard write with a legacy fallback: navigator.clipboard only exists in
			// secure contexts (HTTPS / localhost). The panel is served over plain HTTP on a
			// LAN IP, so the async API is simply undefined there — the old silent-?. pattern
			// made copy buttons do nothing while still toasting success. Returns whether a
			// method actually accepted the text, so the caller can toast honestly.
			async function copyToClipboard(text) {
				try {
					if (navigator.clipboard && window.isSecureContext) {
						await navigator.clipboard.writeText(String(text ?? ""));
						return true;
					}
				} catch { /* fall through to the legacy path */ }
				try {
					const ta = document.createElement("textarea");
					ta.value = String(text ?? "");
					ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none";
					document.body.appendChild(ta);
					ta.focus(); ta.select();
					const ok = document.execCommand("copy");
					document.body.removeChild(ta);
					return ok;
				} catch { return false; }
			}

		async function api(method, body) {
			const res = await fetch(new URL("llvm-pipeline/api/" + method, directoryBase()), {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(body ?? {}),
			});
			let payload;
			try { payload = await res.json(); } catch { payload = { error: `HTTP ${res.status}` }; }
			if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
			return payload;
		}

		// Track the panel width: the sidebar can be dragged narrow, and below ~540px
		// the cockpit collapses to a single pane (list <-> detail).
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

		// ---------------------------------------------------------------- tokens
		// Host dsw alias tokens first, standalone fallbacks second: the plugin must
		// survive being rendered outside the themed shell without going unreadable.

		const T = {
			font: "var(--dsw-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif)",
			mono: "var(--dsw-font-mono, ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace)",
			fg: "var(--dsw-alias-label-primary, #e7e9ee)",
			fg2: "var(--dsw-alias-label-secondary, #9aa2ad)",
			fg3: "var(--dsw-alias-label-tertiary, #7a818c)",
			link: "var(--dsw-alias-link, #7aaaff)",
			border: "var(--dsw-alias-border-l2, rgba(128,128,128,.22))",
			borderSoft: "var(--dsw-alias-border-l1, rgba(128,128,128,.13))",
			layer1: "var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))",
			layer2: "var(--dsw-alias-bg-layer-2, rgba(128,128,128,.14))",
			hover: "var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))",
			hoverAccent: "var(--dsw-alias-interactive-bg-hover-accent, rgba(88,130,255,.16))",
			accent: "var(--dsw-alias-state-business-primary, #6f9dff)",
			ok: "var(--dsw-alias-state-success-primary, #3bd584)",
			ext: "var(--dsw-alias-state-info-primary, #7a9cc4)",
			warn: "var(--dsw-alias-state-warn-primary, #f7ad31)",
			err: "var(--dsw-alias-state-error-primary, #f25a5a)",
			violet: "var(--dsw-alias-state-done-primary, #a78bfa)",
			brand: "var(--dsw-alias-button-primary-fill, #202126)",
			brandFg: "var(--dsw-alias-label-primary-foreground, #ffffff)",
			brandHover: "var(--dsw-alias-button-primary-hover, #3e3f45)",
			bg: "var(--dsw-alias-bg-module-platform, transparent)",
			toastBg: "var(--dsw-alias-toast-bg, #33343a)",
			toastFg: "var(--dsw-alias-toast-label, #ffffff)",
		};

		// Scoped style tag: hover transitions, skeleton pulse, toast slide-in.
		const styleText = `
.__lpi * { box-sizing: border-box; scrollbar-width: thin; scrollbar-color: var(--dsw-alias-scrollbar-bg-l2, rgba(128,128,128,.35)) transparent; }
.__lpi input.__lpi-in:focus { border-color: ${T.accent} !important; outline: none; }
.__lpi button { font-family: inherit; }
.__lpi button.__lpi-b { transition: background .15s ease, border-color .15s ease, color .15s ease; }
.__lpi button.__lpi-b:hover:not(:disabled) { filter: brightness(1.06); }
.__lpi button.__lpi-b:disabled { opacity: .55; cursor: default; }
.__lpi a.__lpi-a:hover, .__lpi .__lpi-linkish:hover { text-decoration: underline; }
.__lpi .__lpi-row { transition: background .15s ease; }
.__lpi .__lpi-row:hover { background: ${T.hover}; }
.__lpi .__lpi-skel { border-radius: 4px; background: linear-gradient(90deg, ${T.layer1} 25%, ${T.layer2} 45%, ${T.layer1} 65%); background-size: 200% 100%; animation: __lpi_skel 1.2s linear infinite; }
@keyframes __lpi_skel { from { background-position: 200% 0; } to { background-position: -200% 0; } }
.__lpi .__lpi-toast { animation: __lpi_toast .22s ease-out; }
@keyframes __lpi_toast { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.__lpi .__lpi-card { border: .5px solid var(--dsw-alias-settings-card-stroke, ${T.border}); background: var(--dsw-alias-settings-card-fill, color-mix(in srgb, ${T.layer1} 45%, transparent)); border-radius: var(--dsw-radius-xl, 14px); padding: 12px 14px; }
.__lpi .__lpi-select { display: inline-flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 10px; border: .5px solid var(--dsw-alias-border-l4, ${T.border}); border-radius: var(--dsw-radius-md, 8px); background: var(--dsw-alias-bg-layer-1, transparent); color: var(--dsw-alias-label-primary, ${T.fg}); font: inherit; font-size: 12.5px; cursor: pointer; text-align: left; transition: border-color .15s ease; }
.__lpi .__lpi-select:hover { border-color: var(--dsw-alias-border-l3); }
.__lpi .__lpi-select:focus-visible { border-color: var(--dsw-alias-state-business-primary); outline: none; }
.__lpi .__lpi-select .chev { display: inline-flex; margin-left: auto; transition: transform .15s ease; color: var(--dsw-alias-label-tertiary, ${T.fg3}); }
.__lpi .__lpi-select .chev.open { transform: rotate(180deg); }
.__lpi .__lpi-select .sel-provider { color: var(--dsw-alias-label-tertiary, ${T.fg3}); }
.__lpi .__lpi-select .sel-model { font-family: ${T.mono}; }
.__lpi .__lpi-menu-search { position: sticky; top: 0; z-index: 1; padding: 8px 8px 6px; background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, transparent)); border-bottom: .5px solid var(--dsw-alias-border-l2, ${T.borderSoft}); }
.__lpi .__lpi-menu-search .dp_Input_wrap { flex: 1 1 auto; width: 100%; }
.__lpi .dp_Input_wrap { width: 100%; }
.__lpi .dp_Input_wrap .dp_Input_input { width: 100%; }
.__lpi .dp_Menu_itemLabel { display: inline-flex; flex-wrap: nowrap; align-items: center; min-width: 0; flex: 1; text-align: left; }
.__lpi .__lpi-menu-foot { padding: 6px 8px 8px; border-top: .5px solid var(--dsw-alias-border-l2, ${T.borderSoft}); display: flex; flex-direction: column; gap: 6px; }
.__lpi .__lpi-model-cell { display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1; }
.__lpi .__lpi-model-name { display: block; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.__lpi .__lpi-model-id { display: block; font-family: ${T.mono}; font-size: 10.5px; color: var(--dsw-alias-label-tertiary, ${T.fg3}); }
.__lpi .__lpi-model-check { display: inline-flex; align-self: center; margin-left: auto; padding-left: 10px; color: ${T.accent}; }
.__lpi .__lpi-menu-empty { padding: 14px 10px; font-size: 12px; color: var(--dsw-alias-label-tertiary, ${T.fg3}); text-align: center; }
.__lpi .__lpi-adv-content { margin: 8px 4px 4px; padding: 12px 14px; border: .5px solid var(--dsw-alias-settings-card-stroke, ${T.border}); border-radius: var(--dsw-radius-lg, 10px); background: var(--dsw-alias-settings-card-fill, color-mix(in srgb, ${T.layer1} 30%, transparent)); }
.__lpi .__lpi-md { font-size: 12.5px; line-height: 1.7; color: ${T.fg2}; }
.__lpi .__lpi-md h1, .__lpi .__lpi-md h2, .__lpi .__lpi-md h3 { color: ${T.fg}; margin: 14px 0 6px; line-height: 1.45; }
.__lpi .__lpi-md h1 { font-size: 16px; padding-bottom: 6px; border-bottom: 1px solid ${T.borderSoft}; margin-top: 4px; }
.__lpi .__lpi-md h2 { font-size: 13.5px; }
.__lpi .__lpi-md h3 { font-size: 12.5px; color: ${T.fg2}; }
.__lpi .__lpi-md p { margin: 6px 0; }
.__lpi .__lpi-md li { margin: 3px 0 3px 18px; }
.__lpi .__lpi-md code { font-family: ${T.mono}; font-size: 11px; background: ${T.layer2}; border-radius: 4px; padding: 1px 5px; }
.__lpi .__lpi-md pre { background: ${T.layer1}; border: .5px solid ${T.borderSoft}; border-radius: 8px; padding: 9px 12px; overflow-x: auto; margin: 8px 0; }
.__lpi .__lpi-md pre code { background: none; padding: 0; font-size: 11px; line-height: 1.6; }
.__lpi .__lpi-md blockquote { border-left: 3px solid ${T.border}; padding-left: 10px; color: ${T.fg3}; margin: 8px 0; }
.__lpi .__lpi-md a { color: ${T.link}; text-decoration: none; }
.__lpi .__lpi-md a:hover { text-decoration: underline; }
.__lpi .__lpi-md table { border-collapse: collapse; margin: 8px 0; font-size: 11.5px; }
.__lpi .__lpi-md th, .__lpi .__lpi-md td { border: 1px solid ${T.border}; padding: 4px 10px; text-align: left; }
.__lpi .__lpi-md hr { border: none; border-top: 1px solid ${T.borderSoft}; margin: 12px 0; }
.__lpi .__lpi-chip { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; font-size: 11.5px; color: ${T.fg2}; padding: 4px 10px; border-radius: 999px; background: ${T.layer1}; border: 1px solid ${T.borderSoft}; transition: border-color .15s ease, color .15s ease; max-width: 100%; }
.__lpi .__lpi-chip:hover { color: ${T.fg}; border-color: ${T.fg3}; }
.__lpi .__lpi-chip .mono { font-family: ${T.mono}; font-size: 10.5px; color: ${T.fg3}; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.__lpi .__lpi-reader { flex: 0 0 0; overflow: hidden; border-left: 1px solid transparent; display: flex; flex-direction: column; min-height: 0; transition: flex-basis .22s ease, border-color .22s ease; }
.__lpi .__lpi-reader.open { flex: 0 0 46%; min-width: 0; border-left-color: ${T.borderSoft}; }
.__lpi .__lpi-reader-narrow { position: absolute; inset: 0; z-index: 5; background: var(--dsw-alias-bg-module-platform, var(--dsw-alias-bg-layer-1, transparent)); display: flex; flex-direction: column; }
`;

		// ---------------------------------------------------------------- stage model

		// UI v4 (2026-11-25 redesign): six presentation groups with Chinese narrative
		// labels — the internal stage vocabulary never reaches the screen. Groups:
		// need(需要你) / act(进行中) / ext(等外部) / done(已完成) / closed(已关闭) /
		// backlog(积压). Color only marks what needs action; the rest recede.
		const STAGES = {
			discovered:     { label: "待分诊",     color: T.fg3,    group: "backlog" },
			triaging:       { label: "分析中",     color: T.accent, group: "act" },
			fixing:         { label: "修复中",     color: T.accent, group: "act" },
			fix_failed:     { label: "修复受阻",   color: T.warn,   group: "act" },
			revising:       { label: "修订中",     color: T.accent, group: "act" },
			publishing:     { label: "发布中",     color: T.accent, group: "act" },
			needs_human:    { label: "需要你",     color: T.err,    group: "need" },
			pr_open:        { label: "等上游",     color: T.ext,    group: "ext" },
			ready_observe:  { label: "观察中",     color: T.ext,    group: "ext" },
			merged:         { label: "已合入",     color: T.ok,     group: "done" },
			superseded:     { label: "上游已解决", color: T.fg3,    group: "closed" },
			triage_error:   { label: "接单失败",   color: T.fg3,    group: "closed" },
			skipped:        { label: "已跳过",     color: T.fg3,    group: "closed" },
		};
		const stageMeta = s => STAGES[s] ?? { label: s, color: T.fg3, group: "backlog" };
		// Pipeline-flow order for the stage band segments (backlog last).
		const FLOW_ORDER = ["needs_human", "triaging", "fixing", "fix_failed", "revising", "publishing", "pr_open", "ready_observe", "merged", "triage_error", "skipped", "superseded", "discovered"];
		// Health-entry labels (L8) for the 系统问题 pills.
		const PROBLEM_LABELS = { github_api: "GitHub", gitlab_api: "GitLab", main_sync: "上游同步", mail: "邮件", effects_drain: "副作用队列", gitlab_webhook: "Webhook", review_watch: "审阅检查" };
		// Presentation groups: order, label, legend color.
		const GROUPS = [
			{ key: "need",    label: "需要你", color: T.err },
			{ key: "act",     label: "进行中", color: T.accent },
			{ key: "ext",     label: "等外部", color: T.ext },
			{ key: "done",    label: "已完成", color: T.ok },
			{ key: "closed",  label: "已关闭", color: T.fg3 },
			{ key: "backlog", label: "积压",   color: T.fg3 },
		];
		const groupMeta = k => GROUPS.find(g => g.key === k) ?? { key: k, label: k, color: T.fg3 };
		// Actionable-first order for the issue list (backlog collapses at the bottom).
		const LIST_ORDER = { need: 0, act: 1, ext: 2, done: 3, closed: 4, backlog: 5 };
		// Event types → Chinese verb phrases (事件时间线 without internal vocabulary).
		const EVENT_CN = {
			discovered: "发现工单，待接单判断", update: "状态更新",
			triage_started: "开始接单判断", triage_accepted: "接单：判定可修，开工作区",
			triage_skipped: "判定不受理，跳过", triage_error: "接单判断失败",
			retriage_queued: "重新排队，等待判断",
			fix_started: "修理工开工", fix_finished: "修复完成，送发布",
			fix_error: "修复出错", worktree_error: "工作区出错",
			auto_fix_exhausted: "自动修复耗尽，转人工",
			mr_created: "MR 已创建", mr_adopted: "认领既有 MR",
			mr_merged: "内部已合入", mr_closed_manually: "MR 被关闭，转人工",
			mr_create_failed: "MR 创建失败",
			revision_started: "开始修订", revision_pushed: "修订已推送",
			revision_noop: "修订无实质改动，转人工", revision_error: "修订出错",
			revision_agent_failed: "修订失败", revision_tests_failed: "修订未过测试",
			publish_observed: "发布完成，进入观察期", publish_zero_diff: "无改动可发布，转人工",
			rescue_requested: "登记救援请求", rescue_started: "救援复验开始",
			rescue_passed: "救援通过，送发布", rescue_failed: "救援未通过，转人工",
			superseded_issue_closed: "上游已关闭此 issue", superseded_duplicate_pr: "上游已有修复 PR",
			upstream_activity: "上游有新评论", review_nudge: "收到审阅意见提醒",
			supersede_pending: "正在关闭 MR（上游已解决）", auto_triage_exhausted: "接单判断重试耗尽，转人工",
		};
		const eventCn = t => EVENT_CN[t] ?? t;
		// planNext actions → Chinese phrases for the hero card.
		const ACTION_CN = {
			triage_issue: "接单分析", fix_issue: "修复", publish_pr: "创建 MR 发布",
			process_review: "处理审阅意见", resume_issue: "救援复验",
			drain_effects: "清空发布队列", idle: "空闲", paused: "已暂停",
			needs_human: "等待人工", configure_gitlab: "配置 GitLab", busy: "执行中",
		};

		// Long paths/branches: prefer breaking after "/" so words stay readable.
		function MonoPath({ text, style }) {
			const parts = String(text ?? "").split("");
			return h("span", { style: { fontFamily: T.mono, wordBreak: "normal", overflowWrap: "anywhere", ...style } },
				parts.map((ch, i) => ch === "/" ? [ch, h("wbr", { key: i })] : ch));
		}

		function Dot({ color, size = 7 }) {
			return h("span", { style: { display: "inline-block", width: size, height: size, borderRadius: "50%", background: color, flex: "0 0 auto" } });
		}

		function Badge({ stage }) {
			const m = stageMeta(stage);
			return h("span", {
				style: {
					display: "inline-flex", alignItems: "center", gap: 5, padding: "2px 9px", borderRadius: 999,
					fontSize: 11, fontWeight: 600, whiteSpace: "nowrap",
					color: m.color, background: `color-mix(in srgb, ${m.color} 12%, transparent)`,
					border: `1px solid color-mix(in srgb, ${m.color} 32%, transparent)`,
				},
			}, m.label);
		}

		// 最近状态（status.js 派生，服务端单一直相源）：kind → 点色。语义与徽章互补：
		// 徽章＝工单在等什么（稳定），状态行＝最近发生了什么（易变）。
		const KIND_COLOR = { ok: T.ok, err: T.err, act: T.accent, wait: T.ext, info: T.fg3 };
		function StatusLine({ status, fallback, time, style }) {
			const color = KIND_COLOR[status?.kind] ?? T.fg3;
			const what = status?.what ?? fallback ?? "—";
			return h("span", {
				title: status?.detail || what,
				style: { display: "inline-flex", alignItems: "center", gap: 5, minWidth: 0, color: status?.stale ? T.warn : T.fg3, ...style },
			},
				h(Dot, { color, size: 6 }),
				h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 } },
					status?.stale ? what + "（上次中断，待恢复）" : what),
			);
		}

		// Triage coordinates (dsbot-lessons §1.1, v4): P badge for list rows + the
		// full type/priority/area/skip line for the detail head. Colors: P0 err,
		// P1 warn, P2 ext, P3 fg3 — attention is the scarce resource, only P0/P1
		// get action colors.
		const P_COLOR = { P0: () => T.err, P1: () => T.warn, P2: () => T.ext, P3: () => T.fg3 };
		const SKIP_CN = {
			not_loongarch: "非 LoongArch", feature_or_rfc: "功能请求/RFC", no_reproduction: "缺复现证据",
			already_fixed: "已有修复", duplicate: "重复单", needs_maintainer: "待维护者定夺",
			beyond_automation: "超出自动化", uncertain: "证据不足，留待复看",
		};
		function PBadge({ priority }) {
			const p = String(priority || "");
			if (!P_COLOR[p]) return null;
			const color = P_COLOR[p]();
			return h("span", {
				style: {
					fontFamily: T.mono, fontSize: 10, fontWeight: 700, flex: "0 0 auto",
					padding: "1px 6px", borderRadius: 999, whiteSpace: "nowrap",
					color, background: `color-mix(in srgb, ${color} 12%, transparent)`,
					border: `1px solid color-mix(in srgb, ${color} 32%, transparent)`,
				},
			}, p);
		}
		function TriCoordsLine({ coords }) {
			if (!coords) return null;
			const bits = [];
			if (coords.type) bits.push(coords.type);
			if (coords.priority) bits.push(coords.priority);
			if (coords.area) bits.push("area/" + coords.area);
			if (coords.skip_reason && coords.skip_reason !== "none") bits.push(SKIP_CN[coords.skip_reason] ?? coords.skip_reason);
			if (coords.duplicate_of) bits.push("主单 #" + coords.duplicate_of);
			if (coords.fixed_by) bits.push("修复于 " + coords.fixed_by);
			if (!bits.length) return null;
			return h("span", { style: { fontSize: 11, color: T.fg3, fontFamily: T.mono } }, bits.join(" · "));
		}

		function SectionTitle({ children }) {
			return h("div", { style: { fontSize: 12, fontWeight: 600, color: T.fg2, letterSpacing: ".02em", marginBottom: 6 } }, children);
		}

		// ---------------------------------------------------------------- primitives

		function Btn({ kind = "ghost", busy = false, disabled, style, title, onClick, children }) {
			const base = {
				padding: "4px 12px", borderRadius: 7, fontSize: 12, cursor: "pointer", lineHeight: 1.5,
				border: "1px solid transparent",
			};
			const look = kind === "primary"
				? { ...base, background: T.brand, color: T.brandFg, fontWeight: 600 }
				: { ...base, background: "transparent", color: T.fg2, border: `1px solid ${T.border}` };
			return h("button", {
				className: "__lpi-b",
				style: { ...look, ...style },
				disabled: disabled || busy ? true : undefined,
				title, onClick,
			}, busy || children);
		}

		function EmptyState({ glyph, children, style }) {
			return h("div", { style: { display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6, padding: 32, color: T.fg3, fontSize: 12, flex: 1, minHeight: 120, ...style } },
				glyph && h("div", { style: { fontSize: 22, opacity: .6 } }, glyph),
				h("div", null, children),
			);
		}

		function Skel({ n = 3 }) {
			return h("div", { style: { display: "flex", flexDirection: "column", gap: 8, padding: "4px 0" } },
				Array.from({ length: n }, (_, i) => h("div", { key: i, className: "__lpi-skel", style: { height: 10, width: `${88 - i * 18}%` } })),
			);
		}

		function MonoBlock({ children, maxHeight = 260, style }) {
			return h("pre", {
				style: {
					margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word", fontSize: 11, lineHeight: 1.55,
					color: T.fg2, background: T.layer1, borderRadius: 7, padding: "8px 10px",
					maxHeight, overflowY: "auto", fontFamily: T.mono, ...style,
				},
			}, children);
		}

		// ---------------------------------------------------------------- dashboard

		function IssueRow({ issue, selected, onSelect }) {
			const m = stageMeta(issue.stage);
			return h("div", {
				className: "__lpi-row",
				onClick: () => onSelect(issue.number),
				title: (issue.title ?? "") + (issue.last_error ? `\n卡点：${issue.last_error}` : ""),
				style: {
					padding: "6px 9px", borderRadius: 8, cursor: "pointer", flexShrink: 0, minWidth: 0,
					background: selected ? T.layer2 : "transparent",
					display: "flex", flexDirection: "column", gap: 2,
				},
			},
				h("div", { style: { display: "flex", alignItems: "center", gap: 6, minWidth: 0 } },
					h("span", { style: { fontFamily: T.mono, fontSize: 11, color: T.fg3, flex: "0 0 auto" } }, `#${issue.number}`),
					h(Badge, { stage: issue.stage }),
					h(PBadge, { priority: issue.triage_coords?.priority }),
					h("span", { style: { flex: 1, minWidth: 0, fontSize: 12.5, color: T.fg, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontWeight: m.group === "need" || m.group === "act" ? 600 : 400 } },
						String(issue.title ?? "").replace(/`([^`]*)`/g, "$1") || "(无标题)"),
				),
				h("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 10.5, color: T.fg3, minWidth: 0 } },
					issue.last_error
						? h("span", { style: { color: T.err, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 } }, `⛔ ${String(issue.last_error).slice(0, 60)}`)
						: issue.triage_verdict === "reject"
							? h("span", null, "判定不受理")
							: h("span", null, `修复 ${issue.fix_rounds ?? 0} 轮`),
					h("span", { style: { marginLeft: "auto", flex: "0 0 auto" } }, relTime(issue.updated_at)),
				),
			);
		}

		function eventTypeColor(type) {
			const t = String(type || "");
			if (/needs_human|exhausted|noop|rescue_failed|mr_closed/.test(t)) return T.err;
			if (/fail|error|dead|superseded/.test(t)) return T.err;
			if (/mr_|publish|revision/.test(t)) return T.ext;
			if (/passed|merged|done|skip|observed/.test(t)) return T.ok;
			if (/fix|triage|rescue_started|requested|discovered|update/.test(t)) return T.accent;
			return T.fg3;
		}

		// 事件时间线：中文动词短语开头（UI v4 文案原则），rationale 只留两行。
		function EventList({ events, limit = 8 }) {
			if (!events?.length) return h("div", { style: { color: T.fg3, fontSize: 12 } }, "尚无动态");
			return h("div", { style: { display: "flex", flexDirection: "column", gap: 2 } },
				events.slice(0, limit).map((e, i) => h("div", {
					key: i,
					style: { display: "flex", gap: 9, padding: "3px 0", alignItems: "baseline", minWidth: 0 },
					title: eventCn(e.type) + (e.rationale ? `\n${e.rationale}` : ""),
				},
					h("span", { style: { fontFamily: T.mono, fontSize: 10.5, color: T.fg3, flex: "0 0 auto" } },
						new Date(e.at).toLocaleTimeString("zh-CN", { hour12: false, hour: "2-digit", minute: "2-digit" })),
					h(Dot, { color: eventTypeColor(e.type), size: 6 }),
					h("span", { style: { fontSize: 12, color: T.fg2, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
						h("b", { style: { color: T.fg, fontWeight: 600 } }, eventCn(e.type)),
						e.rationale ? ` — ${String(e.rationale).slice(0, 60)}` : ""),
				)));
		}

		// 产物/入口 chip：中文主名 + mono 副名（UI v4 命名法）。
		function Chip({ onClick, title, main, sub, style }) {
			return h("span", {
				className: onClick ? "__lpi-chip" : undefined,
				onClick, title,
				style: { ...(!onClick ? { cursor: "default", background: T.layer1, border: `1px solid ${T.borderSoft}`, borderRadius: 999, padding: "4px 10px", fontSize: 11.5, display: "inline-flex", alignItems: "center", gap: 5, maxWidth: "100%", overflow: "hidden" } : null), ...style },
			},
				h("span", { style: { flex: "0 0 auto" } }, main),
				sub != null && h("span", { className: "mono" }, sub),
			);
		}

		// ---------------------------------------------------------------- mini markdown
		// UI v4 content reader: render the artifact subset that actually appears in
		// this pipeline's files — fenced code, headings, lists, quotes, tables are
		// left as text. React elements only: never dangerouslySetInnerHTML.
		function mdInline(text, keyBase) {
			// split on `code`, **bold**, [label](url) — build React nodes.
			const out = [];
			let rest = String(text ?? ""), k = 0;
			const re = /(`[^`\n]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/;
			while (rest.length) {
				const m = rest.match(re);
				if (!m) { out.push(rest); break; }
				if (m.index > 0) out.push(rest.slice(0, m.index));
				const tok = m[0];
				if (tok.startsWith("`")) out.push(h("code", { key: `${keyBase}-${k++}` }, tok.slice(1, -1)));
				else if (tok.startsWith("**")) out.push(h("b", { key: `${keyBase}-${k++}` }, tok.slice(2, -2)));
				else {
					const lm = tok.match(/\[([^\]]+)\]\(([^)]+)\)/);
					out.push(h("a", { key: `${keyBase}-${k++}`, href: lm[2], target: "_blank", rel: "noreferrer" }, lm[1]));
				}
				rest = rest.slice(m.index + tok.length);
			}
			return out;
		}

		function MdView({ md }) {
			if (!md) return null;
			const lines = String(md).replace(/\r\n?/g, "\n").split("\n");
			const blocks = [];
			let i = 0, key = 0;
			while (i < lines.length) {
				const line = lines[i];
				if (/^```/.test(line)) { // fenced code
					const buf = [];
					i++;
					while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
					i++;
					blocks.push(h("pre", { key: key++ }, h("code", null, buf.join("\n"))));
					continue;
				}
				const hm = line.match(/^(#{1,4})\s+(.*)$/);
				if (hm) { blocks.push(h(`h${hm[1].length}`, { key: key++ }, mdInline(hm[2], `h${i}`))); i++; continue; }
				if (/^\s*([-*]|\d+\.)\s+/.test(line)) { // list run
					const items = [];
					while (i < lines.length && /^\s*([-*]|\d+\.)\s+/.test(lines[i])) {
						items.push(lines[i].replace(/^\s*([-*]|\d+\.)\s+/, ""));
						i++;
					}
					blocks.push(h("ul", { key: key++ }, items.map((it, j) => h("li", { key: j }, mdInline(it, `l${i}-${j}`)))));
					continue;
				}
				if (/^>\s?/.test(line)) { // quote run
					const buf = [];
					while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ""));
					blocks.push(h("blockquote", { key: key++ }, mdInline(buf.join(" "), `q${i}`)));
					continue;
				}
				if (/^(-{3,}|\*{3,})\s*$/.test(line)) { blocks.push(h("hr", { key: key++ })); i++; continue; }
				if (!line.trim()) { i++; continue; }
				// paragraph: consecutive plain lines
				const buf = [line];
				i++;
				while (i < lines.length && lines[i].trim() && !/^(```|#{1,4}\s|\s*([-*]|\d+\.)\s|>|-{3,}\s*$)/.test(lines[i])) buf.push(lines[i++]);
				blocks.push(h("p", { key: key++ }, mdInline(buf.join(" "), `p${i}`)));
			}
			return h("div", { className: "__lpi-md" }, blocks);
		}

		function Callout({ color, label, children }) {
			return h("div", {
				style: {
					borderLeft: `3px solid ${color}`, borderRadius: "4px 8px 8px 4px",
					background: `color-mix(in srgb, ${color} 5%, transparent)`,
					padding: "8px 10px", display: "flex", flexDirection: "column", gap: 4,
				},
			},
				label != null && h("div", { style: { fontSize: 11, fontWeight: 700, color } }, label),
				h("div", { style: { fontSize: 12, color: T.fg2, lineHeight: 1.55 } }, children),
			);
		}

		// 详情概要栏（UI v4）：只留判断所需的最小信息——徽章/标题/卡点/人工交接/
		// 产物 chips/最近动态。长文本（log/PR 材料/需求原文/会话）一律进阅读器。
		function Detail({ number, detail, error, onRescue, onToast, onOpenReader }) {
			if (error) return h(EmptyState, { glyph: "⚠" }, `加载失败：${error}`);
			if (!detail) return h("div", { style: { padding: "12px 4px" } }, h(Skel, { n: 4 }));
			const d = detail;
			const internal = d.source === "inbox" || d.source === "internal";
			const doRescue = async () => {
				if (!window.confirm(`确认 issue #${d.number} 已由人工修复完毕，送回质量门（重跑 lit + 独立审查）？`)) return;
				try {
					await api("resume", { number: d.number });
					onToast(`已登记救援请求 #${d.number}：下一次流水线 tick 将重跑质量门`);
					onRescue?.();
				} catch (e) { onToast("救援请求失败：" + e.message); }
			};
			const copy = (text, msg) => { copyToClipboard(text).then(ok => onToast?.(ok ? (msg ?? "已复制") : "复制失败，请手动选中复制")); };
			return [
				h("div", { key: "head" },
					h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
						h(Badge, { stage: d.stage }),
						h("span", { style: { fontFamily: T.mono, fontSize: 12, color: T.fg2 } }, `#${d.number}`),
						h("span", { style: { marginLeft: "auto", fontSize: 11, color: T.fg3 } }, relTime(d.updated_at)),
					),
					h("div", { style: { fontSize: 14, fontWeight: 700, lineHeight: 1.45, margin: "6px 0 3px", color: T.fg } }, String(d.title ?? "").replace(/`([^`]*)`/g, "$1") || "(无标题)"),
					h("div", { style: { fontSize: 11.5, color: T.fg3, display: "flex", flexWrap: "wrap", gap: "2px 10px", alignItems: "baseline" } },
						h("span", null, `修复 ${d.fix_rounds ?? 0} 轮 · 修订 ${d.revision_rounds ?? 0} 轮`),
						internal ? h("span", null, "内部需求单") : (d.url && h("a", { className: "__lpi-a", style: { color: T.link, textDecoration: "none" }, href: d.url, target: "_blank" }, "上游 issue ↗")),
						d.mr_url && h("a", { className: "__lpi-a", style: { color: T.link, textDecoration: "none" }, href: d.mr_url, target: "_blank" }, "GitLab MR ↗"),
					h(TriCoordsLine, { coords: d.triage_coords }),
					),
				),
				d.last_error && h("div", { key: "block", style: { marginTop: 10 } },
					h(Callout, { color: T.err, label: "卡点" }, String(d.last_error).slice(0, 400))),
				d.stage === "needs_human" && h("div", { key: "handoff", style: { marginTop: 10 } },
					h("div", { style: { borderRadius: 10, padding: "10px 12px", background: `color-mix(in srgb, ${T.warn} 8%, transparent)`, border: `1px solid color-mix(in srgb, ${T.warn} 30%, transparent)` } },
						h("div", { style: { fontSize: 11, fontWeight: 700, color: T.warn, marginBottom: 4 } }, "人工交接"),
						h("div", { style: { fontSize: 12, color: T.fg2, lineHeight: 1.6 } }, "机器已开好工作区，你修完送回即可；送回会重跑质量门（lit + 独立审查），不豁免。"),
						d.worktree?.dir && h("div", { style: { marginTop: 6 } },
							h(MonoPath, { text: `${d.worktree.dir}${d.worktree.branch ? ` · ${d.worktree.branch}` : ""}`, style: { fontSize: 11, color: T.fg2 } })),
						h("div", { style: { display: "flex", gap: 8, marginTop: 9 } },
							h(Btn, { kind: "primary", onClick: doRescue, style: { background: T.err, borderColor: T.err, color: "#fff", fontWeight: 600 } },
								d.resume_requested ? "已请求救援（待 tick 处理）" : "我修完了，送回质量门"),
							h(Btn, { onClick: () => onOpenReader?.("log") }, "看修复日志"),
						),
					),
				),
				h("div", { key: "artifacts", style: { marginTop: 14 } },
					h(SectionTitle, null, "产物"),
					h("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 } },
						h(Chip, { onClick: () => onOpenReader?.("card"), main: "📝 需求原文" }),
						d.triage_coords && h(Chip, { onClick: () => onOpenReader?.("digest"), main: "🔍 分诊摘要", sub: "digest.md", title: "分诊模型读过的证据快照：正文/评论摘录、引用 PR、上游状态（每次分诊重新生成）" }),
						d.worktree?.diff_stat && h(Chip, { main: "⎘ 改动 diff", sub: `${d.worktree.changed_files ?? "?"} 文件`, title: d.worktree.diff_stat }),
						h(Chip, { onClick: () => onOpenReader?.("log"), main: "📄 修复日志" }),
						(d.issue_files ?? []).includes("upstream-pr.md") && h(Chip, { onClick: () => onOpenReader?.("pr"), main: "📦 PR 材料", sub: "upstream-pr.md" }),
						d.worktree?.branch && h(Chip, { main: "🌿 分支", sub: d.worktree.branch, title: "点击复制分支名", onClick: () => copy(d.worktree.branch, "分支名已复制") }),
						d.worktree?.dir && h(Chip, { main: "📁 工作区", sub: "…" + String(d.worktree.dir).split("/").slice(-2).join("/"), title: d.worktree.dir + "（点击复制）", onClick: () => copy(d.worktree.dir, "路径已复制") }),
						(d.sessions ?? []).length > 0 && h(Chip, { onClick: () => onOpenReader?.("sessions"), main: "🗂 会话记录", sub: `×${d.sessions.length}`, title: "每次 agent 调用的输入、思考轨迹与结论（调试/复盘用）" }),
						(d.transcripts ?? []).length > 0 && h(Chip, { onClick: () => onOpenReader?.("sessions"), main: "🧠 原始事件", sub: `×${d.transcripts.length}`, title: "角色会话的原始事件流（思考 / 工具调用 / 工具结果）" }),
					),
				),
				// design-v4 C3: the role sessions of this issue. Each one is a real
				// DSH session — the button jumps straight into it.
				(d.role_sessions ?? []).length > 0 && h("div", { key: "rolesessions", style: { marginTop: 14 } },
					h(SectionTitle, null, "角色会话"),
					h("div", { style: { display: "flex", flexDirection: "column", gap: 6 } },
						d.role_sessions.map(s => h("div", {
							key: s.id,
							style: {
								display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap",
								border: `1px solid ${T.borderSoft}`, borderRadius: 9, padding: "7px 9px",
								background: T.layer1,
							},
						},
							h(Chip, { main: ROLE_GLYPH[s.role] ?? "🧵", sub: s.role ?? "?" }),
							h("span", { style: { fontSize: 12, color: T.fg, fontWeight: 600 } }, s.label || ROLE_NAME[s.role] || "角色会话"),
							h("span", { style: { fontSize: 11, color: T.fg3 } }, `第 ${s.round ?? 0} 轮 · ${s.events ?? 0} 事件`),
							h("span", { style: { fontSize: 11, color: T.fg3 } }, relTime(s.started_at)),
							h("span", {
								className: "mono", title: "会话 id（点击复制）",
								style: { fontSize: 10.5, color: T.fg3, cursor: "pointer", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 220 },
								onClick: () => copy(s.id, "会话 id 已复制"),
							}, s.id),
							h("span", { style: { marginLeft: "auto", display: "flex", gap: 6 } },
								h(Btn, { kind: "primary", onClick: () => openRoleSession(s, onToast), title: "在 DSH 工作区打开这个角色会话" }, "打开会话"),
								h(Btn, { onClick: () => onOpenReader?.("sessions") }, "看轨迹"),
							),
						)),
					),
				),
				h("div", { key: "events", style: { marginTop: 14 } },
					h(SectionTitle, null, "最近动态"),
					h(EventList, { events: d.events, limit: 8 }),
				),
			];
		}

		// 阶段带（UI v4）：比例条吃满整行 + 右侧图例（按六个中文组计数、点按过滤）。
		function Band({ stages, filter, setFilter }) {
			const nonzero = FLOW_ORDER.filter(st => (stages[st] ?? 0) > 0);
			const total = nonzero.reduce((a, st) => a + stages[st], 0);
			const counts = {};
			for (const st of nonzero) { const g = stageMeta(st).group; counts[g] = (counts[g] ?? 0) + stages[st]; }
			const segFilter = f => (filter === f ? "all" : f);
			return h("div", { style: { display: "flex", alignItems: "center", gap: 18, padding: "0 2px 10px", flex: "0 0 auto", minWidth: 0 } },
				h("div", {
					style: { flex: 1, minWidth: 0, display: "flex", height: 6, borderRadius: 4, overflow: "hidden", background: T.layer1 },
					title: "点击色块按阶段过滤；再点清除",
				},
					nonzero.map(st => {
						const m = stageMeta(st);
						const strong = m.group === "need" || m.group === "act";
						return h("div", {
							key: st, title: `${m.label} ${stages[st]}`,
							onClick: e => { e.stopPropagation(); setFilter(segFilter(st)); },
							style: {
								flexGrow: stages[st], flexBasis: 0, minWidth: 3, cursor: "pointer", background: m.color,
								opacity: filter === st ? 1 : filter !== "all" ? .3 : strong ? 1 : .55,
								transition: "opacity .15s ease",
							},
						});
					}),
				),
				h("div", { style: { flex: "0 0 auto", display: "flex", flexWrap: "wrap", gap: "2px 12px", fontSize: 11 } },
					h("span", {
						className: "__lpi-linkish", onClick: () => setFilter("all"), title: "显示全部",
						style: { cursor: "pointer", color: filter === "all" ? T.fg : T.fg2, fontWeight: filter === "all" ? 600 : 400 },
					}, `全部 ${total}`),
					GROUPS.filter(g => g.key !== "backlog" && (counts[g.key] ?? 0) > 0).map(g => {
						const on = filter === g.key;
						return h("span", {
							key: g.key, className: "__lpi-linkish", title: `按「${g.label}」过滤`,
							onClick: () => setFilter(segFilter(g.key)),
							style: { display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer", color: on ? T.fg : T.fg2, fontWeight: on ? 600 : 400, paddingBottom: 1, borderBottom: on ? `2px solid ${g.color}` : "2px solid transparent" },
						},
							h(Dot, { color: g.color, size: 6 }),
							`${g.label} ${counts[g.key] ?? 0}`);
					}),
				),
			);
		}

		// 主角卡（UI v4）：needs_human 存在时是红色「需要你」卡；否则是蓝色「流水线
		// 下一步」卡（主动作 = 推进一步）；空闲/暂停/缺配置各有安静的变体。每屏只有
		// 这一个主动作。
		function HeroCard({ needs, next, paused, onAdvance, onGoNeed, busy, onRetryDead }) {
			const wrap = color => ({
				display: "flex", alignItems: "center", gap: 14, flex: "0 0 auto",
				padding: "10px 14px", borderRadius: 10, minWidth: 0,
				background: `color-mix(in srgb, ${color} 9%, transparent)`,
				border: `1px solid color-mix(in srgb, ${color} 30%, transparent)`,
			});
			const kicker = color => ({ fontSize: 11, fontWeight: 700, color, letterSpacing: "1px" });
			const what = { fontSize: 14, fontWeight: 600, color: T.fg, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
			const why = { fontSize: 11.5, color: T.fg2, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" };
			const grow = { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 };

			if (needs.length > 0) {
				const n = needs[0];
				return h("div", { style: wrap(T.err) },
					h("div", { style: grow },
						h("div", { style: kicker(T.err) }, "需要你"),
						h("div", { style: what }, needs.length > 1 ? `${needs.length} 个工单需要人工处理` : `#${n.number} 需要人工处理`),
						h("div", { style: why }, n.last_error ? String(n.last_error).slice(0, 140) : "自动修复耗尽，已停止重试"),
					),
					needs.length > 1 && h(Btn, { onClick: () => onGoNeed("need") }, `全部 ${needs.length} ›`),
					h(Btn, { kind: "primary", busy: busy === "go" ? false : false, onClick: () => onGoNeed(n.number),
						style: { background: T.err, borderColor: T.err, color: "#fff", fontWeight: 600, flex: "0 0 auto" } }, "去处理"),
				);
			}
			if (paused) return h("div", { style: wrap(T.warn) },
				h("div", { style: grow },
					h("div", { style: kicker(T.warn) }, "流水线"),
					h("div", { style: what }, "已暂停：tick 空转，记录类操作不受影响"),
				),
			);
			const a = next?.action;
			if (a === "configure_gitlab") return h("div", { style: wrap(T.warn) },
				h("div", { style: grow },
					h("div", { style: kicker(T.warn) }, "流水线"),
					h("div", { style: what }, "缺少 GitLab token：MR 发布被阻塞"),
				),
				h(Btn, { kind: "primary", onClick: () => onGoNeed("config"), style: { flex: "0 0 auto" } }, "去配置"),
			);
			if (a === "idle" || !a) return h("div", { style: wrap(T.ok) },
				h("div", { style: grow },
					h("div", { style: kicker(T.ok) }, "流水线"),
					h("div", { style: what }, "空闲：没有待处理的工单"),
				),
			);
			// actionable: triage_issue / fix_issue / publish_pr / process_review /
			// resume_issue / drain_effects — the tick will do exactly one step.
			return h("div", { style: wrap(T.accent) },
				h("div", { style: grow },
					h("div", { style: kicker(T.accent) }, "流水线下一步"),
					h("div", { style: what }, `${ACTION_CN[a] ?? a}${next?.issue_number ? ` #${next.issue_number}` : ""}`),
					next?.reason && h("div", { style: why }, next.reason),
				),
				a === "drain_effects" && next?.reason?.includes("死信") && h(Btn, { onClick: onRetryDead, title: "把死信副作用重置为待处理" }, "重置死信"),
				h(Btn, { kind: "primary", busy: busy === "advance" ? "投递中…" : false, onClick: onAdvance,
					disabled: busy != null && busy !== "advance",
					title: "手动投递一次流水线 tick（消耗真实算力；暂停期间空转）",
					style: { flex: "0 0 auto" } }, "推进一步"),
			);
		}

		// 内容阅读器（UI v4 第三栏，痛点⑥⑦的落点）：md 渲染，五个 tab。
		const READER_TABS = [
			{ key: "log", label: "修复日志" },
			{ key: "digest", label: "分诊摘要" },
			{ key: "pr", label: "PR 材料" },
			{ key: "card", label: "需求原文" },
			{ key: "sessions", label: "会话记录" },
		];
		function Reader({ number, open, tab, setTab, onClose, narrow, sessions, transcripts, roleSessions, onToast }) {
			const [load, setLoad] = useState({ loading: false, title: "", md: null, error: null });
			const [sessionFile, setSessionFile] = useState(null);
			useEffect(() => { if (!open) setSessionFile(null); }, [open]);
			useEffect(() => {
				if (!open || number == null) return;
				if (tab === "sessions" && !sessionFile) { setLoad({ loading: false, title: "会话记录", md: null, error: null }); return; }
				let alive = true;
				setLoad(l => ({ ...l, loading: true, error: null }));
				const body = tab === "sessions" ? { number, kind: "session", file: sessionFile } : { number, kind: tab };
				api("reader", body)
					.then(d => { if (alive) setLoad({ loading: false, title: d.title, md: d.md, error: null }); })
					.catch(e => { if (alive) setLoad({ loading: false, title: "", md: null, error: String(e.message) }); });
				return () => { alive = false; };
			}, [number, open, tab, sessionFile]);
			if (!open) return null;
			const head = h("div", { style: {
				flex: "0 0 auto", display: "flex", alignItems: "center", gap: 8,
				padding: "8px 12px", borderBottom: `1px solid ${T.borderSoft}`, background: T.layer1, minWidth: 0,
			} },
				h("span", { style: { fontFamily: T.mono, fontSize: 11.5, color: T.fg2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 } },
					load.title || `#${number}`),
				h("div", { style: { display: "flex", gap: 4, marginLeft: "auto", flex: "0 0 auto" } },
					READER_TABS.map(t => h("button", {
						key: t.key, className: "__lpi-b",
						onClick: () => { setSessionFile(null); setTab(t.key); },
						title: t.label,
						style: {
							border: "none", cursor: "pointer", fontSize: 11, padding: "3px 9px", borderRadius: 999,
							background: tab === t.key ? T.layer2 : "transparent",
							color: tab === t.key ? T.fg : T.fg3, fontWeight: tab === t.key ? 600 : 400, whiteSpace: "nowrap",
						},
					}, t.label)),
					h("button", { className: "__lpi-b", onClick: onClose, title: "关闭阅读器",
						style: { border: "none", cursor: "pointer", fontSize: 11, padding: "3px 9px", borderRadius: 999, background: "transparent", color: T.fg3 } }, "✕"),
				),
			);
			const body = load.loading
				? h("div", { style: { padding: 12 } }, h(Skel, { n: 4 }))
				: load.error
					? h(EmptyState, { glyph: "⚠" }, `读取失败：${load.error}`)
					: tab === "sessions" && !sessionFile
						? h("div", { style: { padding: "8px 10px", display: "flex", flexDirection: "column", gap: 1 } },
							(sessions ?? []).length === 0 && (transcripts ?? []).length === 0
								? h("div", { style: { color: T.fg3, fontSize: 12, padding: 8 } }, "尚无会话记录：还没有跑过 agent 调用。")
								: null,
							(sessions ?? []).length > 0 && h("div", { style: { fontSize: 10.5, color: T.fg3, letterSpacing: "1px", padding: "6px 8px 2px" } }, "会话存档（含思考轨迹与结论）"),
							(sessions ?? []).slice(0, 24).map(f => {
								const id = f.replace(/\.md$/, "");
								const meta = (roleSessions ?? []).find(r => r.id === id);
								return h("div", {
									key: f, className: "__lpi-linkish",
									onClick: () => setSessionFile(f),
									style: { display: "flex", alignItems: "center", gap: 6, fontFamily: T.mono, fontSize: 11.5, color: T.fg2, cursor: "pointer", padding: "5px 8px", borderRadius: 6 },
								},
									h("span", { style: { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, f),
									meta && h("button", {
										className: "__lpi-b",
										onClick: (e) => { e.stopPropagation(); openRoleSession(meta, onToast); },
										title: "在 DSH 工作区打开这个角色会话",
										style: {
											marginLeft: "auto", flex: "0 0 auto", border: `1px solid ${T.border}`, background: "transparent",
											color: T.fg3, fontSize: 10.5, padding: "2px 8px", borderRadius: 999, cursor: "pointer",
										},
									}, "打开会话"),
								);
							}),
							(transcripts ?? []).length > 0 && h("div", { style: { fontSize: 10.5, color: T.fg3, letterSpacing: "1px", padding: "10px 8px 2px" } }, "原始事件流"),
							(transcripts ?? []).slice(0, 24).map(f => h("div", {
								key: f, className: "__lpi-linkish",
								onClick: () => setSessionFile(f),
								style: { fontFamily: T.mono, fontSize: 11.5, color: T.fg3, cursor: "pointer", padding: "5px 8px", borderRadius: 6 },
							}, f)),
						)
						: h("div", { style: { flex: 1, minHeight: 0, overflowY: "auto", padding: "14px 18px 24px" } },
							sessionFile && h("div", { className: "__lpi-linkish", onClick: () => setSessionFile(null),
								style: { color: T.link, cursor: "pointer", fontSize: 11, marginBottom: 8, display: "inline-block" } }, "‹ 返回会话列表"),
							h(MdView, { md: load.md }),
						);
			return h("div", { className: narrow ? "__lpi-reader-narrow" : "__lpi-reader open" }, head, body);
		}

		// 总览页（UI v4）：主角卡 + 阶段带 + 三栏（列表｜详情概要｜内容阅读器）。
		// 窄屏退化为逐层推入：列表 → 详情 → 阅读器。
		function Dashboard({ status, refresh, onToast, onAdvance, onRetryDead, busy, narrow, initialSelect, onGoView }) {
			const [filter, setFilter] = useState("all");
			const [selected, setSelected] = useState(initialSelect ? Number(initialSelect) : null);
			const [detail, setDetail] = useState(null);
			const [detailErr, setDetailErr] = useState(null);
			const [reader, setReader] = useState(null); // { tab, file? } | null
			const [readerTab, setReaderTab] = useState("log");
			const [showBacklog, setShowBacklog] = useState(false);
			const [query, setQuery] = useState("");
			const numberRef = useRef(null);
			numberRef.current = selected;

			useEffect(() => {
				if (selected == null) { setDetail(null); return; }
				let alive = true;
				setDetailErr(null);
				setDetail(null);
				api("issue", { number: selected })
					.then(d => { if (alive) setDetail(d); })
					.catch(e => { if (alive) { setDetailErr(String(e.message)); setDetail(null); } });
				return () => { alive = false; };
			}, [selected, status?.generated_at]);

			const issues = status?.issues ?? [];
			const stages = status?.stages ?? {};
			const needs = issues.filter(i => i.stage === "needs_human");
			const openReader = (tab, file) => { setReaderTab(tab); setReader({ tab, file: file ?? null }); };

			// L13 search over the same list the status call returned (one read path).
			const q = query.trim().toLowerCase();
			const matchesQuery = i => {
				if (!q) return true;
				const nq = q.replace(/^#/, "");
				return String(i.number).includes(nq)
					|| String(i.title ?? "").toLowerCase().includes(q)
					|| String(i.mr_url ?? "").toLowerCase().includes(q);
			};
			// 行动优先排序：组序（need→act→ext→done→closed→backlog）+ 组内按流程。
			const ranked = [...issues].sort((a, b) =>
				(LIST_ORDER[stageMeta(a.stage).group] - LIST_ORDER[stageMeta(b.stage).group]) ||
				(FLOW_ORDER.indexOf(a.stage) - FLOW_ORDER.indexOf(b.stage)) ||
				b.updated_at.localeCompare(a.updated_at));
			let shown;
			if (q) {
				shown = ranked.filter(matchesQuery);
			} else if (filter === "all") {
				shown = ranked.filter(i => stageMeta(i.stage).group !== "backlog");
			} else {
				shown = ranked.filter(i => i.stage === filter || stageMeta(i.stage).group === filter);
			}
			const backlog = ranked.filter(i => stageMeta(i.stage).group === "backlog");
			const detailEl = h("div", { key: "detail", style: { flex: 1, minWidth: 0, overflowY: "auto", padding: "12px 4px 20px", position: "relative" } },
				selected == null
					? h(EmptyState, { style: { height: "100%" } }, "从左侧选一个工单查看详情")
					: [
						narrow && h("div", { key: "back", style: { marginBottom: 8 } },
							h(Btn, { onClick: () => { setSelected(null); setReader(null); } }, "‹ 返回列表")),
						h(Detail, { key: "d", number: selected, detail, error: detailErr, onRescue: refresh, onToast, onOpenReader: openReader }),
					]);
			const listEl = h("div", { key: "list", style: {
				flex: narrow ? "1 1 auto" : "0 0 300px", minWidth: 0, minHeight: 0, overflowY: "auto", paddingRight: 2,
				borderRight: narrow ? "none" : `1px solid ${T.borderSoft}`,
				display: "flex", flexDirection: "column", gap: 2,
			} },
				h(PrimInput, {
					value: query, onChange: e => setQuery(e.target.value),
					placeholder: "搜索：#编号 / 标题 / MR 链接", style: { marginBottom: 4 },
				}),
				q && h("div", { style: { fontSize: 11, color: T.fg3, padding: "0 6px" } }, `${shown.length} 条匹配`),
				!q && filter !== "all" && h("div", { className: "__lpi-linkish", onClick: () => setFilter("all"),
					style: { fontSize: 11, color: T.fg2, cursor: "pointer", padding: "2px 6px", alignSelf: "flex-start" } }, "✕ 清除过滤"),
				shown.length === 0 && !q && h(EmptyState, null, "该分组暂无工单"),
				(() => {
					const rows = [];
					let lastGroup = null;
					for (const i of shown) {
						const g = stageMeta(i.stage).group;
						if (g !== lastGroup && !q) {
							lastGroup = g;
							rows.push(h("div", { key: `gh-${g}`, style: { fontSize: 10.5, color: T.fg3, fontWeight: 600, letterSpacing: "1px", padding: "10px 8px 3px" } }, groupMeta(g).label));
						}
						rows.push(h(IssueRow, { key: i.number, issue: i, selected: selected === i.number, onSelect: setSelected }));
					}
					return rows;
				})(),
				!q && (filter === "all" || filter === "backlog") && backlog.length > 0 && h("div", {
					className: "__lpi-linkish", onClick: () => setShowBacklog(v => !v),
					title: "待分诊积压：机器尚未消费的上游 issue",
					style: { fontSize: 11.5, color: T.fg3, cursor: "pointer", padding: "6px 8px", borderRadius: 6, display: "flex", alignItems: "center", gap: 6, marginTop: 2 },
				},
					h("span", { style: { transform: showBacklog ? "rotate(90deg)" : "none", display: "inline-block", transition: "transform .15s ease" } }, "▸"),
					`待分诊积压 ${backlog.length}`),
				!q && showBacklog && backlog.map(i => h(IssueRow, { key: i.number, issue: i, selected: selected === i.number, onSelect: setSelected })),
			);
			const readerEl = h(Reader, { key: "reader", number: selected, open: reader != null, tab: readerTab, setTab: t => setReaderTab(t), onClose: () => setReader(null), narrow, sessions: detail?.sessions ?? [], transcripts: detail?.transcripts ?? [], roleSessions: detail?.role_sessions ?? [], onToast });

			const hero = h(HeroCard, { key: "hero", needs, next: status?.next_action, paused: status?.paused, onAdvance, onRetryDead, busy,
				onGoNeed: target => {
					if (target === "need") { setFilter("need"); return; }
					if (target === "config") { onGoView("config"); return; }
					setSelected(Number(target)); setReader(null);
				} });
			const band = h(Band, { key: "band", stages, filter, setFilter });

			if (narrow) {
				// 逐层推入：阅读器盖详情，详情盖列表。
				const pane = reader != null ? readerEl : selected != null ? detailEl : listEl;
				return [hero, band, h("div", { key: "pane", style: { flex: "1 1 auto", minHeight: 0, display: "flex", flexDirection: "column", minWidth: 0, padding: "0 10px", position: "relative" } }, pane)];
			}
			return [
				hero,
				band,
				h("div", { key: "body", style: { flex: "1 1 auto", minHeight: 0, display: "flex", gap: 14, minWidth: 0, padding: "0 2px" } },
					listEl,
					h("div", { key: "detailwrap", style: { flex: 1, minWidth: 0, display: "flex", flexDirection: "column", borderRight: reader != null ? `1px solid ${T.borderSoft}` : "none", paddingRight: reader != null ? 14 : 0, overflowY: "auto" } }, detailEl),
					readerEl,
				),
			];
		}

		// ---------------------------------------------------------------- config page

		const CONNECTION_KEYS = ["gitlabUrl", "gitlabProject", "gitlabTargetBranch", "publishMode"];

		const inputStyle = {
			width: "100%", padding: "6px 9px", borderRadius: 7, fontSize: 12,
			border: `1px solid ${T.border}`, background: "transparent", color: T.fg,
		};

		const FROM_LABELS = { default: "默认", file: "来自配置文件", env: "来自环境变量" };
		const FROM_HINTS = {
			default: "值来自内置默认；改动并保存后即为覆盖",
			file: "值来自配置文件（保存后写回该文件）",
			env: "值来自环境变量；优先于配置文件",
		};
		function Field({ label, from, children }) {
			return h("label", { style: { display: "block", marginBottom: 10 } },
				h("div", { style: { display: "flex", alignItems: "baseline", gap: 6, marginBottom: 3 } },
					h("span", { style: { fontSize: 11.5, color: T.fg2, fontWeight: 600 } }, label),
					from && h("span", {
						title: FROM_HINTS[from] ?? `来源：${from}`,
						style: {
							fontSize: 9.5, color: T.fg3, background: T.layer1, borderRadius: 4, padding: "0 5px",
							border: `.5px solid ${T.borderSoft}`,
						},
					}, FROM_LABELS[from] ?? from),
				),
				children,
			);
		}

		function Card({ title, sub, children, style }) {
			return h("div", {
				style: {
					border: `1px solid ${T.border}`, borderRadius: 10, padding: "12px 14px",
					background: `color-mix(in srgb, ${T.layer1} 45%, transparent)`, ...style,
				},
			},
				title && h("div", { style: { fontSize: 12.5, fontWeight: 600, color: T.fg, marginBottom: 2 } }, title),
				sub && h("div", { style: { fontSize: 11.5, color: T.fg3, marginBottom: 8, lineHeight: 1.55 } }, sub),
				children,
			);
		}

		// ---------------------------------------------------------------- config page (UI v4)

		// Draft cache (decision c): switching views unmounts this page, so the
		// in-progress edit + baseline live in module scope — returning restores the
		// amber savebar instead of losing work. Cleared after a successful save.
		const CONFIG_DRAFT = {};
		const CONFIG_GROUPS = [
			{ key: "pace", name: "节奏与预算", fields: ["issuePollMinutes", "reviewPollMinutes", "maxAutoFixRounds", "issueBudgetUsd", "recoveryStaleMinutes"] },
			{ key: "scope", name: "识别范围", fields: ["upstreamRepo", "labels", "keyword", "litTarget"] },
			{ key: "paths", name: "路径", fields: ["pipelineHome", "mainCheckout", "buildRoot"] },
			{ key: "notify", name: "通知与账号", fields: ["notify_email_to", "notify_email_from", "ciBotLogin"] },
		];
		const CONFIG_FIELD_META = {
			gitlabUrl: { label: "GitLab 地址", mono: true },
			gitlabProject: { label: "GitLab 项目", mono: true },
			gitlabTargetBranch: { label: "MR 目标分支", mono: true },
			issuePollMinutes: { label: "issue 轮询间隔", suffix: "分" },
			reviewPollMinutes: { label: "MR 审阅轮询间隔", suffix: "分" },
			webhookPublicUrl: { label: "Webhook 回调 URL", mono: true },
			imWebhookUrl: { label: "IM webhook 地址", mono: true },
			imWebhookKind: { label: "IM 机器人类型" },
			maxAutoFixRounds: { label: "自动修复轮数上限", suffix: "轮" },
			issueBudgetUsd: { label: "单 issue 预算", suffix: "USD" },
			recoveryStaleMinutes: { label: "中断恢复判定阈值", suffix: "分" },
			upstreamRepo: { label: "上游仓库", mono: true },
			labels: { label: "GitHub labels", mono: true },
			keyword: { label: "标题关键词" },
			litTarget: { label: "lit 质量门目标", mono: true },
			pipelineHome: { label: "流水线数据目录", mono: true },
			mainCheckout: { label: "主检出目录", mono: true },
			buildRoot: { label: "构建目录根", mono: true },
			notify_email_to: { label: "通知收件地址", mono: true },
			notify_email_from: { label: "通知发件地址", mono: true },
			ciBotLogin: { label: "CI 账号用户名", mono: true },
		};
		// 后果文案对齐 tools.js 的实际行为（publish_pr / publish_observed / publish_disabled）。
		const PUBLISH_MODES = [
			{ v: "auto", name: "自动发布", desc: "质量门通过即推送、开 MR" },
			{ v: "observe", name: "只观察", desc: "到本地提交为止；确认后切回自动" },
			{ v: "off", name: "停止发布", desc: "不推送、不开 MR" },
		];

		function ConfigPage({ onToast }) {
			const [data, setData] = useState(CONFIG_DRAFT.data || null);
			const [values, setValues] = useState(CONFIG_DRAFT.values || {});
			const [token, setToken] = useState(CONFIG_DRAFT.token || "");
			const [whSecret, setWhSecret] = useState(CONFIG_DRAFT.whSecret || "");
			const [whGen, setWhGen] = useState(CONFIG_DRAFT.whGen || null);
			const [snap, setSnap] = useState(CONFIG_DRAFT.snap || null);
			const [advOpen, setAdvOpen] = useState(() => CONFIG_DRAFT.advOpen ?? new URLSearchParams(location.search).get("adv") === "1");
			const [busy, setBusy] = useState(false);
			const [testBusy, setTestBusy] = useState(false);
			const [tests, setTests] = useState(CONFIG_DRAFT.tests || null);

			const load = useCallback(force => {
				if (!force && CONFIG_DRAFT.data && CONFIG_DRAFT.snap) {
					setData(CONFIG_DRAFT.data); setValues(CONFIG_DRAFT.values); setToken(CONFIG_DRAFT.token);
					setSnap(CONFIG_DRAFT.snap); setAdvOpen(CONFIG_DRAFT.advOpen); setTests(CONFIG_DRAFT.tests);
					setWhSecret(CONFIG_DRAFT.whSecret || ""); setWhGen(CONFIG_DRAFT.whGen || null);
					return;
				}
				api("config.get").then(d => {
					const v = {};
					for (const [k, e] of Object.entries(d.entries)) if (e.editable) v[k] = e.value;
					CONFIG_DRAFT.data = d;
					CONFIG_DRAFT.values = v;
					CONFIG_DRAFT.token = "";
					CONFIG_DRAFT.whSecret = "";
					CONFIG_DRAFT.whGen = null;
					CONFIG_DRAFT.snap = { values: Object.assign({}, v) };
					CONFIG_DRAFT.advOpen = false;
					CONFIG_DRAFT.tests = null;
					setData(d); setValues(v); setToken(""); setWhSecret(""); setWhGen(null); setSnap(CONFIG_DRAFT.snap); setAdvOpen(false); setTests(null);
				}).catch(e => onToast("配置加载失败：" + e.message));
			}, [onToast]);
			useEffect(() => { load(false); }, [load]);

			if (!data || !snap) return h("div", { style: { padding: "4px 0" } }, h(Skel, { n: 4 }));
			const entries = data.entries;
			const setV = (k, v) => setValues(prev => {
				const next = Object.assign({}, prev, { [k]: v });
				CONFIG_DRAFT.values = next;
				return next;
			});
			const dirtyKeys = [];
			for (const k of Object.keys(snap.values)) {
				if (String(values[k] ?? "") !== String(snap.values[k] ?? "")) dirtyKeys.push(k);
			}
			if (token.trim()) dirtyKeys.push("token");
			if (whSecret.trim()) dirtyKeys.push("webhookSecret");
			const dirty = dirtyKeys.length > 0;

			const save = async () => {
				setBusy(true);
				try {
					await api("config.set", { values });
					if (token.trim()) await api("config.setToken", { token: token.trim() });
					if (whSecret.trim()) await api("config.setWebhookSecret", { secret: whSecret.trim() });
					CONFIG_DRAFT.whGen = null; setWhGen(null);
					onToast("已保存，立即生效");
					for (const k of Object.keys(CONFIG_DRAFT)) delete CONFIG_DRAFT[k];
					load(true);
				} catch (e) { onToast("保存失败：" + e.message); }
				setBusy(false);
			};
			const runTest = async () => {
				setTestBusy(true);
				try { const t = await api("config.test"); setTests(t); CONFIG_DRAFT.tests = t; }
				catch (e) { onToast("测试失败：" + e.message); }
				setTestBusy(false);
			};

			const field = k => {
				const m = CONFIG_FIELD_META[k] || { label: entries[k] ? entries[k].label : k };
				const isDirty = String(values[k] ?? "") !== String(snap.values[k] ?? "");
				return h("div", { key: k, style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0 } },
					h("span", { style: { fontSize: 11.5, color: T.fg2 } }, m.label,
						isDirty && h("span", { style: { color: T.warn, marginLeft: 5, fontWeight: 700 } }, "*")),
					h("div", { style: { display: "flex", alignItems: "center", gap: 6 } },
						h("input", {
							type: "text", className: "__lpi-in",
							value: values[k] ?? "", onChange: e => setV(k, e.target.value),
							style: {
								flex: 1, minWidth: 0, width: "100%", background: T.layer1, color: T.fg,
								border: ".5px solid " + T.border, borderRadius: 8, padding: "6px 9px",
								fontSize: 12.5, fontFamily: m.mono ? T.mono : T.font, outline: "none",
							},
						}),
						m.suffix && h("span", { style: { fontSize: 11, color: T.fg3, flex: "none" } }, m.suffix)));
			};
			const card = { background: T.layer1, border: ".5px solid " + T.borderSoft, borderRadius: 12, padding: 14 };
			const sectLabel = { fontSize: 11, color: T.fg3, fontWeight: 600, letterSpacing: ".5px" };
			const advContent = h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 20px" } },
				CONFIG_GROUPS.map(g => h("div", { key: g.key, style: { display: "flex", flexDirection: "column", gap: 8, minWidth: 0 } },
					h("div", { style: sectLabel }, g.name),
					g.fields.map(k => (entries[k] ? field(k) : null)))));
			const advBlock = PRIM && PRIM.DisclosureRow
				? h(PRIM.DisclosureRow, {
					key: "adv", title: "高级设置", icon: ICON("IconSlidersTwoOutlineMedium"),
					open: advOpen, expandable: true, expandOnRowClick: true, keepContentWhenOpen: true,
					onToggle: () => setAdvOpen(v => { CONFIG_DRAFT.advOpen = !v; return !v; }),
					style: { border: ".5px solid " + T.border, borderRadius: 10, padding: "8px 12px", background: T.layer1 },
					contentLayoutClassName: "__lpi-adv-content",
				}, advContent)
				: [
					h("div", { key: "advToggle", className: "__lpi-linkish", onClick: () => setAdvOpen(v => { CONFIG_DRAFT.advOpen = !v; return !v; }),
						style: { color: T.link, cursor: "pointer", fontSize: 12, padding: "2px 4px" } },
						(advOpen ? "▾ 收起高级设置" : "▸ 高级设置")),
					advOpen && h("div", { key: "advBody", style: Object.assign({ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "14px 20px" }, card) }, advContent),
				];
			// Webhook card (webhook-design.md@git-history): callback URL (editable + copy),
			// secret (masked + paste + one-click generate), and the GitLab-side setup
			// guide. Visual language matches the 连接 card; no new tokens.
			const copy = (text, msg) => { copyToClipboard(text).then(ok => onToast(ok ? (msg ?? "已复制") : "复制失败，请手动选中复制")); };
			const genWhSecret = async () => {
				setBusy(true);
				try {
					const r = await api("config.generateWebhookSecret");
					CONFIG_DRAFT.whGen = r.secret; CONFIG_DRAFT.whSecret = "";
					setWhSecret(""); setWhGen(r.secret);
					onToast("已生成并写入本地 secret（0600）——请立即复制到 GitLab");
				} catch (e) { onToast("生成失败：" + e.message); }
				setBusy(false);
			};
			const whCard = h("div", { key: "wh", style: card },
				h("div", { style: { display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10 } },
					h("span", { style: { fontSize: 13.5, fontWeight: 700 } }, "Webhook"),
					h("span", { style: { fontSize: 11.5, color: T.fg3, flex: 1 } }, "GitLab 审阅事件 → 秒级触发 tick"),
					data.webhook?.masked && h("span", { style: { fontSize: 11, color: T.fg3, fontFamily: T.mono } }, "secret ", data.webhook.masked)),
				h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 16px" } },
					h("div", { key: "whurl", style: { display: "flex", alignItems: "flex-end", gap: 6, gridColumn: "1 / -1" } },
						h("div", { style: { flex: 1, minWidth: 0 } }, field("webhookPublicUrl")),
						h(Btn, { disabled: busy, onClick: () => copy(values.webhookPublicUrl ?? "", "回调 URL 已复制"), title: "复制回调 URL（GitLab Webhooks 的 URL 参数）" }, "复制")),
					h("div", { key: "whsec", style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0, gridColumn: "1 / -1" } },
						h("span", { style: { fontSize: 11.5, color: T.fg2 } }, "Webhook secret",
							whSecret.trim() && h("span", { style: { color: T.warn, marginLeft: 5, fontWeight: 700 } }, "*")),
						h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
							h("span", { style: { fontSize: 11.5, color: T.fg3, flex: "none", whiteSpace: "nowrap" } },
								"已配置 ", h("span", { style: { fontFamily: T.mono, color: T.fg2 } }, data.webhook?.masked ?? "缺失")),
							h("input", {
									type: "password", className: "__lpi-in", placeholder: "粘贴 secret 以替换（不回显）",
									value: whSecret, onChange: e => { CONFIG_DRAFT.whSecret = e.target.value; setWhSecret(e.target.value); },
									style: { flex: 1, minWidth: 0, background: T.layer1, color: T.fg, border: ".5px solid " + T.border, borderRadius: 8, padding: "6px 9px", fontSize: 12.5, outline: "none" },
								}),
							h(Btn, { disabled: busy, onClick: genWhSecret, title: "生成随机 secret 并写入本地文件；明文只显示一次，供粘贴进 GitLab" }, "生成随机 secret"))),
					whGen && h("div", { key: "whgen", style: { gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 6, padding: "8px 10px", borderRadius: 8, border: ".5px solid " + T.warn, background: `color-mix(in srgb, ${T.warn} 8%, transparent)` } },
						h("span", { style: { fontSize: 11, color: T.warn, fontWeight: 600 } }, "新 secret（明文只显示这一次，请立即粘贴到 GitLab）："),
						h("div", { style: { display: "flex", alignItems: "center", gap: 6 } },
							h("code", { style: { fontFamily: T.mono, fontSize: 11.5, color: T.fg, wordBreak: "break-all", flex: 1 } }, whGen),
							h(Btn, { onClick: () => copy(whGen, "secret 已复制") }, "复制")),
						h("span", { className: "__lpi-linkish", onClick: () => { CONFIG_DRAFT.whGen = null; setWhGen(null); }, style: { color: T.link, cursor: "pointer", fontSize: 11, alignSelf: "flex-start" } }, "我已保存到 GitLab，隐藏"))),
				h("div", { key: "whguide", style: { display: "flex", flexDirection: "column", gap: 3, borderTop: ".5px dashed " + T.border, paddingTop: 8, marginTop: 2 } },
					h("span", { style: { fontSize: 11, color: T.fg3 } }, "GitLab 侧配置（需 Maintainer）：项目 Settings → Webhooks → New hook：URL 粘贴回调地址；Secret token 粘贴上面的 secret；触发器勾 Comments（即 note 事件，MR/issue 评论）+ Merge request events（其余随意，都会只记录不驱动）；SSL verification 选 Disable（内网 http）。"),
					h("span", { style: { fontSize: 11, color: T.fg3 } }, "保存后点 GitLab 的 Test 按钮验证连通；总览健康条显示最近接收时间，有 pr_open 工单但长时间无事件会黄字提示。"),
					h("span", { style: { fontSize: 11, color: T.fg3 } }, "管理员不开本地网络请求时的备选（未默认启用）：server-6k crontab 每 5 分钟 `node <插件目录>/pipeline/review-watch.js`（拉取式，无需 GitLab 侧配置）——装了之后总览健康条的「Watch」项显示其最近检查状态。"),
					h("span", { style: { fontSize: 11, color: T.fg3 } }, "若 GitLab 报 Url is blocked: requests to the local network are not allowed：需 GitLab 管理员在 管理中心 → 设置 → 网络 → 出站请求 勾选「允许来自 web hooks 和集成对本地网络的请求」（内网 IP 默认被拦，换域名也绕不开）。")),
			);
			const roKeys = Object.keys(entries).filter(k => entries[k].group === "readonly");

			return h("div", { style: { display: "flex", flexDirection: "column", minHeight: "100%", maxWidth: 1120, margin: "0 auto" } },
				h("div", { key: "main", style: { flex: 1, display: "flex", flexDirection: "column", gap: 12, paddingBottom: 12 } },
					h("div", { key: "conn", style: card },
						h("div", { style: { display: "flex", alignItems: "baseline", gap: 8, marginBottom: 10 } },
							h("span", { style: { fontSize: 13.5, fontWeight: 700 } }, "连接"),
							h("span", { style: { fontSize: 11.5, color: T.fg3, flex: 1 } }, "GitLab 镜像与发布出口"),
							h(Btn, { disabled: testBusy || busy, onClick: runTest, title: "检查 GitLab API、token 权限与上游镜像" },
								testBusy ? "测试中…" : "测试连接")),
						h("div", { style: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px 16px" } },
							field("gitlabUrl"), field("gitlabProject"), field("gitlabTargetBranch"),
							h("div", { key: "token", style: { display: "flex", flexDirection: "column", gap: 4, minWidth: 0 } },
								h("span", { style: { fontSize: 11.5, color: T.fg2 } }, "GitLab token",
									token.trim() && h("span", { style: { color: T.warn, marginLeft: 5, fontWeight: 700 } }, "*")),
								h("div", { style: { display: "flex", alignItems: "center", gap: 8 } },
									h("span", { style: { fontSize: 11.5, color: T.fg3, flex: "none", whiteSpace: "nowrap" } },
										"已配置 ", h("span", { style: { fontFamily: T.mono, color: T.fg2 } }, data.token.masked ?? "缺失")),
									h("input", {
										type: "password", className: "__lpi-in", placeholder: "粘贴新 token 以替换（不回显）",
										value: token, onChange: e => { CONFIG_DRAFT.token = e.target.value; setToken(e.target.value); },
										style: { flex: 1, minWidth: 0, background: T.layer1, color: T.fg, border: ".5px solid " + T.border, borderRadius: 8, padding: "6px 9px", fontSize: 12.5, outline: "none" },
									}))),
							h("div", { key: "pub", style: { display: "flex", flexDirection: "column", gap: 6, gridColumn: "1 / -1" } },
								h("span", { style: { fontSize: 11.5, color: T.fg2 } }, "发布模式",
									String(values.publishMode ?? "") !== String(snap.values.publishMode ?? "") && h("span", { style: { color: T.warn, marginLeft: 5, fontWeight: 700 } }, "*")),
								h("div", { style: { display: "flex", gap: 8 } },
									PUBLISH_MODES.map(m => h("button", {
										key: m.v, className: "__lpi-b", onClick: () => setV("publishMode", m.v),
										style: {
											flex: 1, textAlign: "left", cursor: "pointer", display: "flex", flexDirection: "column", gap: 1,
											padding: "6px 10px", borderRadius: 8, fontSize: 12.5, color: T.fg, fontFamily: T.font,
											border: `.5px solid ${values.publishMode === m.v ? (m.v === "off" ? T.warn : T.accent) : T.border}`,
											background: values.publishMode === m.v ? `color-mix(in srgb, ${m.v === "off" ? T.warn : T.accent} 12%, transparent)` : "transparent",
										},
									},
										h("span", { style: { fontWeight: 600, color: values.publishMode === m.v ? (m.v === "off" ? T.warn : T.accent) : T.fg2 } }, m.name),
										h("span", { style: { fontSize: 10.5, color: T.fg3 } }, m.desc))))),
						),
						tests && h("div", { key: "tests", style: { display: "flex", flexDirection: "column", gap: 3, borderTop: ".5px dashed " + T.border, paddingTop: 8, marginTop: 2 } },
							tests.map((t, i) => h("div", { key: i, style: { display: "flex", gap: 8, alignItems: "baseline", fontSize: 12, padding: "2px 0" } },
								h("span", { style: { color: t.ok ? T.ok : T.err, fontWeight: 700, flex: "none" } }, t.ok ? "✓" : "✗"),
								h("b", { style: { fontWeight: 600 } }, t.name),
								h("span", { style: { color: T.fg3, fontSize: 11 } }, t.detail)))),
					),
					whCard,
					advBlock,
					h("div", { key: "ro", style: { fontSize: 11, color: T.fg3, padding: "0 2px" } },
						"只读（以环境变量为准）：",
						roKeys.map(k => h("span", { key: k, style: { marginRight: 14 } },
							entries[k].label + " ",
							h("span", { style: { fontFamily: T.mono, color: T.fg2 } },
								String(entries[k].value) === "true" ? "✓" : String(entries[k].value) === "false" ? "—" : String(entries[k].value))))),
				),
				dirty && h("div", { key: "savebar", style: {
					position: "sticky", bottom: 0, display: "flex", alignItems: "center", gap: 12,
					padding: "8px 14px", borderTop: ".5px solid " + T.warn,
					background: "color-mix(in srgb, " + T.warn + " 12%, transparent)",
					borderRadius: "8px 8px 0 0",
				} },
					h("span", { style: { fontSize: 12.5, color: T.warn, fontWeight: 600 } }, "⚠ 有 " + dirtyKeys.length + " 处未保存"),
					h("span", { style: { fontSize: 11.5, color: T.fg3, flex: 1 } }, "保存后立即生效"),
					h(Btn, { kind: "ghost", disabled: busy, onClick: () => { for (const k of Object.keys(CONFIG_DRAFT)) delete CONFIG_DRAFT[k]; load(true); } }, "放弃"),
					h(Btn, { kind: "primary", busy: busy ? "保存中…" : false, onClick: save }, "保存"),
				),
			);
		}

		// ---------------------------------------------------------------- workshop page (UI v4)

		// Draft cache: see CONFIG_DRAFT (decision c). Cleared after a successful save.
		const WORKSHOP_DRAFT = {};
		const MODEL_ROLES = [
			{ key: "model_gate", role: "gate", duty: "接单判定" },
			{ key: "model_worker", role: "worker", duty: "调查 + 实现" },
			{ key: "model_checker", role: "checker", duty: "独立质检" },
		];
		// DSH 思考档位固定词表（pi thinking levels）。只从宿主已配置的集合里选。
		const THINK_LEVELS = [
			["", "继承宿主"], ["off", "关闭"], ["minimal", "极简"], ["low", "低"],
			["medium", "中"], ["high", "高"], ["xhigh", "超高"], ["max", "最大"],
		];
		function parseRoute(r) {
			const s = String(r || "").trim();
			if (!s) return { provider: "", model: "", level: "" };
			const at = s.indexOf("@");
			const base = at > 0 ? s.slice(0, at) : (at === 0 ? "" : s);
			const level = at >= 0 ? s.slice(at + 1) : "";
			const slash = base.indexOf("/");
			return {
				provider: slash > 0 ? base.slice(0, slash) : "",
				model: slash > 0 ? base.slice(slash + 1) : base,
				level,
			};
		}
		function routeStr(d) {
			if (!d.provider && !d.model && !d.level) return "";
			const pm = d.provider && d.model ? d.provider + "/" + d.model : (d.model || "");
			return pm + (d.level ? "@" + d.level : "");
		}

		function WorkshopPage({ onToast }) {
			const [data, setData] = useState(null);
			const [draft, setDraft] = useState(null);
			const [saved, setSaved] = useState(null);
			const [busy, setBusy] = useState(false);
			const [view, setView] = useState(null);
			const load = useCallback(() => {
				// 草稿跨页保留（方案 c）：有缓存就直接复用，切走再回来不丢改动。
				if (WORKSHOP_DRAFT.data) {
					setData(WORKSHOP_DRAFT.data);
					setDraft(WORKSHOP_DRAFT.draft);
					setSaved(WORKSHOP_DRAFT.saved);
					return;
				}
				api("workshop.get").then(d => {
					const dr = {};
					const sv = {};
					for (const r of MODEL_ROLES) {
						dr[r.role] = parseRoute(d.routes[r.role] || "");
						sv[r.role] = d.routes[r.role] || "";
					}
					WORKSHOP_DRAFT.data = d;
					WORKSHOP_DRAFT.draft = dr;
					WORKSHOP_DRAFT.saved = sv;
					setData(d);
					setDraft(dr);
					setSaved(sv);
				}).catch(e => onToast("加载失败：" + e.message));
			}, [onToast]);
			useEffect(load, [load]);

			if (!data || !draft || !saved) return h("div", { style: { padding: "4px 0" } }, h(Skel, { n: 3 }));
			const providers = data.providers || [];
			const setPart = (role, part, v) => setDraft(prev => {
				const nd = Object.assign({}, prev[role]);
				nd[part] = v;
				if (part === "provider") nd.model = "";
				const next = Object.assign({}, prev, { [role]: nd });
				WORKSHOP_DRAFT.draft = next;
				return next;
			});
			const routeOf = r => routeStr(draft[r.role]);
			const dirtyRoles = MODEL_ROLES.filter(r => routeOf(r) !== saved[r.role]);
			const dirty = dirtyRoles.length > 0;
			const save = async () => {
				setBusy(true);
				try {
					const values = {};
					for (const r of MODEL_ROLES) values[r.key] = routeOf(r);
					await api("config.set", { values });
					onToast("已保存，下一单生效");
					delete WORKSHOP_DRAFT.data;
					load();
				} catch (e) { onToast("保存失败：" + e.message); }
				setBusy(false);
			};
			const discard = () => {
				const dr = {};
				for (const r of MODEL_ROLES) dr[r.role] = parseRoute(saved[r.role]);
				WORKSHOP_DRAFT.draft = dr;
				setDraft(dr);
			};
			const openPrompt = role => api("prompts.source", { role })
				.then(d => setView({ title: "Prompt — " + role, md: d.source }))
				.catch(e => onToast("读取失败：" + e.message));
			const openSession = s => api("reader", { kind: "session", number: s.number, file: s.file })
				.then(d => setView({ title: d.title, md: d.md }))
				.catch(e => onToast("读取失败：" + e.message));
			const fmtDur = ms => ms == null ? "?" : ms < 60000 ? Math.round(ms / 1000) + "s" : Math.floor(ms / 60000) + "m" + Math.round(ms % 60000 / 1000) + "s";
			const fmtAt = iso => {
				if (!iso) return "?";
				const dt = new Date(iso);
				const now = new Date();
				if (dt.toDateString() === now.toDateString())
					return String(dt.getHours()).padStart(2, "0") + ":" + String(dt.getMinutes()).padStart(2, "0");
				return relTime(iso);
			};
			const sectLabel = { fontSize: 11, color: T.fg3, fontWeight: 600, letterSpacing: ".5px" };
			const sect = { borderTop: ".5px solid " + T.borderSoft, paddingTop: 9, display: "flex", flexDirection: "column", gap: 7 };

			const card = r => {
				const d = draft[r.role];
				const curProv = providers.find(p => p.id === d.provider);
				const curModel = curProv && (curProv.models || []).find(m => m.id === d.model);
				const levelOn = !curProv || !d.model || (curModel && curModel.reasoning);
				const s = (data.sessions || {})[r.role];
				return h("div", {
					key: r.role,
					style: {
						flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10,
						padding: 14, background: T.layer1, border: ".5px solid " + T.borderSoft, borderRadius: 12,
						alignSelf: "flex-start",
					},
				},
					h("div", { style: { display: "flex", alignItems: "baseline", gap: 8 } },
						h("span", { style: { fontFamily: T.mono, fontWeight: 700, fontSize: 13.5 } }, r.role),
						h("span", { style: { fontSize: 11.5, color: T.fg3 } }, r.duty)),
					h("div", { style: { fontSize: 11, color: T.fg3 } },
						"当前 ",
						h("span", { style: { fontFamily: T.mono, color: T.fg2, background: T.layer2, padding: "1px 7px", borderRadius: 6 } }, saved[r.role] || "继承宿主")),
					h("div", { style: sect },
						h("div", { style: sectLabel }, "模型"),
						providers.length === 0
							? h("div", {
								style: {
									fontSize: 11.5, color: T.fg3, textAlign: "center",
									border: "1px dashed " + T.border, borderRadius: 8, padding: "10px 12px",
								},
							}, "模型列表来自 DSH，当前不可用。当前路由保持不变。")
							: h("div", { style: { display: "flex", gap: 8 } },
								h("select", { className: "__lpi-select", style: { flex: 1, minWidth: 0 }, value: d.provider, onChange: e => setPart(r.role, "provider", e.target.value) },
									h("option", { value: "" }, "继承宿主"),
									providers.map(p => h("option", { key: p.id, value: p.id }, p.name))),
								!curProv
									? h("select", { className: "__lpi-select", style: { flex: 1, minWidth: 0 }, disabled: true, value: "", "aria-label": "model" }, h("option", { value: "" }, "—"))
									: h("select", { className: "__lpi-select", style: { flex: 1, minWidth: 0 }, value: d.model, onChange: e => setPart(r.role, "model", e.target.value) },
										h("option", { value: "" }, "默认模型"),
										(curProv.models || []).map(m => h("option", { key: m.id, value: m.id }, m.name))),
								h("select", {
									className: "__lpi-select", style: { flex: 1, minWidth: 0 }, disabled: !levelOn,
									title: levelOn ? "" : "该模型未开启思考",
									value: d.level, onChange: e => setPart(r.role, "level", e.target.value),
									"aria-label": "thinking level",
								}, THINK_LEVELS.map(l => h("option", { key: l[0], value: l[0] }, l[1])))),
					),
					h("div", { style: sect },
						h("div", { style: sectLabel }, "Prompt"),
						((data.prompts && data.prompts[r.role]) || []).map(m => h("div", {
							key: m.tag,
							style: { display: "flex", alignItems: "center", gap: 8, padding: "5px 8px", background: T.layer2, borderRadius: 8 },
						},
							h("span", { style: { fontFamily: T.mono, fontSize: 10.5, color: T.accent, background: "color-mix(in srgb, " + T.accent + " 14%, transparent)", borderRadius: 5, padding: "1px 6px", fontWeight: 600 } }, m.tag),
							h("span", { style: { fontSize: 11.5, color: T.fg2, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, m.desc),
							h("span", { className: "__lpi-linkish", onClick: () => openPrompt(r.role), style: { fontSize: 11 } }, "查看"))),
					),
					h("div", { style: sect },
						h("div", { style: sectLabel }, "最近会话"),
						s
							? h("div", { style: { display: "flex", alignItems: "center", gap: 8, fontSize: 11.5 } },
								h("span", { style: { fontWeight: 700, color: s.ok === false ? T.err : s.ok === true ? T.ok : T.fg3 } }, s.ok === false ? "✗" : s.ok === true ? "✓" : "·"),
								h("span", { style: { color: T.fg3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } },
									fmtAt(s.at) + " · " + fmtDur(s.duration_ms) + " · #" + s.number + (s.note ? " " + s.note : "")),
								h("span", { className: "__lpi-linkish", onClick: () => openSession(s), style: { marginLeft: "auto", fontSize: 11, flex: "none" } }, "查看"))
							: h("div", { style: { fontSize: 11.5, color: T.fg3 } }, "暂无会话"),
					),
				);
			};

			return h("div", { style: { display: "flex", flexDirection: "column", minHeight: "100%" } },
				h("div", { style: { flex: 1, display: "flex", flexWrap: "wrap", gap: 12, alignContent: "flex-start", paddingBottom: 12 } },
					MODEL_ROLES.map(card)),
				dirty && h("div", {
					key: "savebar",
					style: {
						position: "sticky", bottom: 0, display: "flex", alignItems: "center", gap: 12,
						padding: "8px 14px", borderTop: ".5px solid " + T.warn,
						background: "color-mix(in srgb, " + T.warn + " 12%, transparent)",
						borderRadius: "8px 8px 0 0",
					},
				},
					h("span", { style: { fontSize: 12.5, color: T.warn, fontWeight: 600 } }, "⚠ 有 " + dirtyRoles.length + " 处未保存"),
					h("span", { style: { fontSize: 11.5, color: T.fg3, flex: 1 } },
						dirtyRoles.map(r => r.role).join("、") + " 保存后下一单生效"),
					h(Btn, { kind: "ghost", disabled: busy, onClick: discard }, "放弃"),
					h(Btn, { kind: "primary", busy: busy ? "保存中…" : false, onClick: save }, "保存"),
				),
				view && h("div", {
					key: "viewer", onClick: () => setView(null),
					style: {
						position: "fixed", left: 0, top: 0, right: 0, bottom: 0, zIndex: 1200,
						background: "rgba(0,0,0,.45)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24,
					},
				},
					h("div", {
						onClick: e => e.stopPropagation(),
						style: {
							width: "min(760px, 100%)", maxHeight: "84vh", display: "flex", flexDirection: "column",
							background: T.bg, border: ".5px solid " + T.border, borderRadius: 12, overflow: "hidden",
						},
					},
						h("div", { style: { display: "flex", alignItems: "center", gap: 10, padding: "10px 16px", borderBottom: ".5px solid " + T.borderSoft, flex: "none" } },
							h("b", { style: { fontSize: 13 } }, view.title),
							h("span", { style: { flex: 1 } }),
							h("button", { className: "__lpi-b", onClick: () => setView(null), style: { cursor: "pointer", fontSize: 12, padding: "2px 8px", border: "1px solid " + T.border, borderRadius: 6, background: "transparent", color: T.fg2 } }, "✕")),
						h("div", { style: { overflowY: "auto", padding: "4px 16px 16px" } }, h(MdView, { md: view.md })),
					)),
			);
		}

		// ---------------------------------------------------------------- app shell

		function App({ initialView, initialSelect }) {
			const narrow = useNarrow();
			const [status, setStatus] = useState(null);
			const [error, setError] = useState(null);
			const [view, setView] = useState(initialView ?? "dash");
			const [busy, setBusy] = useState(null);
			const [toast, setToast] = useState(null);
			const toastTimer = useRef(null);

			const notify = useCallback(msg => {
				setToast(msg);
				clearTimeout(toastTimer.current);
				toastTimer.current = setTimeout(() => setToast(null), 5000);
			}, []);

			const refresh = useCallback(() => {
				api("status").then(s => { setStatus(s); setError(null); }).catch(e => setError(String(e.message)));
			}, []);
			useEffect(refresh, [refresh, view]);

			// 60s auto refresh while the page is mounted (agreed Q16).
			useEffect(() => {
				const t = setInterval(() => { if (view === "dash") refresh(); }, 60000);
				return () => clearInterval(t);
			}, [view, refresh]);

			const doPoll = async () => {
				setBusy("poll");
				try { const r = await api("poll"); notify(`轮询完成：见 ${r.polled}，新增 ${r.added.length}`); refresh(); }
				catch (e) { notify("轮询失败：" + e.message); }
				setBusy(null);
			};
			const doAdvance = async () => {
				if (!window.confirm("手动投递一次流水线 tick 到流水线会话？将启动下一轮 triage/fix/review（消耗真实算力）。")) return;
				setBusy("advance");
				try {
					const r = await api("advance");
					notify(r.ok ? `已投递 tick：${r.task?.title ?? ""}` : "未能投递：" + (r.reason ?? "未知原因"));
					if (r.ok) refresh();
				} catch (e) { notify("投递失败：" + e.message); }
				setBusy(null);
			};
			// L4: pause dispatch but keep recording — the superagent "pause processing"
			// switch. While paused the tick's next_action answers 'paused' and no-ops.
			const doPause = async () => {
				const target = !status?.paused;
				if (!window.confirm(target ? "暂停流水线？tick 将空转（记录类操作仍可手动执行）。" : "恢复流水线调度？")) return;
				setBusy("pause");
				try { await api("pause.set", { paused: target }); notify(target ? "流水线已暂停" : "流水线已恢复"); refresh(); }
				catch (e) { notify("操作失败：" + e.message); }
				setBusy(null);
			};
			// L8 action: reset dead effect rows to pending (backoff restarts from now).
			const doRetryDead = async () => {
				if (!window.confirm("把全部死信副作用重置为待处理？下个 tick 会按退避计划重试。")) return;
				setBusy("retry");
				try { const r = await api("effects.retry"); notify(`已重置 ${r.reset} 条死信`); refresh(); }
				catch (e) { notify("重置失败：" + e.message); }
				setBusy(null);
			};

			const segBtn = (key, label, badge) => h("button", {
				key, className: "__lpi-b",
				onClick: () => setView(key),
				style: {
					border: "none", cursor: "pointer", fontSize: 12, padding: narrow ? "4px 9px" : "4px 12px",
					borderRadius: 6, whiteSpace: "nowrap",
					background: view === key ? T.layer2 : "transparent",
					color: view === key ? T.fg : T.fg2,
					fontWeight: view === key ? 600 : 400,
					display: "inline-flex", alignItems: "center", gap: 5,
				},
			}, label, badge);

			// Page shell (main-panel mount): a pinned header block on top, one body
			// region under it (fixes 车间/配置 clipping — as a main page we own the
				// scroller; the old tab panel relied on the host's).
			const viewEl = view === "dash"
				? h(Dashboard, { key: "dash", status, refresh, onToast: notify, onAdvance: doAdvance, onRetryDead: doRetryDead, busy, narrow, onGoView: setView, initialSelect })
					: view === "shop"
						? h(WorkshopPage, { onToast: notify })
						: h(ConfigPage, { onToast: notify });
			return h("div", { className: "__lpi", style: {
				display: "flex", flexDirection: "column", height: "100%", minHeight: 0,
				fontSize: 13, color: T.fg, boxSizing: "border-box",
				fontFamily: T.font, background: T.bg,
			} },
				h("style", null, styleText),
				// topbar (UI v4): title + system status + nav + icon actions. The
				// deliver/advance action moved into the hero card; pause stays here.
				h("div", { key: "headwrap", style: {
					width: "100%", flex: "0 0 auto", padding: "8px 14px 6px",
					boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 4,
				} },
					h("div", { key: "head", style: { display: "flex", alignItems: "center", gap: 10, minWidth: 0 } },
						h("span", { style: { fontSize: 13.5, fontWeight: 700, letterSpacing: ".5px", color: T.fg, flex: "0 0 auto" } }, "流水线"),
						h("span", { style: { display: "inline-flex", alignItems: "center", gap: 10, fontSize: 11, color: T.fg3, minWidth: 0, overflow: "hidden" } },
							(() => {
								const fx = status?.effects;
								const poll = status?.config?.poll_minutes;
								const items = [];
								items.push(status?.auth?.gitlab === "token-present"
									? { ok: true, text: "GitLab", title: "GitLab token 已配置" }
									: { bad: true, text: "GitLab token 缺失", title: "到「配置」页填入 token", onClick: () => setView("config") });
								const wh = status?.webhook;
								const rw = status?.review_watch;
								if (wh?.configured) {
									if (wh.warn) items.push({
										warn: true, text: "Webhook 无事件", title: "有 pr_open 工单，但超过 2× 轮询间隔没有 webhook 事件——GitLab 侧 hook 可能没配对。点击去配置页核对。", onClick: () => setView("config") });
									else items.push({
										ok: true, text: `Webhook ${wh.count_24h ?? 0}/24h`, title: `GitLab webhook 接收正常；最近接收：${wh.last_at ?? "无"}\n事件：${Object.entries(wh.by_kind ?? {}).map(([k, v]) => `${k}×${v}`).join(", ") || "（24h 内无事件）"}` });
								} else if (rw?.seen) {
									// No-webhook deployment: the cron review-watch is the accelerant.
									const rwStale = !rw.last_ok_at || Date.now() - new Date(rw.last_ok_at).getTime() > 15 * 60_000;
									items.push(rwStale ? {
										warn: true, text: "审阅检查停摆", title: "review-watch 超过 15 分钟没有成功检查（crontab 停了？）。MR 审阅只剩 60min 轮询兑底。" } : {
										ok: true, text: "Watch 5min", title: `review-watch 正常：最近检查 ${rw.last_ok_at ?? "无"}\n有新审阅评论时立即唤醒 tick（webhook 被管理员策略禁用后的拉取替代）` });
								}
								if (fx && (fx.pending > 0 || fx.dead > 0)) items.push({
									warn: fx.dead > 0, text: `发布队列 ${fx.pending}${fx.dead ? ` · 死信 ${fx.dead}` : ""}`,
									title: fx.dead > 0 ? "write-ahead 队列有死信；点击重置为待处理，下个 tick 重试" : "write-ahead 发布队列（push/MR/邮件），退避重试中",
									onClick: fx.dead > 0 ? doRetryDead : undefined,
								});
								if (status?.publish_mode && status.publish_mode !== "auto") items.push({
									text: `发布模式 ${status.publish_mode}`, title: "publishMode=observe：只生成材料不推送；off：不发布。配置页可改。",
									onClick: () => setView("config"),
								});
								if (status?.paused) items.push({ warn: true, text: "已暂停", title: "流水线暂停中：tick 空转。点「恢复」继续。", onClick: doPause });
								for (const p of (status?.problems ?? [])) items.push({
									bad: true, text: `${PROBLEM_LABELS[p.name] ?? p.name} ×${p.fails}`, title: `${p.name}：连续失败 ${p.fails} 次\n${p.error ?? ""}`,
								});
								items.push({ text: `轮询 ${poll?.issue ?? "?"}/${poll?.review ?? "?"} min`, title: "上游 issue / MR 评论的轮询间隔" });
								return items.map((it, i) => h("span", {
									key: i, className: it.onClick ? "__lpi-linkish" : undefined, onClick: it.onClick, title: it.title,
									style: { display: "inline-flex", alignItems: "center", gap: 5, cursor: it.onClick ? "pointer" : "default", whiteSpace: "nowrap",
										color: it.bad ? T.err : it.warn ? T.warn : it.ok ? T.ok : T.fg3, fontWeight: (it.bad || it.warn) ? 600 : 400 } },
									(it.ok || it.warn || it.bad) && h(Dot, { color: it.bad ? T.err : it.warn ? T.warn : T.ok, size: 6 }),
									it.text));
							})(),
						),
						h("span", { style: { flex: 1 } }),
						h("div", { style: { display: "inline-flex", gap: 2, flex: "0 0 auto" } },
							["dash", "shop", "config"].map(k => h("button", {
								key: k, className: "__lpi-b",
								onClick: () => setView(k),
								style: {
									border: "none", cursor: "pointer", fontSize: 12, padding: "4px 10px", borderRadius: 6, whiteSpace: "nowrap",
									background: view === k ? T.layer2 : "transparent",
									color: view === k ? T.fg : T.fg2, fontWeight: view === k ? 600 : 400,
									display: "inline-flex", alignItems: "center", gap: 5,
								},
							}, k === "dash" ? "总览"
							: k === "shop" ? "车间" : "配置")),
						),
						h("div", { style: { display: "inline-flex", gap: 4, flex: "0 0 auto" } },
							h("button", { className: "__lpi-b", disabled: busy != null, onClick: refresh, title: "手动刷新（每 60s 自动刷新）",
								style: { border: "none", background: "transparent", color: T.fg2, cursor: busy != null ? "default" : "pointer", width: 26, height: 26, borderRadius: 7, fontSize: 13, opacity: busy != null ? .5 : 1 } }, "⟳"),
							h("button", { className: "__lpi-b", disabled: busy != null, onClick: doPoll, title: "轮询上游新 issue + 收内部需求单（无风险；暂停期间仍可手动执行）",
								style: { border: "none", background: busy === "poll" ? T.layer2 : "transparent", color: T.fg2, cursor: busy != null ? "default" : "pointer", width: 26, height: 26, borderRadius: 7, fontSize: 13, opacity: busy != null && busy !== "poll" ? .5 : 1 } }, busy === "poll" ? "…" : "⇣"),
							h("button", { className: "__lpi-b", disabled: busy != null, onClick: doPause, title: status?.paused ? "恢复流水线（tick 继续调度）" : "暂停流水线（tick 空转，记录类操作不受影响）",
								style: { border: "none", background: "transparent", color: status?.paused ? T.warn : T.fg2, cursor: busy != null ? "default" : "pointer", width: 26, height: 26, borderRadius: 7, fontSize: 13, opacity: busy != null ? .5 : 1 } }, status?.paused ? "▶" : "⏸"),
						),
					),
					error && h("div", { style: { color: T.err, fontSize: 12 } }, "状态加载失败：" + error),
				),
				h("div", { key: "body", style: {
					flex: "1 1 auto", minHeight: 0, overflowY: view === "dash" ? "hidden" : "auto",
					width: "100%", padding: view === "dash" ? "6px 14px 12px" : "12px 20px 20px",
					maxWidth: view === "dash" ? "none" : 1120,
					margin: view === "dash" ? 0 : "0 auto",
					boxSizing: "border-box", display: "flex", flexDirection: "column",
				} },
					viewEl,
					toast && h("div", {
						className: "__lpi-toast",
						style: {
							position: "sticky", bottom: 8, alignSelf: "center", zIndex: 10, marginTop: "auto",
							background: T.toastBg, color: T.toastFg, fontSize: 12,
							borderRadius: 8, padding: "8px 16px", boxShadow: "0 6px 24px rgba(0,0,0,.25)",
							maxWidth: "92%", whiteSpace: "pre-wrap",
						},
					}, toast),
				),
			);
		}

		// ---------------------------------------------------------------- entry

		// Mount as a global main-area panel of the host shell (the same seam the
		// host's own 自动化任务/schedule page uses): one icon row in the left rail
		// (order 11 = directly under the schedule panel) + a "main" slot entry keyed
		// by the panel id. ctx.layout.selectPanel(id) swaps the center column to us.
		const PANEL_ID = "llvm-pipeline";
		const inject = ["slots"];

		function PipelineRailIcon(props) {
			const size = props?.size ?? 18;
			// Assembly-line glyph: stations on a carrier line.
			return h("svg", {
				viewBox: "0 0 20 20", width: size, height: size, "aria-hidden": true,
				fill: "none", stroke: "currentColor", strokeWidth: 1.5,
				strokeLinecap: "round", strokeLinejoin: "round",
			}, [
				h("rect", { key: 1, x: 2, y: 8.5, width: 4.6, height: 4.6, rx: 1 }),
				h("rect", { key: 2, x: 12.5, y: 3, width: 4.5, height: 4.5, rx: 1, opacity: .75 }),
				h("rect", { key: 3, x: 12.5, y: 12.5, width: 4.5, height: 4.5, rx: 1, opacity: .75 }),
				h("path", { key: 4, d: "M6.6 10.8h2.6M10.8 5.2h1.7M10.8 14.7h1.7M10.8 5.2v9.5" }),
			]);
		}

		const ROLE_GLYPH = { gate: "🚦", worker: "🔧", checker: "🔍" };
		const ROLE_NAME = { gate: "门卫（接单判断）", worker: "工人（实现）", checker: "审查（独立复核）" };

		function apply(ctx) {
			HOST_CTX = ctx; // design-v4 C3: deep links into role sessions
			ctx.effect(() => {
				try {
					ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
						name: "sidebar.panellist",
						id: PANEL_ID,
						order: 11, // schedule (自动化任务) is 10 → we sit right below it
						label: "LLVM 流水线",
					}, PipelineRailIcon));
					ctx.slots.inject("main", () => ctx.slots.register({
						name: "main",
						key: PANEL_ID,
						// host may pass slot props through; harness uses them for deep-linking
					}, (props) => h(App, { initialView: props?.initialView, initialSelect: props?.initialSelect })));
				} catch (err) {
					console.warn("llvm-issue-workflow: slots panel registration failed:", err);
				}
			}, "llvm-pipeline: main panel");
		}

		exports.inject = inject;
		exports.apply = apply;
		return module.exports;
	},
});
