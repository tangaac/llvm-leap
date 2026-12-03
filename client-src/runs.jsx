import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { EmptyState, Evidence, PagedRows, Pill, PrimButton, Timeline, UsageMeter } from './components.jsx';
import { useLanguage } from './language.jsx';
import { MarkdownReport, StageReport } from './stage-report.jsx';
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
                    {needsPatch && onPatch && (
                        <PrimButton variant="primary" onClick={() => onPatch(task.patchset_id)}>
                            {bi('查看补丁与审批', 'Open patch and approval')}
                        </PrimButton>
                    )}
                    {canDecide && (!needsPatch || (!onPatch && patchReady === true)) && (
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

function RunDetails({ run: data, reload, onPatch, patch, patchReady }) {
    const { openTaskSession, selectedTask } = useWorkspace();
    const { bi, t, fmtTime } = useLanguage();
    const [tab, setTab] = useState('steps');
    const tasks = data.tasks ?? [];

    return (
        <section className="laep-sheet laep-run-detail">
            <div className="laep-sheet-header">
                <span className="laep-record-meta">
                    {data.workflow_id}@{data.workflow_version}
                </span>
                <Pill s={data.status} />
            </div>
            <div className="laep-record-meta">
                {fmtTime(data.created_at)}
                {elapsedOf(data) != null && ` · ${formatElapsed(elapsedOf(data))}`}
            </div>
            <RunBrief
                run={data}
                onDone={reload}
                onPatch={onPatch}
                patchReady={patchReady}
                onEvidence={() => setTab('evidence')}
            />
            <div className="laep-run-actions laep-run-menu">
                {patch && (
                    <PrimButton variant="text" onClick={() => onPatch(patch.id)}>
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
            {tab === 'steps' && tasks.map((task) => (
                <article key={task.id}>
                    <div className="laep-record">
                        <span className="laep-record-copy">
                            <strong>{task.title}</strong>
                            {(task.report?.summary || task.error || task.output?.summary) &&
                                <span className="laep-record-meta line-clamp-2">
                                    {task.report?.summary || task.error || task.output.summary}
                                </span>}
                        </span>
                        <Pill s={task.status} />
                        {task.session_id && <PrimButton variant="text" onClick={() => openTaskSession(task)}>
                            {t('conversation')}
                        </PrimButton>}
                    </div>
                    {task.report?.sections.length > 0 && <details className="laep-disclosure">
                        <summary>{bi('阶段报告', 'Stage report')}</summary>
                        <StageReport report={task.report} summary={false} />
                    </details>}
                    <MarkdownReport
                        title={bi('交接文档', 'Handoff document')}
                        body={task.input_handoff_markdown}
                    />
                </article>
            ))}
            {tab === 'evidence' && (
                <>
                    <UsageMeter usage={sumTasksUsage(tasks)} />
                    <TaskGraph
                        run={data}
                        openSession={openTaskSession}
                        inspectedTask={selectedTask}
                    />
                    <Evidence label={bi('工作流配置', 'Workflow recipe')} value={data.definition} />
                </>
            )}
            {tab === 'history' && (
                <Timeline events={data.events ?? []} tasks={tasks} empty={t('noHistory')} />
            )}
        </section>
    );
}

function Runs() {
    const { runs, itemTitle, openRun } = useWorkspace();
    const { bi, relTime } = useLanguage();
    const [status, setStatus] = useState('all');
    const allowed = STATUS_FILTERS.find(([id]) => id === status)?.[2];
    const visible = runs.filter((run) => !allowed || allowed.includes(run.status));

    return (
        <section className="laep-sheet">
            <select
                className="laep-select"
                aria-label={bi('按运行状态筛选', 'Filter runs by status')}
                value={status}
                onChange={(event) => setStatus(event.target.value)}
            >
                {STATUS_FILTERS.map(([id, label]) => (
                    <option key={id} value={id}>
                        {bi(...label)}
                    </option>
                ))}
            </select>
            <div className="laep-paged-list">
                <PagedRows key={status} rows={visible}>{(run) => {
                    const next = nextTask(run.tasks ?? []);
                    return <button
                        type="button"
                        className="laep-run-option"
                        key={run.id}
                        onClick={() => openRun(run.id, run.work_item_id)}
                    >
                        <span className="laep-record-title">
                            {stripMockPrefix(itemTitle(run.work_item_id))}
                        </span>
                        <span className="laep-record-meta">
                            <Pill s={run.status} />
                            {next?.title ?? run.workflow_id} · {relTime(run.created_at)}
                        </span>
                        {next?.error && <span className="laep-record-meta line-clamp-1">{next.error}</span>}
                    </button>;
                }}</PagedRows>
                {!visible.length && (
                    <EmptyState>
                        {bi('没有符合条件的运行。', 'No runs match this filter.')}
                    </EmptyState>
                )}
            </div>
        </section>
    );
}

export { patchForRun, RunBrief, RunDetails, Runs };
