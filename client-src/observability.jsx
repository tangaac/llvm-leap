import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, PAD, R, FS } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, PrimButton, Card, EmptyState } from './components.jsx';
import { useHost } from './host.jsx';
import { WorktreeAudit } from './worktree-audit.jsx';

function Observability() {
    const { eventRows, auditRows, cc, act, narrow } = useWorkspace();
    const { text, relTime, t, lang } = useLanguage();
    const { api } = useHost();
    const events = eventRows.map((e) => (
        <div key={e.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub }}>
            <div style={{ display: 'flex', gap: 8 }}>
                <b style={{ fontSize: 11 }}>{text(e.type)}</b>
                <span style={{ flex: 1 }} />
                <span style={{ fontSize: 10, color: T.fg3 }}>{relTime(e.occurred_at)}</span>
            </div>
            <div style={{ fontSize: 10, color: T.fg3 }}>{text(e.aggregate_id)}</div>
            <div
                style={{
                    fontSize: 10,
                    color: T.fg2,
                    marginTop: 3,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                }}
            >
                {text(JSON.stringify(e.payload ?? {}))}
            </div>
        </div>
    ));
    const audits = auditRows.map((e) => (
        <div key={e.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub }}>
            <b style={{ fontSize: 11 }}>{text(e.action)}</b>
            <span style={{ fontSize: 10, color: T.fg3 }}>
                {text(' · ' + e.actor + ' · ' + e.subject_type + ':' + e.subject_id)}
            </span>
            <div style={{ fontSize: 10, color: T.fg3 }}>{relTime(e.created_at)}</div>
            <div
                style={{
                    fontSize: 10,
                    color: T.fg2,
                    marginTop: 3,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                }}
            >
                {text(JSON.stringify(e.details ?? {}))}
            </div>
        </div>
    ));
    const outbox = (cc?.outbox ?? []).map((x) => (
        <div key={x.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.rowSub }}>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <b style={{ fontSize: 11 }}>{text(x.kind)}</b>
                <Pill s={x.status} />
                <span style={{ flex: 1 }} />
                {x.status === 'dead' && (
                    <PrimButton
                        onClick={() =>
                            act('outbox:retry:' + x.id, () =>
                                api('outbox/' + x.id + '/retry', { body: {} }),
                            )
                        }
                    >
                        {text('重试')}
                    </PrimButton>
                )}
            </div>
            <div style={{ fontSize: 10, color: T.fg3 }}>{text(x.last_error ?? x.id)}</div>
        </div>
    ));
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Card title="如何阅读可观测性数据">
                <div
                    style={{
                        display: 'grid',
                        gridTemplateColumns: narrow ? '1fr' : 'repeat(3,1fr)',
                        gap: 10,
                    }}
                >
                    {[
                        ['Domain Events · 状态事实', t('eventsExplain')],
                        ['Audit · 操作责任', t('auditExplain')],
                        ['Outbox · 消息投递', t('outboxExplain')],
                    ].map(([a, b]) => (
                        <div
                            style={{
                                background: T.layer1,
                                border: `1px solid ${T.borderSoft}`,
                                borderRadius: R.inner,
                                padding: 10,
                            }}
                        >
                            <b style={{ fontSize: FS.meta }}>{text(a)}</b>
                            <div
                                style={{
                                    fontSize: FS.meta,
                                    color: T.fg2,
                                    marginTop: 5,
                                }}
                            >
                                {text(b)}
                            </div>
                        </div>
                    ))}
                </div>
            </Card>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                    gap: 12,
                }}
            >
                <Card title={['Domain Events', eventRows.length ? ` (${eventRows.length})` : '']}>
                    <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                        {text(
                            t('logsExplain') +
                                (lang === 'zh'
                                    ? ' 本页面不是进程 stdout/stderr 日志；进程级日志仍由 DSH/Node 宿主采集。'
                                    : ' This is not process stdout/stderr; host-level logs remain in DSH/Node runtime logging.'),
                        )}
                    </div>
                    {events.length ? events : <EmptyState>{text('暂无领域事件。')}</EmptyState>}
                </Card>
                <Card title={['Audit Log', auditRows.length ? ` (${auditRows.length})` : '']}>
                    <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                        {t('auditExplain')}
                    </div>
                    {audits.length ? audits : <EmptyState>{text('暂无审计记录。')}</EmptyState>}
                </Card>
                <Card title={['Outbox', outbox.length ? ` (${outbox.length})` : '']}>
                    {outbox.length ? outbox : <EmptyState>{text('Outbox 队列为空。')}</EmptyState>}
                </Card>
                <WorktreeAudit />
            </div>
        </div>
    );
}
export { Observability };
