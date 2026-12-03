import { postApi, sessionPath } from './api.js';
import {
    badge,
    duration,
    empty,
    escapeHtml as esc,
    link,
    metadata,
    panel,
    rawData,
    workItemLink,
    route,
    stageReportHtml,
} from './components.js';
import { dependencyGraph, eventRows } from './workspace.js';

function transcriptRows(timeline, date) {
    return timeline
        .map(
            (event) => `<article class="record event">
    <div><strong>${esc(event.type)}</strong>${metadata(date(event.time))}
    <p class="description">${esc(event.summary)}</p></div>
  </article>`,
        )
        .join('');
}

export function renderSessionDetail(detail, { t, date }, selectedId) {
    const { task, attempt, prompt, metrics } = detail;
    const id = detail.meta?.id || selectedId;
    const usage = metrics?.usage;
    const output = attempt
        ? (attempt.output ?? attempt.error)
        : task?.session_id === id
          ? (task.output ?? task.error)
          : null;
    const evidence = output?.execution_evidence;
    const observed = evidence?.observed_model;
    const body =
        (evidence ? metadata(t('observedModel'), observed
            ? [observed.provider, observed.model].filter(Boolean).join('/')
            : t('uncollected'), evidence.preset) : '') +
        metadata(t('duration'), duration(metrics?.duration_ms ?? attempt?.duration_ms, t), attempt?.status ? `${t('outcome')}: ${t(attempt.status)}` : '') +
        `<details class="technical-metadata"><summary>${esc(t('technicalIdentifiers'))}</summary>${metadata(`${t('sessionId')}: ${id}`, `${t('task')}: ${task?.id ?? '—'}`, `${t('run')}: ${detail.meta?.run_id ?? '—'}`)}</details>` +
        metadata(
            t('inputTokens') + ' ' + (usage?.input_tokens ?? t('uncollected')),
            t('outputTokens') + ' ' + (usage?.output_tokens ?? t('uncollected')),
            t('cost') + ' ' + (usage?.cost_usd == null ? t('uncollected') : '$' + usage.cost_usd),
            usage?.partial && t('partialUsage'),
        ) +
        (detail.message ? `<p class="notice">${esc(t('runtimeLimit'))}</p>` : '') +
        (prompt
            ? metadata(prompt.path, prompt.mode, prompt.version?.slice(0, 12)) +
              rawData(prompt.text, t('renderedPrompt'))
            : `<p class="muted">${esc(t('noRenderedPrompt'))}</p>`) +
        (task
            ? `<section class="session-task"><h3>${esc(task.title || task.id)}</h3>
      ${metadata(roleLabel(task.owner_role, t))}${badge(attempt?.status ?? task.status, t)}
      ${attempt?.input_summary?.handoff_markdown ? rawData(attempt.input_summary.handoff_markdown, t('handoffDocument')) : ''}
      ${rawData(attempt?.input_summary ?? task.input_artifacts ?? [], t('inputSummary'))}
      ${output == null ? '' : rawData(output, t('outcome'))}
    </section>`
            : '') +
        (detail.tool_calls?.length
            ? `<details class="attempt"><summary>${esc(t('toolCalls'))} · ${detail.tool_calls.length}</summary>
      ${detail.tool_calls
          .map(
              (call) => `<div class="record"><strong>${esc(call.name)}</strong>
        ${metadata(duration(call.duration_ms, t))}${call.status ? badge(call.status, t) : ''}</div>`,
          )
          .join('')}</details>`
            : '') +
        `<div class="transcript">${transcriptRows(detail.timeline ?? [], date) || empty(t('noHistory'))}</div>` +
        (detail.next_offset != null
            ? `<button type="button" id="more-events">${esc(t('moreEvents'))}</button>`
            : '');
    return panel(roleLabel(detail.meta?.role || detail.meta?.agent_role, t), body, {
        action: `<button id="copy-session" type="button" data-copy="${esc(id)}">${esc(t('copy'))}</button>`,
    });
}

function traceGroups(rows, selected, { t, date }) {
    const groups = new Map();
    for (const row of rows) {
        const key = row.run_id ?? 'work-item:' + (row.work_item_id ?? 'unknown');
        if (!groups.has(key)) groups.set(key, new Map());
        const tasks = groups.get(key),
            taskId = row.task_id ?? row.role ?? 'agent';
        if (!tasks.has(taskId)) tasks.set(taskId, []);
        tasks.get(taskId).push(row);
    }
    return [...groups.values()]
        .map((tasks, index) => {
            const first = tasks.values().next().value[0];
            const active = [...tasks.values()].some((task) => task.includes(selected));
            const name = first.run_id
                ? [workflowLabel(first.workflow_id, t), first.workflow_version && `v${first.workflow_version}`].filter(Boolean).join(' · ')
                : t('run');
            const issueTitle = first.issue_title
                ? first.issue_title.replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '[MOCK] ')
                : name;
            return `<details class="trace-group"${active || index === 0 ? ' open' : ''}>
      <summary><strong>${esc(issueTitle)}</strong> <span class="muted">${esc(name)}</span></summary>
      ${metadata(t('sessionCount').replace('{count}', String([...tasks.values()].reduce((sum, task) => sum + task.length, 0))))}
      ${[...tasks.values()]
          .map(
              (
                  task,
              ) => `<section class="trace-task"><h3>${esc(task[0].task_title || roleLabel(task[0].role, t))}</h3>
        ${task
            .map(
                (
                    session,
              ) => `<article class="record"><div><a class="record-title" href="${esc(route('sessions', session.id, session.source ?? '', session.number ?? ''))}"
          ${session === selected ? 'aria-current="true"' : ''}>${esc(
              session.attempt_count || session.round
                  ? t('attempt') + ' ' + (session.attempt_count ?? session.round)
                  : t('conversation'),
          )}</a>
          ${metadata(date(session.started_at), roleLabel(session.role || session.agent_role, t))}</div>
          <div class="session-row-side">${session.status ? badge(session.status, t) : ''}<details class="technical-metadata"><summary>${esc(t('technicalIdentifiers'))}</summary>${metadata(`${t('sessionId')}: ${session.id}`, `${t('task')}: ${session.task_id ?? '—'}`)}</details></div></article>`,
            )
            .join('')}
      </section>`,
          )
          .join('')}
    </details>`;
        })
        .join('');
}

function workflowLabel(id, t) {
    return (
        {
            'repo.issue-fix': t('workflowRepoIssueFix'),
            'llvm.issue-fix': t('workflowIssueFix'),
            'llvm.patch-review': t('workflowPatchReview'),
        }[id] ??
        id ??
        t('run')
    );
}

function roleLabel(role, t) {
    return (
        {
            engineering_manager: t('roleEngineeringManager'),
            tech_lead: t('roleTechLead'),
            software_engineer: t('roleSoftwareEngineer'),
            llvm_tech_lead: t('roleTechnicalLead'),
            loongarch_backend_engineer: t('roleBackendEngineer'),
            test_engineer: t('roleTestEngineer'),
            independent_reviewer: t('roleIndependentReviewer'),
            security_reviewer: t('roleSecurityReviewer'),
            maintainer: t('roleMaintainer'),
        }[role] ??
        role?.replaceAll('_', ' ') ??
        t('detail')
    );
}

export async function sessions({ api, locale, parts, notify }) {
    const { t, date } = locale;
    const [id, source, number] = parts;
    const rows = await api('sessions');
    const selected = rows.find(
        (session) =>
            session.id === id &&
            (!source || source === session.source) &&
            (!number || String(session.number) === number),
    );
        const path = id && sessionPath(id);
    let detail = empty(t('sessionSelect'));
    let offset = null;
    if (path) {
        try {
            const snapshot = await api(path);
            offset = snapshot.next_offset;
            detail = renderSessionDetail(snapshot, locale, id);
        } catch (error) {
            if (error.name === 'AbortError') throw error;
            detail = empty(error.message);
        }
    }
    const list = panel(t('traces'), traceGroups(rows, selected, locale) || empty(t('noSessions')), {
        count: rows.length,
    });
    return {
        html: `<div class="columns session-columns">${list}<div id="session-detail">${detail}</div></div>`,
        mount(root) {
            const more = root.querySelector('#more-events');
            const transcript = root.querySelector('.transcript');
            more?.addEventListener('click', async () => {
                more.disabled = true;
                try {
                    const page = await api(path + '?offset=' + offset);
                    transcript?.insertAdjacentHTML(
                        'beforeend',
                        transcriptRows(page.timeline, date),
                    );
                    offset = page.next_offset;
                    if (offset == null) more.remove();
                } catch (error) {
                    if (error.name !== 'AbortError') notify(error.message, true);
                } finally {
                    more.disabled = false;
                }
            });
            root.querySelector('#copy-session')?.addEventListener('click', async (event) => {
                try {
                    await navigator.clipboard.writeText(event.currentTarget.dataset.copy);
                    notify(t('copied'));
                } catch {
                    notify(t('copyError'), true);
                }
            });
        },
    };
}

export async function agents({ api, locale }) {
    const { t } = locale;
    const [roles, prompts, workflows, template, executions] = await Promise.all([
        api('roles'),
        api('prompts'),
        api('workflows'),
        api('prompts/laep'),
        api('sessions'),
    ]);
    const recent = (role, source) =>
        executions
            .filter((row) => row.role === role && row.source === source)
            .slice(0, 5)
            .map(
                (
                    row,
                ) => `<div class="record">${metadata(row.task_title || row.issue_title, locale.date(row.started_at))}
      ${link('sessions', t('promptAndConversation'), row.id, source, row.number ?? '')}</div>`,
            )
            .join('');
    return (
        panel(
            t('roleCatalog'),
            roles
                .map(
                    (role) => `<details class="role">
    <summary>${esc(role.name)} <small>${esc(role.id)}</small></summary>
    <p>${esc(role.mission)}</p>
    <h3>${esc(t('tools'))}</h3>
    ${metadata(...(role.tools ?? []))}
    <h3>${esc(t('forbidden'))}</h3>
    ${metadata(...(role.forbidden?.length ? role.forbidden : ['—']))}
    ${rawData(template.content, t('runtimeTemplate'))}
    ${recent(role.id, 'laep')}
  </details>`,
                )
                .join('') || empty(t('noHistory')),
            { description: t('roleHelp') },
        ) +
        panel(
            t('promptFiles'),
            prompts
                .map(
                    (prompt) => `<details class="role"><summary>${esc(prompt.file)}</summary>
      <pre>${esc(prompt.content)}</pre>${recent(prompt.id, 'laep')}</details>`,
                )
                .join('') || empty(t('noPrompt')),
            { description: t('promptHelp') },
        ) +
        panel(
            t('definitions'),
            workflows
                .map(
                    (workflow) => `<article class="workflow-definition">
      <div><strong>${esc(workflow.name)}</strong>
        ${metadata(workflow.id + '@v' + workflow.version)}
        <p>${esc(workflow.description)}</p>
        ${dependencyGraph(workflow.tasks ?? [], t, { interactive: false })}
        <div class="workflow-task-contracts">${(workflow.tasks ?? []).map((task) => `<details class="workflow-task-contract"><summary>${esc(task.title)} <small>${esc(task.role ?? '')}</small></summary>${metadata(task.type, task.tool_policy ? `${t('toolPolicy')}: ${task.tool_policy}` : '', task.depends_on?.length ? `${t('depends')}: ${task.depends_on.join(', ')}` : t('noDependencies'))}${task.acceptance?.length ? `<strong>${esc(t('acceptance'))}</strong><ul>${task.acceptance.map((criterion) => `<li>${esc(criterion)}</li>`).join('')}</ul>` : `<p class="muted">${esc(t('noAcceptance'))}</p>`}</details>`).join('')}</div>
      </div>
    </article>`,
                )
                .join('') || empty(t('noHistory')),
        )
    );
}

export async function observe({ api, locale }) {
    const { t, date } = locale;
    const [events, audit, outbox] = await Promise.all([
        api('events?limit=100'),
        api('audit?limit=100'),
        api('outbox?limit=100'),
    ]);
    const audits = audit
        .map(
            (entry) => `<article class="record event">
    <div><strong>${esc(entry.action)}</strong>
      ${metadata(entry.actor, entry.subject_type, entry.subject_id, date(entry.created_at))}
      ${rawData(entry.details ?? {}, t('details'))}
    </div>
  </article>`,
        )
        .join('');
    const delivery = outbox
        .map(
            (entry) => `<article class="record">
    <div><strong>${esc(entry.kind)}</strong>${metadata(entry.id)}
      ${entry.last_error ? `<p>${esc(entry.last_error)}</p>` : ''}
    </div>${badge(entry.status, t)}
  </article>`,
        )
        .join('');
    return `<div class="columns detail-columns">
    ${panel(t('events'), eventRows(events, locale), { count: events.length, description: t('eventsHelp') })}
    <div>
      ${panel(t('audit'), audits || empty(t('noHistory')), { count: audit.length, description: t('auditHelp') })}
      ${panel(t('outbox'), delivery || empty(t('noHistory')), { count: outbox.length, description: t('outboxHelp') })}
    </div>
  </div><p class="muted">${esc(t('hostlogs'))}</p>`;
}

export async function schedules({ api, locale }) {
    const { t, date } = locale;
    const rows = await api('schedules');
    return panel(
        t('schedules'),
        rows
            .map(
                (schedule) => `<article class="record">
    <div><strong>${esc(schedule.name)}</strong>
      ${metadata(schedule.target_type, schedule.cron || `${schedule.interval_minutes} min`, schedule.timezone)}
      ${metadata(t(schedule.last_status || 'never'), `${t('next')}: ${date(schedule.next_run_at)}`)}
    </div>${badge(schedule.enabled ? 'active' : 'paused', t)}
  </article>`,
            )
            .join('') || empty(t('noSchedules')),
        { count: rows.length },
    );
}

export async function automations({ api, locale, notify, reload }) {
    const { t, date, lang } = locale;
    const label = (zh, en) => lang === 'zh' ? zh : en;
    const [definitions, history] = await Promise.all([api('automations'), api('automation-runs')]);
    const initial = { name: label('工作区审计', 'Workspace audit'), enabled: false,
        trigger: { type: 'manual' }, action: { type: 'script', script: 'worktree_audit' } };
    return {
        html: panel(t('automations'), definitions.map((row) => `
            <article class="record">
                <b>${esc(row.name)}</b>
                ${metadata(row.enabled ? label('已启用', 'Enabled') : label('已停用', 'Disabled'),
                    row.trigger.type, row.action.type, row.action.work_item?.repository, row.next_fire_at && date(row.next_fire_at))}
                <button class="button" data-edit="${esc(row.id)}">${label('编辑', 'Edit')}</button>
                <button class="button" data-toggle="${esc(row.id)}">${row.enabled ? label('停用', 'Disable') : label('启用', 'Enable')}</button>
                ${row.action.work_item?.type === 'event_issue'
                    ? `<input data-work-item placeholder="${label('手动运行的工单 ID', 'Work item ID for manual run')}"
                        aria-label="${label('手动运行的工单 ID', 'Work item ID for manual run')}">`
                    : ''}
                <button class="button" data-dispatch="${esc(row.id)}">${label('立即排队', 'Queue run')}</button>
            </article>`).join('') || empty(label('暂无自动化。', 'No automations yet.'))) +
            panel(label('自动化配置', 'Automation configuration'), `
                <form id="automation-editor">
                    <label for="automation-json">JSON</label>
                    <textarea id="automation-json" rows="12" required>${esc(JSON.stringify(initial, null, 2))}</textarea>
                    <button class="button" type="submit">${label('保存', 'Save')}</button>
                    <button class="button" type="button" data-new>${label('新建', 'New')}</button>
                </form>`) +
            panel(label('执行记录', 'Run history'), history.map((run) => `
                <article class="record">
                    <b>${esc(definitions.find((row) => row.id === run.automation_id)?.name ?? run.automation_id)}</b>
                    ${badge(run.status, t)} ${metadata(run.trigger, date(run.created_at),
                        run.next_attempt_at && `${label('下次重试', 'Next retry')} ${date(run.next_attempt_at)}`)}
                    ${run.issue ? workItemLink(`${run.issue.repo ?? run.issue.system}#${run.issue.id}`, run.action.work_item_id, 'progress', null, 'automations') : ''}
                    ${run.workflow_run_id && run.action.work_item_id ? workItemLink(label('打开工作流运行', 'Open workflow run'), run.action.work_item_id, 'runs', run.workflow_run_id, 'automations') : ''}
                    ${run.status === 'pending' && !run.workflow_run_id ? `<button class="button" data-cancel="${esc(run.id)}">${label('取消运行', 'Cancel run')}</button>` : ''}
                    ${run.error ? `<p role="alert">${esc(run.error)}</p>` : ''}
                    ${run.result?.step ? `<p><strong>${esc(run.result.step)}</strong></p>` : ''}
                    ${run.result?.summary && !run.result.report ? `<p>${esc(run.result.summary)}</p>` : ''}
                    ${run.result?.next_step ? metadata(label('下一步', 'Next step'), run.result.next_step) : ''}
                    ${stageReportHtml(run.result?.report, locale)}
                    ${run.result?.handoff_markdown ? rawData(run.result.handoff_markdown, t('handoffDocument')) : ''}
                    ${run.result ? rawData(run.result, label('结果', 'Result')) : ''}
                </article>`).join('') || empty(label('暂无运行。', 'No runs yet.'))),
        mount(container) {
            const form = container.querySelector('#automation-editor');
            const editor = form.querySelector('textarea');
            let editing = null;
            async function command(path, body) {
                try {
                    await postApi(path, body);
                    reload();
                } catch (error) {
                    notify(error.message, true);
                }
            }
            form.addEventListener('submit', (event) => {
                event.preventDefault();
                try {
                    command(editing ? `automations/${editing}` : 'automations', JSON.parse(editor.value));
                } catch (error) {
                    notify(error.message, true);
                }
            });
            container.addEventListener('click', onClick);
            function onClick(event) {
                const button = event.target.closest('button');
                if (!button) return;
                const { edit, toggle, dispatch, cancel } = button.dataset;
                const row = definitions.find((item) => item.id === (edit ?? toggle));
                if (row && edit) {
                    editing = row.id;
                    editor.value = JSON.stringify({ name: row.name, enabled: row.enabled,
                        trigger: row.trigger, action: row.action, timeout_seconds: row.timeout_seconds ?? 3600 }, null, 2);
                    editor.focus();
                } else if (row && toggle) {
                    command(`automations/${row.id}`, { enabled: !row.enabled });
                } else if (dispatch) {
                    const workItem = button.closest('article').querySelector('[data-work-item]');
                    if (workItem && !workItem.value.trim()) {
                        notify(label('请输入手动运行的工单 ID。', 'Enter a work item ID for the manual run.'), true);
                        workItem.focus();
                        return;
                    }
                    command(`automations/${dispatch}/dispatch`, { work_item_id: workItem?.value.trim() });
                } else if (cancel) {
                    command(`automation-runs/${cancel}/cancel`, {});
                } else if (Object.hasOwn(button.dataset, 'new')) {
                    editing = null;
                    editor.value = JSON.stringify(initial, null, 2);
                    editor.focus();
                }
            }
            return () => container.removeEventListener('click', onClick);
        },
    };
}
