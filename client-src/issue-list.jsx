import React, { useState } from 'react';
import { useWorkspace } from './workspace-state.js';
import { PrimInput, Section, PrimButton, EmptyState } from './components.jsx';
import { inputStyle, T, PRIORITY_META } from './styles.js';
import { useLanguage } from './language.jsx';
import { WorkItemRow } from './work-item-row.jsx';

const ISSUE_STATUSES = ['new', 'accepted', 'active', 'blocked', 'done', 'cancelled', 'archived'];
const PRIORITIES = ['P0', 'P1', 'P2', 'P3'];
const PAGE_SIZE = 10;

function IssueList() {
    const { workItems: allItems, narrow } = useWorkspace();
    const { bi, t, statusLabel, kindLabel, priorityLabel, priorityDesc } = useLanguage();
    const [queryText, setQueryText] = useState('');
    const [statusFilter, setStatusFilter] = useState('');
    const [priorityFilter, setPriorityFilter] = useState('');
    const [kindFilter, setKindFilter] = useState('');
    const [tagFilter, setTagFilter] = useState('');
    const [page, setPage] = useState(1);

    const query = queryText.trim().toLowerCase();
    const matchingItems = allItems.filter(
        (item) =>
            (!statusFilter || item.status === statusFilter) &&
            (!priorityFilter || item.priority === priorityFilter) &&
            (!kindFilter || item.kind === kindFilter) &&
            (!tagFilter || (item.subsystem_tags ?? []).includes(tagFilter)) &&
            (!query ||
                `${item.title} ${item.description} ${item.source_ref?.id ?? ''} ${(item.subsystem_tags ?? []).join(' ')}`
                    .toLowerCase()
                    .includes(query)),
    );

    const pageCount = Math.max(1, Math.ceil(matchingItems.length / PAGE_SIZE));
    const currentPage = Math.min(page, pageCount);
    const visibleItems = matchingItems.slice(
        (currentPage - 1) * PAGE_SIZE,
        currentPage * PAGE_SIZE,
    );
    const kinds = [...new Set(allItems.map((item) => item.kind).filter(Boolean))].sort();
    const tags = [...new Set(allItems.flatMap((item) => item.subsystem_tags ?? []))].sort();
    const hasFilters = !!(query || statusFilter || priorityFilter || kindFilter || tagFilter);

    const filterSelect = (label, value, onChange, options) => (
        <label
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                minWidth: 130,
                flex: '0 1 170px',
            }}
        >
            <span style={{ fontSize: 11, color: T.fg3 }}>{label}</span>
            <select
                value={value}
                onChange={(event) => {
                    onChange(event.target.value);
                    setPage(1);
                }}
                style={inputStyle}
            >
                <option value="">{bi('全部', 'All')}</option>
                {options.map(([key, optionLabel]) => (
                    <option key={key} value={key}>
                        {optionLabel}
                    </option>
                ))}
            </select>
        </label>
    );

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Section
                title={bi('LAEP 工程工单', 'LAEP work items')}
                count={matchingItems.length}
                extra={
                    <PrimInput
                        value={queryText}
                        onChange={(event) => {
                            setQueryText(event.target.value);
                            setPage(1);
                        }}
                        placeholder={bi(
                            '搜索标题、描述或 Issue 编号',
                            'Search title, description or issue ID',
                        )}
                        style={{ width: 260, maxWidth: '100%', boxSizing: 'border-box' }}
                    />
                }
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            flexWrap: 'wrap',
                            alignItems: 'end',
                            paddingBottom: 8,
                            borderBottom: `1px solid ${T.hairline}`,
                        }}
                    >
                        {filterSelect(
                            t('status'),
                            statusFilter,
                            setStatusFilter,
                            ISSUE_STATUSES.map((x) => [x, statusLabel(x)]),
                        )}
                        {filterSelect(
                            t('priority'),
                            priorityFilter,
                            setPriorityFilter,
                            PRIORITIES.map((x) => [x, `${x} · ${priorityLabel(x)}`]),
                        )}
                        {filterSelect(
                            t('kind'),
                            kindFilter,
                            setKindFilter,
                            kinds.map((x) => [x, kindLabel(x)]),
                        )}
                        <span
                            role="status"
                            style={{
                                marginLeft: 'auto',
                                color: T.fg3,
                                fontSize: 11,
                                padding: '8px 4px',
                            }}
                        >
                            {matchingItems.length
                                ? `${(currentPage - 1) * PAGE_SIZE + 1}–${Math.min(currentPage * PAGE_SIZE, matchingItems.length)} / ${matchingItems.length} ${bi('条工单', 'issues')}`
                                : `0 / ${allItems.length}`}
                        </span>
                    </div>

                    <div
                        role="group"
                        aria-label={bi('按标签筛选', 'Filter by label')}
                        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}
                    >
                        <span style={{ color: T.fg3, fontSize: 11, marginRight: 3 }}>
                            {bi('标签', 'Labels')}
                        </span>
                        <PrimButton
                            aria-pressed={!tagFilter}
                            variant={!tagFilter ? 'primary' : 'outline'}
                            onClick={() => {
                                setTagFilter('');
                                setPage(1);
                            }}
                        >
                            {bi('全部', 'All')}
                        </PrimButton>
                        {tags.map((tag) => (
                            <PrimButton
                                key={tag}
                                aria-pressed={tagFilter === tag}
                                variant={tagFilter === tag ? 'primary' : 'outline'}
                                onClick={() => {
                                    setTagFilter(tagFilter === tag ? '' : tag);
                                    setPage(1);
                                }}
                            >
                                {tag}
                            </PrimButton>
                        ))}
                    </div>

                    <details
                        style={{
                            borderBottom: `1px solid ${T.hairline}`,
                            padding: '0 0 8px',
                            color: T.fg2,
                        }}
                    >
                        <summary
                            style={{
                                cursor: 'pointer',
                                minHeight: 40,
                                display: 'flex',
                                alignItems: 'center',
                                fontSize: 12,
                                color: T.link,
                            }}
                        >
                            {bi(
                                '优先级说明：P0–P3 怎么判断？',
                                'Priority guide: how to read P0–P3',
                            )}
                        </summary>
                        <div
                            style={{
                                display: 'grid',
                                gridTemplateColumns: narrow ? '1fr' : 'repeat(2,minmax(0,1fr))',
                                gap: 8,
                                padding: 8,
                            }}
                        >
                            {PRIORITIES.map((priority) => (
                                <div
                                    key={priority}
                                    style={{
                                        display: 'flex',
                                        gap: 8,
                                        fontSize: 11,
                                        lineHeight: 1.5,
                                    }}
                                >
                                    <b
                                        style={{
                                            color: PRIORITY_META[priority].color,
                                            whiteSpace: 'nowrap',
                                        }}
                                    >
                                        {`${priority} · ${priorityLabel(priority)}`}
                                    </b>
                                    <span style={{ color: T.fg2 }}>{priorityDesc(priority)}</span>
                                </div>
                            ))}
                        </div>
                    </details>

                    {visibleItems.length ? (
                        visibleItems.map((item) => <WorkItemRow key={item.id} item={item} />)
                    ) : (
                        <EmptyState>
                            {hasFilters
                                ? bi(
                                      '没有匹配的 LAEP 工单。请调整筛选条件。',
                                      'No matching LAEP work items. Adjust the filters.',
                                  )
                                : bi('尚无 LAEP 工程工单。', 'No LAEP work items yet.')}
                        </EmptyState>
                    )}

                    {matchingItems.length > PAGE_SIZE && (
                        <div
                            style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: 12,
                                paddingTop: 8,
                            }}
                        >
                            <PrimButton
                                disabled={currentPage <= 1}
                                onClick={() => setPage(Math.max(1, currentPage - 1))}
                            >
                                {bi('上一页', 'Previous')}
                            </PrimButton>
                            <span style={{ fontSize: 11, color: T.fg3 }}>
                                {`${bi('第', 'Page')} ${currentPage} / ${pageCount}`}
                            </span>
                            <PrimButton
                                disabled={currentPage >= pageCount}
                                onClick={() => setPage(Math.min(pageCount, currentPage + 1))}
                            >
                                {bi('下一页', 'Next')}
                            </PrimButton>
                        </div>
                    )}
                </div>
            </Section>
        </div>
    );
}

export { IssueList };
