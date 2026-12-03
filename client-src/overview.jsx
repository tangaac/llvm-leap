import React, { useState } from 'react';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { useHost } from './host.jsx';
import { Pill, PrimButton } from './components.jsx';
import { ActionApprovalQueue } from './checkpoint.jsx';
import { stripMockPrefix } from './format.js';

function Overview() {
    const { cc, waitingQueue, waitingRuns, actionApprovals, deliveries, setView, setCreating } =
        useWorkspace();
    const { bi, t } = useLanguage();
    const [queue, setQueue] = useState(null);
    const pending = actionApprovals.filter((action) => action.status === 'pending');
    const recentRuns = cc?.runs ?? [];
    const latestByItem = new Map();
    for (const run of recentRuns) {
        if (!latestByItem.has(run.work_item_id)) latestByItem.set(run.work_item_id, run);
    }
    const blocked = [...latestByItem.values()].filter((run) =>
        ['failed', 'paused'].includes(run.status),
    );
    const moving = recentRuns.filter((run) => ['running', 'queued'].includes(run.status));
    const failedDeliveries = deliveries.filter((delivery) => delivery.status === 'dead');
    const groups = [
        ['review', bi('待审批', 'Needs decision'), waitingRuns + pending.length],
        ['blocked', bi('待排查', 'Needs attention'), blocked.length + failedDeliveries.length],
        ['moving', bi('进行中', 'In progress'), moving.length],
    ];
    const active = queue ?? groups.find(([, , count]) => count > 0)?.[0] ?? 'review';
    const groupLabel = groups.find(([id]) => id === active)?.[1];
    const displayedRuns =
        active === 'review' ? waitingQueue : active === 'blocked' ? blocked : moving;
    const activeGroupHasItems =
        displayedRuns.length > 0 ||
        (active === 'review' && pending.length > 0) ||
        (active === 'blocked' && failedDeliveries.length > 0);
    const counts = cc?.counts;
    const recentDeliveries = deliveries
        .filter((delivery) => delivery.status !== 'dead')
        .slice(0, 8);

    return (
        <div className="laep-inbox-grid">
            <section className="laep-sheet">
                <div className="laep-sheet-header">
                    <h2>{bi('处理队列', 'Work queue')}</h2>
                    <PrimButton variant="text" onClick={() => setView('runs')}>
                        {bi('全部运行', 'All runs')}
                    </PrimButton>
                </div>
                <div
                    className="laep-segments"
                    role="group"
                    aria-label={bi('按事项状态筛选', 'Filter queue')}
                >
                    {groups.map(([id, label, count]) => (
                        <button
                            key={id}
                            type="button"
                            className="laep-queue-tab"
                            aria-pressed={active === id}
                            data-alert={count > 0 ? (id === 'blocked' ? 'error' : 'true') : undefined}
                            onClick={() => setQueue(id)}
                        >
                            {label}
                            <strong>{count}</strong>
                        </button>
                    ))}
                </div>
                {displayedRuns.slice(0, 8).map((run) => (
                    <RunRecord key={run.id} run={run} />
                ))}
                {active === 'review' && pending.length > 0 && (
                    <ActionApprovalQueue approvals={pending} />
                )}
                {active === 'blocked' &&
                    failedDeliveries.map((delivery) => (
                        <DeliveryRecord key={delivery.id} delivery={delivery} />
                    ))}
                {!activeGroupHasItems && (
                    <div className="laep-inbox-empty">
                        <strong>
                            {counts
                                ? bi(`暂无${groupLabel}事项`, `No items in “${groupLabel}”`)
                                : bi('队列暂不可用', 'Queue unavailable')}
                        </strong>
                        {counts?.work_items === 0 ? (
                            <PrimButton variant="text" onClick={() => setCreating(true)}>
                                {bi('创建第一个工单', 'Create your first work item')}
                            </PrimButton>
                        ) : counts ? (
                            <span>
                                {bi(
                                    '可在其他分组查看工单进展。',
                                    'Select another group to see active work.',
                                )}
                            </span>
                        ) : null}
                    </div>
                )}
                {((active === 'review' && waitingRuns > waitingQueue.length) ||
                    displayedRuns.length > 8) && (
                    <PrimButton variant="text" onClick={() => setView('runs')}>
                        {bi('查看更多运行', 'See more runs')}
                    </PrimButton>
                )}
            </section>

            <aside className="laep-inbox-side">
                <section className="laep-sheet">
                    <div className="laep-sheet-header">
                        <h2>{bi('交付概况', 'Delivery snapshot')}</h2>
                    </div>
                    {[
                        ['issues', t('workItems'), counts?.work_items],
                        ['runs', bi('正在执行', 'Running now'), counts?.running],
                        ['review', t('patchSets'), counts?.patchsets],
                    ].map(([view, label, count]) => (
                        <button
                            key={view}
                            className="laep-record laep-metric-row"
                            type="button"
                            onClick={() => setView(view)}
                        >
                            <span className="laep-record-copy laep-muted">{label}</span>
                            <strong>{count == null ? '—' : count.toLocaleString()}</strong>
                            <span className="laep-record-trailing" aria-hidden="true">
                                ›
                            </span>
                        </button>
                    ))}
                    {recentDeliveries.length > 0 && (
                        <details className="laep-disclosure">
                            <summary>{bi('最近 GitLab 投递', 'Recent GitLab deliveries')}</summary>
                            {recentDeliveries.map((delivery) => (
                                <DeliveryRecord key={delivery.id} delivery={delivery} />
                            ))}
                        </details>
                    )}
                    <div className="laep-side-footer">
                        <PrimButton variant="text" onClick={() => setView('logs')}>
                            {bi('查看投递队列', 'View delivery queue')}
                        </PrimButton>
                    </div>
                </section>
            </aside>
        </div>
    );
}

function RunRecord({ run }) {
    const { itemTitle, openRun, openWorkItem } = useWorkspace();
    const { bi, relTime } = useLanguage();
    const currentTask = (run.tasks ?? []).find((task) => task.status === run.status);
    const paused = run.status === 'paused';
    const tone =
        run.status === 'failed'
            ? 'failed'
            : ['queued', 'running'].includes(run.status)
              ? 'active'
              : 'attention';
    const action = {
        waiting_human:
            currentTask?.task_type === 'human_checkpoint'
                ? bi('处理检查点', 'Review checkpoint')
                : bi('处理人工待办', 'Handle request'),
        failed: bi('排查失败', 'Inspect failure'),
        paused: bi('查看暂停原因', 'Inspect pause'),
        queued: bi('查看排队进度', 'View queued run'),
        running: bi('查看执行进度', 'View progress'),
    }[run.status];

    const open = () => {
        const patchId = currentTask?.patchset_id ?? run.patchset_id;
        if (currentTask?.task_type === 'human_checkpoint' && patchId)
            return openWorkItem(run.work_item_id, 'changes', patchId, run.id);
        return openRun(run.id, run.work_item_id);
    };
    return (
        <button type="button" className="laep-record" onClick={open}>
            <span className="laep-record-icon" data-tone={tone} aria-hidden="true">
                {tone === 'active' ? '›' : paused ? 'Ⅱ' : '!'}
            </span>
            <span className="laep-record-copy">
                <span className="laep-record-title">
                    {stripMockPrefix(itemTitle(run.work_item_id))}
                </span>
                <span className="laep-record-meta">
                    {currentTask?.task_type === 'human_checkpoint'
                        ? bi('需要维护者检查', 'Maintainer decision needed')
                        : (currentTask?.title ?? `${run.workflow_id}@${run.workflow_version}`)}
                    {' · '}
                    {relTime(run.updated_at ?? run.created_at)}
                </span>
            </span>
            <span className="laep-record-action">
                {action}
                <span aria-hidden="true"> ›</span>
            </span>
        </button>
    );
}

function DeliveryRecord({ delivery }) {
    const { act, busy } = useWorkspace();
    const { api } = useHost();
    const { bi, t } = useLanguage();
    const mr = delivery.mr ?? {};
    const mrUrl = mr.url ?? mr.web_url;
    return (
        <div className="laep-record laep-delivery-row">
            <div className="laep-record-copy">
                <span className="laep-record-title">
                    {stripMockPrefix(
                        delivery.title ?? delivery.branch ?? bi('GitLab 投递', 'GitLab delivery'),
                    )}
                </span>
                {delivery.last_error && (
                    <span className="laep-record-meta">{delivery.last_error}</span>
                )}
                {mrUrl && (
                    <a href={mrUrl} target="_blank" rel="noreferrer">
                        {t('mergeRequest')} !{mr.iid ?? ''}
                    </a>
                )}
            </div>
            <Pill s={delivery.status} />
            {delivery.status === 'dead' && (
                <PrimButton
                    variant="text"
                    disabled={busy != null}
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
