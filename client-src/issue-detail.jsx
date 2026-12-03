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
import { T } from './styles.js';
import { useHost } from './host.jsx';
import { patchForRun, RunBrief, RunDetails } from './runs.jsx';
import { CheckpointActions } from './checkpoint.jsx';
import { PatchCard } from './patch-review.jsx';
import { SessionRunTree } from './sessions.jsx';
import { isMockTitle, stripMockPrefix, groupTimelineEvents } from './format.js';

function IssueHeader({ w, onBack, backLabel, onRefresh }) {
    const { bi, t, fmtTime, relTime, kindLabel } = useLanguage();
    const isMock = isMockTitle(w.title);
    const title = stripMockPrefix(w.title);
    return (
        <section className="laep-sheet laep-issue-header">
            <button
                className="laep-plain-button laep-issue-back"
                type="button"
                data-detail-back
                onClick={onBack}
            >
                ‹ {backLabel}
            </button>

            <div className="flex gap-2.5 items-start flex-wrap">
                <div className="flex-[1_1_360px] min-w-0">
                    <h1 className="laep-issue-title">{title}</h1>
                    <div className="flex gap-[7px] flex-wrap items-center">
                        <Pill s={w.status} />
                        <PriorityChip priority={w.priority} size="md" />
                        <Pill s={kindLabel(w.kind)} color={T.fg3} />
                        {isMock && <Pill s={bi('模拟数据', 'Mock data')} color={T.fg3} />}
                    </div>
                </div>
                <PrimButton variant="text" onClick={onRefresh}>{bi('刷新详情', 'Refresh details')}</PrimButton>
            </div>
            {w.description && (
                <details className="laep-disclosure">
                    <summary>{bi('问题描述', 'Description')}</summary>

                    <div className="mt-2 text-body text-muted whitespace-pre-wrap [overflow-wrap:anywhere] max-w-[760px]">
                        {w.description}
                    </div>
                </details>
            )}

            <div className="flex gap-2.5 items-center flex-wrap mt-2 text-meta text-caption">
                <span>{`${t('updated')}: ${relTime(w.updated_at)}`}</span>
                {w.subsystem_tags?.length > 0 && (
                    <span className="inline-flex gap-[5px] flex-wrap">
                        {w.subsystem_tags.map((tag) => (
                            <TagChip key={tag} tag={tag} />
                        ))}
                    </span>
                )}
            </div>

            <details className="mt-2.5 border-t border-line pt-1 text-caption">
                <summary className="cursor-pointer text-[11px] min-h-[34px] flex items-center">
                    {bi('创建、来源与技术信息', 'Created, source and technical details')}
                </summary>

                <div className="flex gap-3 flex-wrap text-[11px] pb-1.5">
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
    const { allWfs, busy, act, openRun } = useWorkspace();
    const { bi } = useLanguage();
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
        </div>
    );
}

function IssueChangesTab({ w, patches, selectedPatch, checkpoint, gate, onSelectPatch, onDone }) {
    const { bi, t } = useLanguage();
    return (
        <section className="laep-sheet">
            {(patches.length > 1 || (!selectedPatch && patches.length > 0)) && (
                <label className="flex gap-2 items-center flex-wrap mb-3">
                    {bi('补丁版本', 'Patch version')}
                    <select
                        className="laep-select"
                        value={selectedPatch?.id ?? ''}
                        onChange={(event) => onSelectPatch(event.target.value)}
                    >
                        {!selectedPatch && (
                            <option value="">{bi('选择补丁', 'Select a patch')}</option>
                        )}
                        {patches.toReversed().map((patch) => (
                            <option key={patch.id} value={patch.id}>
                                {[`#${patch.sequence}`, patch.head_commit_sha?.slice(0, 8)]
                                    .filter(Boolean)
                                    .join(' · ')}
                                {patch.id !== patches.at(-1)?.id && ` · ${bi('历史版本', 'Previous version')}`}
                            </option>
                        ))}
                    </select>
                </label>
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
                    inlineReview
                    checkpointActions={
                        checkpoint ? (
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
                                        <CheckpointActions
                                            task={checkpoint}
                                            canPass={false}
                                            onDone={onDone}
                                        />
                                    </details>
                                )}
                            </div>
                        ) : null
                    }
                />
            )}
            {!selectedPatch && (
                <EmptyState>
                    {patches.length
                        ? bi('此运行没有关联补丁。', 'This run has no linked patch.')
                        : t('noChanges')}
                </EmptyState>
            )}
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
                <p className="text-meta text-caption mb-2">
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
                        <span className="text-meta text-caption">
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
                        <EmptyState>
                            {bi('暂无相关审计操作。', 'No related audit actions.')}
                        </EmptyState>
                    )}
                </Section>
            </section>
        </div>
    );
}

function IssueRunTab({ runs, activeRun, onSelect, onPatch, refreshIssue, patch, patchReady }) {
    const { bi, fmtTime } = useLanguage();
    const { runTasks, loadRun, reloadRun } = useWorkspace();
    const id = activeRun?.id;
    const updatedAt = activeRun?.updated_at;
    const cachedRun = id ? runTasks[id] : null;
    useEffect(() => {
        if (id) loadRun(id, { force: Boolean(cachedRun && cachedRun.updated_at !== updatedAt) });
    }, [id, updatedAt, loadRun]);

    if (!activeRun) return <EmptyState>{bi('暂无运行。', 'No runs yet.')}</EmptyState>;
    return (
        <div className="laep-detail-stack">
            {runs.length > 1 && (
                <label className="flex gap-2 items-center flex-wrap">
                    {bi('选择运行', 'Select run')}
                    <select
                        className="laep-select"
                        value={id}
                        onChange={(event) => onSelect(event.target.value)}
                    >
                        {runs.map((run) => (
                            <option key={run.id} value={run.id}>
                                {run.workflow_id} · {fmtTime(run.created_at)}
                            </option>
                        ))}
                    </select>
                </label>
            )}
            <RunDetails
                key={id}
                run={cachedRun && cachedRun.updated_at === updatedAt ? cachedRun : activeRun}
                patch={patch}
                patchReady={patchReady}
                onPatch={onPatch}
                reload={async () => {
                    await Promise.all([refreshIssue(), reloadRun(id)]);
                }}
            />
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
        closeWorkItem,
        openWorkItem,
        reloadRun,
        reloadPatch,
        act,
        view,
    } = useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();
    const section = issueTarget?.section ?? 'overview';
    const preferredPatch = issueTarget?.patchId;
    const runId = issueTarget?.runId;
    const go = (next, patchId = null, nextRunId = runId) =>
        openWorkItem(selectedWorkItem, next, patchId, nextRunId);
    const backLabel =
        {
            issues: bi('返回工单队列', 'Back to work items'),
            runs: bi('返回运行队列', 'Back to runs'),
            review: bi('返回待审查队列', 'Back to review queue'),
            dash: bi('返回待办', 'Back to inbox'),
            automations: bi('返回自动化', 'Back to automations'),
        }[view] ?? bi('返回列表', 'Back to list');

    const runs = (w?.runs ?? []).toSorted((a, b) => b.created_at.localeCompare(a.created_at));
    const latestRun = runs[0];
    const patches = w?.patchsets ?? [];
    const activePatch = patchForRun(patches, latestRun);
    const targetRun = runs.find((run) => run.id === runId);
    const selectedRun = targetRun ?? latestRun;
    const selectedRunPatch = patchForRun(patches, selectedRun);
    const selectedPatch = preferredPatch
        ? patches.find((patch) => patch.id === preferredPatch)
        : (selectedRunPatch ?? (!runId ? patches.at(-1) : null));
    const patchRun =
        runs.find((run) => run.id === selectedPatch?.run_id) ??
        runs.find((run) => run.patchset_id === selectedPatch?.id && selectedPatch);
    const checkpoint =
        patchRun?.status === 'waiting_human' &&
        patchRun.tasks?.find(
            (task) =>
                task.task_type === 'human_checkpoint' &&
                task.status === 'waiting_human' &&
                (task.patchset_id ?? patchForRun(patches, patchRun)?.id) === selectedPatch?.id,
        );
    const detailPatchId =
        section === 'changes'
            ? selectedPatch?.id
            : section === 'runs' && selectedRun?.status === 'waiting_human'
              ? selectedRunPatch?.id
              : section === 'overview' && latestRun?.status === 'waiting_human'
                ? activePatch?.id
                : null;
    useEffect(() => {
        if (detailPatchId) loadPatch(detailPatchId);
    }, [detailPatchId, loadPatch]);

    if (!w || w.id !== selectedWorkItem)
        return (
            <section className="laep-sheet">
                <button
                    className="laep-plain-button laep-issue-back"
                    type="button"
                    data-detail-back
                    onClick={closeWorkItem}
                >
                    ‹ {backLabel}
                </button>
                <EmptyState>
                    {issueLoading || !issueError
                        ? bi('正在读取工单…', 'Loading work item…')
                        : bi('工单加载失败。', 'The work item could not be loaded.')}
                </EmptyState>
                {issueError && (
                    <PrimButton
                        onClick={() =>
                            openWorkItem(selectedWorkItem, section, preferredPatch, runId, {
                                reload: true,
                            })
                        }
                    >
                        {bi('重试加载', 'Try loading again')}
                    </PrimButton>
                )}
            </section>
        );

    const refreshIssue = async () => {
        const detail = await api(`work-items/${w.id}`);
        setIssueDetail((current) => (current?.id === detail.id ? detail : current));
        return detail;
    };
    const openPatch = (id, fromRun = selectedRun) =>
        go('changes', id || patchForRun(patches, fromRun)?.id, fromRun?.id);
    const tabs = [
        ['overview', bi('进展', 'Progress')],
        ['runs', bi('运行', 'Runs')],
        ['changes', bi('补丁与审查', 'Patch & review')],
        ['sessions', bi('会话', 'Sessions')],
        ['history', t('history')],
    ];

    return (
        <div className="flex flex-col gap-3">
            <IssueHeader w={w} onBack={closeWorkItem} backLabel={backLabel}
                onRefresh={() => act('work-item:refresh', async () => {
                    await Promise.all([
                        refreshIssue(),
                        detailPatchId && reloadPatch(detailPatchId),
                        section === 'runs' && selectedRun && reloadRun(selectedRun.id),
                    ]);
                    return { summary: bi('已刷新工单详情', 'Work item details refreshed') };
                })} />
            <TabBar
                tabs={tabs}
                active={section}
                onChange={(next) => go(next, preferredPatch)}
                label={bi('工单详情分区', 'Work item detail sections')}
            />
            {section === 'overview' && (
                <IssueOverviewTab
                    w={w}
                    newestRuns={runs}
                    refreshIssue={refreshIssue}
                    activePatch={activePatch}
                    onPatch={(id) => openPatch(id, latestRun)}
                    patchReady={patchDetails[activePatch?.id]?.gate?.ready}
                />
            )}
            {section === 'runs' && (
                <IssueRunTab
                    runs={runs}
                    activeRun={selectedRun}
                    onSelect={(id) => go('runs', null, id)}
                    onPatch={openPatch}
                    refreshIssue={refreshIssue}
                    patch={selectedRunPatch}
                    patchReady={patchDetails[selectedRunPatch?.id]?.gate?.ready}
                />
            )}
            {section === 'changes' && (
                <IssueChangesTab
                    w={w}
                    patches={patches}
                    selectedPatch={selectedPatch}
                    checkpoint={checkpoint}
                    gate={patchDetails[selectedPatch?.id]?.gate}
                    onSelectPatch={(id) =>
                        go('changes', id, patches.find((p) => p.id === id)?.run_id ?? null)
                    }
                    onDone={async () => {
                        await refreshIssue();
                        if (patchRun?.id) await reloadRun(patchRun.id);
                    }}
                />
            )}
            {section === 'sessions' && (
                <IssueSessionsTab newestRuns={runs} sessionsForIssue={w.sessions ?? []} />
            )}
            {section === 'history' && <IssueHistoryTab w={w} tasks={w.tasks ?? []} />}
        </div>
    );
}

export { IssueDetail };
