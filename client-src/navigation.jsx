import React from 'react';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';

const GROUPS = [
    { id: 'dash', label: ['待办', 'Inbox'], views: ['dash'] },
    { id: 'issues', label: ['研发交付', 'Delivery'], views: ['issues', 'runs', 'review'] },
    {
        id: 'automations',
        label: ['平台管理', 'Manage'],
        views: ['automations', 'schedules', 'workflows', 'operations', 'knowledge', 'settings'],
    },
];

const OPERATIONS = ['sessions', 'logs', 'analytics'];
const VIEW_NAMES = {
    dash: ['待办工作台', 'Work inbox'],
    issues: ['工单', 'Work items'],
    runs: ['运行', 'Runs'],
    review: ['待审查', 'Review queue'],
    automations: ['自动化', 'Automations'],
    schedules: ['既有调度', 'Existing schedules'],
    workflows: ['工作流', 'Workflows'],
    operations: ['运行记录', 'Activity'],
    knowledge: ['知识库', 'Knowledge'],
    settings: ['设置', 'Settings'],
    sessions: ['会话', 'Sessions'],
    logs: ['事件与审计', 'Events & audit'],
    analytics: ['统计', 'Analytics'],
};

function useWorkspaceNavigation() {
    const { view, setView } = useWorkspace();
    const { bi } = useLanguage();
    const current = OPERATIONS.includes(view) ? 'operations' : view;
    const group = GROUPS.find(({ views }) => views.includes(current)) ?? GROUPS[0];
    return {
        current,
        group,
        name: (id) => bi(...VIEW_NAMES[id]),
        navigate(id) {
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
                    onClick={() => {
                        if (group.id !== id) navigate(id);
                    }}
                >
                    {bi(...label)}
                </button>
            ))}
        </nav>
    );
}

function WorkspaceRail() {
    const { view } = useWorkspace();
    const { navigate, name } = useWorkspaceNavigation();
    const { bi } = useLanguage();
    return <nav className="laep-workspace-rail" aria-label={bi('工作台导航', 'Workspace navigation')}>
        {GROUPS.map(({ id, label, views }) => <section key={id} aria-label={bi(...label)}>
            {views.length > 1 && <h2>{bi(...label)}</h2>}
            {views.flatMap((id) => id === 'operations' ? OPERATIONS : [id]).map((id) =>
                <button key={id} type="button" aria-current={view === id ? 'page' : undefined}
                    onClick={() => navigate(id)}>{name(id)}</button>)}
        </section>)}
    </nav>;
}

function WorkspaceSections() {
    const { current, group, navigate, name } = useWorkspaceNavigation();
    const { bi } = useLanguage();
    if (group.views.length < 2) return null;
    return (
        <nav
            className="laep-mobile-sections flex flex-wrap gap-x-[18px] gap-y-1 px-[var(--wb-space)] border-t border-line"
            aria-label={bi(...group.label)}
        >
            {group.views.map((id) => (
                <button
                    key={id}
                    type="button"
                    aria-current={current === id ? 'page' : undefined}
                    onClick={() => navigate(id)}
                    className="border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap pt-2 px-[2px] pb-2 border-b-2 border-transparent rounded-none text-muted font-medium transition-[color,border-color] duration-[120ms] hover:text-ink aria-[current]:text-ink aria-[current]:border-accent aria-[current]:font-semibold"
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
        <nav
            className="laep-mobile-operations inline-flex items-center flex-wrap gap-0.5 p-[3px] mx-[var(--wb-space)] my-2 bg-inset border border-line rounded-lg max-w-full"
            aria-label={name('operations')}
        >
            {OPERATIONS.map((id) => (
                <button
                    key={id}
                    type="button"
                    aria-current={view === id ? 'page' : undefined}
                    onClick={() => setView(id)}
                    className="border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap py-[5px] px-2.5 text-muted rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-[120ms] hover:text-ink aria-[current]:bg-paper aria-[current]:text-ink aria-[current]:font-semibold aria-[current]:shadow-[var(--wb-shadow-seg)]"
                >
                    {name(id)}
                </button>
            ))}
        </nav>
    );
}

export { OperationsNav, WorkspaceNav, WorkspaceRail, WorkspaceSections, useWorkspaceNavigation };
