import React from 'react';
import { FS, T, PAD, R } from './styles.js';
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

const META = { fontSize: FS.meta, color: T.fg3, overflowWrap: 'anywhere' };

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
                style={{ borderTop: `1px solid ${T.hairline}`, padding: '8px 0 4px' }}
            >
                <summary style={{ cursor: 'pointer', fontSize: FS.title, fontWeight: 650 }}>
                    {showIssueTitle
                        ? issueTitle
                        : workflowVersion
                          ? `${wfTitle} · v${workflowVersion}`
                          : wfTitle}
                    <span style={{ ...META, marginLeft: 8, fontWeight: 400 }}>
                        {showIssueTitle
                            ? first.run_id
                                ? `${wfTitle}${workflowVersion ? ' · v' + workflowVersion : ''}`
                                : bi('未关联运行', 'Unlinked run')
                            : `${group.count} ${bi('个会话', 'sessions')}${run ? ' · ' + fmtTime(run.created_at) : ''}`}
                    </span>
                    {run && (
                        <span style={{ marginLeft: 8 }}>
                            <Pill s={run.status} />
                        </span>
                    )}
                </summary>

                {showIssueTitle && (
                    <details style={{ marginTop: 4 }}>
                        <summary style={{ cursor: 'pointer', ...META }}>
                            {bi('运行标识与来源', 'Run identifiers and source')}
                        </summary>
                        <div style={{ ...META, padding: '4px 0' }}>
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
                            style={{
                                borderLeft: `2px solid ${T.hairline}`,
                                paddingLeft: 10,
                                margin: '8px 0 6px 4px',
                            }}
                        >
                            <b style={{ fontSize: FS.meta }}>{heading}</b>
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
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '6px 10px',
                                            flexWrap: 'wrap',
                                            paddingTop: 6,
                                        }}
                                    >
                                        {showTechDetails && (
                                            <span style={{ fontSize: FS.meta, fontWeight: 600 }}>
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
                                            style={{
                                                ...META,
                                                flex: showTechDetails ? 1 : undefined,
                                            }}
                                        >
                                            {fmtTime(row.started_at)}
                                        </span>
                                        {showTechDetails && (
                                            <>
                                                <details>
                                                    <summary style={{ cursor: 'pointer', ...META }}>
                                                        {bi('技术信息', 'Technical details')}
                                                    </summary>
                                                    <div style={{ ...META, padding: '4px 0' }}>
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
            <div style={{ fontSize: FS.title, fontWeight: 650, marginBottom: 6 }}>
                {task?.title ?? roleLabel(detail.meta.role, roles, lang)}
            </div>
            <details style={{ marginBottom: 8 }}>
                <summary style={{ cursor: 'pointer', ...META }}>
                    {bi('会话技术标识', 'Session identifiers')}
                </summary>
                <div style={{ ...META, padding: '4px 0' }}>{detail.meta.id}</div>
            </details>
            <div style={{ ...META, margin: '8px 0', lineHeight: 1.7 }}>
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
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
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
                <p style={{ ...META, color: T.warn }}>{t('conversationUnavailable')}</p>
            )}
            {evidence ? (
                <section
                    style={{
                        background: T.layer2,
                        borderRadius: R.inner,
                        padding: 10,
                        marginBottom: 10,
                    }}
                >
                    <div style={META}>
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
                <p style={META}>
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
                <details style={{ margin: '12px 0' }}>
                    <summary style={{ fontSize: FS.title, fontWeight: 650, cursor: 'pointer' }}>
                        {`${bi('工具调用', 'Tool calls')} · ${detail.tool_calls.length}`}
                    </summary>
                    {detail.tool_calls.map((call, index) => (
                        <div
                            key={index}
                            style={{
                                ...META,
                                borderTop: `1px solid ${T.hairline}`,
                                padding: PAD.rowSub,
                            }}
                        >
                            <b style={{ color: T.fg2, marginRight: 8 }}>{call.name}</b>
                            {duration(call.duration_ms)}
                            {call.status && (
                                <span style={{ marginLeft: 6 }}>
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
                        style={{ borderTop: `1px solid ${T.hairline}`, padding: PAD.rowSub }}
                    >
                        <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
                            <b style={{ fontSize: FS.meta }}>{event.type}</b>
                            <span style={META}>
                                {event.time ? new Date(event.time).toLocaleTimeString() : ''}
                            </span>
                        </div>
                        <div
                            style={{
                                fontSize: FS.title,
                                color: T.fg2,
                                whiteSpace: 'pre-wrap',
                                overflowWrap: 'anywhere',
                                marginTop: 4,
                            }}
                        >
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
        say,
        setView,
        narrow,
        setSelectedSession,
        setSessionReturn,
    } = useWorkspace();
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

    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'minmax(0, .9fr) minmax(0, 1.3fr)',
                gap: 18,
                alignItems: 'start',
            }}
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

export { Sessions, SessionRunTree };
