import React from 'react';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';

const GROUPS = [
    { id: 'dash', label: ['待办', 'Inbox'], views: ['dash'] },
    { id: 'issues', label: ['研发交付', 'Delivery'], views: ['issues', 'runs', 'review'] },
    {
        id: 'schedules',
        label: ['平台管理', 'Manage'],
        views: ['schedules', 'workflows', 'operations', 'knowledge', 'settings'],
    },
];

const OPERATIONS = ['sessions', 'logs', 'analytics'];
const VIEW_NAMES = {
    dash: ['待办工作台', 'Work inbox'],
    issues: ['工单', 'Work items'],
    runs: ['运行', 'Runs'],
    review: ['补丁审查', 'Patch review'],
    schedules: ['调度', 'Schedules'],
    workflows: ['工作流', 'Workflows'],
    operations: ['运行记录', 'Activity'],
    knowledge: ['知识库', 'Knowledge'],
    settings: ['设置', 'Settings'],
    sessions: ['会话', 'Sessions'],
    logs: ['事件与审计', 'Events & audit'],
    analytics: ['统计', 'Analytics'],
};

function useWorkspaceNavigation() {
    const { view, setView, setSelectedWorkItem } = useWorkspace();
    const { bi } = useLanguage();
    const current = OPERATIONS.includes(view) ? 'operations' : view;
    const group = GROUPS.find(({ views }) => views.includes(current)) ?? GROUPS[0];
    return {
        current,
        group,
        name: (id) => bi(...VIEW_NAMES[id]),
        navigate(id) {
            if (id === 'issues') setSelectedWorkItem(null);
            setView(id === 'operations' ? 'sessions' : id);
        },
    };
}

function WorkspaceNav() {
    const { group, navigate } = useWorkspaceNavigation();
    const { bi } = useLanguage();
    return (
        <nav className="laep-primary-nav" aria-label={bi('工作台主导航', 'Workbench navigation')}>
            {GROUPS.map(({ id, label }) => (
                <button
                    key={id}
                    type="button"
                    aria-current={group.id === id ? 'page' : undefined}
                    onClick={() => navigate(id)}
                >
                    {bi(...label)}
                </button>
            ))}
        </nav>
    );
}

function WorkspaceSections() {
    const { current, group, navigate, name } = useWorkspaceNavigation();
    const { bi } = useLanguage();
    if (group.views.length < 2) return null;
    return (
        <nav className="laep-section-nav" aria-label={bi(...group.label)}>
            {group.views.map((id) => (
                <button
                    key={id}
                    type="button"
                    aria-current={current === id ? 'page' : undefined}
                    onClick={() => navigate(id)}
                >
                    {name(id)}
                </button>
            ))}
        </nav>
    );
}

function OperationsNav() {
    const { view, setView } = useWorkspace();
    const { name } = useWorkspaceNavigation();
    return (
        <nav className="laep-segments" aria-label={name('operations')}>
            {OPERATIONS.map((id) => (
                <button
                    key={id}
                    type="button"
                    aria-current={view === id ? 'page' : undefined}
                    onClick={() => setView(id)}
                >
                    {name(id)}
                </button>
            ))}
        </nav>
    );
}

export { OperationsNav, WorkspaceNav, WorkspaceSections, useWorkspaceNavigation };
