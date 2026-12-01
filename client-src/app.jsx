import React from 'react';
import { WorkspaceProvider, useWorkspace, useWorkspaceState } from './workspace-state.js';
import { T, R } from './styles.js';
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
import { Card, PrimButton } from './components.jsx';
import { PatchCard } from './patch-review.jsx';
import { Sessions } from './sessions.jsx';
import { WorkspaceNav } from './navigation.jsx';
import { HostProvider } from './host.jsx';
import { DiffViewerProvider } from './diff-viewer.jsx';

export function App({ ctx }) {
    return (
        <HostProvider ctx={ctx}>
            <LanguageProvider>
                <DiffViewerProvider>
                    <Workspace />
                </DiffViewerProvider>
            </LanguageProvider>
        </HostProvider>
    );
}

function Workspace() {
    const workspace = useWorkspaceState();
    return (
        <WorkspaceProvider value={workspace}>
            <WorkspaceShell />
        </WorkspaceProvider>
    );
}

function WorkspaceShell() {
    const {
        cc,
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
        setView,
        toast,
    } = useWorkspace();
    const { text, lang, t, setLanguage } = useLanguage();
    let viewEl = null;
    if (!cc && refreshing && !failures.length && !Object.keys(data).length)
        viewEl = <div style={{ color: T.fg3, padding: 20 }}>{text('加载中…')}</div>;
    else if (view === 'dash') viewEl = <Overview />;
    else if (view === 'issues') viewEl = selectedWorkItem ? <IssueDetail /> : <IssueList />;
    else if (view === 'runs') viewEl = <Runs />;
    else if (view === 'analytics') viewEl = <Analytics />;
    else if (view === 'knowledge') viewEl = <Knowledge />;
    else if (view === 'logs') viewEl = <Observability />;
    else if (view === 'settings') viewEl = <Settings />;
    else if (view === 'workflows' || view === 'team') viewEl = <Workflows />;
    else if (view === 'review')
        viewEl = (
            <div>
                <Card
                    title={
                        'Patch Review Workbench' +
                        (cc?.patchsets?.length ? `（${cc.patchsets.length}）` : '')
                    }
                >
                    {cc?.patchsets?.length ? (
                        cc.patchsets.map((patch) => <PatchCard key={patch.id} patch={patch} />)
                    ) : (
                        <div style={{ color: T.fg3, fontSize: 12, padding: '8px 0' }}>
                            {text('暂无 PatchSet。issue-fix 工作流的实施任务完成后会自动登记。')}
                        </div>
                    )}
                </Card>
            </div>
        );
    else if (view === 'schedules') viewEl = <Schedules />;
    else if (view === 'sessions') viewEl = <Sessions />;
    return (
        <div
            ref={panelRef}
            style={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                color: T.fg,
            }}
        >
            <header
                style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '11px 16px',
                    borderBottom: `1px solid ${T.borderSoft}`,
                    flexWrap: 'wrap',
                }}
            >
                <strong style={{ fontSize: 13 }}>LAEP · LLVM Engineering Platform</strong>
                <span style={{ flex: 1 }} />
                <PrimButton
                    onClick={() => setLanguage(lang === 'zh' ? 'en' : 'zh')}
                    title="Language / 语言"
                >
                    {text(lang === 'zh' ? 'EN' : '中文')}
                </PrimButton>
                <PrimButton onClick={() => refresh()} busy={refreshing} disabled={busy != null}>
                    {text('刷新')}
                </PrimButton>
                <PrimButton variant="primary" onClick={() => setCreating(true)}>
                    {text('新建工单')}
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
                <WorkspaceNav view={view} setView={setView} narrow={narrow} lang={lang} t={t} />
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
                            {t(
                                view === 'issues' && selectedWorkItem
                                    ? 'detail'
                                    : view === 'team'
                                      ? 'workflows'
                                      : view,
                            )}
                        </h1>
                        {failures.length > 0 && (
                            <details style={{ color: T.err, marginBottom: 12, fontSize: 12 }}>
                                <summary style={{ cursor: 'pointer' }}>
                                    {text(
                                        lang === 'zh'
                                            ? `${failures.length} 项数据加载失败`
                                            : `${failures.length} data requests failed`,
                                    )}
                                </summary>
                                <ul>
                                    {failures.map((failure) => (
                                        <li key={failure}>{text(failure)}</li>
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
                                {text(toast)}
                            </div>
                        )}
                    </div>
                </main>
            </div>
            <CreateWorkItem />
        </div>
    );
}
