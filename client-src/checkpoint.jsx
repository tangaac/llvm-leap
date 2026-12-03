import React, { useState } from 'react';
import { T, TYPO, R } from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Pill, PrimButton } from './components.jsx';

// 人工检查点的决策动作。结论备注按需展开，默认不占版面。
function CheckpointActions({ task, onDone, canPass = true }) {
    const { act, busy, checkpointDrafts, setCheckpointDrafts } = useWorkspace();
    const { api } = useHost();
    const { bi } = useLanguage();
    const note = checkpointDrafts[task.id] ?? '';
    const [editing, setEditing] = useState(Boolean(note));
    const setNote = (value) =>
        setCheckpointDrafts((previous) => {
            const next = { ...previous };
            if (value) next[task.id] = value;
            else delete next[task.id];
            return next;
        });
    const locked = busy != null;

    const decide = async (decision, fallbackNote) => {
        const result = await act('task:' + task.id, async () => {
            await api(`tasks/${task.id}/complete`, {
                body: { decision, note: note.trim() || fallbackNote },
            });
            setNote('');
            return {
                summary:
                    decision === 'succeeded'
                        ? bi('检查点已通过', 'Checkpoint passed')
                        : bi('检查点已否决', 'Checkpoint rejected'),
            };
        });
        if (result) {
            if (onDone) await onDone();
        }
    };

    return (
        <div
            style={{
                display: 'flex',
                gap: 8,
                alignItems: 'center',
                flexWrap: 'wrap',
                width: '100%',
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
                {canPass && (
                    <PrimButton
                        variant="primary"
                        busy={busy === 'task:' + task.id}
                        disabled={locked}
                        title={bi('完成人工检查点并继续流程', 'Complete checkpoint and continue')}
                        onClick={() => decide('succeeded', '')}
                    >
                        {bi('通过检查点', 'Pass checkpoint')}
                    </PrimButton>
                )}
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
                        minWidth: 0,
                        flex: '1 1 220px',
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
function RunActionBar({ run, onDone, emphasizePrimary = false, mode = 'all' }) {
    const { act, busy, reloadRun, openRun, view } = useWorkspace();
    const { api } = useHost();
    const { bi, t } = useLanguage();
    const canPause =
        mode !== 'primary' && ['queued', 'running', 'waiting_human'].includes(run.status);
    const canResume = mode !== 'secondary' && run.status === 'paused';
    const canCancel =
        mode !== 'primary' && ['queued', 'running', 'waiting_human', 'paused'].includes(run.status);
    const canRetry =
        mode === 'primary'
            ? run.status === 'failed'
            : [
                  'cancelled',
                  'succeeded',
                  'waiting_human',
                  ...(mode === 'all' ? ['failed'] : []),
              ].includes(run.status);

    const runCmd = (action, summary) =>
        act(`run:${action}:${run.id}`, async () => {
            const result = await api(`runs/${run.id}/${action}`, { body: {} });
            if (action === 'retry' && view === 'runs' && result?.run?.id) openRun(result.run.id);
            else if (onDone) await onDone();
            else await reloadRun(run.id);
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
                            {[
                                item.run_id && `run:${item.run_id}`,
                                item.task_id && `task:${item.task_id}`,
                            ]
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

export { CheckpointActions, RunActionBar, ActionApprovalQueue };
