import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { T, TYPO, PAD, R, FS, mono, inputStyle } from './styles.js';
import { useLanguage } from './language.jsx';
import {
    Pill,
    PrimButton,
    Section,
    EmptyState,
    Timeline,
    AuditRow,
    TagChip,
} from './components.jsx';
import { useHost } from './host.jsx';
import { WorktreeAudit } from './worktree-audit.jsx';

function SubagentNode({ node, depth = 0, steeringId, setSteeringId, steerText, setSteerText }) {
    const { act, busy } = useWorkspace();
    const { api } = useHost();
    const { bi, t } = useLanguage();
    const isActive = ['running', 'paused', 'queued'].includes(node.status);
    const usage = node.usage;
    const totalTokens = usage
        ? Number(usage.input_tokens ?? 0) + Number(usage.output_tokens ?? 0)
        : null;

    return (
        <div
            style={{
                marginLeft: depth * 18,
                borderLeft: depth > 0 ? `2px solid ${T.border}` : 'none',
                paddingLeft: depth > 0 ? 10 : 0,
                borderTop: `1px solid ${T.hairline}`,
                paddingTop: 8,
                paddingBottom: 8,
            }}
        >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <b style={{ fontSize: FS.title }}>{node.role ?? 'subagent'}</b>
                <Pill s={node.status ?? 'running'} />
                {node.executor && <TagChip tag={`exec:${node.executor}`} compact />}
                {node.model && <TagChip tag={node.model} compact />}
                {node.condensed && <TagChip tag={bi('已压缩', 'condensed')} compact />}
                <span style={{ ...mono, fontSize: 10, color: T.fg3 }}>
                    {node.child_session_id ?? node.id}
                </span>
                <span style={{ flex: 1 }} />
                {totalTokens != null && (
                    <span style={{ fontSize: 10, color: T.fg3 }}>
                        {`${totalTokens.toLocaleString()} tok`}
                        {usage?.cost_usd != null ? ` · $${Number(usage.cost_usd).toFixed(4)}` : ''}
                    </span>
                )}
                {isActive && (
                    <>
                        {node.status === 'paused' ? (
                            <PrimButton
                                busy={busy === `sub:resume:${node.id}`}
                                disabled={busy != null}
                                onClick={() =>
                                    act(`sub:resume:${node.id}`, () =>
                                        api(`subagents/${encodeURIComponent(node.id)}/resume`, {
                                            body: {},
                                        }),
                                    )
                                }
                            >
                                {t('resume')}
                            </PrimButton>
                        ) : (
                            <PrimButton
                                busy={busy === `sub:pause:${node.id}`}
                                disabled={busy != null}
                                onClick={() =>
                                    act(`sub:pause:${node.id}`, () =>
                                        api(`subagents/${encodeURIComponent(node.id)}/pause`, {
                                            body: {},
                                        }),
                                    )
                                }
                            >
                                {t('pause')}
                            </PrimButton>
                        )}
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                setSteeringId(steeringId === node.id ? null : node.id)
                            }
                        >
                            {bi('注入引导', 'Steer')}
                        </PrimButton>
                        <PrimButton
                            variant="danger"
                            busy={busy === `sub:cancel:${node.id}`}
                            disabled={busy != null}
                            onClick={() =>
                                act(`sub:cancel:${node.id}`, () =>
                                    api(`subagents/${encodeURIComponent(node.id)}/cancel`, {
                                        body: { reason: 'operator_cancelled' },
                                    }),
                                )
                            }
                        >
                            {t('cancel')}
                        </PrimButton>
                    </>
                )}
            </div>
            <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 4 }}>
                {[
                    node.run_id && `run:${node.run_id}`,
                    node.task_id && `task:${node.task_id}`,
                    node.attempt_id && `attempt:${node.attempt_id}`,
                    node.parent_session_id && `parent:${node.parent_session_id}`,
                ]
                    .filter(Boolean)
                    .join(' · ')}
            </div>
            {Array.isArray(node.steering_messages) && node.steering_messages.length > 0 && (
                <div style={{ fontSize: FS.hint, color: T.accent, marginTop: 4 }}>
                    {bi('运行中引导：', 'Steering: ') +
                        node.steering_messages.map((m) => m.instruction ?? m).join(' | ')}
                </div>
            )}
            {steeringId === node.id && (
                <form
                    onSubmit={async (e) => {
                        e.preventDefault();
                        const text = steerText.trim();
                        if (!text) return;
                        await act(`sub:steer:${node.id}`, () =>
                            api(`subagents/${encodeURIComponent(node.id)}/steer`, {
                                body: { instruction: text },
                            }),
                        );
                        setSteerText('');
                        setSteeringId(null);
                    }}
                    style={{ display: 'flex', gap: 6, marginTop: 8 }}
                >
                    <input
                        style={{ ...inputStyle, flex: 1 }}
                        value={steerText}
                        onChange={(e) => setSteerText(e.target.value)}
                        placeholder={bi(
                            '输入运行中引导指令（如：先收缩 diff 范围并运行 platform_verify）',
                            'Enter mid-run steering instruction (e.g. narrow diff and run platform_verify)',
                        )}
                    />
                    <PrimButton variant="primary" type="submit" disabled={busy != null}>
                        {bi('发送引导', 'Send')}
                    </PrimButton>
                </form>
            )}
            {(node.children ?? []).map((child) => (
                <SubagentNode
                    key={child.id}
                    node={child}
                    depth={depth + 1}
                    steeringId={steeringId}
                    setSteeringId={setSteeringId}
                    steerText={steerText}
                    setSteerText={setSteerText}
                />
            ))}
        </div>
    );
}

function Observability() {
    const { eventRows, auditRows, cc, subagents, act, busy, narrow } = useWorkspace();
    const { bi, t } = useLanguage();
    const { api } = useHost();
    const [steeringId, setSteeringId] = useState(null);
    const [steerText, setSteerText] = useState('');

    const outboxRows = cc?.outbox ?? [];
    const subagentTrees = subagents?.tree ?? subagents?.trees ?? [];
    const subagentSessions = subagents?.sessions ?? [];
    const stuckAlerts = subagents?.alerts ?? [];
    const budgetSnapshots = subagents?.budgets ?? [];
    const explainers = [
        [
            bi('Subagents · 父子会话树', 'Subagents · Session hierarchy'),
            bi(
                '按 Run → Task → Attempt → Parent/Child 追踪子代理，支持暂停、恢复与运行中引导。',
                'Tracks Run → Task → Attempt → Parent/Child subagents with pause, resume, and mid-run steering.',
            ),
        ],
        [bi('Domain Events · 状态事实', 'Domain events · State facts'), t('eventsExplain')],
        [bi('Audit & Outbox · 责任与投递', 'Audit & Outbox · Governance'), t('outboxExplain')],
    ];

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
                style={{
                    display: 'grid',
                    gridTemplateColumns: narrow ? '1fr' : 'repeat(3, minmax(0, 1fr))',
                    gap: 16,
                }}
            >
                {explainers.map(([heading, desc]) => (
                    <div key={heading}>
                        <div style={{ ...TYPO.label, color: T.fg3 }}>{heading}</div>
                        <div style={{ ...TYPO.meta, color: T.fg2, marginTop: 4 }}>{desc}</div>
                    </div>
                ))}
            </div>

            <Section
                title={bi('Subagent 父子会话树与运行控制', 'Subagent Session Tree & Mid-Run Controls')}
                count={subagentSessions.length}
            >
                {subagentTrees.length ? (
                    subagentTrees.map((root) => (
                        <SubagentNode
                            key={root.id}
                            node={root}
                            steeringId={steeringId}
                            setSteeringId={setSteeringId}
                            steerText={steerText}
                            setSteerText={setSteerText}
                        />
                    ))
                ) : (
                    <EmptyState>
                        {bi(
                            '当前没有活跃或历史 Subagent 会话树。启动支持并行子代理的工作流（如 repo.issue-fix）后将在此呈现。',
                            'No active or recorded Subagent session trees. Run a workflow with subagent delegation (such as repo.issue-fix) to inspect hierarchy and steering.',
                        )}
                    </EmptyState>
                )}
                {(stuckAlerts.length > 0 || budgetSnapshots.length > 0) && (
                    <div
                        style={{
                            marginTop: 10,
                            paddingTop: 8,
                            borderTop: `1px solid ${T.hairline}`,
                            display: 'flex',
                            gap: 12,
                            flexWrap: 'wrap',
                            fontSize: FS.hint,
                            color: T.fg2,
                        }}
                    >
                        {stuckAlerts.length > 0 && (
                            <span style={{ color: T.warn }}>
                                {bi(
                                    `StuckDetector 告警：${stuckAlerts.length} 条`,
                                    `StuckDetector alerts: ${stuckAlerts.length}`,
                                )}
                            </span>
                        )}
                        {budgetSnapshots.length > 0 && (
                            <span>
                                {bi(
                                    `BudgetGuard 监控作用域：${budgetSnapshots.length} 个`,
                                    `BudgetGuard active scopes: ${budgetSnapshots.length}`,
                                )}
                            </span>
                        )}
                    </div>
                )}
            </Section>

            <Section title={bi('领域事件', 'Domain Events')} count={eventRows.length}>
                <div style={{ ...TYPO.meta, color: T.fg3, marginBottom: 10 }}>
                    {t('logsExplain') +
                        bi(
                            ' 本页面不是进程 stdout/stderr 日志；进程级日志仍由 DSH/Node 宿主采集。',
                            ' This is not process stdout/stderr; host-level logs remain in DSH/Node runtime logging.',
                        )}
                </div>
                <Timeline
                    events={eventRows}
                    empty={bi('暂无领域事件。', 'No domain events yet.')}
                />
            </Section>

            <Section title={bi('审计日志', 'Audit Log')} count={auditRows.length}>
                <div style={{ ...TYPO.meta, color: T.fg3, marginBottom: 10 }}>
                    {t('auditExplain')}
                </div>
                {auditRows.length ? (
                    auditRows.map((entry) => <AuditRow key={entry.id} entry={entry} />)
                ) : (
                    <EmptyState>{bi('暂无审计记录。', 'No audit records yet.')}</EmptyState>
                )}
            </Section>

            <Section
                title={bi('发件箱', 'Outbox')}
                count={outboxRows.length}
                extra={
                    <PrimButton
                        variant="text"
                        busy={busy === 'outbox:drain'}
                        disabled={busy != null}
                        onClick={() =>
                            act('outbox:drain', () => api('outbox/drain', { body: { limit: 100 } }))
                        }
                    >
                        {bi('立即处理事件队列', 'Process event queue now')}
                    </PrimButton>
                }
            >
                <div style={{ ...TYPO.meta, color: T.fg3, marginBottom: 8 }}>
                    {bi(
                        `待处理：${cc?.counts?.pending_outbox ?? 0} · Outbox 使用持久化状态、租约和指数退避；仅处理已注册的内部事件类型。`,
                        `Pending: ${cc?.counts?.pending_outbox ?? 0} · Outbox uses persistent state, leases and exponential backoff; only registered internal event types are processed.`,
                    )}
                </div>
                {outboxRows.length ? (
                    outboxRows.map((x) => (
                        <div
                            key={x.id}
                            style={{
                                borderTop: `1px solid ${T.hairline}`,
                                padding: PAD.rowSub,
                                display: 'flex',
                                gap: 8,
                                alignItems: 'center',
                                flexWrap: 'wrap',
                            }}
                        >
                            <b style={{ ...TYPO.meta, fontWeight: 600 }}>{x.kind}</b>
                            <Pill s={x.status} />
                            <span
                                style={{
                                    ...TYPO.meta,
                                    color: T.fg3,
                                    overflowWrap: 'anywhere',
                                }}
                            >
                                {x.last_error ?? x.id}
                            </span>
                            <span style={{ flex: 1 }} />
                            {x.status === 'dead' && (
                                <PrimButton
                                    onClick={() =>
                                        act('outbox:retry:' + x.id, () =>
                                            api(`outbox/${x.id}/retry`, { body: {} }),
                                        )
                                    }
                                >
                                    {t('retry')}
                                </PrimButton>
                            )}
                        </div>
                    ))
                ) : (
                    <EmptyState>{bi('Outbox 队列为空。', 'Outbox queue is empty.')}</EmptyState>
                )}
            </Section>

            <WorktreeAudit />
        </div>
    );
}

export { Observability };
