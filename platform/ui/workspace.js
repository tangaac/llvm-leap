import {
    badge,
    duration,
    empty,
    escapeHtml as esc,
    link,
    metadata,
    panel,
    rawData,
    route,
} from './components.js';

function issueRow(item, { t, date }) {
    const priorityText = t(`priority_${item.priority}`);
    return `<article class="record">
    <div>
      <a class="record-title" href="${esc(route('issues', item.id))}">${esc(item.title)}</a>
      ${metadata(item.source_ref?.id ? '#' + item.source_ref.id : item.id, t(item.kind), date(item.updated_at))}
      ${(item.subsystem_tags ?? []).length ? `<div class="issue-tags">${item.subsystem_tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>` : ''}
    </div>
    <div class="issue-row-state">${badge(item.status, t)}<span class="priority-code priority-${esc(item.priority?.toLowerCase() ?? 'p2')}" title="${esc(t(`priority_help_${item.priority}`))}">${esc(priorityText)}</span></div>
  </article>`;
}

function runRow(run, titles, locale, showTasks = false) {
    const { t, date } = locale;
    return `<article class="record">
    <div>
      <a class="record-title" href="${esc(route('runs', run.id))}">${esc(titles.get(run.work_item_id) ?? run.workflow_id)}</a>
      ${metadata(run.workflow_id + '@v' + run.workflow_version, date(run.updated_at || run.created_at))}
      ${
          showTasks && run.tasks?.length
              ? `<ul class="task-summary">${run.tasks
                    .map((task) => `<li>${esc(task.title)} ${badge(task.status, t)}</li>`)
                    .join('')}</ul>`
              : ''
      }
    </div>
    ${badge(run.status, t)}
  </article>`;
}

function waitingRunRow(run, titles, locale) {
    const { t, date } = locale;
    const task = (run.tasks ?? []).find((entry) => entry.status === 'waiting_human');
    const href = route('runs', run.id);
    return `<article class="record waiting-record">
    <div>
      <a class="record-title" href="${esc(href)}">${esc(titles.get(run.work_item_id) ?? run.workflow_id)}</a>
      ${metadata(task?.title ?? t('waiting'), run.workflow_id + '@v' + run.workflow_version, date(run.updated_at || run.created_at))}
      ${task?.error || task?.output?.summary ? `<p class="waiting-reason">${esc(String(task.error ?? task.output.summary).slice(0, 240))}</p>` : ''}
    </div>
    ${badge(run.status, t)}
  </article>`;
}

export async function overview({ api, locale }) {
    const { t, number } = locale;
    const [center, waiting, health] = await Promise.all([
        api('command-center'),
        api('runs?status=waiting_human&limit=5'),
        api('health').catch((error) => ({ ok: false, error: error.message })),
    ]);
    const counts = center.counts;
    const titles = new Map(center.work_items.map((item) => [item.id, item.title]));
    const waitingItemIds = new Set(waiting.map((run) => run.work_item_id));
    const metrics = [
        ['items', counts.work_items, 'issues'],
        ['runs', counts.runs, 'runs'],
        ['running', counts.running, 'runs', 'running'],
        ['patchsets', counts.patchsets, 'patches'],
    ];

    return `
    <div class="overview-strip">
      <div class="metrics">${metrics
          .map(
              ([label, value, page, filter]) => `
        <a class="metric" href="${route(page, ...(filter ? [filter] : []))}">
          <span>${esc(t(label))}</span><strong>${number(value ?? 0)}</strong>
        </a>`,
          )
          .join('')}
      </div>
      <p class="connection ${health.ok ? 'is-online' : 'is-offline'}"><span aria-hidden="true"></span>${esc(health.ok ? t('apiOnline') : t('apiUnavailable'))}${health.node ? ` · Node ${esc(health.node)}` : ''}</p>
    </div>
    <section class="${counts.waiting_human ? 'attention-panel' : 'attention-panel is-clear'}">
      ${panel(
          t('waiting'),
          waiting.map((run) => waitingRunRow(run, titles, locale)).join('') || empty(t('noWaiting')),
          {
              count: counts.waiting_human,
              action: counts.waiting_human ? link('runs', t('allRuns'), 'waiting_human') : '',
          },
      )}
    </section>
    <div class="columns">
      ${panel(
          t('latestRuns'),
          center.runs
              .filter((run) => run.status !== 'waiting_human')
              .slice(0, 8)
              .map((run) => runRow(run, titles, locale))
              .join('') || empty(t('noRuns')),
      )}
      ${panel(
          t('items'),
          center.work_items
              .filter((item) => !waitingItemIds.has(item.id))
              .slice(0, 8)
              .map((item) => issueRow(item, locale))
              .join('') || empty(t('noItems')),
      )}
    </div>
    ${panel(t('recent'), eventRows(center.events.slice(0, 10), locale))}
  `;
}

export async function issues({ api, locale, filters }) {
    const { t } = locale;
    const items = await api('work-items?limit=500');
    const statuses = ['new', 'accepted', 'active', 'blocked', 'done', 'cancelled', 'archived'];
    const kinds = [...new Set(items.map((item) => item.kind).filter(Boolean))].sort();
    const priorities = ['P0', 'P1', 'P2', 'P3'];
    const tags = [...new Set(items.flatMap((item) => item.subsystem_tags ?? []))].sort();
    return {
        html: `<div class="filter-bar">
      <label>${esc(t('search'))}<input id="issue-query" type="search" value="${esc(filters.query)}"></label>
      <label>${esc(t('status'))}<select id="issue-status">
        <option value="">${esc(t('all'))}</option>
        ${statuses.map((value) => `<option value="${value}" ${filters.status === value ? 'selected' : ''}>${esc(t(value))}</option>`).join('')}
      </select></label>
      <label>${esc(t('priority'))}<select id="issue-priority"><option value="">${esc(t('allPriorities'))}</option>${priorities.map((value) => `<option value="${value}" ${filters.priority === value ? 'selected' : ''}>${esc(t(`priority_${value}`))}</option>`).join('')}</select></label>
      <label>${esc(t('kind'))}<select id="issue-kind"><option value="">${esc(t('allKinds'))}</option>${kinds.map((value) => `<option value="${esc(value)}" ${filters.kind === value ? 'selected' : ''}>${esc(t(value))}</option>`).join('')}</select></label>
      <p id="issue-count" class="filter-count" role="status"></p>
    </div>
    <details class="priority-guide"><summary>${esc(t('priorityGuide'))}</summary><div class="priority-guide-grid">${priorities.map((value) => `<p><span class="priority-code priority-${value.toLowerCase()}">${esc(t(`priority_${value}`))}</span><span>${esc(t(`priority_help_${value}`))}</span></p>`).join('')}</div></details>
    <div class="tag-filter" role="group" aria-label="${esc(t('filterByTag'))}"><span>${esc(t('labels'))}</span><button type="button" class="tag-filter-chip" data-tag="">${esc(t('allTags'))}</button>${tags.map((tag) => `<button type="button" class="tag-filter-chip" data-tag="${esc(tag)}" aria-pressed="${filters.tag === tag}">${esc(tag)}</button>`).join('')}</div>
    ${panel(t('items'), '<div id="issue-list"></div>')}`,
        mount(root) {
            const list = root.querySelector('#issue-list');
            const count = root.querySelector('#issue-count');
            const pager = document.createElement('nav');
            pager.className = 'pagination';
            pager.setAttribute('aria-label', t('pagination'));
            list.after(pager);
            function applyFilters() {
                const query = filters.query.trim().toLowerCase();
                const matches = items.filter(
                    (item) =>
                        (!filters.status || item.status === filters.status) &&
                        (!filters.priority || item.priority === filters.priority) &&
                        (!filters.kind || item.kind === filters.kind) &&
                        (!filters.tag || (item.subsystem_tags ?? []).includes(filters.tag)) &&
                        (!query ||
                            [item.title, item.description, item.id, item.source_ref?.id, ...(item.subsystem_tags ?? [])]
                                .join(' ')
                                .toLowerCase()
                                .includes(query)),
                );
                const pageSize = 20;
                const pageCount = Math.max(1, Math.ceil(matches.length / pageSize));
                filters.page = Math.min(Math.max(1, filters.page || 1), pageCount);
                const start = (filters.page - 1) * pageSize;
                count.textContent = matches.length
                    ? `${locale.number(start + 1)}–${locale.number(Math.min(start + pageSize, matches.length))} / ${locale.number(matches.length)} ${t('ofItems')}`
                    : `0 / ${locale.number(items.length)} ${t('ofItems')}`;
                list.innerHTML =
                    matches.slice(start, start + pageSize).map((item) => issueRow(item, locale)).join('') ||
                    empty(t(items.length ? 'noMatches' : 'noItems'));
                pager.innerHTML = `<button type="button" data-page="prev" ${filters.page <= 1 ? 'disabled' : ''}>${esc(t('previous'))}</button><span>${esc(t('pageOf').replace('{page}', locale.number(filters.page)).replace('{pages}', locale.number(pageCount)))}</span><button type="button" data-page="next" ${filters.page >= pageCount ? 'disabled' : ''}>${esc(t('next'))}</button>`;
                pager.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => {
                    filters.page += button.dataset.page === 'next' ? 1 : -1;
                    applyFilters();
                    list.scrollIntoView({ block: 'start', behavior: 'smooth' });
                }));
                root.querySelectorAll('.tag-filter-chip').forEach((button) => {
                    button.setAttribute('aria-pressed', String((filters.tag ?? '') === button.dataset.tag));
                });
            }
            root.querySelector('#issue-query').addEventListener('input', (event) => {
                filters.query = event.target.value;
                filters.page = 1;
                applyFilters();
            });
            root.querySelector('#issue-status').addEventListener('change', (event) => {
                filters.status = event.target.value;
                filters.page = 1;
                applyFilters();
            });
            root.querySelector('#issue-priority').addEventListener('change', (event) => { filters.priority = event.target.value; filters.page = 1; applyFilters(); });
            root.querySelector('#issue-kind').addEventListener('change', (event) => { filters.kind = event.target.value; filters.page = 1; applyFilters(); });
            root.querySelectorAll('.tag-filter-chip').forEach((button) => button.addEventListener('click', () => { filters.tag = button.dataset.tag; filters.page = 1; applyFilters(); }));
            applyFilters();
        },
    };
}

export async function runs({ api, locale, parts }) {
    const { t } = locale;
    const filter = ['waiting_human', 'running'].includes(parts[0]) ? parts[0] : '';
    const query = filter ? '&status=' + filter : '';
    const [items, rows] = await Promise.all([
        api('work-items?limit=500'),
        api('runs?limit=300' + query),
    ]);
    const titles = new Map(items.map((item) => [item.id, item.title]));
    return panel(
        filter ? t(filter) : t('runs'),
        rows.map((run) => runRow(run, titles, locale, true)).join('') ||
            empty(t(filter === 'waiting_human' ? 'noWaiting' : 'noRuns')),
        {
            count: rows.length,
            action: filter ? link('runs', t('allRuns')) : '',
        },
    );
}

export async function runDetail({ api, locale, parts }) {
    const { t, date } = locale;
    const run = await api('runs/' + encodeURIComponent(parts[0]));
    let itemTitle = run.work_item_id;
    try {
        const item = await api('work-items/' + encodeURIComponent(run.work_item_id));
        itemTitle = item.title;
    } catch (error) {
        if (error.name === 'AbortError') throw error;
    }
    const tasks = run.tasks ?? [];
    const taskRows = tasks.map((task) => {
        const attempts = task.attempts ?? [];
        const session = task.session_id || attempts.findLast((attempt) => attempt.session_id)?.session_id;
        return `<article class="run-task" id="task-${esc(task.id)}">
          <header><div><h3>${esc(task.title)}</h3>${metadata(task.owner_role, task.task_type, task.id)}</div>${badge(task.status, t)}</header>
          ${task.depends_on?.length ? metadata(`${t('depends')}: ${task.depends_on.map((id) => tasks.find((row) => row.id === id)?.title ?? id).join(', ')}`) : ''}
          ${(task.acceptance ?? task.acceptance_criteria)?.length ? `<div class="task-acceptance"><strong>${esc(t('acceptance'))}</strong><ul>${(task.acceptance ?? task.acceptance_criteria).map((item) => `<li>${esc(item)}</li>`).join('')}</ul></div>` : ''}
          ${attempts.length ? attempts.map((attempt) => `<details class="attempt"><summary><strong>${esc(t('attempt'))} ${esc(attempt.number)}</strong> ${badge(attempt.status, t)} ${esc(duration(attempt.duration_ms, t))}</summary>${metadata(date(attempt.started_at), attempt.finished_at && date(attempt.finished_at), attempt.retry_scheduled ? t('retryScheduled') : '')}${attempt.input_summary ? rawData(attempt.input_summary, t('inputSummary')) : ''}${attempt.output != null || attempt.error ? rawData(attempt.output ?? attempt.error, t('outcome')) : ''}${attempt.session_id ? link('sessions', t('conversation'), attempt.session_id, 'laep') : ''}</details>`).join('') : `<p class="muted">${esc((task.attempt_count ?? task.attempts_count ?? 0) ? t('attemptDetailsUnavailable') + ' · ' + (task.attempt_count ?? task.attempts_count) : t('noAttempts'))}</p>`}
          ${session ? link('sessions', t('conversation'), session, 'laep') : ''}
        </article>`;
    }).join('');
    return `<div class="back-row">${link('runs', t('back'))} ${link('issues', t('returnToIssue'), run.work_item_id)}</div>
      <section class="panel issue-heading"><header class="step-heading"><div><h2>${esc(itemTitle)}</h2>${metadata(run.workflow_id + '@v' + run.workflow_version, run.id, `${t('created')}: ${date(run.created_at)}`, `${t('updated')}: ${date(run.updated_at)}`)}</div>${badge(run.status, t)}</header>
      ${run.finished_at ? metadata(`${t('finished')}: ${date(run.finished_at)}`) : ''}</section>
      ${panel(t('workflowGraph'), dependencyGraph(tasks, t))}
      ${panel(t('taskTimeline'), taskRows || empty(t('noAttempts')), { count: tasks.length })}
      ${panel(t('publishedContract'), rawData(run.execution_contract ?? run.definition ?? {}, t('details')))}
      ${panel(t('history'), eventRows(run.events ?? [], locale))}`;
}

export function eventRows(events, { t, date }) {
    return (
        events
            .map(
                (event) => `<article class="record event">
    <div>
      <strong>${esc(event.type)}</strong>
      ${metadata(event.aggregate_id, date(event.occurred_at || event.at))}
      ${rawData(event.payload ?? event.data ?? event, t('details'))}
    </div>
  </article>`,
            )
            .join('') || empty(t('noHistory'))
    );
}

function workflowLabel(id, t) {
    return (
        {
            'repo.issue-fix': t('workflowRepoIssueFix'),
            'llvm.issue-fix': t('workflowIssueFix'),
            'llvm.patch-review': t('workflowPatchReview'),
        }[id] ?? id
    );
}

function timelineRows(events, locale, tasks = []) {
    const { t, date } = locale;
    const rows = [...events].sort((a, b) => Date.parse(b.occurred_at ?? 0) - Date.parse(a.occurred_at ?? 0));
    const labels = {
        WorkItemCreated: t('activityCreated'),
        WorkflowRunStarted: t('activityRunStarted'),
        WorkflowRunReadyForExecution: t('activityRunReady'),
        TaskTransitioned: t('activityTaskChanged'),
        PatchSetCreated: t('activityPatchCreated'),
        ReviewSubmitted: t('activityReviewSubmitted'),
        QualityCheckRecorded: t('activityCheckRecorded'),
        ApprovalRecorded: t('activityApprovalRecorded'),
        FindingResolved: t('activityFindingResolved'),
    };
    return `<ol class="activity-timeline" aria-label="${esc(t('history'))}">${rows.map((event) => {
        const payload = event.payload ?? {};
        const task = tasks.find((row) => row.id === event.aggregate_id);
        const summary = event.type === 'TaskTransitioned'
            ? `${task?.title ?? t('task')} · ${t(payload.from ?? 'unknown')} → ${t(payload.to ?? 'unknown')}`
            : event.type === 'WorkflowRunStarted'
              ? `${workflowLabel(payload.workflow_id, t)}${payload.version ? ` · v${payload.version}` : ''}`
              : event.type === 'QualityCheckRecorded'
                ? `${payload.check_type ?? t('qualityCheck')} · ${t(payload.status ?? 'unknown')}`
                : event.type === 'ApprovalRecorded'
                  ? `${t('maintainer')} · ${t(payload.decision ?? 'unknown')}`
                  : event.type === 'ReviewSubmitted'
                    ? `${t('review')} · ${t(payload.status ?? 'unknown')}`
                    : String(payload.summary ?? payload.reason ?? payload.title ?? payload.status ?? payload.action ?? '');
        return `<li class="activity-timeline-item"><time datetime="${esc(event.occurred_at)}">${esc(date(event.occurred_at))}</time><span class="activity-dot" aria-hidden="true"></span><div class="activity-card"><strong>${esc(labels[event.type] ?? event.type)}</strong>${summary ? `<p>${esc(summary)}</p>` : ''}<details><summary>${esc(t('details'))}</summary><pre>${esc(JSON.stringify(payload, null, 2))}</pre></details></div></li>`;
    }).join('')}</ol>`;
}

function patchRow(patch, { t }, showFiles = false, workItemId = '') {
    const files = patch.changed_files ?? [];
    return `<article class="record">
    <div>
      <strong>PatchSet #${esc(patch.sequence)}</strong>
      ${metadata(patch.branch || t('noBranch'), `${files.length} ${t('files')}`, `+${patch.insertions ?? 0} / −${patch.deletions ?? 0}`)}
      ${metadata(`${patch.base_commit_sha ?? '—'} → ${patch.head_commit_sha ?? '—'}`)}
      ${showFiles && files.length ? rawData(files.map((file) => (typeof file === 'string' ? file : file.new_path || file.path || file.old_path)).join('\n'), t('files')) : ''}
    </div>
    ${link('patches', t('diff'), patch.id, ...(workItemId ? [workItemId] : []))}
  </article>`;
}

export async function patches({ api, locale }) {
    const center = await api('command-center');
    const patches = center.patchsets ?? [];
    return panel(
        locale.t('patches'),
        patches.map((patch) => patchRow(patch, locale)).join('') || empty(locale.t('noPatches')),
        { count: patches.length },
    );
}

export function dependencyGraph(tasks, t, { interactive = true } = {}) {
    if (!tasks.length) return '';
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
    const width = 174,
        height = 80,
        gap = 28,
        rowGap = 11,
        inset = 5;
    for (const task of tasks) {
        const col = rank(task),
            row = rows[col] ?? 0;
        rows[col] = row + 1;
        positions.set(task.id, {
            x: inset + col * (width + gap),
            y: inset + row * (height + rowGap),
        });
    }
    const totalWidth = rows.length * (width + gap) - gap + inset * 2;
    const totalHeight = Math.max(...rows) * (height + rowGap) - rowGap + inset * 2;
    const lines = tasks
        .flatMap((task) =>
            (task.depends_on ?? []).flatMap((id) => {
                const from = positions.get(id);
                if (!from) return [];
                const to = positions.get(task.id);
                const x = from.x + width,
                    y = from.y + height / 2,
                    endY = to.y + height / 2,
                    bend = x + gap / 2;
                const line =
                    rank(task) - rank(byId.get(id)) > 1
                        ? `M${x} ${y} H${bend} V2 H${to.x - 8} V${endY} H${to.x}`
                        : `M${x} ${y} H${bend} V${endY} H${to.x}`;
                return [`<path d="${line} m-5 -4 l5 4 -5 4"></path>`];
            }),
        )
        .join('');
    return `<div class="dependency-graph" tabindex="0" aria-label="${esc(t('dependencyGraph'))}">
    <div class="graph-canvas" style="width:${totalWidth}px;height:${totalHeight}px">
      <svg width="${totalWidth}" height="${totalHeight}" aria-hidden="true">${lines}</svg>
      ${tasks
          .map((task) => {
              const { x, y } = positions.get(task.id);
              const tag = interactive ? 'button' : 'div';
              const taskLink = interactive ? `data-task-link="${esc(task.id)}"` : '';
              // 只有运行时任务才有状态；已发布的工作流定义没有运行状态，
              // 挂"未知"徽标会被误读为执行异常，因此缺状态就不渲染徽标。
              const statusBadge = task.status ? badge(task.status, t) : '';
              return `<${tag} ${taskLink} title="${esc(task.title)}" style="left:${x}px;top:${y}px;width:${width}px;height:${height}px">
          <strong>${esc(task.title)}</strong>${statusBadge}</${tag}>`;
          })
          .join('')}
    </div></div>`;
}

function attemptRows(task, { t, date }) {
    return (task.attempts ?? [])
        .map(
            (attempt) => `<details class="attempt">
    <summary><strong>${esc(t('attempt'))} ${esc(attempt.number)}</strong>
      ${badge(attempt.status, t)} ${esc(duration(attempt.duration_ms, t))}
      ${attempt.retry_scheduled ? `<small>${esc(t('retryScheduled'))}</small>` : ''}</summary>
    ${metadata(date(attempt.started_at), attempt.finished_at && date(attempt.finished_at))}
    ${attempt.input_summary ? rawData(attempt.input_summary, t('inputSummary')) : ''}
    ${attempt.output != null || attempt.error ? rawData(attempt.output ?? attempt.error, t('outcome')) : ''}
    ${attempt.session_id ? link('sessions', t('promptAndConversation'), attempt.session_id, 'laep') : ''}
  </details>`,
        )
        .join('');
}

function runSteps(run, locale) {
    const { t } = locale;
    const tasks = run.tasks ?? [];
    const titles = new Map(tasks.map((task) => [task.id, task.title]));
    return `<section class="run-steps">
    <header class="record"><div><strong>${esc(run.workflow_id)}@v${esc(run.workflow_version)}</strong>${metadata(run.id)}</div>${badge(run.status, t)}</header>
    ${run.execution_contract ? rawData(run.execution_contract, t('publishedContract')) : ''}
    ${dependencyGraph(tasks, t)}
    <ol class="steps" aria-label="${esc(t('taskTimeline'))}">${tasks
        .map(
            (task) => `<li>
      <details id="timeline-${esc(task.id)}" class="task-timeline">
        <summary><strong>${esc(task.title)}</strong> ${badge(task.status, t)}</summary>
        ${metadata(task.owner_role, task.task_type)}
        ${task.depends_on?.length ? metadata(`${t('depends')}: ${task.depends_on.map((id) => titles.get(id) ?? id).join(', ')}`) : ''}
        ${attemptRows(task, locale) || (task.session_id ? link('sessions', t('promptAndConversation'), task.session_id, 'laep') : `<p class="muted">${esc(t('noAttempts'))}</p>`)}
      </details>
    </li>`,
        )
        .join('')}</ol>
  </section>`;
}

export async function issueDetail({ api, locale, parts }) {
    const { t, date, lang } = locale;
    const item = await api('work-items/' + encodeURIComponent(parts[0]));
    const isMockItem = /^\[MOCK\]/i.test(item.title ?? '');
    const displayTitle = (item.title ?? '').replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '').trim() || item.title;
    const sessions = item.sessions ?? [];
    const auditRows = (item.audit ?? []).slice().reverse().map((entry) => `<article class="record event"><div><strong>${esc(entry.action)}</strong>${metadata(entry.actor, `${entry.subject_type}:${entry.subject_id}`, date(entry.created_at))}${entry.details ? rawData(entry.details, t('details')) : ''}</div></article>`).join('');

    const html = `<div class="back-row">${link('issues', t('back'))}</div>
    <section class="panel issue-heading">
      <header class="step-heading"><h2>${esc(displayTitle)}</h2><div class="issue-primary-badges">${badge(item.status, t)}<span class="priority-code priority-${esc(item.priority?.toLowerCase() ?? 'p2')}" title="${esc(t(`priority_help_${item.priority}`))}">${esc(t(`priority_${item.priority}`))}</span><span class="badge">${esc(t(item.kind))}</span>${isMockItem ? `<span class="badge">${lang === 'zh' ? '模拟数据' : 'Mock data'}</span>` : ''}</div></header>
      ${item.subsystem_tags?.length ? `<div class="issue-tags">${item.subsystem_tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>` : ''}
      <p class="description-preview">${esc(item.description || '—')}</p>
      ${item.description?.length > 220 ? `<details class="description-more"><summary>${esc(t('readFullDescription'))}</summary><p class="description">${esc(item.description)}</p></details>` : ''}
      <details class="issue-metadata"><summary>${esc(t('moreIssueInfo'))}</summary>${metadata(`${t('created')}: ${date(item.created_at)}`, `${t('updated')}: ${date(item.updated_at)}`, `${t('owner')}: ${item.created_by ?? '—'}`, `${t('identifier')}: ${item.id}`, `${t('version')}: v${item.version}`, item.source_ref ? `${t('source')}: ${item.source_ref.system ?? '—'}${item.source_ref.id ? ' · ' + item.source_ref.id : ''}` : '')}</details>
    </section>
    <div class="columns detail-columns">
      <div>
        ${panel(t('flow'), (item.runs ?? []).map((run) => runSteps(run, locale)).join('') || empty(t('noRuns')))}
        ${panel(t('history'), timelineRows(item.events ?? [], locale, item.tasks ?? []))}
        ${panel(t('audit'), auditRows || empty(t('noHistory')), { count: item.audit?.length ?? 0, description: t('auditHelp') })}
      </div>
      <div>
        ${panel(
            t('relatedSessions'),
            sessions
                .map(
                    (session) => `<article class="record">
          <div><strong>${esc((item.tasks ?? []).find((task) => task.id === session.task_id)?.title || session.agent_role || t('conversation'))}</strong>${metadata(session.agent_role || '', date(session.started_at))}${badge(session.status, t)}<details class="technical-metadata"><summary>${esc(t('technicalIdentifiers'))}</summary>${metadata(`${t('sessionId')}: ${session.id}`, `${t('run')}: ${session.run_id ?? '—'}`, `${t('task')}: ${session.task_id ?? '—'}`)}</details></div>
          ${link('sessions', t('conversation'), session.id, session.source || 'laep', session.number ?? '')}
        </article>`,
                )
                .join('') || empty(t('noSessions')),
        )}
        ${panel(t('changes'), (item.patchsets ?? []).map((patch) => patchRow(patch, locale, true, item.id)).join('') || empty(t('noPatches')))}
      </div>
    </div>`;
    return {
        html,
        mount(root) {
            root.querySelectorAll('[data-task-link]').forEach((button) =>
                button.addEventListener('click', () => {
                    const detail = document.getElementById('timeline-' + button.dataset.taskLink);
                    if (!detail) return;
                    detail.open = true;
                    detail.querySelector('summary').focus();
                    detail.scrollIntoView({ block: 'nearest' });
                }),
            );
            const focusedTask = parts[1] && root.querySelector('#timeline-' + CSS.escape(parts[1]));
            if (focusedTask) {
                focusedTask.open = true;
                focusedTask.scrollIntoView({ block: 'center' });
            }
        },
    };
}

export async function patchDetail({ api, locale, parts }) {
    const { t } = locale;
    const patch = await api('patchsets/' + encodeURIComponent(parts[0]));
    const files = [];
    let file;
    for (const line of String(patch.diff ?? '').split('\n')) {
        const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
        if (match || !file) {
            file = { name: match?.[2] ?? t('diffMetadata'), lines: [] };
            files.push(file);
        }
        const tone = /^\+[^+]|^\+$/.test(line)
            ? 'add'
            : /^-[^-]|^-$/.test(line)
              ? 'remove'
              : line.startsWith('@@')
                ? 'hunk'
                : '';
        file.lines.push(`<span class="${tone}">${esc(line || ' ')}</span>`);
    }
    let parentItem;
    if (parts[1]) {
        try {
            parentItem = await api('work-items/' + encodeURIComponent(parts[1]));
        } catch (error) {
            if (error.name === 'AbortError') throw error;
        }
    } else if (patch.work_item_id) {
        try {
            parentItem = await api('work-items/' + encodeURIComponent(patch.work_item_id));
        } catch (error) {
            if (error.name === 'AbortError') throw error;
        }
    }
    const reviews = patch.reviews ?? [];
    const checks = patch.quality_checks ?? [];
    const approvals = patch.approvals ?? [];
    const gate = patch.gate ?? {};
    const findings = reviews.flatMap((review) => (review.findings ?? []).map((finding) => ({ ...finding, review })));
    const gateRow = `<div class="gate-evidence" aria-label="${esc(t('qualityGate'))}">
      ${[['reviewed', t('review')], ['checks_passed', t('qualityCheck')], ['approved', t('maintainer')]].map(([key, label]) => `<div class="gate-check ${gate[key] ? 'is-ready' : ''}"><span aria-hidden="true">${gate[key] ? '✓' : '○'}</span><span>${esc(label)}</span><strong>${esc(gate[key] ? t('gateMet') : t('gateWaiting'))}</strong></div>`).join('')}
      <div class="gate-check ${gate.blocking_findings ? 'is-blocked' : 'is-ready'}"><span aria-hidden="true">${gate.blocking_findings ? '!' : '✓'}</span><span>${esc(t('blockingFindings'))}</span><strong>${esc(String(gate.blocking_findings ?? 0))}</strong></div>
    </div>`;
    const reviewRows = reviews.map((review) => `<article class="evidence-record"><header><strong>${esc(review.kind)} · ${esc(review.reviewer_id ?? t('unknown'))}</strong>${badge(review.status, t)}</header>${review.summary ? `<p>${esc(review.summary)}</p>` : ''}<details><summary>${esc(t('findings'))} (${review.findings?.length ?? 0})</summary>${(review.findings ?? []).map((finding) => `<div class="finding-row"><div class="finding-title">${badge(finding.severity, t)} <strong>${esc(finding.title)}</strong>${finding.file_path ? `<code>${esc(finding.file_path)}${finding.line_start ? ':' + esc(finding.line_start) : ''}</code>` : ''}</div>${finding.description ? `<p>${esc(finding.description)}</p>` : ''}${metadata(t(finding.resolution_status ?? 'open'), finding.category, finding.evidence ? `${t('evidence')}: ${finding.evidence}` : '')}</div>`).join('') || empty(t('noFindings'))}</details>${metadata(`${t('boundPatch')}: ${review.patch_sha256 ?? '—'}`, `${t('created')}: ${locale.date(review.created_at)}`)}</article>`).join('') || empty(t('noReviews'));
    const checkRows = checks.map((check) => `<article class="evidence-record"><header><strong>${esc(check.check_type ?? t('qualityCheck'))}</strong>${badge(check.status, t)}</header>${check.summary ? `<p>${esc(check.summary)}</p>` : ''}${metadata(check.command ? `${t('command')}: ${check.command}` : '', check.exit_code == null ? '' : `Exit ${check.exit_code}`, check.environment_fingerprint ? `${t('environment')}: ${check.environment_fingerprint}` : '', `${t('created')}: ${locale.date(check.created_at)}`)}${check.evidence?.length ? rawData(check.evidence, t('evidence')) : `<p class="muted">${esc(t('noEvidence'))}</p>`}${metadata(`${t('boundPatch')}: ${check.patch_sha256 ?? '—'}`)}</article>`).join('') || empty(t('noChecks'));
    const approvalRows = approvals.map((approval) => `<article class="evidence-record"><header><strong>${esc(approval.actor_id ?? t('unknown'))}</strong>${badge(approval.decision, t)}</header>${approval.reason ? `<p>${esc(approval.reason)}</p>` : ''}${metadata(approval.actor_role, approval.verified_operator ? t('verifiedOperator') : t('unverifiedOperator'), `${t('created')}: ${locale.date(approval.created_at)}`, `${t('boundPatch')}: ${approval.subject_version ?? '—'}`)}</article>`).join('') || empty(t('noApprovals'));
    const title = 'PatchSet #' + patch.sequence;
    const header = `<section class="panel issue-heading"><header class="step-heading"><div><h2>${esc(title)}</h2>${metadata(patch.branch || t('noBranch'), `${(patch.changed_files ?? []).length} ${t('files')}`, `+${patch.insertions ?? 0} / −${patch.deletions ?? 0}`)}</div><span class="badge ${gate.ready ? 'good' : 'attention'}">${esc(t(gate.ready ? 'gateReady' : 'gateBlocked'))}</span></header>
      ${parentItem ? `<p class="patch-parent">${esc(parentItem.title)}</p>` : ''}
      ${metadata(`${t('base')}: ${patch.base_commit_sha ?? '—'}`, `${t('head')}: ${patch.head_commit_sha ?? '—'}`, patch.run_id ? `${t('run')}: ${patch.run_id}` : '', `${t('patchDigest')}: ${patch.diff_sha256 ?? '—'}`)}
      <details class="technical-metadata"><summary>${esc(t('technicalIdentifiers'))}</summary>${metadata(`${t('patchSet')}: ${patch.id}`, `${t('workItem')}: ${patch.work_item_id ?? '—'}`)}</details></section>`;
    return `<div class="back-row">${parentItem ? link('issues', t('returnToIssue'), parentItem.id) : link('patches', t('patches'))}${patch.run_id ? link('runs', t('openRun'), patch.run_id) : ''}</div>
      ${header}${panel(t('qualityGate'), gateRow)}
      <div class="columns patch-evidence-columns"><div>${panel(t('reviewEvidence'), reviewRows, { count: reviews.length })}${panel(t('qualityCheckEvidence'), checkRows, { count: checks.length })}</div><div>${panel(t('findingSummary'), findings.length ? findings.map(({ review, ...finding }) => `<article class="evidence-record"><header><strong>${esc(finding.title)}</strong>${badge(finding.severity, t)}</header>${metadata(finding.file_path, finding.line_start ? `L${finding.line_start}${finding.line_end && finding.line_end !== finding.line_start ? '–' + finding.line_end : ''}` : '', t(finding.resolution_status ?? 'open'), `${review.kind}: ${review.reviewer_id ?? t('unknown')}`)}</article>`).join('') : empty(t('noFindings')), { count: findings.length })}${panel(t('approvalEvidence'), approvalRows, { count: approvals.length })}</div></div>
      ${panel(t('diff'), patch.diff ? files.map((entry) => `<section class="diff"><h3>${esc(entry.name)}</h3><pre tabindex="0">${entry.lines.join('\n')}</pre></section>`).join('') : empty(t('noDiff')), { description: patch.branch || t('noBranch') })}`;
}
