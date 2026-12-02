import React, { useEffect, useRef, useState } from 'react';
import { FS, T, NODE, R, STATUS_META } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, Evidence, PrimButton, UsageMeter, TagChip } from './components.jsx';
import { attemptUsage, formatElapsed } from './format.js';

// 统一 DAG 拓扑分层与正交路径计算（带环检测），供 TaskGraph 和 WorkflowGraph 共用。
function layoutDag(nodes, { nodeWidth, nodeHeight, columnGap, rowGap, inset, hopOver = false }) {
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const ranks = new Map();
    const positions = new Map();
    const rows = [];

    function rank(node, visiting = new Set()) {
        if (ranks.has(node.id)) return ranks.get(node.id);
        if (visiting.has(node.id)) return 0;
        const next = new Set(visiting).add(node.id);
        const parents = (node.depends_on ?? []).map((id) => byId.get(id)).filter(Boolean);
        const value = parents.length
            ? Math.max(...parents.map((parent) => rank(parent, next))) + 1
            : 0;
        ranks.set(node.id, value);
        return value;
    }

    for (const node of nodes) {
        const column = rank(node);
        const row = rows[column] ?? 0;
        rows[column] = row + 1;
        positions.set(node.id, {
            x: inset + column * (nodeWidth + columnGap),
            y: inset + row * (nodeHeight + rowGap),
        });
    }

    const width = Math.max(1, rows.length) * (nodeWidth + columnGap) - columnGap + inset * 2;
    const height = Math.max(1, ...rows) * (nodeHeight + rowGap) - rowGap + inset * 2;
    const edges = [];
    for (const node of nodes) {
        for (const parentId of node.depends_on ?? []) {
            const from = positions.get(parentId);
            const to = positions.get(node.id);
            if (!from || !to) continue;
            const x = from.x + nodeWidth;
            const y = from.y + nodeHeight / 2;
            const endY = to.y + nodeHeight / 2;
            const bend = x + columnGap / 2;
            const span = rank(node) - rank(byId.get(parentId));
            const line =
                hopOver && span > 1
                    ? `M${x} ${y} H${bend} V2 H${to.x - 8} V${endY} H${to.x}`
                    : `M${x} ${y} H${bend} V${endY} H${to.x}`;
            edges.push({
                key: `${parentId}:${node.id}`,
                fromId: parentId,
                toId: node.id,
                d: `${line} m-5 -4 l5 4 -5 4`,
            });
        }
    }

    return { byId, positions, edges, width, height };
}

function AttemptEvidence({ attempt, task, openSession, open }) {
    const { bi, duration, fmtTime } = useLanguage();
    const meta = { fontSize: FS.meta, color: T.fg3 };
    const evidence = attempt.output?.execution_evidence;
    const observed = evidence?.observed_model;
    const usage = attemptUsage(attempt);
    return (
        <details open={open} style={{ borderTop: `1px solid ${T.hairline}`, padding: '9px 0' }}>
            <summary style={{ cursor: 'pointer', color: T.fg, listStyle: 'none' }}>
                <b style={{ fontSize: FS.title }}>{`${bi('尝试', 'Attempt')} ${attempt.number}`}</b>
                <span style={{ margin: '0 7px' }}>
                    <Pill s={attempt.status} />
                </span>
                <span style={meta}>{duration(attempt.duration_ms)}</span>
                {attempt.retry_scheduled && (
                    <span style={{ ...meta, marginLeft: 7 }}>
                        {bi('已安排重试', 'Retry scheduled')}
                    </span>
                )}
            </summary>
            <div style={{ ...meta, marginTop: 7 }}>
                {[fmtTime(attempt.started_at), fmtTime(attempt.finished_at)]
                    .filter(Boolean)
                    .join(' → ')}
            </div>
            {evidence && (
                <div style={meta}>
                    {bi('实际模型', 'Observed model')}{' '}
                    {observed
                        ? [observed.provider, observed.model].filter(Boolean).join('/')
                        : bi('未采集', 'Unavailable')}
                    {evidence.executor ? ` · exec:${evidence.executor}` : ''}
                    {evidence.preset ? ` · ${evidence.preset}` : ''}
                    {evidence.condensed ? ` · ${bi('已压缩上下文', 'Condensed')}` : ''}
                </div>
            )}
            {Array.isArray(attempt.output?.subtasks) && attempt.output.subtasks.length > 0 && (
                <div
                    style={{
                        marginTop: 7,
                        padding: '6px 8px',
                        background: T.layer1,
                        borderRadius: R.inner,
                        fontSize: FS.hint,
                    }}
                >
                    <b style={{ color: T.fg2 }}>{bi('子任务清单 (TaskTracker)', 'TaskTracker checklist')}</b>
                    <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                        {attempt.output.subtasks.map((st, idx) => (
                            <li key={st.id ?? idx} style={{ color: st.status === 'done' ? T.ok : T.fg2 }}>
                                {`[${st.status ?? 'todo'}] ${st.title ?? st.id}`}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {(attempt.output?.stuck_alert || attempt.output?.budget_alert) && (
                <div
                    style={{
                        marginTop: 6,
                        padding: '5px 8px',
                        borderRadius: R.inner,
                        border: `1px solid ${T.warn}`,
                        fontSize: FS.hint,
                        color: T.warn,
                    }}
                >
                    {attempt.output?.stuck_alert && (
                        <div>
                            {bi('卡死告警：', 'Stuck alert: ') +
                                (attempt.output.stuck_alert.reason ??
                                    JSON.stringify(attempt.output.stuck_alert))}
                        </div>
                    )}
                    {attempt.output?.budget_alert && (
                        <div>
                            {bi('预算告警：', 'Budget alert: ') +
                                (attempt.output.budget_alert.reason ??
                                    JSON.stringify(attempt.output.budget_alert))}
                        </div>
                    )}
                </div>
            )}
            <div style={{ marginTop: 7 }}>
                <UsageMeter usage={usage} />
            </div>
            <Evidence label={bi('输入摘要', 'Input summary')} value={attempt.input_summary} />
            <Evidence label={bi('执行结论', 'Outcome')} value={attempt.output ?? attempt.error} />
            {(attempt.error || attempt.output?.summary) && (
                <p
                    style={{
                        ...meta,
                        color: attempt.error ? T.err : T.fg2,
                        margin: '6px 0',
                        overflowWrap: 'anywhere',
                    }}
                >
                    {attempt.error || attempt.output.summary}
                </p>
            )}
            {attempt.session_id && (
                <div style={{ marginTop: 7 }}>
                    <PrimButton
                        onClick={() =>
                            openSession({
                                ...task,
                                session_id: attempt.session_id,
                                inspected_attempt: attempt.number,
                            })
                        }
                    >
                        {bi('查看提示词与会话', 'Open prompt and conversation')}
                    </PrimButton>
                </div>
            )}
        </details>
    );
}

function TaskGraph({ run, openSession, inspectedTask }) {
    const { bi } = useLanguage();
    const tasks = run.tasks ?? [];
    const [selectedId, setSelectedId] = useState(inspectedTask?.id ?? null);
    const selected =
        tasks.find((task) => task.id === selectedId) ??
        tasks.find((task) => task.status === 'running' || task.status === 'waiting_human') ??
        tasks.find((task) => task.status === 'failed') ??
        tasks.find((task) => task.attempts?.length) ??
        tasks[0];

    const nodeWidth = 172;
    const nodeHeight = 96;
    const layout = selected
        ? layoutDag(tasks, {
              nodeWidth,
              nodeHeight,
              columnGap: 28,
              rowGap: 14,
              inset: 6,
              hopOver: true,
          })
        : null;

    const scroller = useRef(null);
    const [overflowing, setOverflowing] = useState(false);
    useEffect(() => {
        const el = scroller.current;
        if (!el) return undefined;
        const measure = () => setOverflowing(el.scrollWidth > el.clientWidth + 2);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, [layout?.width, tasks.length]);

    useEffect(() => {
        const el = scroller.current;
        if (!el || !selected) return;
        const node = el.querySelector('[data-selected="true"]');
        if (node) node.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [selected?.id]);

    if (!selected || !layout) return null;

    // 关键链路：从当前焦点任务向上游回溯，标出已走过的依赖路径。
    const chain = new Set([selected.id]);
    let grew = true;
    while (grew) {
        grew = false;
        for (const id of chain) {
            for (const parent of layout.byId.get(id)?.depends_on ?? []) {
                if (!chain.has(parent)) {
                    chain.add(parent);
                    grew = true;
                }
            }
        }
    }

    const attempts = selected.attempts ?? [];
    const selectedTone = STATUS_META[selected.status]?.color ?? T.fg3;

    return (
        <div style={{ minWidth: 0 }}>
            <div style={{ position: 'relative' }}>
                <div
                    ref={scroller}
                    tabIndex={0}
                    aria-label={bi(
                        '任务依赖图，可横向滚动',
                        'Task dependency graph, scroll horizontally',
                    )}
                    style={{ overflow: 'auto', padding: '4px 0' }}
                >
                    <div
                        style={{ position: 'relative', width: layout.width, height: layout.height }}
                    >
                        <svg
                            width={layout.width}
                            height={layout.height}
                            aria-hidden={true}
                            style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
                        >
                            {layout.edges.map((edge) => {
                                const onChain = chain.has(edge.toId) && chain.has(edge.fromId);
                                const active =
                                    edge.toId === selected.id || edge.fromId === selected.id;
                                return (
                                    <path
                                        key={edge.key}
                                        d={edge.d}
                                        fill="none"
                                        stroke={active ? T.accent : onChain ? T.fg3 : T.border}
                                        strokeWidth={active ? 1.8 : onChain ? 1.3 : 1}
                                        opacity={active || onChain ? 1 : 0.7}
                                    />
                                );
                            })}
                        </svg>
                        {tasks.map((task) => {
                            const { x, y } = layout.positions.get(task.id);
                            const active = task.id === selected.id;
                            const tone = STATUS_META[task.status]?.color ?? T.fg3;
                            const onChain = chain.has(task.id);
                            const lastAttempt = (task.attempts ?? []).at(-1);
                            return (
                                <button
                                    key={task.id}
                                    type="button"
                                    title={task.title}
                                    aria-pressed={active}
                                    data-selected={active ? 'true' : 'false'}
                                    onClick={() => setSelectedId(task.id)}
                                    style={{
                                        ...NODE,
                                        position: 'absolute',
                                        left: x,
                                        top: y,
                                        width: nodeWidth,
                                        height: nodeHeight,
                                        boxSizing: 'border-box',
                                        overflow: 'hidden',
                                        textAlign: 'left',
                                        cursor: 'pointer',
                                        color: T.fg,
                                        background: active ? T.layer2 : T.surfaceInset,
                                        borderColor: active
                                            ? T.accent
                                            : onChain
                                              ? T.borderStrong
                                              : T.hairline,
                                        borderLeft: `3px solid ${tone}`,
                                        transition:
                                            'background-color 150ms ease-out, border-color 150ms ease-out',
                                    }}
                                >
                                    <b
                                        style={{
                                            display: '-webkit-box',
                                            WebkitLineClamp: 2,
                                            WebkitBoxOrient: 'vertical',
                                            fontSize: FS.title,
                                            lineHeight: 1.25,
                                            overflow: 'hidden',
                                            color: T.fg,
                                        }}
                                    >
                                        {task.title}
                                    </b>
                                    <div
                                        style={{
                                            fontSize: FS.hint,
                                            color: T.fg3,
                                            overflow: 'hidden',
                                            margin: '3px 0 4px',
                                            whiteSpace: 'nowrap',
                                            textOverflow: 'ellipsis',
                                        }}
                                    >
                                        {[
                                            task.owner_role,
                                            task.attempt_count ? `×${task.attempt_count}` : null,
                                            formatElapsed(lastAttempt?.duration_ms),
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </div>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
                                        <Pill s={task.status} />
                                        {task.executor && (
                                            <span style={{ fontSize: 10, color: T.fg3 }}>
                                                {task.executor}
                                            </span>
                                        )}
                                        {Array.isArray(task.subagents) &&
                                            task.subagents.length > 0 && (
                                                <span style={{ fontSize: 10, color: T.accent }}>
                                                    {`+${task.subagents.length} sub`}
                                                </span>
                                            )}
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
                {overflowing && (
                    <div
                        aria-hidden={true}
                        style={{
                            position: 'absolute',
                            top: 0,
                            right: 0,
                            bottom: 0,
                            width: 40,
                            pointerEvents: 'none',
                            background:
                                'linear-gradient(to right, transparent, var(--dsw-alias-bg-base, rgba(0,0,0,.04)))',
                        }}
                    />
                )}
            </div>
            <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 2 }}>
                {overflowing
                    ? bi(
                          '横向滚动查看完整依赖链，点击节点查看步骤详情',
                          'Scroll horizontally for the full chain; select a node for details',
                      )
                    : bi('点击节点查看步骤详情', 'Select a node for details')}
            </div>
            <section
                key={selected.id}
                style={{
                    padding: '10px 12px',
                    marginTop: 10,
                    background: T.surface,
                    borderRadius: R.inner,
                    borderLeft: `3px solid ${selectedTone}`,
                }}
            >
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 9,
                        flexWrap: 'wrap',
                        paddingBottom: 7,
                    }}
                >
                    <b style={{ fontSize: FS.title }}>{selected.title}</b>
                    <Pill s={selected.status} />
                    {selected.executor && <TagChip tag={`exec:${selected.executor}`} compact />}
                    {selected.model_route && (
                        <TagChip tag={`route:${selected.model_route}`} compact />
                    )}
                    {selected.verifier_profile && (
                        <TagChip tag={`verify:${selected.verifier_profile}`} compact />
                    )}
                    {Array.isArray(selected.subagents) && selected.subagents.length > 0 && (
                        <TagChip
                            tag={`subagents:${selected.subagents.length}`}
                            compact
                        />
                    )}
                    <span style={{ flex: 1 }} />
                    <span style={{ fontSize: FS.meta, color: T.fg3 }}>
                        {bi('节点时间线', 'Task timeline')}
                    </span>
                </div>
                {selected.depends_on?.length > 0 && (
                    <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 7 }}>
                        {`${bi('依赖 · ', 'Depends on · ')}${selected.depends_on
                            .map((id) => layout.byId.get(id)?.title ?? id)
                            .join(', ')}`}
                    </div>
                )}
                {attempts.length ? (
                    attempts.map((attempt, index) => (
                        <AttemptEvidence
                            key={attempt.number}
                            attempt={attempt}
                            task={selected}
                            openSession={openSession}
                            open={
                                (attempt.number === inspectedTask?.inspected_attempt &&
                                    selected.id === inspectedTask?.id) ||
                                index === attempts.length - 1
                            }
                        />
                    ))
                ) : (
                    <div style={{ fontSize: FS.meta, color: T.fg3 }}>
                        {selected.attempt_count
                            ? bi(
                                  `已计数 ${selected.attempt_count} 次尝试，但未捕获结构化详情`,
                                  `${selected.attempt_count} attempt(s) counted; structured details were not captured`,
                              )
                            : bi('暂无执行尝试', 'No execution attempts recorded')}
                    </div>
                )}
                {!attempts.length && selected.session_id && (
                    <div style={{ marginTop: 7 }}>
                        <PrimButton onClick={() => openSession(selected)}>
                            {bi('查看提示词与会话', 'Open prompt and conversation')}
                        </PrimButton>
                    </div>
                )}
            </section>
        </div>
    );
}

function WorkflowGraph({ workflow }) {
    const { bi } = useLanguage();
    const tasks = workflow.tasks ?? [];
    if (!tasks.length) return null;
    const nodeWidth = 205;
    const nodeHeight = 112;
    const layout = layoutDag(tasks, {
        nodeWidth,
        nodeHeight,
        columnGap: 42,
        rowGap: 12,
        inset: 5,
    });
    return (
        <div
            style={{ overflow: 'auto', padding: '4px 0' }}
            tabIndex={0}
            aria-label={bi(
                '工作流依赖图，可横向滚动',
                'Workflow dependency graph, scroll horizontally',
            )}
        >
            <div style={{ position: 'relative', width: layout.width, height: layout.height }}>
                <svg
                    width={layout.width}
                    height={layout.height}
                    aria-hidden="true"
                    style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
                >
                    {layout.edges.map((edge) => (
                        <path
                            key={edge.key}
                            d={edge.d}
                            fill="none"
                            stroke={T.border}
                            strokeWidth="1.25"
                        />
                    ))}
                </svg>
                {tasks.map((task) => {
                    const { x, y } = layout.positions.get(task.id);
                    return (
                        <article
                            key={task.id}
                            style={{
                                ...NODE,
                                position: 'absolute',
                                left: x,
                                top: y,
                                width: nodeWidth,
                                height: nodeHeight,
                                boxSizing: 'border-box',
                                overflow: 'hidden',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 3,
                            }}
                        >
                            <b style={{ fontSize: FS.title }}>{task.title ?? task.id}</b>
                            <span style={{ fontSize: FS.meta, color: T.fg3 }}>
                                {task.role ?? task.type ?? ''}
                            </span>
                            <span style={{ fontSize: FS.meta, color: T.fg3 }}>
                                {[
                                    task.executor && `exec:${task.executor}`,
                                    task.model_route && `model:${task.model_route}`,
                                    task.tool_policy,
                                ]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                            </span>
                            <span style={{ fontSize: FS.hint, color: T.fg3 }}>
                                {[
                                    bi(
                                        `${task.acceptance?.length ?? 0} 项验收标准`,
                                        `${task.acceptance?.length ?? 0} acceptance criteria`,
                                    ),
                                    Array.isArray(task.subagents) && task.subagents.length
                                        ? `${task.subagents.length} subagents`
                                        : null,
                                ]
                                    .filter(Boolean)
                                    .join(' · ')}
                            </span>
                        </article>
                    );
                })}
            </div>
        </div>
    );
}

export { AttemptEvidence, TaskGraph, WorkflowGraph, attemptUsage };
