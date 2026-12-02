import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { STATUS_META, KIND_META, PRIORITY_META } from './styles.js';
import { formatElapsed } from './format.js';

// 审计动作中英文对照；未登记动作原样展示便于排查。
const AUDIT_LABEL = {
    'work_item.create': ['工单已创建', 'Work item created'],
    'work_item.cancel': ['工单已取消', 'Work item cancelled'],
    'work_item.workspace_provision': ['已准备工作区', 'Workspace provisioned'],
    'workflow.start': ['运行已启动', 'Run started'],
    'workflow.cancel': ['运行已取消', 'Run cancelled'],
    'workflow.queued': ['运行已入队', 'Run queued'],
    'workflow.running': ['运行已开始', 'Run running'],
    'workflow.paused': ['运行已暂停', 'Run paused'],
    'workflow.waiting_human': ['运行等待人工', 'Run awaiting review'],
    'workflow.publish': ['工作流已发布', 'Workflow published'],
    'workflow.run_requested': ['已请求运行', 'Run requested'],
    'patchset.create': ['补丁集已创建', 'Patch set created'],
    'delivery.request': ['已请求投递', 'Delivery requested'],
    'delivery.record': ['已记录投递', 'Delivery recorded'],
    'schedule.create': ['计划已创建', 'Schedule created'],
    'schedule.update': ['计划已更新', 'Schedule updated'],
    'schedule.delete': ['计划已删除', 'Schedule deleted'],
    'knowledge.create': ['知识条目已创建', 'Knowledge entry created'],
    'knowledge.update': ['知识条目已更新', 'Knowledge entry updated'],
    'knowledge.approve': ['知识条目已通过', 'Knowledge entry approved'],
    'knowledge.archive': ['知识条目已归档', 'Knowledge entry archived'],
    'dsh-task.create': ['DSH 任务已创建', 'DSH task created'],
    'worktree.reclaim': ['工作区已回收', 'Worktree reclaimed'],
    'automation.settings.update': ['自动化设置已更新', 'Automation settings updated'],
    'gitlab.config': ['GitLab 配置已更新', 'GitLab settings updated'],
    'gitlab.token': ['GitLab Token 已更新', 'GitLab token updated'],
    'action_approval.create': ['已创建动作审批', 'Action approval created'],
    'action_approval.decide': ['动作审批已裁决', 'Action approval decided'],
    'webhook.rules.update': ['Webhook 规则已更新', 'Webhook rules updated'],
    'webhook.receive': ['收到 Webhook 事件', 'Webhook received'],
    'mock.scenario.seed': ['模拟场景已初始化', 'Mock scenario seeded'],
    'mock.knowledge.seed': ['模拟知识条目已初始化', 'Mock knowledge seeded'],
    'mock.fixture_set.seed': ['模拟夹具集已初始化', 'Mock fixture set seeded'],
};

const EVENT_LABEL = {
    WorkItemCreated: ['工单已创建', 'Work item created'],
    WorkItemCancelled: ['工单已取消', 'Work item cancelled'],
    WorkItemWorkspaceProvisioned: ['工作区已就绪', 'Workspace provisioned'],
    WorkflowRunStarted: ['运行已启动', 'Run started'],
    WorkflowRunCancelled: ['运行已取消', 'Run cancelled'],
    WorkflowRunPaused: ['运行已暂停', 'Run paused'],
    WorkflowRunQueued: ['运行已排队', 'Run queued'],
    WorkflowRunReadyForExecution: ['运行待执行', 'Run ready for execution'],
    TaskTransitioned: ['步骤状态变更', 'Step transitioned'],
    TaskTransitionGroup: ['步骤进度', 'Step progress'],
    TaskLeaseExpired: ['步骤租约过期', 'Step lease expired'],
    PatchSetCreated: ['补丁已生成', 'Patch set created'],
    ReviewSubmitted: ['审查已提交', 'Review submitted'],
    FindingResolved: ['审查发现已处理', 'Finding resolved'],
    QualityCheckRecorded: ['质量检查已记录', 'Quality check recorded'],
    ApprovalRecorded: ['审批已记录', 'Approval recorded'],
    GitlabDeliveryRequested: ['已请求 GitLab 投递', 'GitLab delivery requested'],
    GitlabMrRecorded: ['Merge Request 已登记', 'Merge Request recorded'],
    GitlabDeliveryReconciled: ['投递已对账', 'Delivery reconciled'],
    OutboxDelivered: ['事件已投递', 'Event delivered'],
    OutboxDeliveryDeferred: ['投递已延后', 'Delivery deferred'],
    OutboxDeadLettered: ['投递已死信', 'Delivery dead-lettered'],
    OutboxRetryRequested: ['已请求重试投递', 'Delivery retry requested'],
    ScheduleCreated: ['调度已创建', 'Schedule created'],
    ScheduleUpdated: ['调度已更新', 'Schedule updated'],
    ScheduleDeleted: ['调度已删除', 'Schedule deleted'],
    ScheduleMisfireSkipped: ['过期执行已跳过', 'Misfire skipped'],
    ScheduleRunDelivered: ['调度已执行', 'Schedule run delivered'],
    ScheduleRunFailed: ['调度执行失败', 'Schedule run failed'],
    KnowledgeEntryCreated: ['知识条目已创建', 'Knowledge entry created'],
    KnowledgeEntryUpdated: ['知识条目已更新', 'Knowledge entry updated'],
    KnowledgeEntryApproved: ['知识条目已批准', 'Knowledge entry approved'],
    KnowledgeEntryArchived: ['知识条目已归档', 'Knowledge entry archived'],
    AutomationSettingsUpdated: ['自动化设置已更新', 'Automation settings updated'],
    ActionApprovalRequested: ['请求高危动作审批', 'Action approval requested'],
    ActionApprovalDecided: ['高危动作审批已裁决', 'Action approval decided'],
    WebhookTriggered: ['Webhook 触发工作流', 'Webhook triggered workflow'],
    MockFixtureSetSeeded: ['模拟夹具集已初始化', 'Mock fixture set seeded'],
};

// 高频共享短词典（[zh, en]），支持 {param} 占位替换；长说明文案就近使用 bi(zh, en)。
const I18N = {
    dash: ['总览', 'Overview'],
    issues: ['工单中心', 'Issue Center'],
    runs: ['工作流运行', 'Workflow Runs'],
    review: ['代码审查', 'Code Review'],
    workflows: ['工作流与角色', 'Workflows & Agents'],
    schedules: ['定时任务', 'Schedules'],
    sessions: ['AI 会话', 'AI Sessions'],
    knowledge: ['知识库', 'Knowledge Base'],
    analytics: ['分析', 'Analytics'],
    logs: ['可观测性', 'Observability'],
    settings: ['设置', 'Settings'],
    detail: ['工单详情', 'Issue details'],
    back: ['返回工单列表', 'Back to issues'],
    refresh: ['刷新', 'Refresh'],
    newWorkItem: ['新建工单', 'New work item'],
    cancel: ['取消', 'Cancel'],
    delete: ['删除', 'Delete'],
    retry: ['重试', 'Retry'],
    pause: ['暂停', 'Pause'],
    resume: ['恢复', 'Resume'],
    cancelRun: ['取消运行', 'Cancel run'],
    retryRun: ['重新运行', 'Retry run'],
    collapse: ['收起', 'Collapse'],
    overview: ['概览', 'Overview'],
    changes: ['代码变更', 'Code changes'],
    conversations: ['关联会话', 'Related sessions'],
    history: ['状态与事件历史', 'Status & event history'],
    flow: ['执行流程图', 'Execution flow'],
    created: ['创建时间', 'Created'],
    updated: ['最近更新', 'Updated'],
    owner: ['负责人', 'Owner'],
    tools: ['工具权限', 'Tool permissions'],
    forbidden: ['禁止操作', 'Forbidden actions'],
    openSession: ['查看对话', 'Open conversation'],
    noSession: ['此步骤尚未关联会话', 'No session is linked to this step yet'],
    status: ['状态', 'Status'],
    priority: ['优先级', 'Priority'],
    kind: ['类型', 'Type'],
    task: ['步骤', 'Step'],
    timeline: ['时间线', 'Timeline'],
    noHistory: ['暂无历史事件。', 'No history events yet.'],
    noChanges: ['尚无代码变更。', 'No code changes have been recorded.'],
    copyTarget: ['复制 DSH 会话入口', 'Copy DSH session entry'],
    conversationUnavailable: [
        '当前 DSH 适配器未暴露完整原始消息流；下方展示任务状态、输入输出与事件。',
        'The current DSH adapter does not expose the full raw message stream. Task state, input/output and available events are shown below.',
    ],
    logsExplain: [
        '系统内部运行与状态变化的事实记录，用于定位故障和还原执行顺序。',
        'Operational facts about runtime behavior and state transitions. Use these records to diagnose failures and reconstruct execution order.',
    ],
    auditExplain: [
        '用户或系统执行的管理操作记录，用于回答谁在何时对哪个对象做了什么。',
        'Administrative actions performed by a person or system: who did what to which object, and when.',
    ],
    eventsExplain: [
        '领域事件驱动工作流和状态同步；它不是 Agent 对话。',
        'Domain events drive workflow state and synchronization. They are not Agent conversations.',
    ],
    outboxExplain: [
        '待投递的后台事件队列；失败事件可重试，dead 表示达到重试上限。',
        'Background delivery queue. Failed messages can be retried; dead means the retry limit was reached.',
    ],
    wtOpenHint: [
        'Diff / 文件在 better-sidebar 侧栏打开；要求当前会话工作区位于本仓库检出（主检出或其任一 worktree）内。',
        'Diff / File open in the better-sidebar sidebar; the active session workspace must be inside this repository checkout (main checkout or any of its worktrees).',
    ],
    wtSidebarDiff: ['侧栏 Diff', 'Sidebar diff'],
    workspaceNote: [
        '变更产物以 PatchSet 快照为准（refs/laep/patchsets）；工作树在每次尝试后复位基线。',
        'Artifacts live in PatchSet snapshots (refs/laep/patchsets); the workspace resets to baseline after each attempt.',
    ],
    wtAuditTitle: ['工作树对账', 'Worktree audit'],
    wtStatusReferenced: ['引用中', 'Referenced'],
    wtStatusOrphan: ['孤儿', 'Orphan'],
    wtStatusOrphanDirty: ['脏孤儿（需人工）', 'Dirty orphan (needs human)'],
    wtReclaimBtn: ['回收', 'Reclaim'],
    wtReclaimed: ['工作树已回收', 'Worktree reclaimed'],
    wtOrphanDirtyHint: [
        '脏树永不自动回收；请人工检查后手动清理。',
        'Dirty trees are never auto-reclaimed; inspect and clean up manually.',
    ],
    wtAuditEmpty: ['尚未对账；点击刷新拉取。', 'No audit yet; click refresh to pull.'],
    recentActivity: ['最近活动', 'Recent activity'],
    gitlabDelivery: ['GitLab 投递', 'GitLab deliveries'],
    tokenUsage: ['Token 用量', 'Token usage'],
    rawEvent: ['原始事件', 'Raw event'],
    mergeRequest: ['合并请求', 'Merge Request'],
    retryCount: ['重试次数', 'Retries'],
    noDeliveries: ['暂无投递记录。', 'No delivery records yet.'],
    noActivity: ['暂无活动。', 'No activity yet.'],
    elapsed: ['总耗时', 'Elapsed'],
    stepProgress: ['步骤完成度', 'Step progress'],
    deliveryRetry: ['重试投递', 'Retry delivery'],
    apiLiveness: [
        '仅表示 API 存活，不代表各集成与执行器健康。',
        'Reflects API liveness only; it does not claim every integration or worker is healthy.',
    ],
    workItems: ['工程工单', 'Work items'],
    workflowRuns: ['工作流运行', 'Workflow runs'],
    patchSets: ['PatchSet', 'Patch sets'],
    pendingHuman: ['待人工', 'Needs review'],
    running: ['执行中', 'Running'],
    sessionCount: ['会话记录', 'Sessions captured'],
    notRecorded: ['未记录', 'Not recorded'],
    usageNotCaptured: ['未采集', 'Unavailable'],
    runSuccessRate: ['运行成功率', 'Run success rate'],
    workItemStatus: ['工单状态分布', 'Work item status'],
    runStatus: ['运行状态分布', 'Run status'],
    taskStatus: ['步骤状态分布', 'Task status'],
    qualityChecks: ['质量检查', 'Quality checks'],
    passRate: ['通过率', 'Pass rate'],
    checkCount: ['检查总数', 'Checks'],
    analyticsNote: [
        '统计基于 LAEP 持久化数据。',
        'Statistics are derived from LAEP persisted data.',
    ],
    noData: ['暂无数据。', 'No data yet.'],
    confirmCancelRun: [
        '确认取消该 Run？取消会阻止后续任务；已经启动的 DSH 子会话可能继续运行到当前调用结束，其迟到结果会被忽略。',
        'Cancel this Run? No further tasks will start. Already-running DSH subagents may finish their current call; late results will be ignored.',
    ],
};

function pick(pair, lang, fallback = '') {
    if (!pair) return fallback;
    return lang === 'en' ? (pair[1] ?? pair[0]) : pair[0];
}

function relTime(iso, lang) {
    if (!iso) return '';
    const ms = Date.now() - new Date(iso).getTime();
    const m = Math.round(ms / 60000);
    if (m < 1) return lang === 'en' ? 'just now' : '刚刚';
    if (m < 60) return lang === 'en' ? `${m} min ago` : `${m} 分钟前`;
    const hr = Math.round(m / 60);
    if (hr < 24) return lang === 'en' ? `${hr} hr ago` : `${hr} 小时前`;
    const days = Math.round(hr / 24);
    return lang === 'en' ? `${days} day${days > 1 ? 's' : ''} ago` : `${days} 天前`;
}

function fmtTime(iso, lang) {
    return iso ? new Date(iso).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US') : '';
}

function statusLabel(value, lang) {
    if (!value) return '';
    const meta = STATUS_META[value];
    if (!meta) return value;
    return lang === 'en' ? meta.en : meta.zh;
}

function eventSummary(event, tasks, lang) {
    const payload = event?.payload ?? {};
    const label = (value) => statusLabel(value, lang);
    switch (event?.type) {
        case 'TaskTransitionGroup': {
            const task = (tasks ?? []).find((row) => row.id === event.aggregate_id);
            const chain = (event.timeline_events ?? [])
                .map(
                    (row) =>
                        `${label(row.payload?.from) || row.payload?.from || '—'} → ${
                            label(row.payload?.to) || row.payload?.to || '—'
                        }`,
                )
                .join(' → ');
            return [task?.title ?? event.aggregate_id ?? '', chain].filter(Boolean).join(' · ');
        }
        case 'TaskTransitioned': {
            const task = (tasks ?? []).find((row) => row.id === event.aggregate_id);
            const name = task?.title ?? payload.task_id ?? event.aggregate_id ?? '';
            const from = label(payload.from) || payload.from || '—';
            const to = label(payload.to) || payload.to || '—';
            return `${name} · ${from} → ${to}`;
        }
        case 'WorkflowRunStarted':
        case 'WorkflowRunReadyForExecution':
        case 'WorkflowRunQueued':
        case 'WorkflowRunPaused':
        case 'WorkflowRunCancelled':
            return [
                payload.workflow_id ?? event.aggregate_id,
                payload.version ? `v${payload.version}` : null,
            ]
                .filter(Boolean)
                .join(' · ');
        case 'QualityCheckRecorded':
            return [payload.check_type, label(payload.status) || payload.status]
                .filter(Boolean)
                .join(' · ');
        case 'ApprovalRecorded':
            return [payload.actor_role, label(payload.decision) || payload.decision]
                .filter(Boolean)
                .join(' · ');
        case 'ReviewSubmitted':
            return label(payload.status) || payload.status || '';
        case 'FindingResolved':
            return label(payload.resolution) || payload.resolution || '';
        case 'GitlabMrRecorded':
            return payload.mr_url ?? payload.url ?? payload.iid ?? '';
        case 'ScheduleRunFailed':
            return payload.error ?? payload.reason ?? '';
        case 'TaskLeaseExpired':
            return payload.lease_owner ?? payload.owner ?? '';
        default:
            return (
                payload.summary ??
                payload.reason ??
                payload.title ??
                payload.status ??
                payload.action ??
                ''
            );
    }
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

    const setLanguage = useCallback((next) => {
        setLang(next);
        try {
            localStorage.setItem('laep-lang', next);
        } catch {}
    }, []);

    const locale = useMemo(() => {
        const bi = (zh, en) => (lang === 'en' ? en : zh);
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
                return meta ? (lang === 'en' ? meta.en : meta.zh) : (kind ?? '');
            },
            priorityLabel: (priority) => {
                const meta = PRIORITY_META[priority] ?? PRIORITY_META.P2;
                return lang === 'en' ? meta.en : meta.zh;
            },
            priorityDesc: (priority) => {
                const meta = PRIORITY_META[priority] ?? PRIORITY_META.P2;
                return lang === 'en' ? meta.enDesc : meta.zhDesc;
            },
            auditAction: (action) => pick(AUDIT_LABEL[action], lang, action ?? ''),
            eventLabel: (type) => pick(EVENT_LABEL[type], lang, type ?? ''),
            eventSummary: (event, tasks) => eventSummary(event, tasks, lang),
            duration: (ms) => formatElapsed(ms) ?? bi('未采集', 'Unavailable'),
        };
    }, [lang, setLanguage]);

    return <LanguageContext.Provider value={locale}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
    return useContext(LanguageContext);
}
