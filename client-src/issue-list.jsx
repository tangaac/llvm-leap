import React from 'react';
import { useWorkspace } from './workspace-state.js';
import { PrimInput, Card, Pill, PrimButton, EmptyState } from './components.jsx';
import { inputStyle, T, KIND_LABEL, PRIORITY_META, PRIO_COLOR } from './styles.js';
import { useLanguage } from './language.jsx';
import { useHost } from './host.jsx';

import { WorkItemRow } from './work-item-row.jsx';

function IssueList() {
    const {
        issueQuery,
        cc,
        issueStatusFilter,
        issuePriorityFilter,
        issueKindFilter,
        issueTagFilter,
        issuePage,
        setIssueQuery,
        setIssuePage,
        narrow,
        busy,
        act,
        setIssueStatusFilter,
        setIssuePriorityFilter,
        setIssueKindFilter,
        setIssueTagFilter,
    } = useWorkspace();
    const { lang, text, relTime, statusLabel } = useLanguage();
    const { api } = useHost();
    const query = issueQuery.trim().toLowerCase();
    const allItems = cc?.work_items ?? [];
    const upstreamIssues = (cc?.pipeline?.issues ?? []).filter(
        (issue) =>
            !query || `${issue.number} ${issue.title} ${issue.stage}`.toLowerCase().includes(query),
    );
    const matchingItems = allItems.filter(
        (item) =>
            (!issueStatusFilter || item.status === issueStatusFilter) &&
            (!issuePriorityFilter || item.priority === issuePriorityFilter) &&
            (!issueKindFilter || item.kind === issueKindFilter) &&
            (!issueTagFilter || (item.subsystem_tags ?? []).includes(issueTagFilter)) &&
            (!query ||
                `${item.title} ${item.description} ${item.source_ref?.id ?? ''} ${(item.subsystem_tags ?? []).join(' ')}`
                    .toLowerCase()
                    .includes(query)),
    );
    const pageSize = 10;
    const pageCount = Math.max(1, Math.ceil(matchingItems.length / pageSize));
    const currentPage = Math.min(issuePage, pageCount);
    const workItems = matchingItems.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    const kinds = [...new Set(allItems.map((item) => item.kind).filter(Boolean))].sort();
    const tags = [...new Set(allItems.flatMap((item) => item.subsystem_tags ?? []))].sort();
    const search = (
        <PrimInput
            value={issueQuery}
            onChange={(event) => {
                setIssueQuery(event.target.value);
                setIssuePage(1);
            }}
            placeholder={
                lang === 'zh'
                    ? '搜索标题、描述或 Issue 编号'
                    : 'Search title, description or issue ID'
            }
            style={{ width: 260, maxWidth: '100%', boxSizing: 'border-box' }}
        />
    );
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
            <span style={{ fontSize: 11, color: T.fg3 }}>{text(label)}</span>
            <select
                value={value}
                onChange={(event) => {
                    onChange(event.target.value);
                    setIssuePage(1);
                }}
                style={inputStyle}
            >
                <option value="">{text(lang === 'zh' ? '全部' : 'All')}</option>
                {options.map(([key, optionLabel]) => (
                    <option key={key} value={key}>
                        {text(optionLabel)}
                    </option>
                ))}
            </select>
        </label>
    );
    const priorityGuide = (
        <details
            style={{ borderBottom: `1px solid ${T.borderSoft}`, padding: '0 0 8px', color: T.fg2 }}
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
                {text(
                    lang === 'zh'
                        ? '优先级说明：P0–P3 怎么判断？'
                        : 'Priority guide: how to read P0–P3',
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
                {['P0', 'P1', 'P2', 'P3'].map((priority) => {
                    const meta = PRIORITY_META[priority];
                    return (
                        <div
                            key={priority}
                            style={{ display: 'flex', gap: 8, fontSize: 11, lineHeight: 1.5 }}
                        >
                            <b style={{ color: PRIO_COLOR[priority], whiteSpace: 'nowrap' }}>
                                {`${priority} · ${lang === 'zh' ? meta[0] : meta[2]}`}
                            </b>
                            <span style={{ color: T.fg2 }}>
                                {text(lang === 'zh' ? meta[1] : meta[3])}
                            </span>
                        </div>
                    );
                })}
            </div>
        </details>
    );

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <Card
                title={
                    lang === 'zh' ? 'LLVM 上游 Issue · Pipeline' : 'LLVM upstream issues · Pipeline'
                }
                extra={
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                act('pipeline:poll', () => api('pipeline/poll', { body: {} }))
                            }
                        >
                            {text('立即扫描上游')}
                        </PrimButton>
                        <PrimButton
                            disabled={busy != null || cc?.pipeline?.paused}
                            onClick={() =>
                                act('pipeline:advance', () => api('pipeline/advance', { body: {} }))
                            }
                        >
                            {text('手动推进流水线')}
                        </PrimButton>
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                act('pipeline:pause', () =>
                                    api(`pipeline/${cc?.pipeline?.paused ? 'resume' : 'pause'}`, {
                                        body: {},
                                    }),
                                )
                            }
                        >
                            {text(cc?.pipeline?.paused ? '恢复自动处理' : '暂停自动处理')}
                        </PrimButton>
                        <PrimButton
                            disabled={busy != null}
                            onClick={() =>
                                act('pipeline:sync', () => api('pipeline/sync', { body: {} }))
                            }
                        >
                            {text('导入 LAEP 工单')}
                        </PrimButton>
                    </div>
                }
            >
                {upstreamIssues.length ? (
                    upstreamIssues.map((issue) => (
                        <div
                            key={issue.number}
                            style={{
                                borderTop: `1px solid ${T.borderSoft}`,
                                padding: '9px 0',
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                                flexWrap: 'wrap',
                            }}
                        >
                            <b style={{ fontSize: 12 }}>{`#${issue.number} ${issue.title}`}</b>
                            <span style={{ flex: 1 }} />
                            <Pill s={issue.stage} />
                            <span style={{ fontSize: 11, color: T.fg3 }}>
                                {relTime(issue.updated_at)}
                            </span>
                            {issue.url && (
                                <a
                                    href={issue.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    style={{ color: T.link, fontSize: 11 }}
                                >
                                    {text('上游 ↗')}
                                </a>
                            )}
                        </div>
                    ))
                ) : (
                    <EmptyState>
                        {text(
                            query
                                ? lang === 'zh'
                                    ? '没有匹配的上游 Issue。'
                                    : 'No matching upstream issues.'
                                : lang === 'zh'
                                  ? '尚未发现上游 Issue，或 Pipeline 状态尚未初始化。'
                                  : 'No upstream issues found, or the Pipeline has not initialized.',
                        )}
                    </EmptyState>
                )}
            </Card>
            <Card
                title={[
                    lang === 'zh' ? 'LAEP 工程工单' : 'LAEP work items',
                    matchingItems.length ? ` (${matchingItems.length})` : '',
                ]}
                extra={search}
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div
                        style={{
                            display: 'flex',
                            gap: 8,
                            flexWrap: 'wrap',
                            alignItems: 'end',
                            paddingBottom: 8,
                            borderBottom: `1px solid ${T.borderSoft}`,
                        }}
                    >
                        {text(
                            filterSelect(
                                lang === 'zh' ? '状态' : 'Status',
                                issueStatusFilter,
                                setIssueStatusFilter,
                                [
                                    'new',
                                    'accepted',
                                    'active',
                                    'blocked',
                                    'done',
                                    'cancelled',
                                    'archived',
                                ].map((x) => [x, statusLabel(x)]),
                            ),
                        )}
                        {text(
                            filterSelect(
                                lang === 'zh' ? '优先级' : 'Priority',
                                issuePriorityFilter,
                                setIssuePriorityFilter,
                                ['P0', 'P1', 'P2', 'P3'].map((x) => [
                                    x,
                                    `${x} · ${lang === 'zh' ? PRIORITY_META[x][0] : PRIORITY_META[x][2]}`,
                                ]),
                            ),
                        )}
                        {text(
                            filterSelect(
                                lang === 'zh' ? '类型' : 'Type',
                                issueKindFilter,
                                setIssueKindFilter,
                                kinds.map((x) => [x, KIND_LABEL[x] ?? x]),
                            ),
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
                            {text(
                                matchingItems.length
                                    ? `${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, matchingItems.length)} / ${matchingItems.length} ${lang === 'zh' ? '条工单' : 'issues'}`
                                    : `0 / ${allItems.length}`,
                            )}
                        </span>
                    </div>
                    <div
                        role="group"
                        aria-label={lang === 'zh' ? '按标签筛选' : 'Filter by label'}
                        style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6 }}
                    >
                        <span style={{ color: T.fg3, fontSize: 11, marginRight: 3 }}>
                            {text(lang === 'zh' ? '标签' : 'Labels')}
                        </span>
                        <PrimButton
                            aria-pressed={!issueTagFilter}
                            variant={!issueTagFilter ? 'primary' : 'outline'}
                            onClick={() => {
                                setIssueTagFilter('');
                                setIssuePage(1);
                            }}
                        >
                            {text(lang === 'zh' ? '全部' : 'All')}
                        </PrimButton>
                        {tags.map((tag) => (
                            <PrimButton
                                key={tag}
                                aria-pressed={issueTagFilter === tag}
                                variant={issueTagFilter === tag ? 'primary' : 'outline'}
                                onClick={() => {
                                    setIssueTagFilter(issueTagFilter === tag ? '' : tag);
                                    setIssuePage(1);
                                }}
                            >
                                {text(tag)}
                            </PrimButton>
                        ))}
                    </div>
                    {text(priorityGuide)}
                    {workItems.length ? (
                        workItems.map((item) => <WorkItemRow key={item.id} item={item} />)
                    ) : (
                        <EmptyState>
                            {text(
                                query ||
                                    issueStatusFilter ||
                                    issuePriorityFilter ||
                                    issueKindFilter ||
                                    issueTagFilter
                                    ? lang === 'zh'
                                        ? '没有匹配的 LAEP 工单。请调整筛选条件。'
                                        : 'No matching LAEP work items. Adjust the filters.'
                                    : lang === 'zh'
                                      ? '尚无已迁移或新建的 LAEP 工单。'
                                      : 'No migrated or newly created LAEP work items.',
                            )}
                        </EmptyState>
                    )}
                    {matchingItems.length > pageSize && (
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
                                onClick={() => setIssuePage(Math.max(1, currentPage - 1))}
                            >
                                {text(lang === 'zh' ? '上一页' : 'Previous')}
                            </PrimButton>
                            <span style={{ fontSize: 11, color: T.fg3 }}>
                                {`${lang === 'zh' ? '第' : 'Page'} ${currentPage} / ${pageCount}`}
                            </span>
                            <PrimButton
                                disabled={currentPage >= pageCount}
                                onClick={() => setIssuePage(Math.min(pageCount, currentPage + 1))}
                            >
                                {text(lang === 'zh' ? '下一页' : 'Next')}
                            </PrimButton>
                        </div>
                    )}
                </div>
            </Card>
        </div>
    );
}
export { IssueList };
