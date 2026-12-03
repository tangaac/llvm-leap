import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Section, Kpi, KpiStrip, Meter } from './components.jsx';
import { T, STATUS_META } from './styles.js';
import { useLanguage } from './language.jsx';

function Analytics() {
    const { analytics, narrow } = useWorkspace();
    const { t, statusLabel } = useLanguage();
    const a = analytics ?? {};
    const metrics = [
        { label: t('workItems'), value: a.work_items?.total },
        { label: t('workflowRuns'), value: a.runs?.total },
        {
            label: t('runSuccessRate'),
            value: a.runs?.success_rate == null ? '—' : a.runs.success_rate + '%',
        },
        { label: t('patchSets'), value: a.patchsets?.total },
    ];
    const bars = (title, obj, labeler) => {
        const entries = Object.entries(obj ?? {});
        const max = Math.max(1, ...entries.map(([, v]) => Number(v) || 0));
        return (
            <section className="laep-sheet">
                <Section title={title}>
                    {entries.length ? (
                        entries.map(([k, v]) => (

                            <div
                                key={k}
                                className="grid grid-cols-[minmax(0,128px)_minmax(0,1fr)_48px] gap-2.5 items-center py-1.5 border-t border-line"
                            >
                                <span className="text-meta text-muted">{labeler(k)}</span>
                                <Meter
                                    value={Number(v) || 0}
                                    max={max}
                                    color={STATUS_META[k]?.color ?? T.accent}
                                />

                                <span className="text-meta text-ink font-semibold text-right tabular-nums">
                                    {v}
                                </span>
                            </div>
                        ))
                    ) : (

                        <div className="text-meta text-caption">{t('noData')}</div>
                    )}
                </Section>
            </section>
        );
    };
    return (
        <div className="laep-detail-stack">
            <KpiStrip columns={narrow ? 2 : 4}>
                {metrics.map((metric) => (
                    <Kpi key={metric.label} label={metric.label} value={metric.value ?? '—'} />
                ))}
            </KpiStrip>

            <div className={`grid gap-[18px] ${narrow ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {bars(t('workItemStatus'), a.work_items?.by_status, statusLabel)}
                {bars(t('runStatus'), a.runs?.by_status, statusLabel)}
                {bars(t('taskStatus'), a.tasks?.by_status, statusLabel)}
                <section className="laep-sheet">
                    <Section title={t('qualityChecks')}>
                        {a.quality_checks?.total == null ? (

                            <div className="text-meta text-caption">{t('noData')}</div>
                        ) : (
                            <>
                                <div className="flex justify-between items-baseline mb-2">
                                    <span className="text-meta text-muted">
                                        {t('passRate')}
                                    </span>
                                    <span className="text-[18px] font-bold text-ok tabular-nums">
                                        {a.quality_checks.pass_rate == null
                                            ? '—'
                                            : `${a.quality_checks.pass_rate}%`}
                                    </span>
                                </div>
                                <Meter
                                    value={Number(a.quality_checks.pass_rate) || 0}
                                    max={100}
                                    color={T.ok}
                                    height={8}
                                />

                                <div className="text-meta text-caption mt-2 tabular-nums">
                                    {`${t('checkCount')} ${a.quality_checks.total}`}
                                </div>
                            </>
                        )}
                    </Section>
                </section>
            </div>

            <div className="text-meta text-caption">{t('analyticsNote')}</div>
        </div>
    );
}

export { Analytics };
