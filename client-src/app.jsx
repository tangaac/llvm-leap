import React, { useEffect, useRef } from 'react';
import { LanguageProvider, useLanguage } from './language.jsx';
import { WorkspaceProvider, useWorkspace } from './workspace-state.js';
import { Overview } from './overview.jsx';
import { IssueList } from './issue-list.jsx';
import { IssueDetail } from './issue-detail.jsx';
import { CreateWorkItem } from './create-work-item.jsx';
import { Runs } from './runs.jsx';
import { Settings } from './settings.jsx';
import { Schedules } from './schedules.jsx';
import { Analytics } from './analytics.jsx';
import { Knowledge } from './knowledge.jsx';
import { Observability } from './observability.jsx';
import { Workflows } from './workflows.jsx';
import { PrimButton, LaepStyles, Skeleton } from './components.jsx';
import { PatchReviewView } from './patch-review.jsx';
import { Sessions } from './sessions.jsx';
import {
    OperationsNav,
    WorkspaceNav,
    WorkspaceSections,
    useWorkspaceNavigation,
} from './navigation.jsx';
import { HostProvider } from './host.jsx';
import { DiffViewerProvider } from './diff-viewer.jsx';
import { WorkbenchStyles } from './workbench-styles.jsx';

const VIEWS = {
    dash: Overview,
    runs: Runs,
    analytics: Analytics,
    knowledge: Knowledge,
    logs: Observability,
    settings: Settings,
    workflows: Workflows,
    review: PatchReviewView,
    schedules: Schedules,
    sessions: Sessions,
};

export function App({ ctx }) {
    return (
        <HostProvider ctx={ctx}>
            <LanguageProvider>
                <DiffViewerProvider>
                    <WorkspaceProvider>
                        <WorkspaceShell />
                    </WorkspaceProvider>
                </DiffViewerProvider>
            </LanguageProvider>
        </HostProvider>
    );
}

function WorkspaceShell() {
    const {
        packs,
        activePack,
        setActivePack,
        refreshing,
        failures,
        data,
        view,
        selectedWorkItem,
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
    const main = useRef(null);
    const utilities = useRef(null);
    const loading = refreshing && !failures.length && !Object.keys(data).length;
    const isIssue = view === 'issues' && Boolean(selectedWorkItem);
    const Screen = VIEWS[view];

    useEffect(() => {
        if (main.current) main.current.scrollTop = 0;
    }, [view, selectedWorkItem]);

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
        <div ref={panelRef} className="laep-panel laep-workbench">
            <LaepStyles />
            <WorkbenchStyles />
            <header className="laep-toolbar">
                <button
                    type="button"
                    className="laep-brand"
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
                    <details ref={utilities} className="laep-utilities">
                        <summary
                            title={bi('工作台选项', 'Workbench options')}
                            aria-label={bi('工作台选项', 'Workbench options')}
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
                        <div className="laep-utilities-menu">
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
            <main ref={main} className="laep-workbench-main">
                <div className="laep-page">
                    <WorkspaceSections />
                    {(!isIssue || !issueDetail) && (
                        <div className="laep-page-heading">
                            <h1>{isIssue ? t('detail') : name(current)}</h1>
                            <div className="laep-heading-tools">
                                {view === 'dash' && health && (
                                    <span
                                        className="laep-health"
                                        data-offline={health.ok ? undefined : 'true'}
                                        title={t('apiLiveness')}
                                    >
                                        <i aria-hidden="true" />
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
                        <details className="laep-fetch-error">
                            <summary>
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
                    {loading ? (
                        <Skeleton rows={5} height={18} />
                    ) : view === 'issues' ? (
                        <>
                            <div hidden={isIssue}>
                                <IssueList />
                            </div>
                            {isIssue && <IssueDetail key={selectedWorkItem} />}
                        </>
                    ) : (
                        Screen && <Screen key={view} />
                    )}
                </div>
            </main>
            <div role="status" aria-live="polite" className={toast ? 'laep-toast' : undefined} hidden={!toast}>
                {toast || ''}
            </div>
            <CreateWorkItem />
        </div>
    );
}
