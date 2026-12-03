import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { useHost } from './host.jsx';
import { Section, Pill, PrimButton, EmptyState, Field, PrimInput } from './components.jsx';
import { useLanguage } from './language.jsx';

function Schedules() {
    const { act, narrow, schedules, scheduleRuns, busy, wfs, dshSchedules } = useWorkspace();
    const { api } = useHost();
    const { bi, t, fmtTime } = useLanguage();
    const [editingSchedule, setEditingSchedule] = useState(null);
    const [showEditor, setShowEditor] = useState(false);
    const [tab, setTab] = useState('schedules');

    const submit = async (e) => {
        e.preventDefault();
        const form = e.target;
        const f = new FormData(form);
        const workflowRef = String(f.get('workflow_ref') ?? '');
        const [workflowId, workflowVersion] = workflowRef.split('@');
        const body = {
            name: f.get('name'),
            kind: f.get('kind'),
            target_type: f.get('target_type'),
            workflow_id: workflowId,
            workflow_version: workflowVersion ? Number(workflowVersion) : undefined,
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
                editingSchedule ? `schedules/${editingSchedule.id}` : 'schedules',
                { body },
            );
            form.reset();
            setEditingSchedule(null);
            setShowEditor(false);
            return out;
        });
    };

    return (
        <div className="laep-detail-stack">
            <div className="laep-list-toolbar">
                <div
                    className="inline-flex items-center flex-wrap gap-0.5 p-[3px] bg-inset border border-line rounded-lg max-w-full mb-0"
                    role="group"
                    aria-label={bi('调度页面', 'Schedule view')}
                >
                    <button
                        type="button"
                        aria-pressed={tab === 'schedules'}
                        onClick={() => setTab('schedules')}
                        className="border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap py-[5px] px-2.5 text-muted rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-[120ms] hover:text-ink aria-[pressed=true]:bg-paper aria-[pressed=true]:text-ink aria-[pressed=true]:font-semibold aria-[pressed=true]:shadow-[var(--wb-shadow-seg)]"
                    >
                        {bi('调度任务', 'Schedules')}
                    </button>
                    <button
                        type="button"
                        aria-pressed={tab === 'history'}
                        onClick={() => setTab('history')}
                        className="border-0 bg-transparent [font:inherit] cursor-pointer whitespace-nowrap py-[5px] px-2.5 text-muted rounded-md text-[12px] font-medium transition-[background-color,color,box-shadow] duration-[120ms] hover:text-ink aria-[pressed=true]:bg-paper aria-[pressed=true]:text-ink aria-[pressed=true]:font-semibold aria-[pressed=true]:shadow-[var(--wb-shadow-seg)]"
                    >
                        {bi('执行历史', 'Execution history')}
                    </button>
                </div>
                {tab === 'schedules' && (
                    <PrimButton
                        variant="primary"
                        className="ms-auto"
                        onClick={() => {
                            setEditingSchedule(null);
                            setShowEditor(true);
                        }}
                    >
                        {bi('新建调度', 'New schedule')}
                    </PrimButton>
                )}
            </div>
            {tab === 'schedules' && (
                <div
                    className={`grid gap-5 items-start ${
                        narrow || !showEditor
                            ? 'grid-cols-1'
                            : 'grid-cols-[minmax(0,1.4fr)_minmax(280px,.85fr)]'
                    }`}
                >
                    <section className="laep-sheet">
                    <Section
                        title={bi('持久化调度', 'Persisted schedules')}
                        count={schedules.length}
                    >
                        {schedules.length ? (
                            schedules.map((x) => (
                                <div
                                    key={x.id}
                                    className="border-t border-line py-[11px] flex flex-col gap-1.5"
                                >
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <b className="text-[13px]">{x.name}</b>
                                        <Pill s={x.enabled ? 'running' : 'paused'} />
                                        <span className="flex-1" />
                                        <PrimButton
                                            disabled={busy != null}
                                            onClick={() => {
                                                setEditingSchedule(x);
                                                setShowEditor(true);
                                            }}
                                        >
                                            {bi('编辑', 'Edit')}
                                        </PrimButton>
                                        <PrimButton
                                            disabled={busy != null}
                                            onClick={() =>
                                                act('schedule:run:' + x.id, () =>
                                                    api(`schedules/${x.id}/run`, { body: {} }),
                                                )
                                            }
                                        >
                                            {bi('立即执行', 'Run now')}
                                        </PrimButton>
                                        <PrimButton
                                            disabled={busy != null}
                                            onClick={() =>
                                                act('schedule:toggle:' + x.id, () =>
                                                    api(`schedules/${x.id}`, {
                                                        body: { enabled: !x.enabled },
                                                    }),
                                                )
                                            }
                                        >
                                            {x.enabled ? t('pause') : bi('启用', 'Enable')}
                                        </PrimButton>
                                        <PrimButton
                                            disabled={busy != null}
                                            onClick={() => {
                                                if (
                                                    confirm(
                                                        bi(
                                                            '删除该调度配置？不会删除 DSH 原生任务。',
                                                            'Delete this schedule? The native DSH task will not be deleted.',
                                                        ),
                                                    )
                                                ) {
                                                    act('schedule:delete:' + x.id, () =>
                                                        api(`schedules/${x.id}`, {
                                                            method: 'DELETE',
                                                        }),
                                                    );
                                                }
                                            }}
                                        >
                                            {t('delete')}
                                        </PrimButton>
                                    </div>
                                    <div className="text-[11px] text-caption">
                                        {(x.kind === 'interval'
                                            ? bi(
                                                  `每 ${x.interval_minutes} 分钟`,
                                                  `Every ${x.interval_minutes} min`,
                                              )
                                            : `Cron ${x.cron}`) +
                                            ` · ${x.timezone} · ` +
                                            (x.target_type === 'workflow'
                                                ? `Workflow ${x.workflow_id}@${x.workflow_version}`
                                                : `DSH Schedule Task ${x.dsh_task_id}`)}
                                    </div>
                                    <div className="flex gap-3.5 flex-wrap text-[11px] text-caption">
                                        <span>
                                            {bi('下次：', 'Next: ') +
                                                ((x.retry_at ?? x.next_run_at)
                                                    ? fmtTime(x.retry_at ?? x.next_run_at)
                                                    : t('pause'))}
                                        </span>
                                        <span>
                                            {bi('上次：', 'Previous: ') +
                                                (x.last_run_at
                                                    ? fmtTime(x.last_run_at)
                                                    : bi('从未执行', 'Never run'))}
                                        </span>
                                        <span>
                                            {bi('结果：', 'Result: ') +
                                                x.last_status +
                                                (x.last_error ? ' · ' + x.last_error : '')}
                                        </span>
                                    </div>
                                </div>
                            ))
                        ) : (
                            <EmptyState>
                                {bi(
                                    '暂无调度。可为 LAEP Workflow 或 LAEP DSH 执行任务创建调度。',
                                    'No schedules. Create a schedule for a LAEP workflow or a DSH task that runs LAEP tools.',
                                )}
                            </EmptyState>
                        )}
                    </Section>
                    </section>

                    {showEditor && (
                        <section className="laep-sheet">
                        <Section
                            title={
                                editingSchedule
                                    ? bi('编辑调度', 'Edit schedule')
                                    : bi('新建调度', 'Create schedule')
                            }
                        >
                            <form key={editingSchedule?.id ?? 'new'} onSubmit={submit}>
                                <Field label={bi('任务名称', 'Task name')}>
                                    <PrimInput
                                        name="name"
                                        required
                                        defaultValue={editingSchedule?.name ?? ''}
                                        placeholder={bi(
                                            '定时研发工作流',
                                            'Scheduled engineering workflow',
                                        )}
                                    />
                                </Field>
                                <Field label={bi('调度目标', 'Schedule target')}>
                                    <select
                                        name="target_type"
                                        defaultValue={editingSchedule?.target_type ?? 'workflow'}
                                        className="laep-input"
                                    >
                                        <option value="workflow">
                                            {bi(
                                                'LAEP Workflow（推荐）',
                                                'LAEP Workflow (recommended)',
                                            )}
                                        </option>
                                        <option value="dsh_task">DSH Schedule Task</option>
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
                                        className="laep-input"
                                    >
                                        {wfs.map((w) => (
                                            <option
                                                key={`${w.id}@${w.version}`}
                                                value={`${w.id}@${w.version}`}
                                            >
                                                {`${w.name} · ${w.id}@v${w.version}`}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Field
                                    label="DSH Schedule Task ID"
                                    hint={bi(
                                        '选择会调用 laep_run_next_scheduled_task 的 DSH 任务',
                                        'Choose a DSH task that calls laep_run_next_scheduled_task.',
                                    )}
                                >
                                    {dshSchedules.items.length ? (
                                        <select
                                            name="dsh_task_id"
                                            defaultValue={editingSchedule?.dsh_task_id ?? undefined}
                                            className="laep-input"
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
                                <Field label={bi('自动生成工单标题', 'Generated work item title')}>
                                    <PrimInput
                                        name="item_title"
                                        defaultValue={
                                            editingSchedule?.work_item_template?.title ?? ''
                                        }
                                        placeholder={bi(
                                            '默认使用调度名称',
                                            'Defaults to schedule name',
                                        )}
                                    />
                                </Field>
                                <Field label={bi('调度类型', 'Schedule type')}>
                                    <select
                                        name="kind"
                                        defaultValue={editingSchedule?.kind ?? 'interval'}
                                        className="laep-input"
                                    >
                                        <option value="interval">
                                            {bi('固定间隔', 'Interval')}
                                        </option>
                                        <option value="cron">
                                            {bi('Cron 表达式', 'Cron expression')}
                                        </option>
                                    </select>
                                </Field>
                                <Field label={bi('间隔分钟', 'Interval (minutes)')}>
                                    <PrimInput
                                        name="interval_minutes"
                                        type="number"
                                        min={1}
                                        defaultValue={editingSchedule?.interval_minutes ?? 30}
                                    />
                                </Field>
                                <Field
                                    label={bi(
                                        'Cron（分 时 日 月 周）',
                                        'Cron (min hour day month weekday)',
                                    )}
                                >
                                    <PrimInput
                                        name="cron"
                                        defaultValue={editingSchedule?.cron ?? ''}
                                        placeholder="*/30 * * * *"
                                    />
                                </Field>
                                <Field label={bi('时区', 'Timezone')}>
                                    <PrimInput
                                        name="timezone"
                                        defaultValue={editingSchedule?.timezone ?? 'Asia/Shanghai'}
                                    />
                                </Field>
                                <Field label={bi('说明', 'Description')}>
                                    <textarea
                                        name="description"
                                        defaultValue={editingSchedule?.description ?? ''}
                                        rows={2}
                                        className="laep-input"
                                    />
                                </Field>
                                <Field label={bi('错过执行时间', 'Misfire policy')}>
                                    <select
                                        name="misfire_policy"
                                        defaultValue={
                                            editingSchedule?.misfire_policy ?? 'fire_once'
                                        }
                                        className="laep-input"
                                    >
                                        <option value="fire_once">
                                            {bi('恢复后补执行一次', 'Fire once after recovery')}
                                        </option>
                                        <option value="skip">
                                            {bi('跳过过期执行', 'Skip missed runs')}
                                        </option>
                                    </select>
                                </Field>
                                <Field label={bi('失败重试次数', 'Retry count')}>
                                    <PrimInput
                                        name="max_retries"
                                        type="number"
                                        min={0}
                                        max={10}
                                        defaultValue={editingSchedule?.max_retries ?? 2}
                                    />
                                </Field>
                                <div className="text-[11px] text-caption mb-2.5">
                                    {bi(
                                        '调度定义、租约和运行历史由 LAEP 持久化。Workflow 目标会创建 LAEP WorkItem / Run；Agent 执行仍必须通过 DSH Harness。',
                                        'Schedule definitions, leases and run history are persisted by LAEP. Workflow targets create a WorkItem / Run; Agent execution still requires DSH Harness.',
                                    )}
                                </div>
                                <div className="flex gap-2">
                                    <PrimButton
                                        variant="primary"
                                        type="submit"
                                        busy={
                                            busy === 'schedule:create' || busy === 'schedule:update'
                                        }
                                    >
                                        {editingSchedule
                                            ? bi('保存调度修改', 'Save schedule changes')
                                            : bi('创建调度', 'Create schedule')}
                                    </PrimButton>
                                    {showEditor && (
                                        <PrimButton
                                            onClick={() => {
                                                setEditingSchedule(null);
                                                setShowEditor(false);
                                            }}
                                        >
                                            {bi('取消编辑', 'Cancel editing')}
                                        </PrimButton>
                                    )}
                                </div>
                            </form>
                        </Section>
                        </section>
                    )}
                </div>
            )}

            {tab === 'history' && (
                <section className="laep-sheet">
                <Section
                    title={bi('调度执行历史', 'Schedule execution history')}
                    count={scheduleRuns.length}
                >
                    {scheduleRuns.length ? (
                        scheduleRuns.slice(0, 30).map((x) => (
                            <div
                                key={x.id}
                                className="border-t border-line py-2 flex gap-2 items-center flex-wrap"
                            >
                                <b className="text-[13px]">{x.schedule_id}</b>
                                <Pill s={x.status} />
                                <span className="text-[12px] text-caption">
                                    {fmtTime(x.started_at)}
                                </span>
                                <span className="flex-1" />
                                <span className="text-[12px] text-caption">
                                    {x.error ?? x.result?.summary ?? ''}
                                </span>
                            </div>
                        ))
                    ) : (
                        <EmptyState>
                            {bi('暂无调度执行记录。', 'No schedule execution records.')}
                        </EmptyState>
                    )}
                </Section>
                </section>
            )}
        </div>
    );
}

export { Schedules };
