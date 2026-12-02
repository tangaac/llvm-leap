import React, { useState } from 'react';
import { FS, T, NODE, R } from './styles.js';
import { useLanguage } from './language.jsx';
import { Pill, Evidence, PrimButton } from './components.jsx';

function AttemptEvidence({ attempt, task, openSession, open }) {
    const { text, evidenceLabel, duration, fmtTime } = useLanguage();
    const meta = { fontSize: FS.meta, color: T.fg3 };
    const evidence = attempt.output?.execution_evidence;
    const observed = evidence?.observed_model;
    return (
        <details open={open} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: '9px 0' }}>
            <summary style={{ cursor: 'pointer', color: T.fg }}>
                <b style={{ fontSize: FS.title }}>
                    {text(evidenceLabel('尝试', 'Attempt') + ' ' + attempt.number)}
                </b>
                <span style={{ margin: '0 7px' }}>
                    <Pill s={attempt.status} />
                </span>
                <span style={meta}>{duration(attempt.duration_ms)}</span>
                {attempt.retry_scheduled && (
                    <span style={{ ...meta, marginLeft: 7 }}>
                        {evidenceLabel('已安排重试', 'Retry scheduled')}
                    </span>
                )}
            </summary>
            <div style={{ ...meta, marginTop: 7 }}>
                {text(
                    [fmtTime(attempt.started_at), fmtTime(attempt.finished_at)]
                        .filter(Boolean)
                        .join(' → '),
                )}
            </div>
            <Evidence
                label={evidenceLabel('输入摘要', 'Input summary')}
                value={attempt.input_summary}
            />
            {evidence && (
                <div style={meta}>
                    {evidenceLabel('实际模型', 'Observed model')}{' '}
                    {text(observed
                        ? [observed.provider, observed.model].filter(Boolean).join('/')
                        : evidenceLabel('未采集', 'Unavailable'))}
                    {' · '}{text(evidence.preset)}
                </div>
            )}
            <Evidence
                label={evidenceLabel('执行结论', 'Outcome')}
                value={attempt.output ?? attempt.error}
            />
            {(attempt.error || attempt.output?.summary) && (
                <p
                    style={{
                        ...meta,
                        color: attempt.error ? T.err : T.fg2,
                        margin: '6px 0',
                        overflowWrap: 'anywhere',
                    }}
                >
                    {text(attempt.error || attempt.output.summary)}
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
                        {evidenceLabel('查看提示词与会话', 'Open prompt and conversation')}
                    </PrimButton>
                </div>
            )}
        </details>
    );
}

function TaskGraph({ run, openSession, inspectedTask }) {
    const { evidenceLabel, text } = useLanguage();
    const tasks = run.tasks ?? [];
    const [selectedId, setSelectedId] = useState(inspectedTask?.id ?? null);
    const selected =
        tasks.find((task) => task.id === selectedId) ??
        tasks.find((task) => task.status === 'running' || task.status === 'waiting_human') ??
        tasks.find((task) => task.attempts?.length) ??
        tasks[0];
    if (!selected) return null;
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const positions = new Map(),
        ranks = new Map(),
        rows = [];
    function rank(task) {
        if (!ranks.has(task.id)) {
            const parents = (task.depends_on ?? []).map((id) => byId.get(id)).filter(Boolean);
            ranks.set(task.id, parents.length ? Math.max(...parents.map(rank)) + 1 : 0);
        }
        return ranks.get(task.id);
    }
    const nodeWidth = 174,
        nodeHeight = 87,
        columnGap = 30,
        rowGap = 12,
        inset = 5;
    for (const task of tasks) {
        const column = rank(task),
            row = rows[column] ?? 0;
        rows[column] = row + 1;
        positions.set(task.id, {
            x: inset + column * (nodeWidth + columnGap),
            y: inset + row * (nodeHeight + rowGap),
        });
    }
    const width = rows.length * (nodeWidth + columnGap) - columnGap + inset * 2;
    const height = Math.max(...rows) * (nodeHeight + rowGap) - rowGap + inset * 2;
    const edges = tasks.flatMap((task) =>
        (task.depends_on ?? []).flatMap((id) => {
            const from = positions.get(id);
            if (!from) return [];
            const to = positions.get(task.id);
            const x = from.x + nodeWidth,
                y = from.y + nodeHeight / 2,
                endY = to.y + nodeHeight / 2;
            const bend = x + columnGap / 2;
            const active = task.id === selected.id || id === selected.id;
            const line =
                rank(task) - rank(byId.get(id)) > 1
                    ? `M${x} ${y} H${bend} V2 H${to.x - 8} V${endY} H${to.x}`
                    : `M${x} ${y} H${bend} V${endY} H${to.x}`;
            return [
                <path
                    key={task.id + ':' + id}
                    d={line + ' m-5 -4 l5 4 -5 4'}
                    fill="none"
                    stroke={active ? T.accent : T.fg3}
                    strokeWidth={active ? 1.8 : 1.15}
                />,
            ];
        }),
    );
    const attempts = selected.attempts ?? [];
    return (
        <div style={{ minWidth: 0 }}>
            <div
                tabIndex={0}
                aria-label={evidenceLabel(
                    '任务依赖图，可横向滚动',
                    'Task dependency graph, scroll horizontally',
                )}
                style={{ overflow: 'auto', padding: '4px 0' }}
            >
                <div style={{ position: 'relative', width, height }}>
                    <svg
                        width={width}
                        height={height}
                        aria-hidden={true}
                        style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}
                    >
                        {text(edges)}
                    </svg>
                    {tasks.map((task) => {
                        const { x, y } = positions.get(task.id),
                            active = task.id === selected.id;
                        return (
                            <button
                                key={task.id}
                                type="button"
                                title={task.title}
                                aria-pressed={active}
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
                                    background: active ? T.layer2 : T.layer1,
                                    borderColor: active ? T.accent : T.borderSoft,
                                }}
                            >
                                <b
                                    style={{
                                        display: '-webkit-box',
                                        WebkitLineClamp: 2,
                                        WebkitBoxOrient: 'vertical',
                                        fontSize: FS.title,
                                        lineHeight: 1.2,
                                        overflow: 'hidden',
                                    }}
                                >
                                    {text(task.title)}
                                </b>
                                <div
                                    style={{
                                        fontSize: FS.hint,
                                        color: T.fg3,
                                        overflow: 'hidden',
                                        margin: '3px 0',
                                        whiteSpace: 'nowrap',
                                        textOverflow: 'ellipsis',
                                    }}
                                >
                                    {text(task.owner_role)}
                                </div>
                                <Pill s={task.status} />
                            </button>
                        );
                    })}
                </div>
            </div>
            <section
                key={selected.id}
                style={{
                    padding: '10px 12px',
                    marginTop: 8,
                    background: T.layer2,
                    border: `1px solid ${T.borderSoft}`,
                    borderRadius: R.inner,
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
                    <b style={{ fontSize: FS.title }}>{text(selected.title)}</b>
                    <span style={{ fontSize: FS.meta, color: T.fg3 }}>
                        {evidenceLabel('节点时间线', 'Task timeline')}
                    </span>
                </div>
                {selected.depends_on?.length > 0 && (
                    <div style={{ fontSize: FS.meta, color: T.fg3, marginBottom: 7 }}>
                        {text(
                            evidenceLabel('依赖 · ', 'Depends on · ') +
                                selected.depends_on
                                    .map((id) => byId.get(id)?.title ?? id)
                                    .join(', '),
                        )}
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
                            ? evidenceLabel(`已计数 ${selected.attempt_count} 次尝试，但未捕获结构化详情`, `${selected.attempt_count} attempt(s) counted; structured details were not captured`)
                            : evidenceLabel('暂无执行尝试', 'No execution attempts recorded')}
                    </div>
                )}
                {!attempts.length && selected.session_id && (
                    <PrimButton onClick={() => openSession(selected)}>
                        {evidenceLabel('查看提示词与会话', 'Open prompt and conversation')}
                    </PrimButton>
                )}
            </section>
        </div>
    );
}

function WorkflowGraph({ workflow }) {
    const { evidenceLabel, text } = useLanguage();
    const tasks = workflow.tasks ?? [];
    if (!tasks.length) return null;
    const byId = new Map(tasks.map((task) => [task.id, task]));
    const ranks = new Map();
    const positions = new Map();
    const rows = [];
    function rank(task, visiting = new Set()) {
        if (ranks.has(task.id)) return ranks.get(task.id);
        if (visiting.has(task.id)) return 0;
        const next = new Set(visiting).add(task.id);
        const parents = (task.depends_on ?? []).map((id) => byId.get(id)).filter(Boolean);
        const value = parents.length ? Math.max(...parents.map((parent) => rank(parent, next))) + 1 : 0;
        ranks.set(task.id, value);
        return value;
    }
    const nodeWidth = 205;
    const nodeHeight = 112;
    const columnGap = 42;
    const rowGap = 12;
    const inset = 5;
    tasks.forEach((task) => {
        const column = rank(task);
        const row = rows[column] ?? 0;
        rows[column] = row + 1;
        positions.set(task.id, {
            x: inset + column * (nodeWidth + columnGap),
            y: inset + row * (nodeHeight + rowGap),
        });
    });
    const width = rows.length * (nodeWidth + columnGap) - columnGap + inset * 2;
    const height = Math.max(...rows) * (nodeHeight + rowGap) - rowGap + inset * 2;
    const edges = tasks.flatMap((task) => (task.depends_on ?? []).flatMap((id) => {
        const from = positions.get(id);
        const to = positions.get(task.id);
        if (!from || !to) return [];
        const x = from.x + nodeWidth;
        const y = from.y + nodeHeight / 2;
        const targetY = to.y + nodeHeight / 2;
        const bend = x + columnGap / 2;
        return [<path key={`${id}:${task.id}`} d={`M${x} ${y} H${bend} V${targetY} H${to.x} m-5 -4 l5 4 -5 4`} fill="none" stroke={T.fg3} strokeWidth="1.25" />];
    }));
    return (
        <div style={{ overflow: 'auto', padding: '4px 0' }} tabIndex={0} aria-label={evidenceLabel('工作流依赖图，可横向滚动', 'Workflow dependency graph, scroll horizontally')}>
            <div style={{ position: 'relative', width, height }}>
                <svg width={width} height={height} aria-hidden="true" style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }}>{text(edges)}</svg>
                {tasks.map((task) => {
                    const { x, y } = positions.get(task.id);
                    return <article key={task.id} style={{ ...NODE, position: 'absolute', left: x, top: y, width: nodeWidth, height: nodeHeight, overflow: 'hidden' }}>
                        <b style={{ fontSize: FS.title }}>{text(task.title ?? task.id)}</b>
                        <span style={{ fontSize: FS.meta, color: T.fg3 }}>{text(task.role ?? task.type ?? '')}</span>
                        <span style={{ fontSize: FS.meta, color: T.fg3 }}>{text(task.tool_policy ?? '—')}</span>
                        <span style={{ fontSize: FS.hint, color: T.fg3 }}>{text(evidenceLabel(`${task.acceptance?.length ?? 0} 项验收标准`, `${task.acceptance?.length ?? 0} acceptance criteria`))}</span>
                    </article>;
                })}
            </div>
        </div>
    );
}

// 统计卡：总览与 analytics 共用（左侧竖条 + 大数值）；accent 同时染色竖条与数值

export { AttemptEvidence, TaskGraph, WorkflowGraph };
