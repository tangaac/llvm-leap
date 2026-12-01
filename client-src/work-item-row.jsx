import React from 'react';
import { T, PRIORITY_META, PAD, KIND_LABEL, PRIO_COLOR } from './styles.js';

import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Pill } from './components.jsx';

function WorkItemRow({ item: w }) {
    const { lang, text, relTime } = useLanguage();
    const { openWorkItem } = useWorkspace();
    const priority = PRIORITY_META[w.priority] ?? PRIORITY_META.P2;
    const priorityName = lang === 'zh' ? priority[0] : priority[2];
    const priorityHelp = lang === 'zh' ? priority[1] : priority[3];
    return (
        <div
            key={w.id}
            style={{
                borderTop: `1px solid ${T.borderSoft}`,
                padding: PAD.row,
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                flexWrap: 'wrap',
            }}
        >
            <div style={{ flex: '1 1 150px', minWidth: 0 }}>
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
                        fontSize: 14,
                        fontWeight: 650,
                        overflowWrap: 'anywhere',
                    }}
                >
                    {text(w.title)}
                </button>
                <div style={{ color: T.fg2, fontSize: 12, marginTop: 3 }}>
                    {text(
                        [KIND_LABEL[w.kind] ?? w.kind, relTime(w.updated_at)]
                            .filter(Boolean)
                            .join(' · '),
                    )}
                </div>
                <div
                    style={{
                        display: 'flex',
                        gap: 5,
                        flexWrap: 'wrap',
                        alignItems: 'center',
                        marginTop: 6,
                    }}
                >
                    <span
                        title={priorityHelp}
                        style={{
                            display: 'inline-flex',
                            gap: 5,
                            alignItems: 'center',
                            border: `1px solid ${PRIO_COLOR[w.priority] ?? T.border}`,
                            borderRadius: 999,
                            padding: '2px 8px',
                            color: PRIO_COLOR[w.priority] ?? T.fg2,
                            fontSize: 11,
                            fontWeight: 650,
                        }}
                    >
                        {`${w.priority} · ${priorityName}`}
                    </span>
                    {(w.subsystem_tags ?? []).map((tag) => (
                        <span
                            key={tag}
                            style={{
                                borderRadius: 999,
                                background: T.layer2,
                                color: T.fg2,
                                padding: '2px 8px',
                                fontSize: 10,
                            }}
                        >
                            {text(tag)}
                        </span>
                    ))}
                </div>
                {w.workspace_path && (
                    <span title={w.workspace_path} style={{ color: T.fg2, fontSize: 11 }}>
                        {text('⌂ 隔离工作区')}
                    </span>
                )}
            </div>
            <Pill s={w.status} />
        </div>
    );
}
export { WorkItemRow };
