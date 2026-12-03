import React, { useEffect, useRef, useState } from 'react';
import { T, STATUS_META } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, Evidence, PrimButton, UsageMeter, TagChip } from './components.jsx';
import { attemptUsage, formatElapsed } from './format.js';
import { MarkdownReport } from './stage-report.jsx';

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
    const metaCls = 'text-[12px] text-caption';
    const evidence = attempt.output?.execution_evidence;
    const observed = evidence?.observed_model;
    const usage = attemptUsage(attempt);
    return (
        <details open={open} className="border-t border-line py-[9px]">
            <summary className="cursor-pointer text-ink list-none">
                <b className="text-[13px]">{`${bi('尝试', 'Attempt')} ${attempt.number}`}</b>
                <span className="mx-[7px]">
                    <Pill s={attempt.status} />
                </span>
                <span className={metaCls}>{duration(attempt.duration_ms)}</span>
                {attempt.retry_scheduled && (
                    <span className={`${metaCls} ml-[7px]`}>
                        {bi('已安排重试', 'Retry scheduled')}
                    </span>
                )}
            </summary>
            <div className={`${metaCls} mt-[7px]`}>
                {[fmtTime(attempt.started_at), fmtTime(attempt.finished_at)]
                    .filter(Boolean)
                    .join(' → ')}
            </div>
            {evidence && (
                <div className={metaCls}>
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
                <div className="mt-[7px] px-2 py-1.5 bg-inset rounded-inner text-[11px]">
                    <b className="text-muted">{bi('子任务清单 (TaskTracker)', 'TaskTracker checklist')}</b>
                    <ul className="mt-1 mb-0 pl-[18px]">
                        {attempt.output.subtasks.map((st, idx) => (
                            <li
                                key={st.id ?? idx}
                                className={st.status === 'done' ? 'text-ok' : 'text-muted'}
                            >
                                {`[${st.status ?? 'todo'}] ${st.title ?? st.id}`}
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {(attempt.output?.stuck_alert || attempt.output?.budget_alert) && (
                <div className="mt-1.5 px-2 py-[5px] rounded-inner border border-warn text-[11px] text-warn">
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
            <div className="mt-[7px]">
                <UsageMeter usage={usage} />
            </div>
            <MarkdownReport
                title={bi('本次尝试的交接文档', 'Handoff for this attempt')}
                body={attempt.input_summary?.handoff_markdown}
            />
            <Evidence label={bi('输入摘要', 'Input summary')} value={attempt.input_summary} />
            <Evidence label={bi('执行结论', 'Outcome')} value={attempt.output ?? attempt.error} />
            {(attempt.error || attempt.output?.summary) && (
                <p
                    className={`${metaCls} my-1.5 [overflow-wrap:anywhere] ${
                        attempt.error ? 'text-err' : 'text-muted'
                    }`}
                >
                    {attempt.error || attempt.output.summary}
                </p>
            )}
            {attempt.session_id && (
                <div className="mt-[7px]">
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
            <div className="min-w-0">
            <div className="relative">
                <div
                    ref={scroller}
                    tabIndex={0}
                    className="laep-dag-surface overflow-auto"
                    aria-label={bi(
                        '任务依赖图，可横向滚动',
                        'Task dependency graph, scroll horizontally',
                    )}
                >
                    <div
                        className="relative"
                        style={{ width: layout.width, height: layout.height }}
                    >
                        <svg
                            width={layout.width}
                            height={layout.height}
                            aria-hidden={true}
                            className="absolute inset-0 pointer-events-none"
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
                                    className={`laep-dag-node laep-node absolute overflow-hidden box-border text-left cursor-pointer text-ink ${
                                        active
                                            ? 'bg-paper border-accent'
                                            : onChain
                                              ? 'bg-inset border-line-strongest'
                                              : 'bg-inset border-line'
                                    }`}
                                    style={{
                                        left: x,
                                        top: y,
                                        width: nodeWidth,
                                        height: nodeHeight,
                                        borderLeft: `3px solid ${tone}`,
                                    }}
                                >
                                    <b className="line-clamp-2 text-[13px] leading-[1.25]">
                                        {task.title}
                                    </b>
                                    <div className="truncate text-[11px] text-caption mt-[3px] mb-1">
                                        {[
                                            task.owner_role,
                                            task.attempt_count ? `×${task.attempt_count}` : null,
                                            formatElapsed(lastAttempt?.duration_ms),
                                        ]
                                            .filter(Boolean)
                                            .join(' · ')}
                                    </div>
                                    <div className="flex items-center gap-[5px] flex-wrap">
                                        <Pill s={task.status} />
                                        {task.executor && (
                                            <span className="text-[11px] text-caption">
                                                {task.executor}
                                            </span>
                                        )}
                                        {Array.isArray(task.subagents) &&
                                            task.subagents.length > 0 && (
                                                <span className="text-[11px] text-accent">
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
                        className="absolute top-0 right-0 bottom-0 w-10 pointer-events-none bg-[linear-gradient(to_right,transparent,var(--wb-paper,rgba(0,0,0,.04)))]"
                    />
                )}
            </div>
            <div className="text-[11px] text-caption mt-0.5">
                {overflowing
                    ? bi(
                          '横向滚动查看完整依赖链，点击节点查看步骤详情',
                          'Scroll horizontally for the full chain; select a node for details',
                      )
                    : bi('点击节点查看步骤详情', 'Select a node for details')}
            </div>
            <section
                key={selected.id}
                className="py-[10px] px-3 mt-2.5 bg-paper rounded-inner"
                style={{ borderLeft: `3px solid ${selectedTone}` }}
            >
                <div className="flex items-baseline gap-[9px] flex-wrap pb-[7px]">
                    <b className="text-[13px]">{selected.title}</b>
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
                    <span className="flex-1" />
                    <span className="text-[12px] text-caption">
                        {bi('节点时间线', 'Task timeline')}
                    </span>
                </div>
                {selected.depends_on?.length > 0 && (
                    <div className="text-[12px] text-caption mb-[7px]">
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
                    <div className="text-[12px] text-caption">
                        {selected.attempt_count
                            ? bi(
                                  `已计数 ${selected.attempt_count} 次尝试，但未捕获结构化详情`,
                                  `${selected.attempt_count} attempt(s) counted; structured details were not captured`,
                              )
                            : bi('暂无执行尝试', 'No execution attempts recorded')}
                    </div>
                )}
                {!attempts.length && selected.session_id && (
                    <div className="mt-[7px]">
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
            className="overflow-auto py-1"
            tabIndex={0}
            aria-label={bi(
                '工作流依赖图，可横向滚动',
                'Workflow dependency graph, scroll horizontally',
            )}
        >
            <div className="relative" style={{ width: layout.width, height: layout.height }}>
                <svg
                    width={layout.width}
                    height={layout.height}
                    aria-hidden="true"
                    className="absolute inset-0 pointer-events-none"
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
                            className="laep-node absolute overflow-hidden box-border flex flex-col gap-[3px]"
                            style={{ left: x, top: y, width: nodeWidth, height: nodeHeight }}
                        >
                            <b className="text-[13px]">{task.title ?? task.id}</b>
                            <span className="text-[12px] text-caption">
                                {task.role ?? task.type ?? ''}
                            </span>
                            <span className="text-[12px] text-caption">
                                {[
                                    task.executor && `exec:${task.executor}`,
                                    task.model_route && `model:${task.model_route}`,
                                    task.tool_policy,
                                ]
                                    .filter(Boolean)
                                    .join(' · ') || '—'}
                            </span>
                            <span className="text-[11px] text-caption">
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
