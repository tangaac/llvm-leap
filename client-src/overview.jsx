import React from 'react';
import { T, TYPO, mono } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { useHost } from './host.jsx';
import {
    Section,
    Kpi,
    KpiStrip,
    Pill,
    PrimButton,
    EmptyState,
    Timeline,
    Dot,
} from './components.jsx';
import { WorkItemRow } from './work-item-row.jsx';
import { WaitingRow, ActionApprovalQueue } from './checkpoint.jsx';

function Overview() {
    const {
        cc,
        health,
        waitingRuns,
        setView,
        waitingQueue,
        actionApprovals,
        narrow,
        runTasks,
        deliveries,
    } = useWorkspace();
    const { bi, t } = useLanguage();
    const pendingActions = (actionApprovals ?? []).filter((a) => a.status === 'pending');
    const recentRuns = (cc?.runs ?? []).filter((run) => run.status !== 'waiting_human').slice(0, 8);
    const waitingItemIds = new Set(waitingQueue.map((run) => run.work_item_id));
    const recentItems = (cc?.work_items ?? [])
        .filter((item) => !waitingItemIds.has(item.id))
        .slice(0, 8);
    const counts = cc?.counts ?? {};
    const events = (cc?.events ?? []).slice(0, 12);

    const kpis = [
        { label: t('workItems'), value: counts.work_items ?? 0, view: 'issues' },
        { label: t('workflowRuns'), value: counts.runs ?? 0, view: 'runs' },
        { label: t('running'), value: counts.running ?? 0, view: 'runs' },
        {
            label: t('pendingHuman'),
            value: waitingRuns,
            view: 'runs',
            accent: waitingRuns > 0 ? T.warn : null,
        },
        { label: t('patchSets'), value: counts.patchsets ?? 0, view: 'review' },
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
                style={{
                    display: 'flex',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 6,
                    flexWrap: 'wrap',
                    ...TYPO.meta,
                    color: T.fg3,
                }}
                title={t('apiLiveness')}
            >
                <Dot color={health?.ok ? T.ok : T.err} size={7} pulse={!health?.ok} />
                <span style={{ color: health?.ok ? T.fg2 : T.err }}>
                    {health?.ok
                        ? bi('LAEP API 正常响应', 'LAEP API responding')
                        : bi('LAEP API 暂不可用', 'LAEP API unavailable')}
                </span>
                {health?.node && <span>{`· Node ${health.node}`}</span>}
                <span style={{ color: T.fg3 }}>{t('apiLiveness')}</span>
            </div>

            <KpiStrip columns={narrow ? 3 : 5}>
                {kpis.map((kpi) => (
                    <Kpi
                        key={kpi.label}
                        label={kpi.label}
                        value={Number(kpi.value ?? 0).toLocaleString()}
                        accent={kpi.accent}
                        onClick={() => setView(kpi.view)}
                    />
                ))}
            </KpiStrip>

            <Section
                title={bi('待处理的人工检查点', 'Human review queue')}
                count={waitingRuns}
                extra={
                    waitingRuns > 0 ? (
                        <PrimButton variant="text" onClick={() => setView('runs')}>
                            {t('runs')}
                        </PrimButton>
                    ) : null
                }
            >
                {waitingQueue.length ? (
                    waitingQueue.map((run) => (
                        <WaitingRow
                            key={run.id}
                            run={run}
                            tasks={runTasks[run.id]?.tasks ?? run.tasks ?? []}
                        />
                    ))
                ) : (
                    <EmptyState>
                        {bi(
                            '当前没有待处理检查点。工作流运行到需要维护者判断时会显示在这里。',
                            'No checkpoints need review. Runs that need a maintainer decision will appear here.',
                        )}
                    </EmptyState>
                )}
            </Section>

            <Section
                title={bi('高危动作审批与卡死接管 (SecurityPolicy)', 'High-Risk Action Approvals & Stuck Takeover')}
                count={pendingActions.length}
            >
                <ActionApprovalQueue approvals={actionApprovals} />
            </Section>

            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.15fr) minmax(0, 1fr)',
                    gap: 20,
                }}
            >
                <Section title={bi('最近运行', 'Recent runs')} count={recentRuns.length}>
                    {recentRuns.length ? (
                        recentRuns.map((run) => <RecentRunRow key={run.id} run={run} />)
                    ) : (
                        <EmptyState>{bi('暂无工作流运行。', 'No workflow runs yet.')}</EmptyState>
                    )}
                </Section>
                <Section
                    title={bi('最近更新的工单', 'Recently updated work items')}
                    count={recentItems.length}
                >
                    {recentItems.length ? (
                        recentItems.map((item) => <WorkItemRow key={item.id} item={item} compact />)
                    ) : (
                        <EmptyState>{bi('还没有工单。', 'No work items yet.')}</EmptyState>
                    )}
                </Section>
            </div>

            <Section title={t('gitlabDelivery')} count={deliveries.length}>
                {deliveries.length ? (
                    deliveries
                        .slice(0, 8)
                        .map((delivery) => <DeliveryRow key={delivery.id} delivery={delivery} />)
                ) : (
                    <EmptyState>{t('noDeliveries')}</EmptyState>
                )}
            </Section>

            <Section title={t('recentActivity')} count={events.length}>
                <Timeline
                    events={events}
                    tasks={(cc?.runs ?? []).flatMap((run) => run.tasks ?? [])}
                    empty={t('noActivity')}
                />
            </Section>
        </div>
    );
}

function RecentRunRow({ run }) {
    const { itemTitle, openRun } = useWorkspace();
    const { bi, relTime } = useLanguage();
    return (
        <div
            style={{
                borderTop: `1px solid ${T.hairline}`,
                padding: '7px 0',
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
                    flex: '1 1 180px',
                    overflowWrap: 'anywhere',
                }}
            >
                {itemTitle(run.work_item_id)}
            </button>
            <Pill s={run.status} />
            <span style={{ ...mono, color: T.fg3, fontSize: 11 }}>
                {`${run.workflow_id}@${run.workflow_version}`}
            </span>
            <span style={{ ...TYPO.meta, color: T.fg3, whiteSpace: 'nowrap' }}>
                {relTime(run.created_at)}
            </span>
        </div>
    );
}

function DeliveryRow({ delivery }) {
    const { act } = useWorkspace();
    const { api } = useHost();
    const { t, relTime } = useLanguage();
    const mr = delivery.mr ?? {};
    const mrUrl = mr.url ?? mr.web_url ?? null;
    return (
        <div
            style={{
                borderTop: `1px solid ${T.hairline}`,
                padding: '8px 0',
                display: 'flex',
                gap: 10,
                alignItems: 'baseline',
                flexWrap: 'wrap',
            }}
        >
            <Pill s={delivery.status} />
            <span style={{ ...TYPO.body, flex: '1 1 160px', overflowWrap: 'anywhere' }}>
                {delivery.title ?? delivery.kind ?? ''}
            </span>
            {mrUrl ? (
                <a
                    href={mrUrl}
                    target="_blank"
                    rel="noreferrer"
                    style={{ ...TYPO.meta, color: T.link, whiteSpace: 'nowrap' }}
                >
                    {`${t('mergeRequest')} !${mr.iid ?? ''}`}
                </a>
            ) : (
                <span style={{ ...TYPO.meta, color: T.fg3 }}>{`${t('mergeRequest')} —`}</span>
            )}
            {delivery.branch && (
                <span style={{ ...mono, color: T.fg3, fontSize: 11 }}>{delivery.branch}</span>
            )}
            <span style={{ flex: 1 }} />
            {delivery.attempts > 0 && (
                <span style={{ ...TYPO.meta, color: T.fg3, fontVariantNumeric: 'tabular-nums' }}>
                    {`${delivery.attempts} ${t('retryCount')}`}
                </span>
            )}
            {delivery.last_error && (
                <span
                    title={delivery.last_error}
                    style={{
                        ...TYPO.meta,
                        color: T.err,
                        maxWidth: 260,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                    }}
                >
                    {delivery.last_error}
                </span>
            )}
            <span style={{ ...TYPO.meta, color: T.fg3, whiteSpace: 'nowrap' }}>
                {relTime(delivery.updated_at ?? delivery.created_at)}
            </span>
            {delivery.status === 'dead' && (
                <PrimButton
                    variant="text"
                    onClick={() =>
                        act('delivery:' + delivery.id, () =>
                            api(`deliveries/${delivery.id}/retry`, { body: {} }),
                        )
                    }
                >
                    {t('deliveryRetry')}
                </PrimButton>
            )}
        </div>
    );
}

export { Overview };
