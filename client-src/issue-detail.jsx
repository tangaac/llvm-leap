import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import {
    EmptyState,
    Pill,
    PriorityChip,
    TagChip,
    TabBar,
    PrimButton,
    Section,
    Kpi,
    KpiStrip,
    Timeline,
    AuditRow,
    WorkspacePath,
} from './components.jsx';
import { useLanguage } from './language.jsx';
import { T, FS, R, TYPO, inputStyle } from './styles.js';
import { useHost } from './host.jsx';
import { TaskGraph } from './task-graph.jsx';
import { CheckpointActions, RunActionBar } from './checkpoint.jsx';
import { PatchCard } from './patch-review.jsx';
import { SessionRunTree } from './sessions.jsx';
import {
    isMockTitle,
    stripMockPrefix,
    elapsedOf,
    formatElapsed,
    sumTasksUsage,
    groupTimelineEvents,
} from './format.js';

const SMALL = { fontSize: 11, color: T.fg3 };

function IssueHeader({ w, onBack }) {
    const { bi, t, fmtTime, relTime, kindLabel } = useLanguage();
    const isMock = isMockTitle(w.title);
    const title = stripMockPrefix(w.title);
    return (
        <div style={{ padding: '2px 0 4px' }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                    <h2 style={{ ...TYPO.pageTitle, margin: '0 0 8px', color: T.fg }}>{title}</h2>
                    <div
                        style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}
                    >
                        <Pill s={w.status} />
                        <PriorityChip priority={w.priority} size="md" />
                        <Pill s={kindLabel(w.kind)} color={T.fg3} />
                        {isMock && <Pill s={bi('模拟数据', 'Mock data')} color={T.fg3} />}
                    </div>
                </div>
                <PrimButton variant="text" onClick={onBack}>
                    {t('back')}
                </PrimButton>
            </div>
            <div
                style={{
                    marginTop: 8,
                    ...TYPO.body,
                    color: T.fg2,
                    display: '-webkit-box',
                    WebkitLineClamp: 3,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                    maxWidth: 760,
                }}
            >
                {w.description || bi('没有填写描述。', 'No description was provided.')}
            </div>
            <div
                style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    marginTop: 8,
                    ...TYPO.meta,
                    color: T.fg3,
                }}
            >
                <span>{`${t('updated')}: ${relTime(w.updated_at)}`}</span>
                {w.subsystem_tags?.length > 0 && (
                    <span style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                        {w.subsystem_tags.map((tag) => (
                            <TagChip key={tag} tag={tag} />
                        ))}
                    </span>
                )}
            </div>
            <details
                style={{
                    marginTop: 10,
                    borderTop: `1px solid ${T.hairline}`,
                    paddingTop: 4,
                    color: T.fg3,
                }}
            >
                <summary
                    style={{
                        cursor: 'pointer',
                        fontSize: 11,
                        minHeight: 34,
                        display: 'flex',
                        alignItems: 'center',
                    }}
                >
                    {bi('创建、来源与技术信息', 'Created, source and technical details')}
                </summary>
                <div
                    style={{
                        display: 'flex',
                        gap: 12,
                        flexWrap: 'wrap',
                        fontSize: 11,
                        paddingBottom: 6,
                    }}
                >
                    <span>{`${bi('工单 ID', 'Work item ID')}: ${w.id}`}</span>
                    <span>{`v${w.version}`}</span>
                    <span>{`${t('created')}: ${fmtTime(w.created_at)}`}</span>
                    <span>{`${t('owner')}: ${w.created_by ?? 'system'}`}</span>
                    {w.source_ref && (
                        <span>
                            {`${bi('来源', 'Source')}: ${w.source_ref.system ?? '—'}${w.source_ref.id ? ' · ' + w.source_ref.id : ''}`}
                        </span>
                    )}
                </div>
            </details>
        </div>
    );
}

function IssueOverviewTab({ w, newestRuns, tasks, patches, sessionsForIssue, refreshIssue }) {
    const { narrow, selectedTask, openTaskSession, wfs, busy, act } = useWorkspace();
    const { bi, t, fmtTime } = useLanguage();
    const { api } = useHost();
    const [workflowChoice, setWorkflowChoice] = useState('');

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
    const elapsed = formatElapsed(elapsedOf(latestRun));
    const usage = sumTasksUsage(tasks);
    const tokenTotal = usage ? usage.input_tokens + usage.output_tokens : null;

    const actionHint =
        focusedTask?.status === 'waiting_human'
            ? bi('需要人工检查后才能继续。', 'Awaiting maintainer review before continuing.')
            : focusedTask?.status === 'running'
              ? bi('Agent 正在处理这一步。', 'An Agent is currently working on this step.')
              : focusedTask?.status === 'failed'
                ? bi(
                      '最近一步执行失败，可查看会话轨迹或重试运行。',
                      'The latest step failed; inspect the trace or retry the run.',
                  )
                : focusedTask
                  ? bi(
                        '此步骤已就绪，请在 DSH 会话中调用 laep_run_next_task。',
                        'This step is ready; invoke laep_run_next_task from a DSH session.',
                    )
                  : latestRun?.status === 'paused'
                    ? bi('运行已暂停，可从此处恢复。', 'Run is paused and can be resumed here.')
                    : latestRun?.status === 'succeeded'
                      ? bi('工作流已完成。', 'Workflow completed.')
                      : latestRun?.status === 'failed'
                        ? bi(
                              '工作流运行失败，可查看失败步骤并重试。',
                              'Workflow failed; inspect the failing step and retry.',
                          )
                        : latestRun
                          ? bi('暂无需要人工处理的步骤。', 'No steps currently require review.')
                          : bi(
                                '该工单尚未启动工作流。',
                                'No workflow has been started for this issue.',
                            );

    const activeChoice = workflowChoice || (wfs[0] ? `${wfs[0].id}@${wfs[0].version}` : '');
    const chosenWorkflow = wfs.find((flow) => `${flow.id}@${flow.version}` === activeChoice);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <KpiStrip columns={narrow ? 2 : 5}>
                <Kpi
                    label={t('stepProgress')}
                    value={`${finishedTasks}/${runTasks.length}`}
                    hint={latestRun ? undefined : t('notRecorded')}
                />
                <Kpi
                    label={t('elapsed')}
                    value={elapsed ?? '—'}
                    hint={elapsed ? undefined : t('notRecorded')}
                />
                <Kpi
                    label={t('tokenUsage')}
                    value={tokenTotal != null ? tokenTotal.toLocaleString() : '—'}
                    hint={tokenTotal != null ? undefined : t('usageNotCaptured')}
                />
                <Kpi label={t('patchSets')} value={patches.length} />
                <Kpi label={t('sessionCount')} value={sessionsForIssue.length} />
            </KpiStrip>

            {latestRun ? (
                <Section
                    title={bi('当前进展', 'Current progress')}
                    extra={<Pill s={latestRun.status} />}
                >
                    <div
                        style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            alignItems: 'center',
                            gap: 8,
                            marginBottom: 8,
                        }}
                    >
                        <b style={{ fontSize: FS.title }}>
                            {`${latestRun.workflow_id}@${latestRun.workflow_version}`}
                        </b>
                        <span style={SMALL}>
                            {`${finishedTasks}/${runTasks.length} ${bi('步骤完成', 'steps completed')}`}
                        </span>
                        <span style={{ ...SMALL, marginLeft: 'auto' }}>
                            {fmtTime(latestRun.updated_at ?? latestRun.created_at)}
                        </span>
                    </div>
                    <div
                        style={{
                            borderLeft: `3px solid ${waitingTask ? T.warn : focusedTask?.status === 'failed' ? T.err : T.accent}`,
                            background: T.layer1,
                            borderRadius: R.inner,
                            padding: '10px 12px',
                        }}
                    >
                        <div style={{ fontSize: 13, fontWeight: 650 }}>
                            {focusedTask?.title ?? actionHint}
                        </div>
                        <div
                            style={{
                                ...SMALL,
                                marginTop: 4,
                                color: waitingTask ? T.warn : T.fg2,
                            }}
                        >
                            {actionHint}
                        </div>
                        {focusedTask?.output?.summary && (
                            <div
                                style={{
                                    fontSize: 12,
                                    color: T.fg2,
                                    marginTop: 6,
                                    whiteSpace: 'pre-wrap',
                                }}
                            >
                                {String(focusedTask.output.summary).slice(0, 360)}
                            </div>
                        )}
                        {focusedTask?.error && (
                            <div
                                style={{
                                    fontSize: 12,
                                    color: T.err,
                                    marginTop: 6,
                                    whiteSpace: 'pre-wrap',
                                }}
                            >
                                {String(focusedTask.error).slice(0, 360)}
                            </div>
                        )}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                        {waitingTask && (
                            <CheckpointActions
                                task={waitingTask}
                                layout="stack"
                                onDone={refreshIssue}
                            />
                        )}
                        {focusedTask?.session_id && (
                            <PrimButton variant="text" onClick={() => openTaskSession(focusedTask)}>
                                {t('openSession')}
                            </PrimButton>
                        )}
                        <RunActionBar run={latestRun} onDone={refreshIssue} emphasizePrimary />
                    </div>
                    <div style={{ ...TYPO.meta, color: T.fg3, marginTop: 9 }}>
                        {`${bi('运行 ID：', 'Run ID: ')}${latestRun.id}`}
                    </div>
                </Section>
            ) : (
                <Section title={bi('开始执行', 'Start here')}>
                    {wfs.length ? (
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                            }}
                        >
                            <span style={{ fontSize: 12, color: T.fg2 }}>
                                {bi('选择工作流', 'Select workflow')}
                            </span>
                            <select
                                value={activeChoice}
                                onChange={(event) => setWorkflowChoice(event.target.value)}
                                style={{ ...inputStyle, flex: '1 1 220px' }}
                            >
                                {wfs.map((flow) => (
                                    <option
                                        key={`${flow.id}@${flow.version}`}
                                        value={`${flow.id}@${flow.version}`}
                                    >
                                        {`${flow.name} · ${flow.id}@v${flow.version}`}
                                    </option>
                                ))}
                            </select>
                            <PrimButton
                                variant="primary"
                                disabled={busy != null || !chosenWorkflow}
                                onClick={() =>
                                    act('run:start:' + w.id, async () => {
                                        await api('runs', {
                                            body: {
                                                work_item_id: w.id,
                                                workflow_id: chosenWorkflow.id,
                                                workflow_version: chosenWorkflow.version,
                                            },
                                        });
                                        await refreshIssue();
                                        return { summary: bi('工作流已启动', 'Workflow started') };
                                    })
                                }
                            >
                                {bi('启动工作流', 'Start workflow')}
                            </PrimButton>
                        </div>
                    ) : (
                        <EmptyState>
                            {bi(
                                '没有可用的工作流定义。请先在自动化配置中发布工作流。',
                                'No workflow definitions available. Publish one under Automation first.',
                            )}
                        </EmptyState>
                    )}
                </Section>
            )}

            {latestRun && (
                <Section title={t('flow')}>
                    <TaskGraph
                        key={latestRun.id}
                        run={latestRun}
                        openSession={openTaskSession}
                        inspectedTask={selectedTask}
                    />
                </Section>
            )}

            {newestRuns.length > 1 && (
                <Section title={bi('运行历史', 'Previous runs')}>
                    {newestRuns.slice(1).map((run) => (
                        <details
                            key={run.id}
                            open={selectedTask?.run_id === run.id}
                            style={{ marginTop: 8 }}
                        >
                            <summary style={{ cursor: 'pointer', fontSize: FS.meta, color: T.fg2 }}>
                                {`${run.workflow_id}@${run.workflow_version} · ${fmtTime(run.created_at)} `}
                                <Pill s={run.status} />
                            </summary>
                            <TaskGraph
                                run={run}
                                openSession={openTaskSession}
                                inspectedTask={selectedTask}
                            />
                        </details>
                    ))}
                </Section>
            )}
        </div>
    );
}

function IssueChangesTab({ w, patches }) {
    const { bi, t } = useLanguage();
    return (
        <Section
            title={bi('代码变更与质量证据', 'Code changes and quality evidence')}
            count={patches.length}
        >
            {w.workspace_path && (
                <WorkspacePath path={w.workspace_path} branch={patches.at(-1)?.branch} />
            )}
            {patches.length ? (
                patches
                    .slice()
                    .reverse()
                    .map((p) => <PatchCard key={p.id} patch={p} workspacePath={w.workspace_path} />)
            ) : (
                <EmptyState>{t('noChanges')}</EmptyState>
            )}
        </Section>
    );
}

function IssueSessionsTab({ newestRuns, sessionsForIssue }) {
    const { wfs, roles, openTaskSession } = useWorkspace();
    const { bi, t } = useLanguage();
    const runById = new Map(newestRuns.map((run) => [run.id, run]));
    const taskById = new Map(
        newestRuns.flatMap((run) => (run.tasks ?? []).map((task) => [task.id, task])),
    );
    return (
        <Section title={t('conversations')} count={sessionsForIssue.length}>
            <p style={{ ...SMALL, margin: '0 0 6px' }}>
                {bi('按工作流运行和任务步骤归档', 'Grouped by workflow run and task step')}
            </p>
            {sessionsForIssue.length ? (
                <SessionRunTree
                    sessions={sessionsForIssue}
                    runById={runById}
                    taskById={taskById}
                    wfs={wfs}
                    roles={roles}
                    showTechDetails
                    onSelect={(session, task) =>
                        openTaskSession({
                            ...(task ?? {}),
                            session_id: session.id,
                            run_id: session.run_id,
                        })
                    }
                />
            ) : (
                <EmptyState>
                    {bi('暂无已关联的 Agent 会话。', 'No Agent sessions are linked yet.')}
                </EmptyState>
            )}
        </Section>
    );
}

function IssueHistoryTab({ w, tasks }) {
    const { bi, t } = useLanguage();
    const events = w.events ?? [];
    const timelineEvents = groupTimelineEvents(events);
    const audits = (w.audit ?? []).slice().reverse();
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <Section
                title={bi('活动时间线', 'Activity timeline')}
                count={timelineEvents.length}
                extra={<span style={SMALL}>{`${events.length} ${bi('个事件', 'events')}`}</span>}
            >
                <Timeline events={timelineEvents} tasks={tasks} empty={t('noHistory')} />
            </Section>
            <Section title={bi('操作审计', 'Audit trail')} count={audits.length}>
                {audits.length ? (
                    audits.map((entry) => <AuditRow key={entry.id} entry={entry} />)
                ) : (
                    <EmptyState>{bi('暂无相关审计操作。', 'No related audit actions.')}</EmptyState>
                )}
            </Section>
        </div>
    );
}

function IssueDetail() {
    const { issueDetail, setIssueDetail, setExpanded, loadPatch, setSelectedWorkItem } =
        useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();
    const [section, setSection] = useState('overview');

    const w = issueDetail;
    if (!w) {
        return (
            <Section title={t('detail')}>
                <EmptyState>{bi('正在读取工单完整记录…', 'Loading issue history…')}</EmptyState>
            </Section>
        );
    }

    const newestRuns = (w.runs ?? [])
        .slice()
        .sort((a, b) => Date.parse(b.created_at ?? 0) - Date.parse(a.created_at ?? 0));
    const tasks = w.tasks ?? [];
    const patches = w.patchsets ?? [];
    const sessionsForIssue = w.sessions ?? [];

    const refreshIssue = async () => {
        const detail = await api(`work-items/${w.id}`);
        setIssueDetail(detail);
        return detail;
    };

    const selectSection = (id) => {
        setSection(id);
        if (id !== 'changes') return;
        const newestPatch = patches.at(-1);
        if (newestPatch) {
            setExpanded((previous) => ({ ...previous, [newestPatch.id]: true }));
            loadPatch(newestPatch.id);
        }
    };

    const tabs = [
        ['overview', t('overview')],
        ['changes', bi('代码与质量', 'Code & quality')],
        ['sessions', bi('会话', 'Sessions')],
        ['history', t('history')],
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <IssueHeader
                w={w}
                onBack={() => {
                    setSelectedWorkItem(null);
                    setIssueDetail(null);
                }}
            />
            <TabBar
                tabs={tabs}
                active={section}
                onChange={selectSection}
                label={bi('工单详情分区', 'Work item detail sections')}
            />
            {section === 'overview' && (
                <IssueOverviewTab
                    w={w}
                    newestRuns={newestRuns}
                    tasks={tasks}
                    patches={patches}
                    sessionsForIssue={sessionsForIssue}
                    refreshIssue={refreshIssue}
                />
            )}
            {section === 'changes' && <IssueChangesTab w={w} patches={patches} />}
            {section === 'sessions' && (
                <IssueSessionsTab newestRuns={newestRuns} sessionsForIssue={sessionsForIssue} />
            )}
            {section === 'history' && <IssueHistoryTab w={w} tasks={tasks} />}
        </div>
    );
}

export { IssueDetail };
