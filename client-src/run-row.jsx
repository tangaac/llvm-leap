import React, { useState } from 'react';
import { T, R, mono } from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Pill, PrimButton } from './components.jsx';

function RunRow({ run: r }) {
    const [checkpointNotes, setCheckpointNotes] = useState({});
    const { expanded, runTasks, toggleRun, itemTitle, busy, act } = useWorkspace();
    const { text, relTime } = useLanguage();
    const { api } = useHost();
    const open = !!expanded[r.id];
    const detail = runTasks[r.id];
    const tasks = detail?.tasks ?? [];
    const waiting = tasks.filter((t) => t.status === 'waiting_human');
    return (
        <div key={r.id} style={{ borderTop: `1px solid ${T.borderSoft}`, padding: '10px 0' }}>
            <button
                type="button"
                aria-expanded={open}
                onClick={() => toggleRun(r.id)}
                style={{
                    display: 'flex',
                    width: '100%',
                    alignItems: 'center',
                    gap: 8,
                    cursor: 'pointer',
                    flexWrap: 'wrap',
                    border: 'none',
                    padding: '4px 0',
                    background: 'transparent',
                    color: T.fg,
                    textAlign: 'left',
                }}
            >
                <span aria-hidden={true} style={{ color: T.fg2, fontSize: 11 }}>
                    {text(open ? '▾' : '▸')}
                </span>
                <span style={{ flex: '1 1 140px', overflowWrap: 'anywhere' }}>
                    <strong style={{ display: 'block', fontSize: 14 }}>
                        {text(itemTitle(r.work_item_id))}
                    </strong>
                    <span style={{ color: T.fg2, fontSize: 12 }}>
                        {`${r.workflow_id}@${r.workflow_version} · ${relTime(r.created_at)}`}
                    </span>
                </span>
                <Pill s={r.status} />
            </button>
            {open && (
                <div
                    style={{
                        marginTop: 8,
                        padding: '8px 10px',
                        border: `1px solid ${T.borderSoft}`,
                        borderRadius: R.inner,
                    }}
                >
                    <div style={{ ...mono, fontSize: 11, color: T.fg3, marginBottom: 6 }}>
                        {text(r.id)}
                    </div>
                    {tasks.length === 0 ? (
                        <div style={{ color: T.fg3, fontSize: 12 }}>{text('载入中…')}</div>
                    ) : (
                        <div>
                            <div
                                style={{
                                    display: 'flex',
                                    flexDirection: 'column',
                                    gap: 4,
                                }}
                            >
                                {tasks.map((t) => (
                                    <div
                                        key={t.id}
                                        style={{
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: 8,
                                            flexWrap: 'wrap',
                                        }}
                                    >
                                        <span style={{ color: T.fg3, fontSize: 10 }}>└</span>
                                        <span style={{ fontSize: 12 }}>{text(t.title)}</span>
                                        <span style={{ fontSize: 11, color: T.fg3 }}>
                                            {text(t.owner_role)}
                                        </span>
                                        {t.attempt_count > 0 && (
                                            <span style={{ fontSize: 11, color: T.fg3 }}>
                                                {`×${t.attempt_count}`}
                                            </span>
                                        )}
                                        <Pill s={t.status} />
                                        {t.status === 'waiting_human' && (
                                            <span
                                                style={{
                                                    display: 'inline-flex',
                                                    flexWrap: 'wrap',
                                                    gap: 4,
                                                }}
                                            >
                                                <textarea
                                                    aria-label={text('人工检查结论备注')}
                                                    placeholder={text('填写检查结论，否决时说明原因')}
                                                    rows={2}
                                                    value={checkpointNotes[t.id] ?? ''}
                                                    onClick={(e) => e.stopPropagation()}
                                                    onChange={(e) => setCheckpointNotes((notes) => ({ ...notes, [t.id]: e.target.value }))}
                                                    style={{ minWidth: 220, flex: '1 1 100%', resize: 'vertical' }}
                                                />
                                                <PrimButton
                                                    variant="primary"
                                                    busy={busy === 'task:' + t.id}
                                                    disabled={busy != null}
                                                    title="完成人工检查点并继续流程"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        const note = checkpointNotes[t.id]?.trim() ?? '';
                                                        act('task:' + t.id, () =>
                                                            api('tasks/' + t.id + '/complete', {
                                                                body: {
                                                                    decision: 'succeeded',
                                                                    note,
                                                                },
                                                            }),
                                                        );
                                                    }}
                                                >
                                                    {text('检查点通过')}
                                                </PrimButton>
                                                <PrimButton
                                                    busy={busy === 'taskf:' + t.id}
                                                    disabled={busy != null}
                                                    title="以失败结束该检查点"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        act('taskf:' + t.id, () =>
                                                            api('tasks/' + t.id + '/complete', {
                                                                body: {
                                                                    decision: 'failed',
                                                                    note: checkpointNotes[t.id]?.trim() || '人工否决',
                                                                },
                                                            }),
                                                        );
                                                    }}
                                                >
                                                    {text('否决')}
                                                </PrimButton>
                                            </span>
                                        )}
                                        {t.output?.summary && (
                                            <span
                                                style={{
                                                    fontSize: 11,
                                                    color: T.fg3,
                                                    flexBasis: '100%',
                                                }}
                                            >
                                                {text(
                                                    '↳ ' + String(t.output.summary).slice(0, 160),
                                                )}
                                            </span>
                                        )}
                                    </div>
                                ))}
                            </div>
                            {tasks.some((t) => ['pending', 'ready'].includes(t.status)) && (
                                <div
                                    style={{
                                        marginTop: 8,
                                        fontSize: 11,
                                        color: T.fg3,
                                    }}
                                >
                                    {text('就绪任务请在 DSH 会话中调用 ')}
                                    <code style={{ ...mono, color: T.link }}>
                                        laep_run_next_task
                                    </code>
                                    {text('（run_id：')}
                                    <code style={{ ...mono }}>{text(r.id)}</code>
                                    {text('）')}
                                </div>
                            )}
                            {waiting.length > 0 && (
                                <div
                                    style={{
                                        marginTop: 6,
                                        fontSize: 11,
                                        color: T.warn,
                                    }}
                                >
                                    {text('该运行有 ' + waiting.length + ' 个人工检查点待处理。')}
                                </div>
                            )}
                        </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, marginTop: 10 }}>
                        {!['cancelled', 'succeeded', 'failed'].includes(r.status) &&
                            ['pause', 'resume', 'cancel']
                                .filter(
                                    (k) =>
                                        !(k === 'pause' && r.status === 'paused') &&
                                        !(k === 'resume' && r.status !== 'paused'),
                                )
                                .map((k) => (
                                    <PrimButton
                                        key={k}
                                        busy={busy === 'run:' + k + r.id}
                                        disabled={busy != null}
                                        onClick={() =>
                                            act('run:' + k + r.id, () =>
                                                api('runs/' + r.id + '/' + k, {
                                                    body: {},
                                                }),
                                            )
                                        }
                                    >
                                        {text(
                                            k === 'pause'
                                                ? '暂停'
                                                : k === 'resume'
                                                  ? '恢复'
                                                  : '取消运行',
                                        )}
                                    </PrimButton>
                                ))}
                    </div>
                </div>
            )}
        </div>
    );
}
export { RunRow };
