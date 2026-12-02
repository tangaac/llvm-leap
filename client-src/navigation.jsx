import React from 'react';
import { T } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';

const NAV_GROUPS = [
    { id: 'workspace', label: ['工作台', 'Workspace'], pages: ['dash', 'analytics'] },
    { id: 'delivery', label: ['研发交付', 'Delivery'], pages: ['issues', 'runs', 'review'] },
    { id: 'operations', label: ['会话与记录', 'Sessions & logs'], pages: ['sessions', 'logs'] },
    { id: 'automation', label: ['自动化配置', 'Automation'], pages: ['schedules', 'workflows'] },
    { id: 'knowledge', label: ['知识库', 'Knowledge'], pages: ['knowledge'] },
    { id: 'settings', label: ['设置', 'Settings'], pages: ['settings'] },
];

function WorkspaceNav() {
    const { view, setView, narrow } = useWorkspace();
    const { bi, lang, t } = useLanguage();
    const activeGroup = NAV_GROUPS.find((group) => group.pages.includes(view)) ?? NAV_GROUPS[0];
    const groupLabel = (group) => group.label[lang === 'en' ? 1 : 0];

    return (
        <nav
            aria-label={bi('主导航', 'Main navigation')}
            style={
                narrow
                    ? { borderBottom: `1px solid ${T.hairline}`, padding: '8px 14px' }
                    : {
                          borderRight: `1px solid ${T.hairline}`,
                          padding: '18px 10px',
                          overflowY: 'auto',
                      }
            }
        >
            <div
                style={{
                    display: 'flex',
                    flexDirection: narrow ? 'row' : 'column',
                    flexWrap: 'wrap',
                    gap: narrow ? 3 : 5,
                }}
            >
                {NAV_GROUPS.map((group) => (
                    <button
                        key={group.id}
                        type="button"
                        onClick={() => setView(group.pages[0])}
                        aria-current={group.id === activeGroup.id ? 'page' : undefined}
                        style={{
                            textAlign: 'left',
                            cursor: 'pointer',
                            fontSize: 13,
                            padding: narrow ? '5px 8px' : '8px 9px',
                            border: 'none',
                            borderLeft: `3px solid ${group.id === activeGroup.id ? T.accent : 'transparent'}`,
                            borderRadius: 4,
                            whiteSpace: 'nowrap',
                            fontWeight: group.id === activeGroup.id ? 650 : 400,
                            background: group.id === activeGroup.id ? T.active : 'transparent',
                            color: group.id === activeGroup.id ? T.fg : T.fg2,
                        }}
                    >
                        {groupLabel(group)}
                    </button>
                ))}
            </div>
            {activeGroup.pages.length > 1 && (
                <div
                    role="group"
                    aria-label={groupLabel(activeGroup)}
                    style={{
                        display: 'flex',
                        flexDirection: narrow ? 'row' : 'column',
                        flexWrap: 'wrap',
                        gap: 3,
                        marginTop: narrow ? 7 : 12,
                        paddingTop: narrow ? 7 : 10,
                        borderTop: `1px solid ${T.hairline}`,
                    }}
                >
                    {activeGroup.pages.map((page) => (
                        <button
                            key={page}
                            type="button"
                            onClick={() => setView(page)}
                            aria-current={page === view ? 'page' : undefined}
                            style={{
                                textAlign: 'left',
                                cursor: 'pointer',
                                fontSize: 12,
                                padding: narrow ? '5px 8px' : '6px 9px 6px 14px',
                                border: 'none',
                                borderRadius: 4,
                                whiteSpace: 'nowrap',
                                fontWeight: page === view ? 600 : 400,
                                background: page === view ? T.active : 'transparent',
                                color: page === view ? T.fg : T.fg3,
                            }}
                        >
                            {t(page)}
                        </button>
                    ))}
                </div>
            )}
        </nav>
    );
}

export { NAV_GROUPS, WorkspaceNav };
