import React from 'react';
import { FS, T, PAD, R } from './styles.js';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { PrimButton, Pill, Evidence, EmptyState, Card } from './components.jsx';
import { useHost } from './host.jsx';
import { sessionPath } from './hooks.js';

function Sessions() {
    const { evidenceLabel, text, fmtTime, duration, t } = useLanguage();
    const {
        sessions,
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
    const metaStyle = { fontSize: FS.meta, color: T.fg3, overflowWrap: 'anywhere' };
    const roleTitle = (role) =>
        ({
            llvm_tech_lead: evidenceLabel('技术负责人', 'Technical lead'),
            loongarch_backend_engineer: evidenceLabel(
                'LoongArch 后端工程师',
                'LoongArch backend engineer',
            ),
            test_engineer: evidenceLabel('测试工程师', 'Test engineer'),
            independent_reviewer: evidenceLabel('独立审查员', 'Independent reviewer'),
            security_reviewer: evidenceLabel('安全审查员', 'Security reviewer'),
            maintainer: evidenceLabel('维护者', 'Maintainer'),
        })[role] ?? (role ? role.replaceAll('_', ' ') : evidenceLabel('Agent', 'Agent'));
    const groups = new Map();
    for (const row of sessions) {
        const key = row.run_id ?? `pipeline:${row.work_item_id ?? row.number ?? 'unknown'}`;
        if (!groups.has(key)) groups.set(key, new Map());
        const tasks = groups.get(key),
            taskKey = row.task_id ?? row.role ?? 'agent';
        if (!tasks.has(taskKey)) tasks.set(taskKey, []);
        tasks.get(taskKey).push(row);
    }
    const groupsView = [...groups].map(([id, tasks], index) => {
        const first = tasks.values().next().value[0];
        const active = [...tasks.values()].some((rows) =>
            rows.some((row) => row.id === selectedSession?.id),
        );
        const issueTitle = first.issue_title
            ? first.issue_title.replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '[MOCK] ')
            : evidenceLabel('未关联工单', 'Unlinked work item');
        const workflowTitle =
            {
                'llvm.issue-fix': evidenceLabel('LLVM 问题修复', 'LLVM issue fix'),
                'llvm.patch-review': evidenceLabel('补丁独立审查', 'Independent patch review'),
            }[first.workflow_id] ??
            first.workflow_id ??
            evidenceLabel('Pipeline', 'Pipeline');
        return (
            <details
                key={id}
                open={active || index === 0}
                style={{ borderTop: `1px solid ${T.borderSoft}`, padding: PAD.row }}
            >
                <summary style={{ cursor: 'pointer', fontSize: FS.title, fontWeight: 650 }}>
                    {text(issueTitle)}
                    <span style={{ ...metaStyle, marginLeft: 7, fontWeight: 400 }}>
                        {text(
                            first.run_id
                                ? `${workflowTitle}${first.workflow_version ? ' · v' + first.workflow_version : ''}`
                                : evidenceLabel('Pipeline 兼容流程', 'Pipeline compatibility flow'),
                        )}
                    </span>
                </summary>
                <details style={{ marginTop: 4 }}>
                    <summary style={{ cursor: 'pointer', ...metaStyle }}>
                        {evidenceLabel('运行标识与来源', 'Run identifiers and source')}
                    </summary>
                    <div style={{ ...metaStyle, overflowWrap: 'anywhere', padding: '4px 0' }}>
                        {`${evidenceLabel('运行', 'Run')}: ${first.run_id ?? 'Pipeline'}${first.work_item_id ? ' · ' + evidenceLabel('工单', 'Work item') + ': ' + first.work_item_id : ''}${first.number ? ' · LLVM #' + first.number : ''}`}
                    </div>
                </details>
                {[...tasks].map(([taskId, rows]) => (
                    <section
                        key={taskId}
                        style={{
                            borderLeft: `1px solid ${T.borderSoft}`,
                            paddingLeft: 10,
                            marginTop: 10,
                        }}
                    >
                        <b style={{ fontSize: FS.meta }}>
                            {text(rows[0].task_title ?? roleTitle(rows[0].role))}
                        </b>
                        {rows.map((row) => (
                            <div
                                key={row.id}
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 7,
                                    flexWrap: 'wrap',
                                    paddingTop: 6,
                                }}
                            >
                                <PrimButton
                                    onClick={() => openSession(row, sessionReturn)}
                                    variant={row.id === selectedSession?.id ? 'primary' : 'outline'}
                                >
                                    {text(
                                        row.attempt_count || row.round
                                            ? evidenceLabel('尝试', 'Attempt') +
                                                  ' ' +
                                                  (row.attempt_count ?? row.round)
                                            : evidenceLabel('查看会话', 'Open session'),
                                    )}
                                </PrimButton>
                                {row.status && <Pill s={row.status} />}
                                <span style={metaStyle}>{fmtTime(row.started_at)}</span>
                            </div>
                        ))}
                    </section>
                ))}
            </details>
        );
    });
    const detail = sessionDetail;
    const evidence = detail?.prompt,
        metrics = detail?.metrics,
        usage = metrics?.usage;
    const attempt = detail?.attempt,
        task = detail?.task;
    const unknown = evidenceLabel('未采集', 'Unavailable');
    const timeline = detail && (
        <div>
            {(detail.timeline ?? []).map((event, index) => (
                <div
                    key={index}
                    style={{
                        borderTop: `1px solid ${T.borderSoft}`,
                        padding: PAD.rowSub,
                    }}
                >
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            justifyContent: 'space-between',
                        }}
                    >
                        <b style={{ fontSize: FS.meta }}>{text(event.type)}</b>
                        <span style={metaStyle}>
                            {text(event.time ? new Date(event.time).toLocaleTimeString() : '')}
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
                        {text(event.summary)}
                    </div>
                </div>
            ))}
            {detail.next_offset != null && (
                <PrimButton
                    onClick={async () => {
                        try {
                            const more = await api(
                                `${sessionPath(selectedSession)}?offset=${detail.next_offset}&limit=100`,
                            );
                            setSessionDetail((current) =>
                                current?.meta.id === detail.meta.id &&
                                current.next_offset === detail.next_offset
                                    ? {
                                          ...more,
                                          timeline: [...current.timeline, ...more.timeline],
                                      }
                                    : current,
                            );
                        } catch (error) {
                            say(String(error.message ?? error));
                        }
                    }}
                >
                    {text('加载更多事件')}
                </PrimButton>
            )}
        </div>
    );
    const trace = detail ? (
        <div key={detail.meta.id}>
            <div style={{ fontSize: FS.title, fontWeight: 650, marginBottom: 6 }}>
                {text(task?.title ?? roleTitle(detail.meta.role))}
            </div>
            <details style={{ marginBottom: 8 }}>
                <summary style={{ cursor: 'pointer', ...metaStyle }}>
                    {evidenceLabel('会话技术标识', 'Session identifiers')}
                </summary>
                <div style={{ ...metaStyle, overflowWrap: 'anywhere', padding: '4px 0' }}>
                    {text(detail.meta.id)}
                </div>
            </details>
            <div style={{ ...metaStyle, margin: '8px 0', lineHeight: 1.7 }}>
                {text(
                    [
                        roleTitle(detail.meta.role),
                        duration(metrics?.duration_ms ?? attempt?.duration_ms),
                        evidenceLabel('输入 token', 'Input tokens') +
                            ' ' +
                            (usage?.input_tokens ?? unknown),
                        evidenceLabel('输出 token', 'Output tokens') +
                            ' ' +
                            (usage?.output_tokens ?? unknown),
                        evidenceLabel('成本', 'Cost') +
                            ' ' +
                            (usage?.cost_usd == null ? unknown : '$' + usage.cost_usd),
                        usage?.partial
                            ? evidenceLabel('部分 token 数据', 'Partial token data')
                            : null,
                    ]
                        .filter(Boolean)
                        .join(' · '),
                )}
            </div>
            <div
                style={{
                    display: 'flex',
                    gap: 6,
                    flexWrap: 'wrap',
                    marginBottom: 10,
                }}
            >
                {sessionReturn && (
                    <PrimButton onClick={() => setView(sessionReturn)}>
                        {text(
                            sessionReturn === 'issues'
                                ? evidenceLabel('返回工单', 'Back to issue')
                                : evidenceLabel(
                                      '返回 Agent 与提示词',
                                      'Back to agents and prompts',
                                  ),
                        )}
                    </PrimButton>
                )}
                <PrimButton
                    onClick={() => {
                        navigator.clipboard?.writeText(detail.meta.id);
                        say('Session ID 已复制');
                    }}
                >
                    {text('复制 Session ID')}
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
                <p style={{ ...metaStyle, color: T.warn }}>{t('conversationUnavailable')}</p>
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
                    <div style={metaStyle}>
                        {text(
                            [evidence.path, evidence.mode, evidence.version?.slice(0, 12)]
                                .filter(Boolean)
                                .join(' · '),
                        )}
                    </div>
                    <Evidence
                        label={evidenceLabel(
                            '实际发送的提示词（脱敏）',
                            'Rendered prompt (redacted)',
                        )}
                        value={evidence.text}
                        open={sessionReturn === 'team'}
                    />
                </section>
            ) : (
                <p style={metaStyle}>
                    {evidenceLabel(
                        '该会话没有归档实际提示词。',
                        'No rendered prompt was archived for this session.',
                    )}
                </p>
            )}
            {task && (
                <Evidence
                    label={evidenceLabel('输入摘要', 'Input summary')}
                    value={attempt?.input_summary ?? task.input_artifacts}
                />
            )}
            {task && (
                <Evidence
                    label={evidenceLabel('执行结论', 'Outcome')}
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
                    <summary
                        style={{
                            fontSize: FS.title,
                            fontWeight: 650,
                            cursor: 'pointer',
                        }}
                    >
                        {text(
                            evidenceLabel('工具调用', 'Tool calls') +
                                ' · ' +
                                detail.tool_calls.length,
                        )}
                    </summary>
                    {detail.tool_calls.map((call, index) => (
                        <div
                            key={index}
                            style={{
                                ...metaStyle,
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: PAD.rowSub,
                            }}
                        >
                            <b style={{ color: T.fg2, marginRight: 8 }}>{text(call.name)}</b>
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
            {text(timeline)}
        </div>
    ) : (
        <EmptyState>
            {evidenceLabel(
                '选择一次执行查看提示词、工具调用和会话记录。',
                'Select an attempt to inspect the prompt, tools and transcript.',
            )}
        </EmptyState>
    );
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'minmax(0, .9fr) minmax(0, 1.3fr)',
                gap: 12,
                alignItems: 'start',
            }}
        >
            <Card title={evidenceLabel('运行轨迹', 'Run traces')}>
                {groupsView.length ? (
                    groupsView
                ) : (
                    <EmptyState>
                        {text(
                            '尚未捕获到 Agent Session。角色会话运行后，事件轨迹会自动归档到 Issue。',
                        )}
                    </EmptyState>
                )}
            </Card>
            <Card
                title={
                    detail
                        ? evidenceLabel('会话详情', 'Session details')
                        : evidenceLabel('执行轨迹', 'Execution trace')
                }
                extra={
                    detail && (
                        <PrimButton
                            onClick={() => {
                                setSessionDetail(null);
                                setSelectedSession(null);
                                setSessionReturn(null);
                            }}
                        >
                            {text('关闭详情')}
                        </PrimButton>
                    )
                }
            >
                {text(trace)}
            </Card>
        </div>
    );
}
export { Sessions };
