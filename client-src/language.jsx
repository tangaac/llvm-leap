import React, { createContext, useContext, useState } from 'react';

const STATIC_EN = {
    总览: 'Overview',
    工程工单: 'Work items',
    工作流运行: 'Workflow runs',
    执行中: 'Running',
    等待人工: 'Needs review',
    PatchSet: 'Patch sets',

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
    确认记录: 'Save decision',
    '实际检查命令': 'Check command',
    '实际检查结果': 'Check result',
    '批准理由': 'Approval reason',
    '审查结论': 'Review summary',
    '审查发现': 'Findings',
    '实际检查命令，例如 ninja check-llvm': 'Command actually run, for example ninja check-llvm',
    '实际检查结果摘要': 'Summary of the observed result',
    '要求修改的原因': 'Reason for requesting changes',
    '每行填写一条审查发现标题，可留空': 'Enter one finding title per line, or leave empty',
    '批准前需要先记录已接受的人工审查。': 'Record an accepted maintainer review before approval.',
    '请填写结论或理由': 'Enter a conclusion or reason',
    '请填写实际检查命令和结果摘要': 'Enter the command actually run and its result',
    '人工检查结论备注': 'Maintainer checkpoint note',
    '填写检查结论，否决时说明原因': 'Record the decision, or explain why it was rejected',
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
    '就绪任务请在 DSH 会话中调用 ': 'Ready tasks must be executed from a DSH session using ',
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

    '暂无相关审计操作。': 'No related audit actions.',

    '浏览器阻止了弹窗，请允许打开 Diff。': 'Popup blocked. Allow popups to open the diff viewer.',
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
    'Maintainer 批准（绑定当前 diff SHA）': 'Maintainer approval (bound to current diff SHA)',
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
        wtOrphanDirtyHint: 'Dirty trees are never auto-reclaimed; inspect and clean up manually.',
        wtAuditEmpty: 'No audit yet; click refresh to pull.',
    },
};

// Group pages by operator intent: monitor, deliver, inspect, configure, and govern.
// The sidebar grouping follows Backstage's configurable navigation groups; execution
// detail remains a browse-then-inspect flow like Temporal Web UI. GitLab belongs

function relTime(iso, lang) {
    if (!iso) return '';
    const ms = Date.now() - new Date(iso).getTime();
    const m = Math.round(ms / 60000);
    if (m < 1) return lang === 'en' ? 'just now' : '刚刚';
    if (m < 60) return lang === 'en' ? `${m} min ago` : `${m} 分钟前`;
    const hr = Math.round(m / 60);
    if (hr < 24) return lang === 'en' ? `${hr} hr ago` : `${hr} 小时前`;
    return lang === 'en'
        ? ((d) => `${d} day${d > 1 ? 's' : ''} ago`)(Math.round(hr / 24))
        : `${Math.round(hr / 24)} 天前`;
}

// 时间戳按当前语言渲染（浏览器默认 locale 会让 zh 界面出现 en-US 格式）
function fmtTime(iso, lang) {
    return iso ? new Date(iso).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US') : '';
}

function statusLabel(value, lang) {
    if (lang === 'zh') return value;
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

const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
    const [lang, setLang] = useState(() => {
        try {
            return localStorage.getItem('laep-lang') === 'en' ? 'en' : 'zh';
        } catch {
            return 'zh';
        }
    });

    function setLanguage(next) {
        setLang(next);
        try {
            localStorage.setItem('laep-lang', next);
        } catch {}
    }

    const locale = {
        lang,
        setLanguage,
        t: (key) => I18N[lang]?.[key] ?? I18N.zh[key] ?? key,
        text: (value) =>
            typeof value === 'string' && lang === 'en' && Object.hasOwn(STATIC_EN, value)
                ? STATIC_EN[value]
                : value,
        evidenceLabel: (zh, en) => (lang === 'zh' ? zh : en),
        fmtTime: (iso) => fmtTime(iso, lang),
        relTime: (iso) => relTime(iso, lang),
        statusLabel: (value) => statusLabel(value, lang),
        duration: (ms) =>
            ms == null
                ? lang === 'zh'
                    ? '未采集'
                    : 'Unavailable'
                : ms < 1000
                  ? `${ms} ms`
                  : `${(ms / 1000).toFixed(1)} s`,
    };
    return <LanguageContext.Provider value={locale}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
    return useContext(LanguageContext);
}
