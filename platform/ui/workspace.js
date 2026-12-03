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
    workItemLink,
    workItemRoute,
    stageReportHtml,
} from './components.js';
import { readApi, sessionPath } from './api.js';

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

function runRow(run, titles, locale, origin = 'runs') {
    const { t, date } = locale;
    const current = (run.tasks ?? []).find((task) => task.status === run.status);
    return `<article class="record">
    <div>
      <a class="record-title" href="${esc(workItemRoute(run.work_item_id, 'runs', run.id, origin))}">${esc(titles.get(run.work_item_id) ?? run.workflow_id)}</a>
      ${metadata(current?.title ?? run.workflow_id, date(run.updated_at || run.created_at))}
      ${current?.error ? `<p class="description-preview">${esc(current.error)}</p>` : ''}
    </div>
    ${badge(run.status, t)}
  </article>`;
}

function waitingRunRow(run, titles, locale) {
    const { t, date } = locale;
    const task = (run.tasks ?? []).find((entry) => entry.status === 'waiting_human');
    const patchId = task?.patchset_id ?? run.patchset_id;
    const href = task?.task_type === 'human_checkpoint' && patchId
        ? workItemRoute(run.work_item_id, 'patch', patchId, 'overview')
        : workItemRoute(run.work_item_id, 'runs', run.id, 'overview');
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
              .map((run) => runRow(run, titles, locale, 'overview'))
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
        rows.map((run) => runRow(run, titles, locale, filter ? 'runs/' + filter : 'runs')).join('') ||
            empty(t(filter === 'waiting_human' ? 'noWaiting' : 'noRuns')),
        {
            count: rows.length,
            action: filter ? link('runs', t('allRuns')) : '',
        },
    );
}

export async function runDetail(context) {
    const run = await context.api('runs/' + encodeURIComponent(context.parts[0]));
    return issueDetail({ ...context, parts: [run.work_item_id, 'runs', run.id], runData: run });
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

function patchRow(patch, { t }, title) {
    const files = patch.changed_files ?? [];
    return `<article class="record">
    <div>
      <strong>${esc(title ?? `PatchSet #${patch.sequence}`)}</strong>
      ${metadata(patch.branch || t('noBranch'), `${files.length} ${t('files')}`, `+${patch.insertions ?? 0} / −${patch.deletions ?? 0}`)}
      ${metadata(`#${patch.sequence}`, patch.head_commit_sha?.slice(0, 8), patch.gate?.blocking_findings ? `${t('blockingFindings')}: ${patch.gate.blocking_findings}` : null)}
    </div>
    ${workItemLink(t('patches'), patch.work_item_id, 'patch', patch.id, 'patches')}
  </article>`;
}

export async function patches({ api, locale, filters }) {
    const center = await api('command-center');
    const patches = center.patchsets ?? [];
    const titles = new Map(center.work_items.map((item) => [item.id, item.title]));
    const { t, lang } = locale;
    const filterLabel = lang === 'zh' ? '显示已完成和历史补丁' : 'Include completed and previous patches';
    return {
        html: panel(t('patches'), `<label class="review-history-filter">
            <input type="checkbox" data-patch-history ${filters.patchHistory ? 'checked' : ''}>
            ${esc(filterLabel)}</label><div data-review-queue></div>`),
        mount(root) {
            const control = root.querySelector('[data-patch-history]');
            const list = root.querySelector('[data-review-queue]');
            function render() {
                const seen = new Set();
                const rows = filters.patchHistory ? patches : patches.filter((patch) => {
                    const first = !seen.has(patch.work_item_id);
                    seen.add(patch.work_item_id);
                    return patch.awaiting_checkpoint || (first && !patch.gate?.ready);
                });
                list.innerHTML = rows.map((patch) => patchRow(patch, locale, titles.get(patch.work_item_id))).join('')
                    || empty(filters.patchHistory ? t('noPatches') : (lang === 'zh' ? '当前没有待处理的补丁。' : 'No patches need attention.'));
            }
            control.addEventListener('change', () => { filters.patchHistory = control.checked; render(); });
            render();
        },
    };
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

function sessionButton(id, label) {
    return `<button type="button" class="button" data-delivery-session="${esc(id)}">${esc(label)}</button>`;
}

function attemptRows(task, { t, date }) {
    return (task.attempts ?? [])
        .map(
            (attempt) => `<details class="attempt">
    <summary><strong>${esc(t('attempt'))} ${esc(attempt.number)}</strong>
      ${badge(attempt.status, t)} ${esc(duration(attempt.duration_ms, t))}
      ${attempt.retry_scheduled ? `<small>${esc(t('retryScheduled'))}</small>` : ''}</summary>
    ${metadata(date(attempt.started_at), attempt.finished_at && date(attempt.finished_at))}
    ${attempt.input_summary?.handoff_markdown ? rawData(attempt.input_summary.handoff_markdown, t('handoffDocument')) : ''}
    ${attempt.input_summary ? rawData(attempt.input_summary, t('inputSummary')) : ''}
    ${attempt.output != null || attempt.error ? rawData(attempt.output ?? attempt.error, t('outcome')) : ''}
    ${attempt.session_id ? sessionButton(attempt.session_id, t('promptAndConversation')) : ''}
  </details>`,
        )
        .join('');
}

function detailPicker(label, entries, selected, hrefFor, labelFor) {
    return `<label class="detail-picker"><span>${esc(label)}</span>
        <select data-detail-route>${entries.map((entry) =>
            `<option value="${esc(hrefFor(entry))}"${selected?.id === entry.id ? ' selected' : ''}>
                 ${esc(labelFor(entry))}</option>`).join('')}</select>
        </label>`;
}

function runSteps(run, locale) {
    const { t } = locale;
    const tasks = run.tasks ?? [];
    const titles = new Map(tasks.map((task) => [task.id, task.title]));
    return `<section class="run-steps">
    <header class="record"><div><strong>${esc(run.workflow_id)}@v${esc(run.workflow_version)}</strong>${metadata(run.id)}</div>${badge(run.status, t)}</header>
    ${dependencyGraph(tasks, t)}
    <ol class="steps" aria-label="${esc(t('taskTimeline'))}">${tasks
        .map(
            (task) => `<li>
      <details id="timeline-${esc(task.id)}" class="task-timeline">
        <summary><strong>${esc(task.title)}</strong> ${badge(task.status, t)}</summary>
        ${metadata(task.owner_role, task.task_type)}
        ${task.depends_on?.length ? metadata(`${t('depends')}: ${task.depends_on.map((id) => titles.get(id) ?? id).join(', ')}`) : ''}
        ${stageReportHtml(task.report, locale)}
        ${task.input_handoff_markdown ? rawData(task.input_handoff_markdown, t('handoffDocument')) : ''}
        ${attemptRows(task, locale) || (task.session_id ? sessionButton(task.session_id, t('promptAndConversation')) : `<p class="muted">${esc(t('noAttempts'))}</p>`)}
      </details>
    </li>`,
        )
        .join('')}</ol>
  </section>`;
}

export async function issueDetail({ api, locale, parts, origin, runData, patchData }) {
    origin ||= 'issues';
    const { t, date, lang } = locale;
    const bi = (zh, en) => lang === 'zh' ? zh : en;
    const item = await api('work-items/' + encodeURIComponent(parts[0]) + '?view=summary');
    const isMockItem = /^\[MOCK\]/i.test(item.title ?? '');
    const displayTitle = (item.title ?? '').replace(/^\[MOCK\](?:\[[^\]]+\])?\s*/i, '').trim() || item.title;
    const sessions = item.sessions ?? [];
    const runs = (item.runs ?? []).toSorted((a, b) => b.created_at.localeCompare(a.created_at));
    const patches = (item.patchsets ?? []).toReversed();
    const tabs = [
        ['progress', bi('进展', 'Progress')], ['runs', t('runs')],
        ['patch', bi('补丁与审查', 'Patch & review')], ['sessions', t('sessions')], ['history', t('history')],
    ];
    const focusedTask = (item.tasks ?? []).find((task) => task.id === parts[1]);
    const active = tabs.some(([id]) => id === parts[1]) ? parts[1] : focusedTask ? 'runs' : 'progress';
    const run = runs.find((entry) => entry.id === (focusedTask?.run_id ?? parts[2])) ?? (!parts[2] ? runs[0] : null);
    const patch = patches.find((entry) => entry.id === parts[2]) ?? (!parts[2] ? patches[0] : null);
    const latest = runs[0];
    const recentPatch = latest && (patches.find((entry) => entry.id === latest.patchset_id)
        ?? patches.find((entry) => entry.run_id === latest.id));
    const next = ['waiting_human', 'failed', 'running', 'ready', 'pending'].map((status) =>
        latest?.tasks?.find((task) => task.status === status)).find(Boolean);
    let body;
    if (active === 'runs') {
        const detail = run ? runData ?? await api('runs/' + encodeURIComponent(run.id)) : null;
        const relatedPatch = detail && (patches.find((entry) => entry.id === detail.patchset_id)
            ?? patches.find((entry) => entry.run_id === detail.id));
        body = (runs.length > 1 ? detailPicker(bi('选择运行', 'Select run'), runs, run,
            (entry) => workItemRoute(item.id, 'runs', entry.id, origin),
            (entry) => `${entry.workflow_id} · ${date(entry.created_at)}`) : '') +
            (detail ? panel(t('flow'), runSteps(detail, locale), {
                    action: relatedPatch ? workItemLink(t('patches'), item.id, 'patch', relatedPatch.id, origin) : '',
                }) : empty(t('noRuns')));
    } else if (active === 'patch') {
        const detail = patch ? patchData ?? await api('patchsets/' + encodeURIComponent(patch.id) + '?view=summary') : null;
        body = (patches.length > 1 ? detailPicker(bi('补丁版本', 'Patch version'), patches, patch,
            (entry) => workItemRoute(item.id, 'patch', entry.id, origin),
            (entry) => `#${entry.sequence} · ${entry.head_commit_sha?.slice(0, 8) ?? '—'}`) : '') +
            (detail ? renderWorkItemPatch(detail, locale, origin) : empty(t('noPatches')));
    } else if (active === 'history') {
        const audits = (item.audit ?? []).toReversed().map((entry) => `<article class="record">
            <div><strong>${esc(entry.action)}</strong>${metadata(entry.actor, date(entry.created_at))}
            ${entry.details ? rawData(entry.details, t('details')) : ''}</div></article>`).join('');
        body = panel(t('history'), timelineRows(item.events ?? [], locale, item.tasks ?? [])) +
            panel(t('audit'), audits || empty(t('noHistory')));
    } else if (active === 'sessions') {
        body = panel(t('relatedSessions'), sessions.map((session) => `<article class="record"><div>
            <strong>${esc((item.tasks ?? []).find((task) => task.id === session.task_id)?.title || session.agent_role || t('conversation'))}</strong>
            ${metadata(session.agent_role, date(session.started_at))}</div>
            ${sessionButton(session.id, t('conversation'))}</article>`).join('') || empty(t('noSessions')));
    } else {
        body = panel(bi('当前进展', 'Current progress'), latest ? `<div class="record">
            <div><strong>${esc(next?.title ?? latest.workflow_id)}</strong>
                ${metadata(date(latest.updated_at), latest.workflow_id)}
                ${next?.error || next?.output?.summary ? `<p class="description-preview">${esc(next.error || next.output.summary)}</p>` : ''}
            </div>${badge(latest.status, t)}</div>
            <div class="back-row">${workItemLink(t('openRun'), item.id, 'runs', latest.id, origin)}
            ${recentPatch ? workItemLink(t('patches'), item.id, 'patch', recentPatch.id, origin) : ''}</div>`
            : empty(t('noRuns')));
    }

    const back = { issues: t('items'), runs: t('runs'), patches: bi('待审查', 'Review queue'),
        overview: t('overview'), automations: t('automations') }[(origin ?? 'issues').split('/')[0]];
    const navigation = `<nav class="delivery-tabs" aria-label="${bi('工单详情分区', 'Work item sections')}">
        ${tabs.map(([id, label]) => `<a class="button" ${active === id ? 'aria-current="page"' : ''}
            href="${esc(workItemRoute(item.id, id, id === active ? parts[2] : null, origin || 'issues'))}">${esc(label)}</a>`).join('')}
    </nav>`;
    const html = `<div class="back-row"><a class="button" href="#${esc(origin || 'issues')}">‹ ${esc(back ?? t('back'))}</a></div>
    <section class="panel issue-heading">
      <header class="step-heading"><h2>${esc(displayTitle)}</h2><div class="issue-primary-badges">${badge(item.status, t)}<span class="priority-code priority-${esc(item.priority?.toLowerCase() ?? 'p2')}" title="${esc(t(`priority_help_${item.priority}`))}">${esc(t(`priority_${item.priority}`))}</span><span class="badge">${esc(t(item.kind))}</span>${isMockItem ? `<span class="badge">${lang === 'zh' ? '模拟数据' : 'Mock data'}</span>` : ''}</div></header>
      ${item.subsystem_tags?.length ? `<div class="issue-tags">${item.subsystem_tags.map((tag) => `<span class="tag">${esc(tag)}</span>`).join('')}</div>` : ''}
      <p class="description-preview">${esc(item.description || '—')}</p>
      ${item.description?.length > 220 ? `<details class="description-more"><summary>${esc(t('readFullDescription'))}</summary><p class="description">${esc(item.description)}</p></details>` : ''}
      <details class="issue-metadata"><summary>${esc(t('moreIssueInfo'))}</summary>${metadata(`${t('created')}: ${date(item.created_at)}`, `${t('updated')}: ${date(item.updated_at)}`, `${t('owner')}: ${item.created_by ?? '—'}`, `${t('identifier')}: ${item.id}`, `${t('version')}: v${item.version}`, item.source_ref ? `${t('source')}: ${item.source_ref.system ?? '—'}${item.source_ref.id ? ' · ' + item.source_ref.id : ''}` : '')}</details>
    </section>
    ${navigation}
    <div class="delivery-content">${body}</div>
    <dialog class="console-session-drawer" aria-label="${esc(t('conversation'))}">
        <button type="button" data-close-session>${esc(bi('关闭', 'Close'))}</button>
        <div data-session-content></div>
    </dialog>`;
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
            const focused = focusedTask && root.querySelector('#timeline-' + CSS.escape(focusedTask.id));
            if (focused) {
                focused.open = true;
                focused.scrollIntoView({ block: 'center' });
            }
            return mountDeliverySession(root, locale);
        },
    };
}

export async function patchDetail(context) {
    const patch = await context.api('patchsets/' + encodeURIComponent(context.parts[0]) + '?view=summary');
    return issueDetail({ ...context, parts: [patch.work_item_id, 'patch', patch.id], patchData: patch });
}

function renderWorkItemPatch(patch, locale, origin) {
    const { t } = locale;
    const files = (patch.changed_files ?? []).map((entry) => typeof entry === 'string'
        ? entry : entry.new_path ?? entry.path ?? entry.old_path).filter(Boolean);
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
    const header = `<section class="panel issue-heading">
      <header class="step-heading"><div>
          <h2>${esc(title)}</h2>
          ${metadata(patch.branch || t('noBranch'), `${files.length} ${t('files')}`,
              patch.head_commit_sha?.slice(0, 8), `+${patch.insertions ?? 0} / −${patch.deletions ?? 0}`)}
        </div>
        <div class="header-actions">
          <span class="badge ${gate.ready ? 'good' : 'attention'}">${esc(t(gate.ready ? 'gateReady' : 'gateBlocked'))}</span>
          <button type="button" data-download-patch="${esc(patch.id)}">${esc(t('downloadPatch'))}</button>
        </div>
      </header>
      <details class="technical-metadata"><summary>${esc(t('technicalIdentifiers'))}</summary>
        ${metadata(`${t('base')}: ${patch.base_commit_sha ?? '—'}`, `${t('head')}: ${patch.head_commit_sha ?? '—'}`,
            patch.run_id ? `${t('run')}: ${patch.run_id}` : '', `${t('patchDigest')}: ${patch.diff_sha256 ?? '—'}`,
            `${t('patchSet')}: ${patch.id}`, `${t('workItem')}: ${patch.work_item_id ?? '—'}`)}
      </details></section>`;
    return `${patch.run_id ? workItemLink(t('openRun'), patch.work_item_id, 'runs', patch.run_id, origin) : ''}
      ${header}${panel(t('qualityGate'), gateRow)}
      ${patch.merge_request_body ? rawData(patch.merge_request_body, t('mergeRequestBody')) : ''}
      ${patch.review_body ? rawData(patch.review_body, t('independentReviewBody')) : ''}
      <div class="columns patch-evidence-columns">
        <div>${panel(t('files'), files.length
            ? `<ul class="patch-file-list">${files.map((entry) => `<li><code>${esc(entry)}</code></li>`).join('')}</ul>`
            : empty(t('noPatches')), { count: files.length })}</div>
        <div>${panel(t('findingSummary'), findings.length ? findings.map(({ review, ...finding }) => `<article class="evidence-record"><header><strong>${esc(finding.title)}</strong>${badge(finding.severity, t)}</header>${metadata(finding.file_path, finding.line_start ? `L${finding.line_start}` : '', t(finding.resolution_status ?? 'open'), review.reviewer_id)}${finding.description ? `<p>${esc(finding.description)}</p>` : ''}</article>`).join('') : empty(t('noFindings')))}</div>
      </div>
      <details class="panel"><summary>${esc(t('evidence'))}</summary>
        ${panel(t('reviewEvidence'), reviewRows)}${panel(t('qualityCheckEvidence'), checkRows)}${panel(t('approvalEvidence'), approvalRows)}
      </details>`;
}

function mountDeliverySession(root, locale) {
    const dialog = root.querySelector('.console-session-drawer');
    const body = dialog.querySelector('[data-session-content]');
    const close = dialog.querySelector('[data-close-session]');
    let request;

    async function open(event) {
        const id = event.target.closest('[data-delivery-session]')?.dataset.deliverySession;
        if (!id) return;
        request?.abort();
        const controller = new AbortController();
        request = controller;
        body.textContent = locale.t('loading');
        if (!dialog.open) dialog.showModal();
        close.focus();
        try {
            const [{ renderSessionDetail }, detail] = await Promise.all([
                import('./operations.js'),
                readApi(sessionPath(id), controller.signal),
            ]);
            if (controller.signal.aborted) return;
            body.innerHTML = renderSessionDetail({ ...detail, next_offset: null }, locale, id);
            const more = document.createElement('button');
            more.type = 'button';
            more.textContent = locale.t('moreEvents');
            let current = detail;
            const refreshMore = () => { more.hidden = current.next_offset == null; };
            more.addEventListener('click', async () => {
                more.disabled = true;
                try {
                    const next = await readApi(`${sessionPath(id)}?offset=${current.next_offset}&limit=100`, controller.signal);
                    current = { ...next, timeline: [...current.timeline, ...next.timeline] };
                    if (controller.signal.aborted) return;
                    body.innerHTML = renderSessionDetail({ ...current, next_offset: null }, locale, id);
                    body.append(more);
                    refreshMore();
                } catch (error) {
                    if (!controller.signal.aborted) more.textContent = locale.t('unavailable');
                } finally {
                    more.disabled = false;
                }
            });
            body.append(more);
            refreshMore();
        } catch (error) {
            if (!controller.signal.aborted) body.textContent = locale.t('unavailable') + ' · ' + error.message;
        }
    }

    function copy(event) {
        const id = event.target.closest('[data-copy]')?.dataset.copy;
        if (id) navigator.clipboard?.writeText(id).catch(() => {});
    }

    root.addEventListener('click', open);
    body.addEventListener('click', copy);
    close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => request?.abort());
    return () => {
        root.removeEventListener('click', open);
        request?.abort();
    };
}
