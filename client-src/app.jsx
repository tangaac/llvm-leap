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
import { PrimButton, Skeleton } from './components.jsx';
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
    schedules: Schedules,
    sessions: Sessions,
};

export function App({ ctx, onBack }) {
    return (
        <HostProvider ctx={ctx}>
            <LanguageProvider>
                <DiffViewerProvider>
                    <WorkspaceProvider>
                        <WorkspaceShell onBack={onBack} />
                    </WorkspaceProvider>
                </DiffViewerProvider>
            </LanguageProvider>
        </HostProvider>
    );
}

function WorkspaceShell({ onBack }) {
    const {
        packs,
        activePack,
        setActivePack,
        refreshing,
        failures,
        loadingView,
        view,
        selectedWorkItem,
        issueDetail,
        panelRef,
        refresh,
        busy,
        setCreating,
        toast,
        health,
    } = useWorkspace();
    const { bi, lang, t, setLanguage } = useLanguage();
    const { current, group, name } = useWorkspaceNavigation();
    const main = useRef(null);
    const isIssue = view === 'issues' && Boolean(selectedWorkItem);
    const Screen = VIEWS[view];

    useEffect(() => {
        if (main.current) main.current.scrollTop = 0;
    }, [view, selectedWorkItem]);


    return (
        <div ref={panelRef} className="laep-panel laep-workbench">
            <TailwindStyles />
            <header className="laep-header">
                <div className="laep-toolbar">
                    <PrimButton variant="text" onClick={onBack}>
                        <span aria-hidden="true">‹</span> {bi('返回 DSH', 'Back to DSH')}
                    </PrimButton>
                    <WorkspaceNav />
                    <div className="laep-toolbar-actions">
                        <PrimButton
                            onClick={() => refresh()}
                            disabled={busy != null || refreshing}
                        >
                            {refreshing ? bi('刷新中…', 'Refreshing…') : t('refresh')}
                        </PrimButton>
                        <PrimButton onClick={() => setLanguage(lang === 'zh' ? 'en' : 'zh')}>
                            {lang === 'zh' ? 'English' : '简体中文'}
                        </PrimButton>
                        <PrimButton variant="primary" onClick={() => setCreating(true)}>
                            <span aria-hidden="true">＋</span>
                            {t('newWorkItem')}
                        </PrimButton>
                    </div>
                </div>
                <WorkspaceSections />
                {current === 'operations' && <OperationsNav />}
            </header>
            <main ref={main} className="flex-1 min-h-0 overflow-auto [scrollbar-gutter:stable]">
                <div className="w-full max-w-[1380px] mx-auto pt-5 pb-14 px-[var(--wb-space)]">
                    {(!isIssue || !issueDetail) && (
                        <div className="flex items-center gap-3 flex-wrap mb-[18px]">
                            <h1 className="text-[clamp(20px,2.5vw,26px)] leading-[1.26] m-0 font-bold [overflow-wrap:anywhere] tracking-[-0.02em]">{isIssue ? t('detail') : name(current)}</h1>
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
                            <PrimButton onClick={() => refresh()} disabled={busy != null || refreshing}>
                                {bi('重新加载', 'Reload data')}
                            </PrimButton>
                        </details>
                    )}
                    {loadingView ? (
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
