import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { useHost } from './host.jsx';
import { Card, Pill, PrimButton, EmptyState, Field, PrimInput } from './components.jsx';
import { T, PAD, FS, inputStyle } from './styles.js';
import { useLanguage } from './language.jsx';

function Schedules() {
    const {
        act,
        editingSchedule,
        setEditingSchedule,
        narrow,
        schedules,
        busy,
        setView,
        wfs,
        dshSchedules,
    } = useWorkspace();
    const { api } = useHost();
    const { text, fmtTime } = useLanguage();
    const submit = async (e) => {
        e.preventDefault();
        const f = new FormData(e.target);
        const body = {
            name: f.get('name'),
            kind: f.get('kind'),
            target_type: f.get('target_type'),
            workflow_id: String(f.get('workflow_ref') || '').split('@')[0],
            workflow_version: Number(String(f.get('workflow_ref') || '@1').split('@')[1] || 1),
            interval_minutes: Number(f.get('interval_minutes') || 30),
            cron: f.get('cron'),
            timezone: f.get('timezone') || 'Asia/Shanghai',
            dsh_task_id: f.get('dsh_task_id') || undefined,
            description: f.get('description'),
            misfire_policy: f.get('misfire_policy') || 'fire_once',
            max_retries: Number(f.get('max_retries') || 2),
            work_item_template: {
                title: f.get('item_title') || f.get('name'),
                kind: 'bug',
                priority: 'P2',
                description: f.get('item_description') || f.get('description'),
            },
        };
        await act(editingSchedule ? 'schedule:update' : 'schedule:create', async () => {
            const out = await api(
                editingSchedule ? 'schedules/' + editingSchedule.id : 'schedules',
                { body },
            );
            e.target.reset();
            setEditingSchedule(null);
            return out;
        });
    };
    return (
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: narrow ? '1fr' : 'minmax(0, 1.6fr) minmax(280px, .8fr)',
                gap: 12,
            }}
        >
            <Card
                title={['持久化调度', schedules.length ? ` (${schedules.length})` : '']}
                extra={
                    <span style={{ fontSize: 11, color: T.fg3 }}>
                        {text('服务端执行 · 浏览器关闭不影响调度')}
                    </span>
                }
            >
                {schedules.length ? (
                    schedules.map((x) => (
                        <div
                            key={x.id}
                            style={{
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: PAD.row,
                                display: 'flex',
                                flexDirection: 'column',
                                gap: 6,
                            }}
                        >
                            <div
                                style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 8,
                                    flexWrap: 'wrap',
                                }}
                            >
                                <b style={{ fontSize: FS.title }}>{text(x.name)}</b>
                                <Pill s={x.enabled ? 'running' : 'paused'} />
                                <span style={{ flex: 1 }} />
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() => {
                                        setEditingSchedule(x);
                                        setView('schedules');
                                    }}
                                >
                                    {text('编辑')}
                                </PrimButton>
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() =>
                                        act('schedule:run:' + x.id, () =>
                                            api('schedules/' + x.id + '/run', {
                                                body: {},
                                            }),
                                        )
                                    }
                                >
                                    {text('立即执行')}
                                </PrimButton>
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() =>
                                        act('schedule:toggle:' + x.id, () =>
                                            api('schedules/' + x.id, {
                                                body: { enabled: !x.enabled },
                                            }),
                                        )
                                    }
                                >
                                    {text(x.enabled ? '暂停' : '启用')}
                                </PrimButton>
                                <PrimButton
                                    disabled={busy != null}
                                    onClick={() => {
                                        if (confirm('删除该调度配置？不会删除 DSH 原生任务。'))
                                            act('schedule:delete:' + x.id, () =>
                                                api('schedules/' + x.id, {
                                                    method: 'DELETE',
                                                }),
                                            );
                                    }}
                                >
                                    {text('删除')}
                                </PrimButton>
                            </div>
                            <div style={{ fontSize: 11, color: T.fg3 }}>
                                {text(
                                    (x.kind === 'interval'
                                        ? `每 ${x.interval_minutes} 分钟`
                                        : `Cron ${x.cron}`) +
                                        ` · ${x.timezone} · ` +
                                        (x.target_type === 'workflow'
                                            ? 'Workflow ' + x.workflow_id + '@' + x.workflow_version
                                            : x.target_type === 'pipeline_poll'
                                              ? 'Issue Scan'
                                              : x.target_type === 'pipeline_advance'
                                                ? 'Pipeline Advance'
                                                : 'DSH Task ' + x.dsh_task_id),
                                )}
                            </div>
                            <div
                                style={{
                                    display: 'flex',
                                    gap: 14,
                                    flexWrap: 'wrap',
                                    fontSize: 11,
                                    color: T.fg3,
                                }}
                            >
                                <span>
                                    {text(
                                        '下次：' +
                                            ((x.retry_at ?? x.next_run_at)
                                                ? fmtTime(x.retry_at ?? x.next_run_at)
                                                : '暂停'),
                                    )}
                                </span>
                                <span>
                                    {text(
                                        '上次：' +
                                            (x.last_run_at ? fmtTime(x.last_run_at) : '从未执行'),
                                    )}
                                </span>
                                <span>
                                    {text(
                                        '结果：' +
                                            x.last_status +
                                            (x.last_error ? ' · ' + x.last_error : ''),
                                    )}
                                </span>
                            </div>
                        </div>
                    ))
                ) : (
                    <EmptyState>
                        {text(
                            '暂无调度。可直接绑定 LAEP Workflow，也可使用 Pipeline / DSH 兼容目标。',
                        )}
                    </EmptyState>
                )}
            </Card>
            <Card title="新建调度">
                <form onSubmit={submit}>
                    <Field label="任务名称">
                        <PrimInput
                            name="name"
                            required
                            defaultValue={editingSchedule?.name ?? ''}
                            placeholder="LLVM Issue Scan"
                        />
                    </Field>
                    <Field label="调度目标">
                        <select
                            name="target_type"
                            defaultValue={editingSchedule?.target_type ?? 'workflow'}
                            style={inputStyle}
                        >
                            <option value="workflow">{text('LAEP Workflow（推荐）')}</option>
                            <option value="pipeline_poll">
                                {text('Pipeline：扫描 LLVM Issue')}
                            </option>
                            <option value="pipeline_advance">{text('Pipeline：推进一步')}</option>
                            <option value="dsh_task">{text('兼容：DSH Schedule Task')}</option>
                        </select>
                    </Field>
                    <Field label="LAEP Workflow">
                        <select
                            name="workflow_ref"
                            defaultValue={
                                editingSchedule
                                    ? `${editingSchedule.workflow_id}@${editingSchedule.workflow_version}`
                                    : undefined
                            }
                            style={inputStyle}
                        >
                            {wfs.map((w) => (
                                <option key={w.id + '@' + w.version} value={w.id + '@' + w.version}>
                                    {text(w.name + ' · ' + w.id + '@v' + w.version)}
                                </option>
                            ))}
                        </select>
                    </Field>
                    <Field label="DSH Task ID（仅兼容目标需要）">
                        {dshSchedules.items.length ? (
                            <select
                                name="dsh_task_id"
                                defaultValue={editingSchedule?.dsh_task_id ?? undefined}
                                style={inputStyle}
                            >
                                {dshSchedules.items.map((x) => (
                                    <option key={x.id} value={x.id}>
                                        {`${x.title} · ${x.id}`}
                                    </option>
                                ))}
                            </select>
                        ) : (
                            <PrimInput
                                name="dsh_task_id"
                                defaultValue={editingSchedule?.dsh_task_id ?? ''}
                                placeholder="DSH Schedule Task ID"
                            />
                        )}
                    </Field>
                    <Field label="自动生成工单标题">
                        <PrimInput
                            name="item_title"
                            defaultValue={editingSchedule?.work_item_template?.title ?? ''}
                            placeholder="默认使用调度名称"
                        />
                    </Field>
                    <Field label="调度类型">
                        <select
                            name="kind"
                            defaultValue={editingSchedule?.kind ?? 'interval'}
                            style={inputStyle}
                        >
                            <option value="interval">{text('固定间隔')}</option>
                            <option value="cron">{text('Cron 表达式')}</option>
                        </select>
                    </Field>
                    <Field label="间隔分钟">
                        <PrimInput
                            name="interval_minutes"
                            type="number"
                            min={1}
                            defaultValue={editingSchedule?.interval_minutes ?? 30}
                        />
                    </Field>
                    <Field label="Cron（分 时 日 月 周）">
                        <PrimInput
                            name="cron"
                            defaultValue={editingSchedule?.cron ?? ''}
                            placeholder="*/30 * * * *"
                        />
                    </Field>
                    <Field label="时区">
                        <PrimInput
                            name="timezone"
                            defaultValue={editingSchedule?.timezone ?? 'Asia/Shanghai'}
                        />
                    </Field>
                    <Field label="说明">
                        <textarea
                            name="description"
                            defaultValue={editingSchedule?.description ?? ''}
                            rows={2}
                            style={inputStyle}
                        />
                    </Field>
                    <Field label="错过执行时间">
                        <select
                            name="misfire_policy"
                            defaultValue={editingSchedule?.misfire_policy ?? 'fire_once'}
                            style={inputStyle}
                        >
                            <option value="fire_once">{text('恢复后补执行一次')}</option>
                            <option value="skip">{text('跳过过期执行')}</option>
                        </select>
                    </Field>
                    <Field label="失败重试次数">
                        <PrimInput
                            name="max_retries"
                            type="number"
                            min={0}
                            max={10}
                            defaultValue={editingSchedule?.max_retries ?? 2}
                        />
                    </Field>
                    <div style={{ fontSize: 11, color: T.fg3, marginBottom: 10 }}>
                        {text(
                            '调度定义、租约和运行历史由 LAEP 持久化。Workflow 目标会创建 LAEP WorkItem / Run；Agent 执行仍必须通过 DSH Harness。',
                        )}
                    </div>
                    <PrimButton
                        variant="primary"
                        type="submit"
                        busy={busy === 'schedule:create' || busy === 'schedule:update'}
                    >
                        {text(editingSchedule ? '保存调度修改' : '创建调度')}
                    </PrimButton>
                    {editingSchedule && (
                        <PrimButton onClick={() => setEditingSchedule(null)}>
                            {text('取消编辑')}
                        </PrimButton>
                    )}
                </form>
            </Card>
        </div>
    );
}
export { Schedules };
