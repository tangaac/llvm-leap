import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { LanguageProvider, useLanguage } from './language.jsx';
import { WorkspaceProvider, useWorkspace } from './workspace-state.js';
import { Overview } from './overview.jsx';
import { IssueList } from './issue-list.jsx';
import { IssueDetail } from './issue-detail.jsx';
import { CreateWorkItem } from './create-work-item.jsx';
import { Runs } from './runs.jsx';
import { Settings } from './settings.jsx';
import { Automations } from './automations.jsx';
import { Schedules } from './schedules.jsx';
import { Analytics } from './analytics.jsx';
import { Knowledge } from './knowledge.jsx';
import { Observability } from './observability.jsx';
import { Workflows } from './workflows.jsx';
import { PrimButton, Skeleton } from './components.jsx';
import { PatchReviewView } from './patch-review.jsx';
import { DeliverySessionDrawer, Sessions } from './sessions.jsx';
import {
    OperationsNav,
    WorkspaceNav,
    WorkspaceRail,
    WorkspaceSections,
    useWorkspaceNavigation,
} from './navigation.jsx';
import { HostProvider } from './host.jsx';
import { TailwindStyles } from './tailwind-styles.jsx';

const VIEWS = {
    dash: Overview,
    runs: Runs,
    analytics: Analytics,
    knowledge: Knowledge,
    logs: Observability,
    settings: Settings,
    workflows: Workflows,
    review: PatchReviewView,
    automations: Automations,
    schedules: Schedules,
    sessions: Sessions,
};

export function App({ onBack }) {
    return (
        <HostProvider>
            <LanguageProvider>
                <WorkspaceProvider>
                    <WorkspaceShell onBack={onBack} />
                </WorkspaceProvider>
            </LanguageProvider>
        </HostProvider>
    );
}

function WorkspaceShell({ onBack }) {
    const {
        narrow,
        packs,
        activePack,
        setActivePack,
        refreshing,
        failures,
        data,
        view,
        selectedWorkItem,
        queueReturn,
        mainScrollRef,
        issueDetail,
        panelRef,
        refresh,
        busy,
        setCreating,
        toast,
        health,
        setView,
    } = useWorkspace();
    const { bi, lang, t, setLanguage } = useLanguage();
    const { current, group, name } = useWorkspaceNavigation();
    const main = mainScrollRef;
    const utilities = useRef(null);
    const loading = refreshing && !failures.length && !Object.keys(data).length;
    const isIssue = Boolean(selectedWorkItem);
    const Screen = view === 'issues' ? IssueList : VIEWS[view];

    useLayoutEffect(() => {
        const scroller = main.current;
        if (!scroller) return;
        const previous = !isIssue && queueReturn.current;
        scroller.scrollTop = previous?.top ?? 0;
        if (previous?.list?.isConnected) previous.list.scrollTop = previous.listTop;
        if (previous?.focus?.isConnected) previous.focus.focus({ preventScroll: true });
        else if (isIssue) scroller.querySelector('[data-detail-back]')?.focus({ preventScroll: true });
        if (!isIssue) queueReturn.current = null;
    }, [isIssue, selectedWorkItem, view, main, queueReturn]);

    useEffect(() => {
        const closeOnOutside = (event) => {
            const menu = utilities.current;
            if (menu?.open && !menu.contains(event.target)) menu.open = false;
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape' && utilities.current?.open) utilities.current.open = false;
        };
        document.addEventListener('pointerdown', closeOnOutside);
        document.addEventListener('keydown', closeOnEscape);
        return () => {
            document.removeEventListener('pointerdown', closeOnOutside);
            document.removeEventListener('keydown', closeOnEscape);
        };
    }, []);

    return (
        <div ref={panelRef} className="laep-panel laep-workbench" data-narrow={narrow}>
            <TailwindStyles />
            <header className="laep-toolbar">
                {onBack && (
                    <PrimButton
                        variant="text"
                        onClick={onBack}
                        title={bi('返回 DSH 会话', 'Back to DSH')}
                    >
                        <span aria-hidden="true">‹</span> {bi('返回 DSH', 'Back to DSH')}
                    </PrimButton>
                )}
                <button
                    type="button"
                    className="laep-brand flex items-center gap-2 px-[2px] py-1 text-[14px] font-bold tracking-[0.01em] border-0 bg-transparent text-inherit [font:inherit] cursor-pointer whitespace-nowrap"
                    onClick={() => setView('dash')}
                    aria-label={name('dash')}
                >
                    <span aria-hidden="true" className="laep-brand-glyph">
                        <i />
                        <i />
                        <i />
                    </span>
                    LAEP
                </button>
                <WorkspaceNav />
                <div className="laep-toolbar-actions">
                    <details ref={utilities} className="relative">
                        <summary
                            title={bi('工作台选项', 'Workbench options')}
                            aria-label={bi('工作台选项', 'Workbench options')}
                            className="list-none cursor-pointer inline-flex items-center justify-center min-w-[30px] h-[28px] px-[7px] border border-line-strong rounded-inner text-muted bg-transparent transition-[background-color,color,border-color] duration-[120ms] hover:bg-hover hover:text-ink open:bg-hover open:text-ink [&::-webkit-details-marker]:hidden"
                        >
                            <svg
                                width="15"
                                height="15"
                                viewBox="0 0 16 16"
                                fill="currentColor"
                                aria-hidden="true"
                            >
                                <circle cx="3.2" cy="8" r="1.35" />
                                <circle cx="8" cy="8" r="1.35" />
                                <circle cx="12.8" cy="8" r="1.35" />
                            </svg>
                        </summary>
                        <div className="absolute z-10 grid gap-1 min-w-[122px] p-1.5 bg-paper border border-line-strong rounded-[9px] shadow-[var(--wb-shadow-popover)] top-[calc(100%+6px)] right-0">
                            <PrimButton
                                onClick={() => {
                                    utilities.current.open = false;
                                    refresh();
                                }}
                                disabled={busy != null || refreshing}
                            >
                                {t('refresh')}
                            </PrimButton>
                            <PrimButton
                                onClick={() => {
                                    utilities.current.open = false;
                                    setLanguage(lang === 'zh' ? 'en' : 'zh');
                                }}
                            >
                                {lang === 'zh' ? 'English' : '简体中文'}
                            </PrimButton>
                        </div>
                    </details>
                    <PrimButton
                        variant={group.id === 'dash' || group.id === 'issues' ? 'primary' : 'outline'}
                        onClick={() => setCreating(true)}
                    >
                        <span aria-hidden="true">＋</span>
                        {t('newWorkItem')}
                    </PrimButton>
                </div>
            </header>
            <div className="laep-workspace-layout">
                <WorkspaceRail />
                <main ref={main} className="laep-workspace-main">
                    <div className="laep-page-frame">
                        <WorkspaceSections />
                        {(!isIssue || !issueDetail) && (
                            <div className="laep-page-heading">
                                <h1 className="text-[clamp(22px,2.8vw,32px)] leading-[1.26] m-0 font-bold [overflow-wrap:anywhere] tracking-[-0.02em]">{isIssue ? t('detail') : name(view)}</h1>
                                <div className="flex items-center gap-2 ms-auto">
                                    {view === 'dash' && health && (
                                        <span
                                            title={t('apiLiveness')}
                                            className={
                                                health.ok
                                                    ? 'inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap py-[3px] px-[9px] rounded-full bg-paper border border-line text-muted'
                                                    : 'inline-flex items-center gap-1.5 text-[12px] whitespace-nowrap py-[3px] px-[9px] rounded-full bg-err-soft border border-[color-mix(in_srgb,var(--wb-error)_30%,transparent)] text-err'
                                            }
                                        >
                                            <i
                                                aria-hidden="true"
                                                className={`block w-1.5 h-1.5 rounded-full ${health.ok ? 'bg-ok' : 'bg-err'}`}
                                            />
                                            {health.ok
                                                ? bi('API 已连接', 'API connected')
                                                : bi('API 暂不可用', 'API unavailable')}
                                        </span>
                                    )}
                                    {packs.length > 1 &&
                                        (group.id === 'issues' || view === 'workflows') && (
                                            <select
                                                className="laep-select"
                                                aria-label={bi('按领域筛选', 'Filter by domain')}
                                                value={activePack}
                                                onChange={(event) => setActivePack(event.target.value)}
                                            >
                                                <option value="all">
                                                    {bi('全部领域', 'All domains')}
                                                </option>
                                                {packs.map((pack) => (
                                                    <option key={pack.id} value={pack.id}>
                                                        {pack.name}
                                                    </option>
                                                ))}
                                            </select>
                                        )}
                                </div>
                            </div>
                        )}
                        {failures.length > 0 && (
                            <details className="border-l-[3px] border-err rounded-r-[8px] px-3.5 py-2.5 mb-4 bg-err-soft [overflow-wrap:anywhere]">
                                <summary className="text-err cursor-pointer font-semibold">
                                    {bi('部分数据加载失败', 'Some data could not be loaded')}
                                </summary>
                                <ul>
                                    {failures.map((failure) => (
                                        <li key={failure}>{failure}</li>
                                    ))}
                                </ul>
                                <PrimButton onClick={() => refresh()}>
                                    {bi('重新加载', 'Reload data')}
                                </PrimButton>
                            </details>
                        )}
                        {current === 'operations' && <OperationsNav />}
                        <div hidden={isIssue}>
                            {loading ? <Skeleton rows={5} height={18} /> : Screen && <Screen key={view} />}
                        </div>
                        {isIssue && <IssueDetail key={selectedWorkItem} />}
                    </div>
                </main>
            </div>
            <div role="status" aria-live="polite" className={toast ? 'laep-toast' : undefined} hidden={!toast}>
                {toast || ''}
            </div>
            <DeliverySessionDrawer />
            <CreateWorkItem />
        </div>
    );
}
