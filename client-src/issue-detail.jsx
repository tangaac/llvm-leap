import React, { useEffect, useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import {
    EmptyState,
    Pill,
    PriorityChip,
    TagChip,
    TabBar,
    PrimButton,
    Section,
    Timeline,
    AuditRow,
    WorkspacePath,
} from './components.jsx';
import { useLanguage } from './language.jsx';
import { T, TYPO } from './styles.js';
import { useHost } from './host.jsx';
import { TaskGraph } from './task-graph.jsx';
import { patchForRun, RunBrief } from './runs.jsx';
import { CheckpointActions } from './checkpoint.jsx';
import { PatchCard } from './patch-review.jsx';
import { SessionRunTree } from './sessions.jsx';
import { isMockTitle, stripMockPrefix, groupTimelineEvents } from './format.js';

function IssueHeader({ w, onBack }) {
    const { bi, t, fmtTime, relTime, kindLabel } = useLanguage();
    const isMock = isMockTitle(w.title);
    const title = stripMockPrefix(w.title);
    return (
        <section className="laep-sheet laep-issue-header">
            <button className="laep-plain-button laep-issue-back" type="button" onClick={onBack}>
                ‹ {bi('工单列表', 'Work items')}
            </button>
            <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 360px', minWidth: 0 }}>
                    <h1 className="laep-issue-title">{title}</h1>
                    <div
                        style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}
                    >
                        <Pill s={w.status} />
                        <PriorityChip priority={w.priority} size="md" />
                        <Pill s={kindLabel(w.kind)} color={T.fg3} />
                        {isMock && <Pill s={bi('模拟数据', 'Mock data')} color={T.fg3} />}
                    </div>
                </div>
            </div>
            {w.description && (
                <details className="laep-disclosure">
                    <summary>{bi('问题描述', 'Description')}</summary>
                    <div
                        style={{
                            marginTop: 8,
                            ...TYPO.body,
                            color: T.fg2,
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'anywhere',
                            maxWidth: 760,
                        }}
                    >
                        {w.description}
                    </div>
                </details>
            )}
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
        </section>
    );
}

function IssueOverviewTab({ w, newestRuns, refreshIssue, onPatch, activePatch, patchReady }) {
    const { allWfs, busy, act, openRun, openTaskSession, selectedTask } = useWorkspace();
    const { bi, fmtTime } = useLanguage();
    const { api } = useHost();
    const [choice, setChoice] = useState('');
    const latest = newestRuns[0];
    const compatible = allWfs.filter(
        (flow) =>
            (!w.pack_id || flow.pack_id === w.pack_id) &&
            (!flow.input_kinds?.length || flow.input_kinds.includes(w.kind)),
    );
    const chosen =
        compatible.find((flow) => `${flow.id}@${flow.version}` === choice) ?? compatible[0];

    return (
        <div className="laep-detail-stack">
            <section className="laep-sheet">
                <div className="laep-sheet-header">
                    <h2>
                        {latest
                            ? bi('当前进展', 'Current progress')
                            : bi('启动工作流', 'Start a workflow')}
                    </h2>
                    {latest && <Pill s={latest.status} />}
                </div>
                {latest ? (
                    <>
                        <span className="laep-record-meta">
                            {latest.workflow_id}@{latest.workflow_version}
                        </span>
                        <RunBrief
                            run={latest}
                            onDone={refreshIssue}
                            onPatch={onPatch}
                            patchReady={patchReady}
                            expandedControls
                        />
                        <div className="laep-run-actions">
                            <PrimButton variant="text" onClick={() => openRun(latest.id)}>
                                {bi('打开运行详情', 'Open run details')}
                            </PrimButton>
                            {activePatch && (
                                <PrimButton variant="text" onClick={() => onPatch(activePatch.id)}>
                                    {bi('查看补丁', 'Open patch')}
                                </PrimButton>
                            )}
                        </div>
                        <details
                            className="laep-disclosure"
                            open={selectedTask?.run_id === latest.id || undefined}
                        >
                            <summary>
                                {bi('任务依赖与证据', 'Task dependencies & evidence')}
                            </summary>
                            <TaskGraph
                                key={latest.id}
                                run={latest}
                                openSession={openTaskSession}
                                inspectedTask={selectedTask}
                            />
                        </details>
                    </>
                ) : chosen ? (
                    <div className="laep-run-actions">
                        <select
                            className="laep-select"
                            aria-label={bi('选择工作流', 'Select workflow')}
                            value={`${chosen.id}@${chosen.version}`}
                            onChange={(event) => setChoice(event.target.value)}
                        >
                            {compatible.map((flow) => (
                                <option
                                    key={`${flow.id}@${flow.version}`}
                                    value={`${flow.id}@${flow.version}`}
                                >
                                    {flow.name} (v{flow.version})
                                </option>
                            ))}
                        </select>
                        <PrimButton
                            variant="primary"
                            disabled={busy != null}
                            onClick={() =>
                                act('run:start:' + w.id, async () => {
                                    await api('runs', {
                                        body: {
                                            work_item_id: w.id,
                                            workflow_id: chosen.id,
                                            workflow_version: chosen.version,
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
                            '没有适用于此工单的工作流。',
                            'No workflow is available for this work item.',
                        )}
                    </EmptyState>
                )}
            </section>
            {newestRuns.length > 1 && (
                <section className="laep-sheet">
                    <details className="laep-disclosure">
                        <summary>
                            {bi('历史运行', 'Previous runs')} ({newestRuns.length - 1})
                        </summary>
                        {newestRuns.slice(1).map((run) => (
                            <button
                                type="button"
                                key={run.id}
                                className="laep-record"
                                onClick={() => openRun(run.id)}
                            >
                                <span className="laep-record-copy">
                                    <span>
                                        {run.workflow_id}@{run.workflow_version}
                                    </span>
                                    <span className="laep-record-meta">
                                        {fmtTime(run.created_at)}
                                    </span>
                                </span>
                                <Pill s={run.status} />
                            </button>
                        ))}
                    </details>
                </section>
            )}
        </div>
    );
}

function IssueChangesTab({ w, patches, selectedPatch, checkpoint, gate, onReturn, onDone }) {
    const { bi, t } = useLanguage();
    return (
        <section className="laep-sheet">
            {onReturn && (
                <PrimButton variant="text" onClick={onReturn}>
                    ‹ {bi('返回运行', 'Back to run')}
                </PrimButton>
            )}
            {w.workspace_path && (
                <WorkspacePath path={w.workspace_path} branch={selectedPatch?.branch} />
            )}
            {selectedPatch && (
                <PatchCard
                    key={selectedPatch.id}
                    patch={selectedPatch}
                    workspacePath={w.workspace_path}
                    selected
                />
            )}
            {checkpoint && (
                <div className="laep-run-next" data-status="waiting_human">
                    <strong>{bi('维护者检查点', 'Maintainer checkpoint')}</strong>
                    <p className="laep-checkpoint-hint laep-muted">
                        {gate?.ready
                            ? bi(
                                  '质量门已通过，可以完成此检查点。',
                                  'The gate passed. You can complete this checkpoint.',
                              )
                            : bi(
                                  '补丁通过上方质量门后，即可在此完成检查点。',
                                  'Complete this checkpoint here once the patch passes the gate above.',
                              )}
                    </p>
                    {gate?.ready ? (
                        <CheckpointActions task={checkpoint} onDone={onDone} />
                    ) : (
                        <details className="laep-disclosure">
                            <summary>{bi('否决检查点', 'Reject checkpoint')}</summary>
                            <CheckpointActions task={checkpoint} canPass={false} onDone={onDone} />
                        </details>
                    )}
                </div>
            )}
            {patches.length > (selectedPatch ? 1 : 0) && (
                <details className="laep-disclosure">
                    <summary>
                        {bi('其他补丁', 'Other patches')} (
                        {patches.length - (selectedPatch ? 1 : 0)})
                    </summary>
                    {patches
                        .filter((patch) => patch.id !== selectedPatch?.id)
                        .slice()
                        .reverse()
                        .map((p) => (
                            <PatchCard key={p.id} patch={p} workspacePath={w.workspace_path} />
                        ))}
                </details>
            )}
            {!patches.length && <EmptyState>{t('noChanges')}</EmptyState>}
        </section>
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
        <section className="laep-sheet">
            <Section title={t('conversations')} count={sessionsForIssue.length}>
                <p style={{ ...TYPO.meta, color: T.fg3, margin: '0 0 8px' }}>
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
        </section>
    );
}

function IssueHistoryTab({ w, tasks }) {
    const { bi, t } = useLanguage();
    const events = w.events ?? [];
    const timelineEvents = groupTimelineEvents(events);
    const audits = (w.audit ?? []).slice().reverse();
    return (
        <div className="laep-detail-stack">
            <section className="laep-sheet">
                <Section
                    title={bi('活动时间线', 'Activity timeline')}
                    count={timelineEvents.length}
                    extra={
                        <span style={{ ...TYPO.meta, color: T.fg3 }}>
                            {`${events.length} ${bi('个事件', 'events')}`}
                        </span>
                    }
                >
                    <Timeline events={timelineEvents} tasks={tasks} empty={t('noHistory')} />
                </Section>
            </section>
            <section className="laep-sheet">
                <Section title={bi('操作审计', 'Audit trail')} count={audits.length}>
                    {audits.length ? (
                        audits.map((entry) => <AuditRow key={entry.id} entry={entry} />)
                    ) : (
                        <EmptyState>{bi('暂无相关审计操作。', 'No related audit actions.')}</EmptyState>
                    )}
                </Section>
            </section>
        </div>
    );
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
        setSelectedWorkItem,
        openWorkItem,
        openRun,
        reloadRun,
    } = useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();
    const [section, setSection] = useState(issueTarget?.section ?? 'overview');
    const [preferredPatch, setPreferredPatch] = useState(issueTarget?.patchId ?? null);

    useEffect(() => {
        setSection(issueTarget?.section ?? 'overview');
        setPreferredPatch(issueTarget?.patchId ?? null);
    }, [issueTarget]);

    const latestRun = w?.runs?.at(-1);
    const patchesForItem = w?.patchsets ?? [];
    const activePatch = patchForRun(patchesForItem, latestRun);
    const targetRun = w?.runs?.find((run) => run.id === issueTarget?.runId);
    const selectedPatch =
        section === 'changes'
            ? (patchesForItem.find((patch) => patch.id === preferredPatch) ??
              (issueTarget?.runId ? patchForRun(patchesForItem, targetRun) : patchesForItem.at(-1)))
            : null;
    const autoPatchId = selectedPatch?.id;
    const patchRun = targetRun ?? latestRun;
    const pinnedPatch = patchForRun(patchesForItem, patchRun);
    const checkpoint =
        patchRun?.status === 'waiting_human' &&
        patchRun.tasks?.find(
            (task) =>
                task.task_type === 'human_checkpoint' &&
                task.status === 'waiting_human' &&
                pinnedPatch?.id === selectedPatch?.id &&
                (!task.patchset_id || task.patchset_id === selectedPatch?.id),
        );
    const gatePatchId = latestRun?.status === 'waiting_human' ? activePatch?.id : null;

    useEffect(() => {
        if (!autoPatchId) return;
        loadPatch(autoPatchId);
    }, [autoPatchId, loadPatch]);

    useEffect(() => {
        if (gatePatchId) loadPatch(gatePatchId);
    }, [gatePatchId, loadPatch]);

    if (!w || w.id !== selectedWorkItem) {
        return (
            <section className="laep-sheet">
                <PrimButton variant="text" onClick={() => setSelectedWorkItem(null)}>
                    ‹ {bi('工单列表', 'Work items')}
                </PrimButton>
                <EmptyState>
                    {issueLoading || !issueError
                        ? bi('正在读取工单…', 'Loading work item…')
                        : bi('工单加载失败。', 'The work item could not be loaded.')}
                </EmptyState>
                {issueError && (
                    <PrimButton
                        onClick={() =>
                            openWorkItem(
                                selectedWorkItem,
                                section,
                                preferredPatch,
                                issueTarget?.runId,
                            )
                        }
                    >
                        {bi('重试加载', 'Try loading again')}
                    </PrimButton>
                )}
            </section>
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
        setIssueDetail((current) => (current?.id === detail.id ? detail : current));
        return detail;
    };

    const completeCheckpoint = async () => {
        await refreshIssue();
        if (patchRun?.id) await reloadRun(patchRun.id);
        setSection('overview');
    };

    const openPatch = (id) => {
        setPreferredPatch(id || activePatch?.id || null);
        setSection('changes');
    };

    const tabs = [
        ['overview', bi('进展', 'Progress')],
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
                onChange={setSection}
                label={bi('工单详情分区', 'Work item detail sections')}
            />
            {section === 'overview' && (
                <IssueOverviewTab
                    w={w}
                    newestRuns={newestRuns}
                    refreshIssue={refreshIssue}
                    onPatch={openPatch}
                    activePatch={activePatch}
                    patchReady={activePatch && patchDetails[activePatch.id]?.gate?.ready}
                />
            )}
            {section === 'changes' && (
                <IssueChangesTab
                    w={w}
                    patches={patches}
                    selectedPatch={selectedPatch}
                    checkpoint={checkpoint}
                    gate={selectedPatch && patchDetails[selectedPatch.id]?.gate}
                    onDone={completeCheckpoint}
                    onReturn={issueTarget?.runId ? () => openRun(issueTarget.runId) : null}
                />
            )}
            {section === 'sessions' && (
                <IssueSessionsTab newestRuns={newestRuns} sessionsForIssue={sessionsForIssue} />
            )}
            {section === 'history' && <IssueHistoryTab w={w} tasks={tasks} />}
        </div>
    );
}

export { IssueDetail };
