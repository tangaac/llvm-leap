import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, TYPO, PAD } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, PrimButton, Section, EmptyState, Timeline, AuditRow } from './components.jsx';
import { useHost } from './host.jsx';
import { WorktreeAudit } from './worktree-audit.jsx';

function Observability() {
    const { eventRows, auditRows, cc, act, busy, narrow } = useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();

    const outboxRows = cc?.outbox ?? [];
    const explainers = [
        [bi('Domain Events · 状态事实', 'Domain events · State facts'), t('eventsExplain')],
        [bi('Audit · 操作责任', 'Audit · Accountability'), t('auditExplain')],
        [bi('Outbox · 消息投递', 'Outbox · Message delivery'), t('outboxExplain')],
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                    gap: 16,
                }}
            >
                {explainers.map(([heading, desc]) => (
                    <div key={heading}>
                        <div style={{ ...TYPO.label, color: T.fg3 }}>{heading}</div>
                        <div style={{ ...TYPO.meta, color: T.fg2, marginTop: 4 }}>{desc}</div>
                    </div>
                ))}
            </div>

            <Section title={bi('领域事件', 'Domain Events')} count={eventRows.length}>
                <div style={{ ...TYPO.meta, color: T.fg3, marginBottom: 10 }}>
                    {t('logsExplain') +
                        bi(
                            ' 本页面不是进程 stdout/stderr 日志；进程级日志仍由 DSH/Node 宿主采集。',
                            ' This is not process stdout/stderr; host-level logs remain in DSH/Node runtime logging.',
                        )}
                </div>
                <Timeline
                    events={eventRows}
                    empty={bi('暂无领域事件。', 'No domain events yet.')}
                />
            </Section>

            <Section title={bi('审计日志', 'Audit Log')} count={auditRows.length}>
                <div style={{ ...TYPO.meta, color: T.fg3, marginBottom: 10 }}>
                    {t('auditExplain')}
                </div>
                {auditRows.length ? (
                    auditRows.map((entry) => <AuditRow key={entry.id} entry={entry} />)
                ) : (
                    <EmptyState>{bi('暂无审计记录。', 'No audit records yet.')}</EmptyState>
                )}
            </Section>

            <Section
                title={bi('发件箱', 'Outbox')}
                count={outboxRows.length}
                extra={
                    <PrimButton
                        variant="text"
                        busy={busy === 'outbox:drain'}
                        disabled={busy != null}
                        onClick={() =>
                            act('outbox:drain', () => api('outbox/drain', { body: { limit: 100 } }))
                        }
                    >
                        {bi('立即处理事件队列', 'Process event queue now')}
                    </PrimButton>
                }
            >
                <div style={{ ...TYPO.meta, color: T.fg3, marginBottom: 8 }}>
                    {bi(
                        `待处理：${cc?.counts?.pending_outbox ?? 0} · Outbox 使用持久化状态、租约和指数退避；仅处理已注册的内部事件类型。`,
                        `Pending: ${cc?.counts?.pending_outbox ?? 0} · Outbox uses persistent state, leases and exponential backoff; only registered internal event types are processed.`,
                    )}
                </div>
                {outboxRows.length ? (
                    outboxRows.map((x) => (
                        <div
                            key={x.id}
                            style={{
                                borderTop: `1px solid ${T.hairline}`,
                                padding: PAD.rowSub,
                                display: 'flex',
                                gap: 8,
                                alignItems: 'center',
                                flexWrap: 'wrap',
                            }}
                        >
                            <b style={{ ...TYPO.meta, fontWeight: 600 }}>{x.kind}</b>
                            <Pill s={x.status} />
                            <span
                                style={{
                                    ...TYPO.meta,
                                    color: T.fg3,
                                    overflowWrap: 'anywhere',
                                }}
                            >
                                {x.last_error ?? x.id}
                            </span>
                            <span style={{ flex: 1 }} />
                            {x.status === 'dead' && (
                                <PrimButton
                                    onClick={() =>
                                        act('outbox:retry:' + x.id, () =>
                                            api(`outbox/${x.id}/retry`, { body: {} }),
                                        )
                                    }
                                >
                                    {t('retry')}
                                </PrimButton>
                            )}
                        </div>
                    ))
                ) : (
                    <EmptyState>{bi('Outbox 队列为空。', 'Outbox queue is empty.')}</EmptyState>
                )}
            </Section>

            <WorktreeAudit />
        </div>
    );
}

export { Observability };
