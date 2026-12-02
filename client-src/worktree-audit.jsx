import React, { useCallback, useEffect, useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { Section, PrimButton, EmptyState } from './components.jsx';
import { T, FS, PAD, mono } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

// worktree 对账卡（可观测性页）：孤儿检测 + 宽限期 + 手动回收。
function WorktreeAudit() {
    const { busy, act } = useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();
    const [audit, setAudit] = useState(null);

    const reload = useCallback(async () => {
        try {
            setAudit(await api('worktrees/audit'));
        } catch {
            /* 下次刷新再试 */
        }
    }, [api]);

    useEffect(() => {
        reload();
    }, [reload]);

    const stats = audit?.stats;
    const statusView = (e) => {
        if (e.status === 'referenced')
            return [t('wtStatusReferenced'), T.ok, e.referenced_by ?? ''];
        if (e.status === 'orphan_dirty') {
            return [t('wtStatusOrphanDirty'), T.err, t('wtOrphanDirtyHint')];
        }
        const left = e.grace_remaining_days;
        return [
            t('wtStatusOrphan'),
            T.warn,
            left != null && left > 0 ? bi(`${left} 天后可回收`, `reclaimable in ${left}d`) : '',
        ];
    };

    return (
        <Section
            title={t('wtAuditTitle')}
            count={stats?.total}
            extra={
                <PrimButton variant="text" disabled={busy != null} onClick={reload}>
                    {t('refresh')}
                </PrimButton>
            }
        >
            {stats && (
                <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                    {bi(
                        `共 ${stats.total} · 引用中 ${stats.referenced} · 孤儿 ${stats.orphans} · 脏孤儿 ${stats.orphan_dirty} · 可回收 ${stats.reclaimable} · 宽限期 ${stats.grace_days} 天`,
                        `total ${stats.total} · referenced ${stats.referenced} · orphans ${stats.orphans} · dirty ${stats.orphan_dirty} · reclaimable ${stats.reclaimable} · grace ${stats.grace_days}d`,
                    )}
                </div>
            )}
            {!audit ? (
                <EmptyState>{t('wtAuditEmpty')}</EmptyState>
            ) : audit.entries.length === 0 ? (
                <EmptyState>—</EmptyState>
            ) : (
                audit.entries.map((e) => {
                    const [label, color, note] = statusView(e);
                    return (
                        <div
                            key={e.path}
                            style={{
                                borderTop: `1px solid ${T.hairline}`,
                                padding: PAD.rowSub,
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
                                <span
                                    style={{
                                        ...mono,
                                        fontSize: 10,
                                        color: T.fg2,
                                        flex: 1,
                                        minWidth: 0,
                                        overflowWrap: 'anywhere',
                                    }}
                                >
                                    {e.path}
                                </span>
                                <span style={{ fontSize: FS.meta, color, fontWeight: 600 }}>
                                    {label}
                                </span>
                                {e.status === 'orphan' && e.reclaimable && (
                                    <PrimButton
                                        disabled={busy != null}
                                        onClick={() =>
                                            act('wt:reclaim:' + e.path, async () => {
                                                const out = await api('worktrees/reclaim', {
                                                    method: 'POST',
                                                    body: { path: e.path },
                                                });
                                                await reload();
                                                return {
                                                    summary: out.ok
                                                        ? t('wtReclaimed')
                                                        : `${t('wtReclaimBtn')} → ${out.reason}`,
                                                };
                                            })
                                        }
                                    >
                                        {t('wtReclaimBtn')}
                                    </PrimButton>
                                )}
                            </div>
                            <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 2 }}>
                                {[e.branch || null, note || null, e.referenced_by || null]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </div>
                        </div>
                    );
                })
            )}
        </Section>
    );
}

export { WorktreeAudit };
