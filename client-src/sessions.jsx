import React, { useEffect, useRef } from 'react';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { PrimButton, Pill, Evidence, EmptyState, Section } from './components.jsx';
import { useHost } from './host.jsx';
import { sessionPath } from './hooks.js';
import {
    groupSessionsByRun,
    workflowLabel,
    roleLabel,
    isMockTitle,
    stripMockPrefix,
} from './format.js';

const META_CLS = 'text-[12px] text-caption [overflow-wrap:anywhere]';

// 共用的「按运行 → 步骤分组」会话树，供全局 AI 会话页与工单详情会话 Tab 复用。
function SessionRunTree({
    sessions,
    runById,
    taskById,
    wfs,
    roles,
    selectedSessionId,
    onSelect,
    showIssueTitle = false,
    showTechDetails = false,
}) {
    const { bi, lang, fmtTime, t } = useLanguage();
    const groups = groupSessionsByRun(sessions);

    return groups.map((group, index) => {
        const first = group.first;
        const run = runById?.get(group.runId);
        const workflowId = run?.workflow_id ?? first.workflow_id;
        const workflowVersion = run?.workflow_version ?? first.workflow_version;
        const wfTitle = workflowId
            ? workflowLabel(workflowId, wfs, lang)
            : bi('未关联工作流', 'Unlinked workflow');
        const active = group.tasks.some((taskGroup) =>
            taskGroup.rows.some((row) => row.id === selectedSessionId),
        );
        const issueTitle = first.issue_title
            ? `${isMockTitle(first.issue_title) ? '[MOCK] ' : ''}${stripMockPrefix(first.issue_title)}`
            : bi('未关联工单', 'Unlinked work item');

        return (
            <details
                key={group.key}
                open={active || index === 0}

                className="border-t border-line pt-2 pb-1"
            >
                <summary className="cursor-pointer text-[13px] font-[650]">
                    {showIssueTitle
                        ? issueTitle
                        : workflowVersion
                          ? `${wfTitle} · v${workflowVersion}`
                          : wfTitle}

                    <span className={META_CLS + ' ml-2 font-normal'}>
                        {showIssueTitle
                            ? first.run_id
                                ? `${wfTitle}${workflowVersion ? ' · v' + workflowVersion : ''}`
                                : bi('未关联运行', 'Unlinked run')
                            : `${group.count} ${bi('个会话', 'sessions')}${run ? ' · ' + fmtTime(run.created_at) : ''}`}
                    </span>
                    {run && (

                        <span className="ml-2">
                            <Pill s={run.status} />
                        </span>
                    )}
                </summary>

                {showIssueTitle && (

                    <details className="mt-1">
                        <summary className={'cursor-pointer ' + META_CLS}>
                            {bi('运行标识与来源', 'Run identifiers and source')}
                        </summary>
                        <div className={META_CLS + ' py-1'}>
                            {`${bi('运行', 'Run')}: ${first.run_id ?? '—'}${
                                first.work_item_id
                                    ? ` · ${bi('工作项', 'Work item')}: ${first.work_item_id}`
                                    : ''
                            }`}
                        </div>
                    </details>
                )}

                {group.tasks.map(({ taskKey, rows }) => {
                    const task = taskById?.get(taskKey);
                    const heading =
                        task?.title ??
                        rows[0].task_title ??
                        roleLabel(rows[0].role ?? rows[0].agent_role, roles, lang);
                    return (
                        <section
                            key={taskKey}

                            className="border-l-2 border-l-line pl-2.5 mt-2 mb-1.5 ml-1"
                        >
                            <b className="text-[12px]">{heading}</b>
                            {rows.map((row, rowIndex) => {
                                const attemptNum =
                                    row.attempt_number ?? row.attempt_count ?? row.round;
                                const isSelected = row.id === selectedSessionId;
                                const buttonLabel = showTechDetails
                                    ? t('openSession')
                                    : attemptNum
                                      ? `${bi('尝试', 'Attempt')} ${attemptNum}`
                                      : bi('查看会话', 'Open session');
                                return (
                                    <div
                                        key={row.id}

                                            className="flex items-center gap-x-2.5 gap-y-1.5 flex-wrap pt-1.5"
                                    >
                                        {showTechDetails && (

                                            <span className="text-[12px] font-semibold">
                                                {attemptNum || rows.length > 1
                                                    ? `${bi('尝试', 'Attempt')} #${attemptNum ?? rowIndex + 1}`
                                                    : bi('执行会话', 'Execution session')}
                                            </span>
                                        )}
                                        {!showTechDetails && (
                                            <PrimButton
                                                onClick={() => onSelect(row, task)}
                                                variant={isSelected ? 'primary' : 'outline'}
                                            >
                                                {buttonLabel}
                                            </PrimButton>
                                        )}
                                        {row.status && <Pill s={row.status} />}
                                        <span

                                            className={META_CLS + (showTechDetails ? ' flex-1' : '')}
                                        >
                                            {fmtTime(row.started_at)}
                                        </span>
                                        {showTechDetails && (
                                            <>
                                                <details>

                                                    <summary className={'cursor-pointer ' + META_CLS}>
                                                        {bi('技术信息', 'Technical details')}
                                                    </summary>
                                                    <div className={META_CLS + ' py-1'}>
                                                        {`${bi('会话', 'Session')}: ${row.id} · ${bi('步骤', 'Step')}: ${row.task_id ?? '—'} · ${bi('运行', 'Run')}: ${row.run_id ?? '—'}`}
                                                    </div>
                                                </details>
                                                <PrimButton onClick={() => onSelect(row, task)}>
                                                    {buttonLabel}
                                                </PrimButton>
                                            </>
                                        )}
                                    </div>
                                );
                            })}
                        </section>
                    );
                })}
            </details>
        );
    });
}

function SessionTraceDetail({
    detail,
    selectedSession,
    sessionReturn,
    roles,
    onReturn,
    onLoadMore,
}) {
    const { bi, lang, duration, t } = useLanguage();
    const { say } = useWorkspace();

    if (!detail) {
        return (
            <EmptyState>
                {bi(
                    '选择一次执行查看提示词、工具调用和会话记录。',
                    'Select an attempt to inspect the prompt, tools and transcript.',
                )}
            </EmptyState>
        );
    }

    const evidence = detail.prompt;
    const metrics = detail.metrics;
    const usage = metrics?.usage;
    const attempt = detail.attempt;
    const task = detail.task;
    const unknown = bi('未采集', 'Unavailable');

    return (
        <div key={detail.meta.id}>

            <div className="text-[13px] font-[650] mb-1.5">
                {task?.title ?? roleLabel(detail.meta.role, roles, lang)}
            </div>

            <details className="mb-2">
                <summary className={'cursor-pointer ' + META_CLS}>
                    {bi('会话技术标识', 'Session identifiers')}
                </summary>
                <div className={META_CLS + ' py-1'}>{detail.meta.id}</div>
            </details>
            <div className={META_CLS + ' my-2 leading-[1.7]'}>
                {[
                    roleLabel(detail.meta.role, roles, lang),
                    duration(metrics?.duration_ms ?? attempt?.duration_ms),
                    `${bi('输入 token', 'Input tokens')} ${usage?.input_tokens ?? unknown}`,
                    `${bi('输出 token', 'Output tokens')} ${usage?.output_tokens ?? unknown}`,
                    `${bi('成本', 'Cost')} ${usage?.cost_usd == null ? unknown : '$' + usage.cost_usd}`,
                    usage?.partial ? bi('部分 token 数据', 'Partial token data') : null,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </div>

            <div className="flex gap-1.5 flex-wrap mb-2.5">
                {sessionReturn && (
                    <PrimButton onClick={onReturn}>
                        {sessionReturn === 'issues'
                            ? bi('返回工单', 'Back to issue')
                            : sessionReturn === 'runs'
                              ? bi('返回运行', 'Back to runs')
                              : bi('返回自动化配置', 'Back to automation')}
                    </PrimButton>
                )}
                <PrimButton
                    onClick={() => {
                        navigator.clipboard?.writeText(detail.meta.id);
                        say(bi('Session ID 已复制', 'Session ID copied'));
                    }}
                >
                    {bi('复制 Session ID', 'Copy Session ID')}
                </PrimButton>
                {detail.target && (
                    <PrimButton
                        onClick={() => {
                            navigator.clipboard?.writeText(JSON.stringify(detail.target, null, 2));
                            say(t('copyTarget'));
                        }}
                    >
                        {t('copyTarget')}
                    </PrimButton>
                )}
            </div>
            {detail.message && (

                <p className="text-[12px] text-caption [overflow-wrap:anywhere] text-warn">{t('conversationUnavailable')}</p>
            )}
            {evidence ? (

                <section className="bg-paper rounded-inner p-2.5 mb-2.5">
                    <div className={META_CLS}>
                        {[evidence.path, evidence.mode, evidence.version?.slice(0, 12)]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                    <Evidence
                        label={bi('实际发送的提示词（脱敏）', 'Rendered prompt (redacted)')}
                        value={evidence.text}
                        open={sessionReturn === 'workflows'}
                    />
                </section>
            ) : (

                <p className={META_CLS}>
                    {bi(
                        '该会话没有归档实际提示词。',
                        'No rendered prompt was archived for this session.',
                    )}
                </p>
            )}
            {task && (
                <Evidence
                    label={bi('输入摘要', 'Input summary')}
                    value={attempt?.input_summary ?? task.input_artifacts}
                />
            )}
            {task && (
                <Evidence
                    label={bi('执行结论', 'Outcome')}
                    value={
                        attempt
                            ? (attempt.output ?? attempt.error)
                            : task.session_id === detail.meta.id
                              ? (task.output ?? task.error)
                              : null
                    }
                />
            )}
            {detail.tool_calls?.length > 0 && (

                <details className="my-3">
                    <summary className="text-[13px] font-[650] cursor-pointer">
                        {`${bi('工具调用', 'Tool calls')} · ${detail.tool_calls.length}`}
                    </summary>
                    {detail.tool_calls.map((call, index) => (

                        <div
                            key={index}
                            className={META_CLS + ' border-t border-line py-2'}
                        >
                            <b className="text-muted mr-2">{call.name}</b>
                            {duration(call.duration_ms)}
                            {call.status && (
                                <span className="ml-1.5">
                                    <Pill s={call.status} />
                                </span>
                            )}
                        </div>
                    ))}
                </details>
            )}
            <div>
                {(detail.timeline ?? []).map((event, index) => (
                    <div
                        key={index}

                        className="border-t border-line py-2"
                    >
                        <div className="flex gap-2 justify-between">
                            <b className="text-[12px]">{event.type}</b>
                            <span className={META_CLS}>
                                {event.time ? new Date(event.time).toLocaleTimeString() : ''}
                            </span>
                        </div>

                        <div className="text-[13px] text-muted whitespace-pre-wrap [overflow-wrap:anywhere] mt-1">
                            {event.summary}
                        </div>
                    </div>
                ))}
                {detail.next_offset != null && selectedSession && (
                    <PrimButton onClick={onLoadMore}>
                        {bi('加载更多事件', 'Load more events')}
                    </PrimButton>
                )}
            </div>
        </div>
    );
}

function useSessionPagination(sessionDetail, selectedSession, setSessionDetail) {
    const { say } = useWorkspace();
    const { api } = useHost();
    const loadMore = async () => {
        if (!sessionDetail || !selectedSession) return;
        try {
            const more = await api(
                `${sessionPath(selectedSession)}?offset=${sessionDetail.next_offset}&limit=100`,
            );
            setSessionDetail((current) =>
                current?.meta.id === sessionDetail.meta.id &&
                current.next_offset === sessionDetail.next_offset
                    ? { ...more, timeline: [...current.timeline, ...more.timeline] }
                    : current,
            );
        } catch (error) {
            say(String(error.message ?? error));
        }
    };

    return loadMore;
}

function DeliverySessionDrawer() {
    const { bi } = useLanguage();
    const { deliverySession, drawerDetail, setDrawerDetail, roles, closeDeliverySession, openSessionDrawer } = useWorkspace();
    const dialog = useRef(null);
    const isOpen = Boolean(deliverySession);
    const loadMore = useSessionPagination(drawerDetail, deliverySession?.row, setDrawerDetail);
    useEffect(() => {
        if (isOpen && !dialog.current.open) dialog.current.showModal();
        else if (!isOpen && dialog.current.open) dialog.current.close();
    }, [isOpen]);

    return <dialog ref={dialog} aria-label={bi('会话详情', 'Session details')} className="laep-delivery-drawer"
        onClose={closeDeliverySession}>
        {deliverySession && <>
            <header className="laep-delivery-drawer-header">
                <h2>{bi('会话详情', 'Session details')}</h2>
                <PrimButton onClick={() => dialog.current.close()}>{bi('关闭', 'Close')}</PrimButton>
            </header>
            {deliverySession.loading ? <EmptyState>{bi('正在加载会话…', 'Loading session…')}</EmptyState>
                : deliverySession.failed ? <div>
                    <EmptyState>{bi('会话加载失败。', 'Could not load the session.')}</EmptyState>
                    <PrimButton onClick={() => openSessionDrawer(deliverySession.row)}>{bi('重试', 'Retry')}</PrimButton>
                </div> : <SessionTraceDetail
                    detail={drawerDetail}
                    selectedSession={deliverySession.row}
                    roles={roles}
                    onLoadMore={loadMore}
                />}
        </>}
    </dialog>;
}

function Sessions() {
    const { bi } = useLanguage();
    const {
        sessions,
        wfs,
        roles,
        selectedSession,
        openSession,
        sessionReturn,
        sessionDetail,
        setSessionDetail,
        setView,
        narrow,
        setSelectedSession,
        setSessionReturn,
    } = useWorkspace();
    const loadMore = useSessionPagination(sessionDetail, selectedSession, setSessionDetail);

    return (
        <div

            className={`grid gap-[18px] items-start ${narrow ? 'grid-cols-1' : 'grid-cols-[minmax(0,.9fr)_minmax(0,1.3fr)]'}`}
        >
            <section className="laep-sheet">
                <Section title={bi('运行轨迹', 'Run traces')} count={sessions.length}>
                    {sessions.length ? (
                        <SessionRunTree
                            sessions={sessions}
                            wfs={wfs}
                            roles={roles}
                            selectedSessionId={selectedSession?.id}
                            onSelect={(row) => openSession(row, sessionReturn)}
                            showIssueTitle
                        />
                    ) : (
                        <EmptyState>
                            {bi(
                                '尚未捕获到 Agent Session。角色会话运行后，事件轨迹会自动归档到 Issue。',
                                'No Agent sessions captured yet. Traces are archived after a role session runs.',
                            )}
                        </EmptyState>
                    )}
                </Section>
            </section>
            <section className="laep-sheet">
                <Section
                    title={
                        sessionDetail
                            ? bi('会话详情', 'Session details')
                            : bi('执行轨迹', 'Execution trace')
                    }
                    extra={
                        sessionDetail && (
                            <PrimButton
                                variant="text"
                                onClick={() => {
                                    setSessionDetail(null);
                                    setSelectedSession(null);
                                    setSessionReturn(null);
                                }}
                            >
                                {bi('关闭详情', 'Close details')}
                            </PrimButton>
                        )
                    }
                >
                    <SessionTraceDetail
                        detail={sessionDetail}
                        selectedSession={selectedSession}
                        sessionReturn={sessionReturn}
                        roles={roles}
                        onReturn={() => setView(sessionReturn)}
                        onLoadMore={loadMore}
                    />
                </Section>
            </section>
        </div>
    );
}

export { DeliverySessionDrawer, Sessions, SessionRunTree };
