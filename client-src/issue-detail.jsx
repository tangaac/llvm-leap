import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Card, EmptyState, Pill, PrimButton } from './components.jsx';
import { useLanguage } from './language.jsx';
import { T, FS, R, inputStyle, PAD, PRIORITY_META, PRIO_COLOR, KIND_LABEL } from './styles.js';
import { useHost } from './host.jsx';
import { TaskGraph } from './task-graph.jsx';
import { WorktreeChanges, WorkspacePath } from './worktree.jsx';
import { PatchCard } from './patch-review.jsx';

function IssueDetail() {
    const [checkpointNote, setCheckpointNote] = useState('');
    const {
        issueDetail,
        setIssueDetail,
        act,
        selectedTask,
        openTaskSession,
        narrow,
        setIssueSection,
        setExpanded,
        loadPatch,
        pipelineIssueDetail,
        issueWorkflowChoice,
        wfs,
        busy,
        setIssueWorkflowChoice,
        sessions,
        openSession,
        setSelectedWorkItem,
        setPipelineIssueDetail,
        issueSection,
    } = useWorkspace();
    const { t, text, fmtTime, evidenceLabel, relTime, lang } = useLanguage();
    const { api } = useHost();
    const w = issueDetail;
    if (!w)
        return (
            <Card title={t('detail')}>
                <EmptyState>{text('正在读取工单完整记录…')}</EmptyState>
            </Card>
        );
    const runs = w.runs ?? [],
        tasks = w.tasks ?? [],
        sessionsForIssue = w.sessions ?? [],
        events = w.events ?? [],
        patches = w.patchsets ?? [];
    const isMockIssue = /^\[MOCK\]/i.test(w.title ?? '');
    const displayIssueTitle =
        (w.title ?? '').replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '').trim() || w.title;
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
        const note = checkpointNote.trim() || (decision === 'failed' ? '人工否决' : '');
        act('task:' + task.id, async () => {
            await api('tasks/' + task.id + '/complete', { body: { decision, note } });
            await refreshIssue();
            setCheckpointNote('');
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
    const olderRunRows = newestRuns.slice(1).map((run) => (
        <details key={run.id} open={selectedTask?.run_id === run.id} style={{ marginTop: 8 }}>
            <summary style={{ cursor: 'pointer', fontSize: FS.meta, color: T.fg2 }}>
                {`${run.workflow_id}@${run.workflow_version} · ${fmtTime(run.created_at)} `}
                <Pill s={run.status} />
            </summary>
            <TaskGraph run={run} openSession={openTaskSession} inspectedTask={selectedTask} />
        </details>
    ));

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
    timelineEvents.sort((a, b) => Date.parse(b.occurred_at ?? 0) - Date.parse(a.occurred_at ?? 0));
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
                  ? `${{ 'llvm.issue-fix': evidenceLabel('缺陷修复流程', 'Issue fix workflow'), 'llvm.patch-review': evidenceLabel('补丁审查流程', 'Patch review workflow') }[payload.workflow_id] ?? payload.workflow_id ?? '工作流'}${payload.version ? ' · v' + payload.version : ''}`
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
        return (
            <div
                key={e.id}
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow
                        ? '16px minmax(0,1fr)'
                        : 'minmax(100px,30%) 22px minmax(0,1fr)',
                    gap: narrow ? '0 8px' : '0 4px',
                    padding: '8px 0 14px',
                }}
            >
                <div
                    style={
                        narrow
                            ? {
                                  gridColumn: 2,
                                  gridRow: 1,
                                  fontSize: 10,
                                  color: T.fg3,
                                  paddingBottom: 3,
                              }
                            : { textAlign: 'right', paddingTop: 4 }
                    }
                >
                    <b style={{ fontSize: 11 }}>{text(label)}</b>
                    <div style={small}>{fmtTime(e.occurred_at)}</div>
                </div>
                <span
                    aria-hidden={true}
                    style={{
                        gridColumn: narrow ? 1 : 2,
                        gridRow: narrow ? '1 / span 2' : 1,
                        justifySelf: 'center',
                        alignSelf: 'start',
                        marginTop: narrow ? 4 : 6,
                        width: 12,
                        height: 12,
                        borderRadius: '50%',
                        background: e.type === 'TaskTransitionGroup' ? T.accent : T.layer1,
                        border: `2px solid ${e.type === 'TaskTransitionGroup' ? T.accent : T.fg3}`,
                        zIndex: 1,
                    }}
                />
                <div
                    style={{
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
                    }}
                >
                    <div>{text(String(summary))}</div>
                    <details style={{ marginTop: 4, color: T.fg3 }}>
                        <summary style={{ cursor: 'pointer', fontSize: 10 }}>
                            {text(
                                transitions.length
                                    ? `${transitions.length} 次状态变化`
                                    : '事件详情',
                            )}
                        </summary>
                        <pre
                            style={{
                                whiteSpace: 'pre-wrap',
                                overflowWrap: 'anywhere',
                                fontSize: 10,
                                margin: '5px 0',
                            }}
                        >
                            {text(JSON.stringify(detail, null, 2))}
                        </pre>
                    </details>
                </div>
            </div>
        );
    });
    const historyTimeline = (
        <div style={{ position: 'relative' }}>
            <span
                aria-hidden={true}
                style={{
                    position: 'absolute',
                    left: narrow ? 7 : 'calc(30% + 11px)',
                    top: 12,
                    bottom: 18,
                    width: 2,
                    background: T.borderSoft,
                }}
            />
            {text(history)}
        </div>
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
              }[run.workflow_id] ?? run.workflow_id)
            : evidenceLabel('未关联工作流', 'Unlinked workflow');
        const byTask = new Map();
        rows.forEach((session) => {
            const taskKey = session.task_id ?? session.agent_role ?? 'agent';
            if (!byTask.has(taskKey)) byTask.set(taskKey, []);
            byTask.get(taskKey).push(session);
        });
        return (
            <details
                key={runId}
                open={index === 0}
                style={{
                    borderTop: `1px solid ${T.borderSoft}`,
                    padding: '8px 0 2px',
                }}
            >
                <summary style={{ cursor: 'pointer', padding: '5px 0' }}>
                    <b style={{ fontSize: FS.body }}>
                        {text(run ? `${workflowTitle} · v${run.workflow_version}` : workflowTitle)}
                    </b>
                    <span style={{ ...small, marginLeft: 8 }}>
                        {`${rows.length} ${evidenceLabel('个会话', 'sessions')}${run ? ' · ' + fmtTime(run.created_at) : ''}`}
                    </span>
                    {run && (
                        <span style={{ marginLeft: 8 }}>
                            <Pill s={run.status} />
                        </span>
                    )}
                </summary>
                {[...byTask.entries()].map(([taskId, taskSessions]) => {
                    const task = taskById.get(taskId);
                    return (
                        <section
                            key={taskId}
                            style={{
                                margin: '6px 0 8px 8px',
                                paddingLeft: 12,
                                borderLeft: `2px solid ${T.borderSoft}`,
                            }}
                        >
                            <h4 style={{ margin: '8px 0 2px', fontSize: FS.meta }}>
                                {text(
                                    task?.title ??
                                        taskSessions[0].agent_role ??
                                        evidenceLabel('Agent 步骤', 'Agent step'),
                                )}
                            </h4>
                            {taskSessions.map((session, sessionIndex) => (
                                <div
                                    key={session.id}
                                    style={{
                                        display: 'flex',
                                        alignItems: 'center',
                                        gap: '6px 10px',
                                        flexWrap: 'wrap',
                                        padding: '8px 0',
                                        borderTop: `1px solid ${T.borderSoft}`,
                                    }}
                                >
                                    <span style={{ fontSize: FS.meta, fontWeight: 600 }}>
                                        {text(
                                            session.attempt_number ||
                                                session.round ||
                                                taskSessions.length > 1
                                                ? `${evidenceLabel('尝试', 'Attempt')} #${session.attempt_number ?? session.round ?? sessionIndex + 1}`
                                                : evidenceLabel('执行会话', 'Execution session'),
                                        )}
                                    </span>
                                    <span style={{ ...small, flex: 1 }}>
                                        {fmtTime(session.started_at)}
                                    </span>
                                    <Pill s={session.status} />
                                    <details>
                                        <summary style={{ cursor: 'pointer', ...small }}>
                                            {evidenceLabel('技术信息', 'Technical details')}
                                        </summary>
                                        <div
                                            style={{
                                                ...small,
                                                overflowWrap: 'anywhere',
                                                padding: '4px 0',
                                            }}
                                        >
                                            {`${evidenceLabel('会话', 'Session')}: ${session.id} · ${evidenceLabel('步骤', 'Step')}: ${session.task_id ?? '—'} · ${evidenceLabel('运行', 'Run')}: ${session.run_id ?? '—'}`}
                                        </div>
                                    </details>
                                    <PrimButton
                                        onClick={() =>
                                            openTaskSession({
                                                ...(task ?? {}),
                                                session_id: session.id,
                                                run_id: session.run_id,
                                            })
                                        }
                                    >
                                        {t('openSession')}
                                    </PrimButton>
                                </div>
                            ))}
                        </section>
                    );
                })}
            </details>
        );
    });
    const auditRows = (w.audit ?? [])
        .slice()
        .reverse()
        .map((a) => (
            <div key={a.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: '7px 0' }}>
                <b style={{ fontSize: 11 }}>{text(a.action)}</b>
                <div style={small}>
                    {`${a.actor} · ${a.subject_type}:${a.subject_id} · ${relTime(a.created_at)}`}
                </div>
                <details>
                    <summary style={{ cursor: 'pointer', fontSize: 10, color: T.fg3 }}>
                        操作详情
                    </summary>
                    <pre
                        style={{
                            fontSize: 10,
                            color: T.fg2,
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'anywhere',
                        }}
                    >
                        {text(JSON.stringify(a.details ?? {}, null, 2))}
                    </pre>
                </details>
            </div>
        ));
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
        if (newestPatch) setExpanded((previous) => ({ ...previous, [newestPatch.id]: true }));
        if (newestPatch) loadPatch(newestPatch.id);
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
    const workflowChoice = issueWorkflowChoice || (wfs[0] ? `${wfs[0].id}@${wfs[0].version}` : '');
    const chosenWorkflow = wfs.find((flow) => `${flow.id}@${flow.version}` === workflowChoice);
    const pipelineNext = pipelineIssueDetail?.next_action;
    const pipelineNextText =
        typeof pipelineNext === 'string'
            ? pipelineNext
            : (pipelineNext?.instructions ?? pipelineNext?.reason ?? pipelineNext?.action);
    const issueContent = {
        overview: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {latestRun ? (
                    <Card title="当前进展" extra={<Pill s={latestRun.status} />}>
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
                            <span style={small}>
                                {`${finishedTasks}/${runTasks.length} 步骤完成`}
                            </span>
                            <span style={{ ...small, marginLeft: 'auto' }}>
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
                                {text(focusedTask?.title ?? actionHint)}
                            </div>
                            <div
                                style={{
                                    ...small,
                                    marginTop: 4,
                                    color: waitingTask ? T.warn : T.fg2,
                                }}
                            >
                                {text(actionHint)}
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
                                    {text(String(focusedTask.output.summary).slice(0, 360))}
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
                                    {text(String(focusedTask.error).slice(0, 360))}
                                </div>
                            )}
                        </div>
                        <div
                            style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                gap: 6,
                                marginTop: 10,
                            }}
                        >
                            {waitingTask && (
                                <textarea
                                    aria-label={text('人工检查结论备注')}
                                    placeholder={text('填写检查结论，否决时说明原因')}
                                    rows={2}
                                    value={checkpointNote}
                                    onChange={(event) => setCheckpointNote(event.target.value)}
                                    style={{ ...inputStyle, flex: '1 1 100%', resize: 'vertical' }}
                                />
                            )}
                            {waitingTask && (
                                <PrimButton
                                    variant="primary"
                                    disabled={busy != null}
                                    onClick={() => completeCheckpoint(waitingTask, 'succeeded')}
                                >
                                    检查通过并继续
                                </PrimButton>
                            )}
                            {waitingTask && (
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() => completeCheckpoint(waitingTask, 'failed')}
                                >
                                    否决此步骤
                                </PrimButton>
                            )}
                            {focusedTask?.session_id && (
                                <PrimButton onClick={() => openTaskSession(focusedTask)}>
                                    {t('openSession')}
                                </PrimButton>
                            )}
                            {latestRun.status === 'paused' && (
                                <PrimButton
                                    variant="primary"
                                    busy={busy === 'run:resume' + latestRun.id}
                                    disabled={busy != null}
                                    onClick={() => runAction(latestRun, 'resume')}
                                >
                                    恢复运行
                                </PrimButton>
                            )}
                            {['queued', 'running', 'waiting_human'].includes(latestRun.status) && (
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() => runAction(latestRun, 'pause')}
                                >
                                    {text('暂停')}
                                </PrimButton>
                            )}
                            {['queued', 'running', 'waiting_human', 'paused'].includes(
                                latestRun.status,
                            ) && (
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() => runAction(latestRun, 'cancel')}
                                >
                                    {text('取消运行')}
                                </PrimButton>
                            )}
                            {['failed', 'cancelled', 'succeeded'].includes(latestRun.status) && (
                                <PrimButton
                                    variant="primary"
                                    busy={busy === 'retry:' + latestRun.id}
                                    disabled={busy != null}
                                    onClick={() =>
                                        act('retry:' + latestRun.id, async () => {
                                            await api('runs/' + latestRun.id + '/retry', {
                                                body: {},
                                            });
                                            await refreshIssue();
                                            return {
                                                summary: '已创建新的工作流运行',
                                            };
                                        })
                                    }
                                >
                                    重试工作流
                                </PrimButton>
                            )}
                        </div>
                        <div style={{ ...small, marginTop: 9 }}>{`运行 ID：${latestRun.id}`}</div>
                    </Card>
                ) : pipelineIssueDetail ? (
                    <Card
                        title="Pipeline 当前进展"
                        extra={<Pill s={pipelineIssueDetail.stage ?? w.status} />}
                    >
                        <div style={{ fontSize: 13, fontWeight: 600 }}>
                            {text(pipelineNextText ?? '等待下一次 Pipeline 调度')}
                        </div>
                        <div style={{ ...small, marginTop: 6 }}>
                            {text(
                                pipelineIssueDetail.worktree?.branch
                                    ? `分支 ${pipelineIssueDetail.worktree.branch} · ${pipelineIssueDetail.worktree.changes?.length ?? pipelineIssueDetail.worktree.changed_files ?? 0} 个变更文件`
                                    : 'Pipeline 工单阶段与产物已同步到此详情。',
                            )}
                        </div>
                        <WorktreeChanges worktree={pipelineIssueDetail.worktree} />
                    </Card>
                ) : (
                    <Card title="开始执行">
                        {wfs.length ? (
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <span style={{ fontSize: 12, color: T.fg2 }}>选择工作流</span>
                                <select
                                    value={workflowChoice}
                                    onChange={(event) => setIssueWorkflowChoice(event.target.value)}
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
                                            return { summary: '工作流已启动' };
                                        })
                                    }
                                >
                                    启动工作流
                                </PrimButton>
                            </div>
                        ) : (
                            <EmptyState>
                                没有可用的工作流定义。请先在自动化配置中发布工作流。
                            </EmptyState>
                        )}
                    </Card>
                )}
                {pipelineIssueDetail && latestRun && (
                    <div style={{ ...small, marginTop: -4 }}>
                        {`Pipeline 阶段：${pipelineIssueDetail.stage ?? '未知'}${pipelineNextText ? ' · 下一步：' + pipelineNextText : ''}`}
                    </div>
                )}
                {latestRun && (
                    <Card title="执行流程图">
                        <TaskGraph
                            key={latestRun.id}
                            run={latestRun}
                            openSession={openTaskSession}
                            inspectedTask={selectedTask}
                        />
                    </Card>
                )}
                {olderRunRows.length > 0 && (
                    <Card title={evidenceLabel('运行历史', 'Previous runs')}>
                        {text(olderRunRows)}
                    </Card>
                )}
            </div>
        ),

        sessions: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Card title={`${t('conversations')} · ${sessionsForIssue.length}`}>
                    <p style={{ ...small, margin: '0 0 6px' }}>
                        {evidenceLabel(
                            '按工作流运行和任务步骤归档',
                            'Grouped by workflow run and task step',
                        )}
                    </p>
                    {sessionsForIssue.length ? (
                        sessionRunGroups
                    ) : (
                        <EmptyState>{text('暂无已关联的 Agent 会话。')}</EmptyState>
                    )}
                </Card>
                {pipelineIssueDetail?.role_sessions?.length > 0 && (
                    <Card title="Pipeline Agent 会话">
                        {pipelineIssueDetail.role_sessions.map((session) => (
                            <div
                                key={session.id}
                                style={{
                                    borderTop: `1px solid ${T.borderSoft}`,
                                    padding: PAD.rowSub,
                                    display: 'flex',
                                    gap: 8,
                                    alignItems: 'center',
                                    flexWrap: 'wrap',
                                }}
                            >
                                <b style={{ fontSize: 12 }}>
                                    {text(session.role ?? session.label ?? 'Agent')}
                                </b>
                                <span style={{ ...small, flex: 1 }}>
                                    {`${session.events ?? 0} ${evidenceLabel('条记录', 'events')}${session.started_at ? ' · ' + fmtTime(session.started_at) : ''}`}
                                </span>
                                <Pill s={session.status ?? 'completed'} />
                                <details>
                                    <summary style={{ cursor: 'pointer', ...small }}>
                                        {evidenceLabel('技术信息', 'Technical details')}
                                    </summary>
                                    <div style={{ ...small, overflowWrap: 'anywhere' }}>
                                        {`${evidenceLabel('会话', 'Session')}: ${session.id}`}
                                    </div>
                                </details>
                                <PrimButton
                                    onClick={() => {
                                        const row = sessions.find(
                                            (item) => item.id === session.id,
                                        ) ?? {
                                            ...session,
                                            number: pipelineIssueDetail.number ?? w.source_ref?.id,
                                            source: 'pipeline',
                                        };
                                        return openSession(row, 'issues');
                                    }}
                                >
                                    {t('openSession')}
                                </PrimButton>
                            </div>
                        ))}
                    </Card>
                )}
            </div>
        ),
        changes: (
            <Card
                title="代码变更与质量证据"
                extra={<span style={small}>{`${patches.length} 个 PatchSet`}</span>}
            >
                {w.workspace_path && (
                    <WorkspacePath path={w.workspace_path} branch={patches.at(-1)?.branch} />
                )}
                {patches.length ? (
                    patches
                        .slice()
                        .reverse()
                        .map((p) => (
                            <PatchCard key={p.id} patch={p} workspacePath={w.workspace_path} />
                        ))
                ) : (
                    <EmptyState>{t('noChanges')}</EmptyState>
                )}
            </Card>
        ),
        history: (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <Card
                    title="活动时间线"
                    extra={
                        <span style={small}>
                            {`${history.length} 条摘要 · ${events.length} 个事件`}
                        </span>
                    }
                >
                    {history.length ? historyTimeline : <EmptyState>{t('noHistory')}</EmptyState>}
                </Card>
                {pipelineIssueDetail && (
                    <Card
                        title="Pipeline 工件与原始记录"
                        extra={
                            <span style={small}>
                                {`${pipelineIssueDetail.events?.length ?? 0} 条事件`}
                            </span>
                        }
                    >
                        {pipelineIssueDetail.worktree && (
                            <div style={{ fontSize: 11, color: T.fg2, marginBottom: 8 }}>
                                {`工作树：${pipelineIssueDetail.worktree.dir ?? '—'} · 分支：${pipelineIssueDetail.worktree.branch ?? '—'} · ${pipelineIssueDetail.worktree.changed_files ?? 0} 个变更文件`}
                            </div>
                        )}
                        <details>
                            <summary style={{ cursor: 'pointer', fontSize: 12 }}>
                                Pipeline 事件详情
                            </summary>
                            {(pipelineIssueDetail.events ?? [])
                                .slice()
                                .reverse()
                                .map((ev, i) => (
                                    <details
                                        key={i}
                                        style={{
                                            borderTop: `1px solid ${T.borderSoft}`,
                                            padding: '6px 0',
                                        }}
                                    >
                                        <summary style={{ cursor: 'pointer', fontSize: 11 }}>
                                            {`${ev.type ?? ev.event ?? '事件'} · ${ev.at ?? ev.timestamp ?? ''}`}
                                        </summary>
                                        <pre
                                            style={{
                                                whiteSpace: 'pre-wrap',
                                                overflowWrap: 'anywhere',
                                                fontSize: 10,
                                                color: T.fg2,
                                            }}
                                        >
                                            {text(
                                                JSON.stringify(
                                                    ev.data ?? ev.payload ?? ev,
                                                    null,
                                                    2,
                                                ),
                                            )}
                                        </pre>
                                    </details>
                                ))}
                        </details>
                        {pipelineIssueDetail?.log && (
                            <details style={{ marginTop: 8 }}>
                                <summary style={{ cursor: 'pointer', fontSize: 12 }}>
                                    Pipeline 执行日志
                                </summary>
                                <pre
                                    style={{
                                        whiteSpace: 'pre-wrap',
                                        overflowWrap: 'anywhere',
                                        maxHeight: 500,
                                        overflow: 'auto',
                                        fontSize: 11,
                                        color: T.fg2,
                                        background: T.layer1,
                                        borderRadius: R.inner,
                                        padding: 12,
                                    }}
                                >
                                    {text(pipelineIssueDetail.log)}
                                </pre>
                            </details>
                        )}
                    </Card>
                )}
                <Card
                    title="操作审计"
                    extra={<span style={small}>{`${auditRows.length} 条记录`}</span>}
                >
                    {auditRows.length ? (
                        <details>
                            <summary style={{ cursor: 'pointer', fontSize: 12 }}>
                                展开操作记录
                            </summary>
                            {text(auditRows)}
                        </details>
                    ) : (
                        <EmptyState>{text('暂无相关审计操作。')}</EmptyState>
                    )}
                </Card>
            </div>
        ),
    };

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Card style={{ padding: '18px 18px 14px' }}>
                <div
                    style={{
                        display: 'flex',
                        gap: 10,
                        alignItems: 'flex-start',
                        flexWrap: 'wrap',
                    }}
                >
                    <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                        <h2
                            style={{
                                fontSize: 23,
                                lineHeight: 1.3,
                                margin: '0 0 8px',
                                color: T.fg,
                            }}
                        >
                            {text(displayIssueTitle)}
                        </h2>
                        <div
                            style={{
                                display: 'flex',
                                gap: 7,
                                flexWrap: 'wrap',
                                alignItems: 'center',
                            }}
                        >
                            <Pill s={w.status} />
                            <span
                                title={
                                    lang === 'zh'
                                        ? (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[1]
                                        : (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[3]
                                }
                                style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    border: `1px solid ${PRIO_COLOR[w.priority] ?? T.border}`,
                                    borderRadius: 999,
                                    padding: '3px 10px',
                                    color: PRIO_COLOR[w.priority] ?? T.fg2,
                                    fontSize: 12,
                                    fontWeight: 650,
                                }}
                            >
                                {`${w.priority} · ${lang === 'zh' ? (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[0] : (PRIORITY_META[w.priority] ?? PRIORITY_META.P2)[2]}`}
                            </span>
                            <Pill s={KIND_LABEL[w.kind] ?? w.kind} />
                            {isMockIssue && (
                                <Pill s={evidenceLabel('模拟数据', 'Mock data')} color={T.fg3} />
                            )}
                        </div>
                    </div>
                    <PrimButton
                        onClick={() => {
                            setSelectedWorkItem(null);
                            setIssueDetail(null);
                            setPipelineIssueDetail(null);
                        }}
                    >
                        {t('back')}
                    </PrimButton>
                </div>
                <div
                    style={{
                        marginTop: 8,
                        fontSize: 14,
                        lineHeight: 1.6,
                        color: T.fg2,
                        display: '-webkit-box',
                        WebkitLineClamp: 3,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        maxWidth: 760,
                    }}
                >
                    {text(
                        w.description ||
                            (lang === 'zh' ? '没有填写描述。' : 'No description was provided.'),
                    )}
                </div>
                <div
                    style={{
                        display: 'flex',
                        gap: 10,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        marginTop: 8,
                        ...small,
                    }}
                >
                    <span>{text(t('updated') + ': ' + relTime(w.updated_at))}</span>
                    {w.subsystem_tags?.length > 0 && (
                        <span style={{ display: 'inline-flex', gap: 5, flexWrap: 'wrap' }}>
                            {w.subsystem_tags.map((tag) => (
                                <span
                                    key={tag}
                                    style={{
                                        borderRadius: 999,
                                        padding: '2px 8px',
                                        background: T.layer2,
                                        color: T.fg2,
                                    }}
                                >
                                    {text(tag)}
                                </span>
                            ))}
                        </span>
                    )}
                </div>
                <details
                    style={{
                        marginTop: 8,
                        borderTop: `1px solid ${T.borderSoft}`,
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
                        {text(
                            lang === 'zh'
                                ? '创建、来源与技术信息'
                                : 'Created, source and technical details',
                        )}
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
                        <span>{`${lang === 'zh' ? '工单 ID' : 'Work item ID'}: ${w.id}`}</span>
                        <span>{`v${w.version}`}</span>
                        <span>{`${t('created')}: ${fmtTime(w.created_at)}`}</span>
                        <span>{`${t('owner')}: ${w.created_by ?? 'system'}`}</span>
                        {w.source_ref && (
                            <span>
                                {`${lang === 'zh' ? '来源' : 'Source'}: ${w.source_ref.system ?? '—'}${w.source_ref.id ? ' · ' + w.source_ref.id : ''}`}
                            </span>
                        )}
                    </div>
                </details>
            </Card>
            <div
                role="tablist"
                aria-label={lang === 'zh' ? '工单详情分区' : 'Work item detail sections'}
                style={{
                    display: 'flex',
                    flexWrap: 'wrap',
                    gap: 5,
                    borderBottom: `1px solid ${T.borderSoft}`,
                    paddingBottom: 8,
                }}
            >
                {issueSections.map(([id, label]) => (
                    <PrimButton
                        key={id}
                        role="tab"
                        aria-selected={issueSection === id}
                        variant={issueSection === id ? 'primary' : 'outline'}
                        onClick={() => selectIssueSection(id)}
                    >
                        {text(label)}
                    </PrimButton>
                ))}
            </div>
            {text(issueContent[issueSection] ?? issueContent.overview)}
        </div>
    );
}

export { IssueDetail };
