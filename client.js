// Generated from client-src/ by npm run build:client.
window.__ModuleLoader__.load({
    id: 'dsh-llvm-issue-workflow',
    factory: (require) => {
        const module = { exports: {} };
        var __create = Object.create;
        var __defProp = Object.defineProperty;
        var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
        var __getOwnPropNames = Object.getOwnPropertyNames;
        var __getProtoOf = Object.getPrototypeOf;
        var __hasOwnProp = Object.prototype.hasOwnProperty;
        var __export = (target, all) => {
          for (var name in all)
            __defProp(target, name, { get: all[name], enumerable: true });
        };
        var __copyProps = (to, from, except, desc) => {
          if (from && typeof from === "object" || typeof from === "function") {
            for (let key of __getOwnPropNames(from))
              if (!__hasOwnProp.call(to, key) && key !== except)
                __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
          }
          return to;
        };
        var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
          // If the importer is in node compatibility mode or this is not an ESM
          // file that has been converted to a CommonJS file using a Babel-
          // compatible transform (i.e. "__esModule" has not been set), then set
          // "default" to the CommonJS "module.exports" for node compatibility.
          isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
          mod
        ));
        var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

        // client-src/entry.jsx
        var entry_exports = {};
        __export(entry_exports, {
          apply: () => apply,
          inject: () => inject
        });
        module.exports = __toCommonJS(entry_exports);
        var import_react30 = __toESM(require("react"), 1);

        // client-src/app.jsx
        var import_react29 = __toESM(require("react"), 1);

        // client-src/language.jsx
        var import_react = __toESM(require("react"), 1);

        // client-src/styles.js
        var T = {
          fg: "var(--wb-ink, var(--dsw-alias-label-primary, #192437))",
          fg2: "var(--wb-muted, var(--dsw-alias-label-secondary, #576479))",
          fg3: "var(--wb-muted, var(--laep-fg3, var(--dsw-alias-label-tertiary, #667387)))",
          link: "var(--wb-accent, var(--laep-link, var(--dsw-alias-link, #315cc9)))",
          surface: "var(--wb-paper, var(--dsw-alias-bg-module-platform, #ffffff))",
          surfaceInset: "var(--wb-inset, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08)))",
          skeleton: "var(--wb-skeleton, var(--dsw-alias-bg-skeleton, rgba(128,128,128,.10)))",
          hairline: "var(--wb-line, var(--dsw-alias-border-l1, rgba(128,128,128,.14)))",
          border: "var(--wb-line-strong, var(--dsw-alias-border-l2, rgba(128,128,128,.22)))",
          borderStrong: "var(--dsw-alias-border-l3, rgba(128,128,128,.32))",
          layer1: "var(--wb-inset, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.08)))",
          layer2: "var(--wb-paper, var(--dsw-alias-bg-layer-2, #20232a))",
          hover: "var(--wb-hover, var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.10)))",
          active: "var(--wb-accent-bg, var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.16)))",
          accent: "var(--wb-accent, var(--laep-accent, var(--dsw-alias-state-business-primary, #315cc9)))",
          ok: "var(--wb-ok, var(--laep-ok, var(--dsw-alias-state-success-primary, #167651)))",
          warn: "var(--wb-attention, var(--laep-warn, var(--dsw-alias-state-warn-primary, #9a580d)))",
          err: "var(--wb-error, var(--laep-err, var(--dsw-alias-state-error-primary, #ad3734)))",
          violet: "var(--dsw-alias-state-done-primary, #8b5cf6)",
          idle: "var(--wb-muted, var(--laep-idle, var(--dsw-alias-state-idle-primary, #667387)))"
        };
        var STATUS_META = {
          pending: { color: T.idle, zh: "待执行", en: "Pending" },
          ready: { color: T.accent, zh: "就绪", en: "Ready" },
          queued: { color: T.accent, zh: "排队中", en: "Queued" },
          running: { color: T.accent, pulse: true, zh: "执行中", en: "Running" },
          processing: { color: T.accent, pulse: true, zh: "处理中", en: "Processing" },
          dispatching: { color: T.accent, pulse: true, zh: "分发中", en: "Dispatching" },
          waiting_human: { color: T.warn, glyph: "!", zh: "等待人工", en: "Needs review" },
          paused: { color: T.warn, zh: "已暂停", en: "Paused" },
          retry_wait: { color: T.warn, zh: "等待重试", en: "Retry pending" },
          inconclusive: { color: T.warn, glyph: "!", zh: "结论待定", en: "Inconclusive" },
          changes_requested: { color: T.warn, glyph: "!", zh: "要求修改", en: "Changes requested" },
          succeeded: { color: T.ok, glyph: "✓", zh: "完成", en: "Succeeded" },
          delivered: { color: T.ok, glyph: "✓", zh: "已投递", en: "Delivered" },
          passed: { color: T.ok, glyph: "✓", zh: "通过", en: "Passed" },
          approved: { color: T.ok, glyph: "✓", zh: "已批准", en: "Approved" },
          accepted: { color: T.ok, zh: "已受理", en: "Accepted" },
          resolved: { color: T.ok, glyph: "✓", zh: "已解决", en: "Resolved" },
          done: { color: T.ok, glyph: "✓", zh: "完成", en: "Done" },
          enabled: { color: T.ok, glyph: "✓", zh: "已开启", en: "Enabled" },
          disabled: { color: T.idle, zh: "已关闭", en: "Disabled" },
          active: { color: T.accent, zh: "进行中", en: "Active" },
          submitted: { color: T.accent, zh: "已提交", en: "Submitted" },
          failed: { color: T.err, glyph: "✕", zh: "失败", en: "Failed" },
          rejected: { color: T.err, glyph: "✕", zh: "拒绝", en: "Rejected" },
          blocked: { color: T.err, glyph: "✕", zh: "阻塞", en: "Blocked" },
          dead: { color: T.err, glyph: "✕", zh: "已死信", en: "Dead-lettered" },
          open: { color: T.err, glyph: "✕", zh: "未解决", en: "Open" },
          cancelled: { color: T.idle, zh: "已取消", en: "Cancelled" },
          skipped: { color: T.idle, zh: "跳过", en: "Skipped" },
          archived: { color: T.idle, zh: "已归档", en: "Archived" },
          draft: { color: T.idle, zh: "草稿", en: "Draft" },
          new: { color: T.fg2, zh: "新建", en: "New" },
          wont_fix: { color: T.idle, zh: "不修", en: "Won't fix" },
          false_positive: { color: T.idle, zh: "误报", en: "False positive" },
          accepted_risk: { color: T.warn, zh: "接受风险", en: "Accepted risk" },
          misfire_skipped: { color: T.idle, zh: "已跳过过期执行", en: "Misfire skipped" },
          never: { color: T.idle, zh: "从未执行", en: "Never run" },
          "not-runnable": { color: T.idle, zh: "不可执行", en: "Not runnable" },
          gate_ready: { color: T.ok, glyph: "✓", zh: "就绪", en: "Ready" },
          gate_blocked: { color: T.warn, glyph: "!", zh: "受阻", en: "Blocked" }
        };
        var KIND_META = {
          bug: { zh: "Bug", en: "Bug" },
          feature: { zh: "功能", en: "Feature" },
          review: { zh: "评审", en: "Review" },
          performance: { zh: "性能", en: "Performance" },
          research: { zh: "调研", en: "Research" },
          ci_failure: { zh: "CI 故障", en: "CI failure" },
          docs: { zh: "文档", en: "Docs" },
          tech_debt: { zh: "技术债", en: "Tech debt" }
        };
        var PRIORITY_META = {
          P0: {
            color: T.err,
            zh: "紧急",
            zhDesc: "核心构建或大范围代码生成错误，或安全问题；立即处理。",
            en: "Emergency",
            enDesc: "Core builds or widespread code generation are broken, or a security issue; act immediately."
          },
          P1: {
            color: T.warn,
            zh: "高",
            zhDesc: "常见路径上的错误代码生成、崩溃或关键功能回归；优先处理。",
            en: "High",
            enDesc: "Wrong code generation, crashes, or critical regressions on common paths; prioritize."
          },
          P2: {
            color: T.accent,
            zh: "普通",
            zhDesc: "影响有限且有规避方案的一般缺陷；按计划处理。",
            en: "Normal",
            enDesc: "Limited impact with a workaround; handle in the normal plan."
          },
          P3: {
            color: T.fg2,
            zh: "低",
            zhDesc: "低影响问题、文档或改进建议；有余力时处理。",
            en: "Low",
            enDesc: "Low impact, documentation, or improvement request; handle when capacity allows."
          }
        };
        var SEV_COLOR = { critical: T.err, high: T.err, medium: T.warn, low: T.fg2, info: T.fg3 };

        // client-src/format.js
        var MOCK_PREFIX_RE = /^\[MOCK\](?:\[[^\]]+\])?\s*/i;
        var WORKFLOW_FALLBACK = {
          "repo.issue-fix": ["通用仓库问题修复", "Generic repository issue fix"],
          "llvm.issue-fix": ["LLVM 问题修复", "LLVM issue fix"],
          "llvm.patch-review": ["补丁独立审查", "Independent patch review"]
        };
        var ROLE_FALLBACK = {
          engineering_manager: ["工程经理", "Engineering Manager"],
          tech_lead: ["技术负责人", "Tech Lead"],
          software_engineer: ["软件工程师", "Software Engineer"],
          llvm_tech_lead: ["LLVM 技术负责人", "LLVM Technical lead"],
          loongarch_backend_engineer: ["LoongArch 后端工程师", "LoongArch backend engineer"],
          test_engineer: ["测试工程师", "Test engineer"],
          independent_reviewer: ["独立审查员", "Independent reviewer"],
          security_reviewer: ["安全审查员", "Security reviewer"],
          delivery_automation: ["投递自动化", "Delivery automation"],
          maintainer: ["维护者", "Maintainer"]
        };
        function isMockTitle(title) {
          return /^\[MOCK\]/i.test(title ?? "");
        }
        function stripMockPrefix(title) {
          const raw = title ?? "";
          return raw.replace(MOCK_PREFIX_RE, "").trim() || raw;
        }
        function elapsedOf(run) {
          const start = run?.started_at ?? run?.created_at;
          const end = run?.finished_at ?? run?.updated_at ?? run?.created_at;
          if (!start || !end) return null;
          const ms = Date.parse(end) - Date.parse(start);
          return Number.isFinite(ms) && ms >= 0 ? ms : null;
        }
        function formatElapsed(ms) {
          if (ms == null) return null;
          if (ms < 1e3) return `${ms} ms`;
          if (ms < 6e4) return `${(ms / 1e3).toFixed(1)} s`;
          const minutes = Math.floor(ms / 6e4);
          const seconds = Math.round(ms % 6e4 / 1e3);
          if (minutes < 60) return `${minutes}m ${seconds}s`;
          const hours = Math.floor(minutes / 60);
          return `${hours}h ${minutes % 60}m`;
        }
        function attemptUsage(attempt) {
          return attempt?.output?.execution_evidence?.usage ?? null;
        }
        function sumTasksUsage(tasks) {
          let input = 0;
          let output = 0;
          let seen = false;
          for (const task of tasks ?? []) {
            for (const attempt of task.attempts ?? []) {
              const usage = attemptUsage(attempt);
              if (!usage) continue;
              input += Number(usage.input_tokens ?? 0);
              output += Number(usage.output_tokens ?? 0);
              seen = true;
            }
          }
          return seen ? { input_tokens: input, output_tokens: output } : null;
        }
        function workflowLabel(workflowId, wfs, lang) {
          if (!workflowId) return lang === "en" ? "Workflow" : "工作流";
          const match = (wfs ?? []).find((w) => w.id === workflowId);
          if (match?.name) return match.name;
          const fallback = WORKFLOW_FALLBACK[workflowId];
          return fallback ? fallback[lang === "en" ? 1 : 0] : workflowId;
        }
        function roleLabel(roleId, roles, lang) {
          if (!roleId) return "Agent";
          const match = (roles ?? []).find((r) => r.id === roleId);
          if (match?.name) return match.name;
          const fallback = ROLE_FALLBACK[roleId];
          if (fallback) return fallback[lang === "en" ? 1 : 0];
          return roleId.replaceAll("_", " ");
        }
        function splitFilePath(filePath) {
          const fp = String(filePath ?? "");
          const cut = fp.lastIndexOf("/");
          return cut >= 0 ? { dir: fp.slice(0, cut + 1), base: fp.slice(cut + 1) } : { dir: "", base: fp };
        }
        function groupSessionsByRun(sessions) {
          const byRun = /* @__PURE__ */ new Map();
          for (const row of sessions ?? []) {
            const runKey = row.run_id ?? `work-item:${row.work_item_id ?? "unlinked"}`;
            if (!byRun.has(runKey))
              byRun.set(runKey, {
                key: runKey,
                runId: row.run_id ?? null,
                byTask: /* @__PURE__ */ new Map(),
                rows: []
              });
            const group = byRun.get(runKey);
            group.rows.push(row);
            const taskKey = row.task_id ?? row.role ?? row.agent_role ?? "agent";
            if (!group.byTask.has(taskKey)) group.byTask.set(taskKey, []);
            group.byTask.get(taskKey).push(row);
          }
          return [...byRun.values()].map((group) => ({
            key: group.key,
            runId: group.runId,
            first: group.rows[0],
            count: group.rows.length,
            tasks: [...group.byTask.entries()].map(([taskKey, rows]) => ({ taskKey, rows }))
          }));
        }
        function groupTimelineEvents(events) {
          const timeline = [];
          const groups = /* @__PURE__ */ new Map();
          for (const event of events ?? []) {
            if (event.type !== "TaskTransitioned") {
              timeline.push(event);
              continue;
            }
            let group = groups.get(event.aggregate_id);
            if (!group) {
              group = {
                id: `task-progress:${event.aggregate_id}`,
                type: "TaskTransitionGroup",
                aggregate_id: event.aggregate_id,
                occurred_at: event.occurred_at,
                timeline_events: []
              };
              groups.set(event.aggregate_id, group);
            }
            group.occurred_at = event.occurred_at;
            group.timeline_events.push(event);
          }
          timeline.push(...groups.values());
          timeline.sort((a, b) => Date.parse(b.occurred_at ?? 0) - Date.parse(a.occurred_at ?? 0));
          return timeline;
        }

        // client-src/language.jsx
        var AUDIT_LABEL = {
          "work_item.create": ["工单已创建", "Work item created"],
          "work_item.cancel": ["工单已取消", "Work item cancelled"],
          "work_item.workspace_provision": ["已准备工作区", "Workspace provisioned"],
          "workflow.start": ["运行已启动", "Run started"],
          "workflow.cancel": ["运行已取消", "Run cancelled"],
          "workflow.queued": ["运行已入队", "Run queued"],
          "workflow.running": ["运行已开始", "Run running"],
          "workflow.paused": ["运行已暂停", "Run paused"],
          "workflow.waiting_human": ["运行等待人工", "Run awaiting review"],
          "workflow.publish": ["工作流已发布", "Workflow published"],
          "workflow.run_requested": ["已请求运行", "Run requested"],
          "patchset.create": ["补丁集已创建", "Patch set created"],
          "delivery.request": ["已请求投递", "Delivery requested"],
          "delivery.record": ["已记录投递", "Delivery recorded"],
          "schedule.create": ["计划已创建", "Schedule created"],
          "schedule.update": ["计划已更新", "Schedule updated"],
          "schedule.delete": ["计划已删除", "Schedule deleted"],
          "knowledge.create": ["知识条目已创建", "Knowledge entry created"],
          "knowledge.update": ["知识条目已更新", "Knowledge entry updated"],
          "knowledge.approve": ["知识条目已通过", "Knowledge entry approved"],
          "knowledge.archive": ["知识条目已归档", "Knowledge entry archived"],
          "dsh-task.create": ["DSH 任务已创建", "DSH task created"],
          "worktree.reclaim": ["工作区已回收", "Worktree reclaimed"],
          "automation.settings.update": ["自动化设置已更新", "Automation settings updated"],
          "gitlab.config": ["GitLab 配置已更新", "GitLab settings updated"],
          "gitlab.token": ["GitLab Token 已更新", "GitLab token updated"],
          "action_approval.create": ["已创建动作审批", "Action approval created"],
          "action_approval.decide": ["动作审批已裁决", "Action approval decided"],
          "webhook.rules.update": ["Webhook 规则已更新", "Webhook rules updated"],
          "webhook.receive": ["收到 Webhook 事件", "Webhook received"],
          "mock.scenario.seed": ["模拟场景已初始化", "Mock scenario seeded"],
          "mock.knowledge.seed": ["模拟知识条目已初始化", "Mock knowledge seeded"],
          "mock.fixture_set.seed": ["模拟夹具集已初始化", "Mock fixture set seeded"]
        };
        var EVENT_LABEL = {
          WorkItemCreated: ["工单已创建", "Work item created"],
          WorkItemCancelled: ["工单已取消", "Work item cancelled"],
          WorkItemWorkspaceProvisioned: ["工作区已就绪", "Workspace provisioned"],
          WorkflowRunStarted: ["运行已启动", "Run started"],
          WorkflowRunCancelled: ["运行已取消", "Run cancelled"],
          WorkflowRunPaused: ["运行已暂停", "Run paused"],
          WorkflowRunQueued: ["运行已排队", "Run queued"],
          WorkflowRunReadyForExecution: ["运行待执行", "Run ready for execution"],
          TaskTransitioned: ["步骤状态变更", "Step transitioned"],
          TaskTransitionGroup: ["步骤进度", "Step progress"],
          TaskLeaseExpired: ["步骤租约过期", "Step lease expired"],
          PatchSetCreated: ["补丁已生成", "Patch set created"],
          ReviewSubmitted: ["审查已提交", "Review submitted"],
          FindingResolved: ["审查发现已处理", "Finding resolved"],
          QualityCheckRecorded: ["质量检查已记录", "Quality check recorded"],
          ApprovalRecorded: ["审批已记录", "Approval recorded"],
          GitlabDeliveryRequested: ["已请求 GitLab 投递", "GitLab delivery requested"],
          GitlabMrRecorded: ["Merge Request 已登记", "Merge Request recorded"],
          GitlabDeliveryReconciled: ["投递已对账", "Delivery reconciled"],
          OutboxDelivered: ["事件已投递", "Event delivered"],
          OutboxDeliveryDeferred: ["投递已延后", "Delivery deferred"],
          OutboxDeadLettered: ["投递已死信", "Delivery dead-lettered"],
          OutboxRetryRequested: ["已请求重试投递", "Delivery retry requested"],
          ScheduleCreated: ["调度已创建", "Schedule created"],
          ScheduleUpdated: ["调度已更新", "Schedule updated"],
          ScheduleDeleted: ["调度已删除", "Schedule deleted"],
          ScheduleMisfireSkipped: ["过期执行已跳过", "Misfire skipped"],
          ScheduleRunDelivered: ["调度已执行", "Schedule run delivered"],
          ScheduleRunFailed: ["调度执行失败", "Schedule run failed"],
          KnowledgeEntryCreated: ["知识条目已创建", "Knowledge entry created"],
          KnowledgeEntryUpdated: ["知识条目已更新", "Knowledge entry updated"],
          KnowledgeEntryApproved: ["知识条目已批准", "Knowledge entry approved"],
          KnowledgeEntryArchived: ["知识条目已归档", "Knowledge entry archived"],
          AutomationSettingsUpdated: ["自动化设置已更新", "Automation settings updated"],
          ActionApprovalRequested: ["请求高危动作审批", "Action approval requested"],
          ActionApprovalDecided: ["高危动作审批已裁决", "Action approval decided"],
          WebhookTriggered: ["Webhook 触发工作流", "Webhook triggered workflow"],
          MockFixtureSetSeeded: ["模拟夹具集已初始化", "Mock fixture set seeded"]
        };
        var I18N = {
          dash: ["总览", "Overview"],
          issues: ["工单中心", "Issue Center"],
          runs: ["工作流运行", "Workflow Runs"],
          review: ["代码审查", "Code Review"],
          workflows: ["工作流与角色", "Workflows & Agents"],
          schedules: ["定时任务", "Schedules"],
          sessions: ["AI 会话", "AI Sessions"],
          knowledge: ["知识库", "Knowledge Base"],
          analytics: ["分析", "Analytics"],
          logs: ["可观测性", "Observability"],
          settings: ["设置", "Settings"],
          detail: ["工单详情", "Issue details"],
          back: ["返回工单列表", "Back to issues"],
          refresh: ["刷新", "Refresh"],
          newWorkItem: ["新建工单", "New work item"],
          cancel: ["取消", "Cancel"],
          delete: ["删除", "Delete"],
          retry: ["重试", "Retry"],
          pause: ["暂停", "Pause"],
          resume: ["恢复", "Resume"],
          cancelRun: ["取消运行", "Cancel run"],
          retryRun: ["重新运行", "Retry run"],
          collapse: ["收起", "Collapse"],
          overview: ["概览", "Overview"],
          changes: ["代码变更", "Code changes"],
          conversations: ["关联会话", "Related sessions"],
          history: ["状态与事件历史", "Status & event history"],
          flow: ["执行流程图", "Execution flow"],
          created: ["创建时间", "Created"],
          updated: ["最近更新", "Updated"],
          owner: ["负责人", "Owner"],
          tools: ["工具权限", "Tool permissions"],
          forbidden: ["禁止操作", "Forbidden actions"],
          openSession: ["查看对话", "Open conversation"],
          noSession: ["此步骤尚未关联会话", "No session is linked to this step yet"],
          status: ["状态", "Status"],
          priority: ["优先级", "Priority"],
          kind: ["类型", "Type"],
          task: ["步骤", "Step"],
          timeline: ["时间线", "Timeline"],
          noHistory: ["暂无历史事件。", "No history events yet."],
          noChanges: ["尚无代码变更。", "No code changes have been recorded."],
          copyTarget: ["复制 DSH 会话入口", "Copy DSH session entry"],
          conversationUnavailable: [
            "当前 DSH 适配器未暴露完整原始消息流；下方展示任务状态、输入输出与事件。",
            "The current DSH adapter does not expose the full raw message stream. Task state, input/output and available events are shown below."
          ],
          logsExplain: [
            "系统内部运行与状态变化的事实记录，用于定位故障和还原执行顺序。",
            "Operational facts about runtime behavior and state transitions. Use these records to diagnose failures and reconstruct execution order."
          ],
          auditExplain: [
            "用户或系统执行的管理操作记录，用于回答谁在何时对哪个对象做了什么。",
            "Administrative actions performed by a person or system: who did what to which object, and when."
          ],
          eventsExplain: [
            "领域事件驱动工作流和状态同步；它不是 Agent 对话。",
            "Domain events drive workflow state and synchronization. They are not Agent conversations."
          ],
          outboxExplain: [
            "待投递的后台事件队列；失败事件可重试，dead 表示达到重试上限。",
            "Background delivery queue. Failed messages can be retried; dead means the retry limit was reached."
          ],
          wtOpenHint: [
            "Diff / 文件在 better-sidebar 侧栏打开；要求当前会话工作区位于本仓库检出（主检出或其任一 worktree）内。",
            "Diff / File open in the better-sidebar sidebar; the active session workspace must be inside this repository checkout (main checkout or any of its worktrees)."
          ],
          wtSidebarDiff: ["侧栏 Diff", "Sidebar diff"],
          workspaceNote: [
            "变更产物以 PatchSet 快照为准（refs/laep/patchsets）；工作树在每次尝试后复位基线。",
            "Artifacts live in PatchSet snapshots (refs/laep/patchsets); the workspace resets to baseline after each attempt."
          ],
          wtAuditTitle: ["工作树对账", "Worktree audit"],
          wtStatusReferenced: ["引用中", "Referenced"],
          wtStatusOrphan: ["孤儿", "Orphan"],
          wtStatusOrphanDirty: ["脏孤儿（需人工）", "Dirty orphan (needs human)"],
          wtReclaimBtn: ["回收", "Reclaim"],
          wtReclaimed: ["工作树已回收", "Worktree reclaimed"],
          wtOrphanDirtyHint: [
            "脏树永不自动回收；请人工检查后手动清理。",
            "Dirty trees are never auto-reclaimed; inspect and clean up manually."
          ],
          wtAuditEmpty: ["尚未对账；点击刷新拉取。", "No audit yet; click refresh to pull."],
          recentActivity: ["最近活动", "Recent activity"],
          gitlabDelivery: ["GitLab 投递", "GitLab deliveries"],
          tokenUsage: ["Token 用量", "Token usage"],
          rawEvent: ["原始事件", "Raw event"],
          mergeRequest: ["合并请求", "Merge Request"],
          retryCount: ["重试次数", "Retries"],
          noDeliveries: ["暂无投递记录。", "No delivery records yet."],
          noActivity: ["暂无活动。", "No activity yet."],
          elapsed: ["总耗时", "Elapsed"],
          stepProgress: ["步骤完成度", "Step progress"],
          deliveryRetry: ["重试投递", "Retry delivery"],
          apiLiveness: [
            "仅表示 API 存活，不代表各集成与执行器健康。",
            "Reflects API liveness only; it does not claim every integration or worker is healthy."
          ],
          workItems: ["工程工单", "Work items"],
          workflowRuns: ["工作流运行", "Workflow runs"],
          patchSets: ["PatchSet", "Patch sets"],
          pendingHuman: ["待人工", "Needs review"],
          running: ["执行中", "Running"],
          sessionCount: ["会话记录", "Sessions captured"],
          notRecorded: ["未记录", "Not recorded"],
          usageNotCaptured: ["未采集", "Unavailable"],
          runSuccessRate: ["运行成功率", "Run success rate"],
          workItemStatus: ["工单状态分布", "Work item status"],
          runStatus: ["运行状态分布", "Run status"],
          taskStatus: ["步骤状态分布", "Task status"],
          qualityChecks: ["质量检查", "Quality checks"],
          passRate: ["通过率", "Pass rate"],
          checkCount: ["检查总数", "Checks"],
          analyticsNote: [
            "统计基于 LAEP 持久化数据。",
            "Statistics are derived from LAEP persisted data."
          ],
          noData: ["暂无数据。", "No data yet."],
          confirmCancelRun: [
            "确认取消该 Run？取消会阻止后续任务；已经启动的 DSH 子会话可能继续运行到当前调用结束，其迟到结果会被忽略。",
            "Cancel this Run? No further tasks will start. Already-running DSH subagents may finish their current call; late results will be ignored."
          ]
        };
        function pick(pair, lang, fallback = "") {
          if (!pair) return fallback;
          return lang === "en" ? pair[1] ?? pair[0] : pair[0];
        }
        function relTime(iso, lang) {
          if (!iso) return "";
          const ms = Date.now() - new Date(iso).getTime();
          const m = Math.round(ms / 6e4);
          if (m < 1) return lang === "en" ? "just now" : "刚刚";
          if (m < 60) return lang === "en" ? `${m} min ago` : `${m} 分钟前`;
          const hr = Math.round(m / 60);
          if (hr < 24) return lang === "en" ? `${hr} hr ago` : `${hr} 小时前`;
          const days = Math.round(hr / 24);
          return lang === "en" ? `${days} day${days > 1 ? "s" : ""} ago` : `${days} 天前`;
        }
        function fmtTime(iso, lang) {
          return iso ? new Date(iso).toLocaleString(lang === "zh" ? "zh-CN" : "en-US") : "";
        }
        function statusLabel(value, lang) {
          if (!value) return "";
          const meta = STATUS_META[value];
          if (!meta) return value;
          return lang === "en" ? meta.en : meta.zh;
        }
        function eventSummary(event, tasks, lang) {
          const payload = event?.payload ?? {};
          const label = (value) => statusLabel(value, lang);
          switch (event?.type) {
            case "TaskTransitionGroup": {
              const task = (tasks ?? []).find((row) => row.id === event.aggregate_id);
              const chain = (event.timeline_events ?? []).map(
                (row) => `${label(row.payload?.from) || row.payload?.from || "—"} → ${label(row.payload?.to) || row.payload?.to || "—"}`
              ).join(" → ");
              return [task?.title ?? event.aggregate_id ?? "", chain].filter(Boolean).join(" · ");
            }
            case "TaskTransitioned": {
              const task = (tasks ?? []).find((row) => row.id === event.aggregate_id);
              const name = task?.title ?? payload.task_id ?? event.aggregate_id ?? "";
              const from = label(payload.from) || payload.from || "—";
              const to = label(payload.to) || payload.to || "—";
              return `${name} · ${from} → ${to}`;
            }
            case "WorkflowRunStarted":
            case "WorkflowRunReadyForExecution":
            case "WorkflowRunQueued":
            case "WorkflowRunPaused":
            case "WorkflowRunCancelled":
              return [
                payload.workflow_id ?? event.aggregate_id,
                payload.version ? `v${payload.version}` : null
              ].filter(Boolean).join(" · ");
            case "QualityCheckRecorded":
              return [payload.check_type, label(payload.status) || payload.status].filter(Boolean).join(" · ");
            case "ApprovalRecorded":
              return [payload.actor_role, label(payload.decision) || payload.decision].filter(Boolean).join(" · ");
            case "ReviewSubmitted":
              return label(payload.status) || payload.status || "";
            case "FindingResolved":
              return label(payload.resolution) || payload.resolution || "";
            case "GitlabMrRecorded":
              return payload.mr_url ?? payload.url ?? payload.iid ?? "";
            case "ScheduleRunFailed":
              return payload.error ?? payload.reason ?? "";
            case "TaskLeaseExpired":
              return payload.lease_owner ?? payload.owner ?? "";
            default:
              return payload.summary ?? payload.reason ?? payload.title ?? payload.status ?? payload.action ?? "";
          }
        }
        var LanguageContext = (0, import_react.createContext)(null);
        function LanguageProvider({ children }) {
          const [lang, setLang] = (0, import_react.useState)(() => {
            try {
              return localStorage.getItem("laep-lang") === "en" ? "en" : "zh";
            } catch {
              return "zh";
            }
          });
          const setLanguage = (0, import_react.useCallback)((next) => {
            setLang(next);
            try {
              localStorage.setItem("laep-lang", next);
            } catch {
            }
          }, []);
          const locale = (0, import_react.useMemo)(() => {
            const bi = (zh, en) => lang === "en" ? en : zh;
            const t = (key, vars) => {
              let out = pick(I18N[key], lang, key);
              if (vars) {
                for (const [k, v] of Object.entries(vars)) {
                  out = out.replaceAll(`{${k}}`, String(v));
                }
              }
              return out;
            };
            return {
              lang,
              setLanguage,
              bi,
              t,
              fmtTime: (iso) => fmtTime(iso, lang),
              relTime: (iso) => relTime(iso, lang),
              statusLabel: (value) => statusLabel(value, lang),
              kindLabel: (kind) => {
                const meta = KIND_META[kind];
                return meta ? lang === "en" ? meta.en : meta.zh : kind ?? "";
              },
              priorityLabel: (priority) => {
                const meta = PRIORITY_META[priority] ?? PRIORITY_META.P2;
                return lang === "en" ? meta.en : meta.zh;
              },
              priorityDesc: (priority) => {
                const meta = PRIORITY_META[priority] ?? PRIORITY_META.P2;
                return lang === "en" ? meta.enDesc : meta.zhDesc;
              },
              auditAction: (action) => pick(AUDIT_LABEL[action], lang, action ?? ""),
              eventLabel: (type) => pick(EVENT_LABEL[type], lang, type ?? ""),
              eventSummary: (event, tasks) => eventSummary(event, tasks, lang),
              duration: (ms) => formatElapsed(ms) ?? bi("未采集", "Unavailable")
            };
          }, [lang, setLanguage]);
          return /* @__PURE__ */ import_react.default.createElement(LanguageContext.Provider, { value: locale }, children);
        }
        function useLanguage() {
          return (0, import_react.useContext)(LanguageContext);
        }

        // client-src/workspace-state.js
        var import_react4 = __toESM(require("react"), 1);

        // client-src/hooks.js
        var import_react3 = require("react");

        // client-src/host.jsx
        var import_react2 = __toESM(require("react"), 1);

        // client-src/modules/host-api.js
        function createLaepHostApi({ documentRef = document, fetchImpl = fetch } = {}) {
          function directoryBase() {
            const url = new URL(documentRef.baseURI || "http://dsh.internal/", "http://dsh.internal/");
            url.search = "";
            url.hash = "";
            if (!url.pathname.endsWith("/")) url.pathname += "/";
            return url;
          }
          async function api(path, opts = {}) {
            const res = await fetchImpl(new URL("laep/api/" + path, directoryBase()), {
              method: opts.method || (opts.body ? "POST" : "GET"),
              signal: opts.signal,
              headers: { "content-type": "application/json", ...opts.headers || {} },
              body: opts.body ? JSON.stringify(opts.body) : void 0
            });
            let payload;
            try {
              payload = await res.json();
            } catch {
              payload = { error: `HTTP ${res.status}` };
            }
            if (!res.ok) throw new Error(payload.error || `HTTP ${res.status}`);
            return payload;
          }
          return { directoryBase, api };
        }

        // client-src/host.jsx
        var HostContext = (0, import_react2.createContext)(null);
        function loadPrimitives() {
          try {
            return require("@deepseek-ai/dsh-client-ui-primitives");
          } catch {
            return null;
          }
        }
        function loadPortal() {
          try {
            return require("react-dom").createPortal ?? null;
          } catch {
            return null;
          }
        }
        function HostProvider({ ctx, children }) {
          const host = (0, import_react2.useMemo)(
            () => ({
              ...createLaepHostApi(),
              primitives: loadPrimitives(),
              createPortal: loadPortal(),
              betterSidebarService() {
                try {
                  return ctx?.get?.("betterSidebar") ?? null;
                } catch {
                  return null;
                }
              }
            }),
            [ctx]
          );
          return /* @__PURE__ */ import_react2.default.createElement(HostContext.Provider, { value: host }, children);
        }
        function useHost() {
          return (0, import_react2.useContext)(HostContext);
        }

        // client-src/hooks.js
        function useNarrow(panelRef) {
          const [narrow, setNarrow] = (0, import_react3.useState)(true);
          (0, import_react3.useEffect)(() => {
            const panel = panelRef.current;
            if (!panel) return void 0;
            const measure = () => setNarrow(panel.clientWidth < 760);
            measure();
            const observer = new ResizeObserver(measure);
            observer.observe(panel);
            return () => observer.disconnect();
          }, [panelRef]);
          return narrow;
        }
        var sessionPath = (row) => `sessions/by-id/${encodeURIComponent(row.id)}`;
        var WORKSPACE_RESOURCES = {
          cc: "command-center",
          workItems: "work-items?limit=500",
          health: "health",
          packs: "packs",
          executors: "executors",
          verifiers: "verifiers",
          skills: "skills",
          subagents: "subagents",
          actionApprovals: "action-approvals",
          webhookRules: "webhooks/rules",
          webhookLogs: "webhooks/logs",
          wfs: "workflows",
          roles: "roles",
          promptFiles: "prompts",
          laepTemplate: "prompts/laep",
          schedules: "schedules",
          automations: "automations",
          automationRuns: "automation-runs",
          gitlabConfig: "integrations/gitlab",
          sessions: "sessions",
          dshSchedules: "integrations/dsh-schedules",
          analytics: "analytics",
          runs: "runs?limit=200",
          auditRows: "audit?limit=100",
          eventRows: "events?limit=100",
          scheduleRuns: "schedule-runs",
          knowledgeEntries: "knowledge?status=all",
          automation: "automation",
          waitingQueue: "runs?status=waiting_human&limit=5",
          deliveries: "deliveries"
        };
        var PAGE_RESOURCES = {
          dash: ["cc", "health", "waitingQueue", "deliveries", "actionApprovals"],
          issues: ["workItems", "roles"],
          runs: ["cc", "workItems", "runs"],
          review: ["cc", "workItems"],
          workflows: ["wfs", "roles", "promptFiles", "laepTemplate", "sessions", "skills"],
          automations: ["automations", "automationRuns"],
          schedules: ["schedules", "wfs", "dshSchedules", "scheduleRuns"],
          sessions: ["sessions", "roles"],
          knowledge: ["knowledgeEntries"],
          analytics: ["analytics"],
          logs: ["cc", "auditRows", "eventRows", "subagents", "actionApprovals"],
          settings: ["cc", "gitlabConfig", "automation", "webhookRules", "webhookLogs"]
        };
        function useWorkspaceData(view) {
          const { api, directoryBase } = useHost();
          const [data, setData] = (0, import_react3.useState)({});
          const [failures, setFailures] = (0, import_react3.useState)([]);
          const [refreshing, setRefreshing] = (0, import_react3.useState)(true);
          const request = (0, import_react3.useRef)(null);
          const viewRef = (0, import_react3.useRef)(view);
          viewRef.current = view;
          const refresh = (0, import_react3.useCallback)(
            ({ afterWrite = false } = {}) => {
              if (request.current && !afterWrite) return request.current.promise;
              request.current?.abort();
              const controller = new AbortController();
              request.current = controller;
              setRefreshing(true);
              controller.promise = (async () => {
                const activeView = viewRef.current;
                const keys = /* @__PURE__ */ new Set([
                  ...PAGE_RESOURCES[activeView] ?? PAGE_RESOURCES.dash,
                  "wfs",
                  "packs",
                  "executors",
                  "verifiers"
                ]);
                const resources = [...keys].map((key) => [key, WORKSPACE_RESOURCES[key]]);
                const results = await Promise.allSettled(
                  resources.map(([, path]) => api(path, { signal: controller.signal }))
                );
                if (controller.signal.aborted) return;
                const updated = {};
                const errors = [];
                results.forEach((result, index) => {
                  const [key, path] = resources[index];
                  if (result.status === "fulfilled") updated[key] = result.value;
                  else {
                    errors.push(path + " — " + String(result.reason?.message ?? result.reason));
                  }
                });
                setData((previous) => ({ ...previous, ...updated }));
                setFailures(errors);
                if (request.current === controller) {
                  setRefreshing(false);
                  request.current = null;
                }
              })();
              return controller.promise;
            },
            [api]
          );
          (0, import_react3.useEffect)(() => {
            const onEvent = () => refresh();
            const timer = setInterval(onEvent, 2e4);
            let stream;
            try {
              stream = new EventSource(new URL("laep/api/events/stream", directoryBase()));
              stream.addEventListener("domain", onEvent);
            } catch {
            }
            return () => {
              clearInterval(timer);
              stream?.close();
              request.current?.abort();
              request.current = null;
            };
          }, [directoryBase, refresh]);
          (0, import_react3.useEffect)(() => {
            refresh({ afterWrite: true });
          }, [view, refresh]);
          const setAutomation = (0, import_react3.useCallback)(
            (automation) => setData((previous) => ({ ...previous, automation })),
            []
          );
          return { data, failures, refresh, refreshing, setAutomation };
        }
        function useAbortableCache(pathFor, onError) {
          const { api } = useHost();
          const [items, setItems] = (0, import_react3.useState)({});
          const itemsRef = (0, import_react3.useRef)(items);
          itemsRef.current = items;
          const inflight = (0, import_react3.useRef)(/* @__PURE__ */ new Map());
          const abort = (0, import_react3.useCallback)((id) => {
            inflight.current.get(id)?.abort();
            inflight.current.delete(id);
          }, []);
          const abortAll = (0, import_react3.useCallback)(() => {
            for (const controller of inflight.current.values()) controller.abort();
            inflight.current.clear();
          }, []);
          (0, import_react3.useEffect)(() => abortAll, [abortAll]);
          const load = (0, import_react3.useCallback)(
            async (id, { force = false, silent = false } = {}) => {
              if (!id) return null;
              if (!force && (itemsRef.current[id] || inflight.current.has(id))) {
                return itemsRef.current[id] ?? null;
              }
              if (force) abort(id);
              const controller = new AbortController();
              inflight.current.set(id, controller);
              try {
                const detail = await api(pathFor(id), { signal: controller.signal });
                if (controller.signal.aborted) return null;
                setItems((prev) => ({ ...prev, [id]: detail }));
                return detail;
              } catch (error) {
                if (!controller.signal.aborted && !silent && onError) onError(error);
                return null;
              } finally {
                if (inflight.current.get(id) === controller) inflight.current.delete(id);
              }
            },
            [api, pathFor, abort, onError]
          );
          return { items, load, abort, abortAll };
        }
        function useAbortableValue(onError) {
          const { api } = useHost();
          const [value, setValue] = (0, import_react3.useState)(null);
          const active = (0, import_react3.useRef)(null);
          const abort = (0, import_react3.useCallback)(() => {
            active.current?.abort();
            active.current = null;
          }, []);
          (0, import_react3.useEffect)(() => abort, [abort]);
          const load = (0, import_react3.useCallback)(
            async (path, { reset = false, errorPrefix } = {}) => {
              abort();
              const controller = new AbortController();
              active.current = controller;
              if (reset) setValue(null);
              try {
                const result = await api(path, { signal: controller.signal });
                if (controller.signal.aborted) return null;
                setValue(result);
                return result;
              } catch (error) {
                if (!controller.signal.aborted && onError) {
                  const msg = String(error.message ?? error);
                  onError(errorPrefix ? errorPrefix + msg : msg);
                }
                return null;
              } finally {
                if (active.current === controller) active.current = null;
              }
            },
            [api, abort, onError]
          );
          return { value, setValue, load, abort };
        }

        // client-src/workspace-state.js
        var WorkspaceContext = (0, import_react4.createContext)(null);
        var runPath = (id) => `runs/${id}`;
        var patchPath = (id) => `patchsets/${id}`;
        function WorkspaceProvider({ children }) {
          const { bi, t } = useLanguage();
          const panelRef = (0, import_react4.useRef)(null);
          const narrow = useNarrow(panelRef);
          const [view, setPage] = (0, import_react4.useState)("dash");
          const mainScrollRef = (0, import_react4.useRef)(null);
          const queueReturn = (0, import_react4.useRef)(null);
          const currentIssue = (0, import_react4.useRef)(null);
          const [activePack, setActivePack] = (0, import_react4.useState)("all");
          const [selectedWorkItem, selectWorkItem] = (0, import_react4.useState)(null);
          const [issueTarget, setIssueTarget] = (0, import_react4.useState)(null);
          const [issueLoading, setIssueLoading] = (0, import_react4.useState)(false);
          const [issueError, setIssueError] = (0, import_react4.useState)(false);
          const latestIssueRequest = (0, import_react4.useRef)(null);
          const [selectedTask, setSelectedTask] = (0, import_react4.useState)(null);
          const [deliverySession, setDeliverySession] = (0, import_react4.useState)(null);
          const [selectedSession, setSelectedSession] = (0, import_react4.useState)(null);
          const [sessionReturn, setSessionReturn] = (0, import_react4.useState)(null);
          const [expanded, setExpanded] = (0, import_react4.useState)({});
          const expandedRef = (0, import_react4.useRef)(expanded);
          expandedRef.current = expanded;
          const [creating, setCreating] = (0, import_react4.useState)(false);
          const [checkpointDrafts, setCheckpointDrafts] = (0, import_react4.useState)({});
          const [busy, setBusy] = (0, import_react4.useState)(null);
          const [toast, setToast] = (0, import_react4.useState)("");
          const toastTimer = (0, import_react4.useRef)(null);
          (0, import_react4.useEffect)(() => () => clearTimeout(toastTimer.current), []);
          const say = (0, import_react4.useCallback)((msg) => {
            setToast(msg);
            clearTimeout(toastTimer.current);
            toastTimer.current = setTimeout(() => setToast(""), 3500);
          }, []);
          const onError = (0, import_react4.useCallback)((error) => say(String(error?.message ?? error)), [say]);
          const { data, failures, refresh, refreshing, setAutomation } = useWorkspaceData(view);
          const runCache = useAbortableCache(runPath, onError);
          const patchCache = useAbortableCache(patchPath, onError);
          const issueLoader = useAbortableValue(say);
          const sessionLoader = useAbortableValue(say);
          const drawerLoader = useAbortableValue(say);
          const closeWorkItem = (0, import_react4.useCallback)(() => {
            currentIssue.current = null;
            latestIssueRequest.current = null;
            issueLoader.abort();
            drawerLoader.abort();
            selectWorkItem(null);
            setIssueTarget(null);
            setSelectedTask(null);
            setDeliverySession(null);
          }, [issueLoader.abort, drawerLoader.abort]);
          const setView = (0, import_react4.useCallback)((next) => {
            if (currentIssue.current) closeWorkItem();
            if (next !== view) queueReturn.current = null;
            setPage(next);
          }, [closeWorkItem, view]);
          const act = (0, import_react4.useCallback)(
            async (label, fn) => {
              setBusy(label);
              try {
                const out = await fn();
                await refresh({ afterWrite: true });
                say(out?.summary || `${label} ${bi("完成", "completed")}`);
                return out;
              } catch (error) {
                say(`${label} ${bi("失败：", "failed: ")}${String(error.message ?? error)}`);
                return null;
              } finally {
                setBusy(null);
              }
            },
            [refresh, say, bi]
          );
          const reloadRun = (0, import_react4.useCallback)(
            (id) => runCache.load(id, { force: true, silent: true }),
            [runCache.load]
          );
          const loadPatch = (0, import_react4.useCallback)((id) => patchCache.load(id), [patchCache.load]);
          const reloadPatch = (0, import_react4.useCallback)(
            (id) => patchCache.load(id, { force: true, silent: true }),
            [patchCache.load]
          );
          const togglePatch = (0, import_react4.useCallback)(
            (id) => {
              const nextOpen = !expandedRef.current[id];
              setExpanded((prev) => ({ ...prev, [id]: nextOpen }));
              if (!nextOpen) patchCache.abort(id);
              else patchCache.load(id);
            },
            [patchCache.abort, patchCache.load]
          );
          const openWorkItem = (0, import_react4.useCallback)(
            async (id, section = "overview", patchId = null, runId = null, { reload = false } = {}) => {
              if (!id) return;
              if (!currentIssue.current) {
                const focus = document.activeElement;
                const list = focus?.closest(".laep-run-options");
                queueReturn.current = {
                  top: mainScrollRef.current?.scrollTop ?? 0,
                  focus,
                  list,
                  listTop: list?.scrollTop ?? 0
                };
              }
              const sameItem = currentIssue.current === id;
              currentIssue.current = id;
              setIssueTarget({ section, patchId, runId });
              if (sameItem && !reload) return;
              selectWorkItem(id);
              setSelectedTask(null);
              const request = {};
              latestIssueRequest.current = request;
              setIssueLoading(true);
              setIssueError(false);
              const detail = await issueLoader.load(`work-items/${id}`, {
                reset: !sameItem,
                errorPrefix: bi("无法加载工单：", "Unable to load issue: ")
              });
              if (latestIssueRequest.current === request) {
                setIssueLoading(false);
                setIssueError(!detail);
              }
            },
            [issueLoader.load, bi]
          );
          const openRun = (0, import_react4.useCallback)(async (id, workItemId) => {
            const run = workItemId ? null : await runCache.load(id);
            const itemId = workItemId ?? run?.work_item_id;
            if (itemId) return openWorkItem(itemId, "runs", null, id);
          }, [openWorkItem, runCache.load]);
          const closeDeliverySession = (0, import_react4.useCallback)(() => {
            drawerLoader.abort();
            setDeliverySession(null);
          }, [drawerLoader.abort]);
          const openSessionDrawer = (0, import_react4.useCallback)(async (row) => {
            const request = {};
            setDeliverySession({ row, request, loading: true });
            const detail = await drawerLoader.load(sessionPath(row), { reset: true });
            setDeliverySession((current) => current?.request === request ? { row, request, loading: false, failed: !detail } : current);
          }, [drawerLoader.load]);
          const openSession = (0, import_react4.useCallback)(
            async (row, back = null) => {
              if (currentIssue.current || back === "workflows") return openSessionDrawer(row);
              const detail = await sessionLoader.load(sessionPath(row));
              if (!detail) return;
              setSelectedSession(row);
              setSessionReturn(back);
              setView("sessions");
            },
            [sessionLoader.load, setView, openSessionDrawer]
          );
          const openTaskSession = (0, import_react4.useCallback)((task) => {
            setSelectedTask(task);
            if (!task.session_id) {
              say(t("noSession"));
              return;
            }
            return openSession({ id: task.session_id, source: "laep", task_id: task.id, run_id: task.run_id });
          }, [openSession, say, t]);
          const itemTitle = (0, import_react4.useCallback)(
            (id) => data.workItems?.find((w) => w.id === id)?.title ?? data.cc?.work_items?.find((w) => w.id === id)?.title ?? id,
            [data.workItems, data.cc]
          );
          const allWfs = data.wfs ?? [];
          const allRoles = data.roles ?? [];
          const allWorkItems = data.workItems ?? data.cc?.work_items ?? [];
          const allRuns = data.runs ?? [];
          const packs = data.packs ?? [];
          const matchPack = (0, import_react4.useCallback)(
            (packId) => activePack === "all" || !packId || packId === activePack,
            [activePack]
          );
          const filteredWfs = (0, import_react4.useMemo)(
            () => activePack === "all" ? allWfs : allWfs.filter((wf) => (wf.pack_id ?? "generic") === activePack),
            [allWfs, activePack]
          );
          const filteredRoles = (0, import_react4.useMemo)(
            () => activePack === "all" ? allRoles : allRoles.filter((role) => !role.pack_id || role.pack_id === activePack),
            [allRoles, activePack]
          );
          const filteredWorkItems = (0, import_react4.useMemo)(
            () => activePack === "all" ? allWorkItems : allWorkItems.filter((item) => matchPack(item.pack_id)),
            [allWorkItems, activePack, matchPack]
          );
          const filteredRuns = (0, import_react4.useMemo)(
            () => activePack === "all" ? allRuns : allRuns.filter((run) => matchPack(run.pack_id)),
            [allRuns, activePack, matchPack]
          );
          const value = (0, import_react4.useMemo)(
            () => ({
              // 数据集
              data,
              cc: data.cc,
              packs,
              activePack,
              setActivePack,
              executors: data.executors ?? [],
              verifiers: data.verifiers ?? [],
              skills: data.skills ?? [],
              subagents: data.subagents ?? { sessions: [], trees: [] },
              actionApprovals: data.actionApprovals ?? [],
              webhookRules: data.webhookRules ?? null,
              webhookLogs: data.webhookLogs ?? [],
              allWfs,
              allWorkItems,
              workItems: filteredWorkItems,
              health: data.health,
              wfs: filteredWfs,
              roles: filteredRoles,
              promptFiles: data.promptFiles ?? [],
              laepTemplate: data.laepTemplate,
              schedules: data.schedules ?? [],
              gitlabConfig: data.gitlabConfig,
              sessions: data.sessions ?? [],
              dshSchedules: data.dshSchedules ?? { available: false, items: [] },
              analytics: data.analytics,
              runs: filteredRuns,
              auditRows: data.auditRows ?? [],
              eventRows: data.eventRows ?? [],
              scheduleRuns: data.scheduleRuns ?? [],
              knowledgeEntries: data.knowledgeEntries ?? [],
              automation: data.automation ?? { auto_fix_enabled: false },
              waitingQueue: data.waitingQueue ?? [],
              waitingRuns: data.cc?.counts?.waiting_human ?? 0,
              deliveries: data.deliveries ?? [],
              // 跨页状态
              panelRef,
              narrow,
              view,
              setView,
              selectedWorkItem,
              issueTarget,
              issueLoading,
              issueError,
              closeWorkItem,
              queueReturn,
              mainScrollRef,
              deliverySession,
              drawerDetail: drawerLoader.value,
              setDrawerDetail: drawerLoader.setValue,
              openSessionDrawer,
              closeDeliverySession,
              issueDetail: issueLoader.value,
              setIssueDetail: issueLoader.setValue,
              selectedTask,
              selectedSession,
              setSelectedSession,
              sessionDetail: sessionLoader.value,
              setSessionDetail: sessionLoader.setValue,
              sessionReturn,
              setSessionReturn,
              runTasks: runCache.items,
              patchDetails: patchCache.items,
              expanded,
              setExpanded,
              creating,
              setCreating,
              checkpointDrafts,
              setCheckpointDrafts,
              busy,
              setBusy,
              toast,
              failures,
              refreshing,
              // 全局命令
              refresh,
              setAutomation,
              say,
              act,
              openRun,
              loadRun: runCache.load,
              reloadRun,
              loadPatch,
              reloadPatch,
              togglePatch,
              openWorkItem,
              openSession,
              openTaskSession,
              itemTitle
            }),
            [
              data,
              packs,
              activePack,
              allWfs,
              allWorkItems,
              filteredWorkItems,
              filteredWfs,
              filteredRoles,
              filteredRuns,
              narrow,
              view,
              setView,
              closeWorkItem,
              deliverySession,
              drawerLoader.value,
              drawerLoader.setValue,
              openSessionDrawer,
              closeDeliverySession,
              selectedWorkItem,
              issueTarget,
              issueLoading,
              issueError,
              issueLoader.value,
              issueLoader.setValue,
              selectedTask,
              selectedSession,
              sessionLoader.value,
              sessionLoader.setValue,
              sessionReturn,
              runCache.items,
              patchCache.items,
              expanded,
              creating,
              checkpointDrafts,
              busy,
              toast,
              failures,
              refreshing,
              refresh,
              setAutomation,
              say,
              act,
              openRun,
              runCache.load,
              reloadRun,
              loadPatch,
              reloadPatch,
              togglePatch,
              openWorkItem,
              openSession,
              openTaskSession,
              itemTitle
            ]
          );
          return import_react4.default.createElement(WorkspaceContext.Provider, { value }, children);
        }
        var useWorkspace = () => (0, import_react4.useContext)(WorkspaceContext);

        // client-src/overview.jsx
        var import_react7 = __toESM(require("react"), 1);

        // client-src/components.jsx
        var import_react5 = __toESM(require("react"), 1);
        function PrimInput(props) {
          const { primitives } = useHost();
          return primitives?.Input ? /* @__PURE__ */ import_react5.default.createElement(primitives.Input, { ...props, className: "laep-input laep-focus", style: props.style }) : /* @__PURE__ */ import_react5.default.createElement("input", { className: "laep-input laep-focus", ...props });
        }
        function PrimButton({
          variant = "outline",
          busy = false,
          disabled,
          onClick,
          title,
          children,
          style,
          className,
          type = "button",
          ...attributes
        }) {
          const { primitives } = useHost();
          const content = busy ? "…" : children;
          const dangerStyle = variant === "danger" ? {
            color: T.err,
            borderColor: "color-mix(in srgb, var(--wb-error, #ad3734) 42%, transparent)",
            background: "color-mix(in srgb, var(--wb-error, #ad3734) 10%, transparent)"
          } : null;
          const variantCls = variant === "primary" ? "laep-btn-primary" : variant === "danger" ? "laep-btn-danger" : variant === "text" ? "laep-btn-text" : "laep-btn-outline";
          if (primitives?.Button) {
            return /* @__PURE__ */ import_react5.default.createElement(
              primitives.Button,
              {
                ...attributes,
                className,
                variant: variant === "text" ? "ghost" : variant === "danger" ? "outline" : variant,
                size: "sm",
                type,
                disabled: disabled || !!busy,
                onClick,
                title,
                style: dangerStyle ? { ...dangerStyle, ...style || {} } : style
              },
              content
            );
          }
          return /* @__PURE__ */ import_react5.default.createElement(
            "button",
            {
              ...attributes,
              className: `laep-focus laep-hover laep-btn ${variantCls}${className ? ` ${className}` : ""}`,
              type,
              onClick,
              disabled: disabled || !!busy,
              title,
              style
            },
            content
          );
        }
        function Dot({ color, size = 7, pulse = false }) {
          return /* @__PURE__ */ import_react5.default.createElement(
            "span",
            {
              "aria-hidden": "true",
              className: `laep-dot${pulse ? " laep-pulse" : ""}`,
              style: { width: size, height: size, "--tone": color }
            }
          );
        }
        function Pill({ s, color, title, label }) {
          const { statusLabel: statusLabel2 } = useLanguage();
          const meta = STATUS_META[s];
          const tone = color || meta?.color || T.fg2;
          const isNeutral = tone === T.idle || tone === T.fg2 || tone === T.fg3;
          return /* @__PURE__ */ import_react5.default.createElement(
            "span",
            {
              title,
              className: `laep-pill${isNeutral ? " laep-pill-neutral" : ""}`,
              style: { "--tone": tone }
            },
            meta?.glyph ? /* @__PURE__ */ import_react5.default.createElement("span", { "aria-hidden": "true", className: "font-bold text-[11px]" }, meta.glyph) : /* @__PURE__ */ import_react5.default.createElement(Dot, { color: tone, size: 6, pulse: !!meta?.pulse }),
            label ?? statusLabel2(s)
          );
        }
        function PriorityChip({ priority, size = "sm" }) {
          const { priorityLabel, priorityDesc } = useLanguage();
          const meta = PRIORITY_META[priority] ?? PRIORITY_META.P2;
          const isMd = size === "md";
          const isLow = priority === "P3";
          return /* @__PURE__ */ import_react5.default.createElement(
            "span",
            {
              title: priorityDesc(priority),
              className: `laep-chip${isMd ? " laep-chip-md" : ""}${isLow ? " laep-chip-neutral" : ""}`,
              style: { "--tone": meta.color }
            },
            `${priority} · ${priorityLabel(priority)}`
          );
        }
        function TagChip({ tag, compact = false }) {
          return /* @__PURE__ */ import_react5.default.createElement(
            "span",
            {
              className: `rounded-full bg-inset text-muted py-[2px] text-[11px] leading-[1.4] tracking-[0.2px] font-medium whitespace-nowrap ${compact ? "px-2" : "px-[9px]"}`
            },
            tag
          );
        }
        function TabBar({ tabs, active, onChange, label }) {
          return /* @__PURE__ */ import_react5.default.createElement("div", { role: "tablist", "aria-label": label, className: "flex flex-wrap gap-[18px] border-b border-line" }, tabs.map(([id, text]) => {
            const selected = active === id;
            return /* @__PURE__ */ import_react5.default.createElement(
              "button",
              {
                key: id,
                type: "button",
                role: "tab",
                "aria-selected": selected,
                tabIndex: selected ? 0 : -1,
                onClick: () => onChange(id),
                className: `laep-focus bg-transparent border-0 border-b-2 pb-2 pt-2 px-[2px] -mb-px [font:inherit] text-body cursor-pointer transition-[color,border-color] duration-[120ms] ${selected ? "border-accent font-semibold text-ink" : "border-transparent font-medium text-muted"}`
              },
              text
            );
          }));
        }
        function Section({ title, count, extra, children, style }) {
          return /* @__PURE__ */ import_react5.default.createElement("section", { className: "min-w-0", style }, title !== void 0 && title !== null && /* @__PURE__ */ import_react5.default.createElement("header", { className: "flex items-baseline gap-2 pb-1.5 mb-2.5 border-b border-line" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-section" }, title), count != null && /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-meta text-caption tabular-nums" }, count), /* @__PURE__ */ import_react5.default.createElement("span", { className: "flex-1" }), extra), children);
        }
        function Card({ title, extra, children, style, variant = "surface" }) {
          const shell = variant === "plain" ? "min-w-0" : variant === "outline" ? "min-w-0 bg-transparent border border-line rounded-card p-4" : "min-w-0 bg-paper border border-line rounded-card px-[18px] py-4 shadow-[var(--wb-shadow-card,none)]";
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: shell, style }, title && /* @__PURE__ */ import_react5.default.createElement("div", { className: "flex items-baseline gap-2 mb-3" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-section" }, title), /* @__PURE__ */ import_react5.default.createElement("span", { className: "flex-1" }), extra), children);
        }
        function KpiStrip({ children, columns = 5, style }) {
          const items = import_react5.default.Children.toArray(children);
          return /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              className: "grid gap-px bg-line border border-line rounded-card overflow-hidden",
              style: { gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, ...style }
            },
            items.map(
              (child, index) => import_react5.default.isValidElement(child) ? import_react5.default.cloneElement(child, {
                key: child.key ?? index,
                className: `${child.props.className ?? ""} bg-paper border-r-0`
              }) : child
            )
          );
        }
        function Kpi({ label, value, accent, hint, onClick, style }) {
          const inner = /* @__PURE__ */ import_react5.default.createElement(import_react5.default.Fragment, null, /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-[11px] leading-[1.4] tracking-[0.2px] font-semibold text-caption" }, label), /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              className: "text-[25px] leading-[1.2] font-bold tracking-[-0.5px] text-ink tabular-nums mt-1",
              style: accent ? { color: accent } : void 0
            },
            value
          ), hint && /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-meta text-caption mt-0.5" }, hint));
          const cls = "text-left bg-paper border-0 py-[13px] px-4 text-ink [font:inherit] min-w-0";
          if (!onClick) return /* @__PURE__ */ import_react5.default.createElement("div", { className: cls, style }, inner);
          return /* @__PURE__ */ import_react5.default.createElement("button", { type: "button", className: `laep-focus laep-hover cursor-pointer ${cls}`, onClick, style }, inner);
        }
        function Meter({ value, max, color, height = 6, style }) {
          const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
          return /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              className: "rounded-chip bg-inset overflow-hidden",
              style: { height, ...style }
            },
            /* @__PURE__ */ import_react5.default.createElement(
              "div",
              {
                className: `h-full rounded-chip transition-[width] duration-200 ${color ? "" : "bg-accent"}`,
                style: { width: `${ratio * 100}%`, ...color ? { background: color } : {} }
              }
            )
          );
        }
        function UsageMeter({ usage, compact = false, style }) {
          const { bi, lang } = useLanguage();
          if (!usage || usage.input_tokens == null && usage.output_tokens == null) {
            return /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-meta text-caption", style }, bi("Token 用量未采集", "Token usage unavailable"));
          }
          const input = Number(usage.input_tokens ?? 0);
          const output = Number(usage.output_tokens ?? 0);
          const total = input + output;
          const fmt = (n) => n.toLocaleString(lang === "zh" ? "zh-CN" : "en-US");
          if (compact) {
            return /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-meta text-muted tabular-nums", style }, `${fmt(input)} / ${fmt(output)}`);
          }
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: "min-w-0", style }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "flex gap-2.5 items-baseline text-[11px] text-caption mb-1" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "tabular-nums" }, `${bi("输入", "In")} ${fmt(input)}`), /* @__PURE__ */ import_react5.default.createElement("span", { className: "tabular-nums" }, `${bi("输出", "Out")} ${fmt(output)}`), /* @__PURE__ */ import_react5.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react5.default.createElement("span", { className: "tabular-nums" }, `${bi("合计", "Total")} ${fmt(total)}`)), /* @__PURE__ */ import_react5.default.createElement("div", { className: "flex h-1.5 rounded-chip overflow-hidden bg-inset" }, /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              className: "bg-accent",
              style: { width: `${total ? input / total * 100 : 0}%` }
            }
          ), /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              className: "bg-violet",
              style: { width: `${total ? output / total * 100 : 0}%` }
            }
          )));
        }
        function TimelineEvent({ event, tasks }) {
          const { eventLabel, eventSummary: eventSummary2, fmtTime: fmtTime2, t } = useLanguage();
          const [open, setOpen] = (0, import_react5.useState)(false);
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: "grid grid-cols-[15px_minmax(0,1fr)] gap-2 pb-2.5" }, /* @__PURE__ */ import_react5.default.createElement("span", { className: "pt-[5px] flex justify-center relative z-[1]" }, /* @__PURE__ */ import_react5.default.createElement(Dot, { color: event.tone, size: 9 })), /* @__PURE__ */ import_react5.default.createElement("div", { className: "min-w-0" }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "flex gap-2 items-baseline" }, /* @__PURE__ */ import_react5.default.createElement("b", { className: "text-body font-semibold" }, eventLabel(event.type)), /* @__PURE__ */ import_react5.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react5.default.createElement("time", { className: "text-meta text-caption whitespace-nowrap tabular-nums" }, fmtTime2(event.at)), /* @__PURE__ */ import_react5.default.createElement(
            "button",
            {
              type: "button",
              className: "laep-focus bg-transparent border-0 p-0 cursor-pointer [font:inherit] text-[11px] leading-[1.4] text-caption whitespace-nowrap",
              "aria-expanded": open,
              onClick: () => setOpen(!open)
            },
            t("rawEvent")
          )), /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-meta text-muted mt-px [overflow-wrap:anywhere]" }, eventSummary2(event.raw, tasks)), open && /* @__PURE__ */ import_react5.default.createElement("pre", { className: "font-mono text-[11px] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[260px] overflow-auto mt-1.5 p-[9px] rounded-inner bg-inset text-muted" }, JSON.stringify(event.payload, null, 2))));
        }
        function Timeline({ events, tasks = [], empty, limit, style }) {
          const { bi } = useLanguage();
          const source = (events ?? []).slice(0, limit ?? events?.length ?? 0);
          if (!source.length) {
            return /* @__PURE__ */ import_react5.default.createElement(EmptyState, null, empty ?? bi("暂无记录。", "No records yet."));
          }
          const rows = source.map((event) => {
            const grouped = Array.isArray(event.timeline_events) && event.timeline_events.length > 0;
            const type = grouped ? "TaskTransitionGroup" : event.type;
            const tone = /Failed|Cancelled|Rejected|DeadLettered/.test(type ?? "") ? T.err : /Delivered|Approved|Resolved|Passed/.test(type ?? "") ? T.ok : type === "TaskTransitioned" || grouped ? T.accent : T.fg3;
            const payload = grouped ? event.timeline_events.map((row) => ({ at: row.occurred_at, ...row.payload ?? {} })) : event.payload ?? {};
            return {
              id: event.id,
              type,
              raw: event,
              at: event.occurred_at ?? event.created_at,
              tone,
              payload
            };
          });
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: "relative min-w-0", style }, /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              "aria-hidden": "true",
              className: "absolute left-[7px] top-2.5 bottom-2.5 w-px bg-line-strong"
            }
          ), rows.map((event) => /* @__PURE__ */ import_react5.default.createElement(TimelineEvent, { key: event.id, event, tasks })));
        }
        function AuditRow({ entry }) {
          const { auditAction, relTime: relTime2, t } = useLanguage();
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: "border-t border-line py-2 flex gap-2 items-baseline flex-wrap" }, /* @__PURE__ */ import_react5.default.createElement("b", { className: "text-meta font-semibold" }, auditAction(entry.action)), /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-meta text-caption [overflow-wrap:anywhere]" }, `${entry.actor} · ${entry.subject_type}:${entry.subject_id}`), /* @__PURE__ */ import_react5.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react5.default.createElement("span", { className: "text-meta text-caption whitespace-nowrap" }, relTime2(entry.created_at)), /* @__PURE__ */ import_react5.default.createElement("details", { className: "basis-full" }, /* @__PURE__ */ import_react5.default.createElement("summary", { className: "cursor-pointer text-meta text-link" }, t("rawEvent")), /* @__PURE__ */ import_react5.default.createElement("pre", { className: "font-mono text-[11px] text-muted whitespace-pre-wrap [overflow-wrap:anywhere] mt-1.5" }, JSON.stringify(entry.details ?? {}, null, 2))));
        }
        function Skeleton({ rows = 3, height = 14, style }) {
          return /* @__PURE__ */ import_react5.default.createElement("div", { "aria-hidden": "true", className: "flex flex-col gap-2 py-1.5", style }, Array.from({ length: rows }, (_, index) => /* @__PURE__ */ import_react5.default.createElement(
            "div",
            {
              key: index,
              className: "laep-skeleton-bar rounded-chip",
              style: { height, width: `${100 - index * 12}%` }
            }
          )));
        }
        function Evidence({ label, value, open }) {
          return value == null ? null : /* @__PURE__ */ import_react5.default.createElement("details", { open, className: "min-w-0 mt-[7px]" }, /* @__PURE__ */ import_react5.default.createElement("summary", { className: "cursor-pointer text-[12px] text-muted" }, label), /* @__PURE__ */ import_react5.default.createElement(
            "pre",
            {
              tabIndex: 0,
              className: "font-mono text-[12px] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[360px] overflow-auto mt-2 p-2.5 rounded-inner bg-inset text-muted"
            },
            typeof value === "string" ? value : JSON.stringify(value, null, 2)
          ));
        }
        function EmptyState({ children, action }) {
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-caption text-[12px] py-[18px]" }, children, action && /* @__PURE__ */ import_react5.default.createElement("div", { className: "mt-2" }, action));
        }
        function Field({ label, children, hint }) {
          return /* @__PURE__ */ import_react5.default.createElement("label", { className: "flex flex-col items-stretch flex-1 min-w-0 mb-[9px]" }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-[11px] leading-[1.4] tracking-[0.2px] font-semibold text-caption mb-1" }, label), children, hint && /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-meta text-caption mt-1" }, hint));
        }
        function WorkspacePath({ path: wsPath, branch }) {
          const { t } = useLanguage();
          if (!wsPath) return null;
          return /* @__PURE__ */ import_react5.default.createElement("div", { className: "border-t border-line mt-[9px] pt-2" }, /* @__PURE__ */ import_react5.default.createElement("div", { className: "font-mono text-[11px] text-caption" }, wsPath), branch && /* @__PURE__ */ import_react5.default.createElement("div", { className: "font-mono text-[11px] text-muted mt-[3px]" }, branch), /* @__PURE__ */ import_react5.default.createElement("div", { className: "text-[11px] text-caption mt-1.5" }, t("workspaceNote")));
        }

        // client-src/checkpoint.jsx
        var import_react6 = __toESM(require("react"), 1);
        function CheckpointActions({ task, onDone, canPass = true }) {
          const { act, busy, checkpointDrafts, setCheckpointDrafts } = useWorkspace();
          const { api } = useHost();
          const { bi } = useLanguage();
          const note = checkpointDrafts[task.id] ?? "";
          const [editing, setEditing] = (0, import_react6.useState)(Boolean(note));
          const setNote = (value) => setCheckpointDrafts((previous) => {
            const next = { ...previous };
            if (value) next[task.id] = value;
            else delete next[task.id];
            return next;
          });
          const locked = busy != null;
          const decide = async (decision, fallbackNote) => {
            const result = await act("task:" + task.id, async () => {
              await api(`tasks/${task.id}/complete`, {
                body: { decision, note: note.trim() || fallbackNote }
              });
              setNote("");
              return {
                summary: decision === "succeeded" ? bi("检查点已通过", "Checkpoint passed") : bi("检查点已否决", "Checkpoint rejected")
              };
            });
            if (result) {
              if (onDone) await onDone();
            }
          };
          return /* @__PURE__ */ import_react6.default.createElement("div", { className: "flex gap-2 items-center flex-wrap w-full" }, /* @__PURE__ */ import_react6.default.createElement("div", { className: "flex gap-1.5 items-center flex-wrap" }, !editing && /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              onClick: () => setEditing(true),
              title: bi("填写检查结论", "Record the checkpoint conclusion")
            },
            bi("填写结论", "Record decision")
          ), canPass && /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              variant: "primary",
              busy: busy === "task:" + task.id,
              disabled: locked,
              title: bi("完成人工检查点并继续流程", "Complete checkpoint and continue"),
              onClick: () => decide("succeeded", "")
            },
            bi("通过检查点", "Pass checkpoint")
          ), /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              variant: "danger",
              busy: busy === "task:" + task.id,
              disabled: locked,
              title: bi("以失败结束该检查点", "Fail this checkpoint"),
              onClick: () => decide("failed", bi("人工否决", "Rejected by maintainer"))
            },
            bi("否决", "Reject")
          )), editing && /* @__PURE__ */ import_react6.default.createElement(
            "textarea",
            {
              "aria-label": bi("人工检查结论备注", "Maintainer checkpoint note"),
              placeholder: bi(
                "填写检查结论，否决时说明原因",
                "Record the decision, or explain why it was rejected"
              ),
              rows: 2,
              value: note,
              onChange: (event) => setNote(event.target.value),
              className: "min-w-0 flex-[1_1_220px] box-border resize-y bg-inset border border-line-strong rounded-inner text-ink px-[9px] py-1.5 [font:inherit] text-[12px]"
            }
          ));
        }
        function RunActionBar({ run, onDone, emphasizePrimary = false, mode = "all" }) {
          const { act, busy, reloadRun, openRun } = useWorkspace();
          const { api } = useHost();
          const { bi, t } = useLanguage();
          const canPause = mode !== "primary" && ["queued", "running", "waiting_human"].includes(run.status);
          const canResume = mode !== "secondary" && run.status === "paused";
          const canCancel = mode !== "primary" && ["queued", "running", "waiting_human", "paused"].includes(run.status);
          const canRetry = mode === "primary" ? run.status === "failed" : [
            "cancelled",
            "succeeded",
            "waiting_human",
            ...mode === "all" ? ["failed"] : []
          ].includes(run.status);
          const runCmd = (action, summary) => act(`run:${action}:${run.id}`, async () => {
            const result = await api(`runs/${run.id}/${action}`, { body: {} });
            if (onDone) await onDone();
            else await reloadRun(run.id);
            if (action === "retry" && result?.run?.id)
              await openRun(result.run.id, result.run.work_item_id ?? run.work_item_id);
            return { summary };
          });
          return /* @__PURE__ */ import_react6.default.createElement(import_react6.default.Fragment, null, canResume && /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              variant: emphasizePrimary ? "primary" : "text",
              busy: busy === `run:resume:${run.id}`,
              disabled: busy != null,
              onClick: () => runCmd("resume", bi("运行已恢复", "Run resumed"))
            },
            emphasizePrimary ? bi("恢复运行", "Resume run") : t("resume")
          ), canPause && /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              variant: "text",
              busy: busy === `run:pause:${run.id}`,
              disabled: busy != null,
              onClick: () => runCmd("pause", bi("运行已暂停", "Run paused"))
            },
            t("pause")
          ), canRetry && /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              variant: emphasizePrimary && run.status !== "waiting_human" ? "primary" : "text",
              busy: busy === `run:retry:${run.id}`,
              disabled: busy != null,
              onClick: () => runCmd("retry", bi("已创建新的工作流运行", "New workflow run created"))
            },
            t("retryRun")
          ), canCancel && /* @__PURE__ */ import_react6.default.createElement(
            PrimButton,
            {
              variant: "text",
              busy: busy === `run:cancel:${run.id}`,
              disabled: busy != null,
              onClick: () => {
                if (confirm(t("confirmCancelRun"))) {
                  runCmd("cancel", bi("运行已取消", "Run cancelled"));
                }
              }
            },
            emphasizePrimary ? t("cancelRun") : t("cancel")
          ));
        }
        function ActionApprovalQueue({ approvals }) {
          const { act, busy } = useWorkspace();
          const { api } = useHost();
          const { bi, relTime: relTime2 } = useLanguage();
          const pending = (approvals ?? []).filter((a) => a.status === "pending");
          if (!pending.length) {
            return /* @__PURE__ */ import_react6.default.createElement("div", { className: "text-meta text-caption" }, bi(
              "当前没有待审批的高危动作或卡死升级请求。",
              "No pending high-risk action approvals or stuck escalations."
            ));
          }
          return /* @__PURE__ */ import_react6.default.createElement("div", { className: "flex flex-col gap-2" }, pending.map((item) => /* @__PURE__ */ import_react6.default.createElement(
            "div",
            {
              key: item.id,
              className: `border-t border-line pt-2 pl-2.5 flex flex-col gap-1.5 border-l-2 ${item.risk === "high" || item.risk === "critical" ? "border-l-err" : "border-l-warn"}`
            },
            /* @__PURE__ */ import_react6.default.createElement("div", { className: "flex gap-2 items-center flex-wrap" }, /* @__PURE__ */ import_react6.default.createElement("b", { className: "text-body font-semibold" }, item.tool ?? item.action_type ?? "action"), /* @__PURE__ */ import_react6.default.createElement(Pill, { s: item.risk ?? "high" }), /* @__PURE__ */ import_react6.default.createElement("span", { className: "text-meta text-caption" }, [
              item.run_id && `run:${item.run_id}`,
              item.task_id && `task:${item.task_id}`
            ].filter(Boolean).join(" · ")), /* @__PURE__ */ import_react6.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react6.default.createElement("span", { className: "text-meta text-caption" }, relTime2(item.created_at))),
            /* @__PURE__ */ import_react6.default.createElement("div", { className: "text-meta text-muted [overflow-wrap:anywhere]" }, item.action_summary || item.reason || item.command || item.file_path || ""),
            /* @__PURE__ */ import_react6.default.createElement("div", { className: "flex gap-1.5 flex-wrap" }, /* @__PURE__ */ import_react6.default.createElement(
              PrimButton,
              {
                variant: "primary",
                busy: busy === `action:approve:${item.id}`,
                disabled: busy != null,
                onClick: () => act(
                  `action:approve:${item.id}`,
                  () => api(`action-approvals/${encodeURIComponent(item.id)}/decide`, {
                    body: { decision: "approved", actor: "maintainer" }
                  })
                )
              },
              bi("批准放行", "Approve action")
            ), /* @__PURE__ */ import_react6.default.createElement(
              PrimButton,
              {
                variant: "danger",
                busy: busy === `action:deny:${item.id}`,
                disabled: busy != null,
                onClick: () => act(
                  `action:deny:${item.id}`,
                  () => api(`action-approvals/${encodeURIComponent(item.id)}/decide`, {
                    body: {
                      decision: "rejected",
                      actor: "maintainer",
                      note: "Rejected by maintainer"
                    }
                  })
                )
              },
              bi("拒绝拦截", "Reject action")
            ))
          )));
        }

        // client-src/overview.jsx
        function Overview() {
          const { cc, waitingQueue, waitingRuns, actionApprovals, deliveries, setView, setCreating } = useWorkspace();
          const { bi, t } = useLanguage();
          const [queue, setQueue] = (0, import_react7.useState)(null);
          const pending = actionApprovals.filter((action) => action.status === "pending");
          const recentRuns = cc?.runs ?? [];
          const latestByItem = /* @__PURE__ */ new Map();
          for (const run of recentRuns) {
            if (!latestByItem.has(run.work_item_id)) latestByItem.set(run.work_item_id, run);
          }
          const blocked = [...latestByItem.values()].filter(
            (run) => ["failed", "paused"].includes(run.status)
          );
          const moving = recentRuns.filter((run) => ["running", "queued"].includes(run.status));
          const failedDeliveries = deliveries.filter((delivery) => delivery.status === "dead");
          const groups = [
            ["review", bi("待审批", "Needs decision"), waitingRuns + pending.length],
            ["blocked", bi("待排查", "Needs attention"), blocked.length + failedDeliveries.length],
            ["moving", bi("进行中", "In progress"), moving.length]
          ];
          const active = queue ?? groups.find(([, , count]) => count > 0)?.[0] ?? "review";
          const groupLabel = groups.find(([id]) => id === active)?.[1];
          const displayedRuns = active === "review" ? waitingQueue : active === "blocked" ? blocked : moving;
          const activeGroupHasItems = displayedRuns.length > 0 || active === "review" && pending.length > 0 || active === "blocked" && failedDeliveries.length > 0;
          const counts = cc?.counts;
          const recentDeliveries = deliveries.filter((delivery) => delivery.status !== "dead").slice(0, 8);
          return /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-inbox-grid" }, /* @__PURE__ */ import_react7.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-sheet-header" }, /* @__PURE__ */ import_react7.default.createElement("h2", null, bi("处理队列", "Work queue")), /* @__PURE__ */ import_react7.default.createElement(PrimButton, { variant: "text", onClick: () => setView("runs") }, bi("全部运行", "All runs"))), /* @__PURE__ */ import_react7.default.createElement(
            "div",
            {
              className: "laep-segments",
              role: "group",
              "aria-label": bi("按事项状态筛选", "Filter queue")
            },
            groups.map(([id, label, count]) => /* @__PURE__ */ import_react7.default.createElement(
              "button",
              {
                key: id,
                type: "button",
                className: "laep-queue-tab",
                "aria-pressed": active === id,
                "data-alert": count > 0 ? id === "blocked" ? "error" : "true" : void 0,
                onClick: () => setQueue(id)
              },
              label,
              /* @__PURE__ */ import_react7.default.createElement("strong", null, count)
            ))
          ), displayedRuns.slice(0, 8).map((run) => /* @__PURE__ */ import_react7.default.createElement(RunRecord, { key: run.id, run })), active === "review" && pending.length > 0 && /* @__PURE__ */ import_react7.default.createElement(ActionApprovalQueue, { approvals: pending }), active === "blocked" && failedDeliveries.map((delivery) => /* @__PURE__ */ import_react7.default.createElement(DeliveryRecord, { key: delivery.id, delivery })), !activeGroupHasItems && /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-inbox-empty" }, /* @__PURE__ */ import_react7.default.createElement("strong", null, counts ? bi(`暂无${groupLabel}事项`, `No items in “${groupLabel}”`) : bi("队列暂不可用", "Queue unavailable")), counts?.work_items === 0 ? /* @__PURE__ */ import_react7.default.createElement(PrimButton, { variant: "text", onClick: () => setCreating(true) }, bi("创建第一个工单", "Create your first work item")) : counts ? /* @__PURE__ */ import_react7.default.createElement("span", null, bi(
            "可在其他分组查看工单进展。",
            "Select another group to see active work."
          )) : null), (active === "review" && waitingRuns > waitingQueue.length || displayedRuns.length > 8) && /* @__PURE__ */ import_react7.default.createElement(PrimButton, { variant: "text", onClick: () => setView("runs") }, bi("查看更多运行", "See more runs"))), /* @__PURE__ */ import_react7.default.createElement("aside", { className: "laep-inbox-side" }, /* @__PURE__ */ import_react7.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-sheet-header" }, /* @__PURE__ */ import_react7.default.createElement("h2", null, bi("交付概况", "Delivery snapshot"))), [
            ["issues", t("workItems"), counts?.work_items],
            ["runs", bi("正在执行", "Running now"), counts?.running],
            ["review", t("patchSets"), counts?.patchsets]
          ].map(([view, label, count]) => /* @__PURE__ */ import_react7.default.createElement(
            "button",
            {
              key: view,
              className: "laep-record laep-metric-row",
              type: "button",
              onClick: () => setView(view)
            },
            /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-copy laep-muted" }, label),
            /* @__PURE__ */ import_react7.default.createElement("strong", null, count == null ? "—" : count.toLocaleString()),
            /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-trailing", "aria-hidden": "true" }, "›")
          )), recentDeliveries.length > 0 && /* @__PURE__ */ import_react7.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react7.default.createElement("summary", null, bi("最近 GitLab 投递", "Recent GitLab deliveries")), recentDeliveries.map((delivery) => /* @__PURE__ */ import_react7.default.createElement(DeliveryRecord, { key: delivery.id, delivery }))), /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-side-footer" }, /* @__PURE__ */ import_react7.default.createElement(PrimButton, { variant: "text", onClick: () => setView("logs") }, bi("查看投递队列", "View delivery queue"))))));
        }
        function RunRecord({ run }) {
          const { itemTitle, openRun, openWorkItem } = useWorkspace();
          const { bi, relTime: relTime2 } = useLanguage();
          const currentTask = (run.tasks ?? []).find((task) => task.status === run.status);
          const paused = run.status === "paused";
          const tone = run.status === "failed" ? "failed" : ["queued", "running"].includes(run.status) ? "active" : "attention";
          const action = {
            waiting_human: currentTask?.task_type === "human_checkpoint" ? bi("处理检查点", "Review checkpoint") : bi("处理人工待办", "Handle request"),
            failed: bi("排查失败", "Inspect failure"),
            paused: bi("查看暂停原因", "Inspect pause"),
            queued: bi("查看排队进度", "View queued run"),
            running: bi("查看执行进度", "View progress")
          }[run.status];
          const open = () => {
            const patchId = currentTask?.patchset_id ?? run.patchset_id;
            if (currentTask?.task_type === "human_checkpoint" && patchId)
              return openWorkItem(run.work_item_id, "changes", patchId, run.id);
            return openRun(run.id, run.work_item_id);
          };
          return /* @__PURE__ */ import_react7.default.createElement("button", { type: "button", className: "laep-record", onClick: open }, /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-icon", "data-tone": tone, "aria-hidden": "true" }, tone === "active" ? "›" : paused ? "Ⅱ" : "!"), /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-copy" }, /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-title" }, stripMockPrefix(itemTitle(run.work_item_id))), /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-meta" }, currentTask?.task_type === "human_checkpoint" ? bi("需要维护者检查", "Maintainer decision needed") : currentTask?.title ?? `${run.workflow_id}@${run.workflow_version}`, " · ", relTime2(run.updated_at ?? run.created_at))), /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-action" }, action, /* @__PURE__ */ import_react7.default.createElement("span", { "aria-hidden": "true" }, " ›")));
        }
        function DeliveryRecord({ delivery }) {
          const { act, busy } = useWorkspace();
          const { api } = useHost();
          const { bi, t } = useLanguage();
          const mr = delivery.mr ?? {};
          const mrUrl = mr.url ?? mr.web_url;
          return /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-record laep-delivery-row" }, /* @__PURE__ */ import_react7.default.createElement("div", { className: "laep-record-copy" }, /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-title" }, stripMockPrefix(
            delivery.title ?? delivery.branch ?? bi("GitLab 投递", "GitLab delivery")
          )), delivery.last_error && /* @__PURE__ */ import_react7.default.createElement("span", { className: "laep-record-meta" }, delivery.last_error), mrUrl && /* @__PURE__ */ import_react7.default.createElement("a", { href: mrUrl, target: "_blank", rel: "noreferrer" }, t("mergeRequest"), " !", mr.iid ?? "")), /* @__PURE__ */ import_react7.default.createElement(Pill, { s: delivery.status }), delivery.status === "dead" && /* @__PURE__ */ import_react7.default.createElement(
            PrimButton,
            {
              variant: "text",
              disabled: busy != null,
              onClick: () => act(
                "delivery:" + delivery.id,
                () => api(`deliveries/${delivery.id}/retry`, { body: {} })
              )
            },
            t("deliveryRetry")
          ));
        }

        // client-src/issue-list.jsx
        var import_react9 = __toESM(require("react"), 1);

        // client-src/work-item-row.jsx
        var import_react8 = __toESM(require("react"), 1);
        function WorkItemRow({ item }) {
          const { bi, relTime: relTime2, kindLabel } = useLanguage();
          const { openWorkItem } = useWorkspace();
          const mock = isMockTitle(item.title);
          const meta = [
            item.source_ref?.id ? "#" + item.source_ref.id : null,
            kindLabel(item.kind),
            relTime2(item.updated_at),
            mock ? bi("模拟", "Mock") : null
          ].filter(Boolean).join(" · ");
          return /* @__PURE__ */ import_react8.default.createElement(
            "button",
            {
              type: "button",
              className: "laep-record laep-item-row",
              onClick: () => openWorkItem(item.id)
            },
            /* @__PURE__ */ import_react8.default.createElement("span", { className: "laep-record-copy" }, /* @__PURE__ */ import_react8.default.createElement("span", { className: "laep-record-title" }, stripMockPrefix(item.title)), /* @__PURE__ */ import_react8.default.createElement("span", { className: "laep-record-meta" }, meta)),
            /* @__PURE__ */ import_react8.default.createElement("span", { className: "laep-item-status" }, /* @__PURE__ */ import_react8.default.createElement(PriorityChip, { priority: item.priority }), /* @__PURE__ */ import_react8.default.createElement(Pill, { s: item.status })),
            /* @__PURE__ */ import_react8.default.createElement("span", { className: "laep-record-trailing", "aria-hidden": "true" }, "›")
          );
        }

        // client-src/issue-list.jsx
        var STATUSES = ["new", "accepted", "active", "blocked", "done", "cancelled", "archived"];
        var PRIORITIES = ["P0", "P1", "P2", "P3"];
        var PAGE_SIZE = 12;
        var DEFAULTS = { query: "", status: "", priority: "", kind: "", label: "" };
        function IssueList() {
          const { workItems, setCreating } = useWorkspace();
          const { bi, t, statusLabel: statusLabel2, kindLabel, priorityLabel, priorityDesc } = useLanguage();
          const [filters, setFilters] = (0, import_react9.useState)(DEFAULTS);
          const [page, setPage] = (0, import_react9.useState)(1);
          const query = filters.query.trim().toLowerCase();
          const filtered = workItems.filter(
            (item) => (!filters.status || item.status === filters.status) && (!filters.priority || item.priority === filters.priority) && (!filters.kind || item.kind === filters.kind) && (!filters.label || item.subsystem_tags?.includes(filters.label)) && (!query || [item.title, item.description, item.source_ref?.id, ...item.subsystem_tags ?? []].join(" ").toLowerCase().includes(query))
          );
          const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
          const current = Math.min(page, pageCount);
          const start = (current - 1) * PAGE_SIZE;
          const results = filtered.slice(start, start + PAGE_SIZE);
          const kinds = [...new Set(workItems.map((item) => item.kind).filter(Boolean))].sort();
          const labels = [...new Set(workItems.flatMap((item) => item.subsystem_tags ?? []))].sort();
          const hasFilters = Object.values(filters).some(Boolean);
          const setFilter = (id, value) => {
            setFilters((previous) => ({ ...previous, [id]: value }));
            setPage(1);
          };
          const reset = () => {
            setFilters(DEFAULTS);
            setPage(1);
          };
          const select = (id, label, options) => /* @__PURE__ */ import_react9.default.createElement(
            "select",
            {
              className: "laep-select",
              "aria-label": label,
              value: filters[id],
              onChange: (event) => setFilter(id, event.target.value)
            },
            /* @__PURE__ */ import_react9.default.createElement("option", { value: "" }, label),
            options.map(([value, name]) => /* @__PURE__ */ import_react9.default.createElement("option", { key: value, value }, name))
          );
          return /* @__PURE__ */ import_react9.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react9.default.createElement("div", { className: "laep-list-toolbar" }, /* @__PURE__ */ import_react9.default.createElement(
            PrimInput,
            {
              type: "search",
              "aria-label": bi("搜索工单", "Search work items"),
              value: filters.query,
              onChange: (event) => setFilter("query", event.target.value),
              placeholder: bi(
                "搜索标题、描述或 Issue 编号",
                "Search title, description, or issue number"
              )
            }
          ), select(
            "status",
            bi("全部状态", "All statuses"),
            STATUSES.map((value) => [value, statusLabel2(value)])
          ), /* @__PURE__ */ import_react9.default.createElement("details", { className: "laep-disclosure laep-list-filters" }, /* @__PURE__ */ import_react9.default.createElement("summary", null, bi("更多筛选", "More filters"), Object.values(filters).slice(2).filter(Boolean).length > 0 && " •"), /* @__PURE__ */ import_react9.default.createElement("div", { className: "laep-list-toolbar" }, select(
            "priority",
            bi("全部优先级", "All priorities"),
            PRIORITIES.map((value) => [
              value,
              `${value} · ${priorityLabel(value)}`
            ])
          ), select(
            "kind",
            bi("全部类型", "All types"),
            kinds.map((value) => [value, kindLabel(value)])
          ), select(
            "label",
            bi("全部标签", "All labels"),
            labels.map((value) => [value, value])
          )), /* @__PURE__ */ import_react9.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react9.default.createElement("summary", null, bi("优先级说明", "Priority criteria")), /* @__PURE__ */ import_react9.default.createElement("dl", { className: "laep-criteria-list" }, PRIORITIES.map((priority) => /* @__PURE__ */ import_react9.default.createElement(import_react9.default.Fragment, { key: priority }, /* @__PURE__ */ import_react9.default.createElement("dt", null, priority, " · ", priorityLabel(priority)), /* @__PURE__ */ import_react9.default.createElement("dd", null, priorityDesc(priority))))))), hasFilters && /* @__PURE__ */ import_react9.default.createElement(PrimButton, { variant: "text", onClick: reset }, bi("清除筛选", "Clear filters"))), results.length ? results.map((item) => /* @__PURE__ */ import_react9.default.createElement(WorkItemRow, { key: item.id, item })) : /* @__PURE__ */ import_react9.default.createElement(
            EmptyState,
            {
              action: /* @__PURE__ */ import_react9.default.createElement(
                PrimButton,
                {
                  variant: "text",
                  onClick: hasFilters ? reset : () => setCreating(true)
                },
                hasFilters ? bi("清除筛选", "Clear filters") : t("newWorkItem")
              )
            },
            hasFilters ? bi("没有符合筛选条件的工单。", "No work items match these filters.") : bi("暂无工单。", "No work items yet.")
          ), filtered.length > 0 && /* @__PURE__ */ import_react9.default.createElement("div", { className: "laep-list-footer" }, /* @__PURE__ */ import_react9.default.createElement("span", { role: "status" }, start + 1, "–", start + results.length, " / ", filtered.length), pageCount > 1 && /* @__PURE__ */ import_react9.default.createElement("div", { className: "laep-list-toolbar" }, /* @__PURE__ */ import_react9.default.createElement(
            PrimButton,
            {
              disabled: current === 1,
              onClick: () => setPage(current - 1)
            },
            bi("上一页", "Previous")
          ), /* @__PURE__ */ import_react9.default.createElement(
            PrimButton,
            {
              disabled: current === pageCount,
              onClick: () => setPage(current + 1)
            },
            bi("下一页", "Next")
          ))));
        }

        // client-src/issue-detail.jsx
        var import_react15 = __toESM(require("react"), 1);

        // client-src/runs.jsx
        var import_react11 = __toESM(require("react"), 1);

        // client-src/task-graph.jsx
        var import_react10 = __toESM(require("react"), 1);
        function layoutDag(nodes, { nodeWidth, nodeHeight, columnGap, rowGap, inset, hopOver = false }) {
          const byId = new Map(nodes.map((node) => [node.id, node]));
          const ranks = /* @__PURE__ */ new Map();
          const positions = /* @__PURE__ */ new Map();
          const rows = [];
          function rank(node, visiting = /* @__PURE__ */ new Set()) {
            if (ranks.has(node.id)) return ranks.get(node.id);
            if (visiting.has(node.id)) return 0;
            const next = new Set(visiting).add(node.id);
            const parents = (node.depends_on ?? []).map((id) => byId.get(id)).filter(Boolean);
            const value = parents.length ? Math.max(...parents.map((parent) => rank(parent, next))) + 1 : 0;
            ranks.set(node.id, value);
            return value;
          }
          for (const node of nodes) {
            const column = rank(node);
            const row = rows[column] ?? 0;
            rows[column] = row + 1;
            positions.set(node.id, {
              x: inset + column * (nodeWidth + columnGap),
              y: inset + row * (nodeHeight + rowGap)
            });
          }
          const width = Math.max(1, rows.length) * (nodeWidth + columnGap) - columnGap + inset * 2;
          const height = Math.max(1, ...rows) * (nodeHeight + rowGap) - rowGap + inset * 2;
          const edges = [];
          for (const node of nodes) {
            for (const parentId of node.depends_on ?? []) {
              const from = positions.get(parentId);
              const to = positions.get(node.id);
              if (!from || !to) continue;
              const x = from.x + nodeWidth;
              const y = from.y + nodeHeight / 2;
              const endY = to.y + nodeHeight / 2;
              const bend = x + columnGap / 2;
              const span = rank(node) - rank(byId.get(parentId));
              const line = hopOver && span > 1 ? `M${x} ${y} H${bend} V2 H${to.x - 8} V${endY} H${to.x}` : `M${x} ${y} H${bend} V${endY} H${to.x}`;
              edges.push({
                key: `${parentId}:${node.id}`,
                fromId: parentId,
                toId: node.id,
                d: `${line} m-5 -4 l5 4 -5 4`
              });
            }
          }
          return { byId, positions, edges, width, height };
        }
        function AttemptEvidence({ attempt, task, openSession, open }) {
          const { bi, duration, fmtTime: fmtTime2 } = useLanguage();
          const metaCls = "text-[12px] text-caption";
          const evidence = attempt.output?.execution_evidence;
          const observed = evidence?.observed_model;
          const usage = attemptUsage(attempt);
          return /* @__PURE__ */ import_react10.default.createElement("details", { open, className: "border-t border-line py-[9px]" }, /* @__PURE__ */ import_react10.default.createElement("summary", { className: "cursor-pointer text-ink list-none" }, /* @__PURE__ */ import_react10.default.createElement("b", { className: "text-[13px]" }, `${bi("尝试", "Attempt")} ${attempt.number}`), /* @__PURE__ */ import_react10.default.createElement("span", { className: "mx-[7px]" }, /* @__PURE__ */ import_react10.default.createElement(Pill, { s: attempt.status })), /* @__PURE__ */ import_react10.default.createElement("span", { className: metaCls }, duration(attempt.duration_ms)), attempt.retry_scheduled && /* @__PURE__ */ import_react10.default.createElement("span", { className: `${metaCls} ml-[7px]` }, bi("已安排重试", "Retry scheduled"))), /* @__PURE__ */ import_react10.default.createElement("div", { className: `${metaCls} mt-[7px]` }, [fmtTime2(attempt.started_at), fmtTime2(attempt.finished_at)].filter(Boolean).join(" → ")), evidence && /* @__PURE__ */ import_react10.default.createElement("div", { className: metaCls }, bi("实际模型", "Observed model"), " ", observed ? [observed.provider, observed.model].filter(Boolean).join("/") : bi("未采集", "Unavailable"), evidence.executor ? ` · exec:${evidence.executor}` : "", evidence.preset ? ` · ${evidence.preset}` : "", evidence.condensed ? ` · ${bi("已压缩上下文", "Condensed")}` : ""), Array.isArray(attempt.output?.subtasks) && attempt.output.subtasks.length > 0 && /* @__PURE__ */ import_react10.default.createElement("div", { className: "mt-[7px] px-2 py-1.5 bg-inset rounded-inner text-[11px]" }, /* @__PURE__ */ import_react10.default.createElement("b", { className: "text-muted" }, bi("子任务清单 (TaskTracker)", "TaskTracker checklist")), /* @__PURE__ */ import_react10.default.createElement("ul", { className: "mt-1 mb-0 pl-[18px]" }, attempt.output.subtasks.map((st, idx) => /* @__PURE__ */ import_react10.default.createElement(
            "li",
            {
              key: st.id ?? idx,
              className: st.status === "done" ? "text-ok" : "text-muted"
            },
            `[${st.status ?? "todo"}] ${st.title ?? st.id}`
          )))), (attempt.output?.stuck_alert || attempt.output?.budget_alert) && /* @__PURE__ */ import_react10.default.createElement("div", { className: "mt-1.5 px-2 py-[5px] rounded-inner border border-warn text-[11px] text-warn" }, attempt.output?.stuck_alert && /* @__PURE__ */ import_react10.default.createElement("div", null, bi("卡死告警：", "Stuck alert: ") + (attempt.output.stuck_alert.reason ?? JSON.stringify(attempt.output.stuck_alert))), attempt.output?.budget_alert && /* @__PURE__ */ import_react10.default.createElement("div", null, bi("预算告警：", "Budget alert: ") + (attempt.output.budget_alert.reason ?? JSON.stringify(attempt.output.budget_alert)))), /* @__PURE__ */ import_react10.default.createElement("div", { className: "mt-[7px]" }, /* @__PURE__ */ import_react10.default.createElement(UsageMeter, { usage })), /* @__PURE__ */ import_react10.default.createElement(Evidence, { label: bi("输入摘要", "Input summary"), value: attempt.input_summary }), /* @__PURE__ */ import_react10.default.createElement(Evidence, { label: bi("执行结论", "Outcome"), value: attempt.output ?? attempt.error }), (attempt.error || attempt.output?.summary) && /* @__PURE__ */ import_react10.default.createElement(
            "p",
            {
              className: `${metaCls} my-1.5 [overflow-wrap:anywhere] ${attempt.error ? "text-err" : "text-muted"}`
            },
            attempt.error || attempt.output.summary
          ), attempt.session_id && /* @__PURE__ */ import_react10.default.createElement("div", { className: "mt-[7px]" }, /* @__PURE__ */ import_react10.default.createElement(
            PrimButton,
            {
              onClick: () => openSession({
                ...task,
                session_id: attempt.session_id,
                inspected_attempt: attempt.number
              })
            },
            bi("查看提示词与会话", "Open prompt and conversation")
          )));
        }
        function TaskGraph({ run, openSession, inspectedTask }) {
          const { bi } = useLanguage();
          const tasks = run.tasks ?? [];
          const [selectedId, setSelectedId] = (0, import_react10.useState)(inspectedTask?.id ?? null);
          const selected = tasks.find((task) => task.id === selectedId) ?? tasks.find((task) => task.status === "running" || task.status === "waiting_human") ?? tasks.find((task) => task.status === "failed") ?? tasks.find((task) => task.attempts?.length) ?? tasks[0];
          const nodeWidth = 172;
          const nodeHeight = 96;
          const layout = selected ? layoutDag(tasks, {
            nodeWidth,
            nodeHeight,
            columnGap: 28,
            rowGap: 14,
            inset: 6,
            hopOver: true
          }) : null;
          const scroller = (0, import_react10.useRef)(null);
          const [overflowing, setOverflowing] = (0, import_react10.useState)(false);
          (0, import_react10.useEffect)(() => {
            const el = scroller.current;
            if (!el) return void 0;
            const measure = () => setOverflowing(el.scrollWidth > el.clientWidth + 2);
            measure();
            const observer = new ResizeObserver(measure);
            observer.observe(el);
            return () => observer.disconnect();
          }, [layout?.width, tasks.length]);
          (0, import_react10.useEffect)(() => {
            const el = scroller.current;
            if (!el || !selected) return;
            const node = el.querySelector('[data-selected="true"]');
            if (node) node.scrollIntoView({ block: "nearest", inline: "nearest" });
          }, [selected?.id]);
          if (!selected || !layout) return null;
          const chain = /* @__PURE__ */ new Set([selected.id]);
          let grew = true;
          while (grew) {
            grew = false;
            for (const id of chain) {
              for (const parent of layout.byId.get(id)?.depends_on ?? []) {
                if (!chain.has(parent)) {
                  chain.add(parent);
                  grew = true;
                }
              }
            }
          }
          const attempts = selected.attempts ?? [];
          const selectedTone = STATUS_META[selected.status]?.color ?? T.fg3;
          return /* @__PURE__ */ import_react10.default.createElement("div", { className: "min-w-0" }, /* @__PURE__ */ import_react10.default.createElement("div", { className: "relative" }, /* @__PURE__ */ import_react10.default.createElement(
            "div",
            {
              ref: scroller,
              tabIndex: 0,
              className: "laep-dag-surface overflow-auto",
              "aria-label": bi(
                "任务依赖图，可横向滚动",
                "Task dependency graph, scroll horizontally"
              )
            },
            /* @__PURE__ */ import_react10.default.createElement(
              "div",
              {
                className: "relative",
                style: { width: layout.width, height: layout.height }
              },
              /* @__PURE__ */ import_react10.default.createElement(
                "svg",
                {
                  width: layout.width,
                  height: layout.height,
                  "aria-hidden": true,
                  className: "absolute inset-0 pointer-events-none"
                },
                layout.edges.map((edge) => {
                  const onChain = chain.has(edge.toId) && chain.has(edge.fromId);
                  const active = edge.toId === selected.id || edge.fromId === selected.id;
                  return /* @__PURE__ */ import_react10.default.createElement(
                    "path",
                    {
                      key: edge.key,
                      d: edge.d,
                      fill: "none",
                      stroke: active ? T.accent : onChain ? T.fg3 : T.border,
                      strokeWidth: active ? 1.8 : onChain ? 1.3 : 1,
                      opacity: active || onChain ? 1 : 0.7
                    }
                  );
                })
              ),
              tasks.map((task) => {
                const { x, y } = layout.positions.get(task.id);
                const active = task.id === selected.id;
                const tone = STATUS_META[task.status]?.color ?? T.fg3;
                const onChain = chain.has(task.id);
                const lastAttempt = (task.attempts ?? []).at(-1);
                return /* @__PURE__ */ import_react10.default.createElement(
                  "button",
                  {
                    key: task.id,
                    type: "button",
                    title: task.title,
                    "aria-pressed": active,
                    "data-selected": active ? "true" : "false",
                    onClick: () => setSelectedId(task.id),
                    className: `laep-dag-node laep-node absolute overflow-hidden box-border text-left cursor-pointer text-ink ${active ? "bg-paper border-accent" : onChain ? "bg-inset border-line-strongest" : "bg-inset border-line"}`,
                    style: {
                      left: x,
                      top: y,
                      width: nodeWidth,
                      height: nodeHeight,
                      borderLeft: `3px solid ${tone}`
                    }
                  },
                  /* @__PURE__ */ import_react10.default.createElement("b", { className: "line-clamp-2 text-[13px] leading-[1.25]" }, task.title),
                  /* @__PURE__ */ import_react10.default.createElement("div", { className: "truncate text-[11px] text-caption mt-[3px] mb-1" }, [
                    task.owner_role,
                    task.attempt_count ? `×${task.attempt_count}` : null,
                    formatElapsed(lastAttempt?.duration_ms)
                  ].filter(Boolean).join(" · ")),
                  /* @__PURE__ */ import_react10.default.createElement("div", { className: "flex items-center gap-[5px] flex-wrap" }, /* @__PURE__ */ import_react10.default.createElement(Pill, { s: task.status }), task.executor && /* @__PURE__ */ import_react10.default.createElement("span", { className: "text-[11px] text-caption" }, task.executor), Array.isArray(task.subagents) && task.subagents.length > 0 && /* @__PURE__ */ import_react10.default.createElement("span", { className: "text-[11px] text-accent" }, `+${task.subagents.length} sub`))
                );
              })
            )
          ), overflowing && /* @__PURE__ */ import_react10.default.createElement(
            "div",
            {
              "aria-hidden": true,
              className: "absolute top-0 right-0 bottom-0 w-10 pointer-events-none bg-[linear-gradient(to_right,transparent,var(--wb-paper,rgba(0,0,0,.04)))]"
            }
          )), /* @__PURE__ */ import_react10.default.createElement("div", { className: "text-[11px] text-caption mt-0.5" }, overflowing ? bi(
            "横向滚动查看完整依赖链，点击节点查看步骤详情",
            "Scroll horizontally for the full chain; select a node for details"
          ) : bi("点击节点查看步骤详情", "Select a node for details")), /* @__PURE__ */ import_react10.default.createElement(
            "section",
            {
              key: selected.id,
              className: "py-[10px] px-3 mt-2.5 bg-paper rounded-inner",
              style: { borderLeft: `3px solid ${selectedTone}` }
            },
            /* @__PURE__ */ import_react10.default.createElement("div", { className: "flex items-baseline gap-[9px] flex-wrap pb-[7px]" }, /* @__PURE__ */ import_react10.default.createElement("b", { className: "text-[13px]" }, selected.title), /* @__PURE__ */ import_react10.default.createElement(Pill, { s: selected.status }), selected.executor && /* @__PURE__ */ import_react10.default.createElement(TagChip, { tag: `exec:${selected.executor}`, compact: true }), selected.model_route && /* @__PURE__ */ import_react10.default.createElement(TagChip, { tag: `route:${selected.model_route}`, compact: true }), selected.verifier_profile && /* @__PURE__ */ import_react10.default.createElement(TagChip, { tag: `verify:${selected.verifier_profile}`, compact: true }), Array.isArray(selected.subagents) && selected.subagents.length > 0 && /* @__PURE__ */ import_react10.default.createElement(
              TagChip,
              {
                tag: `subagents:${selected.subagents.length}`,
                compact: true
              }
            ), /* @__PURE__ */ import_react10.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react10.default.createElement("span", { className: "text-[12px] text-caption" }, bi("节点时间线", "Task timeline"))),
            selected.depends_on?.length > 0 && /* @__PURE__ */ import_react10.default.createElement("div", { className: "text-[12px] text-caption mb-[7px]" }, `${bi("依赖 · ", "Depends on · ")}${selected.depends_on.map((id) => layout.byId.get(id)?.title ?? id).join(", ")}`),
            attempts.length ? attempts.map((attempt, index) => /* @__PURE__ */ import_react10.default.createElement(
              AttemptEvidence,
              {
                key: attempt.number,
                attempt,
                task: selected,
                openSession,
                open: attempt.number === inspectedTask?.inspected_attempt && selected.id === inspectedTask?.id || index === attempts.length - 1
              }
            )) : /* @__PURE__ */ import_react10.default.createElement("div", { className: "text-[12px] text-caption" }, selected.attempt_count ? bi(
              `已计数 ${selected.attempt_count} 次尝试，但未捕获结构化详情`,
              `${selected.attempt_count} attempt(s) counted; structured details were not captured`
            ) : bi("暂无执行尝试", "No execution attempts recorded")),
            !attempts.length && selected.session_id && /* @__PURE__ */ import_react10.default.createElement("div", { className: "mt-[7px]" }, /* @__PURE__ */ import_react10.default.createElement(PrimButton, { onClick: () => openSession(selected) }, bi("查看提示词与会话", "Open prompt and conversation")))
          ));
        }
        function WorkflowGraph({ workflow }) {
          const { bi } = useLanguage();
          const tasks = workflow.tasks ?? [];
          if (!tasks.length) return null;
          const nodeWidth = 205;
          const nodeHeight = 112;
          const layout = layoutDag(tasks, {
            nodeWidth,
            nodeHeight,
            columnGap: 42,
            rowGap: 12,
            inset: 5
          });
          return /* @__PURE__ */ import_react10.default.createElement(
            "div",
            {
              className: "overflow-auto py-1",
              tabIndex: 0,
              "aria-label": bi(
                "工作流依赖图，可横向滚动",
                "Workflow dependency graph, scroll horizontally"
              )
            },
            /* @__PURE__ */ import_react10.default.createElement("div", { className: "relative", style: { width: layout.width, height: layout.height } }, /* @__PURE__ */ import_react10.default.createElement(
              "svg",
              {
                width: layout.width,
                height: layout.height,
                "aria-hidden": "true",
                className: "absolute inset-0 pointer-events-none"
              },
              layout.edges.map((edge) => /* @__PURE__ */ import_react10.default.createElement(
                "path",
                {
                  key: edge.key,
                  d: edge.d,
                  fill: "none",
                  stroke: T.border,
                  strokeWidth: "1.25"
                }
              ))
            ), tasks.map((task) => {
              const { x, y } = layout.positions.get(task.id);
              return /* @__PURE__ */ import_react10.default.createElement(
                "article",
                {
                  key: task.id,
                  className: "laep-node absolute overflow-hidden box-border flex flex-col gap-[3px]",
                  style: { left: x, top: y, width: nodeWidth, height: nodeHeight }
                },
                /* @__PURE__ */ import_react10.default.createElement("b", { className: "text-[13px]" }, task.title ?? task.id),
                /* @__PURE__ */ import_react10.default.createElement("span", { className: "text-[12px] text-caption" }, task.role ?? task.type ?? ""),
                /* @__PURE__ */ import_react10.default.createElement("span", { className: "text-[12px] text-caption" }, [
                  task.executor && `exec:${task.executor}`,
                  task.model_route && `model:${task.model_route}`,
                  task.tool_policy
                ].filter(Boolean).join(" · ") || "—"),
                /* @__PURE__ */ import_react10.default.createElement("span", { className: "text-[11px] text-caption" }, [
                  bi(
                    `${task.acceptance?.length ?? 0} 项验收标准`,
                    `${task.acceptance?.length ?? 0} acceptance criteria`
                  ),
                  Array.isArray(task.subagents) && task.subagents.length ? `${task.subagents.length} subagents` : null
                ].filter(Boolean).join(" · "))
              );
            }))
          );
        }

        // client-src/runs.jsx
        var STATUS_FILTERS = [
          ["all", ["全部状态", "All statuses"], null],
          ["review", ["待审批", "Needs decision"], ["waiting_human"]],
          ["attention", ["待排查", "Needs attention"], ["failed", "paused"]],
          ["active", ["进行中", "In progress"], ["queued", "running"]],
          ["finished", ["已结束", "Finished"], ["succeeded", "cancelled"]]
        ];
        var DONE = ["succeeded", "skipped"];
        function patchForRun(patches, run) {
          if (!run) return null;
          if (run.patchset_id) return patches.find((patch) => patch.id === run.patchset_id) ?? null;
          const matches = patches.filter((patch) => patch.run_id === run.id);
          return matches.length === 1 ? matches[0] : null;
        }
        function nextTask(tasks) {
          for (const status of ["waiting_human", "running", "failed", "ready", "pending"]) {
            const task = tasks.find((candidate) => candidate.status === status);
            if (task) return task;
          }
          return null;
        }
        function RunBrief({ run, onDone, onPatch, onEvidence, expandedControls = false, patchReady }) {
          const { bi } = useLanguage();
          const tasks = run.tasks ?? [];
          const task = nextTask(tasks);
          const completed = tasks.filter((step) => DONE.includes(step.status)).length;
          const terminal = ["succeeded", "cancelled"].includes(run.status);
          const waiting = run.status === "waiting_human" && task?.status === "waiting_human";
          const governed = run.governance?.enforce_runner_completion ?? ["llvm.issue-fix", "repo.issue-fix"].includes(run.workflow_id);
          const needsPatch = waiting && task.task_type === "human_checkpoint" && governed;
          const canDecide = waiting && (!governed || task.task_type === "human_checkpoint");
          const text = {
            paused: bi("恢复运行后可继续推进步骤。", "Resume this run to continue its steps."),
            queued: bi(
              "在 DSH 会话中调用 laep_run_next_task 推进此运行。",
              "Use laep_run_next_task in a DSH session to advance this run."
            ),
            running: task?.status === "running" ? bi("Agent 正在执行当前步骤。", "An Agent is working on this step.") : bi("在 DSH 会话中推进下一步。", "Advance the next step from a DSH session."),
            waiting_human: needsPatch ? patchReady === true ? bi(
              "补丁已通过质量门，可以完成人工检查点。",
              "The patch passed its gate. You can complete the checkpoint."
            ) : bi(
              "检查此运行的验证结果与评审，再完成维护者审批。",
              "Review this run’s checks and findings before completing maintainer approval."
            ) : canDecide ? bi("记录检查结论后即可继续。", "Record the checkpoint decision to continue.") : bi("查看阻塞原因后重试运行。", "Inspect the blocker before retrying."),
            failed: bi(
              "查看失败步骤的证据，确认原因后重试。",
              "Inspect the failing step before retrying."
            ),
            succeeded: bi("所有必要步骤已结束。", "All required steps are complete."),
            cancelled: bi("此运行已取消。", "This run was cancelled.")
          }[run.status];
          return /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-brief" }, tasks.length > 0 && /* @__PURE__ */ import_react11.default.createElement("label", { className: "laep-progress" }, /* @__PURE__ */ import_react11.default.createElement("span", null, bi(
            `已完成 ${completed} / ${tasks.length} 步`,
            `${completed} / ${tasks.length} steps complete`
          )), /* @__PURE__ */ import_react11.default.createElement(
            "span",
            {
              className: "laep-progress-track",
              role: "progressbar",
              "aria-valuemin": 0,
              "aria-valuemax": tasks.length,
              "aria-valuenow": completed
            },
            /* @__PURE__ */ import_react11.default.createElement(
              "span",
              {
                className: "laep-progress-fill",
                "data-status": run.status,
                style: {
                  width: `${Math.round(completed / Math.max(1, tasks.length) * 100)}%`
                }
              }
            )
          )), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-next", "data-status": run.status }, /* @__PURE__ */ import_react11.default.createElement("div", null, /* @__PURE__ */ import_react11.default.createElement("strong", null, !terminal && task?.title || bi("运行进展", "Run progress")), text && /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-muted" }, text), !terminal && (task?.error || task?.output?.summary) && /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-output" }, task.error || task.output.summary)), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-actions" }, needsPatch && onPatch && /* @__PURE__ */ import_react11.default.createElement(PrimButton, { variant: "primary", onClick: () => onPatch(task.patchset_id) }, bi("查看补丁与审批", "Open patch and approval")), canDecide && (!needsPatch || !onPatch && patchReady === true) && /* @__PURE__ */ import_react11.default.createElement(CheckpointActions, { task, onDone }), onEvidence && !terminal && task && /* @__PURE__ */ import_react11.default.createElement(PrimButton, { variant: "text", onClick: onEvidence }, bi("查看步骤证据", "Inspect step evidence")), /* @__PURE__ */ import_react11.default.createElement(RunActionBar, { run, onDone, mode: "primary", emphasizePrimary: true }), expandedControls && run.status !== "failed" && /* @__PURE__ */ import_react11.default.createElement("details", { className: "laep-disclosure laep-inline-actions" }, /* @__PURE__ */ import_react11.default.createElement("summary", null, bi("运行操作", "Run actions")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-actions" }, /* @__PURE__ */ import_react11.default.createElement(RunActionBar, { run, onDone, mode: "secondary" }))))));
        }
        function RunDetails({ run: data, reload, onPatch, patch, patchReady }) {
          const { openTaskSession, selectedTask } = useWorkspace();
          const { bi, t, fmtTime: fmtTime2 } = useLanguage();
          const [tab, setTab] = (0, import_react11.useState)("steps");
          const tasks = data.tasks ?? [];
          return /* @__PURE__ */ import_react11.default.createElement("section", { className: "laep-sheet laep-run-detail" }, /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-sheet-header" }, /* @__PURE__ */ import_react11.default.createElement("span", { className: "laep-record-meta" }, data.workflow_id, "@", data.workflow_version), /* @__PURE__ */ import_react11.default.createElement(Pill, { s: data.status })), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-record-meta" }, fmtTime2(data.created_at), elapsedOf(data) != null && ` · ${formatElapsed(elapsedOf(data))}`), /* @__PURE__ */ import_react11.default.createElement(
            RunBrief,
            {
              run: data,
              onDone: reload,
              onPatch,
              patchReady,
              onEvidence: () => setTab("evidence")
            }
          ), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-actions laep-run-menu" }, patch && /* @__PURE__ */ import_react11.default.createElement(PrimButton, { variant: "text", onClick: () => onPatch(patch.id) }, bi("查看补丁", "Open patch")), data.status !== "failed" && /* @__PURE__ */ import_react11.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react11.default.createElement("summary", null, bi("运行操作", "Run actions")), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-actions" }, /* @__PURE__ */ import_react11.default.createElement(RunActionBar, { run: data, onDone: reload, mode: "secondary" })))), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-segments", role: "group", "aria-label": bi("运行详情", "Run detail") }, [
            ["steps", bi("步骤", "Steps")],
            ["evidence", bi("任务证据", "Task evidence")],
            ["history", bi("运行记录", "History")]
          ].map(([id, label]) => /* @__PURE__ */ import_react11.default.createElement(
            "button",
            {
              key: id,
              type: "button",
              "aria-pressed": tab === id,
              onClick: () => setTab(id)
            },
            label
          ))), tab === "steps" && tasks.map((task) => /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-record", key: task.id }, /* @__PURE__ */ import_react11.default.createElement("span", { className: "laep-record-copy" }, /* @__PURE__ */ import_react11.default.createElement("strong", null, task.title), (task.error || task.output?.summary) && /* @__PURE__ */ import_react11.default.createElement("span", { className: "laep-record-meta line-clamp-2" }, task.error || task.output.summary)), /* @__PURE__ */ import_react11.default.createElement(Pill, { s: task.status }), task.session_id && /* @__PURE__ */ import_react11.default.createElement(PrimButton, { variant: "text", onClick: () => openTaskSession(task) }, t("conversation")))), tab === "evidence" && /* @__PURE__ */ import_react11.default.createElement(import_react11.default.Fragment, null, /* @__PURE__ */ import_react11.default.createElement(UsageMeter, { usage: sumTasksUsage(tasks) }), /* @__PURE__ */ import_react11.default.createElement(
            TaskGraph,
            {
              run: data,
              openSession: openTaskSession,
              inspectedTask: selectedTask
            }
          ), /* @__PURE__ */ import_react11.default.createElement(Evidence, { label: bi("工作流配置", "Workflow recipe"), value: data.definition })), tab === "history" && /* @__PURE__ */ import_react11.default.createElement(Timeline, { events: data.events ?? [], tasks, empty: t("noHistory") }));
        }
        function Runs() {
          const { runs, itemTitle, openRun } = useWorkspace();
          const { bi, relTime: relTime2 } = useLanguage();
          const [status, setStatus] = (0, import_react11.useState)("all");
          const allowed = STATUS_FILTERS.find(([id]) => id === status)?.[2];
          const visible = runs.filter((run) => !allowed || allowed.includes(run.status));
          return /* @__PURE__ */ import_react11.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react11.default.createElement(
            "select",
            {
              className: "laep-select",
              "aria-label": bi("按运行状态筛选", "Filter runs by status"),
              value: status,
              onChange: (event) => setStatus(event.target.value)
            },
            STATUS_FILTERS.map(([id, label]) => /* @__PURE__ */ import_react11.default.createElement("option", { key: id, value: id }, bi(...label)))
          ), /* @__PURE__ */ import_react11.default.createElement("div", { className: "laep-run-options" }, visible.map((run) => {
            const next = nextTask(run.tasks ?? []);
            return /* @__PURE__ */ import_react11.default.createElement(
              "button",
              {
                type: "button",
                className: "laep-run-option",
                key: run.id,
                onClick: () => openRun(run.id, run.work_item_id)
              },
              /* @__PURE__ */ import_react11.default.createElement("span", { className: "laep-record-title" }, stripMockPrefix(itemTitle(run.work_item_id))),
              /* @__PURE__ */ import_react11.default.createElement("span", { className: "laep-record-meta" }, /* @__PURE__ */ import_react11.default.createElement(Pill, { s: run.status }), next?.title ?? run.workflow_id, " · ", relTime2(run.created_at)),
              next?.error && /* @__PURE__ */ import_react11.default.createElement("span", { className: "laep-record-meta line-clamp-1" }, next.error)
            );
          }), !visible.length && /* @__PURE__ */ import_react11.default.createElement(EmptyState, null, bi("没有符合条件的运行。", "No runs match this filter."))));
        }

        // client-src/patch-review.jsx
        var import_react13 = __toESM(require("react"), 1);

        // client-src/diff-viewer.jsx
        var import_react12 = __toESM(require("react"), 1);
        var DiffViewerContext = (0, import_react12.createContext)(null);
        var DIFF_THEME_TOKENS = [
          "--dsw-alias-bg-base",
          "--dsw-alias-bg-layer-1",
          "--dsw-alias-bg-layer-2",
          "--dsw-alias-bg-module-platform",
          "--dsw-alias-border-l1",
          "--dsw-alias-border-l2",
          "--dsw-alias-label-primary",
          "--dsw-alias-label-secondary",
          "--dsw-alias-label-tertiary",
          "--dsw-alias-link",
          "--dsw-alias-code-diff-added",
          "--dsw-alias-code-diff-deleted",
          "--dsw-alias-file-diff-added-bg",
          "--dsw-alias-file-diff-added-gutter",
          "--dsw-alias-file-diff-added-marker",
          "--dsw-alias-file-diff-deleted-bg",
          "--dsw-alias-file-diff-deleted-gutter",
          "--dsw-alias-file-diff-deleted-marker"
        ];
        function copyThemeTo(target) {
          if (!target?.document?.body) return;
          const source = getComputedStyle(document.body);
          const root = target.document.documentElement;
          for (const token of DIFF_THEME_TOKENS) {
            const value = source.getPropertyValue(token).trim();
            if (value) root.style.setProperty(token, value);
          }
          const dark = document.body.getAttribute("data-ds-dark-theme");
          if (dark != null) target.document.body.setAttribute("data-ds-dark-theme", dark);
          else target.document.body.removeAttribute("data-ds-dark-theme");
        }
        var diffStyles = `
            .laep-diff {
                background: var(--dsw-alias-bg-base, #0b1017);
                color: var(--dsw-alias-label-primary, #e8eef6);
                font: 13px/1.55 system-ui;
            }
            .laep-diff header {
                position: sticky; top: 0; z-index: 1;
                display: flex; gap: 12px; align-items: center; justify-content: space-between;
                background: var(--dsw-alias-bg-layer-2, #101a26);
                padding: 10px 16px;
                border-bottom: 1px solid var(--dsw-alias-border-l2, #263649);
                font-weight: 600;
            }
            .laep-diff header button {
                background: transparent;
                border: 1px solid var(--dsw-alias-border-l2, #263649);
                border-radius: 6px;
                color: var(--dsw-alias-label-primary, #e8eef6);
                font: inherit; font-size: 12px;
                padding: 3px 10px; cursor: pointer;
            }
            .laep-diff main {
                display: grid;
                grid-template-columns: minmax(110px, 250px) minmax(0, 1fr);
                min-height: calc(100vh - 44px);
            }
            .laep-diff aside {
                position: sticky; top: 44px; align-self: start;
                height: calc(100vh - 72px);
                padding: 12px 14px;
                border-right: 1px solid var(--dsw-alias-border-l2, #263649);
                overflow: auto;
            }
            .laep-diff aside a {
                display: block; color: var(--dsw-alias-link, #9abce6);
                padding: 5px 4px; font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; text-decoration: none; overflow-wrap: anywhere;
            }
            .laep-diff aside a:hover { text-decoration: underline; }
            .laep-diff section { padding: 12px 16px; min-width: 0; }
            .laep-diff article {
                margin: 0 0 16px;
                border: 1px solid var(--dsw-alias-border-l2, #263649);
                border-radius: 8px; overflow: hidden;
                scroll-margin-top: 44px;
            }
            .laep-diff h3 {
                font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0; padding: 8px 12px;
                background: var(--dsw-alias-bg-module-platform, #162231);
                border-bottom: 1px solid var(--dsw-alias-border-l2, #263649);
                display: flex; gap: 10px; align-items: baseline;
            }
            .laep-diff h3 .stat { color: var(--dsw-alias-label-tertiary, #91a3b8); font-weight: 400; }
            .laep-diff .code { overflow: auto; font: 12px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace; }
            .laep-diff .row {
                display: grid;
                grid-template-columns: 46px 46px 16px minmax(0, 1fr);
                min-width: max-content;
            }
            .laep-diff .row > span { padding: 0 4px; white-space: pre; }
            .laep-diff .no {
                text-align: right;
                color: var(--dsw-alias-label-tertiary, #91a3b8);
                user-select: none;
            }
            .laep-diff .marker { text-align: center; user-select: none; }
            .laep-diff .row.full { grid-template-columns: minmax(0, 1fr); }
            .laep-diff .add { background: var(--dsw-alias-file-diff-added-bg, #123324); }
            .laep-diff .add .marker, .laep-diff .add .no {
                color: var(--dsw-alias-file-diff-added-marker, #9be2bd);
            }
            .laep-diff .del { background: var(--dsw-alias-file-diff-deleted-bg, #3b2026); }
            .laep-diff .del .marker, .laep-diff .del .no {
                color: var(--dsw-alias-file-diff-deleted-marker, #ffb1b7);
            }
            .laep-diff .hunk {
                color: var(--dsw-alias-link, #8db9f1);
                background: var(--dsw-alias-bg-layer-1, #101a26);
                border-block: 1px solid var(--dsw-alias-border-l2, #263649);
            }
            .laep-diff .meta { color: var(--dsw-alias-label-tertiary, #91a3b8); }
        `;
        var META_LINE = /^(diff --git |index |--- |\+\+\+ |new file mode |deleted file mode |similarity index |rename |old mode |new mode )/;
        var HUNK_LINE = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/;
        function annotate(lines) {
          let oldNo = 0;
          let newNo = 0;
          return lines.map((line) => {
            if (HUNK_LINE.test(line)) {
              const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
              oldNo = Number(hunk?.[1] ?? 0);
              newNo = Number(hunk?.[2] ?? 0);
              return { line, kind: "hunk" };
            }
            if (META_LINE.test(line) || line.startsWith("\\")) return { line, kind: "meta" };
            if (line.startsWith("+")) return { line, kind: "add", old: "", next: newNo++ };
            if (line.startsWith("-")) return { line, kind: "del", old: oldNo++, next: "" };
            return { line, kind: "ctx", old: oldNo++, next: newNo++ };
          });
        }
        function diffFiles(diff, metadataLabel) {
          const files = [];
          let current;
          for (const line of String(diff ?? "").split("\n")) {
            const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
            if (match || !current) {
              current = { name: match?.[2] ?? metadataLabel, lines: [] };
              files.push(current);
            }
            current.lines.push(line);
          }
          return files;
        }
        function DiffViewer({ diff, id, title, onClose }) {
          const { bi } = useLanguage();
          const files = diffFiles(diff, bi("Diff 元信息", "Diff metadata"));
          return /* @__PURE__ */ import_react12.default.createElement("div", { className: "laep-diff" }, /* @__PURE__ */ import_react12.default.createElement("style", null, onClose ? diffStyles : "body { margin: 0; background: var(--dsw-alias-bg-base, #0b1017); }" + diffStyles), /* @__PURE__ */ import_react12.default.createElement("header", null, /* @__PURE__ */ import_react12.default.createElement("span", null, title), onClose && /* @__PURE__ */ import_react12.default.createElement("button", { type: "button", onClick: onClose }, bi("关闭", "Close"))), /* @__PURE__ */ import_react12.default.createElement("main", null, /* @__PURE__ */ import_react12.default.createElement("aside", null, files.map(({ name }, index) => /* @__PURE__ */ import_react12.default.createElement("a", { key: index, href: `#${id}-${index}` }, name))), /* @__PURE__ */ import_react12.default.createElement("section", null, files.map(({ name, lines }, index) => {
            const rows = annotate(lines);
            const added = rows.filter((row) => row.kind === "add").length;
            const removed = rows.filter((row) => row.kind === "del").length;
            return /* @__PURE__ */ import_react12.default.createElement("article", { key: index, id: `${id}-${index}` }, /* @__PURE__ */ import_react12.default.createElement("h3", null, /* @__PURE__ */ import_react12.default.createElement("span", null, name), /* @__PURE__ */ import_react12.default.createElement("span", { className: "stat" }, `+${added} −${removed}`)), /* @__PURE__ */ import_react12.default.createElement("div", { className: "code" }, rows.map((row, rowIndex) => {
              if (row.kind === "hunk" || row.kind === "meta") {
                return /* @__PURE__ */ import_react12.default.createElement(
                  "div",
                  {
                    key: rowIndex,
                    className: `row full ${row.kind}`
                  },
                  /* @__PURE__ */ import_react12.default.createElement("span", null, row.line || " ")
                );
              }
              return /* @__PURE__ */ import_react12.default.createElement("div", { key: rowIndex, className: `row ${row.kind}` }, /* @__PURE__ */ import_react12.default.createElement("span", { className: "no" }, row.old), /* @__PURE__ */ import_react12.default.createElement("span", { className: "no" }, row.next), /* @__PURE__ */ import_react12.default.createElement("span", { className: "marker" }, row.kind === "add" ? "+" : row.kind === "del" ? "−" : ""), /* @__PURE__ */ import_react12.default.createElement("span", null, row.line || " "));
            })));
          }))));
        }
        function DiffViewerProvider({ children }) {
          const { createPortal } = useHost();
          const [popups, setPopups] = (0, import_react12.useState)([]);
          const [inline, setInline] = (0, import_react12.useState)(null);
          const windows = (0, import_react12.useRef)(/* @__PURE__ */ new Map());
          const sequence = (0, import_react12.useRef)(0);
          (0, import_react12.useEffect)(() => {
            const opened = windows.current;
            return () => {
              for (const [popup, onClose] of opened) {
                popup.removeEventListener("pagehide", onClose);
                popup.close();
              }
              opened.clear();
            };
          }, []);
          (0, import_react12.useEffect)(() => {
            if (!popups.length) return;
            const observer = new MutationObserver(() => {
              for (const [popup] of windows.current) {
                if (!popup.closed) copyThemeTo(popup);
              }
            });
            observer.observe(document.body, {
              attributes: true,
              attributeFilter: ["data-ds-dark-theme", "class", "style"]
            });
            return () => observer.disconnect();
          }, [popups.length]);
          (0, import_react12.useEffect)(() => {
            if (!inline) return;
            const onKey = (event) => {
              if (event.key === "Escape") setInline(null);
            };
            window.addEventListener("keydown", onKey);
            return () => window.removeEventListener("keydown", onKey);
          }, [inline]);
          function open(diff, title) {
            const id = `laep-diff-${sequence.current++}`;
            const popup = createPortal ? window.open("", "_blank") : null;
            if (!popup) {
              setInline({ id, diff, title });
              return;
            }
            popup.document.title = title;
            popup.opener = null;
            copyThemeTo(popup);
            const close = () => {
              windows.current.delete(popup);
              setPopups((previous) => previous.filter((item) => item.id !== id));
            };
            windows.current.set(popup, close);
            popup.addEventListener("pagehide", close, { once: true });
            setPopups((previous) => [...previous, { id, diff, title, target: popup.document.body }]);
            popup.focus();
          }
          return /* @__PURE__ */ import_react12.default.createElement(DiffViewerContext.Provider, { value: open }, children, popups.map(
            ({ target, ...viewer }) => createPortal(/* @__PURE__ */ import_react12.default.createElement(DiffViewer, { ...viewer }), target, viewer.id)
          ), inline && /* @__PURE__ */ import_react12.default.createElement(
            "div",
            {
              role: "dialog",
              "aria-modal": "true",
              "aria-label": inline.title,
              onClick: (event) => {
                if (event.target === event.currentTarget) setInline(null);
              },
              className: "fixed inset-0 z-[60] overflow-auto px-[4vw] py-[4vh] bg-[rgba(8,12,20,.5)]"
            },
            /* @__PURE__ */ import_react12.default.createElement("div", { className: "rounded-card overflow-hidden shadow-[0_24px_64px_rgba(0,0,0,.35)]" }, /* @__PURE__ */ import_react12.default.createElement(DiffViewer, { ...inline, onClose: () => setInline(null) }))
          ));
        }
        function useDiffViewer() {
          return (0, import_react12.useContext)(DiffViewerContext);
        }

        // client-src/patch-review.jsx
        var SMALL_CLS = "text-[11px] text-caption";
        function PatchChangedFiles({ files }) {
          if (!files.length) return null;
          return /* @__PURE__ */ import_react13.default.createElement("div", { className: "bg-inset rounded-inner p-2 mb-2" }, files.map((file, i) => {
            const fp = typeof file === "string" ? file : file.path ?? file.new_path ?? file.old_path ?? "";
            const { dir, base } = splitFilePath(fp);
            return /* @__PURE__ */ import_react13.default.createElement(
              "div",
              {
                key: i,
                className: "font-mono text-[12px] py-1 border-t border-line text-muted"
              },
              typeof file === "string" || fp ? /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, dir && /* @__PURE__ */ import_react13.default.createElement("span", { className: "text-caption" }, dir), /* @__PURE__ */ import_react13.default.createElement("span", { className: "text-ink" }, base)) : `${file.status ?? "M"}  ${file.old_path ?? JSON.stringify(file)}`
            );
          }));
        }
        function PatchGateSummary({ gate }) {
          const { bi } = useLanguage();
          if (!gate) return /* @__PURE__ */ import_react13.default.createElement(Skeleton, { rows: 2, height: 12 });
          const fields = [
            [gate.reviewed, bi("审查通过", "Review accepted"), bi("待审查", "Review pending")],
            [
              gate.checks_passed,
              bi("验证通过", "Checks passed"),
              bi("缺少通过的验证", "Passing checks missing")
            ],
            [
              gate.blocking_findings === 0,
              bi("无阻塞问题", "No blocking findings"),
              bi(
                `${gate.blocking_findings} 个阻塞问题`,
                `${gate.blocking_findings} blocking findings`
              )
            ],
            [
              gate.approved,
              bi("维护者已批准", "Maintainer approved"),
              bi("待维护者批准", "Approval pending")
            ]
          ];
          return /* @__PURE__ */ import_react13.default.createElement("ul", { className: "laep-patch-gate", "aria-label": bi("补丁质量门", "Patch quality gate") }, fields.map(([ok, passed, pending]) => /* @__PURE__ */ import_react13.default.createElement("li", { key: passed, "data-complete": ok }, /* @__PURE__ */ import_react13.default.createElement("span", { "aria-hidden": "true" }, ok ? "✓" : "○"), " ", ok ? passed : pending)));
        }
        function PatchEvidenceLists({ reviews, checks, approvals }) {
          const { bi } = useLanguage();
          return /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, reviews.length > 0 && /* @__PURE__ */ import_react13.default.createElement(
            "div",
            {
              className: "my-2.5 border-t border-line pt-2"
            },
            /* @__PURE__ */ import_react13.default.createElement("b", { className: "text-[11px] text-muted" }, bi("审查结论", "Reviews")),
            reviews.slice().reverse().map((review) => /* @__PURE__ */ import_react13.default.createElement(
              "div",
              {
                key: review.id,
                className: "flex flex-wrap gap-1.5 items-baseline pt-[5px]"
              },
              /* @__PURE__ */ import_react13.default.createElement(Pill, { s: review.status }),
              /* @__PURE__ */ import_react13.default.createElement("span", { className: SMALL_CLS }, `${review.kind ?? "review"} · ${review.reviewer_id ?? "reviewer"}`),
              /* @__PURE__ */ import_react13.default.createElement("span", { className: "flex-[1_1_100%] text-[12px] text-muted whitespace-pre-wrap" }, review.summary || bi("未填写审查摘要", "No review summary"))
            ))
          ), checks.length > 0 && /* @__PURE__ */ import_react13.default.createElement(
            "div",
            {
              className: "my-2.5 border-t border-line pt-2"
            },
            /* @__PURE__ */ import_react13.default.createElement("b", { className: "text-[11px] text-muted" }, bi("质量检查", "Quality checks")),
            checks.slice().reverse().map((check) => /* @__PURE__ */ import_react13.default.createElement(
              "div",
              {
                key: check.id,
                className: "border-t border-line py-1.5"
              },
              /* @__PURE__ */ import_react13.default.createElement("div", { className: "flex gap-[7px] items-center flex-wrap" }, /* @__PURE__ */ import_react13.default.createElement(Pill, { s: check.status }), /* @__PURE__ */ import_react13.default.createElement("b", { className: "text-[11px]" }, check.check_type ?? bi("检查", "Check")), /* @__PURE__ */ import_react13.default.createElement("span", { className: "font-mono text-[11px] text-caption [overflow-wrap:anywhere]" }, check.command || bi("未记录命令", "No command recorded"))),
              /* @__PURE__ */ import_react13.default.createElement("div", { className: "text-[11px] text-muted mt-[3px]" }, check.summary || bi("未填写检查摘要", "No check summary")),
              (check.evidence ?? []).length > 0 && /* @__PURE__ */ import_react13.default.createElement("details", { className: "mt-[3px]" }, /* @__PURE__ */ import_react13.default.createElement("summary", { className: "cursor-pointer text-[11px] text-caption" }, bi(
                `查看证据 · ${check.evidence.length} 项`,
                `View evidence · ${check.evidence.length} item(s)`
              )), /* @__PURE__ */ import_react13.default.createElement("ul", { className: "my-1 pl-[18px] text-[11px] text-muted" }, check.evidence.map((evidence, i) => /* @__PURE__ */ import_react13.default.createElement("li", { key: i, className: "[overflow-wrap:anywhere]" }, typeof evidence === "string" ? evidence : JSON.stringify(evidence)))))
            ))
          ), approvals.length > 0 && /* @__PURE__ */ import_react13.default.createElement(
            "div",
            {
              className: "my-2.5 border-t border-line pt-2"
            },
            /* @__PURE__ */ import_react13.default.createElement("b", { className: "text-[11px] text-muted" }, bi("批准记录", "Approvals")),
            approvals.slice().reverse().map((approval) => /* @__PURE__ */ import_react13.default.createElement(
              "div",
              {
                key: approval.id,
                className: "flex flex-wrap gap-[7px] pt-[5px]"
              },
              /* @__PURE__ */ import_react13.default.createElement(Pill, { s: approval.decision }),
              /* @__PURE__ */ import_react13.default.createElement("span", { className: SMALL_CLS }, `${approval.actor_id ?? bi("维护者", "Maintainer")} · ${approval.actor_role ?? ""}`),
              /* @__PURE__ */ import_react13.default.createElement("span", { className: "flex-[1_1_100%] text-[11px] text-muted" }, approval.reason || bi("未填写批准理由", "No approval reason"))
            ))
          ));
        }
        function PatchDecisionForm({ kind, draft, setDraft, verifiers, busy, onSubmit, onCancel }) {
          const { bi, t } = useLanguage();
          const summaryLabel = kind === "approve" ? bi("批准理由", "Approval reason") : kind === "test" ? bi("实际检查结果", "Check result") : bi("审查结论", "Review summary");
          const summaryPlaceholder = kind === "approve" ? bi("批准理由", "Approval reason") : kind === "test" ? bi("实际检查结果摘要", "Summary of the observed result") : kind === "changes" ? bi("要求修改的原因", "Reason for requesting changes") : bi("审查结论", "Review summary");
          return /* @__PURE__ */ import_react13.default.createElement(
            "form",
            {
              onSubmit,
              onClick: (e) => e.stopPropagation(),
              className: "flex-[1_1_100%] grid gap-2 mt-2"
            },
            kind === "test" && /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement(
              "select",
              {
                className: "laep-input",
                "aria-label": bi("验证配置 (VerifierProfile)", "VerifierProfile"),
                value: draft.check_type,
                onChange: (e) => setDraft((v) => ({ ...v, check_type: e.target.value }))
              },
              /* @__PURE__ */ import_react13.default.createElement("option", { value: "verification" }, bi("通用验证 (verification)", "Generic verification")),
              (verifiers ?? []).map((v) => /* @__PURE__ */ import_react13.default.createElement("option", { key: v.id, value: v.check_type ?? v.id }, `${v.name ?? v.id} (${v.id})`))
            ), /* @__PURE__ */ import_react13.default.createElement(
              "input",
              {
                className: "laep-input",
                "aria-label": bi("实际检查命令", "Check command"),
                placeholder: bi(
                  "实际检查命令，例如 npm test / cargo test / go test ./...",
                  "Command actually run, e.g. npm test / cargo test / go test ./..."
                ),
                value: draft.command,
                onChange: (e) => setDraft((v) => ({ ...v, command: e.target.value }))
              }
            )),
            /* @__PURE__ */ import_react13.default.createElement(
              "textarea",
              {
                className: "laep-input",
                "aria-label": summaryLabel,
                placeholder: summaryPlaceholder,
                rows: 3,
                value: draft.summary,
                onChange: (e) => setDraft((v) => ({ ...v, summary: e.target.value }))
              }
            ),
            kind === "changes" && /* @__PURE__ */ import_react13.default.createElement(
              "textarea",
              {
                className: "laep-input",
                "aria-label": bi("审查发现", "Findings"),
                placeholder: bi(
                  "每行填写一条审查发现标题，可留空",
                  "Enter one finding title per line, or leave empty"
                ),
                rows: 3,
                value: draft.findings,
                onChange: (e) => setDraft((v) => ({ ...v, findings: e.target.value }))
              }
            ),
            /* @__PURE__ */ import_react13.default.createElement("div", { className: "flex gap-1.5" }, /* @__PURE__ */ import_react13.default.createElement(PrimButton, { variant: "primary", disabled: busy != null, type: "submit" }, bi("确认记录", "Save decision")), /* @__PURE__ */ import_react13.default.createElement(PrimButton, { disabled: busy != null, onClick: onCancel }, t("cancel")))
          );
        }
        function PatchFindingsList({ findings, busy, onResolve, onLocation }) {
          const { bi } = useLanguage();
          if (!findings.length) return null;
          return /* @__PURE__ */ import_react13.default.createElement("div", { className: "mt-2.5" }, /* @__PURE__ */ import_react13.default.createElement("div", { className: "text-[12px] font-semibold text-muted mb-1" }, `${bi("审查发现", "Findings")} (${findings.length})`), findings.map((f) => /* @__PURE__ */ import_react13.default.createElement(
            "div",
            {
              key: f.id,
              className: "flex items-center gap-2 py-1 flex-wrap"
            },
            /* @__PURE__ */ import_react13.default.createElement(
              "span",
              {
                className: "text-[11px] font-bold",
                style: { color: SEV_COLOR[f.severity] ?? T.fg2 }
              },
              f.severity
            ),
            /* @__PURE__ */ import_react13.default.createElement("span", { className: "text-[12px]" }, f.title),
            f.file_path && (onLocation ? /* @__PURE__ */ import_react13.default.createElement(PrimButton, { variant: "text", onClick: () => onLocation(f) }, /* @__PURE__ */ import_react13.default.createElement("code", null, f.file_path + (f.line_start ? ":" + f.line_start : ""))) : /* @__PURE__ */ import_react13.default.createElement("code", { className: "text-[11px] text-caption" }, f.file_path + (f.line_start ? ":" + f.line_start : ""))),
            f.description && /* @__PURE__ */ import_react13.default.createElement("p", { className: "basis-full text-meta whitespace-pre-wrap [overflow-wrap:anywhere]" }, f.description),
            /* @__PURE__ */ import_react13.default.createElement("span", { className: "text-[11px] text-caption" }, `${f.kind}/${f.reviewer}`),
            /* @__PURE__ */ import_react13.default.createElement("span", { className: "flex-1" }),
            f.resolution_status === "open" && ["critical", "high"].includes(f.severity) ? /* @__PURE__ */ import_react13.default.createElement(
              PrimButton,
              {
                busy: busy === "fnd:" + f.id,
                disabled: busy != null,
                onClick: (e) => {
                  e.stopPropagation();
                  onResolve(f);
                }
              },
              bi("标记已解决", "Mark resolved")
            ) : /* @__PURE__ */ import_react13.default.createElement(Pill, { s: f.resolution_status })
          )));
        }
        function InlinePatchReview({ diff, findings, busy, onResolve }) {
          const { bi } = useLanguage();
          const metadata = bi("Diff 元信息", "Diff metadata");
          const files = (0, import_react13.useMemo)(() => diff ? diffFiles(diff, metadata) : [], [diff, metadata]);
          const [selected, setSelected] = (0, import_react13.useState)("");
          const [focus, setFocus] = (0, import_react13.useState)(null);
          const [locationNote, setLocationNote] = (0, import_react13.useState)("");
          const viewer = (0, import_react13.useRef)(null);
          const current = files.find((file) => file.name === selected) ?? files[0];
          const lines = (0, import_react13.useMemo)(() => current ? annotate(current.lines) : [], [current]);
          const focusIndex = focus?.line ? [lines.findIndex((row) => row.next === focus.line), lines.findIndex((row) => row.old === focus.line)].find((index) => index >= 0) : null;
          const blocking = (finding) => finding.resolution_status === "open" && ["critical", "high"].includes(finding.severity);
          const orderedFindings = findings.toSorted((a, b) => Number(blocking(b)) - Number(blocking(a)));
          (0, import_react13.useEffect)(() => {
            if (!focus) return;
            const target = focusIndex == null ? viewer.current : viewer.current?.querySelector(`[data-diff-line="${focusIndex}"]`);
            target?.focus({ preventScroll: true });
            target?.scrollIntoView({ block: "nearest", inline: "nearest" });
          }, [focus, focusIndex]);
          const openLocation = (finding) => {
            const file = files.find((item) => item.name === finding.file_path || item.lines.includes("--- a/" + finding.file_path));
            if (!file) {
              setLocationNote(bi("该文件不在此补丁的差异中。", "This file is outside the patch diff."));
              return;
            }
            setLocationNote("");
            setSelected(file.name);
            setFocus({ line: Number(finding.line_start) });
          };
          return /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-inline-review" }, /* @__PURE__ */ import_react13.default.createElement("section", { className: "min-w-0" }, /* @__PURE__ */ import_react13.default.createElement("h3", null, bi("代码差异", "Code diff")), files.length ? /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement("label", { className: "flex flex-wrap gap-2 items-center mb-2" }, bi("变更文件", "Changed file"), /* @__PURE__ */ import_react13.default.createElement(
            "select",
            {
              className: "laep-select max-w-full",
              value: current.name,
              onChange: (event) => {
                setSelected(event.target.value);
                setFocus(null);
                setLocationNote("");
                if (viewer.current) viewer.current.scrollTop = 0;
              }
            },
            files.map(({ name }, index) => /* @__PURE__ */ import_react13.default.createElement("option", { key: index, value: name }, name))
          )), /* @__PURE__ */ import_react13.default.createElement("div", { ref: viewer, tabIndex: 0, "aria-label": current.name, className: "laep-inline-diff" }, lines.map(({ line, kind, old, next }, index) => /* @__PURE__ */ import_react13.default.createElement(
            "div",
            {
              key: index,
              className: "laep-inline-diff-row",
              "data-kind": kind,
              "data-diff-line": index,
              "data-highlight": focusIndex === index || void 0,
              tabIndex: focusIndex === index ? -1 : void 0
            },
            /* @__PURE__ */ import_react13.default.createElement("span", { "aria-hidden": "true" }, old ?? ""),
            /* @__PURE__ */ import_react13.default.createElement("span", { "aria-hidden": "true" }, next ?? ""),
            /* @__PURE__ */ import_react13.default.createElement("code", null, line || " ")
          )))) : /* @__PURE__ */ import_react13.default.createElement(EmptyState, null, bi("此补丁暂无可显示的代码差异。", "No code diff is available."))), /* @__PURE__ */ import_react13.default.createElement("section", { className: "min-w-0" }, /* @__PURE__ */ import_react13.default.createElement("h3", null, bi("审查发现", "Review findings")), locationNote && /* @__PURE__ */ import_react13.default.createElement("p", { role: "status" }, locationNote), focus?.line > 0 && focusIndex == null && !locationNote && /* @__PURE__ */ import_react13.default.createElement("p", { role: "status" }, bi("这一行未出现在差异中，已打开该文件。", "That line is outside the diff. The file is open.")), orderedFindings.length ? /* @__PURE__ */ import_react13.default.createElement(
            PatchFindingsList,
            {
              findings: orderedFindings,
              busy,
              onResolve,
              onLocation: openLocation
            }
          ) : /* @__PURE__ */ import_react13.default.createElement(EmptyState, null, bi("暂无审查发现。", "No review findings."))));
        }
        function PatchCard({ patch: p, workspacePath: ws, selected = false, inlineReview = false, checkpointActions }) {
          const openDiffViewer = useDiffViewer();
          const { expanded, patchDetails, togglePatch, busy, act, reloadPatch, say, verifiers } = useWorkspace();
          const { bi, t } = useLanguage();
          const { api, betterSidebarService } = useHost();
          const [decisionForm, setDecisionForm] = (0, import_react13.useState)(null);
          const [decisionDraft, setDecisionDraft] = (0, import_react13.useState)({
            summary: "",
            command: "",
            check_type: "verification",
            findings: ""
          });
          const open = selected || !!expanded[p.id];
          const d = patchDetails[p.id];
          const gate = d?.gate;
          const reviews = d?.reviews ?? [];
          const checks = d?.quality_checks ?? [];
          const approvals = d?.approvals ?? [];
          const headSha = p.head_commit_sha ?? d?.head_commit_sha ?? null;
          const changedFiles = d?.changed_files ?? p.changed_files ?? [];
          const findings = reviews.flatMap(
            (r) => (r.findings ?? []).map((f) => ({
              ...f,
              review_id: r.id,
              reviewer: r.reviewer_id,
              kind: r.kind
            }))
          );
          const beginDecision = (kind) => {
            setDecisionForm(kind);
            setDecisionDraft({
              summary: "",
              command: "",
              check_type: verifiers?.[0]?.check_type ?? "verification",
              findings: ""
            });
          };
          const submitDecision = async (event) => {
            event.preventDefault();
            event.stopPropagation();
            const summary = decisionDraft.summary.trim();
            if (decisionForm !== "test" && !summary) {
              say(bi("请填写结论或理由", "Enter a conclusion or reason"));
              return;
            }
            if (decisionForm === "test" && (!decisionDraft.command.trim() || !summary)) {
              say(
                bi("请填写实际检查命令和结果摘要", "Enter the command actually run and its result")
              );
              return;
            }
            const findingsForReview = decisionForm === "changes" ? decisionDraft.findings.split("\n").map((title) => title.trim()).filter(Boolean).map((title) => ({ severity: "high", title, description: summary })) : [];
            const action = decisionForm;
            const result = await act(`patch:${action}:${p.id}`, async () => {
              if (action === "approve") {
                await api("approvals", {
                  body: {
                    subject_type: "patchset",
                    subject_id: p.id,
                    subject_version: d.diff_sha256,
                    decision: "approved",
                    reason: summary
                  }
                });
                return { summary: bi("补丁已批准", "Patch approved") };
              }
              if (action === "test") {
                await api(`patchsets/${p.id}/checks`, {
                  body: {
                    status: "passed",
                    check_type: decisionDraft.check_type || "verification",
                    command: decisionDraft.command.trim(),
                    summary,
                    evidence: [decisionDraft.command.trim()]
                  }
                });
                return { summary: bi("验证结果已记录", "Check recorded") };
              }
              await api(`patchsets/${p.id}/reviews`, {
                body: {
                  kind: "human",
                  status: action === "changes" ? "changes_requested" : "accepted",
                  summary,
                  findings: findingsForReview
                }
              });
              return { summary: bi("审查结论已记录", "Review recorded") };
            });
            if (result) {
              setDecisionForm(null);
              await reloadPatch(p.id);
            }
          };
          const resolveFinding = (f) => act("fnd:" + f.id, async () => {
            await api(`patchsets/${p.id}/findings`, {
              body: {
                review_id: f.review_id,
                finding_id: f.id,
                resolution: "resolved"
              }
            });
            await reloadPatch(p.id);
            return { summary: bi("已标记为解决", "Finding resolved") };
          });
          const sidebarSvc = betterSidebarService();
          const decisionButton = (action, label, variant = "outline") => /* @__PURE__ */ import_react13.default.createElement(
            PrimButton,
            {
              variant,
              busy: busy === `patch:${action}:${p.id}`,
              disabled: busy != null || !gate || action === "approve" && !gate.reviewed,
              onClick: () => beginDecision(action)
            },
            label
          );
          const accept = bi("审查通过", "Accept review");
          const approve = bi("批准补丁", "Approve patch");
          const canApprove = gate?.reviewed && gate?.checks_passed && gate.blocking_findings === 0;
          const heading = /* @__PURE__ */ import_react13.default.createElement(import_react13.default.Fragment, null, /* @__PURE__ */ import_react13.default.createElement("span", { className: "laep-record-copy" }, /* @__PURE__ */ import_react13.default.createElement("strong", { className: "laep-record-title" }, `PatchSet #${p.sequence}`), /* @__PURE__ */ import_react13.default.createElement("span", { className: "laep-record-meta" }, p.branch ?? bi("无分支", "No branch"), headSha && ` · ${headSha.slice(0, 8)}`, " · ", changedFiles.length, " ", bi("个文件", "files"))), gate && /* @__PURE__ */ import_react13.default.createElement(Pill, { s: gate.ready ? "gate_ready" : "gate_blocked" }));
          const changes = bi("变更文件", "Changed files");
          const evidence = bi("验证、审查及审批记录", "Checks, reviews & approvals");
          return /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-patch-detail" }, selected ? /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-record laep-patch-heading" }, heading) : /* @__PURE__ */ import_react13.default.createElement(
            "button",
            {
              type: "button",
              className: "laep-record",
              "aria-expanded": open,
              onClick: () => togglePatch(p.id)
            },
            heading,
            /* @__PURE__ */ import_react13.default.createElement("span", { "aria-hidden": "true", className: "laep-record-trailing" }, open ? "⌄" : "›")
          ), open && /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-patch-content" }, gate ? /* @__PURE__ */ import_react13.default.createElement(PatchGateSummary, { gate }) : /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-muted" }, bi("尚未取得补丁质量门证据。", "Patch gate evidence is unavailable.")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-list-toolbar" }, gate?.blocking_findings > 0 ? decisionButton("changes", bi("要求修改", "Request changes"), "primary") : gate && !gate.reviewed && decisionButton("accepted", accept, "primary"), canApprove && !gate.approved && decisionButton("approve", approve, "primary"), !gate && /* @__PURE__ */ import_react13.default.createElement(PrimButton, { variant: "text", onClick: () => reloadPatch(p.id) }, bi("重新读取补丁", "Reload patch")), !inlineReview && /* @__PURE__ */ import_react13.default.createElement(
            PrimButton,
            {
              disabled: busy != null || !(d?.diff || p.diff),
              onClick: (e) => {
                e.stopPropagation();
                openDiffViewer(
                  d?.diff ?? p.diff ?? "",
                  `PatchSet #${p.sequence} · ${p.branch ?? "unbranched"}`
                );
              }
            },
            bi("查看 Diff", "View diff")
          ), ws && headSha && sidebarSvc && /* @__PURE__ */ import_react13.default.createElement(
            PrimButton,
            {
              disabled: busy != null,
              title: t("wtOpenHint"),
              onClick: (e) => {
                e.stopPropagation();
                sidebarSvc.openTab({
                  type: "diff",
                  title: `PatchSet #${p.sequence}`,
                  diff: {
                    kind: "commit",
                    hash: headSha.slice(0, 8),
                    hashFull: headSha,
                    subject: `PatchSet #${p.sequence}`,
                    worktree: ws,
                    repoRoot: ws
                  }
                });
              }
            },
            t("wtSidebarDiff")
          ), gate && /* @__PURE__ */ import_react13.default.createElement("details", { className: "laep-disclosure laep-inline-actions" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, bi("其他操作", "More actions")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-list-toolbar" }, !gate.blocking_findings && decisionButton("changes", bi("要求修改", "Request changes")), decisionButton(
            "test",
            bi("记录测试通过", "Record passing test")
          ), gate.reviewed && decisionButton("accepted", accept), canApprove && gate.approved && decisionButton("approve", approve))), decisionForm && /* @__PURE__ */ import_react13.default.createElement(
            PatchDecisionForm,
            {
              kind: decisionForm,
              draft: decisionDraft,
              setDraft: setDecisionDraft,
              verifiers,
              busy,
              onSubmit: submitDecision,
              onCancel: () => setDecisionForm(null)
            }
          )), checkpointActions, inlineReview && d && /* @__PURE__ */ import_react13.default.createElement(
            InlinePatchReview,
            {
              diff: d.diff ?? p.diff,
              findings,
              busy,
              onResolve: resolveFinding
            }
          ), !inlineReview && findings.length > 0 && /* @__PURE__ */ import_react13.default.createElement(
            PatchFindingsList,
            {
              findings,
              busy,
              onResolve: resolveFinding
            }
          ), !inlineReview && /* @__PURE__ */ import_react13.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, changes, " (", changedFiles.length, ")"), /* @__PURE__ */ import_react13.default.createElement(PatchChangedFiles, { files: changedFiles })), /* @__PURE__ */ import_react13.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, evidence), /* @__PURE__ */ import_react13.default.createElement(
            PatchEvidenceLists,
            {
              reviews,
              checks,
              approvals
            }
          )), /* @__PURE__ */ import_react13.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react13.default.createElement("summary", null, bi("提交与补丁标识", "Commit & patch identifiers")), /* @__PURE__ */ import_react13.default.createElement("dl", { className: "laep-patch-identifiers" }, /* @__PURE__ */ import_react13.default.createElement("dt", null, bi("补丁 ID", "Patch ID")), /* @__PURE__ */ import_react13.default.createElement("dd", null, p.id), /* @__PURE__ */ import_react13.default.createElement("dt", null, "Diff SHA-256"), /* @__PURE__ */ import_react13.default.createElement("dd", null, p.diff_sha256), /* @__PURE__ */ import_react13.default.createElement("dt", null, bi("基线提交", "Base commit")), /* @__PURE__ */ import_react13.default.createElement("dd", null, p.base_commit_sha ?? "—"), /* @__PURE__ */ import_react13.default.createElement("dt", null, bi("补丁提交", "Head commit")), /* @__PURE__ */ import_react13.default.createElement("dd", null, p.head_commit_sha ?? "—"), /* @__PURE__ */ import_react13.default.createElement("dt", null, bi("改动行数", "Changed lines")), /* @__PURE__ */ import_react13.default.createElement("dd", null, "+", p.insertions ?? 0, " / −", p.deletions ?? 0)))));
        }
        function PatchReviewView() {
          const { cc, workItems, itemTitle, activePack, openWorkItem } = useWorkspace();
          const { bi, relTime: relTime2 } = useLanguage();
          const [showHistory, setShowHistory] = (0, import_react13.useState)(false);
          const items = new Set(workItems.map((item) => item.id));
          const patches = (cc?.patchsets ?? []).filter((patch) => activePack === "all" || items.has(patch.work_item_id));
          const seen = /* @__PURE__ */ new Set();
          const queue = patches.filter((patch) => {
            const first = !seen.has(patch.work_item_id);
            seen.add(patch.work_item_id);
            return patch.awaiting_checkpoint || first && !patch.gate?.ready;
          }).sort((a, b) => Number(Boolean(b.gate?.checks_passed && b.gate?.reviewed && !b.gate?.blocking_findings)) - Number(Boolean(a.gate?.checks_passed && a.gate?.reviewed && !a.gate?.blocking_findings)));
          const visible = showHistory ? patches : queue;
          return /* @__PURE__ */ import_react13.default.createElement("section", { className: "laep-sheet", "aria-label": bi("补丁队列", "Patch queue") }, /* @__PURE__ */ import_react13.default.createElement("label", { className: "flex gap-2 items-center mb-2" }, /* @__PURE__ */ import_react13.default.createElement("input", { type: "checkbox", checked: showHistory, onChange: (event) => setShowHistory(event.target.checked) }), bi("显示已完成和历史补丁", "Include completed and previous patches")), /* @__PURE__ */ import_react13.default.createElement("div", { className: "laep-run-options" }, visible.map((patch) => /* @__PURE__ */ import_react13.default.createElement(
            "button",
            {
              type: "button",
              className: "laep-run-option",
              key: patch.id,
              onClick: () => openWorkItem(patch.work_item_id, "changes", patch.id, patch.run_id)
            },
            /* @__PURE__ */ import_react13.default.createElement("span", { className: "laep-record-title" }, stripMockPrefix(itemTitle(patch.work_item_id))),
            /* @__PURE__ */ import_react13.default.createElement("span", { className: "laep-record-meta" }, "#", patch.sequence, " · ", patch.head_commit_sha?.slice(0, 8) || "—", " · ", relTime2(patch.created_at), patch.gate?.blocking_findings > 0 ? ` · ${bi(`${patch.gate.blocking_findings} 个阻塞问题`, `${patch.gate.blocking_findings} blocking findings`)}` : patch.gate?.ready && !patch.awaiting_checkpoint ? ` · ${bi("已通过", "Passed")}` : patch.gate?.checks_passed && patch.gate?.reviewed ? ` · ${bi("待维护者确认", "Needs maintainer decision")}` : patch.gate && !patch.gate.checks_passed ? ` · ${bi("待构建验证", "Needs passing checks")}` : patch.gate ? ` · ${bi("待评审", "Needs review")}` : "")
          )), !visible.length && /* @__PURE__ */ import_react13.default.createElement(EmptyState, null, showHistory ? bi("暂无补丁。", "No patches yet.") : bi("当前没有待处理的补丁。", "No patches need attention."))));
        }

        // client-src/sessions.jsx
        var import_react14 = __toESM(require("react"), 1);
        var META_CLS = "text-[12px] text-caption [overflow-wrap:anywhere]";
        function SessionRunTree({
          sessions,
          runById,
          taskById,
          wfs,
          roles,
          selectedSessionId,
          onSelect,
          showIssueTitle = false,
          showTechDetails = false
        }) {
          const { bi, lang, fmtTime: fmtTime2, t } = useLanguage();
          const groups = groupSessionsByRun(sessions);
          return groups.map((group, index) => {
            const first = group.first;
            const run = runById?.get(group.runId);
            const workflowId = run?.workflow_id ?? first.workflow_id;
            const workflowVersion = run?.workflow_version ?? first.workflow_version;
            const wfTitle = workflowId ? workflowLabel(workflowId, wfs, lang) : bi("未关联工作流", "Unlinked workflow");
            const active = group.tasks.some(
              (taskGroup) => taskGroup.rows.some((row) => row.id === selectedSessionId)
            );
            const issueTitle = first.issue_title ? `${isMockTitle(first.issue_title) ? "[MOCK] " : ""}${stripMockPrefix(first.issue_title)}` : bi("未关联工单", "Unlinked work item");
            return /* @__PURE__ */ import_react14.default.createElement(
              "details",
              {
                key: group.key,
                open: active || index === 0,
                className: "border-t border-line pt-2 pb-1"
              },
              /* @__PURE__ */ import_react14.default.createElement("summary", { className: "cursor-pointer text-[13px] font-[650]" }, showIssueTitle ? issueTitle : workflowVersion ? `${wfTitle} · v${workflowVersion}` : wfTitle, /* @__PURE__ */ import_react14.default.createElement("span", { className: META_CLS + " ml-2 font-normal" }, showIssueTitle ? first.run_id ? `${wfTitle}${workflowVersion ? " · v" + workflowVersion : ""}` : bi("未关联运行", "Unlinked run") : `${group.count} ${bi("个会话", "sessions")}${run ? " · " + fmtTime2(run.created_at) : ""}`), run && /* @__PURE__ */ import_react14.default.createElement("span", { className: "ml-2" }, /* @__PURE__ */ import_react14.default.createElement(Pill, { s: run.status }))),
              showIssueTitle && /* @__PURE__ */ import_react14.default.createElement("details", { className: "mt-1" }, /* @__PURE__ */ import_react14.default.createElement("summary", { className: "cursor-pointer " + META_CLS }, bi("运行标识与来源", "Run identifiers and source")), /* @__PURE__ */ import_react14.default.createElement("div", { className: META_CLS + " py-1" }, `${bi("运行", "Run")}: ${first.run_id ?? "—"}${first.work_item_id ? ` · ${bi("工作项", "Work item")}: ${first.work_item_id}` : ""}`)),
              group.tasks.map(({ taskKey, rows }) => {
                const task = taskById?.get(taskKey);
                const heading = task?.title ?? rows[0].task_title ?? roleLabel(rows[0].role ?? rows[0].agent_role, roles, lang);
                return /* @__PURE__ */ import_react14.default.createElement(
                  "section",
                  {
                    key: taskKey,
                    className: "border-l-2 border-l-line pl-2.5 mt-2 mb-1.5 ml-1"
                  },
                  /* @__PURE__ */ import_react14.default.createElement("b", { className: "text-[12px]" }, heading),
                  rows.map((row, rowIndex) => {
                    const attemptNum = row.attempt_number ?? row.attempt_count ?? row.round;
                    const isSelected = row.id === selectedSessionId;
                    const buttonLabel = showTechDetails ? t("openSession") : attemptNum ? `${bi("尝试", "Attempt")} ${attemptNum}` : bi("查看会话", "Open session");
                    return /* @__PURE__ */ import_react14.default.createElement(
                      "div",
                      {
                        key: row.id,
                        className: "flex items-center gap-x-2.5 gap-y-1.5 flex-wrap pt-1.5"
                      },
                      showTechDetails && /* @__PURE__ */ import_react14.default.createElement("span", { className: "text-[12px] font-semibold" }, attemptNum || rows.length > 1 ? `${bi("尝试", "Attempt")} #${attemptNum ?? rowIndex + 1}` : bi("执行会话", "Execution session")),
                      !showTechDetails && /* @__PURE__ */ import_react14.default.createElement(
                        PrimButton,
                        {
                          onClick: () => onSelect(row, task),
                          variant: isSelected ? "primary" : "outline"
                        },
                        buttonLabel
                      ),
                      row.status && /* @__PURE__ */ import_react14.default.createElement(Pill, { s: row.status }),
                      /* @__PURE__ */ import_react14.default.createElement(
                        "span",
                        {
                          className: META_CLS + (showTechDetails ? " flex-1" : "")
                        },
                        fmtTime2(row.started_at)
                      ),
                      showTechDetails && /* @__PURE__ */ import_react14.default.createElement(import_react14.default.Fragment, null, /* @__PURE__ */ import_react14.default.createElement("details", null, /* @__PURE__ */ import_react14.default.createElement("summary", { className: "cursor-pointer " + META_CLS }, bi("技术信息", "Technical details")), /* @__PURE__ */ import_react14.default.createElement("div", { className: META_CLS + " py-1" }, `${bi("会话", "Session")}: ${row.id} · ${bi("步骤", "Step")}: ${row.task_id ?? "—"} · ${bi("运行", "Run")}: ${row.run_id ?? "—"}`)), /* @__PURE__ */ import_react14.default.createElement(PrimButton, { onClick: () => onSelect(row, task) }, buttonLabel))
                    );
                  })
                );
              })
            );
          });
        }
        function SessionTraceDetail({
          detail,
          selectedSession,
          sessionReturn,
          roles,
          onReturn,
          onLoadMore
        }) {
          const { bi, lang, duration, t } = useLanguage();
          const { say } = useWorkspace();
          if (!detail) {
            return /* @__PURE__ */ import_react14.default.createElement(EmptyState, null, bi(
              "选择一次执行查看提示词、工具调用和会话记录。",
              "Select an attempt to inspect the prompt, tools and transcript."
            ));
          }
          const evidence = detail.prompt;
          const metrics = detail.metrics;
          const usage = metrics?.usage;
          const attempt = detail.attempt;
          const task = detail.task;
          const unknown = bi("未采集", "Unavailable");
          return /* @__PURE__ */ import_react14.default.createElement("div", { key: detail.meta.id }, /* @__PURE__ */ import_react14.default.createElement("div", { className: "text-[13px] font-[650] mb-1.5" }, task?.title ?? roleLabel(detail.meta.role, roles, lang)), /* @__PURE__ */ import_react14.default.createElement("details", { className: "mb-2" }, /* @__PURE__ */ import_react14.default.createElement("summary", { className: "cursor-pointer " + META_CLS }, bi("会话技术标识", "Session identifiers")), /* @__PURE__ */ import_react14.default.createElement("div", { className: META_CLS + " py-1" }, detail.meta.id)), /* @__PURE__ */ import_react14.default.createElement("div", { className: META_CLS + " my-2 leading-[1.7]" }, [
            roleLabel(detail.meta.role, roles, lang),
            duration(metrics?.duration_ms ?? attempt?.duration_ms),
            `${bi("输入 token", "Input tokens")} ${usage?.input_tokens ?? unknown}`,
            `${bi("输出 token", "Output tokens")} ${usage?.output_tokens ?? unknown}`,
            `${bi("成本", "Cost")} ${usage?.cost_usd == null ? unknown : "$" + usage.cost_usd}`,
            usage?.partial ? bi("部分 token 数据", "Partial token data") : null
          ].filter(Boolean).join(" · ")), /* @__PURE__ */ import_react14.default.createElement("div", { className: "flex gap-1.5 flex-wrap mb-2.5" }, sessionReturn && /* @__PURE__ */ import_react14.default.createElement(PrimButton, { onClick: onReturn }, sessionReturn === "issues" ? bi("返回工单", "Back to issue") : sessionReturn === "runs" ? bi("返回运行", "Back to runs") : bi("返回自动化配置", "Back to automation")), /* @__PURE__ */ import_react14.default.createElement(
            PrimButton,
            {
              onClick: () => {
                navigator.clipboard?.writeText(detail.meta.id);
                say(bi("Session ID 已复制", "Session ID copied"));
              }
            },
            bi("复制 Session ID", "Copy Session ID")
          ), detail.target && /* @__PURE__ */ import_react14.default.createElement(
            PrimButton,
            {
              onClick: () => {
                navigator.clipboard?.writeText(JSON.stringify(detail.target, null, 2));
                say(t("copyTarget"));
              }
            },
            t("copyTarget")
          )), detail.message && /* @__PURE__ */ import_react14.default.createElement("p", { className: "text-[12px] text-caption [overflow-wrap:anywhere] text-warn" }, t("conversationUnavailable")), evidence ? /* @__PURE__ */ import_react14.default.createElement("section", { className: "bg-paper rounded-inner p-2.5 mb-2.5" }, /* @__PURE__ */ import_react14.default.createElement("div", { className: META_CLS }, [evidence.path, evidence.mode, evidence.version?.slice(0, 12)].filter(Boolean).join(" · ")), /* @__PURE__ */ import_react14.default.createElement(
            Evidence,
            {
              label: bi("实际发送的提示词（脱敏）", "Rendered prompt (redacted)"),
              value: evidence.text,
              open: sessionReturn === "workflows"
            }
          )) : /* @__PURE__ */ import_react14.default.createElement("p", { className: META_CLS }, bi(
            "该会话没有归档实际提示词。",
            "No rendered prompt was archived for this session."
          )), task && /* @__PURE__ */ import_react14.default.createElement(
            Evidence,
            {
              label: bi("输入摘要", "Input summary"),
              value: attempt?.input_summary ?? task.input_artifacts
            }
          ), task && /* @__PURE__ */ import_react14.default.createElement(
            Evidence,
            {
              label: bi("执行结论", "Outcome"),
              value: attempt ? attempt.output ?? attempt.error : task.session_id === detail.meta.id ? task.output ?? task.error : null
            }
          ), detail.tool_calls?.length > 0 && /* @__PURE__ */ import_react14.default.createElement("details", { className: "my-3" }, /* @__PURE__ */ import_react14.default.createElement("summary", { className: "text-[13px] font-[650] cursor-pointer" }, `${bi("工具调用", "Tool calls")} · ${detail.tool_calls.length}`), detail.tool_calls.map((call, index) => /* @__PURE__ */ import_react14.default.createElement(
            "div",
            {
              key: index,
              className: META_CLS + " border-t border-line py-2"
            },
            /* @__PURE__ */ import_react14.default.createElement("b", { className: "text-muted mr-2" }, call.name),
            duration(call.duration_ms),
            call.status && /* @__PURE__ */ import_react14.default.createElement("span", { className: "ml-1.5" }, /* @__PURE__ */ import_react14.default.createElement(Pill, { s: call.status }))
          ))), /* @__PURE__ */ import_react14.default.createElement("div", null, (detail.timeline ?? []).map((event, index) => /* @__PURE__ */ import_react14.default.createElement(
            "div",
            {
              key: index,
              className: "border-t border-line py-2"
            },
            /* @__PURE__ */ import_react14.default.createElement("div", { className: "flex gap-2 justify-between" }, /* @__PURE__ */ import_react14.default.createElement("b", { className: "text-[12px]" }, event.type), /* @__PURE__ */ import_react14.default.createElement("span", { className: META_CLS }, event.time ? new Date(event.time).toLocaleTimeString() : "")),
            /* @__PURE__ */ import_react14.default.createElement("div", { className: "text-[13px] text-muted whitespace-pre-wrap [overflow-wrap:anywhere] mt-1" }, event.summary)
          )), detail.next_offset != null && selectedSession && /* @__PURE__ */ import_react14.default.createElement(PrimButton, { onClick: onLoadMore }, bi("加载更多事件", "Load more events"))));
        }
        function useSessionPagination(sessionDetail, selectedSession, setSessionDetail) {
          const { say } = useWorkspace();
          const { api } = useHost();
          const loadMore = async () => {
            if (!sessionDetail || !selectedSession) return;
            try {
              const more = await api(
                `${sessionPath(selectedSession)}?offset=${sessionDetail.next_offset}&limit=100`
              );
              setSessionDetail(
                (current) => current?.meta.id === sessionDetail.meta.id && current.next_offset === sessionDetail.next_offset ? { ...more, timeline: [...current.timeline, ...more.timeline] } : current
              );
            } catch (error) {
              say(String(error.message ?? error));
            }
          };
          return loadMore;
        }
        function DeliverySessionDrawer() {
          const { bi } = useLanguage();
          const { deliverySession, drawerDetail, setDrawerDetail, roles, closeDeliverySession, openSessionDrawer } = useWorkspace();
          const dialog = (0, import_react14.useRef)(null);
          const isOpen = Boolean(deliverySession);
          const loadMore = useSessionPagination(drawerDetail, deliverySession?.row, setDrawerDetail);
          (0, import_react14.useEffect)(() => {
            if (isOpen && !dialog.current.open) dialog.current.showModal();
            else if (!isOpen && dialog.current.open) dialog.current.close();
          }, [isOpen]);
          return /* @__PURE__ */ import_react14.default.createElement(
            "dialog",
            {
              ref: dialog,
              "aria-label": bi("会话详情", "Session details"),
              className: "laep-delivery-drawer",
              onClose: closeDeliverySession
            },
            deliverySession && /* @__PURE__ */ import_react14.default.createElement(import_react14.default.Fragment, null, /* @__PURE__ */ import_react14.default.createElement("header", { className: "laep-delivery-drawer-header" }, /* @__PURE__ */ import_react14.default.createElement("h2", null, bi("会话详情", "Session details")), /* @__PURE__ */ import_react14.default.createElement(PrimButton, { onClick: () => dialog.current.close() }, bi("关闭", "Close"))), deliverySession.loading ? /* @__PURE__ */ import_react14.default.createElement(EmptyState, null, bi("正在加载会话…", "Loading session…")) : deliverySession.failed ? /* @__PURE__ */ import_react14.default.createElement("div", null, /* @__PURE__ */ import_react14.default.createElement(EmptyState, null, bi("会话加载失败。", "Could not load the session.")), /* @__PURE__ */ import_react14.default.createElement(PrimButton, { onClick: () => openSessionDrawer(deliverySession.row) }, bi("重试", "Retry"))) : /* @__PURE__ */ import_react14.default.createElement(
              SessionTraceDetail,
              {
                detail: drawerDetail,
                selectedSession: deliverySession.row,
                roles,
                onLoadMore: loadMore
              }
            ))
          );
        }
        function Sessions() {
          const { bi } = useLanguage();
          const {
            sessions,
            wfs,
            roles,
            selectedSession,
            openSession,
            sessionReturn,
            sessionDetail,
            setSessionDetail,
            setView,
            narrow,
            setSelectedSession,
            setSessionReturn
          } = useWorkspace();
          const loadMore = useSessionPagination(sessionDetail, selectedSession, setSessionDetail);
          return /* @__PURE__ */ import_react14.default.createElement(
            "div",
            {
              className: `grid gap-[18px] items-start ${narrow ? "grid-cols-1" : "grid-cols-[minmax(0,.9fr)_minmax(0,1.3fr)]"}`
            },
            /* @__PURE__ */ import_react14.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react14.default.createElement(Section, { title: bi("运行轨迹", "Run traces"), count: sessions.length }, sessions.length ? /* @__PURE__ */ import_react14.default.createElement(
              SessionRunTree,
              {
                sessions,
                wfs,
                roles,
                selectedSessionId: selectedSession?.id,
                onSelect: (row) => openSession(row, sessionReturn),
                showIssueTitle: true
              }
            ) : /* @__PURE__ */ import_react14.default.createElement(EmptyState, null, bi(
              "尚未捕获到 Agent Session。角色会话运行后，事件轨迹会自动归档到 Issue。",
              "No Agent sessions captured yet. Traces are archived after a role session runs."
            )))),
            /* @__PURE__ */ import_react14.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react14.default.createElement(
              Section,
              {
                title: sessionDetail ? bi("会话详情", "Session details") : bi("执行轨迹", "Execution trace"),
                extra: sessionDetail && /* @__PURE__ */ import_react14.default.createElement(
                  PrimButton,
                  {
                    variant: "text",
                    onClick: () => {
                      setSessionDetail(null);
                      setSelectedSession(null);
                      setSessionReturn(null);
                    }
                  },
                  bi("关闭详情", "Close details")
                )
              },
              /* @__PURE__ */ import_react14.default.createElement(
                SessionTraceDetail,
                {
                  detail: sessionDetail,
                  selectedSession,
                  sessionReturn,
                  roles,
                  onReturn: () => setView(sessionReturn),
                  onLoadMore: loadMore
                }
              )
            ))
          );
        }

        // client-src/issue-detail.jsx
        function IssueHeader({ w, onBack, backLabel, onRefresh }) {
          const { bi, t, fmtTime: fmtTime2, relTime: relTime2, kindLabel } = useLanguage();
          const isMock = isMockTitle(w.title);
          const title = stripMockPrefix(w.title);
          return /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet laep-issue-header" }, /* @__PURE__ */ import_react15.default.createElement(
            "button",
            {
              className: "laep-plain-button laep-issue-back",
              type: "button",
              "data-detail-back": true,
              onClick: onBack
            },
            "‹ ",
            backLabel
          ), /* @__PURE__ */ import_react15.default.createElement("div", { className: "flex gap-2.5 items-start flex-wrap" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "flex-[1_1_360px] min-w-0" }, /* @__PURE__ */ import_react15.default.createElement("h1", { className: "laep-issue-title" }, title), /* @__PURE__ */ import_react15.default.createElement("div", { className: "flex gap-[7px] flex-wrap items-center" }, /* @__PURE__ */ import_react15.default.createElement(Pill, { s: w.status }), /* @__PURE__ */ import_react15.default.createElement(PriorityChip, { priority: w.priority, size: "md" }), /* @__PURE__ */ import_react15.default.createElement(Pill, { s: kindLabel(w.kind), color: T.fg3 }), isMock && /* @__PURE__ */ import_react15.default.createElement(Pill, { s: bi("模拟数据", "Mock data"), color: T.fg3 }))), /* @__PURE__ */ import_react15.default.createElement(PrimButton, { variant: "text", onClick: onRefresh }, bi("刷新详情", "Refresh details"))), w.description && /* @__PURE__ */ import_react15.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react15.default.createElement("summary", null, bi("问题描述", "Description")), /* @__PURE__ */ import_react15.default.createElement("div", { className: "mt-2 text-body text-muted whitespace-pre-wrap [overflow-wrap:anywhere] max-w-[760px]" }, w.description)), /* @__PURE__ */ import_react15.default.createElement("div", { className: "flex gap-2.5 items-center flex-wrap mt-2 text-meta text-caption" }, /* @__PURE__ */ import_react15.default.createElement("span", null, `${t("updated")}: ${relTime2(w.updated_at)}`), w.subsystem_tags?.length > 0 && /* @__PURE__ */ import_react15.default.createElement("span", { className: "inline-flex gap-[5px] flex-wrap" }, w.subsystem_tags.map((tag) => /* @__PURE__ */ import_react15.default.createElement(TagChip, { key: tag, tag })))), /* @__PURE__ */ import_react15.default.createElement("details", { className: "mt-2.5 border-t border-line pt-1 text-caption" }, /* @__PURE__ */ import_react15.default.createElement("summary", { className: "cursor-pointer text-[11px] min-h-[34px] flex items-center" }, bi("创建、来源与技术信息", "Created, source and technical details")), /* @__PURE__ */ import_react15.default.createElement("div", { className: "flex gap-3 flex-wrap text-[11px] pb-1.5" }, /* @__PURE__ */ import_react15.default.createElement("span", null, `${bi("工单 ID", "Work item ID")}: ${w.id}`), /* @__PURE__ */ import_react15.default.createElement("span", null, `v${w.version}`), /* @__PURE__ */ import_react15.default.createElement("span", null, `${t("created")}: ${fmtTime2(w.created_at)}`), /* @__PURE__ */ import_react15.default.createElement("span", null, `${t("owner")}: ${w.created_by ?? "system"}`), w.source_ref && /* @__PURE__ */ import_react15.default.createElement("span", null, `${bi("来源", "Source")}: ${w.source_ref.system ?? "—"}${w.source_ref.id ? " · " + w.source_ref.id : ""}`))));
        }
        function IssueOverviewTab({ w, newestRuns, refreshIssue, onPatch, activePatch, patchReady }) {
          const { allWfs, busy, act, openRun } = useWorkspace();
          const { bi } = useLanguage();
          const { api } = useHost();
          const [choice, setChoice] = (0, import_react15.useState)("");
          const latest = newestRuns[0];
          const compatible = allWfs.filter(
            (flow) => (!w.pack_id || flow.pack_id === w.pack_id) && (!flow.input_kinds?.length || flow.input_kinds.includes(w.kind))
          );
          const chosen = compatible.find((flow) => `${flow.id}@${flow.version}` === choice) ?? compatible[0];
          return /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-detail-stack" }, /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-sheet-header" }, /* @__PURE__ */ import_react15.default.createElement("h2", null, latest ? bi("当前进展", "Current progress") : bi("启动工作流", "Start a workflow")), latest && /* @__PURE__ */ import_react15.default.createElement(Pill, { s: latest.status })), latest ? /* @__PURE__ */ import_react15.default.createElement(import_react15.default.Fragment, null, /* @__PURE__ */ import_react15.default.createElement("span", { className: "laep-record-meta" }, latest.workflow_id, "@", latest.workflow_version), /* @__PURE__ */ import_react15.default.createElement(
            RunBrief,
            {
              run: latest,
              onDone: refreshIssue,
              onPatch,
              patchReady,
              expandedControls: true
            }
          ), /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-run-actions" }, /* @__PURE__ */ import_react15.default.createElement(PrimButton, { variant: "text", onClick: () => openRun(latest.id) }, bi("打开运行详情", "Open run details")), activePatch && /* @__PURE__ */ import_react15.default.createElement(PrimButton, { variant: "text", onClick: () => onPatch(activePatch.id) }, bi("查看补丁", "Open patch")))) : chosen ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-run-actions" }, /* @__PURE__ */ import_react15.default.createElement(
            "select",
            {
              className: "laep-select",
              "aria-label": bi("选择工作流", "Select workflow"),
              value: `${chosen.id}@${chosen.version}`,
              onChange: (event) => setChoice(event.target.value)
            },
            compatible.map((flow) => /* @__PURE__ */ import_react15.default.createElement(
              "option",
              {
                key: `${flow.id}@${flow.version}`,
                value: `${flow.id}@${flow.version}`
              },
              flow.name,
              " (v",
              flow.version,
              ")"
            ))
          ), /* @__PURE__ */ import_react15.default.createElement(
            PrimButton,
            {
              variant: "primary",
              disabled: busy != null,
              onClick: () => act("run:start:" + w.id, async () => {
                await api("runs", {
                  body: {
                    work_item_id: w.id,
                    workflow_id: chosen.id,
                    workflow_version: chosen.version
                  }
                });
                await refreshIssue();
                return { summary: bi("工作流已启动", "Workflow started") };
              })
            },
            bi("启动工作流", "Start workflow")
          )) : /* @__PURE__ */ import_react15.default.createElement(EmptyState, null, bi(
            "没有适用于此工单的工作流。",
            "No workflow is available for this work item."
          ))));
        }
        function IssueChangesTab({ w, patches, selectedPatch, checkpoint, gate, onSelectPatch, onDone }) {
          const { bi, t } = useLanguage();
          return /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet" }, (patches.length > 1 || !selectedPatch && patches.length > 0) && /* @__PURE__ */ import_react15.default.createElement("label", { className: "flex gap-2 items-center flex-wrap mb-3" }, bi("补丁版本", "Patch version"), /* @__PURE__ */ import_react15.default.createElement(
            "select",
            {
              className: "laep-select",
              value: selectedPatch?.id ?? "",
              onChange: (event) => onSelectPatch(event.target.value)
            },
            !selectedPatch && /* @__PURE__ */ import_react15.default.createElement("option", { value: "" }, bi("选择补丁", "Select a patch")),
            patches.toReversed().map((patch) => /* @__PURE__ */ import_react15.default.createElement("option", { key: patch.id, value: patch.id }, [`#${patch.sequence}`, patch.head_commit_sha?.slice(0, 8)].filter(Boolean).join(" · "), patch.id !== patches.at(-1)?.id && ` · ${bi("历史版本", "Previous version")}`))
          )), w.workspace_path && /* @__PURE__ */ import_react15.default.createElement(WorkspacePath, { path: w.workspace_path, branch: selectedPatch?.branch }), selectedPatch && /* @__PURE__ */ import_react15.default.createElement(
            PatchCard,
            {
              key: selectedPatch.id,
              patch: selectedPatch,
              workspacePath: w.workspace_path,
              selected: true,
              inlineReview: true,
              checkpointActions: checkpoint ? /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-run-next", "data-status": "waiting_human" }, /* @__PURE__ */ import_react15.default.createElement("strong", null, bi("维护者检查点", "Maintainer checkpoint")), /* @__PURE__ */ import_react15.default.createElement("p", { className: "laep-checkpoint-hint laep-muted" }, gate?.ready ? bi(
                "质量门已通过，可以完成此检查点。",
                "The gate passed. You can complete this checkpoint."
              ) : bi(
                "补丁通过上方质量门后，即可在此完成检查点。",
                "Complete this checkpoint here once the patch passes the gate above."
              )), gate?.ready ? /* @__PURE__ */ import_react15.default.createElement(CheckpointActions, { task: checkpoint, onDone }) : /* @__PURE__ */ import_react15.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react15.default.createElement("summary", null, bi("否决检查点", "Reject checkpoint")), /* @__PURE__ */ import_react15.default.createElement(
                CheckpointActions,
                {
                  task: checkpoint,
                  canPass: false,
                  onDone
                }
              ))) : null
            }
          ), !selectedPatch && /* @__PURE__ */ import_react15.default.createElement(EmptyState, null, patches.length ? bi("此运行没有关联补丁。", "This run has no linked patch.") : t("noChanges")));
        }
        function IssueSessionsTab({ newestRuns, sessionsForIssue }) {
          const { wfs, roles, openTaskSession } = useWorkspace();
          const { bi, t } = useLanguage();
          const runById = new Map(newestRuns.map((run) => [run.id, run]));
          const taskById = new Map(
            newestRuns.flatMap((run) => (run.tasks ?? []).map((task) => [task.id, task]))
          );
          return /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react15.default.createElement(Section, { title: t("conversations"), count: sessionsForIssue.length }, /* @__PURE__ */ import_react15.default.createElement("p", { className: "text-meta text-caption mb-2" }, bi("按工作流运行和任务步骤归档", "Grouped by workflow run and task step")), sessionsForIssue.length ? /* @__PURE__ */ import_react15.default.createElement(
            SessionRunTree,
            {
              sessions: sessionsForIssue,
              runById,
              taskById,
              wfs,
              roles,
              showTechDetails: true,
              onSelect: (session, task) => openTaskSession({
                ...task ?? {},
                session_id: session.id,
                run_id: session.run_id
              })
            }
          ) : /* @__PURE__ */ import_react15.default.createElement(EmptyState, null, bi("暂无已关联的 Agent 会话。", "No Agent sessions are linked yet."))));
        }
        function IssueHistoryTab({ w, tasks }) {
          const { bi, t } = useLanguage();
          const events = w.events ?? [];
          const timelineEvents = groupTimelineEvents(events);
          const audits = (w.audit ?? []).slice().reverse();
          return /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-detail-stack" }, /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react15.default.createElement(
            Section,
            {
              title: bi("活动时间线", "Activity timeline"),
              count: timelineEvents.length,
              extra: /* @__PURE__ */ import_react15.default.createElement("span", { className: "text-meta text-caption" }, `${events.length} ${bi("个事件", "events")}`)
            },
            /* @__PURE__ */ import_react15.default.createElement(Timeline, { events: timelineEvents, tasks, empty: t("noHistory") })
          )), /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react15.default.createElement(Section, { title: bi("操作审计", "Audit trail"), count: audits.length }, audits.length ? audits.map((entry) => /* @__PURE__ */ import_react15.default.createElement(AuditRow, { key: entry.id, entry })) : /* @__PURE__ */ import_react15.default.createElement(EmptyState, null, bi("暂无相关审计操作。", "No related audit actions.")))));
        }
        function IssueRunTab({ runs, activeRun, onSelect, onPatch, refreshIssue, patch, patchReady }) {
          const { bi, fmtTime: fmtTime2 } = useLanguage();
          const { runTasks, loadRun, reloadRun } = useWorkspace();
          const id = activeRun?.id;
          const updatedAt = activeRun?.updated_at;
          const cachedRun = id ? runTasks[id] : null;
          (0, import_react15.useEffect)(() => {
            if (id) loadRun(id, { force: Boolean(cachedRun && cachedRun.updated_at !== updatedAt) });
          }, [id, updatedAt, loadRun]);
          if (!activeRun) return /* @__PURE__ */ import_react15.default.createElement(EmptyState, null, bi("暂无运行。", "No runs yet."));
          return /* @__PURE__ */ import_react15.default.createElement("div", { className: "laep-detail-stack" }, runs.length > 1 && /* @__PURE__ */ import_react15.default.createElement("label", { className: "flex gap-2 items-center flex-wrap" }, bi("选择运行", "Select run"), /* @__PURE__ */ import_react15.default.createElement(
            "select",
            {
              className: "laep-select",
              value: id,
              onChange: (event) => onSelect(event.target.value)
            },
            runs.map((run) => /* @__PURE__ */ import_react15.default.createElement("option", { key: run.id, value: run.id }, run.workflow_id, " · ", fmtTime2(run.created_at)))
          )), /* @__PURE__ */ import_react15.default.createElement(
            RunDetails,
            {
              key: id,
              run: cachedRun && cachedRun.updated_at === updatedAt ? cachedRun : activeRun,
              patch,
              patchReady,
              onPatch,
              reload: async () => {
                await Promise.all([refreshIssue(), reloadRun(id)]);
              }
            }
          ));
        }
        function IssueDetail() {
          const {
            issueDetail: w,
            issueTarget,
            issueLoading,
            issueError,
            selectedWorkItem,
            setIssueDetail,
            loadPatch,
            patchDetails,
            closeWorkItem,
            openWorkItem,
            reloadRun,
            reloadPatch,
            act,
            view
          } = useWorkspace();
          const { bi, t } = useLanguage();
          const { api } = useHost();
          const section = issueTarget?.section ?? "overview";
          const preferredPatch = issueTarget?.patchId;
          const runId = issueTarget?.runId;
          const go = (next, patchId = null, nextRunId = runId) => openWorkItem(selectedWorkItem, next, patchId, nextRunId);
          const backLabel = {
            issues: bi("返回工单队列", "Back to work items"),
            runs: bi("返回运行队列", "Back to runs"),
            review: bi("返回待审查队列", "Back to review queue"),
            dash: bi("返回待办", "Back to inbox"),
            automations: bi("返回自动化", "Back to automations")
          }[view] ?? bi("返回列表", "Back to list");
          const runs = (w?.runs ?? []).toSorted((a, b) => b.created_at.localeCompare(a.created_at));
          const latestRun = runs[0];
          const patches = w?.patchsets ?? [];
          const activePatch = patchForRun(patches, latestRun);
          const targetRun = runs.find((run) => run.id === runId);
          const selectedRun = targetRun ?? latestRun;
          const selectedRunPatch = patchForRun(patches, selectedRun);
          const selectedPatch = preferredPatch ? patches.find((patch) => patch.id === preferredPatch) : selectedRunPatch ?? (!runId ? patches.at(-1) : null);
          const patchRun = runs.find((run) => run.id === selectedPatch?.run_id) ?? runs.find((run) => run.patchset_id === selectedPatch?.id && selectedPatch);
          const checkpoint = patchRun?.status === "waiting_human" && patchRun.tasks?.find(
            (task) => task.task_type === "human_checkpoint" && task.status === "waiting_human" && (task.patchset_id ?? patchForRun(patches, patchRun)?.id) === selectedPatch?.id
          );
          const detailPatchId = section === "changes" ? selectedPatch?.id : section === "runs" && selectedRun?.status === "waiting_human" ? selectedRunPatch?.id : section === "overview" && latestRun?.status === "waiting_human" ? activePatch?.id : null;
          (0, import_react15.useEffect)(() => {
            if (detailPatchId) loadPatch(detailPatchId);
          }, [detailPatchId, loadPatch]);
          if (!w || w.id !== selectedWorkItem)
            return /* @__PURE__ */ import_react15.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react15.default.createElement(
              "button",
              {
                className: "laep-plain-button laep-issue-back",
                type: "button",
                "data-detail-back": true,
                onClick: closeWorkItem
              },
              "‹ ",
              backLabel
            ), /* @__PURE__ */ import_react15.default.createElement(EmptyState, null, issueLoading || !issueError ? bi("正在读取工单…", "Loading work item…") : bi("工单加载失败。", "The work item could not be loaded.")), issueError && /* @__PURE__ */ import_react15.default.createElement(
              PrimButton,
              {
                onClick: () => openWorkItem(selectedWorkItem, section, preferredPatch, runId, {
                  reload: true
                })
              },
              bi("重试加载", "Try loading again")
            ));
          const refreshIssue = async () => {
            const detail = await api(`work-items/${w.id}`);
            setIssueDetail((current) => current?.id === detail.id ? detail : current);
            return detail;
          };
          const openPatch = (id, fromRun = selectedRun) => go("changes", id || patchForRun(patches, fromRun)?.id, fromRun?.id);
          const tabs = [
            ["overview", bi("进展", "Progress")],
            ["runs", bi("运行", "Runs")],
            ["changes", bi("补丁与审查", "Patch & review")],
            ["sessions", bi("会话", "Sessions")],
            ["history", t("history")]
          ];
          return /* @__PURE__ */ import_react15.default.createElement("div", { className: "flex flex-col gap-3" }, /* @__PURE__ */ import_react15.default.createElement(
            IssueHeader,
            {
              w,
              onBack: closeWorkItem,
              backLabel,
              onRefresh: () => act("work-item:refresh", async () => {
                await Promise.all([
                  refreshIssue(),
                  detailPatchId && reloadPatch(detailPatchId),
                  section === "runs" && selectedRun && reloadRun(selectedRun.id)
                ]);
                return { summary: bi("已刷新工单详情", "Work item details refreshed") };
              })
            }
          ), /* @__PURE__ */ import_react15.default.createElement(
            TabBar,
            {
              tabs,
              active: section,
              onChange: (next) => go(next, preferredPatch),
              label: bi("工单详情分区", "Work item detail sections")
            }
          ), section === "overview" && /* @__PURE__ */ import_react15.default.createElement(
            IssueOverviewTab,
            {
              w,
              newestRuns: runs,
              refreshIssue,
              activePatch,
              onPatch: (id) => openPatch(id, latestRun),
              patchReady: patchDetails[activePatch?.id]?.gate?.ready
            }
          ), section === "runs" && /* @__PURE__ */ import_react15.default.createElement(
            IssueRunTab,
            {
              runs,
              activeRun: selectedRun,
              onSelect: (id) => go("runs", null, id),
              onPatch: openPatch,
              refreshIssue,
              patch: selectedRunPatch,
              patchReady: patchDetails[selectedRunPatch?.id]?.gate?.ready
            }
          ), section === "changes" && /* @__PURE__ */ import_react15.default.createElement(
            IssueChangesTab,
            {
              w,
              patches,
              selectedPatch,
              checkpoint,
              gate: patchDetails[selectedPatch?.id]?.gate,
              onSelectPatch: (id) => go("changes", id, patches.find((p) => p.id === id)?.run_id ?? null),
              onDone: async () => {
                await refreshIssue();
                if (patchRun?.id) await reloadRun(patchRun.id);
              }
            }
          ), section === "sessions" && /* @__PURE__ */ import_react15.default.createElement(IssueSessionsTab, { newestRuns: runs, sessionsForIssue: w.sessions ?? [] }), section === "history" && /* @__PURE__ */ import_react15.default.createElement(IssueHistoryTab, { w, tasks: w.tasks ?? [] }));
        }

        // client-src/create-work-item.jsx
        var import_react16 = __toESM(require("react"), 1);
        function CreateWorkItem() {
          const { creating } = useWorkspace();
          return creating ? /* @__PURE__ */ import_react16.default.createElement(WorkItemForm, null) : null;
        }
        function WorkItemForm() {
          const {
            setCreating,
            busy,
            setBusy,
            say,
            allWfs,
            packs,
            activePack,
            executors,
            verifiers,
            openWorkItem,
            refresh
          } = useWorkspace();
          const { api, createPortal } = useHost();
          const { bi, t, kindLabel } = useLanguage();
          const title = bi("新建工单", "New work item");
          const [packId, setPack] = (0, import_react16.useState)(
            () => activePack !== "all" ? activePack : packs.find((pack2) => pack2.id === "generic")?.id ?? packs[0]?.id ?? "generic"
          );
          const [kind, setKind] = (0, import_react16.useState)("bug");
          const [start, setStart] = (0, import_react16.useState)(true);
          const [workflowId, setWorkflow] = (0, import_react16.useState)("");
          const [verifierId, setVerifier] = (0, import_react16.useState)("");
          const [error, setError] = (0, import_react16.useState)("");
          const ref = (0, import_react16.useRef)(null);
          const pack = packs.find((row) => row.id === packId);
          const workflows = allWfs.filter(
            (flow) => (!flow.pack_id || flow.pack_id === packId) && (!flow.input_kinds?.length || flow.input_kinds.includes(kind))
          );
          const chosen = workflows.find((flow) => `${flow.id}@${flow.version}` === workflowId) ?? workflows[0];
          const canStart = Boolean(chosen);
          const verifier = verifierId || pack?.default_verifier_profile || verifiers[0]?.id || "node-npm";
          const submitting = busy === "create";
          (0, import_react16.useEffect)(() => {
            const dialog2 = ref.current;
            if (dialog2 && !dialog2.open) dialog2.showModal();
          }, []);
          const submit = async (event) => {
            event.preventDefault();
            if (busy != null) return;
            const fields = new FormData(event.currentTarget);
            const tokens = Number(fields.get("max_tokens") || 0);
            const cost = Number(fields.get("max_cost_usd") || 0);
            const repo = String(fields.get("repo_url") || "").trim();
            const branch = String(fields.get("base_branch") || "").trim();
            const body = {
              title: fields.get("title"),
              kind,
              priority: fields.get("priority"),
              pack_id: packId,
              description: fields.get("description"),
              workspace_path: fields.get("workspace_path") || null,
              repo_config: {
                ...repo ? { repo } : {},
                ...branch ? { base_branch: branch } : {},
                verifier_profile: verifier
              },
              executor: fields.get("executor") || "dsh",
              verifier_profile: verifier,
              budget: tokens > 0 || cost > 0 ? {
                ...tokens > 0 ? { max_tokens: tokens } : {},
                ...cost > 0 ? { max_cost_usd: cost } : {}
              } : void 0,
              created_by: "dsh-panel",
              ...start && chosen ? { start_workflow: chosen.id, workflow_version: chosen.version } : {}
            };
            setBusy("create");
            setError("");
            try {
              const out = await api("work-items", { body });
              setCreating(false);
              const id = out.work_item?.id ?? out.id;
              if (id) await openWorkItem(id);
              await refresh({ afterWrite: true });
              say(bi("工单已创建", "Work item created"));
            } catch (err) {
              setError(String(err.message ?? err));
            } finally {
              setBusy(null);
            }
          };
          const dialog = /* @__PURE__ */ import_react16.default.createElement(
            "dialog",
            {
              ref,
              className: "laep-create-dialog",
              "aria-label": title,
              onClick: (event) => {
                if (event.target === ref.current && !submitting) setCreating(false);
              },
              onCancel: (event) => {
                event.preventDefault();
                if (!submitting) setCreating(false);
              }
            },
            /* @__PURE__ */ import_react16.default.createElement("form", { className: "laep-create-form", onSubmit: submit }, /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-head" }, /* @__PURE__ */ import_react16.default.createElement("h2", null, title), /* @__PURE__ */ import_react16.default.createElement(
              "button",
              {
                type: "button",
                className: "laep-create-close",
                "aria-label": t("cancel"),
                disabled: submitting,
                onClick: () => setCreating(false)
              },
              "×"
            )), /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-body" }, /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("标题", "Title") }, /* @__PURE__ */ import_react16.default.createElement(
              PrimInput,
              {
                name: "title",
                autoFocus: true,
                required: true,
                placeholder: bi("简述要解决的问题", "Summarize the issue")
              }
            )), /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-fields" }, /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("领域", "Domain") }, /* @__PURE__ */ import_react16.default.createElement(
              "select",
              {
                className: "laep-select",
                name: "pack_id",
                value: packId,
                onChange: (event) => {
                  setPack(event.target.value);
                  setVerifier("");
                }
              },
              packs.map((row) => /* @__PURE__ */ import_react16.default.createElement("option", { key: row.id, value: row.id }, row.name))
            )), /* @__PURE__ */ import_react16.default.createElement(Field, { label: t("kind") }, /* @__PURE__ */ import_react16.default.createElement(
              "select",
              {
                className: "laep-select",
                name: "kind",
                value: kind,
                onChange: (event) => setKind(event.target.value)
              },
              Object.keys(KIND_META).map((key) => /* @__PURE__ */ import_react16.default.createElement("option", { key, value: key }, kindLabel(key)))
            )), /* @__PURE__ */ import_react16.default.createElement(Field, { label: t("priority") }, /* @__PURE__ */ import_react16.default.createElement("select", { className: "laep-select", name: "priority", defaultValue: "P2" }, ["P0", "P1", "P2", "P3"].map((id) => /* @__PURE__ */ import_react16.default.createElement("option", { key: id }, id))))), /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("问题描述与验收标准", "Description & acceptance criteria") }, /* @__PURE__ */ import_react16.default.createElement(
              "textarea",
              {
                className: "laep-select",
                name: "description",
                rows: 3,
                placeholder: bi(
                  "补充背景、复现步骤或预期结果",
                  "Add context, reproduction steps, or expected behavior"
                )
              }
            )), /* @__PURE__ */ import_react16.default.createElement("label", { className: "laep-create-start" }, /* @__PURE__ */ import_react16.default.createElement(
              "input",
              {
                type: "checkbox",
                checked: start && canStart,
                disabled: !canStart,
                onChange: (event) => setStart(event.target.checked)
              }
            ), bi("创建后启动工作流", "Start a workflow after creating")), start && chosen && /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("工作流", "Workflow") }, /* @__PURE__ */ import_react16.default.createElement(
              "select",
              {
                className: "laep-select",
                name: "workflow_id",
                value: `${chosen.id}@${chosen.version}`,
                onChange: (event) => setWorkflow(event.target.value)
              },
              workflows.map((flow) => /* @__PURE__ */ import_react16.default.createElement(
                "option",
                {
                  key: `${flow.id}@${flow.version}`,
                  value: `${flow.id}@${flow.version}`
                },
                flow.name,
                " (v",
                flow.version,
                ")"
              ))
            )), !canStart && /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-muted" }, bi(
              "此类型暂无可用工作流，可以先登记工单。",
              "You can save this item now. No workflow is available for this type."
            )), /* @__PURE__ */ import_react16.default.createElement("details", { className: "laep-disclosure laep-create-advanced" }, /* @__PURE__ */ import_react16.default.createElement("summary", null, bi("高级运行设置", "Advanced run settings")), /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-fields mt-2.5" }, /* @__PURE__ */ import_react16.default.createElement(
              Field,
              {
                label: bi("Git 仓库或项目路径", "Git repository or project path")
              },
              /* @__PURE__ */ import_react16.default.createElement(
                PrimInput,
                {
                  name: "repo_url",
                  placeholder: pack?.default_repo_config?.upstreamRepo || "org/service-repo"
                }
              )
            ), /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("基线分支", "Base branch") }, /* @__PURE__ */ import_react16.default.createElement(
              PrimInput,
              {
                key: packId,
                name: "base_branch",
                defaultValue: pack?.default_repo_config?.defaultBranch || "main"
              }
            ))), /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("隔离工作区路径", "Isolated workspace path") }, /* @__PURE__ */ import_react16.default.createElement(
              PrimInput,
              {
                name: "workspace_path",
                placeholder: "/worktrees/repo/ai-fix-123"
              }
            )), /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-fields" }, /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("执行器", "Executor") }, /* @__PURE__ */ import_react16.default.createElement("select", { className: "laep-select", name: "executor", defaultValue: "dsh" }, (executors.length ? executors : [{ id: "dsh", name: "DeepSeek DSH" }]).map((row) => /* @__PURE__ */ import_react16.default.createElement("option", { key: row.id, value: row.id }, row.name ?? row.id, " ", row.status && `(${row.status})`)))), /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("验证配置", "Verification profile") }, /* @__PURE__ */ import_react16.default.createElement(
              "select",
              {
                className: "laep-select",
                name: "verifier_profile",
                value: verifier,
                onChange: (event) => setVerifier(event.target.value)
              },
              verifiers.map((row) => /* @__PURE__ */ import_react16.default.createElement("option", { key: row.id, value: row.id }, row.name ?? row.id))
            ))), /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-fields" }, /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("Token 预算上限", "Token limit") }, /* @__PURE__ */ import_react16.default.createElement(PrimInput, { name: "max_tokens", type: "number", min: 0 })), /* @__PURE__ */ import_react16.default.createElement(Field, { label: bi("费用上限 USD", "Cost limit USD") }, /* @__PURE__ */ import_react16.default.createElement(PrimInput, { name: "max_cost_usd", type: "number", min: 0, step: "0.1" })))), error && /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-error", role: "alert" }, bi("创建失败", "Could not create the work item"), " · ", error)), /* @__PURE__ */ import_react16.default.createElement("div", { className: "laep-create-actions" }, /* @__PURE__ */ import_react16.default.createElement(PrimButton, { disabled: submitting, onClick: () => setCreating(false) }, t("cancel")), /* @__PURE__ */ import_react16.default.createElement(
              PrimButton,
              {
                variant: "primary",
                busy: submitting,
                disabled: busy != null,
                type: "submit"
              },
              start && chosen ? bi("创建并启动", "Create and start") : bi("创建工单", "Create work item")
            )))
          );
          return createPortal ? createPortal(dialog, document.body) : dialog;
        }

        // client-src/settings.jsx
        var import_react18 = __toESM(require("react"), 1);

        // client-src/gitlab-settings.jsx
        var import_react17 = __toESM(require("react"), 1);
        function GitLabSettings({ section }) {
          const { gitlabConfig, webhookRules, webhookLogs, packs, allWfs, act, narrow, busy, say } = useWorkspace();
          const { api } = useHost();
          const { bi, fmtTime: fmtTime2 } = useLanguage();
          const [gitlabTest, setGitlabTest] = (0, import_react17.useState)(null);
          const [gitlabProjects, setGitlabProjects] = (0, import_react17.useState)([]);
          const [mergeRequests, setMergeRequests] = (0, import_react17.useState)([]);
          const entries = gitlabConfig?.entries ?? {};
          const value = (key) => entries[key]?.value ?? "";
          const save = async (event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            await act(
              "gitlab:config",
              () => api("integrations/gitlab/config", {
                body: {
                  values: {
                    gitlabUrl: form.get("gitlabUrl"),
                    gitlabProject: form.get("gitlabProject"),
                    gitlabTargetBranch: form.get("gitlabTargetBranch")
                  }
                }
              })
            );
          };
          const refreshGitLab = async () => {
            try {
              const [projects, requests] = await Promise.all([
                api("integrations/gitlab/projects"),
                api("integrations/gitlab/merge-requests")
              ]);
              setGitlabProjects(projects);
              setMergeRequests(requests);
              say(bi("GitLab 数据已刷新", "GitLab data refreshed"));
            } catch (error) {
              say(error.message);
            }
          };
          return /* @__PURE__ */ import_react17.default.createElement(
            "div",
            {
              className: `grid gap-4 ${narrow || section === "webhooks" ? "grid-cols-1" : "grid-cols-2"}`
            },
            section === "gitlab" && /* @__PURE__ */ import_react17.default.createElement(import_react17.default.Fragment, null, /* @__PURE__ */ import_react17.default.createElement(Card, { title: bi("GitLab 项目连接", "GitLab project connection") }, /* @__PURE__ */ import_react17.default.createElement("form", { onSubmit: save }, /* @__PURE__ */ import_react17.default.createElement(
              Field,
              {
                label: "GitLab URL",
                hint: bi("内部 GitLab 站点地址", "Internal GitLab instance URL")
              },
              /* @__PURE__ */ import_react17.default.createElement(
                PrimInput,
                {
                  name: "gitlabUrl",
                  defaultValue: value("gitlabUrl"),
                  required: true
                }
              )
            ), /* @__PURE__ */ import_react17.default.createElement(
              Field,
              {
                label: "Project Path",
                hint: bi(
                  "用于读取项目和 Merge Request",
                  "Used to read projects and Merge Requests"
                )
              },
              /* @__PURE__ */ import_react17.default.createElement(
                PrimInput,
                {
                  name: "gitlabProject",
                  defaultValue: value("gitlabProject"),
                  required: true
                }
              )
            ), /* @__PURE__ */ import_react17.default.createElement(Field, { label: "Target Branch" }, /* @__PURE__ */ import_react17.default.createElement(
              PrimInput,
              {
                name: "gitlabTargetBranch",
                defaultValue: value("gitlabTargetBranch")
              }
            )), gitlabProjects.length > 0 && /* @__PURE__ */ import_react17.default.createElement(Field, { label: bi("可访问项目", "Accessible projects") }, /* @__PURE__ */ import_react17.default.createElement(
              "select",
              {
                className: "laep-input",
                value: value("gitlabProject"),
                onChange: (event) => act(
                  "gitlab:project",
                  () => api("integrations/gitlab/config", {
                    body: {
                      values: {
                        gitlabProject: event.target.value
                      }
                    }
                  })
                )
              },
              gitlabProjects.map((project) => /* @__PURE__ */ import_react17.default.createElement(
                "option",
                {
                  key: project.id,
                  value: project.path_with_namespace
                },
                project.path_with_namespace
              ))
            )), /* @__PURE__ */ import_react17.default.createElement("div", { className: "flex gap-2 mt-2" }, /* @__PURE__ */ import_react17.default.createElement(PrimButton, { variant: "primary", type: "submit", disabled: busy != null }, bi("保存连接配置", "Save connection settings")), /* @__PURE__ */ import_react17.default.createElement(
              PrimButton,
              {
                disabled: busy != null,
                onClick: () => act("gitlab:test", async () => {
                  const result = await api("integrations/gitlab/test", {
                    body: {}
                  });
                  setGitlabTest(result);
                  return {
                    summary: bi(
                      "连接测试完成",
                      "Connection test completed"
                    )
                  };
                })
              },
              bi("测试连接", "Test connection")
            )))), /* @__PURE__ */ import_react17.default.createElement(Card, { title: "GitLab Personal Access Token" }, /* @__PURE__ */ import_react17.default.createElement("div", { className: "text-[11px] text-caption mb-2" }, bi("当前 Token：", "Current token: ") + (gitlabConfig?.token?.masked ?? bi("未配置", "Not configured"))), /* @__PURE__ */ import_react17.default.createElement(
              "form",
              {
                onSubmit: async (event) => {
                  event.preventDefault();
                  const formElement = event.currentTarget;
                  const form = new FormData(formElement);
                  await act(
                    "gitlab:token",
                    () => api("integrations/gitlab/token", {
                      body: { token: form.get("token") }
                    })
                  );
                  formElement.reset();
                }
              },
              /* @__PURE__ */ import_react17.default.createElement(
                Field,
                {
                  label: bi(
                    "更新 Personal Access Token",
                    "Update Personal Access Token"
                  ),
                  hint: bi(
                    "需要读取项目与 Merge Request 的权限；Token 写入 ~/.laep-gitlab-token（0600），界面只显示掩码。",
                    "Token needs project and Merge Request read access. It is saved to ~/.laep-gitlab-token (0600) and only shown masked."
                  )
                },
                /* @__PURE__ */ import_react17.default.createElement(
                  PrimInput,
                  {
                    name: "token",
                    type: "password",
                    required: true,
                    placeholder: "glpat-…"
                  }
                )
              ),
              /* @__PURE__ */ import_react17.default.createElement(PrimButton, { variant: "primary", type: "submit", disabled: busy != null }, bi("安全保存 Token", "Save token securely"))
            ), gitlabTest && /* @__PURE__ */ import_react17.default.createElement("div", { className: "mt-2.5 text-[12px]" }, /* @__PURE__ */ import_react17.default.createElement(Pill, { s: gitlabTest.ok ? "succeeded" : "failed" }), " ", gitlabTest.project ?? bi("GitLab 连接测试", "GitLab connection test"))), /* @__PURE__ */ import_react17.default.createElement("section", { className: "laep-sheet col-span-full" }, /* @__PURE__ */ import_react17.default.createElement(
              Section,
              {
                title: "Merge Requests",
                count: mergeRequests.length,
                extra: /* @__PURE__ */ import_react17.default.createElement(
                  PrimButton,
                  {
                    variant: "text",
                    disabled: busy != null,
                    onClick: refreshGitLab
                  },
                  bi("刷新 GitLab 数据", "Refresh GitLab data")
                )
              },
              mergeRequests.length ? mergeRequests.slice(0, 30).map((request) => /* @__PURE__ */ import_react17.default.createElement(
                "div",
                {
                  key: request.id,
                  className: "border-t border-line py-2 text-[12px] flex justify-between gap-2.5"
                },
                /* @__PURE__ */ import_react17.default.createElement(
                  "a",
                  {
                    href: request.web_url,
                    target: "_blank",
                    rel: "noreferrer",
                    className: "text-link"
                  },
                  `!${request.iid} ${request.title}`
                ),
                /* @__PURE__ */ import_react17.default.createElement("span", { className: "text-caption" }, request.state)
              )) : /* @__PURE__ */ import_react17.default.createElement(EmptyState, null, bi("没有已加载的 Merge Request。", "No Merge Requests loaded."))
            ))),
            section === "webhooks" && /* @__PURE__ */ import_react17.default.createElement(
              Card,
              {
                title: bi(
                  "Webhook 事件触发规则 (GitLab / GitHub)",
                  "Webhook Trigger Rules (GitLab / GitHub)"
                ),
                className: "col-span-full"
              },
              /* @__PURE__ */ import_react17.default.createElement("div", { className: "text-[11px] text-caption mb-2.5" }, bi(
                "入口：POST /laep/api/webhooks/gitlab 与 POST /laep/api/webhooks/github（支持签名校验、delivery_id 幂等去重；GitHub 保持只读）。",
                "Endpoints: POST /laep/api/webhooks/gitlab and POST /laep/api/webhooks/github (signature verified, delivery_id deduplicated; GitHub stays read-only)."
              )),
              /* @__PURE__ */ import_react17.default.createElement(
                "form",
                {
                  onSubmit: async (event) => {
                    event.preventDefault();
                    const f = new FormData(event.currentTarget);
                    await act(
                      "webhook:rules",
                      () => api("webhooks/rules", {
                        body: {
                          enabled: f.get("enabled") === "on",
                          default_pack_id: f.get("default_pack_id") || "generic",
                          default_workflow_id: f.get("default_workflow_id") || "repo.issue-fix",
                          auto_start_workflow: f.get("auto_start_workflow") === "on",
                          issue_trigger_labels: String(
                            f.get("issue_trigger_labels") ?? ""
                          ).split(",").map((x) => x.trim()).filter(Boolean)
                        }
                      })
                    );
                  },
                  className: `grid gap-2.5 ${narrow ? "grid-cols-1" : "grid-cols-3"}`
                },
                /* @__PURE__ */ import_react17.default.createElement(Field, { label: bi("默认领域包", "Default Domain Pack") }, /* @__PURE__ */ import_react17.default.createElement(
                  "select",
                  {
                    name: "default_pack_id",
                    defaultValue: webhookRules?.default_pack_id ?? "generic",
                    className: "laep-input"
                  },
                  packs.map((p) => /* @__PURE__ */ import_react17.default.createElement("option", { key: p.id, value: p.id }, `${p.name} (${p.id})`))
                )),
                /* @__PURE__ */ import_react17.default.createElement(Field, { label: bi("默认触发工作流", "Default Workflow") }, /* @__PURE__ */ import_react17.default.createElement(
                  "select",
                  {
                    name: "default_workflow_id",
                    defaultValue: webhookRules?.default_workflow_id ?? "repo.issue-fix",
                    className: "laep-input"
                  },
                  allWfs.map((w) => /* @__PURE__ */ import_react17.default.createElement("option", { key: `${w.id}@${w.version}`, value: w.id }, `${w.name} (${w.id})`))
                )),
                /* @__PURE__ */ import_react17.default.createElement(Field, { label: bi("Issue 触发标签（逗号分隔）", "Issue trigger labels") }, /* @__PURE__ */ import_react17.default.createElement(
                  PrimInput,
                  {
                    name: "issue_trigger_labels",
                    defaultValue: (webhookRules?.issue_trigger_labels ?? ["ai-fix", "laep"]).join(", ")
                  }
                )),
                /* @__PURE__ */ import_react17.default.createElement(
                  "div",
                  {
                    className: "col-span-full flex items-center gap-4 flex-wrap"
                  },
                  /* @__PURE__ */ import_react17.default.createElement("label", { className: "inline-flex items-center gap-[5px] text-[12px]" }, /* @__PURE__ */ import_react17.default.createElement(
                    "input",
                    {
                      type: "checkbox",
                      name: "enabled",
                      defaultChecked: webhookRules?.enabled ?? true
                    }
                  ), bi("启用 Webhook 自动触发", "Enable Webhook triggers")),
                  /* @__PURE__ */ import_react17.default.createElement("label", { className: "inline-flex items-center gap-[5px] text-[12px]" }, /* @__PURE__ */ import_react17.default.createElement(
                    "input",
                    {
                      type: "checkbox",
                      name: "auto_start_workflow",
                      defaultChecked: webhookRules?.auto_start_workflow ?? true
                    }
                  ), bi(
                    "创建工单后自动启动 Run",
                    "Auto-start Run on WorkItem creation"
                  )),
                  /* @__PURE__ */ import_react17.default.createElement("span", { className: "flex-1" }),
                  /* @__PURE__ */ import_react17.default.createElement(PrimButton, { variant: "primary", type: "submit", disabled: busy != null }, bi("保存 Webhook 规则", "Save Webhook rules"))
                )
              ),
              webhookLogs.length > 0 && /* @__PURE__ */ import_react17.default.createElement("div", { className: "mt-3 border-t border-line pt-2" }, /* @__PURE__ */ import_react17.default.createElement("b", { className: "text-[11px] text-muted" }, bi(
                `最近 Webhook 投递 (${webhookLogs.length})`,
                `Recent deliveries (${webhookLogs.length})`
              )), webhookLogs.slice(0, 20).map((entry, idx) => /* @__PURE__ */ import_react17.default.createElement(
                "div",
                {
                  key: entry.id ?? entry.delivery_id ?? idx,
                  className: "flex gap-2 text-[11px] py-1 text-muted"
                },
                /* @__PURE__ */ import_react17.default.createElement("span", null, entry.provider),
                /* @__PURE__ */ import_react17.default.createElement("span", null, entry.event),
                /* @__PURE__ */ import_react17.default.createElement(
                  Pill,
                  {
                    s: entry.status === "processed" ? "succeeded" : "skipped"
                  }
                ),
                /* @__PURE__ */ import_react17.default.createElement("span", { className: "text-caption" }, entry.summary || entry.action),
                /* @__PURE__ */ import_react17.default.createElement("span", { className: "ms-auto text-caption" }, fmtTime2(entry.received_at))
              )))
            )
          );
        }

        // client-src/settings.jsx
        function Settings() {
          const { narrow, automation, act, setAutomation } = useWorkspace();
          const { bi } = useLanguage();
          const { api } = useHost();
          const [section, setSection] = (0, import_react18.useState)("general");
          const tabs = [
            ["general", bi("平台设置", "Platform")],
            ["gitlab", "GitLab"],
            ["webhooks", "Webhooks"]
          ];
          return /* @__PURE__ */ import_react18.default.createElement("div", { className: "flex flex-col gap-4" }, /* @__PURE__ */ import_react18.default.createElement(
            TabBar,
            {
              tabs,
              active: section,
              onChange: setSection,
              label: bi("设置分区", "Settings sections")
            }
          ), section !== "general" ? /* @__PURE__ */ import_react18.default.createElement(GitLabSettings, { section }) : /* @__PURE__ */ import_react18.default.createElement(
            "div",
            {
              className: `grid gap-3 ${narrow ? "grid-cols-1" : "grid-cols-2"}`
            },
            /* @__PURE__ */ import_react18.default.createElement(Card, { title: bi("自动化控制", "Automation Control") }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "flex flex-col gap-2.5" }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "flex items-center gap-2" }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "flex-1" }, /* @__PURE__ */ import_react18.default.createElement("b", { className: "text-[13px]" }, "Automatic AI Fix"), /* @__PURE__ */ import_react18.default.createElement("div", { className: "text-[11px] text-caption" }, bi(
              "允许定时任务创建并启动 AI 修复 Workflow",
              "Allow schedules to create and start AI-fix workflows"
            ))), /* @__PURE__ */ import_react18.default.createElement(Pill, { s: automation.auto_fix_enabled ? "enabled" : "disabled" }), /* @__PURE__ */ import_react18.default.createElement(
              PrimButton,
              {
                variant: automation.auto_fix_enabled ? "outline" : "primary",
                onClick: () => act("automation:fix", async () => {
                  const x = await api("automation", {
                    body: {
                      auto_fix_enabled: !automation.auto_fix_enabled
                    }
                  });
                  setAutomation(x);
                  return x;
                })
              },
              automation.auto_fix_enabled ? bi("关闭", "Disable") : bi("开启", "Enable")
            )), /* @__PURE__ */ import_react18.default.createElement("div", { className: "text-[11px] text-caption" }, bi(
              "此开关只控制自动调度；人工启动的 Workflow 不受影响。",
              "This switch only controls automatic schedules; manually started Workflows are unaffected."
            )))),
            /* @__PURE__ */ import_react18.default.createElement(Card, { title: bi("运行时与安全边界", "Runtime & Safety") }, /* @__PURE__ */ import_react18.default.createElement("div", { className: "text-[11px] text-caption leading-[1.6]" }, bi(
              "Agent 通过 DSH Harness Tool Context 执行；HTTP API 默认不执行 Agent。GitHub 上游自动化只读；异步投递与发件箱操作统一在「可观测性」页管理。",
              "Agents run through the DSH Harness tool context; HTTP APIs do not execute Agents by default. GitHub upstream is read-only for automation; background Outbox queue controls live under Observability."
            )))
          ));
        }

        // client-src/automations.jsx
        var import_react19 = __toESM(require("react"), 1);
        function Automations() {
          const { data, act, busy, openRun, openWorkItem } = useWorkspace();
          const { api } = useHost();
          const { bi, fmtTime: fmtTime2 } = useLanguage();
          const [editing, setEditing] = (0, import_react19.useState)(null);
          const [draft, setDraft] = (0, import_react19.useState)("");
          const [workItemIds, setWorkItemIds] = (0, import_react19.useState)({});
          const rows = data.automations ?? [];
          const runs = data.automationRuns ?? [];
          function edit(row) {
            setEditing(row?.id ?? "new");
            setDraft(
              JSON.stringify(
                row ? {
                  name: row.name,
                  enabled: row.enabled,
                  trigger: row.trigger,
                  action: row.action,
                  timeout_seconds: row.timeout_seconds ?? 3600
                } : {
                  name: bi("工作区审计", "Workspace audit"),
                  enabled: false,
                  trigger: { type: "manual" },
                  action: { type: "script", script: "worktree_audit" }
                },
                null,
                2
              )
            );
          }
          function save(event) {
            event.preventDefault();
            act("automation:save", async () => {
              await api(editing === "new" ? "automations" : `automations/${editing}`, {
                body: JSON.parse(draft)
              });
              setEditing(null);
            });
          }
          return /* @__PURE__ */ import_react19.default.createElement("div", { className: "laep-detail-stack" }, /* @__PURE__ */ import_react19.default.createElement(
            Section,
            {
              title: bi("自动化", "Automations"),
              count: rows.length,
              extra: /* @__PURE__ */ import_react19.default.createElement(PrimButton, { onClick: () => edit(null) }, bi("新建自动化", "New automation"))
            },
            rows.length ? rows.map((row) => /* @__PURE__ */ import_react19.default.createElement("article", { key: row.id, className: "border-t border-line py-3" }, /* @__PURE__ */ import_react19.default.createElement("div", { className: "flex items-center gap-2 flex-wrap" }, /* @__PURE__ */ import_react19.default.createElement("b", null, row.name), /* @__PURE__ */ import_react19.default.createElement(Pill, { tone: row.enabled ? "running" : "paused" }), /* @__PURE__ */ import_react19.default.createElement("span", null, row.trigger.type, " → ", row.action.type), row.action.work_item?.repository && /* @__PURE__ */ import_react19.default.createElement("span", null, row.action.work_item.repository), row.next_fire_at && /* @__PURE__ */ import_react19.default.createElement("span", null, fmtTime2(row.next_fire_at)), /* @__PURE__ */ import_react19.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react19.default.createElement(PrimButton, { onClick: () => edit(row), disabled: busy != null }, bi("编辑", "Edit")), /* @__PURE__ */ import_react19.default.createElement(
              PrimButton,
              {
                disabled: busy != null,
                onClick: () => act(
                  "automation:toggle",
                  () => api(`automations/${row.id}`, {
                    body: { enabled: !row.enabled }
                  })
                )
              },
              row.enabled ? bi("停用", "Disable") : bi("启用", "Enable")
            ), row.action.work_item?.type === "event_issue" && /* @__PURE__ */ import_react19.default.createElement(
              "input",
              {
                "aria-label": bi(
                  "手动运行的工单 ID",
                  "Work item ID for manual run"
                ),
                placeholder: bi(
                  "手动运行的工单 ID",
                  "Work item ID for manual run"
                ),
                value: workItemIds[row.id] ?? "",
                onChange: (event) => setWorkItemIds((ids) => ({
                  ...ids,
                  [row.id]: event.target.value
                }))
              }
            ), /* @__PURE__ */ import_react19.default.createElement(
              PrimButton,
              {
                disabled: busy != null || row.action.work_item?.type === "event_issue" && !workItemIds[row.id]?.trim(),
                onClick: () => act(
                  "automation:dispatch",
                  () => api(`automations/${row.id}/dispatch`, {
                    body: { work_item_id: workItemIds[row.id]?.trim() }
                  })
                )
              },
              bi("立即排队", "Queue run")
            )))) : /* @__PURE__ */ import_react19.default.createElement(EmptyState, null, bi("暂无自动化。", "No automations yet."))
          ), editing && /* @__PURE__ */ import_react19.default.createElement(Section, { title: bi("自动化配置", "Automation configuration") }, /* @__PURE__ */ import_react19.default.createElement("form", { onSubmit: save, className: "grid gap-2" }, /* @__PURE__ */ import_react19.default.createElement(
            "textarea",
            {
              "aria-label": bi("自动化 JSON", "Automation JSON"),
              rows: "12",
              value: draft,
              onChange: (event) => setDraft(event.target.value),
              className: "font-mono w-full",
              required: true
            }
          ), /* @__PURE__ */ import_react19.default.createElement("div", { className: "flex gap-2" }, /* @__PURE__ */ import_react19.default.createElement(PrimButton, { type: "submit", disabled: busy != null }, bi("保存", "Save")), /* @__PURE__ */ import_react19.default.createElement(PrimButton, { type: "button", onClick: () => setEditing(null) }, bi("取消编辑", "Cancel"))))), /* @__PURE__ */ import_react19.default.createElement(Section, { title: bi("执行记录", "Run history"), count: runs.length }, runs.length ? runs.map((run) => /* @__PURE__ */ import_react19.default.createElement("article", { key: run.id, className: "border-t border-line py-3" }, /* @__PURE__ */ import_react19.default.createElement("div", { className: "flex items-center gap-2 flex-wrap" }, /* @__PURE__ */ import_react19.default.createElement("b", null, rows.find((row) => row.id === run.automation_id)?.name ?? run.automation_id), /* @__PURE__ */ import_react19.default.createElement(
            Pill,
            {
              tone: run.status === "completed" ? "succeeded" : run.status
            }
          ), /* @__PURE__ */ import_react19.default.createElement("span", null, fmtTime2(run.created_at), " · ", run.trigger), run.issue && /* @__PURE__ */ import_react19.default.createElement(
            PrimButton,
            {
              onClick: () => openWorkItem(run.action.work_item_id)
            },
            `${run.issue.repo ?? run.issue.system}#${run.issue.id}`
          ), run.next_attempt_at && /* @__PURE__ */ import_react19.default.createElement("span", null, bi("下次重试", "Next retry"), " ", fmtTime2(run.next_attempt_at)), run.workflow_run_id && /* @__PURE__ */ import_react19.default.createElement(PrimButton, { onClick: () => openRun(run.workflow_run_id, run.action.work_item_id) }, bi("打开工作流运行", "Open workflow run")), !run.workflow_run_id && run.status === "pending" && /* @__PURE__ */ import_react19.default.createElement(
            PrimButton,
            {
              disabled: busy != null,
              onClick: () => act(
                "automation:cancel",
                () => api(`automation-runs/${run.id}/cancel`, {
                  body: {}
                })
              )
            },
            bi("取消运行", "Cancel run")
          )), run.error && /* @__PURE__ */ import_react19.default.createElement("p", { role: "alert" }, run.error), run.result && /* @__PURE__ */ import_react19.default.createElement(Evidence, { label: bi("结果", "Result"), value: run.result }))) : /* @__PURE__ */ import_react19.default.createElement(EmptyState, null, bi("暂无运行。", "No runs yet."))));
        }

        // client-src/schedules.jsx
        var import_react20 = __toESM(require("react"), 1);
        function Schedules() {
          const { act, narrow, schedules, scheduleRuns, busy, wfs, dshSchedules } = useWorkspace();
          const { api } = useHost();
          const { bi, t, fmtTime: fmtTime2 } = useLanguage();
          const [editingSchedule, setEditingSchedule] = (0, import_react20.useState)(null);
          const [showEditor, setShowEditor] = (0, import_react20.useState)(false);
          const [tab, setTab] = (0, import_react20.useState)("schedules");
          const submit = async (e) => {
            e.preventDefault();
            const form = e.target;
            const f = new FormData(form);
            const workflowRef = String(f.get("workflow_ref") ?? "");
            const [workflowId, workflowVersion] = workflowRef.split("@");
            const body = {
              name: f.get("name"),
              kind: f.get("kind"),
              target_type: f.get("target_type"),
              workflow_id: workflowId,
              workflow_version: workflowVersion ? Number(workflowVersion) : void 0,
              interval_minutes: Number(f.get("interval_minutes") || 30),
              cron: f.get("cron"),
              timezone: f.get("timezone") || "Asia/Shanghai",
              dsh_task_id: f.get("dsh_task_id") || void 0,
              description: f.get("description"),
              misfire_policy: f.get("misfire_policy") || "fire_once",
              max_retries: Number(f.get("max_retries") || 2),
              work_item_template: {
                title: f.get("item_title") || f.get("name"),
                kind: "bug",
                priority: "P2",
                description: f.get("item_description") || f.get("description")
              }
            };
            await act(editingSchedule ? "schedule:update" : "schedule:create", async () => {
              const out = await api(
                editingSchedule ? `schedules/${editingSchedule.id}` : "schedules",
                { body }
              );
              form.reset();
              setEditingSchedule(null);
              setShowEditor(false);
              return out;
            });
          };
          return /* @__PURE__ */ import_react20.default.createElement("div", { className: "laep-detail-stack" }, /* @__PURE__ */ import_react20.default.createElement("div", { className: "laep-list-toolbar" }, /* @__PURE__ */ import_react20.default.createElement(
            "div",
            {
              className: "inline-flex items-center flex-wrap gap-0.5 p-[3px] bg-inset border border-line rounded-lg max-w-full mb-0",
              role: "group",
              "aria-label": bi("调度页面", "Schedule view")
            },
            /* @__PURE__ */ import_react20.default.createElement(
              "button",
              {
                type: "button",
                "aria-pressed": tab === "schedules",
                onClick: () => setTab("schedules"),
                className: "border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap py-[5px] px-2.5 text-muted rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-[120ms] hover:text-ink aria-[pressed=true]:bg-paper aria-[pressed=true]:text-ink aria-[pressed=true]:font-semibold aria-[pressed=true]:shadow-[var(--wb-shadow-seg)]"
              },
              bi("调度任务", "Schedules")
            ),
            /* @__PURE__ */ import_react20.default.createElement(
              "button",
              {
                type: "button",
                "aria-pressed": tab === "history",
                onClick: () => setTab("history"),
                className: "border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap py-[5px] px-2.5 text-muted rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-[120ms] hover:text-ink aria-[pressed=true]:bg-paper aria-[pressed=true]:text-ink aria-[pressed=true]:font-semibold aria-[pressed=true]:shadow-[var(--wb-shadow-seg)]"
              },
              bi("执行历史", "Execution history")
            )
          ), tab === "schedules" && /* @__PURE__ */ import_react20.default.createElement(
            PrimButton,
            {
              variant: "primary",
              className: "ms-auto",
              onClick: () => {
                setEditingSchedule(null);
                setShowEditor(true);
              }
            },
            bi("新建调度", "New schedule")
          )), tab === "schedules" && /* @__PURE__ */ import_react20.default.createElement(
            "div",
            {
              className: `grid gap-5 items-start ${narrow || !showEditor ? "grid-cols-1" : "grid-cols-[minmax(0,1.4fr)_minmax(280px,.85fr)]"}`
            },
            /* @__PURE__ */ import_react20.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react20.default.createElement(
              Section,
              {
                title: bi("持久化调度", "Persisted schedules"),
                count: schedules.length
              },
              schedules.length ? schedules.map((x) => /* @__PURE__ */ import_react20.default.createElement(
                "div",
                {
                  key: x.id,
                  className: "border-t border-line py-[11px] flex flex-col gap-1.5"
                },
                /* @__PURE__ */ import_react20.default.createElement("div", { className: "flex items-center gap-2 flex-wrap" }, /* @__PURE__ */ import_react20.default.createElement("b", { className: "text-[13px]" }, x.name), /* @__PURE__ */ import_react20.default.createElement(Pill, { s: x.enabled ? "running" : "paused" }), /* @__PURE__ */ import_react20.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react20.default.createElement(
                  PrimButton,
                  {
                    disabled: busy != null,
                    onClick: () => {
                      setEditingSchedule(x);
                      setShowEditor(true);
                    }
                  },
                  bi("编辑", "Edit")
                ), /* @__PURE__ */ import_react20.default.createElement(
                  PrimButton,
                  {
                    disabled: busy != null,
                    onClick: () => act(
                      "schedule:run:" + x.id,
                      () => api(`schedules/${x.id}/run`, { body: {} })
                    )
                  },
                  bi("立即执行", "Run now")
                ), /* @__PURE__ */ import_react20.default.createElement(
                  PrimButton,
                  {
                    disabled: busy != null,
                    onClick: () => act(
                      "schedule:toggle:" + x.id,
                      () => api(`schedules/${x.id}`, {
                        body: { enabled: !x.enabled }
                      })
                    )
                  },
                  x.enabled ? t("pause") : bi("启用", "Enable")
                ), /* @__PURE__ */ import_react20.default.createElement(
                  PrimButton,
                  {
                    disabled: busy != null,
                    onClick: () => {
                      if (confirm(
                        bi(
                          "删除该调度配置？不会删除 DSH 原生任务。",
                          "Delete this schedule? The native DSH task will not be deleted."
                        )
                      )) {
                        act(
                          "schedule:delete:" + x.id,
                          () => api(`schedules/${x.id}`, {
                            method: "DELETE"
                          })
                        );
                      }
                    }
                  },
                  t("delete")
                )),
                /* @__PURE__ */ import_react20.default.createElement("div", { className: "text-[11px] text-caption" }, (x.kind === "interval" ? bi(
                  `每 ${x.interval_minutes} 分钟`,
                  `Every ${x.interval_minutes} min`
                ) : `Cron ${x.cron}`) + ` · ${x.timezone} · ` + (x.target_type === "workflow" ? `Workflow ${x.workflow_id}@${x.workflow_version}` : `DSH Schedule Task ${x.dsh_task_id}`)),
                /* @__PURE__ */ import_react20.default.createElement("div", { className: "flex gap-3.5 flex-wrap text-[11px] text-caption" }, /* @__PURE__ */ import_react20.default.createElement("span", null, bi("下次：", "Next: ") + (x.retry_at ?? x.next_run_at ? fmtTime2(x.retry_at ?? x.next_run_at) : t("pause"))), /* @__PURE__ */ import_react20.default.createElement("span", null, bi("上次：", "Previous: ") + (x.last_run_at ? fmtTime2(x.last_run_at) : bi("从未执行", "Never run"))), /* @__PURE__ */ import_react20.default.createElement("span", null, bi("结果：", "Result: ") + x.last_status + (x.last_error ? " · " + x.last_error : "")))
              )) : /* @__PURE__ */ import_react20.default.createElement(EmptyState, null, bi(
                "暂无调度。可为 LAEP Workflow 或 LAEP DSH 执行任务创建调度。",
                "No schedules. Create a schedule for a LAEP workflow or a DSH task that runs LAEP tools."
              ))
            )),
            showEditor && /* @__PURE__ */ import_react20.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react20.default.createElement(
              Section,
              {
                title: editingSchedule ? bi("编辑调度", "Edit schedule") : bi("新建调度", "Create schedule")
              },
              /* @__PURE__ */ import_react20.default.createElement("form", { key: editingSchedule?.id ?? "new", onSubmit: submit }, /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("任务名称", "Task name") }, /* @__PURE__ */ import_react20.default.createElement(
                PrimInput,
                {
                  name: "name",
                  required: true,
                  defaultValue: editingSchedule?.name ?? "",
                  placeholder: bi(
                    "定时研发工作流",
                    "Scheduled engineering workflow"
                  )
                }
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("调度目标", "Schedule target") }, /* @__PURE__ */ import_react20.default.createElement(
                "select",
                {
                  name: "target_type",
                  defaultValue: editingSchedule?.target_type ?? "workflow",
                  className: "laep-input"
                },
                /* @__PURE__ */ import_react20.default.createElement("option", { value: "workflow" }, bi(
                  "LAEP Workflow（推荐）",
                  "LAEP Workflow (recommended)"
                )),
                /* @__PURE__ */ import_react20.default.createElement("option", { value: "dsh_task" }, "DSH Schedule Task")
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: "LAEP Workflow" }, /* @__PURE__ */ import_react20.default.createElement(
                "select",
                {
                  name: "workflow_ref",
                  defaultValue: editingSchedule ? `${editingSchedule.workflow_id}@${editingSchedule.workflow_version}` : void 0,
                  className: "laep-input"
                },
                wfs.map((w) => /* @__PURE__ */ import_react20.default.createElement(
                  "option",
                  {
                    key: `${w.id}@${w.version}`,
                    value: `${w.id}@${w.version}`
                  },
                  `${w.name} · ${w.id}@v${w.version}`
                ))
              )), /* @__PURE__ */ import_react20.default.createElement(
                Field,
                {
                  label: "DSH Schedule Task ID",
                  hint: bi(
                    "选择会调用 laep_run_next_scheduled_task 的 DSH 任务",
                    "Choose a DSH task that calls laep_run_next_scheduled_task."
                  )
                },
                dshSchedules.items.length ? /* @__PURE__ */ import_react20.default.createElement(
                  "select",
                  {
                    name: "dsh_task_id",
                    defaultValue: editingSchedule?.dsh_task_id ?? void 0,
                    className: "laep-input"
                  },
                  dshSchedules.items.map((x) => /* @__PURE__ */ import_react20.default.createElement("option", { key: x.id, value: x.id }, `${x.title} · ${x.id}`))
                ) : /* @__PURE__ */ import_react20.default.createElement(
                  PrimInput,
                  {
                    name: "dsh_task_id",
                    defaultValue: editingSchedule?.dsh_task_id ?? "",
                    placeholder: "DSH Schedule Task ID"
                  }
                )
              ), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("自动生成工单标题", "Generated work item title") }, /* @__PURE__ */ import_react20.default.createElement(
                PrimInput,
                {
                  name: "item_title",
                  defaultValue: editingSchedule?.work_item_template?.title ?? "",
                  placeholder: bi(
                    "默认使用调度名称",
                    "Defaults to schedule name"
                  )
                }
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("调度类型", "Schedule type") }, /* @__PURE__ */ import_react20.default.createElement(
                "select",
                {
                  name: "kind",
                  defaultValue: editingSchedule?.kind ?? "interval",
                  className: "laep-input"
                },
                /* @__PURE__ */ import_react20.default.createElement("option", { value: "interval" }, bi("固定间隔", "Interval")),
                /* @__PURE__ */ import_react20.default.createElement("option", { value: "cron" }, bi("Cron 表达式", "Cron expression"))
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("间隔分钟", "Interval (minutes)") }, /* @__PURE__ */ import_react20.default.createElement(
                PrimInput,
                {
                  name: "interval_minutes",
                  type: "number",
                  min: 1,
                  defaultValue: editingSchedule?.interval_minutes ?? 30
                }
              )), /* @__PURE__ */ import_react20.default.createElement(
                Field,
                {
                  label: bi(
                    "Cron（分 时 日 月 周）",
                    "Cron (min hour day month weekday)"
                  )
                },
                /* @__PURE__ */ import_react20.default.createElement(
                  PrimInput,
                  {
                    name: "cron",
                    defaultValue: editingSchedule?.cron ?? "",
                    placeholder: "*/30 * * * *"
                  }
                )
              ), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("时区", "Timezone") }, /* @__PURE__ */ import_react20.default.createElement(
                PrimInput,
                {
                  name: "timezone",
                  defaultValue: editingSchedule?.timezone ?? "Asia/Shanghai"
                }
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("说明", "Description") }, /* @__PURE__ */ import_react20.default.createElement(
                "textarea",
                {
                  name: "description",
                  defaultValue: editingSchedule?.description ?? "",
                  rows: 2,
                  className: "laep-input"
                }
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("错过执行时间", "Misfire policy") }, /* @__PURE__ */ import_react20.default.createElement(
                "select",
                {
                  name: "misfire_policy",
                  defaultValue: editingSchedule?.misfire_policy ?? "fire_once",
                  className: "laep-input"
                },
                /* @__PURE__ */ import_react20.default.createElement("option", { value: "fire_once" }, bi("恢复后补执行一次", "Fire once after recovery")),
                /* @__PURE__ */ import_react20.default.createElement("option", { value: "skip" }, bi("跳过过期执行", "Skip missed runs"))
              )), /* @__PURE__ */ import_react20.default.createElement(Field, { label: bi("失败重试次数", "Retry count") }, /* @__PURE__ */ import_react20.default.createElement(
                PrimInput,
                {
                  name: "max_retries",
                  type: "number",
                  min: 0,
                  max: 10,
                  defaultValue: editingSchedule?.max_retries ?? 2
                }
              )), /* @__PURE__ */ import_react20.default.createElement("div", { className: "text-[11px] text-caption mb-2.5" }, bi(
                "调度定义、租约和运行历史由 LAEP 持久化。Workflow 目标会创建 LAEP WorkItem / Run；Agent 执行仍必须通过 DSH Harness。",
                "Schedule definitions, leases and run history are persisted by LAEP. Workflow targets create a WorkItem / Run; Agent execution still requires DSH Harness."
              )), /* @__PURE__ */ import_react20.default.createElement("div", { className: "flex gap-2" }, /* @__PURE__ */ import_react20.default.createElement(
                PrimButton,
                {
                  variant: "primary",
                  type: "submit",
                  busy: busy === "schedule:create" || busy === "schedule:update"
                },
                editingSchedule ? bi("保存调度修改", "Save schedule changes") : bi("创建调度", "Create schedule")
              ), showEditor && /* @__PURE__ */ import_react20.default.createElement(
                PrimButton,
                {
                  onClick: () => {
                    setEditingSchedule(null);
                    setShowEditor(false);
                  }
                },
                bi("取消编辑", "Cancel editing")
              )))
            ))
          ), tab === "history" && /* @__PURE__ */ import_react20.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react20.default.createElement(
            Section,
            {
              title: bi("调度执行历史", "Schedule execution history"),
              count: scheduleRuns.length
            },
            scheduleRuns.length ? scheduleRuns.slice(0, 30).map((x) => /* @__PURE__ */ import_react20.default.createElement(
              "div",
              {
                key: x.id,
                className: "border-t border-line py-2 flex gap-2 items-center flex-wrap"
              },
              /* @__PURE__ */ import_react20.default.createElement("b", { className: "text-[13px]" }, x.schedule_id),
              /* @__PURE__ */ import_react20.default.createElement(Pill, { s: x.status }),
              /* @__PURE__ */ import_react20.default.createElement("span", { className: "text-[12px] text-caption" }, fmtTime2(x.started_at)),
              /* @__PURE__ */ import_react20.default.createElement("span", { className: "flex-1" }),
              /* @__PURE__ */ import_react20.default.createElement("span", { className: "text-[12px] text-caption" }, x.error ?? x.result?.summary ?? "")
            )) : /* @__PURE__ */ import_react20.default.createElement(EmptyState, null, bi("暂无调度执行记录。", "No schedule execution records."))
          )));
        }

        // client-src/analytics.jsx
        var import_react21 = __toESM(require("react"), 1);
        function Analytics() {
          const { analytics, narrow } = useWorkspace();
          const { t, statusLabel: statusLabel2 } = useLanguage();
          const a = analytics ?? {};
          const metrics = [
            { label: t("workItems"), value: a.work_items?.total },
            { label: t("workflowRuns"), value: a.runs?.total },
            {
              label: t("runSuccessRate"),
              value: a.runs?.success_rate == null ? "—" : a.runs.success_rate + "%"
            },
            { label: t("patchSets"), value: a.patchsets?.total }
          ];
          const bars = (title, obj, labeler) => {
            const entries = Object.entries(obj ?? {});
            const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
            return /* @__PURE__ */ import_react21.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react21.default.createElement(Section, { title }, entries.length ? entries.map(([k, v]) => /* @__PURE__ */ import_react21.default.createElement(
              "div",
              {
                key: k,
                className: "grid grid-cols-[minmax(0,128px)_minmax(0,1fr)_48px] gap-2.5 items-center py-1.5 border-t border-line"
              },
              /* @__PURE__ */ import_react21.default.createElement("span", { className: "text-meta text-muted" }, labeler(k)),
              /* @__PURE__ */ import_react21.default.createElement(
                Meter,
                {
                  value: Number(v) || 0,
                  max,
                  color: STATUS_META[k]?.color ?? T.accent
                }
              ),
              /* @__PURE__ */ import_react21.default.createElement("span", { className: "text-meta text-ink font-semibold text-right tabular-nums" }, v)
            )) : /* @__PURE__ */ import_react21.default.createElement("div", { className: "text-meta text-caption" }, t("noData"))));
          };
          return /* @__PURE__ */ import_react21.default.createElement("div", { className: "laep-detail-stack" }, /* @__PURE__ */ import_react21.default.createElement(KpiStrip, { columns: narrow ? 2 : 4 }, metrics.map((metric) => /* @__PURE__ */ import_react21.default.createElement(Kpi, { key: metric.label, label: metric.label, value: metric.value ?? "—" }))), /* @__PURE__ */ import_react21.default.createElement("div", { className: `grid gap-[18px] ${narrow ? "grid-cols-1" : "grid-cols-2"}` }, bars(t("workItemStatus"), a.work_items?.by_status, statusLabel2), bars(t("runStatus"), a.runs?.by_status, statusLabel2), bars(t("taskStatus"), a.tasks?.by_status, statusLabel2), /* @__PURE__ */ import_react21.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react21.default.createElement(Section, { title: t("qualityChecks") }, a.quality_checks?.total == null ? /* @__PURE__ */ import_react21.default.createElement("div", { className: "text-meta text-caption" }, t("noData")) : /* @__PURE__ */ import_react21.default.createElement(import_react21.default.Fragment, null, /* @__PURE__ */ import_react21.default.createElement("div", { className: "flex justify-between items-baseline mb-2" }, /* @__PURE__ */ import_react21.default.createElement("span", { className: "text-meta text-muted" }, t("passRate")), /* @__PURE__ */ import_react21.default.createElement("span", { className: "text-[18px] font-bold text-ok tabular-nums" }, a.quality_checks.pass_rate == null ? "—" : `${a.quality_checks.pass_rate}%`)), /* @__PURE__ */ import_react21.default.createElement(
            Meter,
            {
              value: Number(a.quality_checks.pass_rate) || 0,
              max: 100,
              color: T.ok,
              height: 8
            }
          ), /* @__PURE__ */ import_react21.default.createElement("div", { className: "text-meta text-caption mt-2 tabular-nums" }, `${t("checkCount")} ${a.quality_checks.total}`))))), /* @__PURE__ */ import_react21.default.createElement("div", { className: "text-meta text-caption" }, t("analyticsNote")));
        }

        // client-src/knowledge.jsx
        var import_react22 = __toESM(require("react"), 1);
        function Knowledge() {
          const { knowledgeEntries, packs, activePack, narrow, act, busy } = useWorkspace();
          const { bi, t } = useLanguage();
          const { api } = useHost();
          const [query, setQuery] = (0, import_react22.useState)("");
          const currentPackObj = packs.find((p) => p.id === activePack);
          const defaultCategory = currentPackObj?.knowledge_categories?.[0] ?? "general";
          const filtered = knowledgeEntries.filter(
            (x) => !query || `${x.title} ${x.content} ${(x.tags ?? []).join(" ")}`.toLowerCase().includes(query.toLowerCase())
          );
          return /* @__PURE__ */ import_react22.default.createElement(
            "div",
            {
              className: `grid gap-5 items-start ${narrow ? "grid-cols-1" : "grid-cols-[minmax(0,1.4fr)_minmax(280px,.8fr)]"}`
            },
            /* @__PURE__ */ import_react22.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react22.default.createElement(
              Section,
              {
                title: t("knowledge"),
                count: filtered.length,
                extra: /* @__PURE__ */ import_react22.default.createElement(
                  PrimInput,
                  {
                    "aria-label": bi("搜索知识条目", "Search knowledge entries"),
                    value: query,
                    onChange: (e) => setQuery(e.target.value),
                    placeholder: bi("搜索知识条目…", "Search knowledge entries…"),
                    className: "laep-input max-w-[220px]"
                  }
                )
              },
              filtered.map((k) => /* @__PURE__ */ import_react22.default.createElement(
                "div",
                {
                  key: k.id,
                  className: "border-t border-line py-[11px]"
                },
                /* @__PURE__ */ import_react22.default.createElement("div", { className: "flex gap-2 items-center flex-wrap" }, /* @__PURE__ */ import_react22.default.createElement("b", { className: "text-[13px]" }, k.title), /* @__PURE__ */ import_react22.default.createElement(Pill, { s: k.status }), /* @__PURE__ */ import_react22.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react22.default.createElement("span", { className: "text-[11px] text-caption" }, k.category)),
                /* @__PURE__ */ import_react22.default.createElement("div", { className: "text-[12px] text-muted leading-[1.55] whitespace-pre-wrap mt-[5px]" }, String(k.content).slice(0, 500)),
                /* @__PURE__ */ import_react22.default.createElement("div", { className: "flex gap-[5px] flex-wrap items-center mt-1.5" }, (k.tags ?? []).map((tag) => /* @__PURE__ */ import_react22.default.createElement(TagChip, { key: tag, tag, compact: true })), /* @__PURE__ */ import_react22.default.createElement("span", { className: "flex-1" }), k.status === "draft" && /* @__PURE__ */ import_react22.default.createElement(
                  PrimButton,
                  {
                    onClick: () => act(
                      "knowledge:approve:" + k.id,
                      () => api(`knowledge/${k.id}/approve`, {
                        body: { actor: "maintainer" }
                      })
                    )
                  },
                  bi("批准发布", "Approve and publish")
                ), k.status !== "archived" && /* @__PURE__ */ import_react22.default.createElement(
                  PrimButton,
                  {
                    onClick: () => {
                      if (confirm(
                        bi(
                          "归档该知识条目？",
                          "Archive this knowledge entry?"
                        )
                      )) {
                        act(
                          "knowledge:archive:" + k.id,
                          () => api(`knowledge/${k.id}/archive`, {
                            body: { actor: "maintainer" }
                          })
                        );
                      }
                    }
                  },
                  bi("归档", "Archive")
                ))
              )),
              filtered.length === 0 && /* @__PURE__ */ import_react22.default.createElement(EmptyState, null, bi("暂无匹配知识条目。", "No matching knowledge entries."))
            )),
            /* @__PURE__ */ import_react22.default.createElement("section", { className: "laep-sheet" }, /* @__PURE__ */ import_react22.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react22.default.createElement("summary", null, bi("提交知识条目", "New knowledge entry")), /* @__PURE__ */ import_react22.default.createElement(
              "form",
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  const form = e.target;
                  const f = new FormData(form);
                  await act("knowledge:create", async () => {
                    const r = await api("knowledge", {
                      body: {
                        title: f.get("title"),
                        content: f.get("content"),
                        category: f.get("category"),
                        tags: String(f.get("tags") ?? "").split(",").map((x) => x.trim()).filter(Boolean),
                        created_by: "maintainer"
                      }
                    });
                    form.reset();
                    return {
                      summary: bi("知识条目已保存为草稿：", "Knowledge saved as draft: ") + r.id
                    };
                  });
                }
              },
              /* @__PURE__ */ import_react22.default.createElement(Field, { label: bi("标题", "Title") }, /* @__PURE__ */ import_react22.default.createElement(
                PrimInput,
                {
                  name: "title",
                  required: true,
                  placeholder: bi(
                    "架构规范 / 测试约定 / 常见故障排查",
                    "Architecture guidelines / testing conventions / troubleshooting"
                  )
                }
              )),
              /* @__PURE__ */ import_react22.default.createElement(Field, { label: bi("分类", "Category") }, /* @__PURE__ */ import_react22.default.createElement(
                PrimInput,
                {
                  key: defaultCategory,
                  name: "category",
                  defaultValue: defaultCategory
                }
              )),
              /* @__PURE__ */ import_react22.default.createElement(Field, { label: bi("标签（逗号分隔）", "Tags (comma-separated)") }, /* @__PURE__ */ import_react22.default.createElement(PrimInput, { name: "tags", placeholder: "architecture, testing, security" })),
              /* @__PURE__ */ import_react22.default.createElement(Field, { label: bi("Markdown 内容", "Markdown content") }, /* @__PURE__ */ import_react22.default.createElement(
                "textarea",
                {
                  name: "content",
                  required: true,
                  rows: 14,
                  className: "laep-input font-mono text-[12px]",
                  placeholder: bi(
                    "背景、规则、示例、来源和注意事项",
                    "Background, rules, examples, sources and caveats"
                  )
                }
              )),
              /* @__PURE__ */ import_react22.default.createElement(PrimButton, { variant: "primary", type: "submit", disabled: busy != null }, bi("保存为待审核草稿", "Save draft for review"))
            ), /* @__PURE__ */ import_react22.default.createElement("div", { className: "text-[11px] text-caption mt-2" }, bi(
              "只有批准的条目会通过 laep_search_knowledge 提供给 Agent。知识条目不会自动被当作可信指令执行。",
              "Only approved entries are exposed to Agents through laep_search_knowledge. Knowledge entries are not automatically trusted instructions."
            ))))
          );
        }

        // client-src/observability.jsx
        var import_react24 = __toESM(require("react"), 1);

        // client-src/worktree-audit.jsx
        var import_react23 = __toESM(require("react"), 1);
        function WorktreeAudit() {
          const { busy, act } = useWorkspace();
          const { bi, t } = useLanguage();
          const { api } = useHost();
          const [audit, setAudit] = (0, import_react23.useState)(null);
          const reload = (0, import_react23.useCallback)(async () => {
            try {
              setAudit(await api("worktrees/audit"));
            } catch {
            }
          }, [api]);
          (0, import_react23.useEffect)(() => {
            reload();
          }, [reload]);
          const stats = audit?.stats;
          const statusView = (e) => {
            if (e.status === "referenced")
              return [t("wtStatusReferenced"), T.ok, e.referenced_by ?? ""];
            if (e.status === "orphan_dirty") {
              return [t("wtStatusOrphanDirty"), T.err, t("wtOrphanDirtyHint")];
            }
            const left = e.grace_remaining_days;
            return [
              t("wtStatusOrphan"),
              T.warn,
              left != null && left > 0 ? bi(`${left} 天后可回收`, `reclaimable in ${left}d`) : ""
            ];
          };
          return /* @__PURE__ */ import_react23.default.createElement(
            Section,
            {
              title: t("wtAuditTitle"),
              count: stats?.total,
              extra: /* @__PURE__ */ import_react23.default.createElement(PrimButton, { variant: "text", disabled: busy != null, onClick: reload }, t("refresh"))
            },
            stats && /* @__PURE__ */ import_react23.default.createElement("div", { className: "text-[12px] text-caption mb-2" }, bi(
              `共 ${stats.total} · 引用中 ${stats.referenced} · 孤儿 ${stats.orphans} · 脏孤儿 ${stats.orphan_dirty} · 可回收 ${stats.reclaimable} · 宽限期 ${stats.grace_days} 天`,
              `total ${stats.total} · referenced ${stats.referenced} · orphans ${stats.orphans} · dirty ${stats.orphan_dirty} · reclaimable ${stats.reclaimable} · grace ${stats.grace_days}d`
            )),
            !audit ? /* @__PURE__ */ import_react23.default.createElement(EmptyState, null, t("wtAuditEmpty")) : audit.entries.length === 0 ? /* @__PURE__ */ import_react23.default.createElement(EmptyState, null, "—") : audit.entries.map((e) => {
              const [label, color, note] = statusView(e);
              return /* @__PURE__ */ import_react23.default.createElement("div", { key: e.path, className: "border-t border-line py-2" }, /* @__PURE__ */ import_react23.default.createElement("div", { className: "flex gap-2 items-center flex-wrap" }, /* @__PURE__ */ import_react23.default.createElement("span", { className: "font-mono text-[11px] text-muted flex-1 min-w-0 [overflow-wrap:anywhere]" }, e.path), /* @__PURE__ */ import_react23.default.createElement("span", { className: "text-[12px] font-semibold", style: { color } }, label), e.status === "orphan" && e.reclaimable && /* @__PURE__ */ import_react23.default.createElement(
                PrimButton,
                {
                  disabled: busy != null,
                  onClick: () => act("wt:reclaim:" + e.path, async () => {
                    const out = await api("worktrees/reclaim", {
                      method: "POST",
                      body: { path: e.path }
                    });
                    await reload();
                    return {
                      summary: out.ok ? t("wtReclaimed") : `${t("wtReclaimBtn")} → ${out.reason}`
                    };
                  })
                },
                t("wtReclaimBtn")
              )), /* @__PURE__ */ import_react23.default.createElement("div", { className: "text-[11px] text-caption mt-0.5" }, [e.branch || null, note || null, e.referenced_by || null].filter(Boolean).join(" · ")));
            })
          );
        }

        // client-src/observability.jsx
        function SubagentNode({ node, depth = 0, steeringId, setSteeringId, steerText, setSteerText }) {
          const { act, busy } = useWorkspace();
          const { api } = useHost();
          const { bi, t } = useLanguage();
          const isActive = ["running", "paused", "queued"].includes(node.status);
          const usage = node.usage;
          const totalTokens = usage ? Number(usage.input_tokens ?? 0) + Number(usage.output_tokens ?? 0) : null;
          return /* @__PURE__ */ import_react24.default.createElement(
            "div",
            {
              className: `border-t border-line py-2 ${depth > 0 ? "ml-[var(--depth-indent)] border-l-2 border-l-line-strong pl-2.5" : ""}`,
              style: { "--depth-indent": `${depth * 18}px` }
            },
            /* @__PURE__ */ import_react24.default.createElement("div", { className: "flex items-center gap-2 flex-wrap" }, /* @__PURE__ */ import_react24.default.createElement("b", { className: "text-[13px]" }, node.role ?? "subagent"), /* @__PURE__ */ import_react24.default.createElement(Pill, { s: node.status ?? "running" }), node.executor && /* @__PURE__ */ import_react24.default.createElement(TagChip, { tag: `exec:${node.executor}`, compact: true }), node.model && /* @__PURE__ */ import_react24.default.createElement(TagChip, { tag: node.model, compact: true }), node.condensed && /* @__PURE__ */ import_react24.default.createElement(TagChip, { tag: bi("已压缩", "condensed"), compact: true }), /* @__PURE__ */ import_react24.default.createElement("span", { className: "font-mono text-[11px] text-caption" }, node.child_session_id ?? node.id), /* @__PURE__ */ import_react24.default.createElement("span", { className: "flex-1" }), totalTokens != null && /* @__PURE__ */ import_react24.default.createElement("span", { className: "text-[11px] text-caption" }, `${totalTokens.toLocaleString()} tok`, usage?.cost_usd != null ? ` · $${Number(usage.cost_usd).toFixed(4)}` : ""), isActive && /* @__PURE__ */ import_react24.default.createElement(import_react24.default.Fragment, null, node.status === "paused" ? /* @__PURE__ */ import_react24.default.createElement(
              PrimButton,
              {
                busy: busy === `sub:resume:${node.id}`,
                disabled: busy != null,
                onClick: () => act(
                  `sub:resume:${node.id}`,
                  () => api(`subagents/${encodeURIComponent(node.id)}/resume`, {
                    body: {}
                  })
                )
              },
              t("resume")
            ) : /* @__PURE__ */ import_react24.default.createElement(
              PrimButton,
              {
                busy: busy === `sub:pause:${node.id}`,
                disabled: busy != null,
                onClick: () => act(
                  `sub:pause:${node.id}`,
                  () => api(`subagents/${encodeURIComponent(node.id)}/pause`, {
                    body: {}
                  })
                )
              },
              t("pause")
            ), /* @__PURE__ */ import_react24.default.createElement(
              PrimButton,
              {
                disabled: busy != null,
                onClick: () => setSteeringId(steeringId === node.id ? null : node.id)
              },
              bi("注入引导", "Steer")
            ), /* @__PURE__ */ import_react24.default.createElement(
              PrimButton,
              {
                variant: "danger",
                busy: busy === `sub:cancel:${node.id}`,
                disabled: busy != null,
                onClick: () => act(
                  `sub:cancel:${node.id}`,
                  () => api(`subagents/${encodeURIComponent(node.id)}/cancel`, {
                    body: { reason: "operator_cancelled" }
                  })
                )
              },
              t("cancel")
            ))),
            /* @__PURE__ */ import_react24.default.createElement("div", { className: "text-[11px] text-caption mt-1" }, [
              node.run_id && `run:${node.run_id}`,
              node.task_id && `task:${node.task_id}`,
              node.attempt_id && `attempt:${node.attempt_id}`,
              node.parent_session_id && `parent:${node.parent_session_id}`
            ].filter(Boolean).join(" · ")),
            Array.isArray(node.steering_messages) && node.steering_messages.length > 0 && /* @__PURE__ */ import_react24.default.createElement("div", { className: "text-[11px] text-accent mt-1" }, bi("运行中引导：", "Steering: ") + node.steering_messages.map((m) => m.instruction ?? m).join(" | ")),
            steeringId === node.id && /* @__PURE__ */ import_react24.default.createElement(
              "form",
              {
                onSubmit: async (e) => {
                  e.preventDefault();
                  const text = steerText.trim();
                  if (!text) return;
                  await act(
                    `sub:steer:${node.id}`,
                    () => api(`subagents/${encodeURIComponent(node.id)}/steer`, {
                      body: { instruction: text }
                    })
                  );
                  setSteerText("");
                  setSteeringId(null);
                },
                className: "flex gap-1.5 mt-2"
              },
              /* @__PURE__ */ import_react24.default.createElement(
                "input",
                {
                  "aria-label": bi("运行中引导指令", "Mid-run steering instruction"),
                  className: "laep-input flex-1",
                  value: steerText,
                  onChange: (e) => setSteerText(e.target.value),
                  placeholder: bi(
                    "输入运行中引导指令（如：先收缩 diff 范围并运行 platform_verify）",
                    "Enter mid-run steering instruction (e.g. narrow diff and run platform_verify)"
                  )
                }
              ),
              /* @__PURE__ */ import_react24.default.createElement(PrimButton, { variant: "primary", type: "submit", disabled: busy != null }, bi("发送引导", "Send"))
            ),
            (node.children ?? []).map((child) => /* @__PURE__ */ import_react24.default.createElement(
              SubagentNode,
              {
                key: child.id,
                node: child,
                depth: depth + 1,
                steeringId,
                setSteeringId,
                steerText,
                setSteerText
              }
            ))
          );
        }
        function Observability() {
          const { eventRows, auditRows, cc, subagents, act, busy } = useWorkspace();
          const { bi, t } = useLanguage();
          const { api } = useHost();
          const [steeringId, setSteeringId] = (0, import_react24.useState)(null);
          const [steerText, setSteerText] = (0, import_react24.useState)("");
          const outboxRows = cc?.outbox ?? [];
          const subagentTrees = subagents?.tree ?? subagents?.trees ?? [];
          const subagentSessions = subagents?.sessions ?? [];
          const stuckAlerts = subagents?.alerts ?? [];
          const budgetSnapshots = subagents?.budgets ?? [];
          const [section, setSection] = (0, import_react24.useState)("outbox");
          const sections = [
            ["outbox", bi("投递队列", "Delivery queue")],
            ["events", bi("事件", "Events")],
            ["audit", bi("审计", "Audit")],
            ["subagents", bi("子代理", "Subagents")],
            ["worktrees", bi("工作区", "Workspaces")]
          ];
          return /* @__PURE__ */ import_react24.default.createElement("div", { className: "laep-sheet" }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "laep-segments", role: "group", "aria-label": bi("记录类型", "Record type") }, sections.map(([id, label]) => /* @__PURE__ */ import_react24.default.createElement(
            "button",
            {
              type: "button",
              key: id,
              "aria-pressed": section === id,
              onClick: () => setSection(id)
            },
            label
          ))), section === "subagents" && /* @__PURE__ */ import_react24.default.createElement(
            Section,
            {
              title: bi(
                "Subagent 父子会话树与运行控制",
                "Subagent Session Tree & Mid-Run Controls"
              ),
              count: subagentSessions.length
            },
            subagentTrees.length ? subagentTrees.map((root) => /* @__PURE__ */ import_react24.default.createElement(
              SubagentNode,
              {
                key: root.id,
                node: root,
                steeringId,
                setSteeringId,
                steerText,
                setSteerText
              }
            )) : /* @__PURE__ */ import_react24.default.createElement(EmptyState, null, bi("暂无子代理会话。", "No subagent sessions recorded.")),
            (stuckAlerts.length > 0 || budgetSnapshots.length > 0) && /* @__PURE__ */ import_react24.default.createElement("div", { className: "mt-2.5 pt-2 border-t border-line flex gap-3 flex-wrap text-[11px] text-muted" }, stuckAlerts.length > 0 && /* @__PURE__ */ import_react24.default.createElement("span", { className: "text-warn" }, bi(
              `StuckDetector 告警：${stuckAlerts.length} 条`,
              `StuckDetector alerts: ${stuckAlerts.length}`
            )), budgetSnapshots.length > 0 && /* @__PURE__ */ import_react24.default.createElement("span", null, bi(
              `BudgetGuard 监控作用域：${budgetSnapshots.length} 个`,
              `BudgetGuard active scopes: ${budgetSnapshots.length}`
            )))
          ), section === "events" && /* @__PURE__ */ import_react24.default.createElement(Section, { title: bi("领域事件", "Domain Events"), count: eventRows.length }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "text-meta text-caption mb-2.5" }, t("logsExplain")), /* @__PURE__ */ import_react24.default.createElement(
            Timeline,
            {
              events: eventRows,
              empty: bi("暂无领域事件。", "No domain events yet.")
            }
          )), section === "audit" && /* @__PURE__ */ import_react24.default.createElement(Section, { title: bi("审计日志", "Audit Log"), count: auditRows.length }, /* @__PURE__ */ import_react24.default.createElement("div", { className: "text-meta text-caption mb-2.5" }, t("auditExplain")), auditRows.length ? auditRows.map((entry) => /* @__PURE__ */ import_react24.default.createElement(AuditRow, { key: entry.id, entry })) : /* @__PURE__ */ import_react24.default.createElement(EmptyState, null, bi("暂无审计记录。", "No audit records yet."))), section === "outbox" && /* @__PURE__ */ import_react24.default.createElement(
            Section,
            {
              title: bi("发件箱", "Outbox"),
              count: outboxRows.length,
              extra: /* @__PURE__ */ import_react24.default.createElement(
                PrimButton,
                {
                  variant: "text",
                  busy: busy === "outbox:drain",
                  disabled: busy != null,
                  onClick: () => act(
                    "outbox:drain",
                    () => api("outbox/drain", { body: { limit: 100 } })
                  )
                },
                bi("立即处理事件队列", "Process event queue now")
              )
            },
            /* @__PURE__ */ import_react24.default.createElement("div", { className: "text-meta text-caption mb-2" }, bi(
              `待处理 ${cc?.counts?.pending_outbox ?? 0} 条`,
              `${cc?.counts?.pending_outbox ?? 0} pending`
            )),
            outboxRows.length ? outboxRows.map((x) => /* @__PURE__ */ import_react24.default.createElement(
              "div",
              {
                key: x.id,
                className: "border-t border-line py-2 flex gap-2 items-center flex-wrap"
              },
              /* @__PURE__ */ import_react24.default.createElement("b", { className: "text-meta font-semibold" }, x.kind),
              /* @__PURE__ */ import_react24.default.createElement(Pill, { s: x.status }),
              /* @__PURE__ */ import_react24.default.createElement("span", { className: "text-meta text-caption [overflow-wrap:anywhere]" }, x.last_error ?? x.id),
              /* @__PURE__ */ import_react24.default.createElement("span", { className: "flex-1" }),
              x.status === "dead" && /* @__PURE__ */ import_react24.default.createElement(
                PrimButton,
                {
                  onClick: () => act(
                    "outbox:retry:" + x.id,
                    () => api(`outbox/${x.id}/retry`, { body: {} })
                  )
                },
                t("retry")
              )
            )) : /* @__PURE__ */ import_react24.default.createElement(EmptyState, null, bi("Outbox 队列为空。", "Outbox queue is empty."))
          ), section === "worktrees" && /* @__PURE__ */ import_react24.default.createElement(WorktreeAudit, null));
        }

        // client-src/workflows.jsx
        var import_react26 = __toESM(require("react"), 1);

        // client-src/agent-catalog.jsx
        var import_react25 = __toESM(require("react"), 1);
        function ExecutorsTab({ executors, narrow }) {
          const { bi } = useLanguage();
          return /* @__PURE__ */ import_react25.default.createElement(
            Section,
            {
              title: bi("执行器目录 (Executors)", "Agent Executors"),
              count: executors.length,
              extra: /* @__PURE__ */ import_react25.default.createElement("span", { className: "text-[11px] text-caption" }, bi(
                "默认启用 DSH 执行器；其余执行器为可插拔待命适配器",
                "DSH is active by default; additional executors are pluggable standby adapters"
              ))
            },
            executors.length ? /* @__PURE__ */ import_react25.default.createElement(
              "div",
              {
                className: `grid gap-2.5 ${narrow ? "grid-cols-1" : "grid-cols-3"}`
              },
              executors.map((ex) => /* @__PURE__ */ import_react25.default.createElement(
                "div",
                {
                  key: ex.id,
                  className: `flex flex-col gap-1.5 rounded-inner p-3 bg-inset border ${ex.status === "active" ? "border-accent" : "border-line"}`
                },
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex items-center gap-2" }, /* @__PURE__ */ import_react25.default.createElement("b", { className: "text-[13px]" }, ex.name ?? ex.id), /* @__PURE__ */ import_react25.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react25.default.createElement(
                  Pill,
                  {
                    s: ex.status === "active" ? "succeeded" : "paused",
                    label: ex.status === "active" ? bi("已启用", "Active") : bi("待命", "Standby")
                  }
                )),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "font-mono text-[11px] text-caption" }, ex.id),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[12px] text-muted" }, ex.description ?? bi("统一 AgentExecutor 适配实现", "Unified AgentExecutor adapter")),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex gap-1.5 flex-wrap mt-0.5" }, ex.capabilities && Object.entries(ex.capabilities).filter(([, enabled]) => Boolean(enabled)).map(([cap]) => /* @__PURE__ */ import_react25.default.createElement(TagChip, { key: cap, tag: cap, compact: true })))
              ))
            ) : /* @__PURE__ */ import_react25.default.createElement(EmptyState, null, bi("暂无已注册执行器。", "No registered executors."))
          );
        }
        function SkillsTab({ skills, narrow }) {
          const { bi } = useLanguage();
          return /* @__PURE__ */ import_react25.default.createElement(
            Section,
            {
              title: bi("技能库 (.agents/skills/)", "Skills Registry (.agents/skills/)"),
              count: skills.length,
              extra: /* @__PURE__ */ import_react25.default.createElement("span", { className: "text-[11px] text-caption" }, bi(
                "自动发现仓库与用户级 SKILL.md，按角色/路径/关键词动态注入提示词",
                "Auto-discovered SKILL.md modules injected by role, path, and keyword triggers"
              ))
            },
            skills.length ? /* @__PURE__ */ import_react25.default.createElement(
              "div",
              {
                className: `grid gap-2.5 ${narrow ? "grid-cols-1" : "grid-cols-2"}`
              },
              skills.map((skill) => /* @__PURE__ */ import_react25.default.createElement(
                "details",
                {
                  key: skill.name,
                  className: "border border-line bg-inset rounded-inner p-2.5"
                },
                /* @__PURE__ */ import_react25.default.createElement("summary", { className: "cursor-pointer flex items-center gap-2 flex-wrap" }, /* @__PURE__ */ import_react25.default.createElement("b", { className: "text-[12px]" }, skill.name), skill.pack && /* @__PURE__ */ import_react25.default.createElement(TagChip, { tag: `pack:${skill.pack}`, compact: true }), /* @__PURE__ */ import_react25.default.createElement("span", { className: "font-mono text-[11px] text-caption ms-auto" }, skill.source ?? "repo")),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[12px] text-muted mt-1.5" }, skill.description || bi("无描述", "No description")),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex gap-1.5 flex-wrap mt-1.5" }, (skill.roles ?? []).map((role) => /* @__PURE__ */ import_react25.default.createElement(TagChip, { key: `r:${role}`, tag: `role:${role}`, compact: true })), (skill.keywords ?? []).map((kw) => /* @__PURE__ */ import_react25.default.createElement(TagChip, { key: `k:${kw}`, tag: `#${kw}`, compact: true })), (skill.paths ?? []).map((p) => /* @__PURE__ */ import_react25.default.createElement(TagChip, { key: `p:${p}`, tag: `path:${p}`, compact: true }))),
                (skill.source_path ?? skill.path) && /* @__PURE__ */ import_react25.default.createElement("div", { className: "font-mono text-[11px] text-caption mt-1.5" }, skill.source_path ?? skill.path),
                (skill.content ?? skill.body) && /* @__PURE__ */ import_react25.default.createElement(
                  Evidence,
                  {
                    label: bi("Skill 指令正文", "Skill instructions"),
                    value: skill.content ?? skill.body
                  }
                )
              ))
            ) : /* @__PURE__ */ import_react25.default.createElement(EmptyState, null, bi(
              "未发现 SKILL.md。可在 .agents/skills/<name>/SKILL.md 添加仓库技能。",
              "No SKILL.md discovered. Add skills under .agents/skills/<name>/SKILL.md."
            ))
          );
        }
        function AgentCatalog() {
          const {
            sessions,
            openSession,
            roles,
            executors,
            skills,
            narrow,
            laepTemplate,
            promptFiles
          } = useWorkspace();
          const { bi, fmtTime: fmtTime2, t } = useLanguage();
          const [subTab, setSubTab] = (0, import_react25.useState)("roles");
          const [selectedRole, setSelectedRole] = (0, import_react25.useState)(null);
          const roleExecutions = (role, source) => sessions.filter((row) => row.source === source && row.role === role).slice(0, 5).map((row) => /* @__PURE__ */ import_react25.default.createElement("div", { key: row.id, className: "mt-[7px]" }, /* @__PURE__ */ import_react25.default.createElement(PrimButton, { onClick: () => openSession(row, "workflows") }, bi("查看实际提示词", "Open rendered prompt") + (row.task_title ? " · " + row.task_title : "")), /* @__PURE__ */ import_react25.default.createElement("span", { className: "text-[12px] text-caption ml-2" }, fmtTime2(row.started_at))));
          const tabs = [
            ["roles", bi(`角色与 Subagents (${roles.length})`, `Roles & Subagents (${roles.length})`)],
            ["executors", bi(`执行器 (${executors.length})`, `Executors (${executors.length})`)],
            ["skills", bi(`技能库 (${skills.length})`, `Skills (${skills.length})`)]
          ];
          return /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex flex-col gap-4" }, /* @__PURE__ */ import_react25.default.createElement(
            TabBar,
            {
              tabs,
              active: subTab,
              onChange: setSubTab,
              label: bi("Agent 与能力目录", "Agent & capability catalog")
            }
          ), subTab === "executors" && /* @__PURE__ */ import_react25.default.createElement(ExecutorsTab, { executors, narrow }), subTab === "skills" && /* @__PURE__ */ import_react25.default.createElement(SkillsTab, { skills, narrow }), subTab === "roles" && /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex flex-col gap-5" }, /* @__PURE__ */ import_react25.default.createElement(
            Section,
            {
              title: bi("Agent 角色与 Subagent 预设", "Agent roles & Subagent presets"),
              count: roles.length,
              extra: /* @__PURE__ */ import_react25.default.createElement("span", { className: "text-[11px] text-caption" }, bi(
                "选择角色查看职责、工具策略与领域包归属",
                "Select a role to inspect its mission, tool scope, and domain pack"
              ))
            },
            /* @__PURE__ */ import_react25.default.createElement(
              "div",
              {
                className: `grid gap-2 ${narrow ? "grid-cols-1" : "grid-cols-2"}`
              },
              roles.map((role) => /* @__PURE__ */ import_react25.default.createElement(
                "button",
                {
                  key: `${role.pack_id ?? "default"}:${role.id}`,
                  type: "button",
                  onClick: () => setSelectedRole(role),
                  "aria-pressed": selectedRole?.id === role.id,
                  className: `text-left cursor-pointer rounded-inner p-2.5 text-ink border ${selectedRole?.id === role.id ? "bg-paper border-accent" : "bg-inset border-line"}`
                },
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex items-center gap-1.5" }, /* @__PURE__ */ import_react25.default.createElement("b", { className: "text-[12px]" }, role.name), role.pack_id && /* @__PURE__ */ import_react25.default.createElement(TagChip, { tag: role.pack_id, compact: true })),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "font-mono text-[11px] text-caption mt-[3px]" }, role.id),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[12px] text-muted mt-[5px]" }, role.mission),
                /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[11px] text-caption mt-[5px]" }, `${role.tools?.length ?? 0} ${bi("项工具权限", "tool permissions")} · ${role.prompt_file || bi("动态组装提示词", "dynamic prompt")}`)
              ))
            )
          ), selectedRole && /* @__PURE__ */ import_react25.default.createElement(Section, { title: `${selectedRole.name} · ${bi("角色定义", "Role details")}` }, /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[12px] text-caption mb-2" }, bi(
            "目录描述职责与工具范围；实际执行提示词按角色、Pack 与触发 Skills 动态组装。",
            "Catalog describes responsibilities and tool scope; runtime prompts assemble agent profile, pack context, and triggered skills."
          )), /* @__PURE__ */ import_react25.default.createElement("div", { className: "flex gap-4 flex-wrap text-[12px]" }, /* @__PURE__ */ import_react25.default.createElement("span", null, `${t("tools")}: ${(selectedRole.tools ?? []).join(", ")}`), /* @__PURE__ */ import_react25.default.createElement("span", { className: "text-err" }, `${t("forbidden")}: ${(selectedRole.forbidden ?? []).join(", ") || "—"}`)), /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[12px] text-muted mt-2" }, selectedRole.mission), /* @__PURE__ */ import_react25.default.createElement(
            Evidence,
            {
              label: bi("LAEP 提示词模板", "LAEP prompt template"),
              value: laepTemplate?.content
            }
          ), roleExecutions(selectedRole.id, "laep")), /* @__PURE__ */ import_react25.default.createElement(
            Section,
            {
              title: bi("Agent 提示词", "Agent prompts"),
              count: promptFiles.length
            },
            /* @__PURE__ */ import_react25.default.createElement("div", { className: "text-[12px] text-caption mb-2" }, bi(
              "这些 Markdown 模板由可复用的 Agent 配置加载。",
              "These Markdown templates are used by reusable agent profiles."
            )),
            promptFiles.map((prompt) => /* @__PURE__ */ import_react25.default.createElement(
              "details",
              {
                key: prompt.id,
                className: "border-t border-line py-2"
              },
              /* @__PURE__ */ import_react25.default.createElement("summary", { className: "cursor-pointer text-[12px] font-semibold" }, `${prompt.id} · ${prompt.file}`),
              /* @__PURE__ */ import_react25.default.createElement(
                Evidence,
                {
                  label: bi("模板源码", "Template source"),
                  value: prompt.content,
                  open: true
                }
              ),
              roleExecutions(prompt.id, "laep")
            ))
          )));
        }

        // client-src/workflows.jsx
        function Workflows() {
          const { wfs, busy, act } = useWorkspace();
          const { bi } = useLanguage();
          const { api } = useHost();
          const [tab, setTab] = (0, import_react26.useState)("definitions");
          const [workflowJson, setWorkflowJson] = (0, import_react26.useState)("");
          const [editorOpen, setEditorOpen] = (0, import_react26.useState)(false);
          const example = {
            id: "repo.custom-workflow",
            pack_id: "generic",
            version: wfs.filter((x) => x.id === "repo.custom-workflow").reduce((m, x) => Math.max(m, x.version), 0) + 1,
            name: "Custom Engineering Workflow",
            description: "General-purpose custom DAG workflow",
            tasks: [
              {
                id: "triage",
                type: "analysis",
                title: "Analyze Issue",
                role: "tech_lead",
                executor: "dsh",
                model_route: "fast",
                depends_on: [],
                acceptance: ["Root cause and impacted files identified"]
              },
              {
                id: "implement",
                type: "implementation",
                title: "Implement & Verify",
                role: "software_engineer",
                executor: "dsh",
                model_route: "strong",
                verifier_profile: "node-npm",
                depends_on: ["triage"],
                acceptance: ["Scoped patch with passing verification gate"]
              },
              {
                id: "review",
                type: "human_checkpoint",
                title: "Maintainer Review",
                role: "maintainer",
                depends_on: ["implement"],
                acceptance: ["Maintainer approval recorded"]
              }
            ]
          };
          const tabs = [
            ["definitions", bi("工作流定义", "Workflow definitions")],
            ["agents", bi("执行器、角色与 Skills", "Executors, Agents & Skills")]
          ];
          return /* @__PURE__ */ import_react26.default.createElement("div", { className: "laep-detail-stack" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "laep-sheet" }, /* @__PURE__ */ import_react26.default.createElement("div", { className: "mb-4" }, /* @__PURE__ */ import_react26.default.createElement(
            TabBar,
            {
              tabs,
              active: tab,
              onChange: setTab,
              label: bi("自动化配置分区", "Automation configuration")
            }
          )), tab === "agents" ? /* @__PURE__ */ import_react26.default.createElement(AgentCatalog, null) : /* @__PURE__ */ import_react26.default.createElement("div", { className: "flex flex-col gap-4" }, /* @__PURE__ */ import_react26.default.createElement(
            Section,
            {
              title: bi("可用工作流", "Available workflows"),
              count: wfs.length,
              extra: /* @__PURE__ */ import_react26.default.createElement(
                PrimButton,
                {
                  onClick: () => {
                    setWorkflowJson(JSON.stringify(example, null, 2));
                    setEditorOpen(true);
                  }
                },
                bi("新建工作流", "New workflow")
              )
            },
            wfs.length ? wfs.map((w) => /* @__PURE__ */ import_react26.default.createElement(
              "div",
              {
                key: `${w.id}@${w.version}`,
                className: "border-t border-line py-2"
              },
              /* @__PURE__ */ import_react26.default.createElement("div", { className: "flex gap-2 items-center flex-wrap" }, /* @__PURE__ */ import_react26.default.createElement("b", { className: "text-[13px]" }, w.name), /* @__PURE__ */ import_react26.default.createElement("span", { className: "font-mono text-[11px] text-caption" }, `${w.id}@v${w.version}`), w.pack_id && /* @__PURE__ */ import_react26.default.createElement(TagChip, { tag: `pack:${w.pack_id}`, compact: true }), w.verifier_profile && /* @__PURE__ */ import_react26.default.createElement(
                TagChip,
                {
                  tag: `verifier:${w.verifier_profile}`,
                  compact: true
                }
              ), /* @__PURE__ */ import_react26.default.createElement("span", { className: "flex-1" }), /* @__PURE__ */ import_react26.default.createElement(
                PrimButton,
                {
                  onClick: () => {
                    setWorkflowJson(
                      JSON.stringify(
                        { ...w, version: w.version + 1 },
                        null,
                        2
                      )
                    );
                    setEditorOpen(true);
                  }
                },
                bi("创建下一版本", "Fork next version")
              )),
              /* @__PURE__ */ import_react26.default.createElement("div", { className: "text-[11px] text-muted mt-1" }, w.description),
              /* @__PURE__ */ import_react26.default.createElement("details", { className: "laep-disclosure" }, /* @__PURE__ */ import_react26.default.createElement("summary", null, bi("步骤与配置", "Steps & configuration"), " (", w.tasks?.length ?? 0, ")"), /* @__PURE__ */ import_react26.default.createElement(WorkflowGraph, { workflow: w }), /* @__PURE__ */ import_react26.default.createElement("div", { className: "grid gap-[7px] mt-2 grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))]" }, (w.tasks ?? []).map((task) => /* @__PURE__ */ import_react26.default.createElement(
                "details",
                {
                  key: task.id,
                  className: "border border-line rounded-inner px-2.5 py-2"
                },
                /* @__PURE__ */ import_react26.default.createElement("summary", { className: "cursor-pointer text-[12px] font-semibold" }, task.title || task.id),
                /* @__PURE__ */ import_react26.default.createElement("div", { className: "text-[11px] text-caption mt-1.5" }, [
                  task.role,
                  task.executor && `exec:${task.executor}`,
                  task.model_route && `model:${task.model_route}`,
                  task.verifier_profile && `verify:${task.verifier_profile}`,
                  task.tool_policy
                ].filter(Boolean).join(" · ") || task.type),
                Array.isArray(task.subagents) && task.subagents.length > 0 && /* @__PURE__ */ import_react26.default.createElement("div", { className: "flex gap-1 flex-wrap mt-[5px]" }, task.subagents.map((sub, i) => /* @__PURE__ */ import_react26.default.createElement(
                  TagChip,
                  {
                    key: i,
                    tag: `subagent:${sub.role ?? sub.id ?? i}`,
                    compact: true
                  }
                ))),
                (task.acceptance ?? []).length ? /* @__PURE__ */ import_react26.default.createElement(
                  "ul",
                  {
                    className: "text-[11px] text-muted pl-[18px] my-1.5"
                  },
                  task.acceptance.map(
                    (criterion, index) => /* @__PURE__ */ import_react26.default.createElement("li", { key: index }, criterion)
                  )
                ) : /* @__PURE__ */ import_react26.default.createElement("div", { className: "text-[11px] text-caption mt-[5px]" }, bi(
                  "未声明验收标准",
                  "No acceptance criteria declared"
                ))
              ))))
            )) : /* @__PURE__ */ import_react26.default.createElement(EmptyState, null, bi("还没有工作流定义。", "No workflow definitions yet."))
          ), /* @__PURE__ */ import_react26.default.createElement(
            "details",
            {
              open: editorOpen,
              onToggle: (e) => setEditorOpen(e.currentTarget.open),
              className: "border border-line rounded-inner bg-inset px-3 py-2.5"
            },
            /* @__PURE__ */ import_react26.default.createElement("summary", { className: "cursor-pointer text-[13px] font-semibold" }, bi("编辑工作流定义", "Edit workflow definition")),
            /* @__PURE__ */ import_react26.default.createElement("p", { className: "text-[12px] text-caption my-2" }, bi(
              "定义使用 JSON 表达；保存时会校验依赖和版本。创建下一版本会先载入所选定义。",
              "Definitions use JSON. Dependencies and version are validated on publish. Creating a new version loads the selected definition."
            )),
            /* @__PURE__ */ import_react26.default.createElement(
              "textarea",
              {
                value: workflowJson,
                onChange: (e) => setWorkflowJson(e.target.value),
                rows: 16,
                "aria-label": bi("Workflow JSON 定义", "Workflow JSON definition"),
                className: "laep-input font-mono text-[12px]"
              }
            ),
            /* @__PURE__ */ import_react26.default.createElement("div", { className: "flex justify-end mt-2" }, /* @__PURE__ */ import_react26.default.createElement(
              PrimButton,
              {
                variant: "primary",
                disabled: busy != null || !workflowJson,
                onClick: () => act("workflow:publish", async () => {
                  const d = JSON.parse(workflowJson);
                  const r = await api("workflows", { body: d });
                  setWorkflowJson("");
                  return {
                    summary: bi(
                      `已发布 ${r.id}@v${r.version}`,
                      `Published ${r.id}@v${r.version}`
                    )
                  };
                })
              },
              bi("校验并发布", "Validate and publish")
            ))
          ))));
        }

        // client-src/navigation.jsx
        var import_react27 = __toESM(require("react"), 1);
        var GROUPS = [
          { id: "dash", label: ["待办", "Inbox"], views: ["dash"] },
          { id: "issues", label: ["研发交付", "Delivery"], views: ["issues", "runs", "review"] },
          {
            id: "automations",
            label: ["平台管理", "Manage"],
            views: ["automations", "schedules", "workflows", "operations", "knowledge", "settings"]
          }
        ];
        var OPERATIONS = ["sessions", "logs", "analytics"];
        var VIEW_NAMES = {
          dash: ["待办工作台", "Work inbox"],
          issues: ["工单", "Work items"],
          runs: ["运行", "Runs"],
          review: ["待审查", "Review queue"],
          automations: ["自动化", "Automations"],
          schedules: ["既有调度", "Existing schedules"],
          workflows: ["工作流", "Workflows"],
          operations: ["运行记录", "Activity"],
          knowledge: ["知识库", "Knowledge"],
          settings: ["设置", "Settings"],
          sessions: ["会话", "Sessions"],
          logs: ["事件与审计", "Events & audit"],
          analytics: ["统计", "Analytics"]
        };
        function useWorkspaceNavigation() {
          const { view, setView } = useWorkspace();
          const { bi } = useLanguage();
          const current = OPERATIONS.includes(view) ? "operations" : view;
          const group = GROUPS.find(({ views }) => views.includes(current)) ?? GROUPS[0];
          return {
            current,
            group,
            name: (id) => bi(...VIEW_NAMES[id]),
            navigate(id) {
              setView(id === "operations" ? "sessions" : id);
            }
          };
        }
        function WorkspaceNav() {
          const { group, navigate } = useWorkspaceNavigation();
          const { bi } = useLanguage();
          return /* @__PURE__ */ import_react27.default.createElement("nav", { className: "laep-primary-nav", "aria-label": bi("工作台主导航", "Workbench navigation") }, GROUPS.map(({ id, label }) => /* @__PURE__ */ import_react27.default.createElement(
            "button",
            {
              key: id,
              type: "button",
              "aria-current": group.id === id ? "page" : void 0,
              onClick: () => navigate(id)
            },
            bi(...label)
          )));
        }
        function WorkspaceSections() {
          const { current, group, navigate, name } = useWorkspaceNavigation();
          const { bi } = useLanguage();
          if (group.views.length < 2) return null;
          return /* @__PURE__ */ import_react27.default.createElement(
            "nav",
            {
              className: "flex flex-wrap gap-x-[18px] gap-y-1 -mt-1 mb-[18px] border-b border-line",
              "aria-label": bi(...group.label)
            },
            group.views.map((id) => /* @__PURE__ */ import_react27.default.createElement(
              "button",
              {
                key: id,
                type: "button",
                "aria-current": current === id ? "page" : void 0,
                onClick: () => navigate(id),
                className: "border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap pt-2 px-[2px] pb-[9px] -mb-px border-b-2 rounded-none text-muted font-medium transition-[color,border-color] duration-[120ms] hover:text-ink aria-[current]:text-ink aria-[current]:border-accent aria-[current]:font-semibold"
              },
              name(id)
            ))
          );
        }
        function OperationsNav() {
          const { view, setView } = useWorkspace();
          const { name } = useWorkspaceNavigation();
          return /* @__PURE__ */ import_react27.default.createElement(
            "nav",
            {
              className: "inline-flex items-center flex-wrap gap-0.5 p-[3px] mb-3.5 bg-inset border border-line rounded-lg max-w-full",
              "aria-label": name("operations")
            },
            OPERATIONS.map((id) => /* @__PURE__ */ import_react27.default.createElement(
              "button",
              {
                key: id,
                type: "button",
                "aria-current": view === id ? "page" : void 0,
                onClick: () => setView(id),
                className: "border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap py-[5px] px-2.5 text-muted rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-[120ms] hover:text-ink aria-[current]:bg-paper aria-[current]:text-ink aria-[current]:font-semibold aria-[current]:shadow-[var(--wb-shadow-seg)]"
              },
              name(id)
            ))
          );
        }

        // client-src/tailwind-styles.jsx
        var import_react28 = __toESM(require("react"), 1);

        // client-src/styles/generated.css
        var generated_default = "*,:after,:before{--tw-border-spacing-x:0;--tw-border-spacing-y:0;--tw-translate-x:0;--tw-translate-y:0;--tw-rotate:0;--tw-skew-x:0;--tw-skew-y:0;--tw-scale-x:1;--tw-scale-y:1;--tw-pan-x: ;--tw-pan-y: ;--tw-pinch-zoom: ;--tw-scroll-snap-strictness:proximity;--tw-gradient-from-position: ;--tw-gradient-via-position: ;--tw-gradient-to-position: ;--tw-ordinal: ;--tw-slashed-zero: ;--tw-numeric-figure: ;--tw-numeric-spacing: ;--tw-numeric-fraction: ;--tw-ring-inset: ;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;--tw-ring-color:rgba(59,130,246,.5);--tw-ring-offset-shadow:0 0 #0000;--tw-ring-shadow:0 0 #0000;--tw-shadow:0 0 #0000;--tw-shadow-colored:0 0 #0000;--tw-blur: ;--tw-brightness: ;--tw-contrast: ;--tw-grayscale: ;--tw-hue-rotate: ;--tw-invert: ;--tw-saturate: ;--tw-sepia: ;--tw-drop-shadow: ;--tw-backdrop-blur: ;--tw-backdrop-brightness: ;--tw-backdrop-contrast: ;--tw-backdrop-grayscale: ;--tw-backdrop-hue-rotate: ;--tw-backdrop-invert: ;--tw-backdrop-opacity: ;--tw-backdrop-saturate: ;--tw-backdrop-sepia: ;--tw-contain-size: ;--tw-contain-layout: ;--tw-contain-paint: ;--tw-contain-style: }::backdrop{--tw-border-spacing-x:0;--tw-border-spacing-y:0;--tw-translate-x:0;--tw-translate-y:0;--tw-rotate:0;--tw-skew-x:0;--tw-skew-y:0;--tw-scale-x:1;--tw-scale-y:1;--tw-pan-x: ;--tw-pan-y: ;--tw-pinch-zoom: ;--tw-scroll-snap-strictness:proximity;--tw-gradient-from-position: ;--tw-gradient-via-position: ;--tw-gradient-to-position: ;--tw-ordinal: ;--tw-slashed-zero: ;--tw-numeric-figure: ;--tw-numeric-spacing: ;--tw-numeric-fraction: ;--tw-ring-inset: ;--tw-ring-offset-width:0px;--tw-ring-offset-color:#fff;--tw-ring-color:rgba(59,130,246,.5);--tw-ring-offset-shadow:0 0 #0000;--tw-ring-shadow:0 0 #0000;--tw-shadow:0 0 #0000;--tw-shadow-colored:0 0 #0000;--tw-blur: ;--tw-brightness: ;--tw-contrast: ;--tw-grayscale: ;--tw-hue-rotate: ;--tw-invert: ;--tw-saturate: ;--tw-sepia: ;--tw-drop-shadow: ;--tw-backdrop-blur: ;--tw-backdrop-brightness: ;--tw-backdrop-contrast: ;--tw-backdrop-grayscale: ;--tw-backdrop-hue-rotate: ;--tw-backdrop-invert: ;--tw-backdrop-opacity: ;--tw-backdrop-saturate: ;--tw-backdrop-sepia: ;--tw-contain-size: ;--tw-contain-layout: ;--tw-contain-paint: ;--tw-contain-style: }body{--laep-fg3:color-mix(in srgb,var(--dsw-alias-label-tertiary) 72%,var(--dsw-alias-label-primary));--laep-link:color-mix(in srgb,var(--dsw-alias-link) 80%,var(--dsw-alias-label-primary));--laep-accent:color-mix(in srgb,var(--dsw-alias-state-business-primary) 75%,var(--dsw-alias-label-primary));--laep-ok:color-mix(in srgb,var(--dsw-alias-state-success-primary) 60%,var(--dsw-alias-label-primary));--laep-warn:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 55%,var(--dsw-alias-label-primary));--laep-err:color-mix(in srgb,var(--dsw-alias-state-error-primary) 70%,var(--dsw-alias-label-primary));--laep-idle:var(--dsw-alias-label-secondary);--laep-placeholder:color-mix(in srgb,var(--dsw-alias-label-tertiary) 72%,var(--dsw-alias-label-primary))}body[data-ds-dark-theme]{--laep-fg3:var(--dsw-alias-label-tertiary);--laep-link:var(--dsw-alias-link);--laep-accent:var(--dsw-alias-state-business-primary);--laep-ok:var(--dsw-alias-state-success-primary);--laep-warn:var(--dsw-alias-state-warn-primary);--laep-err:var(--dsw-alias-state-error-primary);--laep-idle:var(--dsw-alias-label-tertiary);--laep-placeholder:var(--dsw-alias-label-secondary)}.laep-panel input::-moz-placeholder{color:var(--laep-placeholder,var(--dsw-alias-label-tertiary,#7a818c));opacity:1}.laep-panel input::placeholder{color:var(--laep-placeholder,var(--dsw-alias-label-tertiary,#7a818c));opacity:1}.laep-create-dialog :is(button,summary,a,input,textarea,select):focus-visible,.laep-workbench :is(button,summary,a,input,textarea,select):focus-visible{outline:2px solid var(--wb-accent);outline-offset:2px}.laep-workbench *,.laep-workbench :after,.laep-workbench :before{box-sizing:border-box}.laep-workbench button,.laep-workbench select,.laep-workbench summary{touch-action:manipulation}@media (prefers-reduced-motion:reduce){.laep-create-dialog *,.laep-workbench *{transition:none!important;animation:none!important}}.laep-workbench{--wb-bg:#f5f7fa;--wb-paper:#fff;--wb-inset:#eef2f6;--wb-ink:var(--dsw-alias-label-primary,#172133);--wb-muted:var(--dsw-alias-label-secondary,#556277);--wb-line:color-mix(in srgb,var(--wb-ink) 11%,transparent);--wb-line-strong:color-mix(in srgb,var(--wb-ink) 18%,transparent);--wb-hover:color-mix(in srgb,var(--wb-ink) 5%,transparent);--wb-skeleton:color-mix(in srgb,var(--wb-ink) 8%,transparent);--wb-accent:var(--dsw-alias-state-business-primary,#2c5cc5);--wb-accent-bg:color-mix(in srgb,var(--wb-accent) 11%,var(--wb-paper));--wb-attention:#9a580d;--wb-attention-bg:color-mix(in srgb,var(--wb-attention) 11%,var(--wb-paper));--wb-error:#b33434;--wb-error-bg:color-mix(in srgb,var(--wb-error) 10%,var(--wb-paper));--wb-ok:#15734e;--wb-ok-bg:color-mix(in srgb,var(--wb-ok) 11%,var(--wb-paper));--wb-shadow-card:0 1px 2px rgba(15,23,42,.04);--wb-shadow-popover:0 8px 24px rgba(15,23,42,.12),0 1px 3px rgba(15,23,42,.06);--wb-shadow-seg:0 1px 2px rgba(15,23,42,.08);--wb-space:clamp(16px,2.7vw,36px);display:flex;flex-direction:column;container-type:inline-size;position:relative;height:100%;min-width:0;color:var(--wb-ink);background:var(--wb-bg);font:13px/1.55 -apple-system,BlinkMacSystemFont,PingFang SC,Segoe UI,sans-serif}body[data-ds-dark-theme] .laep-workbench{--wb-bg:#16181e;--wb-paper:#1e2129;--wb-inset:#171a21;--wb-ink:var(--dsw-alias-label-primary,#edf0f6);--wb-muted:var(--dsw-alias-label-secondary,#9da7b8);--wb-line:color-mix(in srgb,var(--wb-ink) 10%,transparent);--wb-line-strong:color-mix(in srgb,var(--wb-ink) 18%,transparent);--wb-hover:color-mix(in srgb,var(--wb-ink) 6%,transparent);--wb-skeleton:color-mix(in srgb,var(--wb-ink) 9%,transparent);--wb-accent:var(--dsw-alias-state-business-primary,#7aa2ff);--wb-accent-bg:color-mix(in srgb,var(--wb-accent) 16%,var(--wb-paper));--wb-attention:#f0b963;--wb-attention-bg:color-mix(in srgb,var(--wb-attention) 13%,var(--wb-paper));--wb-error:#f28482;--wb-error-bg:color-mix(in srgb,var(--wb-error) 13%,var(--wb-paper));--wb-ok:#5cc995;--wb-ok-bg:color-mix(in srgb,var(--wb-ok) 13%,var(--wb-paper));--wb-shadow-card:0 1px 2px rgba(0,0,0,.24);--wb-shadow-popover:0 12px 32px rgba(0,0,0,.48),0 0 0 1px var(--wb-line-strong);--wb-shadow-seg:0 1px 2px rgba(0,0,0,.34)}.laep-create-dialog{--wb-ink:var(--dsw-alias-label-primary,#172133);--wb-paper:var(--dsw-alias-bg-layer-2,#fff);--wb-inset:#f2f4f8;--wb-muted:var(--dsw-alias-label-secondary,#556277);--wb-line:color-mix(in srgb,var(--wb-ink) 12%,transparent);--wb-line-strong:color-mix(in srgb,var(--wb-ink) 20%,transparent);--wb-accent:var(--dsw-alias-state-business-primary,#2c5cc5);--wb-error:#b33434;font:13px/1.55 -apple-system,BlinkMacSystemFont,PingFang SC,Segoe UI,sans-serif;color:var(--wb-ink);background:var(--wb-paper);border:1px solid var(--wb-line-strong);border-radius:13px;box-shadow:0 20px 56px rgba(10,16,28,.28);box-sizing:border-box;width:min(560px,calc(100vw - 24px));max-height:90dvh;padding:0;overflow:hidden}body[data-ds-dark-theme] .laep-create-dialog{--wb-ink:var(--dsw-alias-label-primary,#edf0f6);--wb-paper:var(--dsw-alias-bg-layer-2,#1e2129);--wb-inset:#16181e;--wb-muted:var(--dsw-alias-label-secondary,#9da7b8);--wb-line:color-mix(in srgb,var(--wb-ink) 11%,transparent);--wb-line-strong:color-mix(in srgb,var(--wb-ink) 20%,transparent);--wb-accent:var(--dsw-alias-state-business-primary,#7aa2ff);--wb-error:#f28482;box-shadow:0 24px 64px rgba(0,0,0,.62)}.laep-create-dialog *,.laep-create-dialog :after,.laep-create-dialog :before{box-sizing:border-box}.laep-create-dialog::backdrop{background:rgba(8,12,22,.56);-webkit-backdrop-filter:blur(2px);backdrop-filter:blur(2px)}.laep-focus:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary,#6f9dff);outline-offset:2px;border-radius:4px}.laep-hover{transition:background-color .12s ease-out,border-color .12s ease-out}.laep-hover:hover{background-color:var(--dsw-alias-interactive-bg-hover,hsla(0,0%,50%,.12))}.laep-hover:active{background-color:var(--dsw-alias-interactive-bg-active,hsla(0,0%,50%,.2))}.laep-pulse{animation:laep-pulse 1.4s ease-in-out infinite}@keyframes laep-pulse{0%,to{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.82)}}.laep-input{box-sizing:border-box;width:100%;border-radius:7px;border-width:1px;border-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)));background-color:var(--wb-paper,var(--dsw-alias-bg-module-platform,#fff));padding:.375rem .625rem;color:var(--wb-ink,var(--dsw-alias-label-primary,#192437));line-height:1.45;box-shadow:none;transition:border-color .12s ease-out,background-color .12s ease-out}.laep-input:focus{border-color:var(--wb-accent)}.laep-select{box-sizing:border-box;max-width:100%;border-radius:7px;border-width:1px;border-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)));background-color:var(--wb-paper,var(--dsw-alias-bg-module-platform,#fff));color:var(--wb-ink,var(--dsw-alias-label-primary,#192437));font:inherit;font-size:13px;line-height:1.45;padding:5px 9px;transition:border-color .12s ease-out,background-color .12s ease-out}.laep-select:hover{border-color:color-mix(in srgb,var(--wb-ink) 28%,transparent)}.laep-select:focus-visible{border-color:var(--wb-accent)}.laep-btn{display:inline-flex;cursor:pointer;align-items:center;justify-content:center;border-radius:7px;border-width:1px;font:inherit;font-size:12px;padding:5px 12px;transition:background-color .12s ease-out,border-color .12s ease-out,color .12s ease-out}.laep-btn-primary{border-color:transparent;background-color:var(--dsw-alias-button-info-fill,#315cc9);font-weight:600;color:var(--dsw-alias-label-on-color,#fff)}.laep-btn-outline{border-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)));background-color:transparent;font-weight:500;color:var(--wb-ink,var(--dsw-alias-label-primary,#192437))}.laep-btn-danger{color:var(--wb-error,#ad3734);border-color:color-mix(in srgb,var(--wb-error,#ad3734) 45%,transparent);background:color-mix(in srgb,var(--wb-error,#ad3734) 11%,transparent);font-weight:600}.laep-btn-text{border-color:transparent;background-color:transparent;color:var(--wb-accent,var(--laep-link,var(--dsw-alias-link,#315cc9)));padding:4px 6px}.laep-btn-text,.laep-pill{font-weight:500}.laep-pill{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;border-radius:9999px;padding:2px .5rem;font-size:11px;line-height:1.4;color:var(--tone,var(--wb-muted));background:color-mix(in srgb,var(--tone) 13%,transparent);border:1px solid color-mix(in srgb,var(--tone) 28%,transparent)}.laep-pill-neutral{color:var(--wb-muted);background:var(--wb-inset);border-color:var(--wb-line)}.laep-chip{display:inline-flex;align-items:center;gap:5px;white-space:nowrap;border-radius:9999px;padding:2px .5rem;font-size:11px;font-weight:600;line-height:1.4;letter-spacing:.2px;color:var(--tone,var(--wb-muted));background:color-mix(in srgb,var(--tone) 12%,transparent);border:1px solid color-mix(in srgb,var(--tone) 28%,transparent)}.laep-chip-md{padding:3px .625rem;font-size:12px;line-height:1.5}.laep-chip-neutral{color:var(--wb-muted);background:var(--wb-inset);border-color:var(--wb-line)}.laep-dot{display:inline-block;flex-shrink:0;border-radius:9999px;background:var(--tone,currentColor)}.laep-node{border-radius:7px;border-width:1px;border-color:var(--wb-line,var(--dsw-alias-border-l1,hsla(0,0%,50%,.14)));background-color:var(--wb-paper,var(--dsw-alias-bg-module-platform,#fff));padding:9px 11px;min-width:130px;flex:1 1 130px}.laep-brand-glyph{display:grid;gap:3px;width:17px}.laep-brand-glyph i{display:block;height:2.5px;border-radius:1.5px;background:var(--wb-accent)}.laep-brand-glyph i:nth-child(2){width:74%;opacity:.82}.laep-brand-glyph i:nth-child(3){width:48%;opacity:.64}.laep-skeleton-bar{background:linear-gradient(90deg,var(--wb-skeleton,hsla(0,0%,50%,.1)) 25%,color-mix(in srgb,var(--wb-ink,#888) 14%,transparent) 50%,var(--wb-skeleton,hsla(0,0%,50%,.1)) 75%);background-size:220% 100%;animation:laep-shimmer 1.5s ease-in-out infinite}@keyframes laep-shimmer{0%{background-position:100% 0}to{background-position:-100% 0}}.laep-toast{border-width:1px;border-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)));background-color:var(--wb-paper,var(--dsw-alias-bg-module-platform,#fff));color:var(--wb-ink,var(--dsw-alias-label-primary,#192437));position:absolute;z-index:6;bottom:16px;right:var(--wb-space);max-width:min(460px,calc(100% - 32px));padding:10px 14px;border-left:3px solid var(--wb-accent);border-radius:9px;box-shadow:var(--wb-shadow-popover);white-space:pre-wrap;overflow-wrap:anywhere;animation:laep-toast-in .15s ease-out}@keyframes laep-toast-in{0%{opacity:0;transform:translateY(6px)}to{opacity:1;transform:translateY(0)}}@container (max-width: 860px){.laep-inbox-grid{grid-template-columns:1fr}}@container (max-width: 680px){.laep-run-grid{grid-template-columns:1fr}.laep-run-options{max-height:210px}.laep-toolbar{gap:10px}.laep-primary-nav button{padding-inline:8px}}@container (max-width: 560px){.laep-toolbar{flex-wrap:wrap;min-height:0;padding-block:8px;row-gap:6px}.laep-toolbar-actions{order:0}.laep-primary-nav{order:1;flex-basis:100%}}@container (max-width: 440px){.laep-sheet{padding:14px}.laep-record{margin-inline:-6px;padding-inline:6px;width:calc(100% + 12px)}}.laep-plain-button,.laep-record,.laep-run-option{color:inherit;border:0;background:transparent;font:inherit;cursor:pointer}.laep-toolbar{padding:0 var(--wb-space);min-height:54px;display:flex;align-items:center;gap:20px;flex:0 0 auto;background:var(--wb-paper);border-bottom:1px solid var(--wb-line);z-index:2}.laep-toolbar-actions{margin-inline-start:auto;display:flex;align-items:center;gap:8px}.laep-primary-nav{display:flex;align-items:center;min-width:0;gap:4px}.laep-primary-nav button{padding:6px 11px;border-radius:7px;border:0;background:transparent;font:inherit;cursor:pointer;white-space:nowrap;color:var(--wb-muted);font-weight:500;transition:background-color .12s ease-out,color .12s ease-out}.laep-primary-nav button:hover{background:var(--wb-hover);color:var(--wb-ink)}.laep-primary-nav button[aria-current]{color:var(--wb-ink);background:var(--wb-accent-bg);font-weight:600}.laep-sheet{min-width:0;padding:18px 20px;background:var(--wb-paper);border:1px solid var(--wb-line);border-radius:11px;box-shadow:var(--wb-shadow-card)}.laep-sheet h2{font-size:15px;line-height:1.4;margin:0;font-weight:600}.laep-sheet-header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;margin-bottom:14px}.laep-muted{color:var(--wb-muted)}.laep-inbox-grid{display:grid;grid-template-columns:minmax(0,2fr) minmax(240px,1fr);gap:18px;align-items:start}.laep-inbox-side{display:grid;gap:16px}.laep-queue-tab strong{font-size:11px;margin-inline-start:5px;font-variant-numeric:tabular-nums;color:var(--wb-muted);font-weight:600}.laep-queue-tab[data-alert=true] strong{color:var(--wb-attention)}.laep-queue-tab[data-alert=error] strong{color:var(--wb-error)}.laep-record{display:flex;align-items:center;gap:12px;width:calc(100% + 20px);margin-inline:-10px;padding:11px 10px;border-radius:8px;text-align:start;border-top:1px solid var(--wb-line);transition:background-color .12s ease-out}.laep-record:first-of-type{border-top-color:var(--wb-line)}button.laep-record:hover{background:var(--wb-hover)}.laep-record-icon{flex:0 0 auto;display:grid;place-items:center;width:30px;height:30px;border-radius:8px;color:var(--wb-attention);background:var(--wb-attention-bg);border:1px solid color-mix(in srgb,currentColor 22%,transparent);font-size:13px;font-weight:700}.laep-record-icon[data-tone=failed]{color:var(--wb-error);background:var(--wb-error-bg)}.laep-record-icon[data-tone=active]{color:var(--wb-accent);background:var(--wb-accent-bg)}.laep-record-copy{display:grid;gap:3px;min-width:0;flex:1;overflow-wrap:anywhere}.laep-record-title{color:var(--wb-ink);font-weight:600;line-height:1.42}.laep-record-meta{color:var(--wb-muted);font-size:12px;line-height:1.45}.laep-record-action{flex:0 0 auto;text-align:end;color:var(--wb-accent);font-size:12px;font-weight:600;padding:3px 8px;border-radius:6px;transition:background-color .12s ease-out}button.laep-record:hover .laep-record-action{background:var(--wb-accent-bg)}.laep-side-footer{border-top:1px solid var(--wb-line);margin-top:4px;padding-top:10px}.laep-record-trailing{color:var(--wb-muted);font-size:15px;flex-shrink:0}.laep-inbox-empty{min-height:148px;display:grid;place-content:center;justify-items:center;gap:6px;padding:20px 12px;text-align:center;color:var(--wb-muted);border-top:1px solid var(--wb-line)}.laep-inbox-empty strong{color:var(--wb-ink);font-size:14px}.laep-metric-row{padding-block:10px}.laep-metric-row strong{font-variant-numeric:tabular-nums;font-size:18px;font-weight:700;letter-spacing:-.01em}.laep-delivery-row{flex-wrap:wrap;cursor:default}.laep-delivery-row a{color:var(--wb-accent);text-decoration:none;font-size:12px}.laep-delivery-row a:hover{text-decoration:underline}.laep-run-list .laep-select{width:100%;margin-bottom:10px}.laep-run-options{max-height:min(68vh,620px);overflow-y:auto;display:grid;gap:3px}.laep-run-option{display:grid;gap:5px;border-radius:8px;padding:9px 10px;width:100%;text-align:start;border:1px solid transparent;transition:background-color .12s ease-out,border-color .12s ease-out}.laep-run-option:hover{background:var(--wb-hover)}.laep-run-option[aria-current]{background:var(--wb-accent-bg);border-color:color-mix(in srgb,var(--wb-accent) 32%,transparent)}.laep-run-option .laep-record-meta{display:flex;align-items:center;flex-wrap:wrap;gap:5px 10px}.laep-run-detail .laep-run-title{font-size:20px;line-height:1.35;font-weight:700;margin:6px 0 4px;overflow-wrap:anywhere;letter-spacing:-.015em}.laep-run-next{border-inline-start:3px solid var(--wb-accent);border-radius:0 9px 9px 0;padding:12px 14px;background:var(--wb-inset);border-top:1px solid var(--wb-line);border-right:1px solid var(--wb-line);border-bottom:1px solid var(--wb-line);overflow-wrap:anywhere}.laep-run-next[data-status=paused],.laep-run-next[data-status=waiting_human]{border-inline-start-color:var(--wb-attention);background:var(--wb-attention-bg)}.laep-run-next[data-status=failed]{border-inline-start-color:var(--wb-error);background:var(--wb-error-bg)}.laep-run-next[data-status=succeeded]{border-inline-start-color:var(--wb-ok);background:var(--wb-ok-bg)}.laep-run-next .laep-run-actions:empty{display:none}.laep-run-next .laep-run-actions{margin-bottom:0}.laep-run-output{white-space:pre-wrap;margin-block-start:6px;color:var(--wb-ink);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}.laep-run-menu{justify-content:flex-start;padding-bottom:12px;margin-bottom:14px;border-bottom:1px solid var(--wb-line)}.laep-inline-actions,.laep-run-menu .laep-disclosure{margin-block:0}.laep-inline-actions[open]{flex-basis:100%}.laep-inline-actions>div{margin-top:8px}.laep-run-actions{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-block:12px}.laep-progress{display:grid;gap:6px;color:var(--wb-muted);font-size:12px;margin-block:14px}.laep-progress-track{width:100%;height:6px;border-radius:999px;background:var(--wb-inset);border:1px solid var(--wb-line);overflow:hidden}.laep-progress-fill{height:100%;border-radius:999px;background:var(--wb-accent);transition:width .22s ease-out}.laep-progress-fill[data-status=succeeded]{background:var(--wb-ok)}.laep-progress-fill[data-status=paused],.laep-progress-fill[data-status=waiting_human]{background:var(--wb-attention)}.laep-progress-fill[data-status=failed]{background:var(--wb-error)}.laep-disclosure{margin-block:12px}.laep-disclosure summary{cursor:pointer;color:var(--wb-muted);font-weight:500;padding:3px 0;transition:color .12s ease-out}.laep-disclosure summary:hover{color:var(--wb-ink)}.laep-detail-stack{display:grid;gap:16px}.laep-dag-surface{background:var(--wb-inset);border:1px solid var(--wb-line);border-radius:9px;padding:10px 12px}.laep-dag-node{transition:background-color .14s ease-out,border-color .14s ease-out,box-shadow .14s ease-out}.laep-dag-node:hover{border-color:var(--wb-line-strong)!important;box-shadow:0 2px 8px rgba(15,23,42,.08)}.laep-patch-heading{border-top:0;padding-top:0;margin-inline:0;width:100%;padding-inline:0}.laep-patch-gate{display:flex;flex-wrap:wrap;gap:8px;margin:0 0 14px;padding:0;list-style:none}.laep-patch-gate li{display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:7px;font-size:12px;font-weight:500;color:var(--wb-attention);background:var(--wb-attention-bg);border:1px solid color-mix(in srgb,var(--wb-attention) 25%,transparent)}.laep-patch-gate li[data-complete=true]{color:var(--wb-ok);background:var(--wb-ok-bg);border-color:color-mix(in srgb,var(--wb-ok) 25%,transparent)}.laep-checkpoint-hint{margin:4px 0 8px}.laep-patch-content{padding-block:8px}.laep-patch-identifiers{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:5px 14px;margin:8px 0 0}.laep-patch-identifiers dt{color:var(--wb-muted);font-size:12px}.laep-patch-identifiers dd{margin:0;overflow-wrap:anywhere;font-family:ui-monospace,SF Mono,SFMono-Regular,Menlo,Consolas,monospace;font-size:12px}.laep-criteria-list{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 14px;margin:8px 0 0}.laep-criteria-list dt{font-weight:600;font-size:12px;color:var(--wb-ink)}.laep-criteria-list dd{margin:0;font-size:12px;color:var(--wb-muted);line-height:1.5}.laep-item-status{justify-content:flex-end;gap:6px}.laep-item-status,.laep-list-toolbar{display:flex;align-items:center;flex-wrap:wrap}.laep-list-toolbar{gap:8px}.laep-sheet>.laep-list-toolbar{margin-bottom:14px}.laep-list-toolbar input{flex:1 1 210px;min-width:140px}.laep-list-filters{margin-block:0}.laep-list-filters[open]{flex-basis:100%}.laep-list-filters .laep-list-toolbar{margin-top:8px}.laep-list-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;border-top:1px solid var(--wb-line);padding-top:12px;margin-top:4px;color:var(--wb-muted);font-variant-numeric:tabular-nums}.laep-issue-back{margin-bottom:10px;padding:2px 0;color:var(--wb-accent);font-weight:500;display:inline-flex;align-items:center;gap:4px}.laep-issue-back:hover{text-decoration:underline}.laep-issue-header{margin-bottom:16px}.laep-issue-header .laep-issue-title{margin-bottom:10px}.laep-issue-title{font-size:clamp(20px,2.5vw,26px);line-height:1.26;margin:0;font-weight:700;overflow-wrap:anywhere;letter-spacing:-.02em}.laep-create-form{display:flex;flex-direction:column;max-height:90dvh}.laep-create-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 22px 14px;border-bottom:1px solid var(--wb-line);flex:0 0 auto}.laep-create-head h2{margin:0;font-size:17px;font-weight:650}.laep-create-close{background:transparent;border:0;color:var(--wb-muted);cursor:pointer;width:28px;height:28px;border-radius:6px;font-size:16px;display:inline-flex;align-items:center;justify-content:center}.laep-create-close:hover{background:var(--wb-line);color:var(--wb-ink)}.laep-create-body{flex:1 1 auto;overflow-y:auto;padding:16px 22px}.laep-create-form label>.laep-select{display:block;width:100%;box-sizing:border-box}.laep-create-form textarea{resize:vertical;min-height:76px}.laep-create-form :is(input,textarea)::-moz-placeholder{color:var(--wb-muted);opacity:1}.laep-create-form :is(input,textarea)::placeholder{color:var(--wb-muted);opacity:1}.laep-create-fields{display:flex;flex-wrap:wrap;gap:4px 10px}.laep-create-fields>*{flex:1 1 112px;min-width:0}.laep-create-start{display:flex;align-items:center;gap:7px;margin:10px 0;cursor:pointer}.laep-create-start input{accent-color:var(--wb-accent)}.laep-create-advanced{border-top:1px solid var(--wb-line);padding-top:10px;margin-top:10px}.laep-create-actions{flex:0 0 auto;display:flex;justify-content:flex-end;gap:8px;background:var(--wb-paper);border-top:1px solid var(--wb-line);padding:12px 22px}.laep-create-error{color:var(--wb-error);margin-block:8px;overflow-wrap:anywhere;font-size:12px}.laep-delivery-drawer{position:fixed;inset:0 0 0 auto;margin:0;width:min(680px,100%);max-width:100%;height:100%;max-height:100%;overflow:auto;background:var(--wb-paper);color:var(--wb-ink);padding:16px;border:1px solid var(--wb-line)}.laep-delivery-drawer::backdrop{background:rgba(0,0,0,.35)}.laep-delivery-drawer-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:12px;margin-bottom:12px;border-bottom:1px solid var(--wb-line)}.laep-delivery-drawer-header h2,.laep-inline-review h3{margin:0;font-weight:650}.laep-inline-review{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr);align-items:start;gap:16px;margin:12px 0}.laep-inline-review h3{margin-bottom:8px}.laep-inline-diff{max-height:64vh;overflow:auto;border:1px solid var(--wb-line);border-radius:6px;background:var(--wb-paper)}.laep-inline-diff-row{display:grid;grid-template-columns:4ch 4ch 1fr;min-width:-moz-max-content;min-width:max-content;font:12px/1.6 ui-monospace,monospace;padding-inline:8px;white-space:pre}.laep-inline-diff-row>span{color:var(--wb-muted)}.laep-inline-diff-row[data-kind=add]{background:color-mix(in srgb,var(--wb-ok) 13%,transparent)}.laep-inline-diff-row[data-kind=del]{background:color-mix(in srgb,var(--wb-error) 13%,transparent)}.laep-inline-diff-row[data-kind=hunk]{color:var(--wb-accent)}.laep-inline-diff-row[data-highlight=true]{outline:2px solid var(--wb-accent);outline-offset:-2px}.laep-workbench[data-narrow=true] .laep-inline-review{grid-template-columns:minmax(0,1fr)}@media (max-width:760px){.laep-inline-review{grid-template-columns:minmax(0,1fr)}}.pointer-events-none{pointer-events:none}.\\!visible{visibility:visible!important}.visible{visibility:visible}.collapse{visibility:collapse}.fixed{position:fixed}.absolute{position:absolute}.relative{position:relative}.sticky{position:sticky}.inset-0{inset:0}.bottom-0{bottom:0}.bottom-2\\.5{bottom:.625rem}.left-\\[7px\\]{left:7px}.right-0{right:0}.top-0{top:0}.top-2\\.5{top:.625rem}.top-\\[calc\\(100\\%\\+6px\\)\\]{top:calc(100% + 6px)}.z-10{z-index:10}.z-\\[1\\]{z-index:1}.z-\\[60\\]{z-index:60}.col-span-full{grid-column:1/-1}.m-0{margin:0}.m-5{margin:1.25rem}.mx-\\[7px\\]{margin-left:7px;margin-right:7px}.mx-auto{margin-left:auto;margin-right:auto}.my-1{margin-top:.25rem;margin-bottom:.25rem}.my-1\\.5{margin-top:.375rem;margin-bottom:.375rem}.my-2{margin-top:.5rem;margin-bottom:.5rem}.my-2\\.5{margin-top:.625rem;margin-bottom:.625rem}.my-3{margin-top:.75rem;margin-bottom:.75rem}.-mb-px{margin-bottom:-1px}.-mt-1{margin-top:-.25rem}.mb-0{margin-bottom:0}.mb-1{margin-bottom:.25rem}.mb-1\\.5{margin-bottom:.375rem}.mb-2{margin-bottom:.5rem}.mb-2\\.5{margin-bottom:.625rem}.mb-3{margin-bottom:.75rem}.mb-3\\.5{margin-bottom:.875rem}.mb-4{margin-bottom:1rem}.mb-\\[18px\\]{margin-bottom:18px}.mb-\\[7px\\]{margin-bottom:7px}.mb-\\[9px\\]{margin-bottom:9px}.ml-1{margin-left:.25rem}.ml-1\\.5{margin-left:.375rem}.ml-2{margin-left:.5rem}.ml-\\[7px\\]{margin-left:7px}.ml-\\[var\\(--depth-indent\\)\\]{margin-left:var(--depth-indent)}.mr-2{margin-right:.5rem}.ms-auto{margin-inline-start:auto}.mt-0\\.5{margin-top:.125rem}.mt-1{margin-top:.25rem}.mt-1\\.5{margin-top:.375rem}.mt-2{margin-top:.5rem}.mt-2\\.5{margin-top:.625rem}.mt-3{margin-top:.75rem}.mt-\\[3px\\]{margin-top:3px}.mt-\\[5px\\]{margin-top:5px}.mt-\\[7px\\]{margin-top:7px}.mt-\\[9px\\]{margin-top:9px}.mt-px{margin-top:1px}.box-border{box-sizing:border-box}.line-clamp-1{-webkit-line-clamp:1}.line-clamp-1,.line-clamp-2{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical}.line-clamp-2{-webkit-line-clamp:2}.block{display:block}.\\!inline{display:inline!important}.inline{display:inline}.flex{display:flex}.inline-flex{display:inline-flex}.grid{display:grid}.hidden{display:none}.h-1\\.5{height:.375rem}.h-\\[28px\\]{height:28px}.h-full{height:100%}.max-h-\\[260px\\]{max-height:260px}.max-h-\\[360px\\]{max-height:360px}.min-h-0{min-height:0}.min-h-\\[34px\\]{min-height:34px}.w-1\\.5{width:.375rem}.w-10{width:2.5rem}.w-full{width:100%}.w-px{width:1px}.min-w-0{min-width:0}.min-w-\\[122px\\]{min-width:122px}.min-w-\\[30px\\]{min-width:30px}.max-w-\\[1380px\\]{max-width:1380px}.max-w-\\[220px\\]{max-width:220px}.max-w-\\[760px\\]{max-width:760px}.max-w-full{max-width:100%}.flex-1{flex:1 1 0%}.flex-\\[1_1_100\\%\\]{flex:1 1 100%}.flex-\\[1_1_220px\\]{flex:1 1 220px}.flex-\\[1_1_360px\\]{flex:1 1 360px}.basis-full{flex-basis:100%}.cursor-pointer{cursor:pointer}.resize-y{resize:vertical}.list-none{list-style-type:none}.grid-cols-1{grid-template-columns:repeat(1,minmax(0,1fr))}.grid-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.grid-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.grid-cols-\\[15px_minmax\\(0\\2c 1fr\\)\\]{grid-template-columns:15px minmax(0,1fr)}.grid-cols-\\[minmax\\(0\\2c \\.9fr\\)_minmax\\(0\\2c 1\\.3fr\\)\\]{grid-template-columns:minmax(0,.9fr) minmax(0,1.3fr)}.grid-cols-\\[minmax\\(0\\2c 1\\.4fr\\)_minmax\\(280px\\2c \\.85fr\\)\\]{grid-template-columns:minmax(0,1.4fr) minmax(280px,.85fr)}.grid-cols-\\[minmax\\(0\\2c 1\\.4fr\\)_minmax\\(280px\\2c \\.8fr\\)\\]{grid-template-columns:minmax(0,1.4fr) minmax(280px,.8fr)}.grid-cols-\\[minmax\\(0\\2c 128px\\)_minmax\\(0\\2c 1fr\\)_48px\\]{grid-template-columns:minmax(0,128px) minmax(0,1fr) 48px}.grid-cols-\\[repeat\\(auto-fit\\2c minmax\\(min\\(100\\%\\2c 220px\\)\\2c 1fr\\)\\)\\]{grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr))}.flex-col{flex-direction:column}.flex-wrap{flex-wrap:wrap}.items-start{align-items:flex-start}.items-center{align-items:center}.items-baseline{align-items:baseline}.items-stretch{align-items:stretch}.justify-end{justify-content:flex-end}.justify-center{justify-content:center}.justify-between{justify-content:space-between}.gap-0\\.5{gap:.125rem}.gap-1{gap:.25rem}.gap-1\\.5{gap:.375rem}.gap-2{gap:.5rem}.gap-2\\.5{gap:.625rem}.gap-3{gap:.75rem}.gap-3\\.5{gap:.875rem}.gap-4{gap:1rem}.gap-5{gap:1.25rem}.gap-\\[18px\\]{gap:18px}.gap-\\[3px\\]{gap:3px}.gap-\\[5px\\]{gap:5px}.gap-\\[7px\\]{gap:7px}.gap-\\[9px\\]{gap:9px}.gap-px{gap:1px}.gap-x-2\\.5{-moz-column-gap:.625rem;column-gap:.625rem}.gap-x-\\[18px\\]{-moz-column-gap:18px;column-gap:18px}.gap-y-1{row-gap:.25rem}.gap-y-1\\.5{row-gap:.375rem}.overflow-auto{overflow:auto}.overflow-hidden,.truncate{overflow:hidden}.truncate{text-overflow:ellipsis}.truncate,.whitespace-nowrap{white-space:nowrap}.whitespace-pre-wrap{white-space:pre-wrap}.rounded-\\[9px\\]{border-radius:9px}.rounded-card{border-radius:10px}.rounded-chip{border-radius:5px}.rounded-full{border-radius:9999px}.rounded-inner{border-radius:7px}.rounded-lg{border-radius:.5rem}.rounded-md{border-radius:.375rem}.rounded-none{border-radius:0}.rounded-r-\\[8px\\]{border-top-right-radius:8px;border-bottom-right-radius:8px}.border{border-width:1px}.border-0{border-width:0}.border-b{border-bottom-width:1px}.border-b-2{border-bottom-width:2px}.border-l-2{border-left-width:2px}.border-l-\\[3px\\]{border-left-width:3px}.border-r-0{border-right-width:0}.border-t{border-top-width:1px}.border-\\[color-mix\\(in_srgb\\2c var\\(--wb-error\\)_30\\%\\2c transparent\\)\\]{border-color:color-mix(in srgb,var(--wb-error) 30%,transparent)}.border-accent{border-color:var(--wb-accent,var(--laep-accent,var(--dsw-alias-state-business-primary,#315cc9)))}.border-err{border-color:var(--wb-error,var(--laep-err,var(--dsw-alias-state-error-primary,#ad3734)))}.border-line{border-color:var(--wb-line,var(--dsw-alias-border-l1,hsla(0,0%,50%,.14)))}.border-line-strong{border-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)))}.border-line-strongest{border-color:var(--dsw-alias-border-l3,hsla(0,0%,50%,.32))}.border-transparent{border-color:transparent}.border-warn{border-color:var(--wb-attention,var(--laep-warn,var(--dsw-alias-state-warn-primary,#9a580d)))}.border-l-err{border-left-color:var(--wb-error,var(--laep-err,var(--dsw-alias-state-error-primary,#ad3734)))}.border-l-line{border-left-color:var(--wb-line,var(--dsw-alias-border-l1,hsla(0,0%,50%,.14)))}.border-l-line-strong{border-left-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)))}.border-l-warn{border-left-color:var(--wb-attention,var(--laep-warn,var(--dsw-alias-state-warn-primary,#9a580d)))}.bg-\\[rgba\\(8\\2c 12\\2c 20\\2c \\.5\\)\\]{background-color:rgba(8,12,20,.5)}.bg-accent{background-color:var(--wb-accent,var(--laep-accent,var(--dsw-alias-state-business-primary,#315cc9)))}.bg-err{background-color:var(--wb-error,var(--laep-err,var(--dsw-alias-state-error-primary,#ad3734)))}.bg-err-soft{background-color:var(--wb-error-bg,rgba(179,52,52,.1))}.bg-inset{background-color:var(--wb-inset,var(--dsw-alias-interactive-bg-hover,hsla(0,0%,50%,.08)))}.bg-line{background-color:var(--wb-line,var(--dsw-alias-border-l1,hsla(0,0%,50%,.14)))}.bg-line-strong{background-color:var(--wb-line-strong,var(--dsw-alias-border-l2,hsla(0,0%,50%,.22)))}.bg-ok{background-color:var(--wb-ok,var(--laep-ok,var(--dsw-alias-state-success-primary,#167651)))}.bg-paper{background-color:var(--wb-paper,var(--dsw-alias-bg-module-platform,#fff))}.bg-transparent{background-color:transparent}.bg-violet{background-color:var(--dsw-alias-state-done-primary,#8b5cf6)}.bg-\\[linear-gradient\\(to_right\\2c transparent\\2c var\\(--wb-paper\\2c rgba\\(0\\2c 0\\2c 0\\2c \\.04\\)\\)\\)\\]{background-image:linear-gradient(to right,transparent,var(--wb-paper,rgba(0,0,0,.04)))}.p-0{padding:0}.p-1\\.5{padding:.375rem}.p-2{padding:.5rem}.p-2\\.5{padding:.625rem}.p-3{padding:.75rem}.p-4{padding:1rem}.p-\\[3px\\]{padding:3px}.p-\\[9px\\]{padding:9px}.px-2{padding-left:.5rem;padding-right:.5rem}.px-2\\.5{padding-left:.625rem;padding-right:.625rem}.px-3{padding-left:.75rem;padding-right:.75rem}.px-3\\.5{padding-left:.875rem;padding-right:.875rem}.px-4{padding-left:1rem;padding-right:1rem}.px-\\[18px\\]{padding-left:18px;padding-right:18px}.px-\\[2px\\]{padding-left:2px;padding-right:2px}.px-\\[4vw\\]{padding-left:4vw;padding-right:4vw}.px-\\[7px\\]{padding-left:7px;padding-right:7px}.px-\\[9px\\]{padding-left:9px;padding-right:9px}.px-\\[var\\(--wb-space\\)\\]{padding-left:var(--wb-space);padding-right:var(--wb-space)}.py-1{padding-top:.25rem;padding-bottom:.25rem}.py-1\\.5{padding-top:.375rem;padding-bottom:.375rem}.py-2{padding-top:.5rem;padding-bottom:.5rem}.py-2\\.5{padding-top:.625rem;padding-bottom:.625rem}.py-3{padding-top:.75rem;padding-bottom:.75rem}.py-4{padding-top:1rem;padding-bottom:1rem}.py-\\[10px\\]{padding-top:10px;padding-bottom:10px}.py-\\[11px\\]{padding-top:11px;padding-bottom:11px}.py-\\[13px\\]{padding-top:13px;padding-bottom:13px}.py-\\[18px\\]{padding-top:18px;padding-bottom:18px}.py-\\[2px\\]{padding-top:2px;padding-bottom:2px}.py-\\[3px\\]{padding-top:3px;padding-bottom:3px}.py-\\[4vh\\]{padding-top:4vh;padding-bottom:4vh}.py-\\[5px\\]{padding-top:5px;padding-bottom:5px}.py-\\[9px\\]{padding-top:9px;padding-bottom:9px}.pb-1{padding-bottom:.25rem}.pb-1\\.5{padding-bottom:.375rem}.pb-14{padding-bottom:3.5rem}.pb-2{padding-bottom:.5rem}.pb-2\\.5{padding-bottom:.625rem}.pb-\\[7px\\]{padding-bottom:7px}.pb-\\[9px\\]{padding-bottom:9px}.pl-2\\.5{padding-left:.625rem}.pl-\\[18px\\]{padding-left:18px}.pt-1{padding-top:.25rem}.pt-1\\.5{padding-top:.375rem}.pt-2{padding-top:.5rem}.pt-5{padding-top:1.25rem}.pt-\\[5px\\]{padding-top:5px}.text-left{text-align:left}.text-right{text-align:right}.font-mono{font-family:ui-monospace,SF Mono,SFMono-Regular,Menlo,Consolas,monospace}.text-\\[11px\\]{font-size:11px}.text-\\[12px\\]{font-size:12px}.text-\\[13px\\]{font-size:13px}.text-\\[14px\\]{font-size:14px}.text-\\[18px\\]{font-size:18px}.text-\\[25px\\]{font-size:25px}.text-\\[clamp\\(20px\\2c 2\\.5vw\\2c 26px\\)\\]{font-size:clamp(20px,2.5vw,26px)}.text-body{font-size:13px;line-height:1.6}.text-meta{font-size:12px;line-height:1.5}.text-section{font-size:14px;line-height:1.4}.font-\\[650\\],.text-section{font-weight:650}.font-bold{font-weight:700}.font-medium{font-weight:500}.font-normal{font-weight:400}.font-semibold{font-weight:600}.tabular-nums{--tw-numeric-spacing:tabular-nums;font-variant-numeric:var(--tw-ordinal) var(--tw-slashed-zero) var(--tw-numeric-figure) var(--tw-numeric-spacing) var(--tw-numeric-fraction)}.leading-\\[1\\.25\\]{line-height:1.25}.leading-\\[1\\.26\\]{line-height:1.26}.leading-\\[1\\.2\\]{line-height:1.2}.leading-\\[1\\.4\\]{line-height:1.4}.leading-\\[1\\.55\\]{line-height:1.55}.leading-\\[1\\.6\\]{line-height:1.6}.leading-\\[1\\.7\\]{line-height:1.7}.tracking-\\[-0\\.02em\\]{letter-spacing:-.02em}.tracking-\\[-0\\.5px\\]{letter-spacing:-.5px}.tracking-\\[0\\.01em\\]{letter-spacing:.01em}.tracking-\\[0\\.2px\\]{letter-spacing:.2px}.text-accent{color:var(--wb-accent,var(--laep-accent,var(--dsw-alias-state-business-primary,#315cc9)))}.text-caption{color:var(--wb-muted,var(--laep-fg3,var(--dsw-alias-label-tertiary,#667387)))}.text-err{color:var(--wb-error,var(--laep-err,var(--dsw-alias-state-error-primary,#ad3734)))}.text-inherit{color:inherit}.text-ink{color:var(--wb-ink,var(--dsw-alias-label-primary,#192437))}.text-link{color:var(--wb-accent,var(--laep-link,var(--dsw-alias-link,#315cc9)))}.text-muted{color:var(--wb-muted,var(--dsw-alias-label-secondary,#576479))}.text-ok{color:var(--wb-ok,var(--laep-ok,var(--dsw-alias-state-success-primary,#167651)))}.text-warn{color:var(--wb-attention,var(--laep-warn,var(--dsw-alias-state-warn-primary,#9a580d)))}.underline{text-decoration-line:underline}.shadow-\\[0_24px_64px_rgba\\(0\\2c 0\\2c 0\\2c \\.35\\)\\]{--tw-shadow:0 24px 64px rgba(0,0,0,.35);--tw-shadow-colored:0 24px 64px var(--tw-shadow-color);box-shadow:var(--tw-ring-offset-shadow,0 0 #0000),var(--tw-ring-shadow,0 0 #0000),var(--tw-shadow)}.shadow-\\[var\\(--wb-shadow-card\\2c none\\)\\]{--tw-shadow-color:var(--wb-shadow-card,none);--tw-shadow:var(--tw-shadow-colored)}.shadow-\\[var\\(--wb-shadow-popover\\)\\]{--tw-shadow-color:var(--wb-shadow-popover);--tw-shadow:var(--tw-shadow-colored)}.outline{outline-style:solid}.filter{filter:var(--tw-blur) var(--tw-brightness) var(--tw-contrast) var(--tw-grayscale) var(--tw-hue-rotate) var(--tw-invert) var(--tw-saturate) var(--tw-sepia) var(--tw-drop-shadow)}.transition-\\[background-color\\2c color\\2c border-color\\]{transition-property:background-color,color,border-color;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.transition-\\[background-color\\2c color\\2c box-shadow\\]{transition-property:background-color,color,box-shadow;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.transition-\\[color\\2c border-color\\]{transition-property:color,border-color;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.transition-\\[width\\]{transition-property:width;transition-timing-function:cubic-bezier(.4,0,.2,1);transition-duration:.15s}.duration-200{transition-duration:.2s}.duration-\\[120ms\\]{transition-duration:.12s}.\\[font\\:inherit\\]{font:inherit}.\\[overflow-wrap\\:anywhere\\]{overflow-wrap:anywhere}.\\[scrollbar-gutter\\:stable\\]{scrollbar-gutter:stable}.open\\:bg-hover[open]{background-color:var(--wb-hover,var(--dsw-alias-interactive-bg-hover,hsla(0,0%,50%,.1)))}.open\\:text-ink[open]{color:var(--wb-ink,var(--dsw-alias-label-primary,#192437))}.hover\\:bg-hover:hover{background-color:var(--wb-hover,var(--dsw-alias-interactive-bg-hover,hsla(0,0%,50%,.1)))}.hover\\:text-ink:hover{color:var(--wb-ink,var(--dsw-alias-label-primary,#192437))}.aria-\\[current\\]\\:border-accent[aria-current]{border-color:var(--wb-accent,var(--laep-accent,var(--dsw-alias-state-business-primary,#315cc9)))}.aria-\\[current\\]\\:bg-paper[aria-current],.aria-\\[pressed\\=true\\]\\:bg-paper[aria-pressed=true]{background-color:var(--wb-paper,var(--dsw-alias-bg-module-platform,#fff))}.aria-\\[current\\]\\:font-semibold[aria-current],.aria-\\[pressed\\=true\\]\\:font-semibold[aria-pressed=true]{font-weight:600}.aria-\\[current\\]\\:text-ink[aria-current],.aria-\\[pressed\\=true\\]\\:text-ink[aria-pressed=true]{color:var(--wb-ink,var(--dsw-alias-label-primary,#192437))}.aria-\\[current\\]\\:shadow-\\[var\\(--wb-shadow-seg\\)\\][aria-current],.aria-\\[pressed\\=true\\]\\:shadow-\\[var\\(--wb-shadow-seg\\)\\][aria-pressed=true]{--tw-shadow-color:var(--wb-shadow-seg);--tw-shadow:var(--tw-shadow-colored)}.\\[\\&\\:\\:-webkit-details-marker\\]\\:hidden::-webkit-details-marker{display:none}";

        // client-src/tailwind-styles.jsx
        function TailwindStyles() {
          return /* @__PURE__ */ import_react28.default.createElement("style", null, generated_default);
        }

        // client-src/app.jsx
        var VIEWS = {
          dash: Overview,
          runs: Runs,
          analytics: Analytics,
          knowledge: Knowledge,
          logs: Observability,
          settings: Settings,
          workflows: Workflows,
          review: PatchReviewView,
          automations: Automations,
          schedules: Schedules,
          sessions: Sessions
        };
        function App({ ctx }) {
          return /* @__PURE__ */ import_react29.default.createElement(HostProvider, { ctx }, /* @__PURE__ */ import_react29.default.createElement(LanguageProvider, null, /* @__PURE__ */ import_react29.default.createElement(DiffViewerProvider, null, /* @__PURE__ */ import_react29.default.createElement(WorkspaceProvider, null, /* @__PURE__ */ import_react29.default.createElement(WorkspaceShell, null)))));
        }
        function WorkspaceShell() {
          const {
            narrow,
            packs,
            activePack,
            setActivePack,
            refreshing,
            failures,
            data,
            view,
            selectedWorkItem,
            queueReturn,
            mainScrollRef,
            issueDetail,
            panelRef,
            refresh,
            busy,
            setCreating,
            toast,
            health,
            setView
          } = useWorkspace();
          const { bi, lang, t, setLanguage } = useLanguage();
          const { current, group, name } = useWorkspaceNavigation();
          const main = mainScrollRef;
          const utilities = (0, import_react29.useRef)(null);
          const loading = refreshing && !failures.length && !Object.keys(data).length;
          const isIssue = Boolean(selectedWorkItem);
          const Screen = view === "issues" ? IssueList : VIEWS[view];
          (0, import_react29.useLayoutEffect)(() => {
            const scroller = main.current;
            if (!scroller) return;
            const previous = !isIssue && queueReturn.current;
            scroller.scrollTop = previous?.top ?? 0;
            if (previous?.list?.isConnected) previous.list.scrollTop = previous.listTop;
            if (previous?.focus?.isConnected) previous.focus.focus({ preventScroll: true });
            else if (isIssue) scroller.querySelector("[data-detail-back]")?.focus({ preventScroll: true });
            if (!isIssue) queueReturn.current = null;
          }, [isIssue, selectedWorkItem, view, main, queueReturn]);
          (0, import_react29.useEffect)(() => {
            const closeOnOutside = (event) => {
              const menu = utilities.current;
              if (menu?.open && !menu.contains(event.target)) menu.open = false;
            };
            const closeOnEscape = (event) => {
              if (event.key === "Escape" && utilities.current?.open) utilities.current.open = false;
            };
            document.addEventListener("pointerdown", closeOnOutside);
            document.addEventListener("keydown", closeOnEscape);
            return () => {
              document.removeEventListener("pointerdown", closeOnOutside);
              document.removeEventListener("keydown", closeOnEscape);
            };
          }, []);
          return /* @__PURE__ */ import_react29.default.createElement("div", { ref: panelRef, className: "laep-panel laep-workbench", "data-narrow": narrow }, /* @__PURE__ */ import_react29.default.createElement(TailwindStyles, null), /* @__PURE__ */ import_react29.default.createElement("header", { className: "laep-toolbar" }, /* @__PURE__ */ import_react29.default.createElement(
            "button",
            {
              type: "button",
              className: "laep-brand flex items-center gap-2 px-[2px] py-1 text-[14px] font-bold tracking-[0.01em] border-0 bg-transparent text-inherit [font:inherit] cursor-pointer whitespace-nowrap",
              onClick: () => setView("dash"),
              "aria-label": name("dash")
            },
            /* @__PURE__ */ import_react29.default.createElement("span", { "aria-hidden": "true", className: "laep-brand-glyph" }, /* @__PURE__ */ import_react29.default.createElement("i", null), /* @__PURE__ */ import_react29.default.createElement("i", null), /* @__PURE__ */ import_react29.default.createElement("i", null)),
            "LAEP"
          ), /* @__PURE__ */ import_react29.default.createElement(WorkspaceNav, null), /* @__PURE__ */ import_react29.default.createElement("div", { className: "laep-toolbar-actions" }, /* @__PURE__ */ import_react29.default.createElement("details", { ref: utilities, className: "relative" }, /* @__PURE__ */ import_react29.default.createElement(
            "summary",
            {
              title: bi("工作台选项", "Workbench options"),
              "aria-label": bi("工作台选项", "Workbench options"),
              className: "list-none cursor-pointer inline-flex items-center justify-center min-w-[30px] h-[28px] px-[7px] border border-line-strong rounded-inner text-muted bg-transparent transition-[background-color,color,border-color] duration-[120ms] hover:bg-hover hover:text-ink open:bg-hover open:text-ink [&::-webkit-details-marker]:hidden"
            },
            /* @__PURE__ */ import_react29.default.createElement(
              "svg",
              {
                width: "15",
                height: "15",
                viewBox: "0 0 16 16",
                fill: "currentColor",
                "aria-hidden": "true"
              },
              /* @__PURE__ */ import_react29.default.createElement("circle", { cx: "3.2", cy: "8", r: "1.35" }),
              /* @__PURE__ */ import_react29.default.createElement("circle", { cx: "8", cy: "8", r: "1.35" }),
              /* @__PURE__ */ import_react29.default.createElement("circle", { cx: "12.8", cy: "8", r: "1.35" })
            )
          ), /* @__PURE__ */ import_react29.default.createElement("div", { className: "absolute z-10 grid gap-1 min-w-[122px] p-1.5 bg-paper border border-line-strong rounded-[9px] shadow-[var(--wb-shadow-popover)] top-[calc(100%+6px)] right-0" }, /* @__PURE__ */ import_react29.default.createElement(
            PrimButton,
            {
              onClick: () => {
                utilities.current.open = false;
                refresh();
              },
              disabled: busy != null || refreshing
            },
            t("refresh")
          ), /* @__PURE__ */ import_react29.default.createElement(
            PrimButton,
            {
              onClick: () => {
                utilities.current.open = false;
                setLanguage(lang === "zh" ? "en" : "zh");
              }
            },
            lang === "zh" ? "English" : "简体中文"
          ))), /* @__PURE__ */ import_react29.default.createElement(
            PrimButton,
            {
              variant: group.id === "dash" || group.id === "issues" ? "primary" : "outline",
              onClick: () => setCreating(true)
            },
            /* @__PURE__ */ import_react29.default.createElement("span", { "aria-hidden": "true" }, "＋"),
            t("newWorkItem")
          ))), /* @__PURE__ */ import_react29.default.createElement("main", { ref: main, className: "flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable]" }, /* @__PURE__ */ import_react29.default.createElement("div", { className: "w-full max-w-[1380px] mx-auto pt-5 pb-14 px-[var(--wb-space)]" }, /* @__PURE__ */ import_react29.default.createElement(WorkspaceSections, null), (!isIssue || !issueDetail) && /* @__PURE__ */ import_react29.default.createElement("div", { className: "flex items-center gap-3 flex-wrap mb-[18px]" }, /* @__PURE__ */ import_react29.default.createElement("h1", { className: "text-[clamp(20px,2.5vw,26px)] leading-[1.26] m-0 font-bold [overflow-wrap:anywhere] tracking-[-0.02em]" }, isIssue ? t("detail") : name(current)), /* @__PURE__ */ import_react29.default.createElement("div", { className: "flex items-center gap-2 ms-auto" }, view === "dash" && health && /* @__PURE__ */ import_react29.default.createElement(
            "span",
            {
              title: t("apiLiveness"),
              className: health.ok ? "inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap py-[3px] px-[9px] rounded-full bg-paper border border-line text-muted" : "inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap py-[3px] px-[9px] rounded-full bg-err-soft border border-[color-mix(in_srgb,var(--wb-error)_30%,transparent)] text-err"
            },
            /* @__PURE__ */ import_react29.default.createElement(
              "i",
              {
                "aria-hidden": "true",
                className: `block w-1.5 h-1.5 rounded-full ${health.ok ? "bg-ok" : "bg-err"}`
              }
            ),
            health.ok ? bi("API 已连接", "API connected") : bi("API 暂不可用", "API unavailable")
          ), packs.length > 1 && (group.id === "issues" || view === "workflows") && /* @__PURE__ */ import_react29.default.createElement(
            "select",
            {
              className: "laep-select",
              "aria-label": bi("按领域筛选", "Filter by domain"),
              value: activePack,
              onChange: (event) => setActivePack(event.target.value)
            },
            /* @__PURE__ */ import_react29.default.createElement("option", { value: "all" }, bi("全部领域", "All domains")),
            packs.map((pack) => /* @__PURE__ */ import_react29.default.createElement("option", { key: pack.id, value: pack.id }, pack.name))
          ))), failures.length > 0 && /* @__PURE__ */ import_react29.default.createElement("details", { className: "border-l-[3px] border-err rounded-r-[8px] px-3.5 py-2.5 mb-4 bg-err-soft [overflow-wrap:anywhere]" }, /* @__PURE__ */ import_react29.default.createElement("summary", { className: "text-err cursor-pointer font-semibold" }, bi("部分数据加载失败", "Some data could not be loaded")), /* @__PURE__ */ import_react29.default.createElement("ul", null, failures.map((failure) => /* @__PURE__ */ import_react29.default.createElement("li", { key: failure }, failure))), /* @__PURE__ */ import_react29.default.createElement(PrimButton, { onClick: () => refresh() }, bi("重新加载", "Reload data"))), current === "operations" && /* @__PURE__ */ import_react29.default.createElement(OperationsNav, null), /* @__PURE__ */ import_react29.default.createElement("div", { hidden: isIssue }, loading ? /* @__PURE__ */ import_react29.default.createElement(Skeleton, { rows: 5, height: 18 }) : Screen && /* @__PURE__ */ import_react29.default.createElement(Screen, { key: view })), isIssue && /* @__PURE__ */ import_react29.default.createElement(IssueDetail, { key: selectedWorkItem }))), /* @__PURE__ */ import_react29.default.createElement("div", { role: "status", "aria-live": "polite", className: toast ? "laep-toast" : void 0, hidden: !toast }, toast || ""), /* @__PURE__ */ import_react29.default.createElement(DeliverySessionDrawer, null), /* @__PURE__ */ import_react29.default.createElement(CreateWorkItem, null));
        }

        // client-src/entry.jsx
        var PANEL_ID = "llvm-laep";
        var inject = ["slots"];
        function LaepRailIcon(props) {
          const size = props?.size ?? 18;
          return /* @__PURE__ */ import_react30.default.createElement(
            "svg",
            {
              viewBox: "0 0 20 20",
              width: size,
              height: size,
              "aria-hidden": true,
              fill: "none",
              stroke: "currentColor",
              strokeWidth: 1.5,
              strokeLinecap: "round",
              strokeLinejoin: "round"
            },
            [
              /* @__PURE__ */ import_react30.default.createElement("rect", { key: 1, x: 2.5, y: 2.5, width: 15, height: 5, rx: 1.2 }),
              /* @__PURE__ */ import_react30.default.createElement("rect", { key: 2, x: 2.5, y: 11.5, width: 9.5, height: 5, rx: 1.2 }),
              /* @__PURE__ */ import_react30.default.createElement("path", { key: 3, d: "M14.8 12.6v3.2M13.2 14.2h3.2" })
            ]
          );
        }
        function apply(ctx) {
          ctx.effect(() => {
            try {
              ctx.slots.inject(
                "sidebar.panellist",
                () => ctx.slots.register(
                  {
                    name: "sidebar.panellist",
                    id: PANEL_ID,
                    order: 11,
                    // schedule (自动化任务) is 10 → we sit right below it
                    label: "LAEP 平台"
                  },
                  LaepRailIcon
                )
              );
              ctx.slots.inject(
                "main",
                () => ctx.slots.register(
                  {
                    name: "main",
                    key: PANEL_ID
                  },
                  () => /* @__PURE__ */ import_react30.default.createElement(App, { ctx })
                )
              );
            } catch (err) {
              console.warn("llvm-issue-workflow: LAEP panel registration failed:", err);
            }
          }, "llvm-laep: main panel");
        }
        return module.exports;
    },
});
