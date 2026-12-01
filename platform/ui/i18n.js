const words = {zh:{workspace:'工作台',operations:'运行与治理',operator:'工程操作台',hostlogs:'进程级日志由 DSH / Node 宿主采集',overview:'总览',issues:'工单中心',runs:'工作流运行',patches:'代码变更',sessions:'AI 会话',agents:'Agent 与提示词',observe:'可观测性',schedules:'定时任务',refresh:'刷新',items:'工程工单',running:'执行中',waiting:'等待人工',patchsets:'补丁集',recent:'最近活动',latestRuns:'最近工作流',open:'打开详情',search:'搜索标题 / 描述 / ID',all:'全部状态',issueDetail:'工单详情',back:'返回工单列表',description:'问题描述',history:'状态与事件历史',flow:'内部执行流程',relatedSessions:'关联会话',changes:'代码变更',noItems:'暂无工单',noRuns:'暂无工作流运行',noHistory:'暂无历史记录',noSessions:'暂无 Agent 会话',noPatches:'暂无代码变更',created:'创建时间',updated:'最近更新',owner:'创建者',priority:'优先级',kind:'类型',status:'状态',task:'步骤',run:'运行',conversation:'查看对话',noConversation:'尚未关联会话',events:'事件',eventsHelp:'领域事件记录状态事实与工作流变化，不是 AI 对话。',audit:'审计记录',auditHelp:'谁在何时对哪个对象执行了什么管理操作。',outbox:'事件投递队列',outboxHelp:'后台事件的持久化投递状态；dead 表示达到重试上限。',sessionHelp:'会话展示捕获到的 Agent 消息和工具调用。若适配器未提供原始消息流，会展示任务输入输出并明确标注。',promptFiles:'实际运行提示词',promptHelp:'gate / worker / checker 是 Pipeline 实际加载的 Markdown 提示词模板。变量会在调用前注入。',roleCatalog:'Agent 角色目录',roleHelp:'角色定义职责与工具权限，不代表一个常驻进程。工作流节点会将任务分配给相应角色。',tools:'工具权限',forbidden:'禁止操作',base:'基线',head:'目标',files:'文件',detail:'详情',runtimeLimit:'当前 DSH 适配器没有提供该会话的完整原始消息流；下面展示已保存的任务状态、输入输出和事件。',copy:'复制 Session ID',loading:'加载中…',failed:'失败',success:'成功',queued:'排队中',paused:'已暂停',needsReview:'等待人工',new:'新建',active:'进行中',blocked:'阻塞',done:'完成',cancelled:'已取消',unknown:'未知',noPrompt:'没有独立提示词文件。',worktree:'工作目录',branch:'分支'},en:{workspace:'Workspace',operations:'Operations',operator:'Engineering Console',hostlogs:'Process logs are collected by the DSH / Node host',overview:'Overview',issues:'Issue Center',runs:'Workflow Runs',patches:'Code Changes',sessions:'AI Sessions',agents:'Agents & Prompts',observe:'Observability',schedules:'Schedules',refresh:'Refresh',items:'Work items',running:'Running',waiting:'Needs review',patchsets:'Patch sets',recent:'Recent activity',latestRuns:'Recent workflows',open:'Open details',search:'Search title / description / ID',all:'All statuses',issueDetail:'Issue details',back:'Back to issues',description:'Description',history:'Status & event history',flow:'Execution flow',relatedSessions:'Related sessions',changes:'Code changes',noItems:'No work items yet',noRuns:'No workflow runs yet',noHistory:'No history records',noSessions:'No Agent sessions',noPatches:'No code changes',created:'Created',updated:'Updated',owner:'Created by',priority:'Priority',kind:'Type',status:'Status',task:'Steps',run:'Runs',conversation:'Open conversation',noConversation:'No session linked',events:'Events',eventsHelp:'Domain events record state facts and workflow changes. They are not AI conversations.',audit:'Audit records',auditHelp:'Who performed which administrative action on which object, and when.',outbox:'Event delivery queue',outboxHelp:'Persistent delivery state for background events; dead means retry limit reached.',sessionHelp:'Sessions show captured Agent messages and tool calls. If the adapter does not expose raw messages, task input/output is shown with an explicit notice.',promptFiles:'Execution prompts',promptHelp:'gate / worker / checker are the Markdown prompt templates actually loaded by the pipeline. Variables are injected before invocation.',roleCatalog:'Agent role catalog',roleHelp:'Roles define responsibilities and tool permissions; they are not long-running processes. Workflow nodes assign tasks to roles.',tools:'Tool permissions',forbidden:'Forbidden actions',base:'Base',head:'Head',files:'Files',detail:'Details',runtimeLimit:'The current DSH adapter does not expose the full raw message stream. Saved task state, input/output and events are shown below.',copy:'Copy Session ID',loading:'Loading…',failed:'Failed',success:'Succeeded',queued:'Queued',paused:'Paused',needsReview:'Needs review',new:'New',active:'Active',blocked:'Blocked',done:'Done',cancelled:'Cancelled',unknown:'Unknown',noPrompt:'No dedicated prompt file.',worktree:'Worktree',branch:'Branch'}};
const extra = {
  zh: { auth:'API 访问', token:'访问令牌', save:'保存令牌', healthy:'服务正常', unavailable:'连接失败', connecting:'正在连接', noMatches:'没有符合条件的工单', details:'查看数据', diff:'查看 Diff', noBranch:'无分支', input:'任务输入', output:'任务输出', never:'从未执行', next:'下次执行', noSchedules:'暂无定时任务', copied:'已复制 Session ID', close:'关闭', definitions:'工作流定义', allRuns:'查看全部运行', waiting_human:'等待人工', succeeded:'成功', accepted:'已受理', archived:'已归档', approved:'已批准', passed:'通过', rejected:'已拒绝', pending:'待处理', dead:'重试耗尽', workflow:'工作流', relatedItem:'关联工单', noWaiting:'当前没有运行等待人工处理', depends:'依赖', sessionSelect:'选择一个会话查看执行轨迹。', copyError:'无法复制到剪贴板', diffMetadata:'变更元数据', noDiff:'暂无 Diff 内容' },
  en: { auth:'API access', token:'Access token', save:'Save token', healthy:'Connected', unavailable:'Connection failed', connecting:'Connecting', noMatches:'No matching work items', details:'View data', diff:'View diff', noBranch:'No branch', input:'Task input', output:'Task output', never:'Never run', next:'Next run', noSchedules:'No schedules yet', copied:'Session ID copied', close:'Close', definitions:'Workflow definitions', allRuns:'View all runs', waiting_human:'Needs review', succeeded:'Succeeded', accepted:'Accepted', archived:'Archived', approved:'Approved', passed:'Passed', rejected:'Rejected', pending:'Pending', dead:'Retries exhausted', workflow:'Workflow', relatedItem:'Work item', noWaiting:'No runs currently need a human decision', depends:'Depends on', sessionSelect:'Select a session to view its execution trace.', copyError:'Could not copy to the clipboard', diffMetadata:'Diff metadata', noDiff:'No diff content' },
};

Object.assign(words.zh, {
  dependencyGraph: '任务依赖图', taskTimeline: '节点时间线', attempt: '尝试', noAttempts: '暂无执行尝试',
  uncollected: '未采集', retryScheduled: '已安排重试', inputSummary: '输入摘要', outcome: '执行结论',
  promptAndConversation: '查看提示词与会话', renderedPrompt: '实际发送的提示词（脱敏）',
  noRenderedPrompt: '该会话没有归档实际提示词。', runtimeTemplate: 'LAEP 提示词模板',
  traces: '运行轨迹', toolCalls: '工具调用', inputTokens: '输入 token', outputTokens: '输出 token',
  cost: '成本', partialUsage: '部分 token 数据', moreEvents: '加载更多事件',
});
Object.assign(words.en, {
  dependencyGraph: 'Task dependency graph', taskTimeline: 'Task timeline', attempt: 'Attempt', noAttempts: 'No execution attempts recorded',
  uncollected: 'Unavailable', retryScheduled: 'Retry scheduled', inputSummary: 'Input summary', outcome: 'Outcome',
  promptAndConversation: 'Open prompt and conversation', renderedPrompt: 'Rendered prompt (redacted)',
  noRenderedPrompt: 'No rendered prompt was archived for this session.', runtimeTemplate: 'LAEP prompt template',
  traces: 'Run traces', toolCalls: 'Tool calls', inputTokens: 'Input tokens', outputTokens: 'Output tokens',
  cost: 'Cost', partialUsage: 'Partial token data', moreEvents: 'Load more events',
});
export function createLocale(language) {
  const lang = language === 'en' ? 'en' : 'zh';
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });
  const numbers = new Intl.NumberFormat(locale);
  return {
    lang,
    t: key => extra[lang][key] ?? words[lang][key] ?? key,
    date: value => {
      if (!value) return '—';
      const date = new Date(value);
      return Number.isNaN(date.getTime()) ? String(value) : dates.format(date);
    },
    number: value => numbers.format(value),
  };
}
