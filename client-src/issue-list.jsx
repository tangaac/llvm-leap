import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { PrimInput, PrimButton, EmptyState } from './components.jsx';
import { useLanguage } from './language.jsx';
import { WorkItemRow } from './work-item-row.jsx';

const STATUSES = ['new', 'accepted', 'active', 'blocked', 'done', 'cancelled', 'archived'];
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
const PAGE_SIZE = 12;
const DEFAULTS = { query: '', status: '', priority: '', kind: '', label: '' };

function IssueList() {
    const { workItems, setCreating } = useWorkspace();
    const { bi, t, statusLabel, kindLabel, priorityLabel, priorityDesc } = useLanguage();
    const [filters, setFilters] = useState(DEFAULTS);
    const [page, setPage] = useState(1);
    const query = filters.query.trim().toLowerCase();
    const filtered = workItems.filter(
        (item) =>
            (!filters.status || item.status === filters.status) &&
            (!filters.priority || item.priority === filters.priority) &&
            (!filters.kind || item.kind === filters.kind) &&
            (!filters.label || item.subsystem_tags?.includes(filters.label)) &&
            (!query ||
                [item.title, item.description, item.source_ref?.id, ...(item.subsystem_tags ?? [])]
                    .join(' ')
                    .toLowerCase()
                    .includes(query)),
    );
    const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const current = Math.min(page, pageCount);
    const start = (current - 1) * PAGE_SIZE;
    const results = filtered.slice(start, start + PAGE_SIZE);
    const kinds = [...new Set(workItems.map((item) => item.kind).filter(Boolean))].sort();
    const labels = [...new Set(workItems.flatMap((item) => item.subsystem_tags ?? []))].sort();
    const hasFilters = Object.values(filters).some(Boolean);

    const setFilter = (id, value) => {
        setFilters((previous) => ({ ...previous, [id]: value }));
        setPage(1);
    };
    const reset = () => {
        setFilters(DEFAULTS);
        setPage(1);
    };
    const select = (id, label, options) => (
        <select
            className="laep-select"
            aria-label={label}
            value={filters[id]}
            onChange={(event) => setFilter(id, event.target.value)}
        >
            <option value="">{label}</option>
            {options.map(([value, name]) => (
                <option key={value} value={value}>
                    {name}
                </option>
            ))}
        </select>
    );

    return (
        <section className="laep-sheet">
            <div className="laep-list-toolbar">
                <PrimInput
                    type="search"
                    aria-label={bi('搜索工单', 'Search work items')}
                    value={filters.query}
                    onChange={(event) => setFilter('query', event.target.value)}
                    placeholder={bi(
                        '搜索标题、描述或 Issue 编号',
                        'Search title, description, or issue number',
                    )}
                />
                {select(
                    'status',
                    bi('全部状态', 'All statuses'),
                    STATUSES.map((value) => [value, statusLabel(value)]),
                )}
                <details className="laep-disclosure laep-list-filters">
                    <summary>
                        {bi('更多筛选', 'More filters')}
                        {Object.values(filters).slice(2).filter(Boolean).length > 0 && ' •'}
                    </summary>
                    <div className="laep-list-toolbar">
                        {select(
                            'priority',
                            bi('全部优先级', 'All priorities'),
                            PRIORITIES.map((value) => [
                                value,
                                `${value} · ${priorityLabel(value)}`,
                            ]),
                        )}
                        {select(
                            'kind',
                            bi('全部类型', 'All types'),
                            kinds.map((value) => [value, kindLabel(value)]),
                        )}
                        {select(
                            'label',
                            bi('全部标签', 'All labels'),
                            labels.map((value) => [value, value]),
                        )}
                    </div>
                    <details className="laep-disclosure">
                        <summary>{bi('优先级说明', 'Priority criteria')}</summary>
                        <dl className="laep-patch-identifiers">
                            {PRIORITIES.map((priority) => (
                                <React.Fragment key={priority}>
                                    <dt>
                                        {priority} · {priorityLabel(priority)}
                                    </dt>
                                    <dd>{priorityDesc(priority)}</dd>
                                </React.Fragment>
                            ))}
                        </dl>
                    </details>
                </details>
                {hasFilters && (
                    <PrimButton variant="text" onClick={reset}>
                        {bi('清除筛选', 'Clear filters')}
                    </PrimButton>
                )}
            </div>
            {results.length ? (
                results.map((item) => <WorkItemRow key={item.id} item={item} />)
            ) : (
                <EmptyState
                    action={
                        <PrimButton
                            variant="text"
                            onClick={hasFilters ? reset : () => setCreating(true)}
                        >
                            {hasFilters ? bi('清除筛选', 'Clear filters') : t('newWorkItem')}
                        </PrimButton>
                    }
                >
                    {hasFilters
                        ? bi('没有符合筛选条件的工单。', 'No work items match these filters.')
                        : bi('暂无工单。', 'No work items yet.')}
                </EmptyState>
            )}
            {filtered.length > 0 && (
                <div className="laep-list-footer">
                    <span role="status">
                        {start + 1}–{start + results.length} / {filtered.length}
                    </span>
                    {pageCount > 1 && (
                        <div className="laep-list-toolbar">
                            <PrimButton
                                disabled={current === 1}
                                onClick={() => setPage(current - 1)}
                            >
                                {bi('上一页', 'Previous')}
                            </PrimButton>
                            <PrimButton
                                disabled={current === pageCount}
                                onClick={() => setPage(current + 1)}
                            >
                                {bi('下一页', 'Next')}
                            </PrimButton>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

export { IssueList };
