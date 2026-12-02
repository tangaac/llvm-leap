import React, { useEffect, useRef } from 'react';
import { useWorkspace } from './workspace-state.js';
import {
    Section,
    Pill,
    PrimButton,
    EmptyState,
    Timeline,
    UsageMeter,
    Evidence,
} from './components.jsx';
import { T, FS, mono, TYPO } from './styles.js';
import { useLanguage } from './language.jsx';
import { TaskGraph } from './task-graph.jsx';
import { RunActionBar } from './checkpoint.jsx';
import { elapsedOf, formatElapsed, sumTasksUsage } from './format.js';

function Runs() {
    const { runs, runTasks, itemTitle, toggleRun, expanded, openTaskSession, focusRun } =
        useWorkspace();
    const { bi, relTime, t } = useLanguage();

    const listRef = useRef(null);
    useEffect(() => {
        if (!focusRun) return;
        const row = listRef.current?.querySelector(`[data-run-id="${focusRun}"]`);
        if (row) row.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, [focusRun]);

    const rows = runs.map((r) => {
        const detail = runTasks[r.id];
        const tasks = detail?.tasks ?? r.tasks ?? [];
        const done = tasks.filter((task) => ['succeeded', 'skipped'].includes(task.status)).length;
        const elapsed = formatElapsed(elapsedOf(r));
        return (
            <div
                key={r.id}
                data-run-id={r.id}
                style={{
                    borderTop: `1px solid ${T.hairline}`,
                    padding: '9px 0',
                    scrollMarginTop: 12,
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        gap: 10,
                        alignItems: 'baseline',
                        flexWrap: 'wrap',
                    }}
                >
                    <button
                        type="button"
                        onClick={() => toggleRun(r.id)}
                        aria-expanded={!!expanded[r.id]}
                        className="laep-focus"
                        style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            color: T.fg,
                            font: 'inherit',
                            textAlign: 'left',
                            display: 'flex',
                            gap: 8,
                            alignItems: 'baseline',
                            flexWrap: 'wrap',
                        }}
                    >
                        <span aria-hidden={true} style={{ color: T.fg3, fontSize: 11, width: 10 }}>
                            {expanded[r.id] ? '▾' : '▸'}
                        </span>
                        <span style={{ ...TYPO.body, fontWeight: 600, overflowWrap: 'anywhere' }}>
                            {itemTitle(r.work_item_id)}
                        </span>
                    </button>
                    <Pill s={r.status} />
                    <span style={{ ...mono, color: T.fg3, fontSize: 11 }}>
                        {`${r.workflow_id}@${r.workflow_version}`}
                    </span>
                    <span style={{ flex: 1 }} />
                    <span
                        style={{
                            ...TYPO.meta,
                            color: T.fg3,
                            fontVariantNumeric: 'tabular-nums',
                            whiteSpace: 'nowrap',
                        }}
                        title={t('stepProgress')}
                    >
                        {`${done}/${tasks.length}`}
                    </span>
                    {elapsed && (
                        <span
                            style={{ ...TYPO.meta, color: T.fg3, whiteSpace: 'nowrap' }}
                            title={t('elapsed')}
                        >
                            {elapsed}
                        </span>
                    )}
                    <span style={{ ...TYPO.meta, color: T.fg3, whiteSpace: 'nowrap' }}>
                        {relTime(r.created_at)}
                    </span>
                </div>
                <div
                    style={{
                        display: 'flex',
                        gap: 6,
                        flexWrap: 'wrap',
                        marginTop: 6,
                        alignItems: 'center',
                    }}
                >
                    <PrimButton variant="text" onClick={() => toggleRun(r.id)}>
                        {expanded[r.id]
                            ? t('collapse')
                            : bi('查看 DAG / Tasks', 'View DAG / tasks')}
                    </PrimButton>
                    <RunActionBar run={r} />
                </div>
                {expanded[r.id] && detail && (
                    <div style={{ marginTop: 10 }}>
                        <div
                            style={{
                                display: 'flex',
                                gap: 12,
                                flexWrap: 'wrap',
                                fontSize: FS.meta,
                                color: T.fg3,
                                marginBottom: 8,
                            }}
                        >
                            <span>
                                {`${detail.definition?.name ?? detail.workflow_id}@v${detail.workflow_version}`}
                            </span>
                            <span>{`${detail.tasks?.length ?? 0} ${t('task')}`}</span>
                            <span>{`${detail.sessions?.length ?? 0} ${t('sessionCount')}`}</span>
                            <span style={{ flex: 1 }} />
                            <span style={{ minWidth: 200 }}>
                                <UsageMeter usage={sumTasksUsage(detail.tasks)} />
                            </span>
                        </div>
                        <TaskGraph run={detail} openSession={openTaskSession} />
                        {detail.events?.length > 0 && (
                            <div style={{ marginTop: 14 }}>
                                <div
                                    style={{
                                        ...TYPO.sectionTitle,
                                        marginBottom: 8,
                                        paddingBottom: 6,
                                        borderBottom: `1px solid ${T.border}`,
                                    }}
                                >
                                    {t('timeline')}
                                </div>
                                <Timeline
                                    events={detail.events}
                                    tasks={detail.tasks ?? []}
                                    limit={12}
                                    empty={t('noHistory')}
                                />
                            </div>
                        )}
                        <Evidence
                            label={bi('固定版本执行契约', 'Pinned execution contract')}
                            value={detail.execution_contract ?? detail.definition}
                        />
                    </div>
                )}
            </div>
        );
    });

    return (
        <div ref={listRef} style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <Section title={bi('运行列表', 'Runs')} count={runs.length}>
                {rows.length ? (
                    rows
                ) : (
                    <EmptyState>{bi('暂无 Workflow Run。', 'No Workflow Runs.')}</EmptyState>
                )}
            </Section>
        </div>
    );
}

export { Runs };
