import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { Card, PrimButton, EmptyState } from './components.jsx';
import { T, FS, PAD, mono } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

// worktree 对账卡（P3，可观测性页）：孤儿检测 + 宽限期 + 手动回收。
// 回收走服务端三重护栏（referenced/dirty/grace，platform/runtime/
// workspace.js），拒绝会带 reason —— 原样展示，不猜。
function WorktreeAudit() {
    const { worktreeAudit, busy, reloadWorktreeAudit, act } = useWorkspace();
    const { t, lang, text } = useLanguage();
    const { api } = useHost();
    const audit = worktreeAudit;
    const stats = audit?.stats;
    const statusView = (e) => {
        if (e.status === 'referenced')
            return [t('wtStatusReferenced'), T.ok, e.referenced_by ?? ''];
        if (e.status === 'orphan_dirty')
            return [t('wtStatusOrphanDirty'), T.err, t('wtOrphanDirtyHint')];
        const left = e.grace_remaining_days;
        return [
            t('wtStatusOrphan'),
            T.warn,
            left != null && left > 0
                ? lang === 'zh'
                    ? `${left} 天后可回收`
                    : `reclaimable in ${left}d`
                : '',
        ];
    };
    return (
        <Card
            title={[t('wtAuditTitle'), stats ? ` (${stats.total})` : '']}
            extra={
                <PrimButton disabled={busy != null} onClick={() => reloadWorktreeAudit()}>
                    {text('刷新')}
                </PrimButton>
            }
        >
            {stats && (
                <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 8 }}>
                    {text(
                        lang === 'zh'
                            ? `共 ${stats.total} · 引用中 ${stats.referenced} · 孤儿 ${stats.orphans} · 脏孤儿 ${stats.orphan_dirty} · 可回收 ${stats.reclaimable} · 宽限期 ${stats.grace_days} 天`
                            : `total ${stats.total} · referenced ${stats.referenced} · orphans ${stats.orphans} · dirty ${stats.orphan_dirty} · reclaimable ${stats.reclaimable} · grace ${stats.grace_days}d`,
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
                                borderTop: `1px solid ${T.borderSoft}`,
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
                                    {text(e.path)}
                                </span>
                                <span style={{ fontSize: FS.meta, color, fontWeight: 600 }}>
                                    {text(label)}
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
                                                await reloadWorktreeAudit();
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
                                {text(
                                    [
                                        e.branch ? e.branch : null,
                                        note || null,
                                        e.referenced_by || null,
                                    ]
                                        .filter(Boolean)
                                        .join(' · '),
                                )}
                            </div>
                        </div>
                    );
                })
            )}
        </Card>
    );
}
export { WorktreeAudit };
