import React from 'react';
import { WorkspaceProvider, useWorkspace } from './workspace-state.js';
import { T, R, inputStyle } from './styles.js';
import { LanguageProvider, useLanguage } from './language.jsx';
import { Overview } from './overview.jsx';
import { IssueDetail } from './issue-detail.jsx';
import { Settings } from './settings.jsx';
import { IssueList } from './issue-list.jsx';
import { CreateWorkItem } from './create-work-item.jsx';
import { Runs } from './runs.jsx';
import { Schedules } from './schedules.jsx';
import { Analytics } from './analytics.jsx';
import { Knowledge } from './knowledge.jsx';
import { Observability } from './observability.jsx';
import { Workflows } from './workflows.jsx';
import { PrimButton, LaepStyles, Skeleton } from './components.jsx';
import { PatchReviewView } from './patch-review.jsx';
import { Sessions } from './sessions.jsx';
import { WorkspaceNav } from './navigation.jsx';
import { HostProvider } from './host.jsx';
import { DiffViewerProvider } from './diff-viewer.jsx';

const STATIC_VIEWS = {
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
        cc,
        packs,
        activePack,
        setActivePack,
        refreshing,
        failures,
        data,
        view,
        selectedWorkItem,
        panelRef,
        refresh,
        busy,
        setCreating,
        narrow,
        toast,
    } = useWorkspace();
    const { bi, lang, t, setLanguage } = useLanguage();

    const loadingInitial = !cc && refreshing && !failures.length && !Object.keys(data).length;
    const ViewComponent = STATIC_VIEWS[view];
    const viewEl = loadingInitial ? (
        <div style={{ padding: '4px 0' }}>
            <Skeleton rows={5} height={16} />
        </div>
    ) : view === 'issues' ? (
        selectedWorkItem ? (
            <IssueDetail key={selectedWorkItem} />
        ) : (
            <IssueList />
        )
    ) : ViewComponent ? (
        <ViewComponent />
    ) : null;

    return (
        <div
            ref={panelRef}
            className="laep-panel"
            style={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                color: T.fg,
            }}
        >
            <LaepStyles />
            <header
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '11px 16px',
                    borderBottom: `1px solid ${T.hairline}`,
                    flexWrap: 'wrap',
                }}
            >
                <strong style={{ fontSize: 13 }}>LAEP · AI Engineering Platform</strong>
                {packs.length > 0 && (
                    <label
                        style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: 11,
                            color: T.fg3,
                        }}
                    >
                        <span>{bi('领域包', 'Domain Pack')}</span>
                        <select
                            aria-label={bi('切换领域包', 'Select Domain Pack')}
                            value={activePack}
                            onChange={(e) => setActivePack(e.target.value)}
                            style={{
                                ...inputStyle,
                                width: 'auto',
                                padding: '3px 8px',
                                fontSize: 11,
                            }}
                        >
                            <option value="all">{bi('全部领域包', 'All Packs')}</option>
                            {packs.map((pack) => (
                                <option key={pack.id} value={pack.id}>
                                    {`${pack.name} (${pack.id})`}
                                </option>
                            ))}
                        </select>
                    </label>
                )}
                <span style={{ flex: 1 }} />
                <PrimButton
                    onClick={() => setLanguage(lang === 'zh' ? 'en' : 'zh')}
                    title="Language / 语言"
                >
                    {lang === 'zh' ? 'EN' : '中文'}
                </PrimButton>
                <PrimButton onClick={() => refresh()} busy={refreshing} disabled={busy != null}>
                    {t('refresh')}
                </PrimButton>
                <PrimButton variant="primary" onClick={() => setCreating(true)}>
                    {t('newWorkItem')}
                </PrimButton>
            </header>
            <div
                style={{
                    display: 'grid',
                    flex: '1 1 auto',
                    minHeight: 0,
                    gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : '158px minmax(0, 1fr)',
                    gridTemplateRows: narrow ? 'auto minmax(0, 1fr)' : 'minmax(0, 1fr)',
                }}
            >
                <WorkspaceNav />
                <main
                    style={{
                        minWidth: 0,
                        overflow: 'auto',
                        padding: narrow ? '12px' : '20px 24px',
                        boxSizing: 'border-box',
                    }}
                >
                    <div style={{ maxWidth: 1260, marginInline: 'auto' }}>
                        <h1 style={{ fontSize: 23, lineHeight: 1.25, margin: '0 0 14px' }}>
                            {t(view === 'issues' && selectedWorkItem ? 'detail' : view)}
                        </h1>
                        {failures.length > 0 && (
                            <details style={{ color: T.err, marginBottom: 12, fontSize: 12 }}>
                                <summary style={{ cursor: 'pointer' }}>
                                    {bi(
                                        `${failures.length} 项数据加载失败`,
                                        `${failures.length} data requests failed`,
                                    )}
                                </summary>
                                <ul>
                                    {failures.map((failure) => (
                                        <li key={failure}>{failure}</li>
                                    ))}
                                </ul>
                            </details>
                        )}
                        {viewEl}
                        {toast && (
                            <div
                                role="status"
                                style={{
                                    position: 'sticky',
                                    bottom: 8,
                                    background: T.layer2,
                                    color: T.fg,
                                    fontSize: 12,
                                    borderRadius: R.inner,
                                    padding: '8px 16px',
                                    whiteSpace: 'pre-wrap',
                                    border: `1px solid ${T.border}`,
                                }}
                            >
                                {toast}
                            </div>
                        )}
                    </div>
                </main>
            </div>
            <CreateWorkItem />
        </div>
    );
}
