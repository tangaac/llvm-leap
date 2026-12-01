// Client half of dsh-llvm-issue-workflow: LAEP (LLVM AI Engineering Platform)
// panel for the DSH host shell. Hand-rolled in the DSH client module-loader
// format (the same shape tsdown emits), so this package needs no frontend
// build chain. JSX is unavailable here — React is used via createElement (h).
//
// v0.4.0 (2026-11-30): traceable bilingual operator workspace with Issue Center,
// persistent Schedules, GitLab integration, Session Workbench, Workflow Runs,
// Knowledge Base, Analytics, Logs/Audit and Settings. The pipeline
// remains available behind the unified LAEP control plane.
//
// Data path: the browser cannot call ctx.tools, so reads/writes go to the
// host route /laep/api/* (platform/web-api.js), which delegates to the same
// platform/ modules the laep_* tools use. Agent task execution has no HTTP
// entry — advancing a run is done via the laep_run_next_task tool in a DSH
// session, and the panel says so.
window.__ModuleLoader__.load({
    id: 'dsh-llvm-issue-workflow',
    factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });

        const React = require('react');
        let ACTIVE_LANG = 'zh';
        const STATIC_EN = {
            总览: 'Overview',
            工程工单: 'Work items',
            工作流运行: 'Workflow runs',
            执行中: 'Running',
            等待人工: 'Needs review',
            PatchSet: 'Patch sets',
            新建工程工单: 'New work item',
            新建工单: 'New work item',
            刷新: 'Refresh',
            '加载中…': 'Loading…',
            '暂无运行。左侧「新建工单」创建并启动。':
                'No runs yet. Create a work item to start a workflow.',
            '还没有工单。': 'No work items yet.',
            '暂无工作流运行。': 'No workflow runs yet.',
            '暂无 PatchSet。': 'No PatchSets yet.',
            详情: 'Details',
            查看轨迹: 'View trace',
            '复制 Session ID': 'Copy Session ID',
            '复制父会话 ID': 'Copy parent session ID',
            关闭详情: 'Close details',
            '查看 Diff': 'View diff',
            审查通过: 'Accept review',
            要求修改: 'Request changes',
            记录测试通过: 'Record passing test',
            'Maintainer 批准': 'Maintainer approval',
            标记已解决: 'Mark resolved',
            完成人工检查点并继续流程: 'Complete checkpoint and continue',
            检查点通过: 'Checkpoint passed',
            以失败结束该检查点: 'Fail this checkpoint',
            否决: 'Reject',
            暂停: 'Pause',
            恢复: 'Resume',
            取消运行: 'Cancel run',
            重新运行: 'Retry run',
            '载入中…': 'Loading…',
            复制为新版本: 'Fork as new version',
            校验并发布: 'Validate and publish',
            保存模型路由: 'Save model routing',
            保存通知配置: 'Save notification settings',
            保存连接配置: 'Save connection settings',
            测试连接: 'Test connection',
            '安全保存 Token': 'Save token securely',
            立即扫描上游: 'Scan upstream now',
            手动推进流水线: 'Advance pipeline',
            恢复自动处理: 'Resume automation',
            暂停自动处理: 'Pause automation',
            '导入 LAEP 工单': 'Import into LAEP',
            新建工程工单: 'New work item',
            创建工单: 'Create work item',
            取消: 'Cancel',
            创建并启动: 'Create and start',
            创建工单失败: 'Failed to create work item',
            工单已创建: 'Work item created',
            工单详情: 'Issue details',
            返回工单列表: 'Back to issue list',
            查看对话: 'Open conversation',
            此步骤尚未关联会话: 'No session is linked to this step',
            状态与事件历史: 'Status and event history',
            执行流程图: 'Execution flow',
            关联会话: 'Related sessions',
            代码变更: 'Code changes',
            系统提示词: 'System prompt',
            工具权限: 'Tool permissions',
            禁止操作: 'Forbidden actions',
            'Domain Events': 'Domain events',
            'Audit Log': 'Audit log',
            处理事件队列: 'Drain event queue',
            '暂无调度。': 'No schedules yet.',
            '暂无匹配知识条目。': 'No matching knowledge entries.',
            保存为待审核草稿: 'Save draft for review',
            批准发布: 'Approve and publish',
            归档: 'Archive',
            '保存 Token': 'Save token',
            立即处理事件队列: 'Process event queue now',
            加载更多事件: 'Load more events',
            '暂无历史事件。': 'No history events.',
            '尚未捕获到 Agent Session。角色会话运行后，事件轨迹会自动归档到 Issue。':
                'No Agent sessions captured yet. Traces are archived after a role session runs.',
            '选择左侧会话查看脱敏后的执行轨迹。原始思考内容、工具参数和原始工具输出不会在此页面默认展示。':
                'Select a session to inspect its redacted execution trace. Hidden reasoning, tool arguments and raw tool output are not shown by default.',
            'DSH 会话导航信息已复制': 'DSH session navigation target copied',
            '没有填写描述。': 'No description provided.',
            无分支: 'No branch',
            '质量门：': 'Quality gate:',
            '✓ 已评审': '✓ Reviewed',
            '— 未评审': '— Not reviewed',
            '✓ 测试通过': '✓ Tests passed',
            '— 无通过的检查': '— No passing checks',
            '✓ 已批准': '✓ Approved',
            '— 未批准': '— Not approved',
            '✓ 无阻塞 finding': '✓ No blocking findings',
            载入并创建下一版本: 'Fork next version',
            载入示例: 'Load example',
            '知识条目已保存为草稿：': 'Knowledge saved as draft:',
            刚刚: 'just now',
            待执行: 'Pending',
            就绪: 'Ready',
            完成: 'Done',
            失败: 'Failed',
            已取消: 'Cancelled',
            跳过: 'Skipped',
            已暂停: 'Paused',
            不可执行: 'Not runnable',
            新建: 'New',
            已受理: 'Accepted',
            进行中: 'Active',
            阻塞: 'Blocked',
            已提交: 'Submitted',
            拒绝: 'Rejected',
            通过: 'Passed',
            已批准: 'Approved',
            未解决: 'Open',
            已解决: 'Resolved',
            不修: "Won't fix",
            误报: 'False positive',
            接受风险: 'Accepted risk',
            功能: 'Feature',
            评审: 'Review',
            性能: 'Performance',
            调研: 'Research',
            'CI 故障': 'CI failure',
            文档: 'Documentation',
            技术债: 'Technical debt',
            '失败：': 'Failed: ',
            '无法加载工单：': 'Unable to load issue: ',
            '已记录 Session ID，但尚未归档可展示的会话。':
                'Session ID is recorded, but no replayable transcript is archived.',
            '人工结论备注（可留空）：': 'Human decision note (optional):',
            人工否决: 'Rejected by maintainer',
            '就绪任务请在 DSH 会话中调用 ':
                'Ready tasks must be executed from a DSH session using ',
            '（run_id：': ' (run_id: ',
            '）': ')',
            '该运行有 ': 'This run has ',
            ' 个人工检查点待处理。': ' pending human checkpoint(s).',
            '⌂ 隔离工作区': '⌂ Isolated workspace',
            '正在读取工单完整记录…': 'Loading issue history…',
            '审阅 Diff': 'Review diff',
            '依赖：': 'Depends on: ',
            运行详情: 'Run details',
            '该工单尚未启动工作流。': 'No workflow has been started for this issue.',
            '暂无已关联的 Agent 会话。': 'No Agent sessions are linked yet.',
            操作审计: 'Administrative audit',
            '暂无相关审计操作。': 'No related audit actions.',
            'Pipeline Agent 会话': 'Pipeline Agent sessions',
            'Pipeline 执行日志（Markdown）': 'Pipeline execution log (Markdown)',
            '浏览器阻止了弹窗，请允许打开 Diff。':
                'Popup blocked. Allow popups to open the diff viewer.',
            'Diff 元信息': 'Diff metadata',
            变更文件: 'Changed files',
            '人工审查结论（通过）：': 'Human review summary (accepted):',
            '要求修改的理由：': 'Reason for requesting changes:',
            回归风险: 'Regression risk',
            说明: 'Description',
            '必须是 JSON 数组': 'Must be a JSON array',
            'Findings 无效：': 'Invalid findings: ',
            '测试命令 / 检查名称：': 'Test command / check name:',
            '测试摘要：': 'Test summary:',
            'lit 回归通过': 'lit regression tests passed',
            '必须先有 accepted review': 'An accepted review is required first',
            'Maintainer 批准（绑定当前 diff SHA）':
                'Maintainer approval (bound to current diff SHA)',
            '必须先有 accepted review 才能批准': 'An accepted review is required before approval',
            'Maintainer 批准理由：': 'Maintainer approval reason:',
            'Session ID 已复制': 'Session ID copied',
            'Parent Session ID 已复制': 'Parent Session ID copied',
            时间未知: 'Time unknown',
            '可访问 GitLab Projects': 'Accessible GitLab projects',
            连接测试完成: 'Connection test completed',
            '当前 Token：': 'Current token: ',
            未配置: 'Not configured',
            '更新 Personal Access Token': 'Update Personal Access Token',
            'Webhook Secret 已生成，请立即复制并粘贴到 GitLab':
                'Webhook secret generated. Copy it now and paste it into GitLab.',
            '生成 / 轮换 Secret': 'Generate / rotate secret',
            'Secret 已复制': 'Secret copied',
            '复制 Secret': 'Copy secret',
            'Webhook 接收端沿用 Pipeline 的签名校验、事件去重和投递记录。Secret 仅在生成时明文返回一次。':
                'The webhook receiver reuses pipeline signature validation, event deduplication and delivery records. The secret is shown in plaintext only once.',
            'GitLab 项目数据已刷新': 'GitLab project data refreshed',
            '刷新 GitLab 数据': 'Refresh GitLab data',
            '在 GitLab 自动注册 / 更新 Webhook': 'Register / update webhook in GitLab',
            发送测试: 'Send test',
            '确认删除 GitLab Webhook？': 'Delete this GitLab webhook?',
            删除: 'Delete',
            连接测试: 'Connection test',
            // GitLab 审阅平台 tab：角色概览 + 使用点卡，文案与 pipeline/gitlab.js、
            // pipeline/webhook.js 的实现同步维护（ai/* 前缀、payload 信号原则、main 同步）。
            'GitLab 在流水线中的角色': 'The role of GitLab in the pipeline',
            '内部 GitLab 是修复代码的 MR 审阅平台：GitHub 上游对自动化只读，Agent 的修复以 ai/* 分支推送到内部 GitLab 并自动创建 MR，人工审阅评论驱动下一轮修订。':
                'The internal GitLab is the MR review platform for fix code: the GitHub upstream is read-only for automation; agent fixes are pushed as ai/* branches and MRs are created automatically; human review comments drive the next revision round.',
            'GitHub issue → Agent 修复 → 推送 ai/* 分支 → 自动创建 MR → 审阅人评论 → Webhook / 轮询感知 → 修订再推（循环）→ 人工合并':
                'GitHub issue → agent fix → push ai/* branch → create MR automatically → reviewer comments → webhook / polling → revise and re-push (loop) → human merge',
            '流水线在哪些环节使用 GitLab': 'Where the pipeline uses GitLab',
            发布: 'Publish',
            审阅: 'Review',
            收尾: 'Close-out',
            同步: 'Sync',
            写: 'write',
            '读+信号': 'read + signal',
            '推送 ai/* 分支（仅允许 ai/ 前缀）+ 按下方 Target Branch 创建 MR；写操作走 Pipeline 写前队列。':
                'Pushes ai/* branches (ai/ prefix enforced) and creates MRs against the Target Branch below; writes go through the Pipeline write-ahead queue.',
            '轮询 MR 评论，并经下方 Webhook 接收 note / MR 事件；payload 仅作「有新审阅意见」信号，内容以 API 重读为准；系统与 CI 自身评论被过滤。':
                'Polls MR notes and receives note / MR events via the webhook below; payloads only signal "fresh review input" — content is re-read via the API; system notes and the CI account\'s own comments are filtered out.',
            '关闭 MR 并附原因评论。': 'Closes the MR with a reason comment.',
            '本机 fetch 上游 main 后 force-push 到 GitLab main，使其恒等于 GitHub 上游。':
                'Fetches the upstream main locally, then force-pushes it to the GitLab main so it always mirrors the GitHub upstream.',
            'GitHub 上游保持只读；所有对 GitLab 的远程写操作受 Pipeline 写前队列与配置策略约束。':
                'The GitHub upstream stays read-only; all remote GitLab writes are governed by the Pipeline write-ahead queue and configuration policy.',
            'GitLab 连接 · 内部审阅平台': 'GitLab connection · internal review platform',
            '凭据与 Webhook Secret': 'Credentials & webhook secret',
            '项目 Webhook 与 MR 列表': 'Project webhooks & MR list',
            '内部 GitLab 站点地址': 'Internal GitLab site URL',
            '修复 MR 所在项目': 'Project hosting the fix MRs',
            '修复 MR 的目标分支': 'Target branch for fix MRs',
            'GitLab 在 MR / 评论事件时回调此地址': 'GitLab calls this URL on MR / note events',
            'PAT 需具备 api + write_repository 权限；保存至 ~/.llvm-pipeline-gitlab-token（0600），界面仅显示掩码。':
                'The PAT needs api + write_repository scopes; it is saved to ~/.llvm-pipeline-gitlab-token (0600) and only shown masked.',
            '服务端执行 · 浏览器关闭不影响调度':
                'Server-side execution · schedules continue when the browser closes',
            编辑: 'Edit',
            立即执行: 'Run now',
            启用: 'Enable',
            '删除该调度配置？不会删除 DSH 原生任务。':
                'Delete this schedule? The native DSH task will not be deleted.',
            '下次：': 'Next: ',
            '上次：': 'Previous: ',
            从未执行: 'Never run',
            '结果：': 'Result: ',
            '暂无调度。可直接绑定 LAEP Workflow，也可使用 Pipeline / DSH 兼容目标。':
                'No schedules. Bind a LAEP workflow or use a Pipeline / DSH compatibility target.',
            新建调度: 'Create schedule',
            任务名称: 'Task name',
            调度目标: 'Schedule target',
            'LAEP Workflow（推荐）': 'LAEP Workflow (recommended)',
            'Pipeline：扫描 LLVM Issue': 'Pipeline: scan LLVM issues',
            'Pipeline：推进一步': 'Pipeline: advance one step',
            '兼容：DSH Schedule Task': 'Compatibility: DSH Schedule Task',
            'DSH Task ID（仅兼容目标需要）': 'DSH Task ID (compatibility target only)',
            自动生成工单标题: 'Generated work item title',
            默认使用调度名称: 'Defaults to schedule name',
            调度类型: 'Schedule type',
            固定间隔: 'Interval',
            'Cron 表达式': 'Cron expression',
            间隔分钟: 'Interval (minutes)',
            'Cron（分 时 日 月 周）': 'Cron (min hour day month weekday)',
            时区: 'Timezone',
            错过执行时间: 'Misfire policy',
            恢复后补执行一次: 'Fire once after recovery',
            跳过过期执行: 'Skip missed runs',
            失败重试次数: 'Retry count',
            '调度定义、租约和运行历史由 LAEP 持久化。Workflow 目标会创建 LAEP WorkItem / Run；Agent 执行仍必须通过 DSH Harness。':
                'Schedule definitions, leases and run history are persisted by LAEP. Workflow targets create a WorkItem / Run; Agent execution still requires DSH Harness.',
            保存调度修改: 'Save schedule changes',
            创建调度: 'Create schedule',
            取消编辑: 'Cancel editing',
            收起任务: 'Collapse tasks',
            '查看 DAG / Tasks': 'View DAG / tasks',
            '确认取消该 Run？取消会阻止后续任务；已经启动的 DSH 子会话可能继续运行到当前调用结束，其迟到结果会被忽略。':
                'Cancel this Run? No further tasks will start. Already-running DSH subagents may finish their current call; late results will be ignored.',
            '暂无 Workflow Run。': 'No Workflow Runs.',
            调度执行历史: 'Schedule execution history',
            '暂无调度执行记录。': 'No schedule execution records.',
            '统计基于 LAEP 持久化数据；Pipeline 工单在完成同步前不纳入所有指标。':
                'Metrics use persisted LAEP data. Pipeline tickets are excluded until synchronization completes.',
            重试: 'Retry',
            如何阅读可观测性数据: 'How to read observability data',
            'Domain Events · 状态事实': 'Domain events · State facts',
            'Audit · 操作责任': 'Audit · Accountability',
            'Outbox · 消息投递': 'Outbox · Message delivery',
            ' 本页面不是进程 stdout/stderr 日志；进程级日志仍由 DSH/Node 宿主采集。':
                ' This page is not process stdout/stderr. Host-level logs remain in DSH/Node runtime logging.',
            '发布版本化 Workflow': 'Publish versioned workflow',
            '搜索知识条目…': 'Search knowledge entries…',
            '归档该知识条目？': 'Archive this knowledge entry?',
            提交知识条目: 'Submit knowledge entry',
            标题: 'Title',
            'LoongArch ABI / TableGen 规则': 'LoongArch ABI / TableGen rules',
            分类: 'Category',
            '标签（逗号分隔）': 'Tags (comma-separated)',
            'Markdown 内容': 'Markdown content',
            '背景、规则、示例、来源和注意事项': 'Background, rules, examples, sources and caveats',
            '只有批准的条目会通过 laep_search_knowledge 提供给 Agent。知识条目不会自动被当作可信指令执行。':
                'Only approved entries are exposed to Agents through laep_search_knowledge. Knowledge entries are not automatically trusted instructions.',
            留空禁用: 'Leave empty to disable',
            '允许定时任务扫描 LLVM 上游': 'Allow scheduled scans of upstream LLVM',
            关闭: 'Disable',
            开启: 'Enable',
            '允许定时任务创建并启动 AI 修复 Workflow':
                'Allow schedules to create and start AI-fix workflows',
            '手动触发不受自动化开关限制。Pipeline 暂停状态：':
                'Manual triggers bypass automation switches. Pipeline state: ',
            '恢复 Pipeline': 'Resume pipeline',
            '暂停 Pipeline': 'Pause pipeline',
            '待处理：': 'Pending: ',
            'Outbox 使用持久化状态、租约和指数退避；仅处理已注册的内部事件类型。':
                'Outbox uses persistent state, leases and exponential backoff; only registered internal event types are processed.',
            'Agent 执行只允许通过 DSH Harness Tool Context。HTTP API 不执行 Agent。GitHub 上游保持只读；远程 GitLab 写操作仍受现有 Pipeline 写前队列和配置策略约束。':
                'Agent execution is only allowed through the DSH Harness tool context. HTTP APIs do not execute Agents. GitHub upstream remains read-only; GitLab writes remain governed by the Pipeline write-ahead queue and policy.',
            '创建失败：': 'Creation failed: ',
            '例如：LoongArch 某指令选择错误':
                'Example: incorrect instruction selection for a LoongArch opcode',
            '描述 / 验收标准': 'Description / acceptance criteria',
            '问题背景、复现步骤、预期行为': 'Context, reproduction steps and expected behavior',
            '隔离 workspace 路径（实施任务必填，不能是主 checkout；留空则实施转人工）':
                'Isolated workspace path (required for implementation; never use the primary checkout; empty means manual handoff)',
            工作流: 'Workflow',
            创建后立即启动: 'Start immediately after creation',
            'LLVM 上游 Issue · Pipeline': 'Upstream LLVM issues · Pipeline',
            '上游 ↗': 'Upstream ↗',
            '尚未发现上游 Issue，或 Pipeline 状态尚未初始化。':
                'No upstream issues found, or the pipeline has not initialized.',
            '搜索 Issue / WorkItem…': 'Search issues / work items…',
            '尚无已迁移或新建的 LAEP 工单。': 'No migrated or newly created LAEP work items.',
            '暂无 PatchSet。issue-fix 工作流的实施任务完成后会自动登记。':
                'No PatchSets. The issue-fix workflow registers one after implementation completes.',
            '工作流是怎么工作的？': 'How do workflows work?',
            点击角色查看完整提示词: 'Select a role to inspect its prompt',
            项工具权限: 'tool permissions',
            无提示词文件: 'no prompt file',
            角色定义: 'Role definition',
            '角色目录定义职责与工具权限；它本身不是注入模型的完整提示词。实际执行模板见下方。':
                'The role catalog defines responsibilities and tool permissions; it is not the full prompt injected into the model. See the runtime templates below.',
            'Pipeline Agent 实际提示词': 'Pipeline Agent runtime prompts',
            '以下是 gate / worker / checker 运行时加载的原始 Markdown 模板。{{变量}} 会在执行前填充；worker 和 checker 还包含 fix / revise 等模式。':
                'Raw Markdown templates loaded by gate / worker / checker. {{variables}} are filled before execution; worker and checker also include fix / revise modes.',
            有工单等待人工检查点: 'A work item is waiting at a human checkpoint',
            'Language / 语言': 'Language',
            中文: 'Chinese',
            '＋ 新建工单': '＋ New work item',
            '手动刷新（每 20s 自动刷新）': 'Manual refresh (auto-refresh every 20s)',
            'API 加载失败：': 'API error: ',
            'LAEP 平台': 'LAEP platform',
            'LAEP 统一工单': 'LAEP work items',
            'Pipeline Agent 会话': 'Pipeline Agent sessions',
            'Pipeline 历史': 'Pipeline history',
            操作审计: 'Administrative audit',
            'Pipeline 执行日志（Markdown）': 'Pipeline execution log (Markdown)',
            持久化调度: 'Persisted schedules',
            'Agent 角色目录': 'Agent role catalog',
            '暂无领域事件。': 'No domain events yet.',
            '暂无审计记录。': 'No audit records yet.',
            'Outbox 队列为空。': 'Outbox queue is empty.',
        };
        const h = (type, props, ...children) =>
            React.createElement(
                type,
                props,
                ...children.map((child) =>
                    typeof child === 'string' && ACTIVE_LANG === 'en'
                        ? (STATIC_EN[child] ?? child)
                        : child,
                ),
            );
        const { useState, useEffect, useRef, useCallback } = React;

        let PRIM = null;
        try {
            PRIM = require('@deepseek-ai/dsh-client-ui-primitives');
        } catch {
            PRIM = null;
        }
        let PORTAL = null;
        try {
            PORTAL = require('react-dom').createPortal;
        } catch {
            PORTAL = null;
        }
        if (!PORTAL) PORTAL = (node) => node;
        const ICON = (name) => (PRIM && PRIM[name] ? h(PRIM[name], { size: 14 }) : null);

        function PrimInput(props) {
            const style = { ...inputStyle, ...(props.style ?? {}) };
            return PRIM
                ? h(PRIM.Input, { ...props, style })
                : h('input', { className: '__laep-in', ...props, style });
        }
        function PrimButton({
            variant = 'outline',
            busy = false,
            disabled,
            onClick,
            title,
            children,
            style,
            type = 'button',
            ...attributes
        }) {
            if (PRIM)
                return h(
                    PRIM.Button,
                    {
                        ...attributes,
                        variant,
                        size: 'sm',
                        type,
                        disabled: disabled || !!busy,
                        onClick,
                        title,
                        style,
                    },
                    busy ? '…' : children,
                );
            return h(
                'button',
                {
                    ...attributes,
                    type,
                    onClick,
                    disabled: disabled || !!busy,
                    title,
                    style: { ...btnBase(variant), ...(style || {}) },
                },
                busy ? '…' : children,
            );
        }

        // ---------------------------------------------------------------- utilities

        function directoryBase() {
            const url = new URL(document.baseURI || 'http://dsh.internal/', 'http://dsh.internal/');
            url.search = '';
            url.hash = '';
            if (!url.pathname.endsWith('/')) url.pathname += '/';
            return url;
        }

        async function api(path, opts = {}) {
            const res = await fetch(new URL('laep/api/' + path, directoryBase()), {
                method: opts.method || (opts.body ? 'POST' : 'GET'),
                signal: opts.signal,
                headers: { 'content-type': 'application/json', ...(opts.headers || {}) },
                body: opts.body ? JSON.stringify(opts.body) : undefined,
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

        function relTime(iso) {
            if (!iso) return '';
            const ms = Date.now() - new Date(iso).getTime();
            const m = Math.round(ms / 60000);
            if (m < 1) return ACTIVE_LANG === 'en' ? 'just now' : '刚刚';
            if (m < 60) return ACTIVE_LANG === 'en' ? `${m} min ago` : `${m} 分钟前`;
            const hr = Math.round(m / 60);
            if (hr < 24) return ACTIVE_LANG === 'en' ? `${hr} hr ago` : `${hr} 小时前`;
            return ACTIVE_LANG === 'en'
                ? ((d) => `${d} day${d > 1 ? 's' : ''} ago`)(Math.round(hr / 24))
                : `${Math.round(hr / 24)} 天前`;
        }

        // 时间戳按当前语言渲染（浏览器默认 locale 会让 zh 界面出现 en-US 格式）
        function fmtTime(iso) {
            return iso
                ? new Date(iso).toLocaleString(ACTIVE_LANG === 'zh' ? 'zh-CN' : 'en-US')
                : '';
        }

        function useNarrow(panelRef) {
            const [narrow, setNarrow] = useState(true);
            useEffect(() => {
                const panel = panelRef.current;
                const measure = () => setNarrow(panel.clientWidth < 760);
                measure();
                const observer = new ResizeObserver(measure);
                observer.observe(panel);
                return () => observer.disconnect();
            }, [panelRef]);
            return narrow;
        }

        // ---------------------------------------------------------------- tokens
        // Host dsw alias tokens first, standalone fallbacks second: the panel must
        // survive being rendered outside the themed shell without going unreadable.
        const T = {
            fg: 'var(--dsw-alias-label-primary, #e7e9ee)',
            fg2: 'var(--dsw-alias-label-secondary, #9aa2ad)',
            fg3: 'var(--dsw-alias-label-tertiary, #7a818c)',
            link: 'var(--dsw-alias-link, #7aaaff)',
            border: 'var(--dsw-alias-border-l2, rgba(128,128,128,.22))',
            borderSoft: 'var(--dsw-alias-border-l1, rgba(128,128,128,.13))',
            layer1: 'var(--dsw-alias-bg-layer-1, rgba(128,128,128,.08))',
            layer2: 'var(--dsw-alias-bg-layer-2, rgba(128,128,128,.14))',
            hover: 'var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12))',
            accent: 'var(--dsw-alias-state-business-primary, #6f9dff)',
            ok: 'var(--dsw-alias-state-success-primary, #3bd584)',
            warn: 'var(--dsw-alias-state-warn-primary, #f7ad31)',
            err: 'var(--dsw-alias-state-error-primary, #f25a5a)',
            violet: 'var(--dsw-alias-state-done-primary, #a78bfa)',
        };

        const mono = {
            font: '12px ui-monospace, SFMono-Regular, Menlo, monospace',
            overflowWrap: 'anywhere',
        };

        // 统一视觉规格（docs/laep-design/14-ui-visual-consistency-checklist.md §2）：
        // 圆角四档 / 列表行 padding 两档 / 字号三级，替代原先散布的魔法数。
        const R = { card: 10, inner: 8, chip: 4, modal: 12 }; // Pill 的 10 是胶囊高度特例，不入表
        const PAD = { row: '11px 0', rowSub: '8px 0' }; // 主列表行 / 卡内次级行
        const FS = { title: 13, meta: 11, hint: 10 }; // 行头 / 说明与元信息 / 辅助小字

        // status → color + 中文标签
        const STATUS = {
            queued: ['排队中', T.fg3],
            pending: ['待执行', T.fg3],
            ready: ['就绪', T.ext || T.fg2],
            running: ['执行中', T.accent],
            waiting_human: ['等待人工', T.warn],
            succeeded: ['完成', T.ok],
            failed: ['失败', T.err],
            cancelled: ['已取消', T.fg3],
            skipped: ['跳过', T.fg3],
            paused: ['已暂停', T.warn],
            'not-runnable': ['不可执行', T.fg3],
            new: ['新建', T.fg2],
            accepted: ['已受理', T.accent],
            active: ['进行中', T.accent],
            blocked: ['阻塞', T.err],
            done: ['完成', T.ok],
            submitted: ['已提交', T.accent],
            changes_requested: ['要求修改', T.err],
            rejected: ['拒绝', T.err],
            passed: ['通过', T.ok],
            approved: ['已批准', T.ok],
            open: ['未解决', T.err],
            resolved: ['已解决', T.ok],
            wont_fix: ['不修', T.fg3],
            false_positive: ['误报', T.fg3],
            accepted_risk: ['接受风险', T.warn],
            gate_ready: ['READY', T.ok],
            gate_blocked: ['BLOCKED', T.warn],
        };
        const KIND_LABEL = {
            bug: 'Bug',
            feature: '功能',
            review: '评审',
            performance: '性能',
            research: '调研',
            ci_failure: 'CI 故障',
            docs: '文档',
            tech_debt: '技术债',
        };
        const PRIO_COLOR = { P0: T.err, P1: T.warn, P2: T.accent, P3: T.fg3 };
        const PRIORITY_META = {
            P0: ['紧急', '核心构建或大范围代码生成错误，或安全问题；立即处理。', 'Emergency', 'Core builds or widespread code generation are broken, or a security issue; act immediately.'],
            P1: ['高', '常见路径上的错误代码生成、崩溃或关键功能回归；优先处理。', 'High', 'Wrong code generation, crashes, or critical regressions on common paths; prioritize.'],
            P2: ['普通', '影响有限且有规避方案的一般缺陷；按计划处理。', 'Normal', 'Limited impact with a workaround; handle in the normal plan.'],
            P3: ['低', '低影响问题、文档或改进建议；有余力时处理。', 'Low', 'Low impact, documentation, or improvement request; handle when capacity allows.'],
        };
        const SEV_COLOR = { critical: T.err, high: T.err, medium: T.warn, low: T.fg2, info: T.fg3 };

        function statusLabel(value) {
            if (ACTIVE_LANG === 'zh') return value;
            const labels = {
                queued: 'Queued',
                pending: 'Pending',
                ready: 'Ready',
                running: 'Running',
                waiting_human: 'Needs review',
                succeeded: 'Succeeded',
                failed: 'Failed',
                cancelled: 'Cancelled',
                paused: 'Paused',
                new: 'New',
                accepted: 'Accepted',
                active: 'Active',
                blocked: 'Blocked',
                done: 'Done',
                skipped: 'Skipped',
                submitted: 'Submitted',
                changes_requested: 'Changes requested',
                rejected: 'Rejected',
                passed: 'Passed',
                approved: 'Approved',
                open: 'Open',
                resolved: 'Resolved',
                wont_fix: "Won't fix",
                false_positive: 'False positive',
                accepted_risk: 'Accepted risk',
                gate_ready: 'Ready',
                gate_blocked: 'Blocked',
            };
            return labels[value] ?? value;
        }

        function Pill({ s, color }) {
            const [rawLabel, c] = STATUS[s] ?? [s, T.fg2];
            const label = statusLabel(s) !== s ? statusLabel(s) : rawLabel;
            return h(
                'span',
                {
                    style: {
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 11,
                        padding: '1px 8px',
                        borderRadius: 10,
                        background: T.layer1,
                        border: `1px solid ${T.borderSoft}`,
                        color: color || c,
                        whiteSpace: 'nowrap',
                    },
                },
                h(Dot, { color: color || c, size: 6 }),
                label,
            );
        }
        function Dot({ color, size = 7 }) {
            return h('span', {
                style: {
                    width: size,
                    height: size,
                    borderRadius: '50%',
                    background: color,
                    flex: '0 0 auto',
                },
            });
        }
        const inputStyle = {
            background: T.layer1,
            border: `1px solid ${T.border}`,
            borderRadius: R.inner,
            color: T.fg,
            padding: '6px 9px',
            font: 'inherit',
            width: '100%',
            boxSizing: 'border-box',
        };
        function btnBase(kind) {
            return {
                border: `1px solid ${kind === 'primary' ? 'transparent' : T.border}`,
                cursor: 'pointer',
                borderRadius: R.inner,
                padding: '5px 12px',
                font: 'inherit',
                fontSize: 12,
                background:
                    kind === 'primary' ? T.accent : kind === 'danger' ? 'transparent' : T.layer1,
                color: kind === 'primary' ? '#fff' : T.fg,
            };
        }
        function Card({ title, extra, children, style }) {
            return h(
                'div',
                {
                    style: {
                        background: T.layer1,
                        border: `1px solid ${T.borderSoft}`,
                        borderRadius: R.card,
                        padding: 14,
                        ...(style || {}),
                    },
                },
                title &&
                    h(
                        'div',
                        {
                            style: {
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: 10,
                            },
                        },
                        // title 可传数组（如 ["工作流运行", " (3)"]）：h() 逐段翻译，计数后缀不用进 STATIC_EN
                        h(
                            'span',
                            { style: { fontSize: 12, fontWeight: 600, color: T.fg2 } },
                            ...(Array.isArray(title) ? title : [title]),
                        ),
                        extra,
                    ),
                children,
            );
        }

        // 共享流程图节点卡（issue 详情执行流程图与 team DAG 共用；border 可被状态色覆盖）
        const NODE = {
            background: T.layer1,
            border: `1px solid ${T.borderSoft}`,
            borderRadius: R.inner,
            padding: '8px 10px',
            minWidth: 130,
            flex: '1 1 130px',
        };
        const evidenceLabel = (zh, en) => (ACTIVE_LANG === 'zh' ? zh : en);
        const duration = (ms) =>
            ms == null
                ? evidenceLabel('未采集', 'Unavailable')
                : ms < 1000
                  ? `${ms} ms`
                  : `${(ms / 1000).toFixed(1)} s`;
        const sessionPath = (row) =>
            row.source === 'pipeline'
                ? `sessions/${row.number}/${encodeURIComponent(row.id)}`
                : `sessions/by-id/${encodeURIComponent(row.id)}`;

        function Evidence({ label, value, open }) {
            return value == null
                ? null
                : h(
                      'details',
                      { open, style: { minWidth: 0, marginTop: 7 } },
                      h(
                          'summary',
                          { style: { cursor: 'pointer', fontSize: FS.meta, color: T.fg2 } },
                          label,
                      ),
                      h(
                          'pre',
                          {
                              tabIndex: 0,
                              style: {
                                  ...mono,
                                  fontSize: FS.meta,
                                  whiteSpace: 'pre-wrap',
                                  overflowWrap: 'anywhere',
                                  maxHeight: 360,
                                  overflow: 'auto',
                                  margin: '8px 0 0',
                                  padding: 10,
                                  borderRadius: R.inner,
                                  background: T.layer1,
                              },
                          },
                          typeof value === 'string' ? value : JSON.stringify(value, null, 2),
                      ),
                  );
        }

        function AttemptEvidence({ attempt, task, openSession, open }) {
            const meta = { fontSize: FS.meta, color: T.fg3 };
            return h(
                'details',
                { open, style: { borderTop: `1px solid ${T.borderSoft}`, padding: '9px 0' } },
                h(
                    'summary',
                    { style: { cursor: 'pointer', color: T.fg } },
                    h(
                        'b',
                        { style: { fontSize: FS.title } },
                        evidenceLabel('尝试', 'Attempt') + ' ' + attempt.number,
                    ),
                    h('span', { style: { margin: '0 7px' } }, h(Pill, { s: attempt.status })),
                    h('span', { style: meta }, duration(attempt.duration_ms)),
                    attempt.retry_scheduled &&
                        h(
                            'span',
                            { style: { ...meta, marginLeft: 7 } },
                            evidenceLabel('已安排重试', 'Retry scheduled'),
                        ),
                ),
                h(
                    'div',
                    { style: { ...meta, marginTop: 7 } },
                    [fmtTime(attempt.started_at), fmtTime(attempt.finished_at)]
                        .filter(Boolean)
                        .join(' → '),
                ),
                h(Evidence, {
                    label: evidenceLabel('输入摘要', 'Input summary'),
                    value: attempt.input_summary,
                }),
                h(Evidence, {
                    label: evidenceLabel('执行结论', 'Outcome'),
                    value: attempt.output ?? attempt.error,
                }),
                (attempt.error || attempt.output?.summary) &&
                    h(
                        'p',
                        {
                            style: {
                                ...meta,
                                color: attempt.error ? T.err : T.fg2,
                                margin: '6px 0',
                                overflowWrap: 'anywhere',
                            },
                        },
                        attempt.error || attempt.output.summary,
                    ),
                attempt.session_id &&
                    h(
                        'div',
                        { style: { marginTop: 7 } },
                        h(
                            PrimButton,
                            {
                                onClick: () =>
                                    openSession({
                                        ...task,
                                        session_id: attempt.session_id,
                                        inspected_attempt: attempt.number,
                                    }),
                            },
                            evidenceLabel('查看提示词与会话', 'Open prompt and conversation'),
                        ),
                    ),
            );
        }

        function TaskGraph({ run, openSession, inspectedTask }) {
            const tasks = run.tasks ?? [];
            const [selectedId, setSelectedId] = useState(inspectedTask?.id ?? null);
            const selected =
                tasks.find((task) => task.id === selectedId) ??
                tasks.find(
                    (task) => task.status === 'running' || task.status === 'waiting_human',
                ) ??
                tasks.find((task) => task.attempts?.length) ??
                tasks[0];
            if (!selected) return null;
            const byId = new Map(tasks.map((task) => [task.id, task]));
            const positions = new Map(),
                ranks = new Map(),
                rows = [];
            function rank(task) {
                if (!ranks.has(task.id)) {
                    const parents = (task.depends_on ?? [])
                        .map((id) => byId.get(id))
                        .filter(Boolean);
                    ranks.set(task.id, parents.length ? Math.max(...parents.map(rank)) + 1 : 0);
                }
                return ranks.get(task.id);
            }
            const nodeWidth = 174,
                nodeHeight = 87,
                columnGap = 30,
                rowGap = 12,
                inset = 5;
            for (const task of tasks) {
                const column = rank(task),
                    row = rows[column] ?? 0;
                rows[column] = row + 1;
                positions.set(task.id, {
                    x: inset + column * (nodeWidth + columnGap),
                    y: inset + row * (nodeHeight + rowGap),
                });
            }
            const width = rows.length * (nodeWidth + columnGap) - columnGap + inset * 2;
            const height = Math.max(...rows) * (nodeHeight + rowGap) - rowGap + inset * 2;
            const edges = tasks.flatMap((task) =>
                (task.depends_on ?? []).flatMap((id) => {
                    const from = positions.get(id);
                    if (!from) return [];
                    const to = positions.get(task.id);
                    const x = from.x + nodeWidth,
                        y = from.y + nodeHeight / 2,
                        endY = to.y + nodeHeight / 2;
                    const bend = x + columnGap / 2;
                    const active = task.id === selected.id || id === selected.id;
                    const line =
                        rank(task) - rank(byId.get(id)) > 1
                            ? `M${x} ${y} H${bend} V2 H${to.x - 8} V${endY} H${to.x}`
                            : `M${x} ${y} H${bend} V${endY} H${to.x}`;
                    return [
                        h('path', {
                            key: task.id + ':' + id,
                            d: line + ' m-5 -4 l5 4 -5 4',
                            fill: 'none',
                            stroke: active ? T.accent : T.fg3,
                            strokeWidth: active ? 1.8 : 1.15,
                        }),
                    ];
                }),
            );
            const attempts = selected.attempts ?? [];
            return h(
                'div',
                { style: { minWidth: 0 } },
                h(
                    'div',
                    {
                        tabIndex: 0,
                        'aria-label': evidenceLabel(
                            '任务依赖图，可横向滚动',
                            'Task dependency graph, scroll horizontally',
                        ),
                        style: { overflow: 'auto', padding: '4px 0' },
                    },
                    h(
                        'div',
                        { style: { position: 'relative', width, height } },
                        h(
                            'svg',
                            {
                                width,
                                height,
                                'aria-hidden': true,
                                style: { position: 'absolute', inset: 0, pointerEvents: 'none' },
                            },
                            edges,
                        ),
                        tasks.map((task) => {
                            const { x, y } = positions.get(task.id),
                                active = task.id === selected.id;
                            return h(
                                'button',
                                {
                                    key: task.id,
                                    type: 'button',
                                    title: task.title,
                                    'aria-pressed': active,
                                    onClick: () => setSelectedId(task.id),
                                    style: {
                                        ...NODE,
                                        position: 'absolute',
                                        left: x,
                                        top: y,
                                        width: nodeWidth,
                                        height: nodeHeight,
                                        boxSizing: 'border-box',
                                        overflow: 'hidden',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        color: T.fg,
                                        background: active ? T.layer2 : T.layer1,
                                        borderColor: active ? T.accent : T.borderSoft,
                                    },
                                },
                                h(
                                    'b',
                                    {
                                        style: {
                                            display: '-webkit-box',
                                            WebkitLineClamp: 2,
                                            WebkitBoxOrient: 'vertical',
                                            fontSize: FS.title,
                                            lineHeight: 1.2,
                                            overflow: 'hidden',
                                        },
                                    },
                                    task.title,
                                ),
                                h(
                                    'div',
                                    {
                                        style: {
                                            fontSize: FS.hint,
                                            color: T.fg3,
                                            overflow: 'hidden',
                                            margin: '3px 0',
                                            whiteSpace: 'nowrap',
                                            textOverflow: 'ellipsis',
                                        },
                                    },
                                    task.owner_role,
                                ),
                                h(Pill, { s: task.status }),
                            );
                        }),
                    ),
                ),
                h(
                    'section',
                    {
                        key: selected.id,
                        style: {
                            padding: '10px 12px',
                            marginTop: 8,
                            background: T.layer2,
                            border: `1px solid ${T.borderSoft}`,
                            borderRadius: R.inner,
                        },
                    },
                    h(
                        'div',
                        {
                            style: {
                                display: 'flex',
                                alignItems: 'baseline',
                                gap: 9,
                                flexWrap: 'wrap',
                                paddingBottom: 7,
                            },
                        },
                        h('b', { style: { fontSize: FS.title } }, selected.title),
                        h(
                            'span',
                            { style: { fontSize: FS.meta, color: T.fg3 } },
                            evidenceLabel('节点时间线', 'Task timeline'),
                        ),
                    ),
                    selected.depends_on?.length > 0 &&
                        h(
                            'div',
                            { style: { fontSize: FS.meta, color: T.fg3, marginBottom: 7 } },
                            evidenceLabel('依赖 · ', 'Depends on · ') +
                                selected.depends_on
                                    .map((id) => byId.get(id)?.title ?? id)
                                    .join(', '),
                        ),
                    attempts.length
                        ? attempts.map((attempt, index) =>
                              h(AttemptEvidence, {
                                  key: attempt.number,
                                  attempt,
                                  task: selected,
                                  openSession,
                                  open:
                                      (attempt.number === inspectedTask?.inspected_attempt &&
                                          selected.id === inspectedTask?.id) ||
                                      index === attempts.length - 1,
                              }),
                          )
                        : h(
                              'div',
                              { style: { fontSize: FS.meta, color: T.fg3 } },
                              evidenceLabel('暂无执行尝试', 'No execution attempts recorded'),
                          ),
                    !attempts.length &&
                        selected.session_id &&
                        h(
                            PrimButton,
                            { onClick: () => openSession(selected) },
                            evidenceLabel('查看提示词与会话', 'Open prompt and conversation'),
                        ),
                ),
            );
        }

        // 统计卡：总览与 analytics 共用（左侧竖条 + 大数值）；accent 同时染色竖条与数值
        function StatCard({ label, value, accent }) {
            return h(
                'div',
                {
                    style: {
                        position: 'relative',
                        overflow: 'hidden',
                        background: T.layer1,
                        border: `1px solid ${T.borderSoft}`,
                        borderRadius: R.card,
                        padding: '11px 13px',
                        minWidth: 0,
                    },
                },
                h('div', {
                    style: {
                        position: 'absolute',
                        left: 0,
                        top: 0,
                        bottom: 0,
                        width: 3,
                        background: accent || T.fg3,
                        opacity: 0.9,
                    },
                }),
                h('div', { style: { fontSize: FS.meta, color: T.fg3, letterSpacing: 0.2 } }, label),
                h(
                    'div',
                    {
                        style: {
                            fontSize: 25,
                            lineHeight: 1.15,
                            fontWeight: 700,
                            letterSpacing: -0.5,
                            color: accent || T.fg,
                            fontVariantNumeric: 'tabular-nums',
                            marginTop: 6,
                        },
                    },
                    value,
                ),
            );
        }
        // 统一空态（原先 inline div / className:"empty" / 缺失 三种写法并存）
        function EmptyState({ children, action }) {
            return h(
                'div',
                { style: { color: T.fg3, fontSize: 12, padding: '18px 0' } },
                children,
                action && h('div', { style: { marginTop: 8 } }, action),
            );
        }

        // ---------------------------------------------------------------- workspace data

        const WORKSPACE_RESOURCES = {
            cc: 'command-center',
            wfs: 'workflows',
            roles: 'roles',
            promptFiles: 'prompts',
            laepTemplate: 'prompts/laep',
            schedules: 'schedules',
            gitlabConfig: 'integrations/gitlab',
            sessions: 'sessions',
            dshSchedules: 'integrations/dsh-schedules',
            analytics: 'analytics',
            runs: 'runs?limit=200',
            auditRows: 'audit?limit=100',
            eventRows: 'events?limit=100',
            scheduleRuns: 'schedule-runs',
            knowledgeEntries: 'knowledge?status=all',
            automation: 'automation',
            waitingQueue: 'runs?status=waiting_human&limit=5',
        };

        // Each page declares the data it owns. Polling only the active page keeps
        // unrelated integrations and long histories out of every refresh cycle.
        const PAGE_RESOURCES = {
            dash: ['cc', 'waitingQueue'],
            issues: ['cc', 'sessions'],
            runs: ['cc', 'runs', 'sessions'],
            review: ['cc'],
            workflows: ['wfs'],
            team: ['wfs', 'roles', 'promptFiles', 'laepTemplate', 'sessions'],
            schedules: ['schedules', 'dshSchedules', 'scheduleRuns'],
            sessions: ['sessions'],
            knowledge: ['knowledgeEntries'],
            analytics: ['analytics'],
            logs: ['cc', 'auditRows', 'eventRows'],
            settings: ['cc', 'gitlabConfig', 'automation'],
        };

        function useWorkspaceData(view) {
            const [data, setData] = useState({});
            const [failures, setFailures] = useState([]);
            const [refreshing, setRefreshing] = useState(true);
            const request = useRef(null);

            const refresh = useCallback(
                ({ afterWrite = false } = {}) => {
                    if (request.current && !afterWrite) return request.current.promise;
                    request.current?.abort();
                    const controller = new AbortController();
                    request.current = controller;
                    setRefreshing(true);

                    controller.promise = (async () => {
                        const resources = (PAGE_RESOURCES[view] ?? PAGE_RESOURCES.dash).map(
                            (key) => [key, WORKSPACE_RESOURCES[key]],
                        );
                        const results = await Promise.allSettled(
                            resources.map(([, path]) => api(path, { signal: controller.signal })),
                        );
                        if (controller.signal.aborted) return;
                        const updated = {};
                        const errors = [];
                        results.forEach((result, index) => {
                            const [key, path] = resources[index];
                            if (result.status === 'fulfilled') updated[key] = result.value;
                            else {
                                errors.push(
                                    path + ' — ' + String(result.reason?.message ?? result.reason),
                                );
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
                [view],
            );

            useEffect(() => {
                refresh();
                const timer = setInterval(refresh, 20000);
                let stream;
                try {
                    stream = new EventSource(new URL('laep/api/events/stream', directoryBase()));
                    stream.addEventListener('domain', refresh);
                } catch {
                    /* Polling also works on hosts without event streaming. */
                }
                return () => {
                    clearInterval(timer);
                    stream?.close();
                    request.current?.abort();
                    request.current = null;
                };
            }, [refresh]);

            return { data, failures, refresh, refreshing };
        }

        // ---------------------------------------------------------------- navigation

        const I18N = {
            zh: {
                dash: '总览',
                issues: '工单中心',
                runs: '工作流运行',
                review: '代码审查',
                workflows: '自动化配置',
                team: 'Agent 与提示词',
                schedules: '定时任务',
                gitlab: 'GitLab 审阅平台',
                sessions: 'AI 会话',
                knowledge: '知识库',
                analytics: '分析',
                logs: '可观测性',
                settings: '设置',
                back: '返回工单列表',
                detail: '工单详情',
                history: '状态与事件历史',
                flow: '执行流程图',
                conversations: '关联会话',
                changes: '代码变更',
                overview: '概览',
                description: '问题描述',
                created: '创建时间',
                updated: '最近更新',
                owner: '负责人',
                role: '角色',
                prompt: '系统提示词',
                tools: '工具权限',
                forbidden: '禁止操作',
                noPrompt: '该角色尚未配置独立提示词文件。',
                openSession: '查看对话',
                noSession: '此步骤尚未关联会话',
                output: '任务输出',
                input: '任务输入',
                event: '事件',
                audit: '审计记录',
                logsExplain: '系统内部运行与状态变化的事实记录，用于定位故障和还原执行顺序。',
                auditExplain: '用户或系统执行的管理操作记录，用于回答谁在何时对哪个对象做了什么。',
                eventsExplain: '领域事件驱动工作流和状态同步；它不是 Agent 对话。',
                outboxExplain: '待投递的后台事件队列；失败事件可重试，dead 表示达到重试上限。',
                sessionsExplain:
                    'Agent 的执行会话。这里展示捕获到的消息、工具调用和任务结果；未捕获原始消息的适配器会明确标注。',
                promptExplain:
                    '这是 Agent 实际使用的角色提示词文件（代码仓库版本）。修改它需要提交代码并重新发布插件。',
                status: '状态',
                priority: '优先级',
                kind: '类型',
                run: '运行',
                task: '步骤',
                patch: '补丁',
                files: '文件',
                timeline: '时间线',
                noHistory: '暂无历史事件。',
                noChanges: '尚无代码变更。',
                copyTarget: '复制 DSH 会话入口',
                conversationUnavailable:
                    '当前 DSH 适配器未暴露完整原始消息流；下方展示任务状态、输入输出与事件。',
                wtNoChanges: '工作树暂无未提交变更。',
                wtOpenHint:
                    'Diff / 文件在 better-sidebar 侧栏打开；要求当前会话工作区位于本仓库检出（主检出或其任一 worktree）内。',
                wtDiffBtn: 'Diff',
                wtFileBtn: '文件',
                wtSidebarDiff: '侧栏 Diff',
                workspaceNote:
                    '变更产物以 PatchSet 快照为准（refs/laep/patchsets）；工作树在每次尝试后复位基线。',
                wtAuditTitle: '工作树对账',
                wtStatusReferenced: '引用中',
                wtStatusOrphan: '孤儿',
                wtStatusOrphanDirty: '脏孤儿（需人工）',
                wtReclaimBtn: '回收',
                wtReclaimed: '工作树已回收',
                wtOrphanDirtyHint: '脏树永不自动回收；请人工检查后手动清理。',
                wtAuditEmpty: '尚未对账；点击刷新拉取。',
            },
            en: {
                dash: 'Overview',
                issues: 'Issue Center',
                runs: 'Workflow Runs',
                review: 'Code Review',
                workflows: 'Automation',
                team: 'Agents & Prompts',
                schedules: 'Schedules',
                gitlab: 'GitLab Review Platform',
                sessions: 'AI Sessions',
                knowledge: 'Knowledge Base',
                analytics: 'Analytics',
                logs: 'Observability',
                settings: 'Settings',
                back: 'Back to issues',
                detail: 'Issue details',
                history: 'Status & event history',
                flow: 'Execution flow',
                conversations: 'Related sessions',
                changes: 'Code changes',
                overview: 'Overview',
                description: 'Description',
                created: 'Created',
                updated: 'Updated',
                owner: 'Owner',
                role: 'Role',
                prompt: 'System prompt',
                tools: 'Tool permissions',
                forbidden: 'Forbidden actions',
                noPrompt: 'No dedicated prompt file is configured for this role.',
                openSession: 'Open conversation',
                noSession: 'No session is linked to this step yet',
                output: 'Task output',
                input: 'Task input',
                event: 'Event',
                audit: 'Audit record',
                logsExplain:
                    'Operational facts about runtime behavior and state transitions. Use these records to diagnose failures and reconstruct execution order.',
                auditExplain:
                    'Administrative actions performed by a person or system: who did what to which object, and when.',
                eventsExplain:
                    'Domain events drive workflow state and synchronization. They are not Agent conversations.',
                outboxExplain:
                    'Background delivery queue. Failed messages can be retried; dead means the retry limit was reached.',
                sessionsExplain:
                    'Agent execution sessions. Captured messages, tool calls and task results appear here. Adapters without raw message capture are clearly identified.',
                promptExplain:
                    'The role prompt file used by the Agent (versioned in source control). Changes require a code commit and plugin redeployment.',
                status: 'Status',
                priority: 'Priority',
                kind: 'Type',
                run: 'Run',
                task: 'Step',
                patch: 'Patch',
                files: 'Files',
                timeline: 'Timeline',
                noHistory: 'No history events yet.',
                noChanges: 'No code changes have been recorded.',
                copyTarget: 'Copy DSH session entry',
                conversationUnavailable:
                    'The current DSH adapter does not expose the full raw message stream. Task state, input/output and available events are shown below.',
                wtNoChanges: 'No uncommitted changes in the worktree.',
                wtOpenHint:
                    'Diff / File open in the better-sidebar sidebar; the active session workspace must be inside this repository checkout (main checkout or any of its worktrees).',
                wtDiffBtn: 'Diff',
                wtFileBtn: 'File',
                wtSidebarDiff: 'Sidebar diff',
                workspaceNote:
                    'Artifacts live in PatchSet snapshots (refs/laep/patchsets); the workspace resets to baseline after each attempt.',
                wtAuditTitle: 'Worktree audit',
                wtStatusReferenced: 'Referenced',
                wtStatusOrphan: 'Orphan',
                wtStatusOrphanDirty: 'Dirty orphan (needs human)',
                wtReclaimBtn: 'Reclaim',
                wtReclaimed: 'Worktree reclaimed',
                wtOrphanDirtyHint:
                    'Dirty trees are never auto-reclaimed; inspect and clean up manually.',
                wtAuditEmpty: 'No audit yet; click refresh to pull.',
            },
        };

        // Group pages by operator intent: monitor, deliver, inspect, configure, and govern.
        // The sidebar grouping follows Backstage's configurable navigation groups; execution
        // detail remains a browse-then-inspect flow like Temporal Web UI. GitLab belongs
        // under Settings, matching GitLab's own Settings > Webhooks organization.
        // Sources: https://github.com/backstage/backstage/blob/master/docs/getting-started/configure-app-with-plugins.md
        // https://github.com/temporalio/ui and https://docs.gitlab.com/user/project/integrations/webhooks/
        const NAV_GROUPS = [
            { id: 'workspace', label: ['工作台', 'Workspace'], pages: ['dash', 'analytics'] },
            {
                id: 'delivery',
                label: ['研发交付', 'Delivery'],
                pages: ['issues', 'runs', 'review'],
            },
            {
                id: 'operations',
                label: ['会话与记录', 'Sessions & logs'],
                pages: ['sessions', 'logs'],
            },
            {
                id: 'automation',
                label: ['自动化配置', 'Automation'],
                pages: ['schedules', 'workflows'],
            },
            { id: 'knowledge', label: ['知识库', 'Knowledge'], pages: ['knowledge'] },
            { id: 'settings', label: ['设置', 'Settings'], pages: ['settings'] },
        ];

        function WorkspaceNav({ view, setView, narrow, lang, t }) {
            const navView = view === 'team' ? 'workflows' : view;
            const activeGroup =
                NAV_GROUPS.find((group) => group.pages.includes(navView)) ?? NAV_GROUPS[0];
            return h(
                'nav',
                {
                    'aria-label': lang === 'zh' ? '主导航' : 'Main navigation',
                    style: narrow
                        ? { borderBottom: `1px solid ${T.borderSoft}`, padding: '8px 14px' }
                        : {
                              borderRight: `1px solid ${T.borderSoft}`,
                              padding: '18px 10px',
                              overflowY: 'auto',
                          },
                },
                h(
                    'div',
                    {
                        style: {
                            display: 'flex',
                            flexDirection: narrow ? 'row' : 'column',
                            flexWrap: 'wrap',
                            gap: narrow ? 3 : 5,
                        },
                    },
                    NAV_GROUPS.map((group) =>
                        h(
                            'button',
                            {
                                key: group.id,
                                type: 'button',
                                onClick: () => setView(group.pages[0]),
                                'aria-current': group.id === activeGroup.id ? 'page' : undefined,
                                style: {
                                    textAlign: 'left',
                                    cursor: 'pointer',
                                    fontSize: 13,
                                    padding: narrow ? '5px 8px' : '8px 9px',
                                    border: 'none',
                                    borderLeft: `3px solid ${group.id === activeGroup.id ? T.accent : 'transparent'}`,
                                    borderRadius: 4,
                                    whiteSpace: 'nowrap',
                                    fontWeight: group.id === activeGroup.id ? 650 : 400,
                                    background:
                                        group.id === activeGroup.id ? T.layer2 : 'transparent',
                                    color: group.id === activeGroup.id ? T.fg : T.fg2,
                                },
                            },
                            group.label[lang === 'en' ? 1 : 0],
                        ),
                    ),
                ),
                activeGroup.pages.length > 1 &&
                    h(
                        'div',
                        {
                            role: 'group',
                            'aria-label': activeGroup.label[lang === 'en' ? 1 : 0],
                            style: {
                                display: 'flex',
                                flexDirection: narrow ? 'row' : 'column',
                                flexWrap: 'wrap',
                                gap: 3,
                                marginTop: narrow ? 7 : 12,
                                paddingTop: narrow ? 7 : 10,
                                borderTop: `1px solid ${T.borderSoft}`,
                            },
                        },
                        activeGroup.pages.map((page) =>
                            h(
                                'button',
                                {
                                    key: page,
                                    type: 'button',
                                    onClick: () => setView(page),
                                    'aria-current': page === navView ? 'page' : undefined,
                                    style: {
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        fontSize: 12,
                                        padding: narrow ? '5px 8px' : '6px 9px 6px 14px',
                                        border: 'none',
                                        borderRadius: 4,
                                        whiteSpace: 'nowrap',
                                        fontWeight: page === navView ? 600 : 400,
                                        background: page === navView ? T.layer1 : 'transparent',
                                        color: page === navView ? T.fg : T.fg3,
                                    },
                                },
                                t(page),
                            ),
                        ),
                    ),
            );
        }

        // ---------------------------------------------------------------- app

        function App() {
            const panelRef = useRef(null);
            const narrow = useNarrow(panelRef);
            const [view, setView] = useState('dash'); // LAEP control-plane views
            const [lang, setLang] = useState(() => {
                try {
                    return localStorage.getItem('laep-lang') === 'en' ? 'en' : 'zh';
                } catch {
                    return 'zh';
                }
            });
            const [selectedWorkItem, setSelectedWorkItem] = useState(null);
            const [issueDetail, setIssueDetail] = useState(null);
            const [issueSection, setIssueSection] = useState('overview');
            const [issueWorkflowChoice, setIssueWorkflowChoice] = useState('');
            const [settingsSection, setSettingsSection] = useState('general');
            const [pipelineIssueDetail, setPipelineIssueDetail] = useState(null);
            const [selectedTask, setSelectedTask] = useState(null);
            const [selectedRole, setSelectedRole] = useState(null);
            const [editingSchedule, setEditingSchedule] = useState(null);
            const [gitlabTest, setGitlabTest] = useState(null);
            const [newWebhookSecret, setNewWebhookSecret] = useState('');
            const [gitlabHooks, setGitlabHooks] = useState([]);
            const [webhookInfo, setWebhookInfo] = useState(null);
            const [issueQuery, setIssueQuery] = useState('');
            const [issueStatusFilter, setIssueStatusFilter] = useState('');
            const [issuePriorityFilter, setIssuePriorityFilter] = useState('');
            const [issueKindFilter, setIssueKindFilter] = useState('');
            const [issueTagFilter, setIssueTagFilter] = useState('');
            const [issuePage, setIssuePage] = useState(1);
            const [mergeRequests, setMergeRequests] = useState([]);
            const [gitlabProjects, setGitlabProjects] = useState([]);
            const [workflowJson, setWorkflowJson] = useState('');
            const [workflowEditorOpen, setWorkflowEditorOpen] = useState(false);
            const [knowledgeQuery, setKnowledgeQuery] = useState('');
            const [sessionDetail, setSessionDetail] = useState(null);
            const [selectedSession, setSelectedSession] = useState(null);
            const [sessionReturn, setSessionReturn] = useState(null);
            const sessionRequest = useRef(null);
            const [runTasks, setRunTasks] = useState({}); // run id → detail (tasks)
            const [patchDetails, setPatchDetails] = useState({}); // patchset id → detail
            const [expanded, setExpanded] = useState({}); // id → bool (runs / patchsets)
            const [creating, setCreating] = useState(false);
            const [busy, setBusy] = useState(null);
            const [toast, setToast] = useState('');
            // worktree 对账（P3）：可观测性页的工作树卡片数据。
            const [worktreeAudit, setWorktreeAudit] = useState(null);
            const { data, failures, refresh, refreshing } = useWorkspaceData(view);
            const {
                cc,
                wfs = [],
                roles = [],
                promptFiles = [],
                laepTemplate,
                schedules = [],
                gitlabConfig,
                sessions = [],
                dshSchedules = { available: false, items: [] },
                analytics,
                runs = [],
                auditRows = [],
                eventRows = [],
                scheduleRuns = [],
                knowledgeEntries = [],
                automation = { issue_scan_enabled: true, auto_fix_enabled: false },
                waitingQueue = [],
            } = data;
            const toastTimer = useRef(null);
            ACTIVE_LANG = lang;
            useEffect(() => {
                if (view !== 'dash' || !waitingQueue.length) return;
                let active = true;
                setExpanded((previous) =>
                    Object.hasOwn(previous, waitingQueue[0].id)
                        ? previous
                        : { ...previous, [waitingQueue[0].id]: true },
                );
                waitingQueue.forEach((run) => {
                    if (runTasks[run.id]) return;
                    api('runs/' + run.id)
                        .then((detail) => {
                            if (active)
                                setRunTasks((previous) => ({ ...previous, [run.id]: detail }));
                        })
                        .catch(() => {});
                });
                return () => {
                    active = false;
                };
            }, [view, waitingQueue]);

            const say = useCallback((msg) => {
                setToast(msg);
                clearTimeout(toastTimer.current);
                toastTimer.current = setTimeout(() => setToast(''), 3500);
            }, []);

            const reloadWorktreeAudit = useCallback(async () => {
                try {
                    setWorktreeAudit(await api('worktrees/audit'));
                } catch {
                    /* 下次刷新/进入页面再试 */
                }
            }, []);
            useEffect(() => {
                if (view === 'logs') reloadWorktreeAudit();
            }, [view, reloadWorktreeAudit]);

            const act = useCallback(
                async (label, fn) => {
                    setBusy(label);
                    try {
                        const out = await fn();
                        await refresh({ afterWrite: true });
                        say(out?.summary || label + '完成');
                        return out;
                    } catch (e) {
                        say(label + '失败：' + String(e.message ?? e));
                    } finally {
                        setBusy(null);
                    }
                },
                [refresh, say],
            );

            const toggleRun = async (id) => {
                const next = !expanded[id];
                setExpanded((s) => ({ ...s, [id]: next }));
                if (next && !runTasks[id]) {
                    try {
                        const d = await api('runs/' + id);
                        setRunTasks((s) => ({ ...s, [id]: d }));
                    } catch (e) {
                        say(String(e.message ?? e));
                    }
                }
            };
            const togglePatch = async (id) => {
                const next = !expanded[id];
                setExpanded((s) => ({ ...s, [id]: next }));
                if (next && !patchDetails[id]) {
                    try {
                        const d = await api('patchsets/' + id);
                        setPatchDetails((s) => ({ ...s, [id]: d }));
                    } catch (e) {
                        say(String(e.message ?? e));
                    }
                }
            };
            const openWorkItem = async (id) => {
                try {
                    setSelectedWorkItem(id);
                    setSelectedTask(null);
                    setIssueSection('overview');
                    setIssueWorkflowChoice('');
                    setPipelineIssueDetail(null);
                    const detail = await api('work-items/' + id);
                    setIssueDetail(detail);
                    const external = detail.source_ref?.id;
                    if (external && /^\d+$/.test(String(external))) {
                        try {
                            setPipelineIssueDetail(await api(`pipeline/issues/${external}`));
                        } catch {
                            /* issue may be native LAEP */
                        }
                    }
                    setView('issues');
                } catch (e) {
                    say(
                        (lang === 'zh' ? '无法加载工单：' : 'Unable to load issue: ') +
                            String(e.message ?? e),
                    );
                }
            };
            const openSession = async (row, back = null) => {
                sessionRequest.current?.abort();
                const request = new AbortController();
                sessionRequest.current = request;
                try {
                    const detail = await api(sessionPath(row), { signal: request.signal });
                    if (request.signal.aborted) return;
                    setSelectedSession(row);
                    setSessionDetail(detail);
                    setSessionReturn(back);
                    setView('sessions');
                } catch (error) {
                    if (!request.signal.aborted) say(String(error.message ?? error));
                }
            };
            const openTaskSession = (task) => {
                setSelectedTask(task);
                if (!task.session_id) {
                    say(t('noSession'));
                    return;
                }
                return openSession(
                    { id: task.session_id, source: 'laep', task_id: task.id, run_id: task.run_id },
                    view === 'issues' ? 'issues' : null,
                );
            };

            const reloadPatch = async (id) => {
                try {
                    const d = await api('patchsets/' + id);
                    setPatchDetails((s) => ({ ...s, [id]: d }));
                } catch {
                    /* 20s 轮询会再刷 */
                }
            };

            const itemTitle = (id) => cc?.work_items?.find((w) => w.id === id)?.title ?? id;
            const waitingRuns = cc?.counts?.waiting_human ?? 0;

            const t = (key) => I18N[lang]?.[key] ?? I18N.zh[key] ?? key;
            function setLanguage(next) {
                setLang(next);
                try {
                    localStorage.setItem('laep-lang', next);
                } catch {}
            }

            // ---------------------------------------------------------------- views

            // Issue worktree block（工单详情概览页）。学自 dsh-better-sidebar
            // §changes / SidebarDiffRef：行 = porcelain 状态字母（着色）+ numstat；
            // Diff/文件按钮经可选的 ctx.betterSidebar 服务深链进它内置的 diff tab
            // 与编辑器 —— 服务缺失时按钮不渲染、只列清单，绝不 throw（插件是可选
            // 依赖，符合“只用缝不打补丁”硬规则）。
            const WT_STATUS_COLOR = {
                M: T.warn, // modified
                T: T.warn, // typechange
                A: T.ok, // added
                D: T.err, // deleted
                R: T.violet, // renamed
                C: T.violet, // copied
                U: T.err, // unmerged/conflict
                '?': T.accent, // untracked
            };
            const betterSidebarService = () => {
                try {
                    return HOST_CTX?.get?.('betterSidebar') ?? null;
                } catch {
                    return null; // 服务未注册（未装插件）
                }
            };
            function worktreeBlock(wt) {
                if (!wt?.dir) return null;
                const changes = wt.changes ?? [];
                const svc = betterSidebarService();
                const baseName = (p) => p.slice(p.lastIndexOf('/') + 1);
                const dirName = (p) =>
                    p.lastIndexOf('/') >= 0 ? p.slice(0, p.lastIndexOf('/') + 1) : '';
                const openDiff = (ch) =>
                    svc?.openTab({
                        type: 'diff',
                        title: baseName(ch.path),
                        diff: {
                            kind: 'worktree',
                            path: ch.path,
                            staged: !!ch.staged,
                            untracked: !!ch.untracked,
                            worktree: wt.dir,
                            repoRoot: wt.repo_root ?? wt.dir,
                        },
                    });
                const openFile = (ch) =>
                    svc?.openFile(undefined, wt.dir + '/' + ch.path, baseName(ch.path));
                const miniBtn = {
                    fontSize: FS.hint,
                    color: T.link,
                    background: 'none',
                    border: `1px solid ${T.borderSoft}`,
                    borderRadius: R.chip,
                    padding: '1px 7px',
                    cursor: 'pointer',
                };
                return h(
                    'div',
                    {
                        style: {
                            borderTop: `1px solid ${T.borderSoft}`,
                            marginTop: 9,
                            paddingTop: 8,
                        },
                    },
                    h('div', { style: { ...mono, fontSize: FS.hint, color: T.fg3 } }, wt.dir),
                    changes.length === 0
                        ? h(
                              'div',
                              { style: { fontSize: FS.meta, color: T.fg3, marginTop: 6 } },
                              t('wtNoChanges'),
                          )
                        : h(
                              'div',
                              { style: { marginTop: 4 } },
                              changes.map((ch, i) => {
                                  const cnt = [];
                                  if (ch.additions != null)
                                      cnt.push(
                                          h('span', { key: 'a', style: { color: T.ok } }, `+${ch.additions}`),
                                      );
                                  if (ch.deletions != null)
                                      cnt.push(
                                          h(
                                              'span',
                                              { key: 'd', style: { color: T.err, marginLeft: 4 } },
                                              `-${ch.deletions}`,
                                          ),
                                      );
                                  return h(
                                      'div',
                                      {
                                          key: `${ch.staged ? 's' : 'u'}:${i}:${ch.path}`,
                                          style: {
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: 8,
                                              padding: '2px 0',
                                              fontSize: FS.title,
                                          },
                                      },
                                      h(
                                          'span',
                                          {
                                              style: {
                                                  color: WT_STATUS_COLOR[ch.status] ?? T.fg3,
                                                  fontSize: FS.meta,
                                                  width: 10,
                                                  textAlign: 'center',
                                                  flexShrink: 0,
                                              },
                                              title: ch.staged ? 'staged' : 'unstaged',
                                          },
                                          ch.status,
                                      ),
                                      h(
                                          'span',
                                          {
                                              style: {
                                                  flex: 1,
                                                  overflowWrap: 'anywhere',
                                                  minWidth: 0,
                                              },
                                          },
                                          h('span', { style: { color: T.fg3 } }, dirName(ch.path)),
                                          h('span', null, baseName(ch.path)),
                                      ),
                                      cnt.length > 0 &&
                                          h(
                                              'span',
                                              { style: { ...mono, fontSize: FS.hint, flexShrink: 0 } },
                                              cnt,
                                          ),
                                      svc &&
                                          h(
                                              'span',
                                              { style: { display: 'flex', gap: 4, flexShrink: 0 } },
                                              h(
                                                  'button',
                                                  { style: miniBtn, onClick: () => openDiff(ch) },
                                                  t('wtDiffBtn'),
                                              ),
                                              h(
                                                  'button',
                                                  { style: miniBtn, onClick: () => openFile(ch) },
                                                  t('wtFileBtn'),
                                              ),
                                          ),
                                  );
                              }),
                          ),
                    svc &&
                        h(
                            'div',
                            { style: { fontSize: FS.hint, color: T.fg3, marginTop: 6 } },
                            t('wtOpenHint'),
                        ),
                );
            }

            // LAEP 工作区块（work item 详情页）：workspace_path 是 work item 的
            // 执行工作树标记（无它不启动执行，platform/runtime.js:92）；产物以
            // PatchSet 快照为准、工作树每次 attempt 后复位基线（git-snapshot.js），
            // 所以这里只展示路径与分支，不变现变更清单（那是 PatchSet 的事）。
            function workspaceBlock(wsPath, branch) {
                if (!wsPath) return null;
                return h(
                    'div',
                    {
                        style: {
                            borderTop: `1px solid ${T.borderSoft}`,
                            marginTop: 9,
                            paddingTop: 8,
                        },
                    },
                    h(
                        'div',
                        { style: { ...mono, fontSize: FS.hint, color: T.fg3 } },
                        wsPath,
                    ),
                    branch &&
                        h(
                            'div',
                            { style: { ...mono, fontSize: FS.hint, color: T.fg2, marginTop: 3 } },
                            branch,
                        ),
                    h(
                        'div',
                        { style: { fontSize: FS.hint, color: T.fg3, marginTop: 6 } },
                        t('workspaceNote'),
                    ),
                );
            }

            function overviewView() {
                // Waiting runs are already shown with their review controls above.
                const recentRuns = (cc?.runs ?? [])
                    .filter((run) => run.status !== 'waiting_human')
                    .slice(0, 8);
                const recentItems = cc?.work_items?.slice(0, 8) ?? [];
                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 14 } },
                    h(
                        Card,
                        {
                            title: lang === 'zh' ? '待处理的人工检查点' : 'Human review queue',
                            style: { borderLeft: `3px solid ${T.warn}` },
                            extra: h(
                                'div',
                                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                                waitingRuns > 0
                                    ? h(Pill, { s: 'waiting_human', color: T.warn })
                                    : h(
                                          'span',
                                          { style: { color: T.fg3, fontSize: 12 } },
                                          lang === 'zh' ? '0 项待处理' : '0 pending',
                                      ),
                                waitingRuns > 0 &&
                                    h(PrimButton, { onClick: () => setView('runs') }, t('runs')),
                            ),
                        },
                        waitingQueue.length
                            ? waitingQueue.map(runRow)
                            : h(
                                  EmptyState,
                                  null,
                                  lang === 'zh'
                                      ? '当前没有待处理检查点。工作流运行到需要维护者判断时会显示在这里。'
                                      : 'No checkpoints need review. Runs that need a maintainer decision will appear here.',
                              ),
                    ),
                    statsRow(),
                    h(
                        'div',
                        {
                            style: {
                                display: 'grid',
                                gridTemplateColumns: narrow
                                    ? '1fr'
                                    : 'minmax(0, 1.2fr) minmax(0, 1fr)',
                                gap: 12,
                            },
                        },
                        h(
                            Card,
                            { title: lang === 'zh' ? '最近运行' : 'Recent runs' },
                            recentRuns.length
                                ? recentRuns.map(runRow)
                                : h(EmptyState, null, '暂无工作流运行。'),
                        ),
                        h(
                            Card,
                            {
                                title:
                                    lang === 'zh'
                                        ? '最近更新的工单'
                                        : 'Recently updated work items',
                            },
                            recentItems.length
                                ? recentItems.map(workItemRow)
                                : h(EmptyState, null, '还没有工单。'),
                        ),
                    ),
                );
            }

            function statsRow() {
                const c = cc?.counts ?? {};
                const cells = [
                    ['工程工单', c.work_items ?? 0],
                    ['工作流运行', c.runs ?? 0],
                    ['执行中', c.running ?? 0],
                    ['等待人工', waitingRuns],
                    ['PatchSet', c.patchsets ?? 0],
                ];
                return h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            gridTemplateColumns: narrow
                                ? 'repeat(2,minmax(0,1fr))'
                                : 'repeat(5,minmax(0,1fr))',
                            gap: 8,
                        },
                    },
                    cells.map(([k, v], i) => {
                        const accent =
                            i === 3 && v > 0 ? T.warn : i === 2 && v > 0 ? T.accent : null;
                        const label =
                            lang === 'en'
                                ? ({
                                      工程工单: 'Work items',
                                      工作流运行: 'Workflow runs',
                                      执行中: 'Running',
                                      等待人工: 'Needs review',
                                      PatchSet: 'Patch sets',
                                  }[k] ?? k)
                                : k;
                        return h(StatCard, {
                            key: k,
                            label,
                            value: Number(v ?? 0).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US'),
                            accent,
                        });
                    }),
                );
            }

            function runRow(r) {
                const open = !!expanded[r.id];
                const detail = runTasks[r.id];
                const tasks = detail?.tasks ?? [];
                const waiting = tasks.filter((t) => t.status === 'waiting_human');
                return h(
                    'div',
                    {
                        key: r.id,
                        style: { borderTop: `1px solid ${T.borderSoft}`, padding: '10px 0' },
                    },
                    h(
                        'button',
                        {
                            type: 'button',
                            'aria-expanded': open,
                            onClick: () => toggleRun(r.id),
                            style: {
                                display: 'flex',
                                width: '100%',
                                alignItems: 'center',
                                gap: 8,
                                cursor: 'pointer',
                                flexWrap: 'wrap',
                                border: 'none',
                                padding: '4px 0',
                                background: 'transparent',
                                color: T.fg,
                                textAlign: 'left',
                            },
                        },
                        h(
                            'span',
                            { 'aria-hidden': true, style: { color: T.fg2, fontSize: 11 } },
                            open ? '▾' : '▸',
                        ),
                        h(
                            'span',
                            { style: { flex: '1 1 140px', overflowWrap: 'anywhere' } },
                            h(
                                'strong',
                                { style: { display: 'block', fontSize: 14 } },
                                itemTitle(r.work_item_id),
                            ),
                            h(
                                'span',
                                { style: { color: T.fg2, fontSize: 12 } },
                                `${r.workflow_id}@${r.workflow_version} · ${relTime(r.created_at)}`,
                            ),
                        ),
                        h(Pill, { s: r.status }),
                    ),
                    open &&
                        h(
                            'div',
                            {
                                style: {
                                    marginTop: 8,
                                    padding: '8px 10px',
                                    border: `1px solid ${T.borderSoft}`,
                                    borderRadius: R.inner,
                                },
                            },
                            h(
                                'div',
                                { style: { ...mono, fontSize: 11, color: T.fg3, marginBottom: 6 } },
                                r.id,
                            ),
                            tasks.length === 0
                                ? h('div', { style: { color: T.fg3, fontSize: 12 } }, '载入中…')
                                : h(
                                      'div',
                                      null,
                                      h(
                                          'div',
                                          {
                                              style: {
                                                  display: 'flex',
                                                  flexDirection: 'column',
                                                  gap: 4,
                                              },
                                          },
                                          tasks.map((t) =>
                                              h(
                                                  'div',
                                                  {
                                                      key: t.id,
                                                      style: {
                                                          display: 'flex',
                                                          alignItems: 'center',
                                                          gap: 8,
                                                          flexWrap: 'wrap',
                                                      },
                                                  },
                                                  h(
                                                      'span',
                                                      { style: { color: T.fg3, fontSize: 10 } },
                                                      '└',
                                                  ),
                                                  h('span', { style: { fontSize: 12 } }, t.title),
                                                  h(
                                                      'span',
                                                      { style: { fontSize: 11, color: T.fg3 } },
                                                      t.owner_role,
                                                  ),
                                                  t.attempt_count > 0 &&
                                                      h(
                                                          'span',
                                                          { style: { fontSize: 11, color: T.fg3 } },
                                                          `×${t.attempt_count}`,
                                                      ),
                                                  h(Pill, { s: t.status }),
                                                  t.status === 'waiting_human' &&
                                                      h(
                                                          'span',
                                                          {
                                                              style: {
                                                                  display: 'inline-flex',
                                                                  gap: 4,
                                                              },
                                                          },
                                                          h(
                                                              PrimButton,
                                                              {
                                                                  variant: 'primary',
                                                                  busy: busy === 'task:' + t.id,
                                                                  disabled: busy != null,
                                                                  title: '完成人工检查点并继续流程',
                                                                  onClick: (e) => {
                                                                      e.stopPropagation();
                                                                      const note = prompt(
                                                                          '人工结论备注（可留空）：',
                                                                      );
                                                                      if (note === null) return;
                                                                      act('task:' + t.id, () =>
                                                                          api(
                                                                              'tasks/' +
                                                                                  t.id +
                                                                                  '/complete',
                                                                              {
                                                                                  body: {
                                                                                      decision:
                                                                                          'succeeded',
                                                                                      note,
                                                                                  },
                                                                              },
                                                                          ),
                                                                      );
                                                                  },
                                                              },
                                                              '检查点通过',
                                                          ),
                                                          h(
                                                              PrimButton,
                                                              {
                                                                  busy: busy === 'taskf:' + t.id,
                                                                  disabled: busy != null,
                                                                  title: '以失败结束该检查点',
                                                                  onClick: (e) => {
                                                                      e.stopPropagation();
                                                                      act('taskf:' + t.id, () =>
                                                                          api(
                                                                              'tasks/' +
                                                                                  t.id +
                                                                                  '/complete',
                                                                              {
                                                                                  body: {
                                                                                      decision:
                                                                                          'failed',
                                                                                      note: '人工否决',
                                                                                  },
                                                                              },
                                                                          ),
                                                                      );
                                                                  },
                                                              },
                                                              '否决',
                                                          ),
                                                      ),
                                                  t.output?.summary &&
                                                      h(
                                                          'span',
                                                          {
                                                              style: {
                                                                  fontSize: 11,
                                                                  color: T.fg3,
                                                                  flexBasis: '100%',
                                                              },
                                                          },
                                                          '↳ ' +
                                                              String(t.output.summary).slice(
                                                                  0,
                                                                  160,
                                                              ),
                                                      ),
                                              ),
                                          ),
                                      ),
                                      tasks.some((t) => ['pending', 'ready'].includes(t.status)) &&
                                          h(
                                              'div',
                                              {
                                                  style: {
                                                      marginTop: 8,
                                                      fontSize: 11,
                                                      color: T.fg3,
                                                  },
                                              },
                                              '就绪任务请在 DSH 会话中调用 ',
                                              h(
                                                  'code',
                                                  { style: { ...mono, color: T.link } },
                                                  'laep_run_next_task',
                                              ),
                                              '（run_id：',
                                              h('code', { style: { ...mono } }, r.id),
                                              '）',
                                          ),
                                      waiting.length > 0 &&
                                          h(
                                              'div',
                                              {
                                                  style: {
                                                      marginTop: 6,
                                                      fontSize: 11,
                                                      color: T.warn,
                                                  },
                                              },
                                              '该运行有 ' +
                                                  waiting.length +
                                                  ' 个人工检查点待处理。',
                                          ),
                                  ),
                            h(
                                'div',
                                { style: { display: 'flex', gap: 6, marginTop: 10 } },
                                !['cancelled', 'succeeded', 'failed'].includes(r.status) &&
                                    ['pause', 'resume', 'cancel']
                                        .filter(
                                            (k) =>
                                                !(k === 'pause' && r.status === 'paused') &&
                                                !(k === 'resume' && r.status !== 'paused'),
                                        )
                                        .map((k) =>
                                            h(
                                                PrimButton,
                                                {
                                                    key: k,
                                                    busy: busy === 'run:' + k + r.id,
                                                    disabled: busy != null,
                                                    onClick: () =>
                                                        act('run:' + k + r.id, () =>
                                                            api('runs/' + r.id + '/' + k, {
                                                                body: {},
                                                            }),
                                                        ),
                                                },
                                                k === 'pause'
                                                    ? '暂停'
                                                    : k === 'resume'
                                                      ? '恢复'
                                                      : '取消运行',
                                            ),
                                        ),
                            ),
                        ),
                );
            }

            function workItemRow(w) {
                const priority = PRIORITY_META[w.priority] ?? PRIORITY_META.P2;
                const priorityName = lang === 'zh' ? priority[0] : priority[2];
                const priorityHelp = lang === 'zh' ? priority[1] : priority[3];
                return h(
                    'div',
                    {
                        key: w.id,
                        style: {
                            borderTop: `1px solid ${T.borderSoft}`,
                            padding: PAD.row,
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            flexWrap: 'wrap',
                        },
                    },
                    h(
                        'div',
                        { style: { flex: '1 1 150px', minWidth: 0 } },
                        h(
                            'button',
                            {
                                type: 'button',
                                onClick: () => openWorkItem(w.id),
                                style: {
                                    background: 'transparent',
                                    padding: 0,
                                    border: 0,
                                    color: T.link,
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                    fontSize: 14,
                                    fontWeight: 650,
                                    overflowWrap: 'anywhere',
                                },
                            },
                            w.title,
                        ),
                        h(
                            'div',
                            { style: { color: T.fg2, fontSize: 12, marginTop: 3 } },
                            [KIND_LABEL[w.kind] ?? w.kind, relTime(w.updated_at)]
                                .filter(Boolean)
                                .join(' · '),
                        ),
                        h(
                            'div',
                            { style: { display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center', marginTop: 6 } },
                            h('span', { title: priorityHelp, style: { display: 'inline-flex', gap: 5, alignItems: 'center', border: `1px solid ${PRIO_COLOR[w.priority] ?? T.border}`, borderRadius: 999, padding: '2px 8px', color: PRIO_COLOR[w.priority] ?? T.fg2, fontSize: 11, fontWeight: 650 } }, `${w.priority} · ${priorityName}`),
                            ...(w.subsystem_tags ?? []).map((tag) => h('span', { key: tag, style: { borderRadius: 999, background: T.layer2, color: T.fg2, padding: '2px 8px', fontSize: 10 } }, tag)),
                        ),
                        w.workspace_path &&
                            h(
                                'span',
                                { title: w.workspace_path, style: { color: T.fg2, fontSize: 11 } },
                                '⌂ 隔离工作区',
                            ),
                    ),
                    h(Pill, { s: w.status }),
                );
            }

            function issueDetailView() {
                const w = issueDetail;
                if (!w)
                    return h(
                        Card,
                        { title: t('detail') },
                        h(EmptyState, null, '正在读取工单完整记录…'),
                    );
                const runs = w.runs ?? [],
                    tasks = w.tasks ?? [],
                    sessionsForIssue = w.sessions ?? [],
                    events = w.events ?? [],
                    patches = w.patchsets ?? [];
                const isMockIssue = /^\[MOCK\]/i.test(w.title ?? '');
                const displayIssueTitle = (w.title ?? '').replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '').trim() || w.title;
                const small = { fontSize: 11, color: T.fg3 };
                const newestRuns = runs
                    .slice()
                    .sort((a, b) => Date.parse(b.created_at ?? 0) - Date.parse(a.created_at ?? 0));
                const latestRun = newestRuns[0] ?? null;
                const runTasks = latestRun?.tasks ?? [];
                const waitingTask = runTasks.find((task) => task.status === 'waiting_human');
                const focusedTask =
                    waitingTask ??
                    runTasks.find((task) => task.status === 'running') ??
                    runTasks.find((task) => task.status === 'failed') ??
                    runTasks.find((task) => ['ready', 'pending'].includes(task.status));
                const finishedTasks = runTasks.filter((task) =>
                    ['succeeded', 'skipped'].includes(task.status),
                ).length;
                const refreshIssue = async () => {
                    const detail = await api('work-items/' + w.id);
                    setIssueDetail(detail);
                    return detail;
                };
                const completeCheckpoint = (task, decision) => {
                    const note = prompt(
                        decision === 'succeeded' ? '人工检查结论（可留空）：' : '否决原因：',
                        decision === 'succeeded' ? '' : '需要修改',
                    );
                    if (note === null) return;
                    act('task:' + task.id, async () => {
                        await api('tasks/' + task.id + '/complete', { body: { decision, note } });
                        await refreshIssue();
                        return {
                            summary: decision === 'succeeded' ? '检查点已通过' : '检查点已否决',
                        };
                    });
                };
                const runAction = (run, action) =>
                    act('run:' + action + run.id, async () => {
                        await api('runs/' + run.id + '/' + action, { body: {} });
                        await refreshIssue();
                        return {
                            summary:
                                action === 'pause'
                                    ? '运行已暂停'
                                    : action === 'resume'
                                      ? '运行已恢复'
                                      : '运行已取消',
                        };
                    });
                const olderRunRows = newestRuns.slice(1).map((run) =>
                    h(
                        'details',
                        {
                            key: run.id,
                            open: selectedTask?.run_id === run.id,
                            style: { marginTop: 8 },
                        },
                        h(
                            'summary',
                            { style: { cursor: 'pointer', fontSize: FS.meta, color: T.fg2 } },
                            `${run.workflow_id}@${run.workflow_version} · ${fmtTime(run.created_at)} `,
                            h(Pill, { s: run.status }),
                        ),
                        h(TaskGraph, {
                            run,
                            openSession: openTaskSession,
                            inspectedTask: selectedTask,
                        }),
                    ),
                );

                const stateLabel = (value) =>
                    ({
                        pending: '待执行',
                        ready: '就绪',
                        running: '执行中',
                        waiting_human: '等待人工',
                        succeeded: '完成',
                        failed: '失败',
                        skipped: '跳过',
                        accepted: '已受理',
                        passed: '通过',
                        approved: '已批准',
                        resolved: '已解决',
                    })[value] ??
                    value ??
                    '未知';
                const timelineEvents = [];
                const taskTransitionGroups = new Map();
                events.forEach((event) => {
                    if (event.type !== 'TaskTransitioned') {
                        timelineEvents.push(event);
                        return;
                    }
                    let group = taskTransitionGroups.get(event.aggregate_id);
                    if (!group) {
                        group = {
                            id: `task-progress:${event.aggregate_id}`,
                            type: 'TaskTransitionGroup',
                            aggregate_id: event.aggregate_id,
                            occurred_at: event.occurred_at,
                            timeline_events: [],
                        };
                        taskTransitionGroups.set(event.aggregate_id, group);
                    }
                    group.occurred_at = event.occurred_at;
                    group.timeline_events.push(event);
                });
                timelineEvents.push(...taskTransitionGroups.values());
                timelineEvents.sort(
                    (a, b) => Date.parse(b.occurred_at ?? 0) - Date.parse(a.occurred_at ?? 0),
                );
                const history = timelineEvents.map((e) => {
                    const payload = e.payload ?? {};
                    const task = tasks.find((row) => row.id === e.aggregate_id);
                    const patch = patches.find((row) => row.id === e.aggregate_id);
                    const label =
                        {
                            WorkItemCreated: '创建工单',
                            WorkflowRunStarted: '启动工作流',
                            WorkflowRunReadyForExecution: '运行已就绪',
                            TaskTransitionGroup: '步骤进度',
                            PatchSetCreated: '登记代码变更',
                            ReviewSubmitted: '提交审查',
                            QualityCheckRecorded: '记录质量检查',
                            ApprovalRecorded: '记录批准',
                            FindingResolved: '处理审查意见',
                        }[e.type] ?? e.type;
                    const transitions = e.timeline_events ?? [];
                    const transitionSummary = transitions.length
                        ? `${stateLabel(transitions[0].payload?.from)} → ${transitions.map((row) => stateLabel(row.payload?.to)).join(' → ')}`
                        : '';
                    const summary =
                        e.type === 'TaskTransitionGroup'
                            ? `${task?.title ?? '步骤'} · ${transitionSummary}`
                            : e.type === 'WorkflowRunStarted'
                              ? `${({ 'llvm.issue-fix': evidenceLabel('缺陷修复流程', 'Issue fix workflow'), 'llvm.patch-review': evidenceLabel('补丁审查流程', 'Patch review workflow') })[payload.workflow_id] ?? payload.workflow_id ?? '工作流'}${payload.version ? ' · v' + payload.version : ''}`
                              : e.type === 'WorkflowRunReadyForExecution'
                                ? '已进入 DSH Agent 执行队列'
                                : e.type === 'PatchSetCreated'
                                  ? `PatchSet #${patch?.sequence ?? '?'} · ${patch?.changed_files?.length ?? 0} 个变更文件`
                                  : e.type === 'QualityCheckRecorded'
                                    ? `${payload.check_type ?? '质量检查'} · ${stateLabel(payload.status)}`
                                    : e.type === 'ApprovalRecorded'
                                      ? `维护者${stateLabel(payload.decision)}`
                                      : e.type === 'ReviewSubmitted'
                                        ? `审查${stateLabel(payload.status)}`
                                        : e.type === 'WorkItemCreated'
                                          ? displayIssueTitle
                                          : (payload.summary ??
                                          payload.reason ??
                                          payload.title ??
                                          payload.status ??
                                          payload.action ??
                                          '状态已更新');
                    const detail = transitions.length
                        ? transitions.map((row) => ({ at: row.occurred_at, ...row.payload }))
                        : payload;
                    return h(
                        'div',
                        {
                            key: e.id,
                            style: {
                                display: 'grid',
                                gridTemplateColumns: narrow
                                    ? '16px minmax(0,1fr)'
                                    : 'minmax(100px,30%) 22px minmax(0,1fr)',
                                gap: narrow ? '0 8px' : '0 4px',
                                padding: '8px 0 14px',
                            },
                        },
                        h(
                            'div',
                            { style: narrow ? { gridColumn: 2, gridRow: 1, fontSize: 10, color: T.fg3, paddingBottom: 3 } : { textAlign: 'right', paddingTop: 4 } },
                            h('b', { style: { fontSize: 11 } }, label),
                            h('div', { style: small }, fmtTime(e.occurred_at)),
                        ),
                        h('span', { 'aria-hidden': true, style: { gridColumn: narrow ? 1 : 2, gridRow: narrow ? '1 / span 2' : 1, justifySelf: 'center', alignSelf: 'start', marginTop: narrow ? 4 : 6, width: 12, height: 12, borderRadius: '50%', background: e.type === 'TaskTransitionGroup' ? T.accent : T.layer1, border: `2px solid ${e.type === 'TaskTransitionGroup' ? T.accent : T.fg3}`, zIndex: 1 } }),
                        h(
                            'div',
                            {
                                style: {
                                    gridColumn: narrow ? 2 : 3,
                                    gridRow: narrow ? 2 : 1,
                                    minWidth: 0,
                                    fontSize: 12,
                                    color: T.fg2,
                                    overflowWrap: 'anywhere',
                                    padding: '8px 10px',
                                    border: `1px solid ${T.borderSoft}`,
                                    borderRadius: R.inner,
                                    background: T.layer1,
                                },
                            },
                            h('div', null, String(summary)),
                            h(
                                'details',
                                { style: { marginTop: 4, color: T.fg3 } },
                                h(
                                    'summary',
                                    { style: { cursor: 'pointer', fontSize: 10 } },
                                    transitions.length
                                        ? `${transitions.length} 次状态变化`
                                        : '事件详情',
                                ),
                                h(
                                    'pre',
                                    {
                                        style: {
                                            whiteSpace: 'pre-wrap',
                                            overflowWrap: 'anywhere',
                                            fontSize: 10,
                                            margin: '5px 0',
                                        },
                                    },
                                    JSON.stringify(detail, null, 2),
                                ),
                            ),
                        ),
                    );
                });
                const historyTimeline = h(
                    'div',
                    { style: { position: 'relative' } },
                    h('span', { 'aria-hidden': true, style: { position: 'absolute', left: narrow ? 7 : 'calc(30% + 11px)', top: 12, bottom: 18, width: 2, background: T.borderSoft } }),
                    history,
                );
                const runById = new Map(newestRuns.map((run) => [run.id, run]));
                const taskById = new Map(
                    newestRuns.flatMap((run) => (run.tasks ?? []).map((task) => [task.id, task])),
                );
                const sessionsByRun = new Map();
                sessionsForIssue.forEach((session) => {
                    const key = session.run_id ?? 'unlinked';
                    if (!sessionsByRun.has(key)) sessionsByRun.set(key, []);
                    sessionsByRun.get(key).push(session);
                });
                const sessionRunGroups = [...sessionsByRun.entries()].map(([runId, rows], index) => {
                    const run = runById.get(runId);
                    const workflowTitle = run
                        ? ({
                              'llvm.issue-fix': evidenceLabel('缺陷修复流程', 'Issue fix workflow'),
                              'llvm.patch-review': evidenceLabel('补丁审查流程', 'Patch review workflow'),
                          })[run.workflow_id] ?? run.workflow_id
                        : evidenceLabel('未关联工作流', 'Unlinked workflow');
                    const byTask = new Map();
                    rows.forEach((session) => {
                        const taskKey = session.task_id ?? session.agent_role ?? 'agent';
                        if (!byTask.has(taskKey)) byTask.set(taskKey, []);
                        byTask.get(taskKey).push(session);
                    });
                    return h(
                        'details',
                        {
                            key: runId,
                            open: index === 0,
                            style: {
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: '8px 0 2px',
                            },
                        },
                        h(
                            'summary',
                            { style: { cursor: 'pointer', padding: '5px 0' } },
                            h(
                                'b',
                                { style: { fontSize: FS.body } },
                                run
                                    ? `${workflowTitle} · v${run.workflow_version}`
                                    : workflowTitle,
                            ),
                            h(
                                'span',
                                { style: { ...small, marginLeft: 8 } },
                                `${rows.length} ${evidenceLabel('个会话', 'sessions')}${run ? ' · ' + fmtTime(run.created_at) : ''}`,
                            ),
                            run && h('span', { style: { marginLeft: 8 } }, h(Pill, { s: run.status })),
                        ),
                        [...byTask.entries()].map(([taskId, taskSessions]) => {
                            const task = taskById.get(taskId);
                            return h(
                                'section',
                                {
                                    key: taskId,
                                    style: {
                                        margin: '6px 0 8px 8px',
                                        paddingLeft: 12,
                                        borderLeft: `2px solid ${T.borderSoft}`,
                                    },
                                },
                                h(
                                    'h4',
                                    { style: { margin: '8px 0 2px', fontSize: FS.meta } },
                                    task?.title ?? taskSessions[0].agent_role ?? evidenceLabel('Agent 步骤', 'Agent step'),
                                ),
                                taskSessions.map((session, sessionIndex) =>
                                    h(
                                        'div',
                                        {
                                            key: session.id,
                                            style: {
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: '6px 10px',
                                                flexWrap: 'wrap',
                                                padding: '8px 0',
                                                borderTop: `1px solid ${T.borderSoft}`,
                                            },
                                        },
                                        h(
                                            'span',
                                            { style: { fontSize: FS.meta, fontWeight: 600 } },
                                            session.attempt_number || session.round || taskSessions.length > 1
                                                ? `${evidenceLabel('尝试', 'Attempt')} #${session.attempt_number ?? session.round ?? sessionIndex + 1}`
                                                : evidenceLabel('执行会话', 'Execution session'),
                                        ),
                                        h('span', { style: { ...small, flex: 1 } }, fmtTime(session.started_at)),
                                        h(Pill, { s: session.status }),
                                        h(
                                            'details',
                                            null,
                                            h('summary', { style: { cursor: 'pointer', ...small } }, evidenceLabel('技术信息', 'Technical details')),
                                            h(
                                                'div',
                                                { style: { ...small, overflowWrap: 'anywhere', padding: '4px 0' } },
                                                `${evidenceLabel('会话', 'Session')}: ${session.id} · ${evidenceLabel('步骤', 'Step')}: ${session.task_id ?? '—'} · ${evidenceLabel('运行', 'Run')}: ${session.run_id ?? '—'}`,
                                            ),
                                        ),
                                        h(
                                            PrimButton,
                                            {
                                                onClick: () =>
                                                    openTaskSession({
                                                        ...(task ?? {}),
                                                        session_id: session.id,
                                                        run_id: session.run_id,
                                                    }),
                                            },
                                            t('openSession'),
                                        ),
                                    ),
                                ),
                            );
                        }),
                    );
                });
                const auditRows = (w.audit ?? [])
                    .slice()
                    .reverse()
                    .map((a) =>
                        h(
                            'div',
                            {
                                key: a.id,
                                style: { borderTop: `1px solid ${T.borderSoft}`, padding: '7px 0' },
                            },
                            h('b', { style: { fontSize: 11 } }, a.action),
                            h(
                                'div',
                                { style: small },
                                `${a.actor} · ${a.subject_type}:${a.subject_id} · ${relTime(a.created_at)}`,
                            ),
                            h(
                                'details',
                                null,
                                h(
                                    'summary',
                                    { style: { cursor: 'pointer', fontSize: 10, color: T.fg3 } },
                                    '操作详情',
                                ),
                                h(
                                    'pre',
                                    {
                                        style: {
                                            fontSize: 10,
                                            color: T.fg2,
                                            whiteSpace: 'pre-wrap',
                                            overflowWrap: 'anywhere',
                                        },
                                    },
                                    JSON.stringify(a.details ?? {}, null, 2),
                                ),
                            ),
                        ),
                    );
                const issueSections = [
                    ['overview', lang === 'zh' ? '概览' : 'Overview'],
                    ['changes', lang === 'zh' ? '代码与质量' : 'Code & quality'],
                    ['sessions', lang === 'zh' ? '会话' : 'Sessions'],
                    ['history', t('history')],
                ];
                const selectIssueSection = (id) => {
                    setIssueSection(id);
                    if (id !== 'changes') return;
                    const newestPatch = patches.at(-1);
                    if (newestPatch)
                        setExpanded((previous) => ({ ...previous, [newestPatch.id]: true }));
                    patches.forEach((patch) => {
                        if (patchDetails[patch.id]) return;
                        api('patchsets/' + patch.id)
                            .then((detail) =>
                                setPatchDetails((previous) => ({
                                    ...previous,
                                    [patch.id]: detail,
                                })),
                            )
                            .catch((error) => say(String(error.message ?? error)));
                    });
                };
                const actionHint =
                    focusedTask?.status === 'waiting_human'
                        ? '需要人工检查后才能继续。'
                        : focusedTask?.status === 'running'
                          ? 'Agent 正在处理这一步。'
                          : focusedTask?.status === 'failed'
                            ? '最近一步执行失败，可查看会话轨迹或重试运行。'
                            : focusedTask
                              ? '此步骤已就绪，请在 DSH 会话中调用 laep_run_next_task。'
                              : latestRun?.status === 'paused'
                                ? '运行已暂停，可从此处恢复。'
                                : latestRun?.status === 'succeeded'
                                  ? '工作流已完成。'
                                  : latestRun?.status === 'failed'
                                    ? '工作流运行失败，可查看失败步骤并重试。'
                                    : latestRun
                                      ? '暂无需要人工处理的步骤。'
                                      : pipelineIssueDetail
                                        ? '此工单由 Pipeline 驱动，请按当前阶段继续。'
                                        : '该工单尚未启动工作流。';
                const workflowChoice =
                    issueWorkflowChoice || (wfs[0] ? `${wfs[0].id}@${wfs[0].version}` : '');
                const chosenWorkflow = wfs.find(
                    (flow) => `${flow.id}@${flow.version}` === workflowChoice,
                );
                const pipelineNext = pipelineIssueDetail?.next_action;
                const pipelineNextText =
                    typeof pipelineNext === 'string'
                        ? pipelineNext
                        : (pipelineNext?.instructions ??
                          pipelineNext?.reason ??
                          pipelineNext?.action);
                const issueContent = {
                    overview: h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                        latestRun
                            ? h(
                                  Card,
                                  { title: '当前进展', extra: h(Pill, { s: latestRun.status }) },
                                  h(
                                      'div',
                                      {
                                          style: {
                                              display: 'flex',
                                              flexWrap: 'wrap',
                                              alignItems: 'center',
                                              gap: 8,
                                              marginBottom: 8,
                                          },
                                      },
                                      h(
                                          'b',
                                          { style: { fontSize: FS.title } },
                                          `${latestRun.workflow_id}@${latestRun.workflow_version}`,
                                      ),
                                      h(
                                          'span',
                                          { style: small },
                                          `${finishedTasks}/${runTasks.length} 步骤完成`,
                                      ),
                                      h(
                                          'span',
                                          { style: { ...small, marginLeft: 'auto' } },
                                          fmtTime(latestRun.updated_at ?? latestRun.created_at),
                                      ),
                                  ),
                                  h(
                                      'div',
                                      {
                                          style: {
                                              borderLeft: `3px solid ${waitingTask ? T.warn : focusedTask?.status === 'failed' ? T.err : T.accent}`,
                                              background: T.layer1,
                                              borderRadius: R.inner,
                                              padding: '10px 12px',
                                          },
                                      },
                                      h(
                                          'div',
                                          { style: { fontSize: 13, fontWeight: 650 } },
                                          focusedTask?.title ?? actionHint,
                                      ),
                                      h(
                                          'div',
                                          {
                                              style: {
                                                  ...small,
                                                  marginTop: 4,
                                                  color: waitingTask ? T.warn : T.fg2,
                                              },
                                          },
                                          actionHint,
                                      ),
                                      focusedTask?.output?.summary &&
                                          h(
                                              'div',
                                              {
                                                  style: {
                                                      fontSize: 12,
                                                      color: T.fg2,
                                                      marginTop: 6,
                                                      whiteSpace: 'pre-wrap',
                                                  },
                                              },
                                              String(focusedTask.output.summary).slice(0, 360),
                                          ),
                                      focusedTask?.error &&
                                          h(
                                              'div',
                                              {
                                                  style: {
                                                      fontSize: 12,
                                                      color: T.err,
                                                      marginTop: 6,
                                                      whiteSpace: 'pre-wrap',
                                                  },
                                              },
                                              String(focusedTask.error).slice(0, 360),
                                          ),
                                  ),
                                  h(
                                      'div',
                                      {
                                          style: {
                                              display: 'flex',
                                              flexWrap: 'wrap',
                                              gap: 6,
                                              marginTop: 10,
                                          },
                                      },
                                      waitingTask &&
                                          h(
                                              PrimButton,
                                              {
                                                  variant: 'primary',
                                                  disabled: busy != null,
                                                  onClick: () =>
                                                      completeCheckpoint(waitingTask, 'succeeded'),
                                              },
                                              '检查通过并继续',
                                          ),
                                      waitingTask &&
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () =>
                                                      completeCheckpoint(waitingTask, 'failed'),
                                              },
                                              '否决此步骤',
                                          ),
                                      focusedTask?.session_id &&
                                          h(
                                              PrimButton,
                                              { onClick: () => openTaskSession(focusedTask) },
                                              t('openSession'),
                                          ),
                                      latestRun.status === 'paused' &&
                                          h(
                                              PrimButton,
                                              {
                                                  variant: 'primary',
                                                  busy: busy === 'run:resume' + latestRun.id,
                                                  disabled: busy != null,
                                                  onClick: () => runAction(latestRun, 'resume'),
                                              },
                                              '恢复运行',
                                          ),
                                      ['queued', 'running', 'waiting_human'].includes(
                                          latestRun.status,
                                      ) &&
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () => runAction(latestRun, 'pause'),
                                              },
                                              '暂停',
                                          ),
                                      ['queued', 'running', 'waiting_human', 'paused'].includes(
                                          latestRun.status,
                                      ) &&
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () => runAction(latestRun, 'cancel'),
                                              },
                                              '取消运行',
                                          ),
                                      ['failed', 'cancelled', 'succeeded'].includes(
                                          latestRun.status,
                                      ) &&
                                          h(
                                              PrimButton,
                                              {
                                                  variant: 'primary',
                                                  busy: busy === 'retry:' + latestRun.id,
                                                  disabled: busy != null,
                                                  onClick: () =>
                                                      act('retry:' + latestRun.id, async () => {
                                                          await api(
                                                              'runs/' + latestRun.id + '/retry',
                                                              { body: {} },
                                                          );
                                                          await refreshIssue();
                                                          return {
                                                              summary: '已创建新的工作流运行',
                                                          };
                                                      }),
                                              },
                                              '重试工作流',
                                          ),
                                  ),
                                  h(
                                      'div',
                                      { style: { ...small, marginTop: 9 } },
                                      `运行 ID：${latestRun.id}`,
                                  ),
                              )
                            : pipelineIssueDetail
                              ? h(
                                    Card,
                                    {
                                        title: 'Pipeline 当前进展',
                                        extra: h(Pill, {
                                            s: pipelineIssueDetail.stage ?? w.status,
                                        }),
                                    },
                                    h(
                                        'div',
                                        { style: { fontSize: 13, fontWeight: 600 } },
                                        pipelineNextText ?? '等待下一次 Pipeline 调度',
                                    ),
                                    h(
                                        'div',
                                        { style: { ...small, marginTop: 6 } },
                                        pipelineIssueDetail.worktree?.branch
                                            ? `分支 ${pipelineIssueDetail.worktree.branch} · ${pipelineIssueDetail.worktree.changes?.length ?? pipelineIssueDetail.worktree.changed_files ?? 0} 个变更文件`
                                            : 'Pipeline 工单阶段与产物已同步到此详情。',
                                    ),
                                    worktreeBlock(pipelineIssueDetail.worktree),
                                )
                              : h(
                                    Card,
                                    { title: '开始执行' },
                                    wfs.length
                                        ? h(
                                              'div',
                                              {
                                                  style: {
                                                      display: 'flex',
                                                      alignItems: 'center',
                                                      gap: 8,
                                                      flexWrap: 'wrap',
                                                  },
                                              },
                                              h(
                                                  'span',
                                                  { style: { fontSize: 12, color: T.fg2 } },
                                                  '选择工作流',
                                              ),
                                              h(
                                                  'select',
                                                  {
                                                      value: workflowChoice,
                                                      onChange: (event) =>
                                                          setIssueWorkflowChoice(
                                                              event.target.value,
                                                          ),
                                                      style: { ...inputStyle, flex: '1 1 220px' },
                                                  },
                                                  wfs.map((flow) =>
                                                      h(
                                                          'option',
                                                          {
                                                              key: `${flow.id}@${flow.version}`,
                                                              value: `${flow.id}@${flow.version}`,
                                                          },
                                                          `${flow.name} · ${flow.id}@v${flow.version}`,
                                                      ),
                                                  ),
                                              ),
                                              h(
                                                  PrimButton,
                                                  {
                                                      variant: 'primary',
                                                      disabled: busy != null || !chosenWorkflow,
                                                      onClick: () =>
                                                          act('run:start:' + w.id, async () => {
                                                              await api('runs', {
                                                                  body: {
                                                                      work_item_id: w.id,
                                                                      workflow_id:
                                                                          chosenWorkflow.id,
                                                                      workflow_version:
                                                                          chosenWorkflow.version,
                                                                  },
                                                              });
                                                              await refreshIssue();
                                                              return { summary: '工作流已启动' };
                                                          }),
                                                  },
                                                  '启动工作流',
                                              ),
                                          )
                                        : h(
                                              EmptyState,
                                              null,
                                              '没有可用的工作流定义。请先在自动化配置中发布工作流。',
                                          ),
                                ),
                        pipelineIssueDetail &&
                            latestRun &&
                            h(
                                'div',
                                { style: { ...small, marginTop: -4 } },
                                `Pipeline 阶段：${pipelineIssueDetail.stage ?? '未知'}${pipelineNextText ? ' · 下一步：' + pipelineNextText : ''}`,
                            ),
                        latestRun &&
                            h(
                                Card,
                                { title: '执行流程图' },
                                h(TaskGraph, {
                                    key: latestRun.id,
                                    run: latestRun,
                                    openSession: openTaskSession,
                                    inspectedTask: selectedTask,
                                }),
                            ),
                        olderRunRows.length > 0 &&
                            h(
                                Card,
                                { title: evidenceLabel('运行历史', 'Previous runs') },
                                olderRunRows,
                            ),
                    ),

                    sessions: h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                        h(
                            Card,
                            {
                                title: `${t('conversations')} · ${sessionsForIssue.length}`,
                            },
                            h(
                                'p',
                                { style: { ...small, margin: '0 0 6px' } },
                                evidenceLabel('按工作流运行和任务步骤归档', 'Grouped by workflow run and task step'),
                            ),
                            sessionsForIssue.length
                                ? sessionRunGroups
                                : h(EmptyState, null, '暂无已关联的 Agent 会话。'),
                        ),
                        pipelineIssueDetail?.role_sessions?.length > 0 &&
                            h(
                                Card,
                                { title: 'Pipeline Agent 会话' },
                                pipelineIssueDetail.role_sessions.map((session) =>
                                    h(
                                        'div',
                                        {
                                            key: session.id,
                                            style: {
                                                borderTop: `1px solid ${T.borderSoft}`,
                                                padding: PAD.rowSub,
                                                display: 'flex',
                                                gap: 8,
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                            },
                                        },
                                        h(
                                            'b',
                                            { style: { fontSize: 12 } },
                                            session.role ?? session.label ?? 'Agent',
                                        ),
                                        h(
                                            'span',
                                            { style: { ...small, flex: 1 } },
                                            `${session.events ?? 0} ${evidenceLabel('条记录', 'events')}${session.started_at ? ' · ' + fmtTime(session.started_at) : ''}`,
                                        ),
                                        h(Pill, { s: session.status ?? 'completed' }),
                                        h(
                                            'details',
                                            null,
                                            h('summary', { style: { cursor: 'pointer', ...small } }, evidenceLabel('技术信息', 'Technical details')),
                                            h('div', { style: { ...small, overflowWrap: 'anywhere' } }, `${evidenceLabel('会话', 'Session')}: ${session.id}`),
                                        ),
                                        h(
                                            PrimButton,
                                            {
                                                onClick: () => {
                                                    const row = sessions.find(
                                                        (item) => item.id === session.id,
                                                    ) ?? {
                                                        ...session,
                                                        number:
                                                            pipelineIssueDetail.number ??
                                                            w.source_ref?.id,
                                                        source: 'pipeline',
                                                    };
                                                    return openSession(row, 'issues');
                                                },
                                            },
                                            t('openSession'),
                                        ),
                                    ),
                                ),
                            ),
                    ),
                    changes: h(
                        Card,
                        {
                            title: '代码变更与质量证据',
                            extra: h('span', { style: small }, `${patches.length} 个 PatchSet`),
                        },
                        // 工作区块（P1）：work item 的执行工作树标记。legacy 路径
                        // 的变更清单在 worktreeBlock（Pipeline 卡），LAEP 路径产物
                        // 在 PatchSet —— 这里只标 workspace + 分支。
                        w.workspace_path && workspaceBlock(w.workspace_path, patches.at(-1)?.branch),
                        patches.length
                            ? patches
                                  .slice()
                                  .reverse()
                                  .map((p) => patchCard(p, w.workspace_path))
                            : h(EmptyState, null, t('noChanges')),
                    ),
                    history: h(
                        'div',
                        { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                        h(
                            Card,
                            {
                                title: '活动时间线',
                                extra: h(
                                    'span',
                                    { style: small },
                                    `${history.length} 条摘要 · ${events.length} 个事件`,
                                ),
                            },
                            history.length ? historyTimeline : h(EmptyState, null, t('noHistory')),
                        ),
                        pipelineIssueDetail &&
                            h(
                                Card,
                                {
                                    title: 'Pipeline 工件与原始记录',
                                    extra: h(
                                        'span',
                                        { style: small },
                                        `${pipelineIssueDetail.events?.length ?? 0} 条事件`,
                                    ),
                                },
                                pipelineIssueDetail.worktree &&
                                    h(
                                        'div',
                                        { style: { fontSize: 11, color: T.fg2, marginBottom: 8 } },
                                        `工作树：${pipelineIssueDetail.worktree.dir ?? '—'} · 分支：${pipelineIssueDetail.worktree.branch ?? '—'} · ${pipelineIssueDetail.worktree.changed_files ?? 0} 个变更文件`,
                                    ),
                                h(
                                    'details',
                                    null,
                                    h(
                                        'summary',
                                        { style: { cursor: 'pointer', fontSize: 12 } },
                                        'Pipeline 事件详情',
                                    ),
                                    (pipelineIssueDetail.events ?? [])
                                        .slice()
                                        .reverse()
                                        .map((ev, i) =>
                                            h(
                                                'details',
                                                {
                                                    key: i,
                                                    style: {
                                                        borderTop: `1px solid ${T.borderSoft}`,
                                                        padding: '6px 0',
                                                    },
                                                },
                                                h(
                                                    'summary',
                                                    { style: { cursor: 'pointer', fontSize: 11 } },
                                                    `${ev.type ?? ev.event ?? '事件'} · ${ev.at ?? ev.timestamp ?? ''}`,
                                                ),
                                                h(
                                                    'pre',
                                                    {
                                                        style: {
                                                            whiteSpace: 'pre-wrap',
                                                            overflowWrap: 'anywhere',
                                                            fontSize: 10,
                                                            color: T.fg2,
                                                        },
                                                    },
                                                    JSON.stringify(
                                                        ev.data ?? ev.payload ?? ev,
                                                        null,
                                                        2,
                                                    ),
                                                ),
                                            ),
                                        ),
                                ),
                                pipelineIssueDetail?.log &&
                                    h(
                                        'details',
                                        { style: { marginTop: 8 } },
                                        h(
                                            'summary',
                                            { style: { cursor: 'pointer', fontSize: 12 } },
                                            'Pipeline 执行日志',
                                        ),
                                        h(
                                            'pre',
                                            {
                                                style: {
                                                    whiteSpace: 'pre-wrap',
                                                    overflowWrap: 'anywhere',
                                                    maxHeight: 500,
                                                    overflow: 'auto',
                                                    fontSize: 11,
                                                    color: T.fg2,
                                                    background: T.layer1,
                                                    borderRadius: R.inner,
                                                    padding: 12,
                                                },
                                            },
                                            pipelineIssueDetail.log,
                                        ),
                                    ),
                            ),
                        h(
                            Card,
                            {
                                title: '操作审计',
                                extra: h('span', { style: small }, `${auditRows.length} 条记录`),
                            },
                            auditRows.length
                                ? h(
                                      'details',
                                      null,
                                      h(
                                          'summary',
                                          { style: { cursor: 'pointer', fontSize: 12 } },
                                          '展开操作记录',
                                      ),
                                      auditRows,
                                  )
                                : h(EmptyState, null, '暂无相关审计操作。'),
                        ),
                    ),
                };

                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        Card,
                            { style: { padding: '18px 18px 14px' } },
                        h(
                            'div',
                            {
                                style: {
                                    display: 'flex',
                                    gap: 10,
                                    alignItems: 'flex-start',
                                    flexWrap: 'wrap',
                                },
                            },
                            h(
                                'div',
                                { style: { flex: '1 1 360px', minWidth: 0 } },
                                h('h2', { style: { fontSize: 23, lineHeight: 1.3, margin: '0 0 8px', color: T.fg } }, displayIssueTitle),
                                h(
                                    'div',
                                    { style: { display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' } },
                                    h(Pill, { s: w.status }),
                                    h('span', { title: lang === 'zh' ? (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[1] : (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[3], style: { display: 'inline-flex', alignItems: 'center', border: `1px solid ${PRIO_COLOR[w.priority] ?? T.border}`, borderRadius: 999, padding: '3px 10px', color: PRIO_COLOR[w.priority] ?? T.fg2, fontSize: 12, fontWeight: 650 } }, `${w.priority} · ${lang === 'zh' ? (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[0] : (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[2]}`),
                                    h(Pill, { s: KIND_LABEL[w.kind] ?? w.kind }),
                                    isMockIssue && h(Pill, { s: evidenceLabel('模拟数据', 'Mock data'), color: T.fg3 }),
                                ),
                            ),
                            h(
                                PrimButton,
                                {
                                    onClick: () => {
                                        setSelectedWorkItem(null);
                                        setIssueDetail(null);
                                        setPipelineIssueDetail(null);
                                    },
                                },
                                t('back'),
                            ),
                        ),
                        h(
                            'div',
                            {
                                style: {
                                    marginTop: 8,
                                    fontSize: 14,
                                    lineHeight: 1.6,
                                    color: T.fg2,
                                    display: '-webkit-box',
                                    WebkitLineClamp: 3,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                    maxWidth: 760,
                                },
                            },
                            w.description ||
                                (lang === 'zh' ? '没有填写描述。' : 'No description was provided.'),
                        ),
                        h(
                            'div',
                            {
                                style: {
                                    display: 'flex',
                                    gap: 10,
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                    marginTop: 8,
                                    ...small,
                                },
                            },
                            h('span', null, t('updated') + ': ' + relTime(w.updated_at)),
                            w.subsystem_tags?.length > 0 && h('span', { style: { display: 'inline-flex', gap: 5, flexWrap: 'wrap' } }, ...w.subsystem_tags.map((tag) => h('span', { key: tag, style: { borderRadius: 999, padding: '2px 8px', background: T.layer2, color: T.fg2 } }, tag))),
                        ),
                        h('details', { style: { marginTop: 8, borderTop: `1px solid ${T.borderSoft}`, paddingTop: 4, color: T.fg3 } },
                            h('summary', { style: { cursor: 'pointer', fontSize: 11, minHeight: 34, display: 'flex', alignItems: 'center' } }, lang === 'zh' ? '创建、来源与技术信息' : 'Created, source and technical details'),
                            h('div', { style: { display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11, paddingBottom: 6 } },
                                h('span', null, `${lang === 'zh' ? '工单 ID' : 'Work item ID'}: ${w.id}`),
                                h('span', null, `v${w.version}`),
                                h('span', null, `${t('created')}: ${fmtTime(w.created_at)}`),
                                h('span', null, `${t('owner')}: ${w.created_by ?? 'system'}`),
                                w.source_ref && h('span', null, `${lang === 'zh' ? '来源' : 'Source'}: ${w.source_ref.system ?? '—'}${w.source_ref.id ? ' · ' + w.source_ref.id : ''}`),
                            ),
                        ),
                    ),
                    h(
                        'div',
                        {
                            role: 'tablist',
                            'aria-label':
                                lang === 'zh' ? '工单详情分区' : 'Work item detail sections',
                            style: {
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 5,
                                borderBottom: `1px solid ${T.borderSoft}`,
                                paddingBottom: 8,
                            },
                        },
                        issueSections.map(([id, label]) =>
                            h(
                                PrimButton,
                                {
                                    key: id,
                                    role: 'tab',
                                    'aria-selected': issueSection === id,
                                    variant: issueSection === id ? 'primary' : 'outline',
                                    onClick: () => selectIssueSection(id),
                                },
                                label,
                            ),
                        ),
                    ),
                    issueContent[issueSection] ?? issueContent.overview,
                );
            }

            function openDiffViewer(diff, title = 'PatchSet diff') {
                const popup = window.open('', '_blank');
                if (!popup) {
                    say(
                        lang === 'zh'
                            ? '浏览器阻止了弹窗，请允许打开 Diff。'
                            : 'Popup blocked. Allow popups to open the diff viewer.',
                    );
                    return;
                }
                popup.document.write(
                    `<!doctype html><html><head><meta charset="utf-8"><title>Patch diff</title><style>body{margin:0;background:#0b1017;color:#e8eef6;font:13px/1.55 system-ui}header{position:sticky;top:0;background:#101a26;padding:12px 18px;border-bottom:1px solid #263649;font-weight:650}main{display:grid;grid-template-columns:250px minmax(0,1fr);min-height:calc(100vh - 48px)}aside{padding:14px;border-right:1px solid #263649;position:sticky;top:48px;height:calc(100vh - 76px);overflow:auto}aside a{display:block;color:#9abce6;padding:6px 4px;font:11px ui-monospace;text-decoration:none;overflow-wrap:anywhere}section{padding:12px 18px;min-width:0}.file{margin:0 0 18px;border:1px solid #263649;border-radius:8px;overflow:hidden}.file h3{font:12px ui-monospace;margin:0;padding:9px 12px;background:#162231;border-bottom:1px solid #263649}.file pre{margin:0;padding:10px 0;overflow:auto;font:12px/1.6 ui-monospace}.line{display:block;padding:0 12px;white-space:pre}.add{background:#123324;color:#9be2bd}.del{background:#3b2026;color:#ffb1b7}.hunk{color:#8db9f1;background:#172b43}.meta{color:#91a3b8}</style></head><body><header id="diff-title"></header><main><aside id="files"></aside><section id="content"></section></main></body></html>`,
                );
                const doc = popup.document,
                    nav = doc.getElementById('files'),
                    content = doc.getElementById('content');
                doc.getElementById('diff-title').textContent = title;
                const lines = String(diff ?? '').split('\n');
                let current = null,
                    index = 0;
                const createFile = (name) => {
                    const id = `file-${index++}`;
                    const a = doc.createElement('a');
                    a.href = `#${id}`;
                    a.textContent = name;
                    nav.appendChild(a);
                    const box = doc.createElement('div');
                    box.className = 'file';
                    box.id = id;
                    const h = doc.createElement('h3');
                    h.textContent = name;
                    const pre = doc.createElement('pre');
                    box.append(h, pre);
                    content.appendChild(box);
                    return pre;
                };
                for (const line of lines) {
                    const m = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
                    if (m) current = createFile(m[2]);
                    if (!current)
                        current = createFile(lang === 'zh' ? 'Diff 元信息' : 'Diff metadata');
                    const span = doc.createElement('span');
                    span.className =
                        'line' +
                        (line.startsWith('+') && !line.startsWith('+++')
                            ? ' add'
                            : line.startsWith('-') && !line.startsWith('---')
                              ? ' del'
                              : line.startsWith('@@')
                                ? ' hunk'
                                : line.startsWith('diff --git') ||
                                    line.startsWith('index ') ||
                                    line.startsWith('---') ||
                                    line.startsWith('+++')
                                  ? ' meta'
                                  : '');
                    span.textContent = line || ' ';
                    current.appendChild(span);
                }
                popup.focus();
            }

            function patchCard(p, ws) {
                const small = { fontSize: 11, color: T.fg3 };
                const open = !!expanded[p.id];
                const d = patchDetails[p.id];
                const gate = d?.gate;
                const reviews = d?.reviews ?? [];
                const checks = d?.quality_checks ?? [];
                const approvals = d?.approvals ?? [];
                const headSha = p.head_commit_sha ?? d?.head_commit_sha ?? null;
                const changedFiles = d?.changed_files ?? p.changed_files ?? [];
                const findings = reviews.flatMap((r) =>
                    (r.findings ?? []).map((f) => ({
                        ...f,
                        review_id: r.id,
                        reviewer: r.reviewer_id,
                        kind: r.kind,
                    })),
                );
                const blocking = findings.filter(
                    (f) =>
                        f.resolution_status === 'open' && ['critical', 'high'].includes(f.severity),
                );
                return h(
                    'div',
                    {
                        key: p.id,
                        style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.row },
                    },
                    h(
                        'div',
                        {
                            style: {
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                cursor: 'pointer',
                                flexWrap: 'wrap',
                            },
                            onClick: () => togglePatch(p.id),
                        },
                        h('span', { style: { color: T.fg3, fontSize: FS.hint } }, open ? '▾' : '▸'),
                        h('b', { style: { fontSize: FS.title } }, 'PatchSet #' + p.sequence),
                        h(
                            'span',
                            { style: { ...mono, fontSize: 11, color: T.fg3 } },
                            p.branch ?? '无分支',
                        ),
                        h(
                            'span',
                            { style: { fontSize: 11, color: T.fg3 } },
                            `${(p.changed_files ?? []).length} 文件 · ${p.insertions ?? 0}+ ${p.deletions ?? 0}-`,
                        ),
                        h('span', { style: { flex: 1 } }),
                        h(Pill, {
                            s: gate ? (gate.ready ? 'gate_ready' : 'gate_blocked') : 'pending',
                        }),
                    ),
                    h(
                        'div',
                        { style: { ...mono, fontSize: 10, color: T.fg3, marginTop: 3 } },
                        p.id + ' · diff ' + (p.diff_sha256 ?? '').slice(0, 16) + '…',
                    ),
                    open &&
                        h(
                            'div',
                            {
                                style: {
                                    marginTop: 8,
                                    padding: '8px 10px',
                                    border: `1px solid ${T.borderSoft}`,
                                    borderRadius: 8,
                                },
                            },
                            h(
                                'div',
                                { style: { fontSize: 11, color: T.fg3, marginBottom: 8 } },
                                `Base ${p.base_commit_sha ?? '—'} → Head ${p.head_commit_sha ?? '—'}`,
                            ),
                            (p.changed_files ?? []).length > 0 &&
                                h(
                                    'div',
                                    {
                                        style: {
                                            background: T.layer1,
                                            borderRadius: R.inner,
                                            padding: 8,
                                            marginBottom: 8,
                                        },
                                    },
                                    h('b', { style: { fontSize: FS.meta } }, '变更文件'),
                                    (changedFiles).map((file, i) => {
                                        const fp =
                                            typeof file === 'string'
                                                ? file
                                                : (file.path ?? file.new_path ?? file.old_path ?? '');
                                        const cut = fp.lastIndexOf('/');
                                        return h(
                                            'div',
                                            {
                                                key: i,
                                                style: {
                                                    ...mono,
                                                    fontSize: 10,
                                                    padding: '4px 0',
                                                    borderTop: `1px solid ${T.borderSoft}`,
                                                    color: T.fg2,
                                                },
                                            },
                                            typeof file === 'string' || fp
                                                ? [
                                                      cut >= 0 &&
                                                          h(
                                                              'span',
                                                              { key: 'd', style: { color: T.fg3 } },
                                                              fp.slice(0, cut + 1),
                                                          ),
                                                      h(
                                                          'span',
                                                          { key: 'b', style: { color: T.fg } },
                                                          cut >= 0 ? fp.slice(cut + 1) : fp,
                                                      ),
                                                  ]
                                                : `${file.status ?? 'M'}  ${file.old_path ?? JSON.stringify(file)}`,
                                        );
                                    }),
                                ),
                            gate
                                ? h(
                                      'div',
                                      {
                                          style: {
                                              display: 'flex',
                                              gap: 8,
                                              flexWrap: 'wrap',
                                              fontSize: 11,
                                              marginBottom: 8,
                                          },
                                      },
                                      h('span', null, '质量门：'),
                                      h(
                                          'span',
                                          { style: { color: gate.reviewed ? T.ok : T.fg3 } },
                                          gate.reviewed ? '✓ 已评审' : '— 未评审',
                                      ),
                                      h(
                                          'span',
                                          { style: { color: gate.checks_passed ? T.ok : T.fg3 } },
                                          gate.checks_passed ? '✓ 测试通过' : '— 无通过的检查',
                                      ),
                                      h(
                                          'span',
                                          { style: { color: gate.approved ? T.ok : T.fg3 } },
                                          gate.approved ? '✓ 已批准' : '— 未批准',
                                      ),
                                      h(
                                          'span',
                                          {
                                              style: {
                                                  color: gate.blocking_findings ? T.err : T.fg3,
                                              },
                                          },
                                          gate.blocking_findings
                                              ? `✗ ${gate.blocking_findings} 个阻塞 finding`
                                              : '✓ 无阻塞 finding',
                                      ),
                                      h(
                                          'span',
                                          {
                                              style: {
                                                  fontWeight: 700,
                                                  color: gate.ready ? T.ok : T.warn,
                                              },
                                          },
                                          gate.ready ? 'READY' : 'BLOCKED',
                                      ),
                                  )
                                : h(
                                      'div',
                                      { style: { color: T.fg3, fontSize: FS.meta } },
                                      '载入中…',
                                  ),
                            reviews.length > 0 &&
                                h(
                                    'div',
                                    {
                                        style: {
                                            margin: '10px 0',
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            paddingTop: 8,
                                        },
                                    },
                                    h('b', { style: { fontSize: 11, color: T.fg2 } }, '审查结论'),
                                    reviews
                                        .slice()
                                        .reverse()
                                        .map((review) =>
                                            h(
                                                'div',
                                                {
                                                    key: review.id,
                                                    style: {
                                                        display: 'flex',
                                                        flexWrap: 'wrap',
                                                        gap: 6,
                                                        alignItems: 'baseline',
                                                        paddingTop: 5,
                                                    },
                                                },
                                                h(Pill, { s: review.status }),
                                                h(
                                                    'span',
                                                    { style: { fontSize: 11, color: T.fg3 } },
                                                    `${review.kind ?? 'review'} · ${review.reviewer_id ?? 'reviewer'}`,
                                                ),
                                                h(
                                                    'span',
                                                    {
                                                        style: {
                                                            flex: '1 1 100%',
                                                            fontSize: 12,
                                                            color: T.fg2,
                                                            whiteSpace: 'pre-wrap',
                                                        },
                                                    },
                                                    review.summary || '未填写审查摘要',
                                                ),
                                            ),
                                        ),
                                ),
                            checks.length > 0 &&
                                h(
                                    'div',
                                    {
                                        style: {
                                            margin: '10px 0',
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            paddingTop: 8,
                                        },
                                    },
                                    h('b', { style: { fontSize: 11, color: T.fg2 } }, '质量检查'),
                                    checks
                                        .slice()
                                        .reverse()
                                        .map((check) =>
                                            h(
                                                'div',
                                                {
                                                    key: check.id,
                                                    style: {
                                                        borderTop: `1px solid ${T.borderSoft}`,
                                                        padding: '6px 0',
                                                    },
                                                },
                                                h(
                                                    'div',
                                                    {
                                                        style: {
                                                            display: 'flex',
                                                            gap: 7,
                                                            alignItems: 'center',
                                                            flexWrap: 'wrap',
                                                        },
                                                    },
                                                    h(Pill, { s: check.status }),
                                                    h(
                                                        'b',
                                                        { style: { fontSize: 11 } },
                                                        check.check_type ?? '检查',
                                                    ),
                                                    h(
                                                        'span',
                                                        {
                                                            style: {
                                                                ...mono,
                                                                fontSize: 10,
                                                                color: T.fg3,
                                                                overflowWrap: 'anywhere',
                                                            },
                                                        },
                                                        check.command || '未记录命令',
                                                    ),
                                                ),
                                                h(
                                                    'div',
                                                    {
                                                        style: {
                                                            fontSize: 11,
                                                            color: T.fg2,
                                                            marginTop: 3,
                                                        },
                                                    },
                                                    check.summary || '未填写检查摘要',
                                                ),
                                                (check.evidence ?? []).length > 0 &&
                                                    h(
                                                        'details',
                                                        { style: { marginTop: 3 } },
                                                        h(
                                                            'summary',
                                                            {
                                                                style: {
                                                                    cursor: 'pointer',
                                                                    fontSize: 10,
                                                                    color: T.fg3,
                                                                },
                                                            },
                                                            `查看证据 · ${check.evidence.length} 项`,
                                                        ),
                                                        h(
                                                            'ul',
                                                            {
                                                                style: {
                                                                    margin: '4px 0',
                                                                    paddingLeft: 18,
                                                                    fontSize: 10,
                                                                    color: T.fg2,
                                                                },
                                                            },
                                                            check.evidence.map((evidence, i) =>
                                                                h(
                                                                    'li',
                                                                    {
                                                                        key: i,
                                                                        style: {
                                                                            overflowWrap:
                                                                                'anywhere',
                                                                        },
                                                                    },
                                                                    typeof evidence === 'string'
                                                                        ? evidence
                                                                        : JSON.stringify(evidence),
                                                                ),
                                                            ),
                                                        ),
                                                    ),
                                            ),
                                        ),
                                ),
                            approvals.length > 0 &&
                                h(
                                    'div',
                                    {
                                        style: {
                                            margin: '10px 0',
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            paddingTop: 8,
                                        },
                                    },
                                    h('b', { style: { fontSize: 11, color: T.fg2 } }, '批准记录'),
                                    approvals
                                        .slice()
                                        .reverse()
                                        .map((approval) =>
                                            h(
                                                'div',
                                                {
                                                    key: approval.id,
                                                    style: {
                                                        display: 'flex',
                                                        flexWrap: 'wrap',
                                                        gap: 7,
                                                        paddingTop: 5,
                                                    },
                                                },
                                                h(Pill, { s: approval.decision }),
                                                h(
                                                    'span',
                                                    { style: small },
                                                    `${approval.actor_id ?? '维护者'} · ${approval.actor_role ?? ''}`,
                                                ),
                                                h(
                                                    'span',
                                                    {
                                                        style: {
                                                            flex: '1 1 100%',
                                                            fontSize: 11,
                                                            color: T.fg2,
                                                        },
                                                    },
                                                    approval.reason || '未填写批准理由',
                                                ),
                                            ),
                                        ),
                                ),
                            h(
                                'div',
                                { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                                h(
                                    PrimButton,
                                    {
                                        variant: 'primary',
                                        busy: busy === 'rev-ok:' + p.id,
                                        disabled: busy != null || !gate,
                                        onClick: (e) => {
                                            e.stopPropagation();
                                            const summary = prompt(
                                                '人工审查结论（通过）：',
                                                'LGTM',
                                            );
                                            if (summary === null) return;
                                            act('rev-ok:' + p.id, async () => {
                                                await api('patchsets/' + p.id + '/reviews', {
                                                    body: {
                                                        kind: 'human',
                                                        reviewer_id: 'maintainer',
                                                        status: 'accepted',
                                                        summary,
                                                        findings: [],
                                                    },
                                                });
                                                await reloadPatch(p.id);
                                            });
                                        },
                                    },
                                    '审查通过',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        busy: busy === 'rev-cr:' + p.id,
                                        disabled: busy != null || !gate,
                                        onClick: (e) => {
                                            e.stopPropagation();
                                            const summary = prompt('要求修改的理由：');
                                            if (summary === null) return;
                                            const raw = prompt(
                                                'Findings JSON 数组（可留空）：示例 [{"severity":"high","title":"回归风险","description":"说明"}]',
                                                '[]',
                                            );
                                            if (raw === null) return;
                                            let findings = [];
                                            try {
                                                findings = JSON.parse(raw || '[]');
                                                if (!Array.isArray(findings))
                                                    throw new Error('必须是 JSON 数组');
                                            } catch (err) {
                                                say('Findings 无效：' + err.message);
                                                return;
                                            }
                                            act('rev-cr:' + p.id, async () => {
                                                await api('patchsets/' + p.id + '/reviews', {
                                                    body: {
                                                        kind: 'human',
                                                        reviewer_id: 'maintainer',
                                                        status: 'changes_requested',
                                                        summary,
                                                        findings,
                                                    },
                                                });
                                                await reloadPatch(p.id);
                                            });
                                        },
                                    },
                                    '要求修改',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        busy: busy === 'chk:' + p.id,
                                        disabled: busy != null || !gate,
                                        onClick: (e) => {
                                            e.stopPropagation();
                                            const command = prompt(
                                                '测试命令 / 检查名称：',
                                                'ninja check-llvm',
                                            );
                                            if (command === null) return;
                                            const summary = prompt('测试摘要：', 'lit 回归通过');
                                            if (summary === null) return;
                                            act('chk:' + p.id, async () => {
                                                await api('patchsets/' + p.id + '/checks', {
                                                    body: {
                                                        status: 'passed',
                                                        check_type: 'llvm-test',
                                                        command,
                                                        summary,
                                                        evidence: [command],
                                                    },
                                                });
                                                await reloadPatch(p.id);
                                            });
                                        },
                                    },
                                    '记录测试通过',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        variant: 'primary',
                                        busy: busy === 'apr:' + p.id,
                                        disabled: busy != null || !gate,
                                        title:
                                            gate && !gate.reviewed
                                                ? '必须先有 accepted review'
                                                : 'Maintainer 批准（绑定当前 diff SHA）',
                                        onClick: (e) => {
                                            e.stopPropagation();
                                            if (gate && !gate.reviewed) {
                                                say('必须先有 accepted review 才能批准');
                                                return;
                                            }
                                            const reason = prompt('Maintainer 批准理由：');
                                            if (reason === null) return;
                                            act('apr:' + p.id, async () => {
                                                await api('approvals', {
                                                    body: {
                                                        subject_type: 'patchset',
                                                        subject_id: p.id,
                                                        subject_version: d.diff_sha256,
                                                        decision: 'approved',
                                                        actor_id: 'maintainer',
                                                        actor_role: 'maintainer',
                                                        reason,
                                                    },
                                                });
                                                await reloadPatch(p.id);
                                            });
                                        },
                                    },
                                    'Maintainer 批准',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        disabled: busy != null,
                                        onClick: (e) => {
                                            e.stopPropagation();
                                            openDiffViewer(
                                                d?.diff ?? p.diff ?? '',
                                                `PatchSet #${p.sequence} · ${p.branch ?? 'unbranched'}`,
                                            );
                                        },
                                    },
                                    '查看 Diff',
                                ),
                                ws &&
                                    headSha &&
                                    betterSidebarService() &&
                                    h(
                                        PrimButton,
                                        {
                                            disabled: busy != null,
                                            title: t('wtOpenHint'),
                                            onClick: (e) => {
                                                e.stopPropagation();
                                                // 快照提交是主检出仓库里的真 commit
                                                // （commit-tree 产物，parent = patchset base），
                                                // better-sidebar 的 commit diff 正好渲染
                                                // 「该提交相对父提交的完整 patch」= PatchSet diff。
                                                betterSidebarService()?.openTab({
                                                    type: 'diff',
                                                    title: `PatchSet #${p.sequence}`,
                                                    diff: {
                                                        kind: 'commit',
                                                        hash: headSha.slice(0, 8),
                                                        hashFull: headSha,
                                                        subject: `PatchSet #${p.sequence}`,
                                                        worktree: ws,
                                                        repoRoot: ws,
                                                    },
                                                });
                                            },
                                        },
                                        t('wtSidebarDiff'),
                                    ),
                            ),
                            findings.length > 0 &&
                                h(
                                    'div',
                                    { style: { marginTop: 10 } },
                                    h(
                                        'div',
                                        {
                                            style: {
                                                fontSize: 12,
                                                fontWeight: 600,
                                                color: T.fg2,
                                                marginBottom: 4,
                                            },
                                        },
                                        'Findings',
                                        ` (${findings.length})`,
                                    ),
                                    findings.map((f) =>
                                        h(
                                            'div',
                                            {
                                                key: f.id,
                                                style: {
                                                    display: 'flex',
                                                    alignItems: 'center',
                                                    gap: 8,
                                                    padding: '4px 0',
                                                    flexWrap: 'wrap',
                                                },
                                            },
                                            h(
                                                'span',
                                                {
                                                    style: {
                                                        fontSize: 11,
                                                        fontWeight: 700,
                                                        color: SEV_COLOR[f.severity] ?? T.fg2,
                                                    },
                                                },
                                                f.severity,
                                            ),
                                            h('span', { style: { fontSize: 12 } }, f.title),
                                            f.file_path &&
                                                h(
                                                    'span',
                                                    {
                                                        style: {
                                                            ...mono,
                                                            fontSize: 10,
                                                            color: T.fg3,
                                                        },
                                                    },
                                                    f.file_path +
                                                        (f.line_start ? ':' + f.line_start : ''),
                                                ),
                                            h(
                                                'span',
                                                { style: { fontSize: 10, color: T.fg3 } },
                                                f.kind + '/' + f.reviewer,
                                            ),
                                            h('span', { style: { flex: 1 } }),
                                            f.resolution_status === 'open' &&
                                                ['critical', 'high'].includes(f.severity)
                                                ? h(
                                                      PrimButton,
                                                      {
                                                          busy: busy === 'fnd:' + f.id,
                                                          disabled: busy != null,
                                                          onClick: (e) => {
                                                              e.stopPropagation();
                                                              act('fnd:' + f.id, async () => {
                                                                  await api(
                                                                      'patchsets/' +
                                                                          p.id +
                                                                          '/findings',
                                                                      {
                                                                          body: {
                                                                              review_id:
                                                                                  f.review_id,
                                                                              finding_id: f.id,
                                                                              resolution:
                                                                                  'resolved',
                                                                          },
                                                                      },
                                                                  );
                                                                  await reloadPatch(p.id);
                                                              });
                                                          },
                                                      },
                                                      '标记已解决',
                                                  )
                                                : h(Pill, { s: f.resolution_status }),
                                        ),
                                    ),
                                ),
                        ),
                );
            }

            function sessionsView() {
                const metaStyle = { fontSize: FS.meta, color: T.fg3, overflowWrap: 'anywhere' };
                const roleTitle = (role) => ({
                    llvm_tech_lead: evidenceLabel('技术负责人', 'Technical lead'),
                    loongarch_backend_engineer: evidenceLabel('LoongArch 后端工程师', 'LoongArch backend engineer'),
                    test_engineer: evidenceLabel('测试工程师', 'Test engineer'),
                    independent_reviewer: evidenceLabel('独立审查员', 'Independent reviewer'),
                    security_reviewer: evidenceLabel('安全审查员', 'Security reviewer'),
                    maintainer: evidenceLabel('维护者', 'Maintainer'),
                })[role] ?? (role ? role.replaceAll('_', ' ') : evidenceLabel('Agent', 'Agent'));
                const groups = new Map();
                for (const row of sessions) {
                    const key =
                        row.run_id ?? `pipeline:${row.work_item_id ?? row.number ?? 'unknown'}`;
                    if (!groups.has(key)) groups.set(key, new Map());
                    const tasks = groups.get(key),
                        taskKey = row.task_id ?? row.role ?? 'agent';
                    if (!tasks.has(taskKey)) tasks.set(taskKey, []);
                    tasks.get(taskKey).push(row);
                }
                const groupsView = [...groups].map(([id, tasks], index) => {
                    const first = tasks.values().next().value[0];
                    const active = [...tasks.values()].some((rows) =>
                        rows.some((row) => row.id === selectedSession?.id),
                    );
                    const issueTitle = first.issue_title
                        ? first.issue_title.replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '[MOCK] ')
                        : evidenceLabel('未关联工单', 'Unlinked work item');
                    const workflowTitle = ({
                        'llvm.issue-fix': evidenceLabel('LLVM 问题修复', 'LLVM issue fix'),
                        'llvm.patch-review': evidenceLabel('补丁独立审查', 'Independent patch review'),
                    })[first.workflow_id] ?? first.workflow_id ?? evidenceLabel('Pipeline', 'Pipeline');
                    return h(
                        'details',
                        {
                            key: id,
                            open: active || index === 0,
                            style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.row },
                        },
                        h(
                            'summary',
                            { style: { cursor: 'pointer', fontSize: FS.title, fontWeight: 650 } },
                            issueTitle,
                            h(
                                'span',
                                { style: { ...metaStyle, marginLeft: 7, fontWeight: 400 } },
                                first.run_id
                                    ? `${workflowTitle}${first.workflow_version ? ' · v' + first.workflow_version : ''}`
                                    : evidenceLabel('Pipeline 兼容流程', 'Pipeline compatibility flow'),
                            ),
                        ),
                        h(
                            'details',
                            { style: { marginTop: 4 } },
                            h('summary', { style: { cursor: 'pointer', ...metaStyle } }, evidenceLabel('运行标识与来源', 'Run identifiers and source')),
                            h(
                                'div',
                                { style: { ...metaStyle, overflowWrap: 'anywhere', padding: '4px 0' } },
                                `${evidenceLabel('运行', 'Run')}: ${first.run_id ?? 'Pipeline'}${first.work_item_id ? ' · ' + evidenceLabel('工单', 'Work item') + ': ' + first.work_item_id : ''}${first.number ? ' · LLVM #' + first.number : ''}`,
                            ),
                        ),
                        [...tasks].map(([taskId, rows]) =>
                            h(
                                'section',
                                {
                                    key: taskId,
                                    style: {
                                        borderLeft: `1px solid ${T.borderSoft}`,
                                        paddingLeft: 10,
                                        marginTop: 10,
                                    },
                                },
                                h(
                                    'b',
                                    { style: { fontSize: FS.meta } },
                                rows[0].task_title ?? roleTitle(rows[0].role),
                                ),
                                rows.map((row) =>
                                    h(
                                        'div',
                                        {
                                            key: row.id,
                                            style: {
                                                display: 'flex',
                                                alignItems: 'center',
                                                gap: 7,
                                                flexWrap: 'wrap',
                                                paddingTop: 6,
                                            },
                                        },
                                        h(
                                            PrimButton,
                                            {
                                                onClick: () => openSession(row, sessionReturn),
                                                variant:
                                                    row.id === selectedSession?.id
                                                        ? 'primary'
                                                        : 'outline',
                                            },
                                            row.attempt_count || row.round
                                                ? evidenceLabel('尝试', 'Attempt') +
                                                      ' ' +
                                                      (row.attempt_count ?? row.round)
                                                : evidenceLabel('查看会话', 'Open session'),
                                        ),
                                        row.status && h(Pill, { s: row.status }),
                                        h('span', { style: metaStyle }, fmtTime(row.started_at)),
                                    ),
                                ),
                            ),
                        ),
                    );
                });
                const detail = sessionDetail;
                const evidence = detail?.prompt,
                    metrics = detail?.metrics,
                    usage = metrics?.usage;
                const attempt = detail?.attempt,
                    task = detail?.task;
                const unknown = evidenceLabel('未采集', 'Unavailable');
                const timeline =
                    detail &&
                    h(
                        'div',
                        null,
                        (detail.timeline ?? []).map((event, index) =>
                            h(
                                'div',
                                {
                                    key: index,
                                    style: {
                                        borderTop: `1px solid ${T.borderSoft}`,
                                        padding: PAD.rowSub,
                                    },
                                },
                                h(
                                    'div',
                                    {
                                        style: {
                                            display: 'flex',
                                            gap: 8,
                                            justifyContent: 'space-between',
                                        },
                                    },
                                    h('b', { style: { fontSize: FS.meta } }, event.type),
                                    h(
                                        'span',
                                        { style: metaStyle },
                                        event.time ? new Date(event.time).toLocaleTimeString() : '',
                                    ),
                                ),
                                h(
                                    'div',
                                    {
                                        style: {
                                            fontSize: FS.title,
                                            color: T.fg2,
                                            whiteSpace: 'pre-wrap',
                                            overflowWrap: 'anywhere',
                                            marginTop: 4,
                                        },
                                    },
                                    event.summary,
                                ),
                            ),
                        ),
                        detail.next_offset != null &&
                            h(
                                PrimButton,
                                {
                                    onClick: async () => {
                                        try {
                                            const more = await api(
                                                `${sessionPath(selectedSession)}?offset=${detail.next_offset}&limit=100`,
                                            );
                                            setSessionDetail((current) =>
                                                current?.meta.id === detail.meta.id &&
                                                current.next_offset === detail.next_offset
                                                    ? {
                                                          ...more,
                                                          timeline: [
                                                              ...current.timeline,
                                                              ...more.timeline,
                                                          ],
                                                      }
                                                    : current,
                                            );
                                        } catch (error) {
                                            say(String(error.message ?? error));
                                        }
                                    },
                                },
                                '加载更多事件',
                            ),
                    );
                const trace = detail
                    ? h(
                          'div',
                          { key: detail.meta.id },
                          h(
                              'div',
                              { style: { fontSize: FS.title, fontWeight: 650, marginBottom: 6 } },
                              task?.title ?? roleTitle(detail.meta.role),
                          ),
                          h(
                              'details',
                              { style: { marginBottom: 8 } },
                              h('summary', { style: { cursor: 'pointer', ...metaStyle } }, evidenceLabel('会话技术标识', 'Session identifiers')),
                              h('div', { style: { ...metaStyle, overflowWrap: 'anywhere', padding: '4px 0' } }, detail.meta.id),
                          ),
                          h(
                              'div',
                              { style: { ...metaStyle, margin: '8px 0', lineHeight: 1.7 } },
                              [
                                  roleTitle(detail.meta.role),
                                  duration(metrics?.duration_ms ?? attempt?.duration_ms),
                                  evidenceLabel('输入 token', 'Input tokens') +
                                      ' ' +
                                      (usage?.input_tokens ?? unknown),
                                  evidenceLabel('输出 token', 'Output tokens') +
                                      ' ' +
                                      (usage?.output_tokens ?? unknown),
                                  evidenceLabel('成本', 'Cost') +
                                      ' ' +
                                      (usage?.cost_usd == null ? unknown : '$' + usage.cost_usd),
                                  usage?.partial
                                      ? evidenceLabel('部分 token 数据', 'Partial token data')
                                      : null,
                              ]
                                  .filter(Boolean)
                                  .join(' · '),
                          ),
                          h(
                              'div',
                              {
                                  style: {
                                      display: 'flex',
                                      gap: 6,
                                      flexWrap: 'wrap',
                                      marginBottom: 10,
                                  },
                              },
                              sessionReturn &&
                                  h(
                                      PrimButton,
                                      { onClick: () => setView(sessionReturn) },
                                      sessionReturn === 'issues'
                                          ? evidenceLabel('返回工单', 'Back to issue')
                                          : evidenceLabel(
                                                '返回 Agent 与提示词',
                                                'Back to agents and prompts',
                                            ),
                                  ),
                              h(
                                  PrimButton,
                                  {
                                      onClick: () => {
                                          navigator.clipboard?.writeText(detail.meta.id);
                                          say('Session ID 已复制');
                                      },
                                  },
                                  '复制 Session ID',
                              ),
                              detail.target &&
                                  h(
                                      PrimButton,
                                      {
                                          onClick: () => {
                                              navigator.clipboard?.writeText(
                                                  JSON.stringify(detail.target, null, 2),
                                              );
                                              say(t('copyTarget'));
                                          },
                                      },
                                      t('copyTarget'),
                                  ),
                          ),
                          detail.message &&
                              h(
                                  'p',
                                  { style: { ...metaStyle, color: T.warn } },
                                  t('conversationUnavailable'),
                              ),
                          evidence
                              ? h(
                                    'section',
                                    {
                                        style: {
                                            background: T.layer2,
                                            borderRadius: R.inner,
                                            padding: 10,
                                            marginBottom: 10,
                                        },
                                    },
                                    h(
                                        'div',
                                        { style: metaStyle },
                                        [
                                            evidence.path,
                                            evidence.mode,
                                            evidence.version?.slice(0, 12),
                                        ]
                                            .filter(Boolean)
                                            .join(' · '),
                                    ),
                                    h(Evidence, {
                                        label: evidenceLabel(
                                            '实际发送的提示词（脱敏）',
                                            'Rendered prompt (redacted)',
                                        ),
                                        value: evidence.text,
                                        open: sessionReturn === 'team',
                                    }),
                                )
                              : h(
                                    'p',
                                    { style: metaStyle },
                                    evidenceLabel(
                                        '该会话没有归档实际提示词。',
                                        'No rendered prompt was archived for this session.',
                                    ),
                                ),
                          task &&
                              h(Evidence, {
                                  label: evidenceLabel('输入摘要', 'Input summary'),
                                  value: attempt?.input_summary ?? task.input_artifacts,
                              }),
                          task &&
                              h(Evidence, {
                                  label: evidenceLabel('执行结论', 'Outcome'),
                                  value: attempt
                                      ? (attempt.output ?? attempt.error)
                                      : task.session_id === detail.meta.id
                                        ? (task.output ?? task.error)
                                        : null,
                              }),
                          detail.tool_calls?.length > 0 &&
                              h(
                                  'details',
                                  { style: { margin: '12px 0' } },
                                  h(
                                      'summary',
                                      {
                                          style: {
                                              fontSize: FS.title,
                                              fontWeight: 650,
                                              cursor: 'pointer',
                                          },
                                      },
                                      evidenceLabel('工具调用', 'Tool calls') +
                                          ' · ' +
                                          detail.tool_calls.length,
                                  ),
                                  detail.tool_calls.map((call, index) =>
                                      h(
                                          'div',
                                          {
                                              key: index,
                                              style: {
                                                  ...metaStyle,
                                                  borderTop: `1px solid ${T.borderSoft}`,
                                                  padding: PAD.rowSub,
                                              },
                                          },
                                          h(
                                              'b',
                                              { style: { color: T.fg2, marginRight: 8 } },
                                              call.name,
                                          ),
                                          duration(call.duration_ms),
                                          call.status &&
                                              h(
                                                  'span',
                                                  { style: { marginLeft: 6 } },
                                                  h(Pill, { s: call.status }),
                                              ),
                                      ),
                                  ),
                              ),
                          timeline,
                      )
                    : h(
                          EmptyState,
                          null,
                          evidenceLabel(
                              '选择一次执行查看提示词、工具调用和会话记录。',
                              'Select an attempt to inspect the prompt, tools and transcript.',
                          ),
                      );
                return h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            gridTemplateColumns: narrow
                                ? '1fr'
                                : 'minmax(0, .9fr) minmax(0, 1.3fr)',
                            gap: 12,
                            alignItems: 'start',
                        },
                    },
                    h(
                        Card,
                        { title: evidenceLabel('运行轨迹', 'Run traces') },
                        groupsView.length
                            ? groupsView
                            : h(
                                  EmptyState,
                                  null,
                                  '尚未捕获到 Agent Session。角色会话运行后，事件轨迹会自动归档到 Issue。',
                              ),
                    ),
                    h(
                        Card,
                        {
                            title: detail
                                ? evidenceLabel('会话详情', 'Session details')
                                : evidenceLabel('执行轨迹', 'Execution trace'),
                            extra:
                                detail &&
                                h(
                                    PrimButton,
                                    {
                                        onClick: () => {
                                            setSessionDetail(null);
                                            setSelectedSession(null);
                                            setSessionReturn(null);
                                        },
                                    },
                                    '关闭详情',
                                ),
                        },
                        trace,
                    ),
                );
            }

            function gitlabView() {
                const entries = gitlabConfig?.entries ?? {};
                const value = (k) => entries[k]?.value ?? '';
                const save = async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    const values = {
                        gitlabUrl: f.get('gitlabUrl'),
                        gitlabProject: f.get('gitlabProject'),
                        gitlabTargetBranch: f.get('gitlabTargetBranch'),
                        webhookPublicUrl: f.get('webhookPublicUrl'),
                    };
                    await act('gitlab:config', async () => {
                        const r = await api('integrations/gitlab/config', { body: { values } });
                        return r;
                    });
                };
                // 使用点卡为静态说明：文案与 pipeline/gitlab.js、pipeline/webhook.js 的实现
                // 同步维护（ai/* 前缀强制、payload 仅信号、main 同步、审阅轮询）。
                const usageRow = (name, badge, desc) =>
                    h(
                        'div',
                        {
                            key: name,
                            style: {
                                display: 'flex',
                                gap: 8,
                                alignItems: 'baseline',
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: '6px 0',
                                fontSize: FS.meta,
                            },
                        },
                        h('b', { style: { flexShrink: 0 } }, name),
                        h(
                            'span',
                            {
                                style: {
                                    flexShrink: 0,
                                    fontSize: FS.hint,
                                    color: T.fg3,
                                    border: `1px solid ${T.borderSoft}`,
                                    borderRadius: R.chip,
                                    padding: '1px 6px',
                                    whiteSpace: 'nowrap',
                                },
                            },
                            badge,
                        ),
                        h('span', { style: { color: T.fg3, flex: 1, fontSize: FS.hint } }, desc),
                    );
                return h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                            gap: 12,
                        },
                    },
                    h(
                        Card,
                        { title: 'GitLab 在流水线中的角色', style: { gridColumn: '1 / -1' } },
                        h(
                            'div',
                            { style: { fontSize: FS.hint, color: T.fg3, lineHeight: 1.7 } },
                            '内部 GitLab 是修复代码的 MR 审阅平台：GitHub 上游对自动化只读，Agent 的修复以 ai/* 分支推送到内部 GitLab 并自动创建 MR，人工审阅评论驱动下一轮修订。',
                        ),
                        h(
                            'div',
                            { style: { fontSize: FS.hint, color: T.fg2, marginTop: 6 } },
                            'GitHub issue → Agent 修复 → 推送 ai/* 分支 → 自动创建 MR → 审阅人评论 → Webhook / 轮询感知 → 修订再推（循环）→ 人工合并',
                        ),
                    ),
                    h(
                        Card,
                        { title: '流水线在哪些环节使用 GitLab', style: { gridColumn: '1 / -1' } },
                        usageRow(
                            '发布',
                            '写',
                            '推送 ai/* 分支（仅允许 ai/ 前缀）+ 按下方 Target Branch 创建 MR；写操作走 Pipeline 写前队列。',
                        ),
                        usageRow(
                            '审阅',
                            '读+信号',
                            '轮询 MR 评论，并经下方 Webhook 接收 note / MR 事件；payload 仅作「有新审阅意见」信号，内容以 API 重读为准；系统与 CI 自身评论被过滤。',
                        ),
                        usageRow('收尾', '写', '关闭 MR 并附原因评论。'),
                        usageRow(
                            '同步',
                            '写',
                            '本机 fetch 上游 main 后 force-push 到 GitLab main，使其恒等于 GitHub 上游。',
                        ),
                        h(
                            'div',
                            { style: { fontSize: FS.hint, color: T.fg3, marginTop: 8 } },
                            'GitHub 上游保持只读；所有对 GitLab 的远程写操作受 Pipeline 写前队列与配置策略约束。',
                        ),
                    ),
                    h(
                        Card,
                        { title: 'GitLab 连接 · 内部审阅平台' },
                        h(
                            'form',
                            { onSubmit: save },
                            field(
                                'GitLab URL',
                                h(PrimInput, {
                                    name: 'gitlabUrl',
                                    defaultValue: value('gitlabUrl'),
                                }),
                                '内部 GitLab 站点地址',
                            ),
                            field(
                                'Project Path',
                                h(PrimInput, {
                                    name: 'gitlabProject',
                                    defaultValue: value('gitlabProject'),
                                }),
                                '修复 MR 所在项目',
                            ),
                            field(
                                'Target Branch',
                                h(PrimInput, {
                                    name: 'gitlabTargetBranch',
                                    defaultValue: value('gitlabTargetBranch'),
                                }),
                                '修复 MR 的目标分支',
                            ),
                            field(
                                'Webhook Callback URL',
                                h(PrimInput, {
                                    name: 'webhookPublicUrl',
                                    defaultValue: value('webhookPublicUrl'),
                                }),
                                'GitLab 在 MR / 评论事件时回调此地址',
                            ),
                            gitlabProjects.length > 0 &&
                                field(
                                    '可访问 GitLab Projects',
                                    h(
                                        'select',
                                        {
                                            style: inputStyle,
                                            value: value('gitlabProject'),
                                            onChange: (e) =>
                                                act('gitlab:project', () =>
                                                    api('integrations/gitlab/config', {
                                                        body: {
                                                            values: {
                                                                gitlabProject: e.target.value,
                                                            },
                                                        },
                                                    }),
                                                ),
                                        },
                                        gitlabProjects.map((p) =>
                                            h(
                                                'option',
                                                { key: p.id, value: p.path_with_namespace },
                                                p.path_with_namespace,
                                            ),
                                        ),
                                    ),
                                ),
                            h(
                                'div',
                                {
                                    style: {
                                        display: 'flex',
                                        gap: 8,
                                        alignItems: 'center',
                                        marginTop: 8,
                                    },
                                },
                                h(
                                    PrimButton,
                                    { variant: 'primary', type: 'submit', disabled: busy != null },
                                    '保存连接配置',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        disabled: busy != null,
                                        onClick: () =>
                                            act('gitlab:test', async () => {
                                                const r = await api('integrations/gitlab/test', {
                                                    body: {},
                                                });
                                                setGitlabTest(r);
                                                return { summary: '连接测试完成' };
                                            }),
                                    },
                                    '测试连接',
                                ),
                            ),
                        ),
                    ),
                    h(
                        Card,
                        { title: '凭据与 Webhook Secret' },
                        h(
                            'div',
                            { style: { fontSize: 11, color: T.fg3, marginBottom: 5 } },
                            '当前 Token：' + (gitlabConfig?.token?.masked ?? '未配置'),
                        ),
                        h(
                            'form',
                            {
                                onSubmit: async (e) => {
                                    e.preventDefault();
                                    const f = new FormData(e.target);
                                    await act('gitlab:token', () =>
                                        api('integrations/gitlab/token', {
                                            body: { token: f.get('token') },
                                        }),
                                    );
                                    e.target.reset();
                                },
                            },
                            field(
                                '更新 Personal Access Token',
                                h(PrimInput, {
                                    name: 'token',
                                    type: 'password',
                                    required: true,
                                    placeholder: 'glpat-…',
                                }),
                                'PAT 需具备 api + write_repository 权限；保存至 ~/.llvm-pipeline-gitlab-token（0600），界面仅显示掩码。',
                            ),
                            h(
                                PrimButton,
                                { variant: 'primary', type: 'submit', disabled: busy != null },
                                '安全保存 Token',
                            ),
                        ),
                        h(
                            'div',
                            {
                                style: {
                                    borderTop: `1px solid ${T.borderSoft}`,
                                    marginTop: 12,
                                    paddingTop: 12,
                                },
                            },
                            h(
                                'div',
                                { style: { fontSize: 11, color: T.fg3, marginBottom: 5 } },
                                'Webhook Secret：' + (gitlabConfig?.webhook?.masked ?? '未配置'),
                            ),
                            h(
                                PrimButton,
                                {
                                    disabled: busy != null,
                                    onClick: () =>
                                        act('gitlab:webhook-secret', async () => {
                                            const r = await api(
                                                'integrations/gitlab/webhook-secret',
                                                { body: {} },
                                            );
                                            setNewWebhookSecret(r.secret ?? '');
                                            return {
                                                summary:
                                                    'Webhook Secret 已生成，请立即复制并粘贴到 GitLab',
                                            };
                                        }),
                                },
                                '生成 / 轮换 Secret',
                            ),
                            newWebhookSecret &&
                                h(
                                    'div',
                                    { style: { marginTop: 8 } },
                                    h(
                                        'code',
                                        {
                                            style: {
                                                ...mono,
                                                display: 'block',
                                                padding: 8,
                                                background: T.layer2,
                                                borderRadius: R.chip,
                                            },
                                        },
                                        newWebhookSecret,
                                    ),
                                    h(
                                        PrimButton,
                                        {
                                            onClick: () => {
                                                navigator.clipboard?.writeText(newWebhookSecret);
                                                say('Secret 已复制');
                                            },
                                        },
                                        '复制 Secret',
                                    ),
                                ),
                            h(
                                'div',
                                { style: { fontSize: 11, color: T.fg3, marginTop: 8 } },
                                'Webhook 接收端沿用 Pipeline 的签名校验、事件去重和投递记录。Secret 仅在生成时明文返回一次。',
                            ),
                        ),
                    ),
                    h(
                        Card,
                        {
                            title: '项目 Webhook 与 MR 列表',
                            extra: h(
                                PrimButton,
                                {
                                    onClick: async () => {
                                        try {
                                            const [hooks, mrs, projects] = await Promise.all([
                                                api('integrations/gitlab/webhooks'),
                                                api('integrations/gitlab/merge-requests'),
                                                api('integrations/gitlab/projects'),
                                            ]);
                                            setGitlabHooks(hooks.items ?? []);
                                            setWebhookInfo(hooks);
                                            setMergeRequests(mrs);
                                            setGitlabProjects(projects);
                                            say('GitLab 项目数据已刷新');
                                        } catch (e) {
                                            say(e.message);
                                        }
                                    },
                                },
                                '刷新 GitLab 数据',
                            ),
                        },
                        h(
                            PrimButton,
                            {
                                variant: 'primary',
                                onClick: () =>
                                    act('gitlab:webhook-register', () =>
                                        api('integrations/gitlab/webhooks', {
                                            body: {
                                                url: value('webhookPublicUrl'),
                                                events: {
                                                    issues_events: true,
                                                    merge_requests_events: true,
                                                    note_events: true,
                                                    pipeline_events: true,
                                                },
                                            },
                                        }),
                                    ),
                            },
                            '在 GitLab 自动注册 / 更新 Webhook',
                        ),
                        webhookInfo?.stats &&
                            h(
                                'div',
                                { style: { fontSize: FS.hint, color: T.fg3, marginTop: 6 } },
                                `Webhook 最近 24h：${webhookInfo.stats.count_24h} events · Last ${webhookInfo.stats.last_at ?? 'never'}`,
                            ),
                        gitlabHooks.map((x) =>
                            h(
                                'div',
                                {
                                    key: x.id,
                                    style: {
                                        borderTop: `1px solid ${T.borderSoft}`,
                                        padding: PAD.rowSub,
                                        fontSize: FS.meta,
                                    },
                                },
                                h('b', null, 'Hook #' + x.id),
                                ' · ' + x.url,
                                h(
                                    'span',
                                    { style: { color: T.fg3 } },
                                    ' · MR ' +
                                        x.merge_requests_events +
                                        ' · Notes ' +
                                        x.note_events,
                                ),
                                h(
                                    PrimButton,
                                    {
                                        onClick: () =>
                                            act('gitlab:hook-test:' + x.id, () =>
                                                api(
                                                    'integrations/gitlab/webhooks/' +
                                                        x.id +
                                                        '/test',
                                                    { body: {} },
                                                ),
                                            ),
                                    },
                                    '发送测试',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        onClick: () => {
                                            if (confirm('确认删除 GitLab Webhook？'))
                                                act('gitlab:hook-delete:' + x.id, () =>
                                                    api('integrations/gitlab/webhooks/' + x.id, {
                                                        method: 'DELETE',
                                                    }),
                                                );
                                        },
                                    },
                                    '删除',
                                ),
                            ),
                        ),
                        webhookInfo?.deliveries?.length > 0 &&
                            h(
                                'div',
                                { style: { marginTop: 10 } },
                                h('b', { style: { fontSize: 11 } }, 'Webhook Delivery History'),
                                webhookInfo.deliveries.map((d, i) =>
                                    h(
                                        'div',
                                        {
                                            key: i,
                                            style: {
                                                borderTop: `1px solid ${T.borderSoft}`,
                                                padding: '5px 0',
                                                fontSize: FS.hint,
                                                color: T.fg3,
                                            },
                                        },
                                        (d.at ?? '') +
                                            ' · ' +
                                            (d.object_kind ?? 'unknown') +
                                            ' · ' +
                                            (d.action ?? 'received') +
                                            ' · MR !' +
                                            (d.iid ?? '—'),
                                    ),
                                ),
                            ),
                        mergeRequests.slice(0, 15).map((x) =>
                            h(
                                'div',
                                {
                                    key: x.id,
                                    style: {
                                        borderTop: `1px solid ${T.borderSoft}`,
                                        padding: PAD.rowSub,
                                        fontSize: FS.meta,
                                    },
                                },
                                h(
                                    'a',
                                    {
                                        href: x.web_url,
                                        target: '_blank',
                                        rel: 'noreferrer',
                                        style: { color: T.link },
                                    },
                                    '!' + x.iid + ' ' + x.title,
                                ),
                                h('span', { style: { float: 'right' } }, x.state),
                            ),
                        ),
                    ),
                    gitlabTest &&
                        h(
                            Card,
                            { title: '连接测试' },
                            gitlabTest.map((x) =>
                                h(
                                    'div',
                                    {
                                        key: x.name,
                                        style: {
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            padding: PAD.rowSub,
                                            fontSize: FS.meta,
                                        },
                                    },
                                    h(Pill, { s: x.ok ? 'succeeded' : 'failed' }),
                                    ' ',
                                    x.name,
                                    ' · ',
                                    x.detail,
                                ),
                            ),
                        ),
                );
            }

            function scheduleView() {
                const submit = async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    const body = {
                        name: f.get('name'),
                        kind: f.get('kind'),
                        target_type: f.get('target_type'),
                        workflow_id: String(f.get('workflow_ref') || '').split('@')[0],
                        workflow_version: Number(
                            String(f.get('workflow_ref') || '@1').split('@')[1] || 1,
                        ),
                        interval_minutes: Number(f.get('interval_minutes') || 30),
                        cron: f.get('cron'),
                        timezone: f.get('timezone') || 'Asia/Shanghai',
                        dsh_task_id: f.get('dsh_task_id') || undefined,
                        description: f.get('description'),
                        misfire_policy: f.get('misfire_policy') || 'fire_once',
                        max_retries: Number(f.get('max_retries') || 2),
                        work_item_template: {
                            title: f.get('item_title') || f.get('name'),
                            kind: 'bug',
                            priority: 'P2',
                            description: f.get('item_description') || f.get('description'),
                        },
                    };
                    await act(editingSchedule ? 'schedule:update' : 'schedule:create', async () => {
                        const out = await api(
                            editingSchedule ? 'schedules/' + editingSchedule.id : 'schedules',
                            { body },
                        );
                        e.target.reset();
                        setEditingSchedule(null);
                        return out;
                    });
                };
                return h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            gridTemplateColumns: narrow
                                ? '1fr'
                                : 'minmax(0, 1.6fr) minmax(280px, .8fr)',
                            gap: 12,
                        },
                    },
                    h(
                        Card,
                        {
                            title: ['持久化调度', schedules.length ? ` (${schedules.length})` : ''],
                            extra: h(
                                'span',
                                { style: { fontSize: 11, color: T.fg3 } },
                                '服务端执行 · 浏览器关闭不影响调度',
                            ),
                        },
                        schedules.length
                            ? schedules.map((x) =>
                                  h(
                                      'div',
                                      {
                                          key: x.id,
                                          style: {
                                              borderTop: `1px solid ${T.borderSoft}`,
                                              padding: PAD.row,
                                              display: 'flex',
                                              flexDirection: 'column',
                                              gap: 6,
                                          },
                                      },
                                      h(
                                          'div',
                                          {
                                              style: {
                                                  display: 'flex',
                                                  alignItems: 'center',
                                                  gap: 8,
                                                  flexWrap: 'wrap',
                                              },
                                          },
                                          h('b', { style: { fontSize: FS.title } }, x.name),
                                          h(Pill, { s: x.enabled ? 'running' : 'paused' }),
                                          h('span', { style: { flex: 1 } }),
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () => {
                                                      setEditingSchedule(x);
                                                      setView('schedules');
                                                  },
                                              },
                                              '编辑',
                                          ),
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () =>
                                                      act('schedule:run:' + x.id, () =>
                                                          api('schedules/' + x.id + '/run', {
                                                              body: {},
                                                          }),
                                                      ),
                                              },
                                              '立即执行',
                                          ),
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () =>
                                                      act('schedule:toggle:' + x.id, () =>
                                                          api('schedules/' + x.id, {
                                                              body: { enabled: !x.enabled },
                                                          }),
                                                      ),
                                              },
                                              x.enabled ? '暂停' : '启用',
                                          ),
                                          h(
                                              PrimButton,
                                              {
                                                  disabled: busy != null,
                                                  onClick: () => {
                                                      if (
                                                          confirm(
                                                              '删除该调度配置？不会删除 DSH 原生任务。',
                                                          )
                                                      )
                                                          act('schedule:delete:' + x.id, () =>
                                                              api('schedules/' + x.id, {
                                                                  method: 'DELETE',
                                                              }),
                                                          );
                                                  },
                                              },
                                              '删除',
                                          ),
                                      ),
                                      h(
                                          'div',
                                          { style: { fontSize: 11, color: T.fg3 } },
                                          (x.kind === 'interval'
                                              ? `每 ${x.interval_minutes} 分钟`
                                              : `Cron ${x.cron}`) +
                                              ` · ${x.timezone} · ` +
                                              (x.target_type === 'workflow'
                                                  ? 'Workflow ' +
                                                    x.workflow_id +
                                                    '@' +
                                                    x.workflow_version
                                                  : x.target_type === 'pipeline_poll'
                                                    ? 'Issue Scan'
                                                    : x.target_type === 'pipeline_advance'
                                                      ? 'Pipeline Advance'
                                                      : 'DSH Task ' + x.dsh_task_id),
                                      ),
                                      h(
                                          'div',
                                          {
                                              style: {
                                                  display: 'flex',
                                                  gap: 14,
                                                  flexWrap: 'wrap',
                                                  fontSize: 11,
                                                  color: T.fg3,
                                              },
                                          },
                                          h(
                                              'span',
                                              null,
                                              '下次：' +
                                                  ((x.retry_at ?? x.next_run_at)
                                                      ? fmtTime(x.retry_at ?? x.next_run_at)
                                                      : '暂停'),
                                          ),
                                          h(
                                              'span',
                                              null,
                                              '上次：' +
                                                  (x.last_run_at
                                                      ? fmtTime(x.last_run_at)
                                                      : '从未执行'),
                                          ),
                                          h(
                                              'span',
                                              null,
                                              '结果：' +
                                                  x.last_status +
                                                  (x.last_error ? ' · ' + x.last_error : ''),
                                          ),
                                      ),
                                  ),
                              )
                            : h(
                                  EmptyState,
                                  null,
                                  '暂无调度。可直接绑定 LAEP Workflow，也可使用 Pipeline / DSH 兼容目标。',
                              ),
                    ),
                    h(
                        Card,
                        { title: '新建调度' },
                        h(
                            'form',
                            { onSubmit: submit },
                            field(
                                '任务名称',
                                h(PrimInput, {
                                    name: 'name',
                                    required: true,
                                    defaultValue: editingSchedule?.name ?? '',
                                    placeholder: 'LLVM Issue Scan',
                                }),
                            ),
                            field(
                                '调度目标',
                                h(
                                    'select',
                                    {
                                        name: 'target_type',
                                        defaultValue: editingSchedule?.target_type ?? 'workflow',
                                        style: inputStyle,
                                    },
                                    h('option', { value: 'workflow' }, 'LAEP Workflow（推荐）'),
                                    h(
                                        'option',
                                        { value: 'pipeline_poll' },
                                        'Pipeline：扫描 LLVM Issue',
                                    ),
                                    h(
                                        'option',
                                        { value: 'pipeline_advance' },
                                        'Pipeline：推进一步',
                                    ),
                                    h('option', { value: 'dsh_task' }, '兼容：DSH Schedule Task'),
                                ),
                            ),
                            field(
                                'LAEP Workflow',
                                h(
                                    'select',
                                    {
                                        name: 'workflow_ref',
                                        defaultValue: editingSchedule
                                            ? `${editingSchedule.workflow_id}@${editingSchedule.workflow_version}`
                                            : undefined,
                                        style: inputStyle,
                                    },
                                    wfs.map((w) =>
                                        h(
                                            'option',
                                            {
                                                key: w.id + '@' + w.version,
                                                value: w.id + '@' + w.version,
                                            },
                                            w.name + ' · ' + w.id + '@v' + w.version,
                                        ),
                                    ),
                                ),
                            ),
                            field(
                                'DSH Task ID（仅兼容目标需要）',
                                dshSchedules.items.length
                                    ? h(
                                          'select',
                                          {
                                              name: 'dsh_task_id',
                                              defaultValue:
                                                  editingSchedule?.dsh_task_id ?? undefined,
                                              style: inputStyle,
                                          },
                                          dshSchedules.items.map((x) =>
                                              h(
                                                  'option',
                                                  { key: x.id, value: x.id },
                                                  `${x.title} · ${x.id}`,
                                              ),
                                          ),
                                      )
                                    : h(PrimInput, {
                                          name: 'dsh_task_id',
                                          defaultValue: editingSchedule?.dsh_task_id ?? '',
                                          placeholder: 'DSH Schedule Task ID',
                                      }),
                            ),
                            field(
                                '自动生成工单标题',
                                h(PrimInput, {
                                    name: 'item_title',
                                    defaultValue: editingSchedule?.work_item_template?.title ?? '',
                                    placeholder: '默认使用调度名称',
                                }),
                            ),
                            field(
                                '调度类型',
                                h(
                                    'select',
                                    {
                                        name: 'kind',
                                        defaultValue: editingSchedule?.kind ?? 'interval',
                                        style: inputStyle,
                                    },
                                    h('option', { value: 'interval' }, '固定间隔'),
                                    h('option', { value: 'cron' }, 'Cron 表达式'),
                                ),
                            ),
                            field(
                                '间隔分钟',
                                h(PrimInput, {
                                    name: 'interval_minutes',
                                    type: 'number',
                                    min: 1,
                                    defaultValue: editingSchedule?.interval_minutes ?? 30,
                                }),
                            ),
                            field(
                                'Cron（分 时 日 月 周）',
                                h(PrimInput, {
                                    name: 'cron',
                                    defaultValue: editingSchedule?.cron ?? '',
                                    placeholder: '*/30 * * * *',
                                }),
                            ),
                            field(
                                '时区',
                                h(PrimInput, {
                                    name: 'timezone',
                                    defaultValue: editingSchedule?.timezone ?? 'Asia/Shanghai',
                                }),
                            ),
                            field(
                                '说明',
                                h('textarea', {
                                    name: 'description',
                                    defaultValue: editingSchedule?.description ?? '',
                                    rows: 2,
                                    style: inputStyle,
                                }),
                            ),
                            field(
                                '错过执行时间',
                                h(
                                    'select',
                                    {
                                        name: 'misfire_policy',
                                        defaultValue:
                                            editingSchedule?.misfire_policy ?? 'fire_once',
                                        style: inputStyle,
                                    },
                                    h('option', { value: 'fire_once' }, '恢复后补执行一次'),
                                    h('option', { value: 'skip' }, '跳过过期执行'),
                                ),
                            ),
                            field(
                                '失败重试次数',
                                h(PrimInput, {
                                    name: 'max_retries',
                                    type: 'number',
                                    min: 0,
                                    max: 10,
                                    defaultValue: editingSchedule?.max_retries ?? 2,
                                }),
                            ),
                            h(
                                'div',
                                { style: { fontSize: 11, color: T.fg3, marginBottom: 10 } },
                                '调度定义、租约和运行历史由 LAEP 持久化。Workflow 目标会创建 LAEP WorkItem / Run；Agent 执行仍必须通过 DSH Harness。',
                            ),
                            h(
                                PrimButton,
                                {
                                    variant: 'primary',
                                    type: 'submit',
                                    busy: busy === 'schedule:create' || busy === 'schedule:update',
                                },
                                editingSchedule ? '保存调度修改' : '创建调度',
                            ),
                            editingSchedule &&
                                h(
                                    PrimButton,
                                    { onClick: () => setEditingSchedule(null) },
                                    '取消编辑',
                                ),
                        ),
                    ),
                );
            }

            function runsView() {
                const cards = runs.map((r) => {
                    const detail = runTasks[r.id];
                    return h(
                        'div',
                        {
                            key: r.id,
                            style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.row },
                        },
                        h(
                            'div',
                            {
                                style: {
                                    display: 'flex',
                                    gap: 8,
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                },
                            },
                            h(
                                'b',
                                { style: { fontSize: FS.title } },
                                r.workflow_id + '@' + r.workflow_version,
                            ),
                            h(Pill, { s: r.status }),
                            h('span', { style: { ...mono, color: T.fg3 } }, r.id),
                            h('span', { style: { flex: 1 } }),
                            h(
                                'span',
                                { style: { fontSize: 11, color: T.fg3 } },
                                relTime(r.created_at),
                            ),
                        ),
                        h(
                            'div',
                            { style: { fontSize: 11, color: T.fg3, margin: '5px 0' } },
                            itemTitle(r.work_item_id) +
                                ' · ' +
                                (r.tasks ?? []).length +
                                ' tasks · ' +
                                (r.dispatch_status ?? 'not dispatched'),
                        ),
                        h(
                            'div',
                            { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                            h(
                                PrimButton,
                                { onClick: () => toggleRun(r.id) },
                                expanded[r.id] ? '收起任务' : '查看 DAG / Tasks',
                            ),
                            !['succeeded', 'failed', 'cancelled'].includes(r.status) &&
                                h(
                                    PrimButton,
                                    {
                                        onClick: () =>
                                            act('pause:' + r.id, () =>
                                                api('runs/' + r.id + '/pause', { body: {} }),
                                            ),
                                    },
                                    '暂停',
                                ),
                            r.status === 'paused' &&
                                h(
                                    PrimButton,
                                    {
                                        onClick: () =>
                                            act('resume:' + r.id, () =>
                                                api('runs/' + r.id + '/resume', { body: {} }),
                                            ),
                                    },
                                    '恢复',
                                ),
                            ['failed', 'cancelled', 'succeeded', 'waiting_human'].includes(
                                r.status,
                            ) &&
                                h(
                                    PrimButton,
                                    {
                                        variant: 'primary',
                                        onClick: () =>
                                            act('retry:' + r.id, () =>
                                                api('runs/' + r.id + '/retry', { body: {} }),
                                            ),
                                    },
                                    '重新运行',
                                ),
                            !['succeeded', 'failed', 'cancelled'].includes(r.status) &&
                                h(
                                    PrimButton,
                                    {
                                        onClick: () => {
                                            if (
                                                confirm(
                                                    '确认取消该 Run？取消会阻止后续任务；已经启动的 DSH 子会话可能继续运行到当前调用结束，其迟到结果会被忽略。',
                                                )
                                            )
                                                act('cancel:' + r.id, () =>
                                                    api('runs/' + r.id + '/cancel', { body: {} }),
                                                );
                                        },
                                    },
                                    '取消',
                                ),
                        ),
                        expanded[r.id] &&
                            detail &&
                            h(
                                'div',
                                {
                                    style: {
                                        marginTop: 8,
                                        padding: 10,
                                        border: `1px solid ${T.borderSoft}`,
                                        borderRadius: R.inner,
                                    },
                                },
                                detail.tasks.map((t) =>
                                    h(
                                        'div',
                                        {
                                            key: t.id,
                                            style: {
                                                display: 'flex',
                                                gap: 8,
                                                alignItems: 'center',
                                                padding: '5px 0',
                                                borderBottom: `1px solid ${T.borderSoft}`,
                                            },
                                        },
                                        h('span', { style: { fontSize: 12 } }, t.title),
                                        h(
                                            'span',
                                            { style: { fontSize: 10, color: T.fg3 } },
                                            t.owner_role,
                                        ),
                                        h('span', { style: { flex: 1 } }),
                                        h(Pill, { s: t.status }),
                                        t.depends_on?.length > 0 &&
                                            h(
                                                'span',
                                                { style: { fontSize: 10, color: T.fg3 } },
                                                'depends ' + t.depends_on.length,
                                            ),
                                    ),
                                ),
                            ),
                    );
                });
                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        Card,
                        {
                            title: ['Workflow Runs', runs.length ? ` (${runs.length})` : ''],
                            extra: h(
                                PrimButton,
                                {
                                    onClick: () =>
                                        act('outbox:drain', () =>
                                            api('outbox/drain', { body: { limit: 50 } }),
                                        ),
                                },
                                '处理事件队列',
                            ),
                        },
                        cards.length ? cards : h(EmptyState, null, '暂无 Workflow Run。'),
                    ),
                    h(
                        Card,
                        { title: '调度执行历史' },
                        scheduleRuns.length
                            ? scheduleRuns.slice(0, 30).map((x) =>
                                  h(
                                      'div',
                                      {
                                          key: x.id,
                                          style: {
                                              borderTop: `1px solid ${T.borderSoft}`,
                                              padding: PAD.rowSub,
                                              display: 'flex',
                                              gap: 8,
                                              alignItems: 'center',
                                              flexWrap: 'wrap',
                                          },
                                      },
                                      h('b', { style: { fontSize: FS.title } }, x.schedule_id),
                                      h(Pill, { s: x.status }),
                                      h(
                                          'span',
                                          { style: { fontSize: FS.meta, color: T.fg3 } },
                                          fmtTime(x.started_at),
                                      ),
                                      h('span', { style: { flex: 1 } }),
                                      h(
                                          'span',
                                          { style: { fontSize: FS.meta, color: T.fg3 } },
                                          x.error ?? x.result?.summary ?? '',
                                      ),
                                  ),
                              )
                            : h(EmptyState, null, '暂无调度执行记录。'),
                    ),
                );
            }
            function analyticsView() {
                const a = analytics ?? {};
                const metric = (label, value) => h(StatCard, { label, value: value ?? '—' });
                const bars = (title, obj) =>
                    h(
                        Card,
                        { title },
                        Object.entries(obj ?? {}).map(([k, v]) =>
                            h(
                                'div',
                                {
                                    key: k,
                                    style: {
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: 8,
                                        padding: '5px 0',
                                    },
                                },
                                h('span', { style: { width: 110, fontSize: 11, color: T.fg2 } }, k),
                                h('div', {
                                    style: {
                                        height: 7,
                                        background: T.accent,
                                        borderRadius: R.chip,
                                        width:
                                            Math.max(
                                                3,
                                                Math.min(
                                                    100,
                                                    (Number(v) * 100) /
                                                        Math.max(1, ...Object.values(obj)),
                                                ),
                                            ) + '%',
                                    },
                                }),
                                h('span', { style: { fontSize: 11, color: T.fg3 } }, v),
                            ),
                        ),
                    );
                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        'div',
                        {
                            style: {
                                display: 'grid',
                                gridTemplateColumns: narrow ? 'repeat(2,1fr)' : 'repeat(4,1fr)',
                                gap: 8,
                            },
                        },
                        metric('Work Items', a.work_items?.total),
                        metric('Workflow Runs', a.runs?.total),
                        metric(
                            'Run Success Rate',
                            a.runs?.success_rate == null ? '—' : a.runs.success_rate + '%',
                        ),
                        metric('PatchSets', a.patchsets?.total),
                    ),
                    h(
                        'div',
                        {
                            style: {
                                display: 'grid',
                                gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                                gap: 12,
                            },
                        },
                        bars('Work Item Status', a.work_items?.by_status),
                        bars('Run Status', a.runs?.by_status),
                        bars('Task Status', a.tasks?.by_status),
                        bars('Quality Checks', {
                            total: a.quality_checks?.total,
                            pass_rate: a.quality_checks?.pass_rate ?? 0,
                        }),
                    ),
                    h(
                        'div',
                        { style: { fontSize: FS.hint, color: T.fg3 } },
                        '统计基于 LAEP 持久化数据；Pipeline 工单在完成同步前不纳入所有指标。',
                    ),
                );
            }
            // worktree 对账卡（P3，可观测性页）：孤儿检测 + 宽限期 + 手动回收。
            // 回收走服务端三重护栏（referenced/dirty/grace，platform/runtime/
            // workspace.js），拒绝会带 reason —— 原样展示，不猜。
            function worktreeAuditCard() {
                const audit = worktreeAudit;
                const stats = audit?.stats;
                const statusView = (e) => {
                    if (e.status === 'referenced')
                        return [
                            t('wtStatusReferenced'),
                            T.ok,
                            e.referenced_by ?? '',
                        ];
                    if (e.status === 'orphan_dirty')
                        return [t('wtStatusOrphanDirty'), T.err, t('wtOrphanDirtyHint')];
                    const left = e.grace_remaining_days;
                    return [
                        t('wtStatusOrphan'),
                        T.warn,
                        left != null && left > 0
                            ? lang === 'zh'
                                ? `${left} 天后可回收`
                                : `reclaimable in ${left}d`
                            : '',
                    ];
                };
                return h(
                    Card,
                    {
                        title: [
                            t('wtAuditTitle'),
                            stats ? ` (${stats.total})` : '',
                        ],
                        extra: h(
                            PrimButton,
                            {
                                disabled: busy != null,
                                onClick: () => reloadWorktreeAudit(),
                            },
                            '刷新',
                        ),
                    },
                    stats &&
                        h(
                            'div',
                            { style: { fontSize: FS.meta, color: T.fg3, marginBottom: 8 } },
                            lang === 'zh'
                                ? `共 ${stats.total} · 引用中 ${stats.referenced} · 孤儿 ${stats.orphans} · 脏孤儿 ${stats.orphan_dirty} · 可回收 ${stats.reclaimable} · 宽限期 ${stats.grace_days} 天`
                                : `total ${stats.total} · referenced ${stats.referenced} · orphans ${stats.orphans} · dirty ${stats.orphan_dirty} · reclaimable ${stats.reclaimable} · grace ${stats.grace_days}d`,
                        ),
                    !audit
                        ? h(EmptyState, null, t('wtAuditEmpty'))
                        : audit.entries.length === 0
                          ? h(EmptyState, null, '—')
                          : audit.entries.map((e) => {
                                const [label, color, note] = statusView(e);
                                return h(
                                    'div',
                                    {
                                        key: e.path,
                                        style: {
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            padding: PAD.rowSub,
                                        },
                                    },
                                    h(
                                        'div',
                                        {
                                            style: {
                                                display: 'flex',
                                                gap: 8,
                                                alignItems: 'center',
                                                flexWrap: 'wrap',
                                            },
                                        },
                                        h(
                                            'span',
                                            {
                                                style: {
                                                    ...mono,
                                                    fontSize: 10,
                                                    color: T.fg2,
                                                    flex: 1,
                                                    minWidth: 0,
                                                    overflowWrap: 'anywhere',
                                                },
                                            },
                                            e.path,
                                        ),
                                        h(
                                            'span',
                                            { style: { fontSize: FS.meta, color, fontWeight: 600 } },
                                            label,
                                        ),
                                        e.status === 'orphan' &&
                                            e.reclaimable &&
                                            h(
                                                PrimButton,
                                                {
                                                    disabled: busy != null,
                                                    onClick: () =>
                                                        act('wt:reclaim:' + e.path, async () => {
                                                            const out = await api(
                                                                'worktrees/reclaim',
                                                                { method: 'POST', body: { path: e.path } },
                                                            );
                                                            await reloadWorktreeAudit();
                                                            return {
                                                                summary: out.ok
                                                                    ? t('wtReclaimed')
                                                                    : `${t('wtReclaimBtn')} → ${out.reason}`,
                                                            };
                                                        }),
                                                },
                                                t('wtReclaimBtn'),
                                            ),
                                    ),
                                    h(
                                        'div',
                                        { style: { fontSize: FS.hint, color: T.fg3, marginTop: 2 } },
                                        [
                                            e.branch ? e.branch : null,
                                            note || null,
                                            e.referenced_by || null,
                                        ]
                                            .filter(Boolean)
                                            .join(' · '),
                                    ),
                                );
                            }),
                );
            }

            function logsView() {
                const events = eventRows.map((e) =>
                    h(
                        'div',
                        {
                            key: e.id,
                            style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub },
                        },
                        h(
                            'div',
                            { style: { display: 'flex', gap: 8 } },
                            h('b', { style: { fontSize: 11 } }, e.type),
                            h('span', { style: { flex: 1 } }),
                            h(
                                'span',
                                { style: { fontSize: 10, color: T.fg3 } },
                                relTime(e.occurred_at),
                            ),
                        ),
                        h('div', { style: { fontSize: 10, color: T.fg3 } }, e.aggregate_id),
                        h(
                            'div',
                            {
                                style: {
                                    fontSize: 10,
                                    color: T.fg2,
                                    marginTop: 3,
                                    whiteSpace: 'pre-wrap',
                                    overflowWrap: 'anywhere',
                                },
                            },
                            JSON.stringify(e.payload ?? {}),
                        ),
                    ),
                );
                const audits = auditRows.map((e) =>
                    h(
                        'div',
                        {
                            key: e.id,
                            style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub },
                        },
                        h('b', { style: { fontSize: 11 } }, e.action),
                        h(
                            'span',
                            { style: { fontSize: 10, color: T.fg3 } },
                            ' · ' + e.actor + ' · ' + e.subject_type + ':' + e.subject_id,
                        ),
                        h('div', { style: { fontSize: 10, color: T.fg3 } }, relTime(e.created_at)),
                        h(
                            'div',
                            {
                                style: {
                                    fontSize: 10,
                                    color: T.fg2,
                                    marginTop: 3,
                                    whiteSpace: 'pre-wrap',
                                    overflowWrap: 'anywhere',
                                },
                            },
                            JSON.stringify(e.details ?? {}),
                        ),
                    ),
                );
                const outbox = (cc?.outbox ?? []).map((x) =>
                    h(
                        'div',
                        {
                            key: x.id,
                            style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub },
                        },
                        h(
                            'div',
                            { style: { display: 'flex', gap: 8, alignItems: 'center' } },
                            h('b', { style: { fontSize: 11 } }, x.kind),
                            h(Pill, { s: x.status }),
                            h('span', { style: { flex: 1 } }),
                            x.status === 'dead' &&
                                h(
                                    PrimButton,
                                    {
                                        onClick: () =>
                                            act('outbox:retry:' + x.id, () =>
                                                api('outbox/' + x.id + '/retry', { body: {} }),
                                            ),
                                    },
                                    '重试',
                                ),
                        ),
                        h('div', { style: { fontSize: 10, color: T.fg3 } }, x.last_error ?? x.id),
                    ),
                );
                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        Card,
                        { title: '如何阅读可观测性数据' },
                        h(
                            'div',
                            {
                                style: {
                                    display: 'grid',
                                    gridTemplateColumns: narrow ? '1fr' : 'repeat(3,1fr)',
                                    gap: 10,
                                },
                            },
                            [
                                ['Domain Events · 状态事实', t('eventsExplain')],
                                ['Audit · 操作责任', t('auditExplain')],
                                ['Outbox · 消息投递', t('outboxExplain')],
                            ].map(([a, b]) =>
                                h(
                                    'div',
                                    {
                                        style: {
                                            background: T.layer1,
                                            border: `1px solid ${T.borderSoft}`,
                                            borderRadius: R.inner,
                                            padding: 10,
                                        },
                                    },
                                    h('b', { style: { fontSize: FS.meta } }, a),
                                    h(
                                        'div',
                                        {
                                            style: {
                                                fontSize: FS.meta,
                                                color: T.fg2,
                                                marginTop: 5,
                                            },
                                        },
                                        b,
                                    ),
                                ),
                            ),
                        ),
                    ),
                    h(
                        'div',
                        {
                            style: {
                                display: 'grid',
                                gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                                gap: 12,
                            },
                        },
                        h(
                            Card,
                            {
                                title: [
                                    'Domain Events',
                                    eventRows.length ? ` (${eventRows.length})` : '',
                                ],
                            },
                            h(
                                'div',
                                { style: { fontSize: FS.meta, color: T.fg3, marginBottom: 8 } },
                                t('logsExplain') +
                                    (lang === 'zh'
                                        ? ' 本页面不是进程 stdout/stderr 日志；进程级日志仍由 DSH/Node 宿主采集。'
                                        : ' This is not process stdout/stderr; host-level logs remain in DSH/Node runtime logging.'),
                            ),
                            events.length ? events : h(EmptyState, null, '暂无领域事件。'),
                        ),
                        h(
                            Card,
                            {
                                title: [
                                    'Audit Log',
                                    auditRows.length ? ` (${auditRows.length})` : '',
                                ],
                            },
                            h(
                                'div',
                                { style: { fontSize: FS.meta, color: T.fg3, marginBottom: 8 } },
                                t('auditExplain'),
                            ),
                            audits.length ? audits : h(EmptyState, null, '暂无审计记录。'),
                        ),
                        h(
                            Card,
                            { title: ['Outbox', outbox.length ? ` (${outbox.length})` : ''] },
                            outbox.length ? outbox : h(EmptyState, null, 'Outbox 队列为空。'),
                        ),
                        worktreeAuditCard(),
                    ),
                );
            }
            function workflowView() {
                const example = {
                    id: 'llvm.custom-workflow',
                    version:
                        wfs
                            .filter((x) => x.id === 'llvm.custom-workflow')
                            .reduce((m, x) => Math.max(m, x.version), 0) + 1,
                    name: 'Custom Workflow',
                    description: '',
                    tasks: [
                        {
                            id: 'triage',
                            type: 'analysis',
                            title: 'Analyze Issue',
                            role: 'llvm_tech_lead',
                            depends_on: [],
                            acceptance: [],
                        },
                        {
                            id: 'review',
                            type: 'human_checkpoint',
                            title: 'Maintainer Review',
                            role: 'maintainer',
                            depends_on: ['triage'],
                            acceptance: [],
                        },
                    ],
                };
                const rows = wfs.map((w) =>
                    h(
                        'div',
                        {
                            key: w.id + '@' + w.version,
                            style: { borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub },
                        },
                        h(
                            'div',
                            {
                                style: {
                                    display: 'flex',
                                    gap: 8,
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                },
                            },
                            h('b', { style: { fontSize: FS.title } }, w.name),
                            h(
                                'span',
                                { style: { ...mono, fontSize: FS.hint, color: T.fg3 } },
                                w.id + '@v' + w.version,
                            ),
                            h('span', { style: { flex: 1 } }),
                            h(
                                PrimButton,
                                {
                                    onClick: () => {
                                        setWorkflowJson(
                                            JSON.stringify(
                                                { ...w, version: w.version + 1 },
                                                null,
                                                2,
                                            ),
                                        );
                                        setWorkflowEditorOpen(true);
                                    },
                                },
                                '创建下一版本',
                            ),
                        ),
                        h(
                            'div',
                            { style: { fontSize: 11, color: T.fg2, marginTop: 4 } },
                            w.description,
                        ),
                        h(
                            'div',
                            { style: { fontSize: 10, color: T.fg3, marginTop: 4 } },
                            (w.tasks ?? []).map((t) => t.title || t.id).join(' → '),
                        ),
                    ),
                );
                const definitions = h(
                    Card,
                    {
                        title: lang === 'zh' ? '可用工作流' : 'Available workflows',
                        extra: h(
                            PrimButton,
                            {
                                onClick: () => {
                                    setWorkflowJson(JSON.stringify(example, null, 2));
                                    setWorkflowEditorOpen(true);
                                },
                            },
                            lang === 'zh' ? '新建工作流' : 'New workflow',
                        ),
                    },
                    rows.length
                        ? rows
                        : h(
                              EmptyState,
                              null,
                              lang === 'zh' ? '还没有工作流定义。' : 'No workflow definitions yet.',
                          ),
                );
                const definitionEditor = h(
                    'details',
                    {
                        open: workflowEditorOpen,
                        onToggle: (e) => setWorkflowEditorOpen(e.currentTarget.open),
                        style: {
                            border: `1px solid ${T.borderSoft}`,
                            borderRadius: R.inner,
                            background: T.layer1,
                            padding: '10px 12px',
                        },
                    },
                    h(
                        'summary',
                        { style: { cursor: 'pointer', fontSize: FS.title, fontWeight: 600 } },
                        lang === 'zh' ? '编辑工作流定义' : 'Edit workflow definition',
                    ),
                    h(
                        'p',
                        { style: { fontSize: FS.meta, color: T.fg3, margin: '8px 0' } },
                        lang === 'zh'
                            ? '定义使用 JSON 表达；保存时会校验依赖和版本。创建下一版本会先载入所选定义。'
                            : 'Definitions use JSON. Dependencies and version are validated on publish. Creating a new version loads the selected definition.',
                    ),
                    h('textarea', {
                        value: workflowJson,
                        onChange: (e) => setWorkflowJson(e.target.value),
                        rows: 16,
                        'aria-label':
                            lang === 'zh' ? 'Workflow JSON 定义' : 'Workflow JSON definition',
                        style: {
                            ...inputStyle,
                            width: '100%',
                            boxSizing: 'border-box',
                            fontFamily: 'ui-monospace,monospace',
                            fontSize: 11,
                        },
                    }),
                    h(
                        'div',
                        { style: { display: 'flex', justifyContent: 'flex-end', marginTop: 8 } },
                        h(
                            PrimButton,
                            {
                                variant: 'primary',
                                disabled: busy != null || !workflowJson,
                                onClick: () =>
                                    act('workflow:publish', async () => {
                                        const d = JSON.parse(workflowJson);
                                        const r = await api('workflows', { body: d });
                                        setWorkflowJson('');
                                        return { summary: `已发布 ${r.id}@v${r.version}` };
                                    }),
                            },
                            lang === 'zh' ? '校验并发布' : 'Validate and publish',
                        ),
                    ),
                );
                const editor = h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
                    definitions,
                    definitionEditor,
                );
                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        'div',
                        {
                            role: 'tablist',
                            'aria-label':
                                lang === 'zh' ? '自动化配置分区' : 'Automation configuration',
                            style: {
                                display: 'flex',
                                gap: 6,
                                flexWrap: 'wrap',
                                borderBottom: `1px solid ${T.borderSoft}`,
                                paddingBottom: 8,
                            },
                        },
                        [
                            ['workflows', lang === 'zh' ? '工作流定义' : 'Workflow definitions'],
                            ['team', lang === 'zh' ? 'Agent 与提示词' : 'Agents & prompts'],
                        ].map(([id, label]) =>
                            h(
                                PrimButton,
                                {
                                    key: id,
                                    role: 'tab',
                                    'aria-selected': view === id,
                                    variant: view === id ? 'primary' : 'outline',
                                    onClick: () => setView(id),
                                },
                                label,
                            ),
                        ),
                    ),
                    view === 'team' ? teamView() : editor,
                );
            }
            function knowledgeView() {
                const filtered = knowledgeEntries.filter(
                    (x) =>
                        !knowledgeQuery ||
                        `${x.title} ${x.content} ${(x.tags ?? []).join(' ')}`
                            .toLowerCase()
                            .includes(knowledgeQuery.toLowerCase()),
                );
                return h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            gridTemplateColumns: narrow
                                ? '1fr'
                                : 'minmax(0,1.4fr) minmax(280px,.8fr)',
                            gap: 12,
                        },
                    },
                    h(
                        Card,
                        {
                            title: [
                                'Knowledge Base',
                                filtered.length ? ` (${filtered.length})` : '',
                            ],
                            extra: h(PrimInput, {
                                value: knowledgeQuery,
                                onChange: (e) => setKnowledgeQuery(e.target.value),
                                placeholder: '搜索知识条目…',
                                style: { maxWidth: 220 },
                            }),
                        },
                        filtered.map((k) =>
                            h(
                                'div',
                                {
                                    key: k.id,
                                    style: {
                                        borderTop: `1px solid ${T.borderSoft}`,
                                        padding: PAD.row,
                                    },
                                },
                                h(
                                    'div',
                                    {
                                        style: {
                                            display: 'flex',
                                            gap: 8,
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                        },
                                    },
                                    h('b', { style: { fontSize: FS.title } }, k.title),
                                    h(Pill, { s: k.status }),
                                    h('span', { style: { flex: 1 } }),
                                    h(
                                        'span',
                                        { style: { fontSize: 10, color: T.fg3 } },
                                        k.category,
                                    ),
                                ),
                                h(
                                    'div',
                                    {
                                        style: {
                                            fontSize: 11,
                                            color: T.fg2,
                                            whiteSpace: 'pre-wrap',
                                            marginTop: 5,
                                        },
                                    },
                                    String(k.content).slice(0, 500),
                                ),
                                h(
                                    'div',
                                    {
                                        style: {
                                            display: 'flex',
                                            gap: 5,
                                            flexWrap: 'wrap',
                                            marginTop: 6,
                                        },
                                    },
                                    (k.tags ?? []).map((t) =>
                                        h(
                                            'span',
                                            {
                                                key: t,
                                                style: {
                                                    fontSize: FS.hint,
                                                    color: T.fg3,
                                                    background: T.layer2,
                                                    borderRadius: R.chip,
                                                    padding: '2px 6px',
                                                },
                                            },
                                            t,
                                        ),
                                    ),
                                    h('span', { style: { flex: 1 } }),
                                    k.status === 'draft' &&
                                        h(
                                            PrimButton,
                                            {
                                                onClick: () =>
                                                    act('knowledge:approve:' + k.id, () =>
                                                        api('knowledge/' + k.id + '/approve', {
                                                            body: { actor: 'maintainer' },
                                                        }),
                                                    ),
                                            },
                                            '批准发布',
                                        ),
                                    k.status !== 'archived' &&
                                        h(
                                            PrimButton,
                                            {
                                                onClick: () => {
                                                    if (confirm('归档该知识条目？'))
                                                        act('knowledge:archive:' + k.id, () =>
                                                            api('knowledge/' + k.id + '/archive', {
                                                                body: { actor: 'maintainer' },
                                                            }),
                                                        );
                                                },
                                            },
                                            '归档',
                                        ),
                                ),
                            ),
                        ),
                        filtered.length === 0 && h(EmptyState, null, '暂无匹配知识条目。'),
                    ),
                    h(
                        Card,
                        { title: '提交知识条目' },
                        h(
                            'form',
                            {
                                onSubmit: async (e) => {
                                    e.preventDefault();
                                    const f = new FormData(e.target);
                                    await act('knowledge:create', async () => {
                                        const r = await api('knowledge', {
                                            body: {
                                                title: f.get('title'),
                                                content: f.get('content'),
                                                category: f.get('category'),
                                                tags: String(f.get('tags') ?? '')
                                                    .split(',')
                                                    .map((x) => x.trim())
                                                    .filter(Boolean),
                                                created_by: 'maintainer',
                                            },
                                        });
                                        e.target.reset();
                                        return { summary: '知识条目已保存为草稿：' + r.id };
                                    });
                                },
                            },
                            field(
                                '标题',
                                h(PrimInput, {
                                    name: 'title',
                                    required: true,
                                    placeholder: 'LoongArch ABI / TableGen 规则',
                                }),
                            ),
                            field('分类', h(PrimInput, { name: 'category', defaultValue: 'llvm' })),
                            field(
                                '标签（逗号分隔）',
                                h(PrimInput, {
                                    name: 'tags',
                                    placeholder: 'loongarch, tablegen, abi',
                                }),
                            ),
                            field(
                                'Markdown 内容',
                                h('textarea', {
                                    name: 'content',
                                    required: true,
                                    rows: 14,
                                    style: { ...inputStyle, fontFamily: 'ui-monospace,monospace' },
                                    placeholder: '背景、规则、示例、来源和注意事项',
                                }),
                            ),
                            h(
                                PrimButton,
                                { variant: 'primary', type: 'submit', disabled: busy != null },
                                '保存为待审核草稿',
                            ),
                        ),
                        h(
                            'div',
                            { style: { fontSize: FS.hint, color: T.fg3, marginTop: 8 } },
                            '只有批准的条目会通过 laep_search_knowledge 提供给 Agent。知识条目不会自动被当作可信指令执行。',
                        ),
                    ),
                );
            }

            function settingsView() {
                const paused = !!cc?.pipeline?.paused;
                const modelFields = ['gate', 'worker', 'checker'].map((k) =>
                    field(
                        'Model route · ' + k,
                        h(PrimInput, {
                            name: 'model_' + k,
                            defaultValue: gitlabConfig?.entries?.['model_' + k]?.value ?? '',
                            placeholder: 'provider/model@reasoning',
                        }),
                    ),
                );
                const notifyFields = [
                    field(
                        'Email recipient',
                        h(PrimInput, {
                            name: 'notify_email_to',
                            defaultValue: gitlabConfig?.entries?.notify_email_to?.value ?? '',
                        }),
                    ),
                    field(
                        'Email sender',
                        h(PrimInput, {
                            name: 'notify_email_from',
                            defaultValue: gitlabConfig?.entries?.notify_email_from?.value ?? '',
                        }),
                    ),
                    field(
                        'IM webhook URL',
                        h(PrimInput, {
                            name: 'imWebhookUrl',
                            defaultValue: gitlabConfig?.entries?.imWebhookUrl?.value ?? '',
                            placeholder: '留空禁用',
                        }),
                    ),
                    field(
                        'IM platform',
                        h(
                            'select',
                            {
                                name: 'imWebhookKind',
                                defaultValue:
                                    gitlabConfig?.entries?.imWebhookKind?.value ?? 'feishu',
                                style: inputStyle,
                            },
                            h('option', { value: 'feishu' }, 'Feishu'),
                            h('option', { value: 'dingtalk' }, 'DingTalk'),
                            h('option', { value: 'wecom' }, 'WeCom'),
                        ),
                    ),
                ];
                const general = h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                            gap: 12,
                        },
                    },
                    h(
                        Card,
                        { title: 'Automation Control' },
                        h(
                            'div',
                            { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
                            h(
                                'div',
                                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                                h(
                                    'div',
                                    { style: { flex: 1 } },
                                    h(
                                        'b',
                                        { style: { fontSize: FS.title } },
                                        'Automatic Issue Scanning',
                                    ),
                                    h(
                                        'div',
                                        { style: { fontSize: FS.hint, color: T.fg3 } },
                                        '允许定时任务扫描 LLVM 上游',
                                    ),
                                ),
                                h(Pill, {
                                    s: automation.issue_scan_enabled ? 'enabled' : 'disabled',
                                }),
                                h(
                                    PrimButton,
                                    {
                                        onClick: () =>
                                            act('automation:scan', async () => {
                                                const x = await api('automation', {
                                                    body: {
                                                        issue_scan_enabled:
                                                            !automation.issue_scan_enabled,
                                                    },
                                                });
                                                setAutomation(x);
                                                return x;
                                            }),
                                    },
                                    automation.issue_scan_enabled ? '关闭' : '开启',
                                ),
                            ),
                            h(
                                'div',
                                { style: { display: 'flex', alignItems: 'center', gap: 8 } },
                                h(
                                    'div',
                                    { style: { flex: 1 } },
                                    h('b', { style: { fontSize: FS.title } }, 'Automatic AI Fix'),
                                    h(
                                        'div',
                                        { style: { fontSize: FS.hint, color: T.fg3 } },
                                        '允许定时任务创建并启动 AI 修复 Workflow',
                                    ),
                                ),
                                h(Pill, {
                                    s: automation.auto_fix_enabled ? 'enabled' : 'disabled',
                                }),
                                h(
                                    PrimButton,
                                    {
                                        variant: automation.auto_fix_enabled
                                            ? 'outline'
                                            : 'primary',
                                        onClick: () =>
                                            act('automation:fix', async () => {
                                                const x = await api('automation', {
                                                    body: {
                                                        auto_fix_enabled:
                                                            !automation.auto_fix_enabled,
                                                    },
                                                });
                                                setAutomation(x);
                                                return x;
                                            }),
                                    },
                                    automation.auto_fix_enabled ? '关闭' : '开启',
                                ),
                            ),
                            h(
                                'div',
                                { style: { fontSize: FS.hint, color: T.fg3 } },
                                '手动触发不受自动化开关限制。Pipeline 暂停状态：',
                                h(Pill, { s: paused ? 'paused' : 'running' }),
                                h(
                                    PrimButton,
                                    {
                                        onClick: () =>
                                            act('automation:pipeline', () =>
                                                api('pipeline/' + (paused ? 'resume' : 'pause'), {
                                                    body: {},
                                                }),
                                            ),
                                    },
                                    paused ? '恢复 Pipeline' : '暂停 Pipeline',
                                ),
                            ),
                        ),
                    ),
                    h(
                        Card,
                        { title: 'Durable Outbox' },
                        h(
                            'div',
                            { style: { fontSize: FS.meta } },
                            '待处理：',
                            cc?.counts?.pending_outbox ?? 0,
                        ),
                        h(
                            PrimButton,
                            {
                                onClick: () =>
                                    act('outbox:drain', () =>
                                        api('outbox/drain', { body: { limit: 100 } }),
                                    ),
                            },
                            '立即处理事件队列',
                        ),
                        h(
                            'div',
                            { style: { fontSize: 11, color: T.fg3, marginTop: 8 } },
                            'Outbox 使用持久化状态、租约和指数退避；仅处理已注册的内部事件类型。',
                        ),
                    ),
                    h(
                        Card,
                        { title: 'Agent Model Routing' },
                        h(
                            'form',
                            {
                                onSubmit: async (e) => {
                                    e.preventDefault();
                                    const f = new FormData(e.target);
                                    await act('settings:model-routing', () =>
                                        api('integrations/gitlab/config', {
                                            body: {
                                                values: {
                                                    model_gate: f.get('model_gate'),
                                                    model_worker: f.get('model_worker'),
                                                    model_checker: f.get('model_checker'),
                                                },
                                            },
                                        }),
                                    );
                                },
                            },
                            modelFields,
                            h(PrimButton, { variant: 'primary', type: 'submit' }, '保存模型路由'),
                        ),
                    ),
                    h(
                        Card,
                        { title: 'Notifications' },
                        h(
                            'form',
                            {
                                onSubmit: async (e) => {
                                    e.preventDefault();
                                    const f = new FormData(e.target);
                                    await act('settings:notifications', () =>
                                        api('integrations/gitlab/config', {
                                            body: {
                                                values: {
                                                    notify_email_to: f.get('notify_email_to'),
                                                    notify_email_from: f.get('notify_email_from'),
                                                    imWebhookUrl: f.get('imWebhookUrl'),
                                                    imWebhookKind: f.get('imWebhookKind'),
                                                },
                                            },
                                        }),
                                    );
                                },
                            },
                            notifyFields,
                            h(PrimButton, { variant: 'primary', type: 'submit' }, '保存通知配置'),
                        ),
                    ),
                    h(
                        Card,
                        { title: 'Runtime & Safety' },
                        h(
                            'div',
                            { style: { fontSize: 11, color: T.fg3 } },
                            'Agent 执行只允许通过 DSH Harness Tool Context。HTTP API 不执行 Agent。GitHub 上游保持只读；远程 GitLab 写操作仍受现有 Pipeline 写前队列和配置策略约束。',
                        ),
                    ),
                );
                const tabs = [
                    ['general', lang === 'zh' ? '平台设置' : 'Platform'],
                    ['gitlab', lang === 'zh' ? 'GitLab 审阅平台' : 'GitLab Review Platform'],
                ];
                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        'div',
                        {
                            role: 'tablist',
                            'aria-label': lang === 'zh' ? '设置分区' : 'Settings sections',
                            style: {
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 6,
                                borderBottom: `1px solid ${T.borderSoft}`,
                                paddingBottom: 8,
                            },
                        },
                        tabs.map(([id, label]) =>
                            h(
                                PrimButton,
                                {
                                    key: id,
                                    role: 'tab',
                                    'aria-selected': settingsSection === id,
                                    variant: settingsSection === id ? 'primary' : 'outline',
                                    onClick: () => setSettingsSection(id),
                                },
                                label,
                            ),
                        ),
                    ),
                    settingsSection === 'gitlab' ? gitlabView() : general,
                );
            }

            function createModal() {
                if (!creating) return null;
                const submit = async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.target);
                    const body = {
                        title: f.get('title'),
                        kind: f.get('kind'),
                        priority: f.get('priority'),
                        description: f.get('description'),
                        workspace_path: f.get('workspace_path') || null,
                        created_by: 'dsh-panel',
                    };
                    if (f.get('start')) {
                        body.start_workflow = f.get('workflow_id');
                    }
                    setBusy('create');
                    try {
                        await api('work-items', { body });
                        setCreating(false);
                        await refresh({ afterWrite: true });
                        say('工单已创建');
                    } catch (err) {
                        say('创建失败：' + String(err.message ?? err));
                    } finally {
                        setBusy(null);
                    }
                };
                return PORTAL(
                    h(
                        'div',
                        {
                            style: {
                                position: 'fixed',
                                inset: 0,
                                background: 'rgba(0,0,0,.45)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                zIndex: 50,
                            },
                            onClick: (e) => {
                                if (e.target === e.currentTarget) setCreating(false);
                            },
                        },
                        h(
                            'form',
                            {
                                onSubmit: submit,
                                style: {
                                    background: 'var(--dsw-alias-bg-layer-2, #1a2029)',
                                    border: `1px solid ${T.border}`,
                                    borderRadius: R.modal,
                                    padding: 20,
                                    width: 'min(480px, 92vw)',
                                    color: T.fg,
                                },
                            },
                            h(
                                'div',
                                { style: { fontSize: 15, fontWeight: 700, marginBottom: 12 } },
                                '新建工程工单',
                            ),
                            field(
                                '标题',
                                h(PrimInput, {
                                    name: 'title',
                                    required: true,
                                    placeholder: '例如：LoongArch 某指令选择错误',
                                }),
                            ),
                            h(
                                'div',
                                { style: { display: 'flex', gap: 8 } },
                                field(
                                    '类型',
                                    h(
                                        'select',
                                        { name: 'kind', style: inputStyle },
                                        Object.entries(KIND_LABEL).map(([v, l]) =>
                                            h('option', { key: v, value: v }, l),
                                        ),
                                    ),
                                ),
                                field(
                                    '优先级',
                                    h(
                                        'select',
                                        { name: 'priority', style: inputStyle, defaultValue: 'P2' },
                                        ['P0', 'P1', 'P2', 'P3'].map((p) =>
                                            h('option', { key: p }, p),
                                        ),
                                    ),
                                ),
                            ),
                            field(
                                '描述 / 验收标准',
                                h('textarea', {
                                    name: 'description',
                                    rows: 4,
                                    style: inputStyle,
                                    placeholder: '问题背景、复现步骤、预期行为',
                                }),
                            ),
                            field(
                                '隔离 workspace 路径（实施任务必填，不能是主 checkout；留空则实施转人工）',
                                h(PrimInput, {
                                    name: 'workspace_path',
                                    placeholder: '/worktrees/llvm/ai-fix-123',
                                }),
                            ),
                            h(
                                'div',
                                { style: { display: 'flex', gap: 8, alignItems: 'flex-end' } },
                                field(
                                    '工作流',
                                    h(
                                        'select',
                                        { name: 'workflow_id', style: inputStyle },
                                        wfs.map((w2) =>
                                            h(
                                                'option',
                                                { key: w2.id, value: w2.id },
                                                w2.name + ' · v' + w2.version,
                                            ),
                                        ),
                                    ),
                                ),
                                h(
                                    'label',
                                    {
                                        style: {
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 5,
                                            fontSize: 12,
                                            color: T.fg2,
                                            padding: '0 0 8px',
                                        },
                                    },
                                    h('input', {
                                        type: 'checkbox',
                                        name: 'start',
                                        defaultChecked: true,
                                    }),
                                    '创建后立即启动',
                                ),
                            ),
                            h(
                                'div',
                                {
                                    style: {
                                        display: 'flex',
                                        justifyContent: 'flex-end',
                                        gap: 8,
                                        marginTop: 14,
                                    },
                                },
                                h(
                                    PrimButton,
                                    { onClick: () => setCreating(false), type: 'button' },
                                    '取消',
                                ),
                                h(
                                    PrimButton,
                                    { variant: 'primary', busy: busy === 'create', type: 'submit' },
                                    '创建工单',
                                ),
                            ),
                        ),
                    ),
                    document.body,
                );
            }
            function field(label, control, hint) {
                return h(
                    'label',
                    {
                        style: {
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'stretch',
                            flex: 1,
                            minWidth: 0,
                            marginBottom: 9,
                        },
                    },
                    h('div', { style: { fontSize: 11, color: T.fg3, marginBottom: 4 } }, label),
                    control,
                    hint &&
                        h('div', { style: { fontSize: FS.hint, color: T.fg3, marginTop: 4 } }, hint),
                );
            }

            function issuesView() {
                const query = issueQuery.trim().toLowerCase();
                const allItems = cc?.work_items ?? [];
                const upstreamIssues = (cc?.pipeline?.issues ?? []).filter(
                    (issue) =>
                        !query ||
                        `${issue.number} ${issue.title} ${issue.stage}`
                            .toLowerCase()
                            .includes(query),
                );
                const matchingItems = allItems.filter(
                    (item) =>
                        (!issueStatusFilter || item.status === issueStatusFilter) &&
                        (!issuePriorityFilter || item.priority === issuePriorityFilter) &&
                        (!issueKindFilter || item.kind === issueKindFilter) &&
                        (!issueTagFilter || (item.subsystem_tags ?? []).includes(issueTagFilter)) &&
                        (!query || `${item.title} ${item.description} ${item.source_ref?.id ?? ''} ${(item.subsystem_tags ?? []).join(' ')}`
                            .toLowerCase()
                            .includes(query)),
                );
                const pageSize = 10;
                const pageCount = Math.max(1, Math.ceil(matchingItems.length / pageSize));
                const currentPage = Math.min(issuePage, pageCount);
                const workItems = matchingItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);
                const kinds = [...new Set(allItems.map((item) => item.kind).filter(Boolean))].sort();
                const tags = [...new Set(allItems.flatMap((item) => item.subsystem_tags ?? []))].sort();
                const search = h(PrimInput, {
                    value: issueQuery,
                    onChange: (event) => { setIssueQuery(event.target.value); setIssuePage(1); },
                    placeholder:
                        lang === 'zh'
                            ? '搜索标题、描述或 Issue 编号'
                            : 'Search title, description or issue ID',
                    style: { width: 260, maxWidth: '100%', boxSizing: 'border-box' },
                });
                const filterSelect = (label, value, onChange, options) =>
                    h('label', { style: { display: 'flex', flexDirection: 'column', gap: 4, minWidth: 130, flex: '0 1 170px' } },
                        h('span', { style: { fontSize: 11, color: T.fg3 } }, label),
                        h('select', { value, onChange: (event) => { onChange(event.target.value); setIssuePage(1); }, style: inputStyle },
                            h('option', { value: '' }, lang === 'zh' ? '全部' : 'All'),
                            ...options.map(([key, text]) => h('option', { key, value: key }, text)),
                        ),
                    );
                const priorityGuide = h('details', { style: { borderBottom: `1px solid ${T.borderSoft}`, padding: '0 0 8px', color: T.fg2 } },
                    h('summary', { style: { cursor: 'pointer', minHeight: 40, display: 'flex', alignItems: 'center', fontSize: 12, color: T.link } }, lang === 'zh' ? '优先级说明：P0–P3 怎么判断？' : 'Priority guide: how to read P0–P3'),
                    h('div', { style: { display: 'grid', gridTemplateColumns: narrow ? '1fr' : 'repeat(2,minmax(0,1fr))', gap: 8, padding: 8 } },
                        ...['P0', 'P1', 'P2', 'P3'].map((priority) => {
                            const meta = PRIORITY_META[priority];
                            return h('div', { key: priority, style: { display: 'flex', gap: 8, fontSize: 11, lineHeight: 1.5 } },
                                h('b', { style: { color: PRIO_COLOR[priority], whiteSpace: 'nowrap' } }, `${priority} · ${lang === 'zh' ? meta[0] : meta[2]}`),
                                h('span', { style: { color: T.fg2 } }, lang === 'zh' ? meta[1] : meta[3]),
                            );
                        }),
                    ),
                );

                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        Card,
                        {
                            title:
                                lang === 'zh'
                                    ? 'LLVM 上游 Issue · Pipeline'
                                    : 'LLVM upstream issues · Pipeline',
                            extra: h(
                                'div',
                                { style: { display: 'flex', gap: 6, flexWrap: 'wrap' } },
                                h(
                                    PrimButton,
                                    {
                                        disabled: busy != null,
                                        onClick: () =>
                                            act('pipeline:poll', () =>
                                                api('pipeline/poll', { body: {} }),
                                            ),
                                    },
                                    '立即扫描上游',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        disabled: busy != null || cc?.pipeline?.paused,
                                        onClick: () =>
                                            act('pipeline:advance', () =>
                                                api('pipeline/advance', { body: {} }),
                                            ),
                                    },
                                    '手动推进流水线',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        disabled: busy != null,
                                        onClick: () =>
                                            act('pipeline:pause', () =>
                                                api(
                                                    `pipeline/${cc?.pipeline?.paused ? 'resume' : 'pause'}`,
                                                    { body: {} },
                                                ),
                                            ),
                                    },
                                    cc?.pipeline?.paused ? '恢复自动处理' : '暂停自动处理',
                                ),
                                h(
                                    PrimButton,
                                    {
                                        disabled: busy != null,
                                        onClick: () =>
                                            act('pipeline:sync', () =>
                                                api('pipeline/sync', { body: {} }),
                                            ),
                                    },
                                    '导入 LAEP 工单',
                                ),
                            ),
                        },
                        upstreamIssues.length
                            ? upstreamIssues.map((issue) =>
                                  h(
                                      'div',
                                      {
                                          key: issue.number,
                                          style: {
                                              borderTop: `1px solid ${T.borderSoft}`,
                                              padding: '9px 0',
                                              display: 'flex',
                                              alignItems: 'center',
                                              gap: 8,
                                              flexWrap: 'wrap',
                                          },
                                      },
                                      h(
                                          'b',
                                          { style: { fontSize: 12 } },
                                          `#${issue.number} ${issue.title}`,
                                      ),
                                      h('span', { style: { flex: 1 } }),
                                      h(Pill, { s: issue.stage }),
                                      h(
                                          'span',
                                          { style: { fontSize: 11, color: T.fg3 } },
                                          relTime(issue.updated_at),
                                      ),
                                      issue.url &&
                                          h(
                                              'a',
                                              {
                                                  href: issue.url,
                                                  target: '_blank',
                                                  rel: 'noreferrer',
                                                  style: { color: T.link, fontSize: 11 },
                                              },
                                              '上游 ↗',
                                          ),
                                  ),
                              )
                            : h(
                                  EmptyState,
                                  null,
                                  query
                                      ? lang === 'zh'
                                          ? '没有匹配的上游 Issue。'
                                          : 'No matching upstream issues.'
                                      : lang === 'zh'
                                        ? '尚未发现上游 Issue，或 Pipeline 状态尚未初始化。'
                                        : 'No upstream issues found, or the Pipeline has not initialized.',
                              ),
                    ),
                    h(
                        Card,
                        {
                            title: [
                                lang === 'zh' ? 'LAEP 工程工单' : 'LAEP work items',
                                matchingItems.length ? ` (${matchingItems.length})` : '',
                            ],
                            extra: search,
                        },
                        h('div', { style: { display: 'flex', flexDirection: 'column', gap: 10 } },
                            h('div', { style: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', paddingBottom: 8, borderBottom: `1px solid ${T.borderSoft}` } },
                                filterSelect(lang === 'zh' ? '状态' : 'Status', issueStatusFilter, setIssueStatusFilter, ['new','accepted','active','blocked','done','cancelled','archived'].map((x) => [x, statusLabel(x)])),
                                filterSelect(lang === 'zh' ? '优先级' : 'Priority', issuePriorityFilter, setIssuePriorityFilter, ['P0','P1','P2','P3'].map((x) => [x, `${x} · ${lang === 'zh' ? PRIORITY_META[x][0] : PRIORITY_META[x][2]}`])),
                                filterSelect(lang === 'zh' ? '类型' : 'Type', issueKindFilter, setIssueKindFilter, kinds.map((x) => [x, KIND_LABEL[x] ?? x])),
                                h('span', { role: 'status', style: { marginLeft: 'auto', color: T.fg3, fontSize: 11, padding: '8px 4px' } }, matchingItems.length ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, matchingItems.length)} / ${matchingItems.length} ${lang === 'zh' ? '条工单' : 'issues'}` : `0 / ${allItems.length}`),
                            ),
                            h('div', { role: 'group', 'aria-label': lang === 'zh' ? '按标签筛选' : 'Filter by label', style: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 } },
                                h('span', { style: { color: T.fg3, fontSize: 11, marginRight: 3 } }, lang === 'zh' ? '标签' : 'Labels'),
                                h(PrimButton, { 'aria-pressed': !issueTagFilter, variant: !issueTagFilter ? 'primary' : 'outline', onClick: () => { setIssueTagFilter(''); setIssuePage(1); } }, lang === 'zh' ? '全部' : 'All'),
                                ...tags.map((tag) => h(PrimButton, { key: tag, 'aria-pressed': issueTagFilter === tag, variant: issueTagFilter === tag ? 'primary' : 'outline', onClick: () => { setIssueTagFilter(issueTagFilter === tag ? '' : tag); setIssuePage(1); } }, tag)),
                            ),
                            priorityGuide,
                            workItems.length
                                ? workItems.map(workItemRow)
                                : h(EmptyState, null, query || issueStatusFilter || issuePriorityFilter || issueKindFilter || issueTagFilter
                                    ? (lang === 'zh' ? '没有匹配的 LAEP 工单。请调整筛选条件。' : 'No matching LAEP work items. Adjust the filters.')
                                    : (lang === 'zh' ? '尚无已迁移或新建的 LAEP 工单。' : 'No migrated or newly created LAEP work items.')),
                            matchingItems.length > pageSize && h('div', { style: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, paddingTop: 8 } },
                                h(PrimButton, { disabled: currentPage <= 1, onClick: () => setIssuePage(Math.max(1, currentPage - 1)) }, lang === 'zh' ? '上一页' : 'Previous'),
                                h('span', { style: { fontSize: 11, color: T.fg3 } }, `${lang === 'zh' ? '第' : 'Page'} ${currentPage} / ${pageCount}`),
                                h(PrimButton, { disabled: currentPage >= pageCount, onClick: () => setIssuePage(Math.min(pageCount, currentPage + 1)) }, lang === 'zh' ? '下一页' : 'Next'),
                            ),
                        ),
                    ),
                );
            }

            // ---------------------------------------------------------------- layout

            function teamView() {
                const roleExecutions = (role, source) =>
                    sessions
                        .filter((row) => row.source === source && row.role === role)
                        .slice(0, 5)
                        .map((row) =>
                            h(
                                'div',
                                { key: row.id, style: { marginTop: 7 } },
                                h(
                                    PrimButton,
                                    { onClick: () => openSession(row, 'team') },
                                    evidenceLabel('查看实际提示词', 'Open rendered prompt') +
                                        (row.task_title ? ' · ' + row.task_title : ''),
                                ),
                                h(
                                    'span',
                                    { style: { fontSize: FS.meta, color: T.fg3, marginLeft: 8 } },
                                    [
                                        row.number ? 'LLVM #' + row.number : null,
                                        fmtTime(row.started_at),
                                    ]
                                        .filter(Boolean)
                                        .join(' · '),
                                ),
                            ),
                        );

                return h(
                    'div',
                    { style: { display: 'flex', flexDirection: 'column', gap: 12 } },
                    h(
                        Card,
                        {
                            title: [
                                lang === 'zh' ? 'Agent 角色目录' : 'Agent roles',
                                roles.length ? ` (${roles.length})` : '',
                            ],
                            extra: h(
                                'span',
                                { style: { fontSize: FS.hint, color: T.fg3 } },
                                lang === 'zh'
                                    ? '选择角色查看职责与权限'
                                    : 'Select a role to inspect its mission and permissions',
                            ),
                        },
                        h(
                            'div',
                            {
                                style: {
                                    display: 'grid',
                                    gridTemplateColumns: narrow
                                        ? '1fr'
                                        : 'repeat(2, minmax(0, 1fr))',
                                    gap: 8,
                                },
                            },
                            roles.map((role) =>
                                h(
                                    'button',
                                    {
                                        key: role.id,
                                        onClick: () => setSelectedRole(role),
                                        'aria-pressed': selectedRole?.id === role.id,
                                        style: {
                                            textAlign: 'left',
                                            border: `1px solid ${selectedRole?.id === role.id ? T.accent : T.borderSoft}`,
                                            background:
                                                selectedRole?.id === role.id ? T.layer2 : T.layer1,
                                            borderRadius: R.inner,
                                            padding: 10,
                                            color: T.fg,
                                            cursor: 'pointer',
                                        },
                                    },
                                    h('b', { style: { fontSize: 12 } }, role.name),
                                    h(
                                        'div',
                                        {
                                            style: {
                                                ...mono,
                                                fontSize: FS.hint,
                                                color: T.fg3,
                                                marginTop: 3,
                                            },
                                        },
                                        role.id,
                                    ),
                                    h(
                                        'div',
                                        {
                                            style: {
                                                fontSize: FS.meta,
                                                color: T.fg2,
                                                marginTop: 5,
                                            },
                                        },
                                        role.mission,
                                    ),
                                    h(
                                        'div',
                                        {
                                            style: {
                                                fontSize: FS.hint,
                                                color: T.fg3,
                                                marginTop: 5,
                                            },
                                        },
                                        `${role.tools?.length ?? 0} ${lang === 'zh' ? '项工具权限' : 'tool permissions'} · ${role.prompt_file ?? (lang === 'zh' ? '无独立提示词' : 'no dedicated prompt')}`,
                                    ),
                                ),
                            ),
                        ),
                    ),
                    selectedRole &&
                        h(
                            Card,
                            {
                                title: [
                                    `${selectedRole.name} · `,
                                    lang === 'zh' ? '角色定义' : 'Role details',
                                ],
                            },
                            h(
                                'div',
                                { style: { fontSize: FS.meta, color: T.fg3, marginBottom: 8 } },
                                lang === 'zh'
                                    ? '目录描述职责与工具范围；实际执行提示词见下方模板。'
                                    : 'This catalog shows responsibilities and tool scope. Runtime prompt templates are listed below.',
                            ),
                            h(
                                'div',
                                {
                                    style: {
                                        display: 'flex',
                                        gap: 16,
                                        flexWrap: 'wrap',
                                        fontSize: FS.meta,
                                    },
                                },
                                h(
                                    'span',
                                    null,
                                    t('tools') + ': ' + (selectedRole.tools ?? []).join(', '),
                                ),
                                h(
                                    'span',
                                    { style: { color: T.err } },
                                    t('forbidden') +
                                        ': ' +
                                        ((selectedRole.forbidden ?? []).join(', ') || '—'),
                                ),
                            ),
                            h(
                                'div',
                                { style: { fontSize: FS.meta, color: T.fg2, marginTop: 8 } },
                                selectedRole.mission,
                            ),
                            h(Evidence, {
                                label: evidenceLabel('LAEP 提示词模板', 'LAEP prompt template'),
                                value: laepTemplate?.content,
                            }),
                            roleExecutions(selectedRole.id, 'laep'),
                        ),
                    h(
                        Card,
                        {
                            title:
                                lang === 'zh' ? 'Pipeline 执行提示词' : 'Pipeline runtime prompts',
                        },
                        h(
                            'div',
                            { style: { fontSize: FS.meta, color: T.fg3, marginBottom: 8 } },
                            lang === 'zh'
                                ? '这些版本化 Markdown 模板会在运行时加载。修改需要提交代码并重新发布插件。'
                                : 'These versioned Markdown templates are loaded at runtime. Changes require a code commit and plugin redeployment.',
                        ),
                        promptFiles.map((prompt) =>
                            h(
                                'details',
                                {
                                    key: prompt.id,
                                    style: {
                                        borderTop: `1px solid ${T.borderSoft}`,
                                        padding: PAD.rowSub,
                                    },
                                },
                                h(
                                    'summary',
                                    {
                                        style: {
                                            cursor: 'pointer',
                                            fontSize: FS.meta,
                                            fontWeight: 600,
                                        },
                                    },
                                    `${prompt.id} · ${prompt.file}`,
                                ),
                                h(Evidence, {
                                    label: evidenceLabel('模板源码', 'Template source'),
                                    value: prompt.content,
                                    open: true,
                                }),
                                roleExecutions(prompt.id, 'pipeline'),
                            ),
                        ),
                    ),
                );
            }

            let viewEl = null;
            if (!cc && refreshing && !failures.length && !Object.keys(data).length)
                viewEl = h('div', { style: { color: T.fg3, padding: 20 } }, '加载中…');
            else if (view === 'dash') viewEl = overviewView();
            else if (view === 'issues')
                viewEl = selectedWorkItem ? issueDetailView() : issuesView();
            else if (view === 'runs') viewEl = runsView();
            else if (view === 'analytics') viewEl = analyticsView();
            else if (view === 'knowledge') viewEl = knowledgeView();
            else if (view === 'logs') viewEl = logsView();
            else if (view === 'settings') viewEl = settingsView();
            else if (view === 'workflows' || view === 'team') viewEl = workflowView();
            else if (view === 'review')
                viewEl = h(
                    'div',
                    null,
                    h(
                        Card,
                        {
                            title:
                                'Patch Review Workbench' +
                                (cc?.patchsets?.length ? `（${cc.patchsets.length}）` : ''),
                        },
                        cc?.patchsets?.length
                            ? cc.patchsets.map(patchCard)
                            : h(
                                  'div',
                                  { style: { color: T.fg3, fontSize: 12, padding: '8px 0' } },
                                  '暂无 PatchSet。issue-fix 工作流的实施任务完成后会自动登记。',
                              ),
                    ),
                );
            else if (view === 'schedules') viewEl = scheduleView();
            else if (view === 'sessions') viewEl = sessionsView();
            return h(
                'div',
                {
                    ref: panelRef,
                    style: {
                        display: 'flex',
                        flexDirection: 'column',
                        height: '100%',
                        color: T.fg,
                    },
                },
                h(
                    'header',
                    {
                        style: {
                            display: 'flex',
                            alignItems: 'center',
                            gap: 10,
                            padding: '11px 16px',
                            borderBottom: `1px solid ${T.borderSoft}`,
                            flexWrap: 'wrap',
                        },
                    },
                    h('strong', { style: { fontSize: 13 } }, 'LAEP · LLVM Engineering Platform'),
                    h('span', { style: { flex: 1 } }),
                    h(
                        PrimButton,
                        {
                            onClick: () => setLanguage(lang === 'zh' ? 'en' : 'zh'),
                            title: 'Language / 语言',
                        },
                        lang === 'zh' ? 'EN' : '中文',
                    ),
                    h(
                        PrimButton,
                        { onClick: () => refresh(), busy: refreshing, disabled: busy != null },
                        '刷新',
                    ),
                    h(
                        PrimButton,
                        { variant: 'primary', onClick: () => setCreating(true) },
                        '新建工单',
                    ),
                ),
                h(
                    'div',
                    {
                        style: {
                            display: 'grid',
                            flex: '1 1 auto',
                            minHeight: 0,
                            gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : '158px minmax(0, 1fr)',
                            gridTemplateRows: narrow ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)',
                        },
                    },
                    h(WorkspaceNav, { view, setView, narrow, lang, t }),
                    h(
                        'main',
                        {
                            style: {
                                minWidth: 0,
                                overflow: 'auto',
                                padding: narrow ? '12px' : '20px 24px',
                                boxSizing: 'border-box',
                            },
                        },
                        h(
                            'div',
                            { style: { maxWidth: 1260, marginInline: 'auto' } },
                            h(
                                'h1',
                                { style: { fontSize: 23, lineHeight: 1.25, margin: '0 0 14px' } },
                                t(
                                    view === 'issues' && selectedWorkItem
                                        ? 'detail'
                                        : view === 'team'
                                          ? 'workflows'
                                          : view,
                                ),
                            ),
                            failures.length > 0 &&
                                h(
                                    'details',
                                    {
                                        style: { color: T.err, marginBottom: 12, fontSize: 12 },
                                    },
                                    h(
                                        'summary',
                                        { style: { cursor: 'pointer' } },
                                        lang === 'zh'
                                            ? `${failures.length} 项数据加载失败`
                                            : `${failures.length} data requests failed`,
                                    ),
                                    h(
                                        'ul',
                                        null,
                                        failures.map((failure) =>
                                            h('li', { key: failure }, failure),
                                        ),
                                    ),
                                ),
                            viewEl,
                            toast &&
                                h(
                                    'div',
                                    {
                                        role: 'status',
                                        style: {
                                            position: 'sticky',
                                            bottom: 8,
                                            background: T.layer2,
                                            color: T.fg,
                                            fontSize: 12,
                                            borderRadius: R.inner,
                                            padding: '8px 16px',
                                            whiteSpace: 'pre-wrap',
                                            border: `1px solid ${T.border}`,
                                        },
                                    },
                                    toast,
                                ),
                        ),
                    ),
                ),
                createModal(),
            );
        }

        // ---------------------------------------------------------------- entry

        // Mount as a global main-area panel of the host shell (the same seam the
        // host's own 自动化任务/schedule page uses): one icon row in the left rail
        // (order 11 = directly under the schedule panel) + a "main" slot entry keyed
        // by the panel id. ctx.layout.selectPanel(id) swaps the center column to us.
        const PANEL_ID = 'llvm-laep';
        const inject = ['slots'];

        function LaepRailIcon(props) {
            const size = props?.size ?? 18;
            // Platform glyph: stacked boards (work items / runs / patchsets).
            return h(
                'svg',
                {
                    viewBox: '0 0 20 20',
                    width: size,
                    height: size,
                    'aria-hidden': true,
                    fill: 'none',
                    stroke: 'currentColor',
                    strokeWidth: 1.5,
                    strokeLinecap: 'round',
                    strokeLinejoin: 'round',
                },
                [
                    h('rect', { key: 1, x: 2.5, y: 2.5, width: 15, height: 5, rx: 1.2 }),
                    h('rect', { key: 2, x: 2.5, y: 11.5, width: 9.5, height: 5, rx: 1.2 }),
                    h('path', { key: 3, d: 'M14.8 12.6v3.2M13.2 14.2h3.2' }),
                ],
            );
        }

        let HOST_CTX = null;
        function apply(ctx) {
            HOST_CTX = ctx;
            ctx.effect(() => {
                try {
                    ctx.slots.inject('sidebar.panellist', () =>
                        ctx.slots.register(
                            {
                                name: 'sidebar.panellist',
                                id: PANEL_ID,
                                order: 11, // schedule (自动化任务) is 10 → we sit right below it
                                label: 'LAEP 平台',
                            },
                            LaepRailIcon,
                        ),
                    );
                    ctx.slots.inject('main', () =>
                        ctx.slots.register(
                            {
                                name: 'main',
                                key: PANEL_ID,
                            },
                            (props) =>
                                h(App, {
                                    initialView: props?.initialView,
                                    initialSelect: props?.initialSelect,
                                }),
                        ),
                    );
                } catch (err) {
                    console.warn('llvm-issue-workflow: LAEP panel registration failed:', err);
                }
            }, 'llvm-laep: main panel');
        }

        exports.inject = inject;
        exports.apply = apply;
        return module.exports;
    },
});
