import React, { useEffect, useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import {
    EmptyState,
    Evidence,
    Pill,
    PrimButton,
    Skeleton,
    Timeline,
    UsageMeter,
} from './components.jsx';
import { useLanguage } from './language.jsx';
import { TaskGraph } from './task-graph.jsx';
import { CheckpointActions, RunActionBar } from './checkpoint.jsx';
import { elapsedOf, formatElapsed, stripMockPrefix, sumTasksUsage } from './format.js';

const STATUS_FILTERS = [
    ['all', ['全部状态', 'All statuses'], null],
    ['review', ['待审批', 'Needs decision'], ['waiting_human']],
    ['attention', ['待排查', 'Needs attention'], ['failed', 'paused']],
    ['active', ['进行中', 'In progress'], ['queued', 'running']],
    ['finished', ['已结束', 'Finished'], ['succeeded', 'cancelled']],
];

const DONE = ['succeeded', 'skipped'];

// Mirrors the platform's run-local patch lookup, including historical runs
// that predate run.patchset_id.
function patchForRun(patches, run) {
    if (!run) return null;
    if (run.patchset_id) return patches.find((patch) => patch.id === run.patchset_id) ?? null;
    const matches = patches.filter((patch) => patch.run_id === run.id);
    return matches.length === 1 ? matches[0] : null;
}

function nextTask(tasks) {
    for (const status of ['waiting_human', 'running', 'failed', 'ready', 'pending']) {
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
    const terminal = ['succeeded', 'cancelled'].includes(run.status);
    const waiting = run.status === 'waiting_human' && task?.status === 'waiting_human';
    const governed =
        run.governance?.enforce_runner_completion ??
        ['llvm.issue-fix', 'repo.issue-fix'].includes(run.workflow_id);
    const needsPatch = waiting && task.task_type === 'human_checkpoint' && governed;
    const canDecide = waiting && (!governed || task.task_type === 'human_checkpoint');

    const text = {
        paused: bi('恢复运行后可继续推进步骤。', 'Resume this run to continue its steps.'),
        queued: bi(
            '在 DSH 会话中调用 laep_run_next_task 推进此运行。',
            'Use laep_run_next_task in a DSH session to advance this run.',
        ),
        running:
            task?.status === 'running'
                ? bi('Agent 正在执行当前步骤。', 'An Agent is working on this step.')
                : bi('在 DSH 会话中推进下一步。', 'Advance the next step from a DSH session.'),
        waiting_human: needsPatch
            ? patchReady === true
                ? bi(
                      '补丁已通过质量门，可以完成人工检查点。',
                      'The patch passed its gate. You can complete the checkpoint.',
                  )
                : bi(
                      '检查此运行的验证结果与评审，再完成维护者审批。',
                      'Review this run’s checks and findings before completing maintainer approval.',
                  )
            : canDecide
              ? bi('记录检查结论后即可继续。', 'Record the checkpoint decision to continue.')
              : bi('查看阻塞原因后重试运行。', 'Inspect the blocker before retrying.'),
        failed: bi(
            '查看失败步骤的证据，确认原因后重试。',
            'Inspect the failing step before retrying.',
        ),
        succeeded: bi('所有必要步骤已结束。', 'All required steps are complete.'),
        cancelled: bi('此运行已取消。', 'This run was cancelled.'),
    }[run.status];

    return (
        <div className="laep-run-brief">
            {tasks.length > 0 && (
                <label className="laep-progress">
                    <span>
                        {bi(
                            `已完成 ${completed} / ${tasks.length} 步`,
                            `${completed} / ${tasks.length} steps complete`,
                        )}
                    </span>
                    <span
                        className="laep-progress-track"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={tasks.length}
                        aria-valuenow={completed}
                    >
                        <span
                            className="laep-progress-fill"
                            data-status={run.status}
                            style={{
                                width: `${Math.round((completed / Math.max(1, tasks.length)) * 100)}%`,
                            }}
                        />
                    </span>
                </label>
            )}
            <div className="laep-run-next" data-status={run.status}>
                <div>
                    <strong>{(!terminal && task?.title) || bi('运行进展', 'Run progress')}</strong>
                    {text && <div className="laep-muted">{text}</div>}
                    {!terminal && (task?.error || task?.output?.summary) && (
                        <div className="laep-run-output">{task.error || task.output.summary}</div>
                    )}
                </div>
                <div className="laep-run-actions">
                    {needsPatch && patchReady !== true && onPatch && (
                        <PrimButton variant="primary" onClick={() => onPatch(task.patchset_id)}>
                            {bi('查看补丁与审批', 'Open patch and approval')}
                        </PrimButton>
                    )}
                    {canDecide && (!needsPatch || patchReady === true) && (
                        <CheckpointActions task={task} onDone={onDone} />
                    )}
                    {onEvidence && !terminal && task && (
                        <PrimButton variant="text" onClick={onEvidence}>
                            {bi('查看步骤证据', 'Inspect step evidence')}
                        </PrimButton>
                    )}
                    <RunActionBar run={run} onDone={onDone} mode="primary" emphasizePrimary />
                    {expandedControls && run.status !== 'failed' && (
                        <details className="laep-disclosure laep-inline-actions">
                            <summary>{bi('运行操作', 'Run actions')}</summary>
                            <div className="laep-run-actions">
                                <RunActionBar run={run} onDone={onDone} mode="secondary" />
                            </div>
                        </details>
                    )}
                </div>
            </div>
        </div>
    );
}

function RunDetails({ run, detail, reload, isLoading, failed }) {
    const { itemTitle, openWorkItem, openTaskSession, cc, loadPatch, patchDetails } =
        useWorkspace();
    const { bi, t, fmtTime } = useLanguage();
    const [tab, setTab] = useState('steps');
    const data = detail ?? run;
    const tasks = data.tasks ?? [];
    const latest = patchForRun(cc?.patchsets ?? [], data);
    const checkpoint = tasks.find(
        (task) => task.status === 'waiting_human' && task.task_type === 'human_checkpoint',
    );
    const gateId = checkpoint && (checkpoint.patchset_id || latest?.id);
    useEffect(() => {
        if (gateId) loadPatch(gateId);
    }, [gateId, loadPatch]);
    const openPatch = (patchId) =>
        openWorkItem(data.work_item_id, 'changes', patchId || latest?.id, data.id);

    return (
        <section className="laep-sheet laep-run-detail">
            <div className="laep-sheet-header">
                <span className="laep-record-meta">
                    {data.workflow_id}@{data.workflow_version}
                </span>
                <Pill s={data.status} />
            </div>
            <h2 className="laep-run-title">{stripMockPrefix(itemTitle(data.work_item_id))}</h2>
            <div className="laep-record-meta">
                {fmtTime(data.created_at)}
                {elapsedOf(data) != null && ` · ${formatElapsed(elapsedOf(data))}`}
            </div>
            <RunBrief
                run={data}
                onDone={reload}
                onPatch={openPatch}
                patchReady={gateId && patchDetails[gateId]?.gate?.ready}
                onEvidence={() => setTab('evidence')}
            />
            <div className="laep-run-actions laep-run-menu">
                <PrimButton variant="text" onClick={() => openWorkItem(data.work_item_id)}>
                    {bi('打开工单', 'Open work item')}
                </PrimButton>
                {latest && (!checkpoint || patchDetails[gateId]?.gate?.ready) && (
                    <PrimButton variant="text" onClick={() => openPatch(latest.id)}>
                        {bi('查看补丁', 'Open patch')}
                    </PrimButton>
                )}
                {data.status !== 'failed' && (
                    <details className="laep-disclosure">
                        <summary>{bi('运行操作', 'Run actions')}</summary>
                        <div className="laep-run-actions">
                            <RunActionBar run={data} onDone={reload} mode="secondary" />
                        </div>
                    </details>
                )}
            </div>
            <div className="laep-segments" role="group" aria-label={bi('运行详情', 'Run detail')}>
                {[
                    ['steps', bi('步骤', 'Steps')],
                    ['evidence', bi('任务证据', 'Task evidence')],
                    ['history', bi('运行记录', 'History')],
                ].map(([id, label]) => (
                    <button
                        key={id}
                        type="button"
                        aria-pressed={tab === id}
                        onClick={() => setTab(id)}
                    >
                        {label}
                    </button>
                ))}
            </div>
            {isLoading && !detail && (tab !== 'steps' || !tasks.length) && (
                <Skeleton rows={3} height={15} />
            )}
            {failed && !detail && (
                <div className="laep-fetch-error">
                    {bi('运行详情加载失败', 'Run details could not be loaded')}
                    <PrimButton variant="text" onClick={reload}>
                        {bi('重新加载', 'Reload')}
                    </PrimButton>
                </div>
            )}
            {tab === 'steps' &&
                tasks.map((task) => (
                    <div className="laep-record" key={task.id}>
                        <span className="laep-record-copy">{task.title}</span>
                        <Pill s={task.status} />
                    </div>
                ))}
            {tab === 'evidence' && detail && (
                <>
                    <UsageMeter usage={sumTasksUsage(tasks)} />
                    <TaskGraph run={detail} openSession={openTaskSession} />
                    <Evidence
                        label={bi('固定版本执行契约', 'Pinned execution contract')}
                        value={detail.execution_contract ?? detail.definition}
                    />
                </>
            )}
            {tab === 'history' && detail && (
                <Timeline events={detail.events ?? []} tasks={tasks} empty={t('noHistory')} />
            )}
        </section>
    );
}

function Runs() {
    const { runs, runTasks, itemTitle, focusRun, setFocusRun, loadRun, reloadRun } = useWorkspace();
    const { bi, relTime } = useLanguage();
    const [status, setStatus] = useState('all');
    const [load, setLoad] = useState(null);
    const allowed = STATUS_FILTERS.find(([id]) => id === status)?.[2];
    const visible = runs.filter((run) => !allowed || allowed.includes(run.status));
    const activeId =
        (status === 'all' && focusRun) ||
        visible.find((run) => run.id === focusRun)?.id ||
        visible[0]?.id;
    const selected = activeId ? runTasks[activeId] : null;
    const active = visible.find((run) => run.id === activeId) ?? selected;
    const updateTime = active?.updated_at;
    const isStale = Boolean(selected && updateTime && selected.updated_at !== updateTime);

    useEffect(() => {
        if (!activeId) return undefined;
        let ignore = false;
        setLoad(null);
        loadRun(activeId, { force: isStale }).then((result) => {
            if (!ignore) setLoad({ id: activeId, failed: !result });
        });
        return () => {
            ignore = true;
        };
    }, [activeId, updateTime, isStale, loadRun]);

    const reload = async () => {
        setLoad(null);
        const result = await reloadRun(activeId);
        setLoad({ id: activeId, failed: !result });
    };

    return (
        <div className="laep-run-grid">
            <section className="laep-sheet laep-run-list">
                <select
                    className="laep-select"
                    aria-label={bi('按运行状态筛选', 'Filter runs by status')}
                    value={status}
                    onChange={(event) => {
                        setStatus(event.target.value);
                        setFocusRun(null);
                    }}
                >
                    {STATUS_FILTERS.map(([id, label]) => (
                        <option key={id} value={id}>
                            {bi(...label)}
                        </option>
                    ))}
                </select>
                <div className="laep-run-options">
                    {visible.map((run) => (
                        <button
                            type="button"
                            className="laep-run-option"
                            key={run.id}
                            aria-current={active?.id === run.id ? 'true' : undefined}
                            onClick={() => setFocusRun(run.id)}
                        >
                            <span className="laep-record-title">
                                {stripMockPrefix(itemTitle(run.work_item_id))}
                            </span>
                            <span className="laep-record-meta">
                                <Pill s={run.status} />
                                {relTime(run.created_at)}
                            </span>
                        </button>
                    ))}
                    {!visible.length && (
                        <EmptyState>
                            {bi('没有符合条件的运行。', 'No runs match this filter.')}
                        </EmptyState>
                    )}
                </div>
            </section>
            {active ? (
                <RunDetails
                    key={active.id}
                    run={active}
                    detail={selected}
                    reload={reload}
                    isLoading={load?.id !== activeId}
                    failed={load?.id === activeId && load.failed}
                />
            ) : (
                <section className="laep-sheet">
                    {activeId && load?.id !== activeId ? (
                        <Skeleton />
                    ) : (
                        <EmptyState>
                            {activeId && load?.failed
                                ? bi('此运行暂不可用。', 'This run is unavailable.')
                                : bi('选择一条运行查看进展。', 'Select a run to see progress.')}
                        </EmptyState>
                    )}
                </section>
            )}
        </div>
    );
}

export { patchForRun, RunBrief, Runs };
