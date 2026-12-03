import React, { useState } from 'react';
import { EmptyState, Evidence, PagedRows, Pill, PrimButton, Section } from './components.jsx';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';
import { MarkdownReport, StageReport } from './stage-report.jsx';
import { useWorkspace } from './workspace-state.js';

export function Automations() {
    const { data, act, busy, openRun, openWorkItem } = useWorkspace();
    const { api } = useHost();
    const { bi, fmtTime } = useLanguage();
    const [editing, setEditing] = useState(null);
    const [draft, setDraft] = useState('');
    const [workItemIds, setWorkItemIds] = useState({});
    const rows = data.automations ?? [];
    const runs = data.automationRuns ?? [];
    const names = new Map(rows.map((row) => [row.id, row.name]));
    function edit(row) {
        setEditing(row?.id ?? 'new');
        setDraft(
            JSON.stringify(
                row
                    ? {
                          name: row.name,
                          enabled: row.enabled,
                          trigger: row.trigger,
                          action: row.action,
                          timeout_seconds: row.timeout_seconds ?? 3600,
                      }
                    : {
                          name: bi('工作区审计', 'Workspace audit'),
                          enabled: false,
                          trigger: { type: 'manual' },
                          action: { type: 'script', script: 'worktree_audit' },
                      },
                null,
                2,
            ),
        );
    }
    function save(event) {
        event.preventDefault();
        act('automation:save', async () => {
            await api(editing === 'new' ? 'automations' : `automations/${editing}`, {
                body: JSON.parse(draft),
            });
            setEditing(null);
        });
    }
    return (
        <div className="laep-detail-stack">
            <Section
                title={bi('自动化', 'Automations')}
                count={rows.length}
                extra={
                    <PrimButton onClick={() => edit(null)}>
                        {bi('新建自动化', 'New automation')}
                    </PrimButton>
                }
            >
                {rows.length ? (
                    rows.map((row) => (
                        <article key={row.id} className="border-t border-line py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                                <b>{row.name}</b>
                                <Pill tone={row.enabled ? 'running' : 'paused'} />
                                <span>
                                    {row.trigger.type} → {row.action.type}
                                </span>
                                {row.action.work_item?.repository && (
                                    <span>{row.action.work_item.repository}</span>
                                )}
                                {row.next_fire_at && <span>{fmtTime(row.next_fire_at)}</span>}
                                <span className="flex-1" />
                                <PrimButton onClick={() => edit(row)} disabled={busy != null}>
                                    {bi('编辑', 'Edit')}
                                </PrimButton>
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() =>
                                        act('automation:toggle', () =>
                                            api(`automations/${row.id}`, {
                                                body: { enabled: !row.enabled },
                                            }),
                                        )
                                    }
                                >
                                    {row.enabled ? bi('停用', 'Disable') : bi('启用', 'Enable')}
                                </PrimButton>
                                {row.action.work_item?.type === 'event_issue' && (
                                    <input
                                        aria-label={bi(
                                            '手动运行的工单 ID',
                                            'Work item ID for manual run',
                                        )}
                                        placeholder={bi(
                                            '手动运行的工单 ID',
                                            'Work item ID for manual run',
                                        )}
                                        value={workItemIds[row.id] ?? ''}
                                        onChange={(event) =>
                                            setWorkItemIds((ids) => ({
                                                ...ids,
                                                [row.id]: event.target.value,
                                            }))
                                        }
                                    />
                                )}
                                <PrimButton
                                    disabled={
                                        busy != null ||
                                        (row.action.work_item?.type === 'event_issue' &&
                                            !workItemIds[row.id]?.trim())
                                    }
                                    onClick={() =>
                                        act('automation:dispatch', () =>
                                            api(`automations/${row.id}/dispatch`, {
                                                body: { work_item_id: workItemIds[row.id]?.trim() },
                                            }),
                                        )
                                    }
                                >
                                    {bi('立即排队', 'Queue run')}
                                </PrimButton>
                            </div>
                        </article>
                    ))
                ) : (
                    <EmptyState>{bi('暂无自动化。', 'No automations yet.')}</EmptyState>
                )}
            </Section>
            {editing && (
                <Section title={bi('自动化配置', 'Automation configuration')}>
                    <form onSubmit={save} className="grid gap-2">
                        <textarea
                            aria-label={bi('自动化 JSON', 'Automation JSON')}
                            rows="12"
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            className="font-mono w-full"
                            required
                        />
                        <div className="flex gap-2">
                            <PrimButton type="submit" disabled={busy != null}>
                                {bi('保存', 'Save')}
                            </PrimButton>
                            <PrimButton type="button" onClick={() => setEditing(null)}>
                                {bi('取消编辑', 'Cancel')}
                            </PrimButton>
                        </div>
                    </form>
                </Section>
            )}
            <Section title={bi('执行记录', 'Run history')} count={runs.length}>
                {runs.length ? (
                    <PagedRows rows={runs}>{(run) => (
                        <article key={run.id} className="border-t border-line py-3">
                            <div className="flex items-center gap-2 flex-wrap">
                                <b>
                                    {names.get(run.automation_id) ??
                                        run.automation_id}
                                </b>
                                <Pill
                                    tone={run.status === 'completed' ? 'succeeded' : run.status}
                                />
                                <span>
                                    {fmtTime(run.created_at)} · {run.trigger}
                                </span>
                                {run.issue && (
                                    <PrimButton
                                        onClick={() => openWorkItem(run.action.work_item_id)}
                                    >
                                        {`${run.issue.repo ?? run.issue.system}#${run.issue.id}`}
                                    </PrimButton>
                                )}
                                {run.next_attempt_at && (
                                    <span>
                                        {bi('下次重试', 'Next retry')}{' '}
                                        {fmtTime(run.next_attempt_at)}
                                    </span>
                                )}
                                {run.workflow_run_id && (
                                    <PrimButton onClick={() => openRun(run.workflow_run_id, run.action.work_item_id)}>
                                        {bi('打开工作流运行', 'Open workflow run')}
                                    </PrimButton>
                                )}
                                {!run.workflow_run_id && run.status === 'pending' && (
                                    <PrimButton
                                        disabled={busy != null}
                                        onClick={() =>
                                            act('automation:cancel', () =>
                                                api(`automation-runs/${run.id}/cancel`, {
                                                    body: {},
                                                }),
                                            )
                                        }
                                    >
                                        {bi('取消运行', 'Cancel run')}
                                    </PrimButton>
                                )}
                            </div>
                            {run.error && <p role="alert">{run.error}</p>}
                            {run.result?.step && <p><strong>{run.result.step}</strong></p>}
                            {run.result?.summary && !run.result.report && <p>{run.result.summary}</p>}
                            {run.result?.next_step && (
                                <p>{bi('下一步', 'Next step')} · {run.result.next_step}</p>
                            )}
                            <StageReport report={run.result?.report} />
                            <MarkdownReport
                                title={bi('交接文档', 'Handoff document')}
                                body={run.result?.handoff_markdown}
                            />
                            {run.result && (
                                <Evidence label={bi('结果', 'Result')} value={run.result} />
                            )}
                        </article>
                    )}</PagedRows>
                ) : (
                    <EmptyState>{bi('暂无运行。', 'No runs yet.')}</EmptyState>
                )}
            </Section>
        </div>
    );
}
