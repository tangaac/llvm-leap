import React from 'react';
import { T } from './styles.js';
import { useLanguage } from './language.jsx';

const NAV_GROUPS = [
    { id: 'workspace', label: ['工作台', 'Workspace'], pages: ['dash', 'analytics'] },
    {
        id: 'delivery',
        label: ['研发交付', 'Delivery'],
        pages: ['issues', 'runs', 'review'],
    },
    {
        id: 'operations',
        label: ['会话与记录', 'Sessions & logs'],
        pages: ['sessions', 'logs'],
    },
    {
        id: 'automation',
        label: ['自动化配置', 'Automation'],
        pages: ['schedules', 'workflows'],
    },
    { id: 'knowledge', label: ['知识库', 'Knowledge'], pages: ['knowledge'] },
    { id: 'settings', label: ['设置', 'Settings'], pages: ['settings'] },
];

function WorkspaceNav({ view, setView, narrow, lang, t }) {
    const { text } = useLanguage();
    const navView = view === 'team' ? 'workflows' : view;
    const activeGroup = NAV_GROUPS.find((group) => group.pages.includes(navView)) ?? NAV_GROUPS[0];
    return (
        <nav
            aria-label={lang === 'zh' ? '主导航' : 'Main navigation'}
            style={
                narrow
                    ? { borderBottom: `1px solid ${T.borderSoft}`, padding: '8px 14px' }
                    : {
                          borderRight: `1px solid ${T.borderSoft}`,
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
                            background: group.id === activeGroup.id ? T.layer2 : 'transparent',
                            color: group.id === activeGroup.id ? T.fg : T.fg2,
                        }}
                    >
                        {text(group.label[lang === 'en' ? 1 : 0])}
                    </button>
                ))}
            </div>
            {activeGroup.pages.length > 1 && (
                <div
                    role="group"
                    aria-label={activeGroup.label[lang === 'en' ? 1 : 0]}
                    style={{
                        display: 'flex',
                        flexDirection: narrow ? 'row' : 'column',
                        flexWrap: 'wrap',
                        gap: 3,
                        marginTop: narrow ? 7 : 12,
                        paddingTop: narrow ? 7 : 10,
                        borderTop: `1px solid ${T.borderSoft}`,
                    }}
                >
                    {activeGroup.pages.map((page) => (
                        <button
                            key={page}
                            type="button"
                            onClick={() => setView(page)}
                            aria-current={page === navView ? 'page' : undefined}
                            style={{
                                textAlign: 'left',
                                cursor: 'pointer',
                                fontSize: 12,
                                padding: narrow ? '5px 8px' : '6px 9px 6px 14px',
                                border: 'none',
                                borderRadius: 4,
                                whiteSpace: 'nowrap',
                                fontWeight: page === navView ? 600 : 400,
                                background: page === navView ? T.layer1 : 'transparent',
                                color: page === navView ? T.fg : T.fg3,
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

// ---------------------------------------------------------------- app

export { NAV_GROUPS, WorkspaceNav };
