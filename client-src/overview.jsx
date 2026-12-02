import React from 'react';
import { T } from './styles.js';

import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Card, Pill, PrimButton, EmptyState, StatCard } from './components.jsx';

import { RunRow } from './run-row.jsx';
import { WorkItemRow } from './work-item-row.jsx';

function Overview() {
    const { cc, health, waitingRuns, setView, waitingQueue, narrow } = useWorkspace();
    const { lang, text, t } = useLanguage();
    // Waiting runs are already shown with their review controls above.
    const recentRuns = (cc?.runs ?? []).filter((run) => run.status !== 'waiting_human').slice(0, 8);
    const waitingItemIds = new Set(waitingQueue.map((run) => run.work_item_id));
    const recentItems = (cc?.work_items ?? [])
        .filter((item) => !waitingItemIds.has(item.id))
        .slice(0, 8);
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 8, color: health?.ok ? T.ok : T.err, fontSize: 11 }}>
                <span aria-hidden="true" style={{ width: 7, height: 7, borderRadius: 99, background: 'currentColor' }} />
                {text(health?.ok ? 'LAEP API 正常响应' : 'LAEP API 暂不可用')}
                {health?.node && <span style={{ color: T.fg3 }}>Node {text(health.node)}</span>}
            </div>
            <Card
                title={lang === 'zh' ? '待处理的人工检查点' : 'Human review queue'}
                style={{ borderLeft: `3px solid ${T.warn}` }}
                extra={
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {waitingRuns > 0 ? (
                            <Pill s="waiting_human" color={T.warn} />
                        ) : (
                            <span style={{ color: T.fg3, fontSize: 12 }}>
                                {text(lang === 'zh' ? '0 项待处理' : '0 pending')}
                            </span>
                        )}
                        {waitingRuns > 0 && (
                            <PrimButton onClick={() => setView('runs')}>{t('runs')}</PrimButton>
                        )}
                    </div>
                }
            >
                {waitingQueue.length ? (
                    waitingQueue.map((run) => <RunRow key={run.id} run={run} />)
                ) : (
                    <EmptyState>
                        {text(
                            lang === 'zh'
                                ? '当前没有待处理检查点。工作流运行到需要维护者判断时会显示在这里。'
                                : 'No checkpoints need review. Runs that need a maintainer decision will appear here.',
                        )}
                    </EmptyState>
                )}
            </Card>
            <OverviewStats />
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.2fr) minmax(0, 1fr)',
                    gap: 12,
                }}
            >
                <Card title={lang === 'zh' ? '最近运行' : 'Recent runs'}>
                    {recentRuns.length ? (
                        recentRuns.map((run) => <RunRow key={run.id} run={run} />)
                    ) : (
                        <EmptyState>{text('暂无工作流运行。')}</EmptyState>
                    )}
                </Card>
                <Card title={lang === 'zh' ? '最近更新的工单' : 'Recently updated work items'}>
                    {recentItems.length ? (
                        recentItems.map((item) => <WorkItemRow key={item.id} item={item} />)
                    ) : (
                        <EmptyState>{text('还没有工单。')}</EmptyState>
                    )}
                </Card>
            </div>
        </div>
    );
}

function OverviewStats() {
    const { cc, waitingRuns, narrow } = useWorkspace();
    const { lang } = useLanguage();
    const c = cc?.counts ?? {};
    const cells = [
        ['工程工单', c.work_items ?? 0],
        ['工作流运行', c.runs ?? 0],
        ['执行中', c.running ?? 0],
        ['等待人工', waitingRuns],
        ['PatchSet', c.patchsets ?? 0],
    ];
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? 'repeat(2,minmax(0,1fr))' : 'repeat(5,minmax(0,1fr))',
                gap: 8,
            }}
        >
            {cells.map(([k, v], i) => {
                const accent = i === 3 && v > 0 ? T.warn : i === 2 && v > 0 ? T.accent : null;
                const label =
                    lang === 'en'
                        ? ({
                              工程工单: 'Work items',
                              工作流运行: 'Workflow runs',
                              执行中: 'Running',
                              等待人工: 'Needs review',
                              PatchSet: 'Patch sets',
                          }[k] ?? k)
                        : k;
                return (
                    <StatCard
                        key={k}
                        label={label}
                        value={Number(v ?? 0).toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US')}
                        accent={accent}
                    />
                );
            })}
        </div>
    );
}
export { Overview };
