const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => entities[character]);
}

export function route(page, ...parts) {
    return '#' + [page, ...parts.map((part) => encodeURIComponent(part))].join('/');
}

export function workItemRoute(itemId, section = 'progress', target = null, origin = 'issues') {
    const path = route('issues', itemId, section, ...(target ? [target] : []));
    return origin === 'issues' ? path : path + '?from=' + encodeURIComponent(origin);
}

export function workItemLink(label, ...args) {
    return `<a class="button" href="${escapeHtml(workItemRoute(...args))}">${escapeHtml(label)}</a>`;
}

export function link(page, label, ...parts) {
    return `<a class="button" href="${escapeHtml(route(page, ...parts))}">${escapeHtml(label)}</a>`;
}

export function badge(status, t) {
    const tone = ['succeeded', 'approved', 'passed', 'done'].includes(status)
        ? 'good'
        : ['waiting_human', 'blocked', 'paused'].includes(status)
          ? 'attention'
          : ['failed', 'cancelled', 'rejected', 'dead'].includes(status)
            ? 'danger'
            : 'neutral';
    return `<span class="badge ${tone}">${escapeHtml(t(status || 'unknown'))}</span>`;
}

export function panel(title, body, { count, description, action = '' } = {}) {
    return `<section class="panel">
    <header class="panel-heading">
      <div><h2>${escapeHtml(title)}${count == null ? '' : ` <span class="count">${count}</span>`}</h2>
        ${description ? `<p>${escapeHtml(description)}</p>` : ''}
      </div>
      ${action}
    </header>
    ${body}
  </section>`;
}

export function empty(message) {
    return `<p class="empty">${escapeHtml(message)}</p>`;
}

export function metadata(...values) {
    return `<ul class="metadata">${values
        .filter((value) => value != null && value !== '')
        .map((value) => `<li>${escapeHtml(value)}</li>`)
        .join('')}</ul>`;
}

export function rawData(value, label) {
    return `<details class="raw"><summary>${escapeHtml(label)}</summary><pre>${escapeHtml(
        typeof value === 'string' ? value : JSON.stringify(value, null, 2),
    )}</pre></details>`;
}

export function duration(ms, t) {
    return ms == null ? t('uncollected') : ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s';
}

export function stageReportHtml(report, { lang, t }, { summary = true } = {}) {
    if (!report) return '';
    const heading = (value) => typeof value === 'string' ? value : value?.[lang] ?? value?.zh;
    return `<details class="stage-report"><summary>${escapeHtml(t('stageReport'))}</summary>
        ${summary && report.summary ? `<p>${escapeHtml(report.summary)}</p>` : ''}
        ${report.sections.map((section) => `<section>
            <h4>${escapeHtml(heading(section.title))}</h4><ul>
            ${section.rows.map((row) => `<li>
                ${row.heading ? `<strong>${escapeHtml(heading(row.heading))} · </strong>` : ''}
                ${escapeHtml(row.value)}
                ${row.details?.length ? `<ul>${row.details.map((detail) =>
                    `<li><strong>${escapeHtml(heading(detail.title))} · </strong>${escapeHtml(detail.value)}</li>`).join('')}</ul>` : ''}
            </li>`).join('')}</ul></section>`).join('')}
    </details>`;
}
