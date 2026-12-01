import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { useHost } from './host.jsx';
import { Card, Pill, PrimButton, EmptyState } from './components.jsx';
import { T, PAD, FS, mono, R } from './styles.js';
import { useLanguage } from './language.jsx';

function Runs() {
    const { runs, runTasks, itemTitle, toggleRun, expanded, act, scheduleRuns } = useWorkspace();
    const { text, relTime, fmtTime } = useLanguage();
    const { api } = useHost();
    const cards = runs.map((r) => {
        const detail = runTasks[r.id];
        return (
            <div key={r.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.row }}>
                <div
                    style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        flexWrap: 'wrap',
                    }}
                >
                    <b style={{ fontSize: FS.title }}>
                        {text(r.workflow_id + '@' + r.workflow_version)}
                    </b>
                    <Pill s={r.status} />
                    <span style={{ ...mono, color: T.fg3 }}>{text(r.id)}</span>
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: 11, color: T.fg3 }}>{relTime(r.created_at)}</span>
                </div>
                <div style={{ fontSize: 11, color: T.fg3, margin: '5px 0' }}>
                    {text(
                        itemTitle(r.work_item_id) +
                            ' · ' +
                            (r.tasks ?? []).length +
                            ' tasks · ' +
                            (r.dispatch_status ?? 'not dispatched'),
                    )}
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <PrimButton onClick={() => toggleRun(r.id)}>
                        {text(expanded[r.id] ? '收起任务' : '查看 DAG / Tasks')}
                    </PrimButton>
                    {!['succeeded', 'failed', 'cancelled'].includes(r.status) && (
                        <PrimButton
                            onClick={() =>
                                act('pause:' + r.id, () =>
                                    api('runs/' + r.id + '/pause', { body: {} }),
                                )
                            }
                        >
                            {text('暂停')}
                        </PrimButton>
                    )}
                    {r.status === 'paused' && (
                        <PrimButton
                            onClick={() =>
                                act('resume:' + r.id, () =>
                                    api('runs/' + r.id + '/resume', { body: {} }),
                                )
                            }
                        >
                            {text('恢复')}
                        </PrimButton>
                    )}
                    {['failed', 'cancelled', 'succeeded', 'waiting_human'].includes(r.status) && (
                        <PrimButton
                            variant="primary"
                            onClick={() =>
                                act('retry:' + r.id, () =>
                                    api('runs/' + r.id + '/retry', { body: {} }),
                                )
                            }
                        >
                            {text('重新运行')}
                        </PrimButton>
                    )}
                    {!['succeeded', 'failed', 'cancelled'].includes(r.status) && (
                        <PrimButton
                            onClick={() => {
                                if (
                                    confirm(
                                        '确认取消该 Run？取消会阻止后续任务；已经启动的 DSH 子会话可能继续运行到当前调用结束，其迟到结果会被忽略。',
                                    )
                                )
                                    act('cancel:' + r.id, () =>
                                        api('runs/' + r.id + '/cancel', { body: {} }),
                                    );
                            }}
                        >
                            {text('取消')}
                        </PrimButton>
                    )}
                </div>
                {expanded[r.id] && detail && (
                    <div
                        style={{
                            marginTop: 8,
                            padding: 10,
                            border: `1px solid ${T.borderSoft}`,
                            borderRadius: R.inner,
                        }}
                    >
                        {detail.tasks.map((t) => (
                            <div
                                key={t.id}
                                style={{
                                    display: 'flex',
                                    gap: 8,
                                    alignItems: 'center',
                                    padding: '5px 0',
                                    borderBottom: `1px solid ${T.borderSoft}`,
                                }}
                            >
                                <span style={{ fontSize: 12 }}>{text(t.title)}</span>
                                <span style={{ fontSize: 10, color: T.fg3 }}>
                                    {text(t.owner_role)}
                                </span>
                                <span style={{ flex: 1 }} />
                                <Pill s={t.status} />
                                {t.depends_on?.length > 0 && (
                                    <span style={{ fontSize: 10, color: T.fg3 }}>
                                        {text('depends ' + t.depends_on.length)}
                                    </span>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        );
    });
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Card
                title={['Workflow Runs', runs.length ? ` (${runs.length})` : '']}
                extra={
                    <PrimButton
                        onClick={() =>
                            act('outbox:drain', () => api('outbox/drain', { body: { limit: 50 } }))
                        }
                    >
                        {text('处理事件队列')}
                    </PrimButton>
                }
            >
                {cards.length ? cards : <EmptyState>{text('暂无 Workflow Run。')}</EmptyState>}
            </Card>
            <Card title="调度执行历史">
                {scheduleRuns.length ? (
                    scheduleRuns.slice(0, 30).map((x) => (
                        <div
                            key={x.id}
                            style={{
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: PAD.rowSub,
                                display: 'flex',
                                gap: 8,
                                alignItems: 'center',
                                flexWrap: 'wrap',
                            }}
                        >
                            <b style={{ fontSize: FS.title }}>{text(x.schedule_id)}</b>
                            <Pill s={x.status} />
                            <span style={{ fontSize: FS.meta, color: T.fg3 }}>
                                {fmtTime(x.started_at)}
                            </span>
                            <span style={{ flex: 1 }} />
                            <span style={{ fontSize: FS.meta, color: T.fg3 }}>
                                {text(x.error ?? x.result?.summary ?? '')}
                            </span>
                        </div>
                    ))
                ) : (
                    <EmptyState>{text('暂无调度执行记录。')}</EmptyState>
                )}
            </Card>
        </div>
    );
}
export { Runs };
