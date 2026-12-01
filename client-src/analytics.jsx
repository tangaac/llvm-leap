import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { StatCard, Card } from './components.jsx';
import { T, R, FS } from './styles.js';
import { useLanguage } from './language.jsx';

function Analytics() {
    const { analytics, narrow } = useWorkspace();
    const { text } = useLanguage();
    const a = analytics ?? {};
    const metric = (label, value) => <StatCard label={label} value={value ?? '—'} />;
    const bars = (title, obj) => (
        <Card title={title}>
            {Object.entries(obj ?? {}).map(([k, v]) => (
                <div
                    key={k}
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        padding: '5px 0',
                    }}
                >
                    <span style={{ width: 110, fontSize: 11, color: T.fg2 }}>{text(k)}</span>
                    <div
                        style={{
                            height: 7,
                            background: T.accent,
                            borderRadius: R.chip,
                            width:
                                Math.max(
                                    3,
                                    Math.min(
                                        100,
                                        (Number(v) * 100) / Math.max(1, ...Object.values(obj)),
                                    ),
                                ) + '%',
                        }}
                    />
                    <span style={{ fontSize: 11, color: T.fg3 }}>{text(v)}</span>
                </div>
            ))}
        </Card>
    );
    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? 'repeat(2,1fr)' : 'repeat(4,1fr)',
                    gap: 8,
                }}
            >
                {text(metric('Work Items', a.work_items?.total))}
                {text(metric('Workflow Runs', a.runs?.total))}
                {text(
                    metric(
                        'Run Success Rate',
                        a.runs?.success_rate == null ? '—' : a.runs.success_rate + '%',
                    ),
                )}
                {text(metric('PatchSets', a.patchsets?.total))}
            </div>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : '1fr 1fr',
                    gap: 12,
                }}
            >
                {text(bars('Work Item Status', a.work_items?.by_status))}
                {text(bars('Run Status', a.runs?.by_status))}
                {text(bars('Task Status', a.tasks?.by_status))}
                {text(
                    bars('Quality Checks', {
                        total: a.quality_checks?.total,
                        pass_rate: a.quality_checks?.pass_rate ?? 0,
                    }),
                )}
            </div>
            <div style={{ fontSize: FS.hint, color: T.fg3 }}>
                {text('统计基于 LAEP 持久化数据；Pipeline 工单在完成同步前不纳入所有指标。')}
            </div>
        </div>
    );
}
export { Analytics };
