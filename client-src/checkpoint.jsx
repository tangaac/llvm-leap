import React, { useState } from 'react';
import { T, TYPO, R } from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Pill, PrimButton } from './components.jsx';

// 人工检查点的决策动作。结论备注按需展开，默认不占版面。
function CheckpointActions({ task, layout = 'row', onDone }) {
    const { act, busy } = useWorkspace();
    const { api } = useHost();
    const { bi } = useLanguage();
    const [note, setNote] = useState('');
    const [editing, setEditing] = useState(false);
    const locked = busy != null;
    const isStack = layout === 'stack';

    const decide = async (decision, fallbackNote) => {
        await act('task:' + task.id, () =>
            api(`tasks/${task.id}/complete`, {
                body: { decision, note: note.trim() || fallbackNote },
            }),
        );
        if (onDone) onDone();
    };

    return (
        <div
            style={{
                display: 'flex',
                flexDirection: isStack ? 'column' : 'row',
                gap: 8,
                alignItems: isStack ? 'stretch' : 'center',
                flexWrap: isStack ? 'nowrap' : 'wrap',
            }}
        >
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                {!editing && (
                    <PrimButton
                        onClick={() => setEditing(true)}
                        title={bi('填写检查结论', 'Record the checkpoint conclusion')}
                    >
                        {bi('填写结论', 'Record decision')}
                    </PrimButton>
                )}
                <PrimButton
                    variant="primary"
                    busy={busy === 'task:' + task.id}
                    disabled={locked}
                    title={bi('完成人工检查点并继续流程', 'Complete checkpoint and continue')}
                    onClick={() => decide('succeeded', '')}
                >
                    {bi('检查点通过', 'Checkpoint passed')}
                </PrimButton>
                <PrimButton
                    variant="danger"
                    busy={busy === 'task:' + task.id}
                    disabled={locked}
                    title={bi('以失败结束该检查点', 'Fail this checkpoint')}
                    onClick={() => decide('failed', bi('人工否决', 'Rejected by maintainer'))}
                >
                    {bi('否决', 'Reject')}
                </PrimButton>
            </div>
            {editing && (
                <textarea
                    aria-label={bi('人工检查结论备注', 'Maintainer checkpoint note')}
                    placeholder={bi(
                        '填写检查结论，否决时说明原因',
                        'Record the decision, or explain why it was rejected',
                    )}
                    rows={2}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    style={{
                        minWidth: isStack ? 0 : 200,
                        width: isStack ? '100%' : undefined,
                        flex: isStack ? undefined : '1 1 220px',
                        boxSizing: 'border-box',
                        resize: 'vertical',
                        background: T.surfaceInset,
                        border: `1px solid ${T.border}`,
                        borderRadius: R.inner,
                        color: T.fg,
                        padding: '6px 9px',
                        font: 'inherit',
                        fontSize: 12,
                    }}
                />
            )}
        </div>
    );
}

// 统一的 Workflow Run 生命周期操作栏（供运行列表与工单详情复用，确保状态门控与取消确认一致）。
function RunActionBar({ run, onDone, emphasizePrimary = false }) {
    const { act, busy, reloadRun } = useWorkspace();
    const { api } = useHost();
    const { bi, t } = useLanguage();
    const canPause = ['queued', 'running', 'waiting_human'].includes(run.status);
    const canResume = run.status === 'paused';
    const canCancel = ['queued', 'running', 'waiting_human', 'paused'].includes(run.status);
    const canRetry = ['failed', 'cancelled', 'succeeded', 'waiting_human'].includes(run.status);

    const runCmd = (action, summary) =>
        act(`run:${action}:${run.id}`, async () => {
            await api(`runs/${run.id}/${action}`, { body: {} });
            await reloadRun(run.id);
            if (onDone) await onDone();
            return { summary };
        });

    return (
        <>
            {canResume && (
                <PrimButton
                    variant={emphasizePrimary ? 'primary' : 'text'}
                    busy={busy === `run:resume:${run.id}`}
                    disabled={busy != null}
                    onClick={() => runCmd('resume', bi('运行已恢复', 'Run resumed'))}
                >
                    {emphasizePrimary ? bi('恢复运行', 'Resume run') : t('resume')}
                </PrimButton>
            )}
            {canPause && (
                <PrimButton
                    variant="text"
                    busy={busy === `run:pause:${run.id}`}
                    disabled={busy != null}
                    onClick={() => runCmd('pause', bi('运行已暂停', 'Run paused'))}
                >
                    {t('pause')}
                </PrimButton>
            )}
            {canRetry && (
                <PrimButton
                    variant={
                        emphasizePrimary && run.status !== 'waiting_human' ? 'primary' : 'text'
                    }
                    busy={busy === `run:retry:${run.id}`}
                    disabled={busy != null}
                    onClick={() =>
                        runCmd('retry', bi('已创建新的工作流运行', 'New workflow run created'))
                    }
                >
                    {t('retryRun')}
                </PrimButton>
            )}
            {canCancel && (
                <PrimButton
                    variant="text"
                    busy={busy === `run:cancel:${run.id}`}
                    disabled={busy != null}
                    onClick={() => {
                        if (confirm(t('confirmCancelRun'))) {
                            runCmd('cancel', bi('运行已取消', 'Run cancelled'));
                        }
                    }}
                >
                    {emphasizePrimary ? t('cancelRun') : t('cancel')}
                </PrimButton>
            )}
        </>
    );
}

// 等待人工检查点的运行行：展示哪一单、卡在谁的哪一步、为什么卡住。
function WaitingRow({ run, tasks }) {
    const { itemTitle, openRun } = useWorkspace();
    const { bi, t, relTime } = useLanguage();
    const waiting = (tasks ?? []).filter((task) => task.status === 'waiting_human');
    const done = (tasks ?? []).filter((task) =>
        ['succeeded', 'skipped'].includes(task.status),
    ).length;
    return (
        <div
            style={{
                borderTop: `1px solid ${T.hairline}`,
                padding: '10px 0',
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
            }}
        >
            <div
                style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                }}
            >
                <button
                    type="button"
                    className="laep-focus"
                    onClick={() => openRun(run.id)}
                    title={bi('在运行页打开这次运行', 'Open this run')}
                    style={{
                        background: 'transparent',
                        border: 'none',
                        padding: 0,
                        cursor: 'pointer',
                        textAlign: 'left',
                        ...TYPO.body,
                        fontWeight: 600,
                        overflowWrap: 'anywhere',
                    }}
                >
                    {itemTitle(run.work_item_id)}
                </button>
                <Pill s={run.status} />
                <span style={{ flex: 1 }} />
                <span style={{ ...TYPO.meta, color: T.fg3, fontVariantNumeric: 'tabular-nums' }}>
                    {`${done}/${(tasks ?? []).length} ${t('stepProgress')}`}
                </span>
                <span style={{ ...TYPO.meta, color: T.fg3 }}>{relTime(run.created_at)}</span>
            </div>
            {waiting.map((task) => (
                <div
                    key={task.id}
                    style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                        paddingLeft: 12,
                        borderLeft: `2px solid ${T.warn}`,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            alignItems: 'baseline',
                            flexWrap: 'wrap',
                        }}
                    >
                        <span style={TYPO.body}>{task.title}</span>
                        <span style={{ ...TYPO.meta, color: T.fg3 }}>{task.owner_role}</span>
                        {task.attempt_count > 0 && (
                            <span
                                style={{
                                    ...TYPO.meta,
                                    color: T.fg3,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {`×${task.attempt_count}`}
                            </span>
                        )}
                        <Pill s={task.status} />
                    </div>
                    <div style={{ ...TYPO.meta, color: T.fg2 }}>
                        {task.output?.summary ?? (task.acceptance_criteria ?? []).join('；') ?? ''}
                    </div>
                    <CheckpointActions task={task} layout="stack" />
                </div>
            ))}
            {!waiting.length && (
                <div style={{ ...TYPO.meta, color: T.fg3 }}>
                    {bi(
                        '该运行已不在等待人工，队列可能尚未刷新。',
                        'This run is no longer waiting; the queue may be stale.',
                    )}
                </div>
            )}
        </div>
    );
}

// 高危动作审批队列（SecurityPolicy ActionApprovalQueue 与 Stuck 人工接管）。
function ActionApprovalQueue({ approvals }) {
    const { act, busy } = useWorkspace();
    const { api } = useHost();
    const { bi, relTime } = useLanguage();
    const pending = (approvals ?? []).filter((a) => a.status === 'pending');

    if (!pending.length) {
        return (
            <div style={{ ...TYPO.meta, color: T.fg3 }}>
                {bi(
                    '当前没有待审批的高危动作或卡死升级请求。',
                    'No pending high-risk action approvals or stuck escalations.',
                )}
            </div>
        );
    }

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {pending.map((item) => (
                <div
                    key={item.id}
                    style={{
                        borderTop: `1px solid ${T.hairline}`,
                        paddingTop: 8,
                        paddingLeft: 10,
                        borderLeft: `2px solid ${item.risk === 'high' || item.risk === 'critical' ? T.err : T.warn}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 6,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            alignItems: 'center',
                            flexWrap: 'wrap',
                        }}
                    >
                        <b style={{ ...TYPO.body, fontWeight: 600 }}>
                            {item.tool ?? item.action_type ?? 'action'}
                        </b>
                        <Pill s={item.risk ?? 'high'} />
                        <span style={{ ...TYPO.meta, color: T.fg3 }}>
                            {[item.run_id && `run:${item.run_id}`, item.task_id && `task:${item.task_id}`]
                                .filter(Boolean)
                                .join(' · ')}
                        </span>
                        <span style={{ flex: 1 }} />
                        <span style={{ ...TYPO.meta, color: T.fg3 }}>
                            {relTime(item.created_at)}
                        </span>
                    </div>
                    <div style={{ ...TYPO.meta, color: T.fg2, overflowWrap: 'anywhere' }}>
                        {item.action_summary || item.reason || item.command || item.file_path || ''}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <PrimButton
                            variant="primary"
                            busy={busy === `action:approve:${item.id}`}
                            disabled={busy != null}
                            onClick={() =>
                                act(`action:approve:${item.id}`, () =>
                                    api(`action-approvals/${encodeURIComponent(item.id)}/decide`, {
                                        body: { decision: 'approved', actor: 'maintainer' },
                                    }),
                                )
                            }
                        >
                            {bi('批准放行', 'Approve action')}
                        </PrimButton>
                        <PrimButton
                            variant="danger"
                            busy={busy === `action:deny:${item.id}`}
                            disabled={busy != null}
                            onClick={() =>
                                act(`action:deny:${item.id}`, () =>
                                    api(`action-approvals/${encodeURIComponent(item.id)}/decide`, {
                                        body: {
                                            decision: 'rejected',
                                            actor: 'maintainer',
                                            note: 'Rejected by maintainer',
                                        },
                                    }),
                                )
                            }
                        >
                            {bi('拒绝拦截', 'Reject action')}
                        </PrimButton>
                    </div>
                </div>
            ))}
        </div>
    );
}

export { CheckpointActions, RunActionBar, WaitingRow, ActionApprovalQueue };
