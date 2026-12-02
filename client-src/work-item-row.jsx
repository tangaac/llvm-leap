import React from 'react';
import { T, TYPO, PAD } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Pill, PriorityChip, TagChip } from './components.jsx';

// compact：仪表盘上的一行摘要。标题、优先级、状态同排一行，其余元信息压到第二行。
function WorkItemRow({ item: w, compact = false }) {
    const { bi, relTime, kindLabel } = useLanguage();
    const { openWorkItem } = useWorkspace();
    const metaText = [kindLabel(w.kind), relTime(w.updated_at)].filter(Boolean).join(' · ');
    const title = (
        <button
            type="button"
            onClick={() => openWorkItem(w.id)}
            style={{
                background: 'transparent',
                padding: 0,
                border: 0,
                color: T.link,
                cursor: 'pointer',
                textAlign: 'left',
                ...TYPO.body,
                fontWeight: 600,
                overflowWrap: 'anywhere',
            }}
        >
            {w.title}
        </button>
    );

    if (compact) {
        return (
            <div
                style={{
                    borderTop: `1px solid ${T.hairline}`,
                    padding: '7px 0',
                    display: 'flex',
                    gap: 8,
                    alignItems: 'baseline',
                    flexWrap: 'wrap',
                }}
            >
                <span style={{ flex: '1 1 200px', minWidth: 0 }}>{title}</span>
                <PriorityChip priority={w.priority} />
                <Pill s={w.status} />
                <div
                    style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        flex: '1 1 100%',
                        color: T.fg2,
                        fontSize: 12,
                    }}
                >
                    <span>{metaText}</span>
                    {(w.subsystem_tags ?? []).map((tag) => (
                        <TagChip key={tag} tag={tag} compact />
                    ))}
                </div>
            </div>
        );
    }

    return (
        <div
            style={{
                borderTop: `1px solid ${T.hairline}`,
                padding: PAD.row,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
            }}
        >
            <div style={{ flex: '1 1 150px', minWidth: 0 }}>
                {title}
                <div style={{ color: T.fg2, fontSize: 12, marginTop: 3 }}>{metaText}</div>
                <div
                    style={{
                        display: 'flex',
                        gap: 5,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        marginTop: 6,
                    }}
                >
                    <PriorityChip priority={w.priority} />
                    {(w.subsystem_tags ?? []).map((tag) => (
                        <TagChip key={tag} tag={tag} />
                    ))}
                </div>
                {w.workspace_path && (
                    <span title={w.workspace_path} style={{ color: T.fg2, ...TYPO.meta }}>
                        {bi('⌂ 隔离工作区', '⌂ Isolated workspace')}
                    </span>
                )}
            </div>
            <Pill s={w.status} />
        </div>
    );
}

export { WorkItemRow };
