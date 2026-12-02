import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Section, Kpi, KpiStrip, Meter } from './components.jsx';
import { T, TYPO } from './styles.js';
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
            <Section title={title}>
                {entries.length ? (
                    entries.map(([k, v]) => (
                        <div
                            key={k}
                            style={{
                                display: 'grid',
                                gridTemplateColumns: 'minmax(0, 140px) minmax(0, 1fr) 56px',
                                gap: 10,
                                alignItems: 'center',
                                padding: '5px 0',
                                borderTop: `1px solid ${T.hairline}`,
                            }}
                        >
                            <span style={{ ...TYPO.meta, color: T.fg2 }}>{labeler(k)}</span>
                            <Meter value={Number(v) || 0} max={max} color={T.accent} />
                            <span
                                style={{
                                    ...TYPO.meta,
                                    color: T.fg3,
                                    textAlign: 'right',
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {v}
                            </span>
                        </div>
                    ))
                ) : (
                    <div style={{ ...TYPO.meta, color: T.fg3 }}>{t('noData')}</div>
                )}
            </Section>
        );
    };
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <KpiStrip columns={narrow ? 2 : 4}>
                {metrics.map((metric) => (
                    <Kpi key={metric.label} label={metric.label} value={metric.value ?? '—'} />
                ))}
            </KpiStrip>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                    gap: 20,
                }}
            >
                {bars(t('workItemStatus'), a.work_items?.by_status, statusLabel)}
                {bars(t('runStatus'), a.runs?.by_status, statusLabel)}
                {bars(t('taskStatus'), a.tasks?.by_status, statusLabel)}
                <Section title={t('qualityChecks')}>
                    {a.quality_checks?.total == null ? (
                        <div style={{ ...TYPO.meta, color: T.fg3 }}>{t('noData')}</div>
                    ) : (
                        <>
                            <div
                                style={{
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'baseline',
                                    marginBottom: 6,
                                }}
                            >
                                <span style={{ ...TYPO.meta, color: T.fg2 }}>{t('passRate')}</span>
                                <span
                                    style={{
                                        ...TYPO.meta,
                                        color: T.fg,
                                        fontVariantNumeric: 'tabular-nums',
                                    }}
                                >
                                    {a.quality_checks.pass_rate == null
                                        ? '—'
                                        : `${a.quality_checks.pass_rate}%`}
                                </span>
                            </div>
                            <Meter
                                value={Number(a.quality_checks.pass_rate) || 0}
                                max={100}
                                color={T.ok}
                            />
                            <div
                                style={{
                                    ...TYPO.meta,
                                    color: T.fg3,
                                    marginTop: 6,
                                    fontVariantNumeric: 'tabular-nums',
                                }}
                            >
                                {`${t('checkCount')} ${a.quality_checks.total}`}
                            </div>
                        </>
                    )}
                </Section>
            </div>
            <div style={{ ...TYPO.meta, color: T.fg3 }}>{t('analyticsNote')}</div>
        </div>
    );
}

export { Analytics };
