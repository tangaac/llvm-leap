import React, { useState } from 'react';
import { STATUS_META, PRIORITY_META, T } from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

// 共享原语组件：样式全部采用 Tailwind 工具类；运行时动态色调经 --tone CSS 变量桥接
// （见 styles/tailwind.css 的 .laep-pill / .laep-chip / .laep-dot）。
// 全局注入样式统一走 TailwindStyles（styles/tailwind.css），不再单独渲染 <style>。

function PrimInput(props) {
    const { primitives } = useHost();
    return primitives?.Input ? (
        <primitives.Input {...props} className="laep-input laep-focus" style={props.style} />
    ) : (
        <input className="laep-input laep-focus" {...props} />
    );
}

function PrimButton({
    variant = 'outline',
    busy = false,
    disabled,
    onClick,
    title,
    children,
    style,
    className,
    type = 'button',
    ...attributes
}) {
    const { primitives } = useHost();
    const content = busy ? '…' : children;
    // 嵌入 DSH primitives.Button 时用少量内联样式传达 danger 语义（静态值）。
    const dangerStyle =
        variant === 'danger'
            ? {
                  color: T.err,
                  borderColor: 'color-mix(in srgb, var(--wb-error, #ad3734) 42%, transparent)',
                  background: 'color-mix(in srgb, var(--wb-error, #ad3734) 10%, transparent)',
              }
            : null;
    const variantCls =
        variant === 'primary'
            ? 'laep-btn-primary'
            : variant === 'danger'
              ? 'laep-btn-danger'
              : variant === 'text'
                ? 'laep-btn-text'
                : 'laep-btn-outline';
    if (primitives?.Button) {
        return (
            <primitives.Button
                {...attributes}
                className={className}
                variant={variant === 'text' ? 'ghost' : variant === 'danger' ? 'outline' : variant}
                size="sm"
                type={type}
                disabled={disabled || !!busy}
                onClick={onClick}
                title={title}
                style={dangerStyle ? { ...dangerStyle, ...(style || {}) } : style}
            >
                {content}
            </primitives.Button>
        );
    }
    return (
        <button
            {...attributes}
            className={`laep-focus laep-hover laep-btn ${variantCls}${className ? ` ${className}` : ''}`}
            type={type}
            onClick={onClick}
            disabled={disabled || !!busy}
            title={title}
            style={style}
        >
            {content}
        </button>
    );
}

function Dot({ color, size = 7, pulse = false }) {
    return (
        <span
            aria-hidden="true"
            className={`laep-dot${pulse ? ' laep-pulse' : ''}`}
            style={{ width: size, height: size, '--tone': color }}
        />
    );
}

// 状态胶囊：颜色 + 字形 + 语义微染底三层低噪双编码，全部查 STATUS_META 单真源。
function Pill({ s, color, title, label }) {
    const { statusLabel } = useLanguage();
    const meta = STATUS_META[s];
    const tone = color || meta?.color || T.fg2;
    const isNeutral = tone === T.idle || tone === T.fg2 || tone === T.fg3;
    return (
        <span
            title={title}
            className={`laep-pill${isNeutral ? ' laep-pill-neutral' : ''}`}
            style={{ '--tone': tone }}
        >
            {meta?.glyph ? (
                <span aria-hidden="true" className="font-bold text-[11px]">
                    {meta.glyph}
                </span>
            ) : (
                <Dot color={tone} size={6} pulse={!!meta?.pulse} />
            )}
            {label ?? statusLabel(s)}
        </span>
    );
}

function PriorityChip({ priority, size = 'sm' }) {
    const { priorityLabel, priorityDesc } = useLanguage();
    const meta = PRIORITY_META[priority] ?? PRIORITY_META.P2;
    const isMd = size === 'md';
    const isLow = priority === 'P3';
    return (
        <span
            title={priorityDesc(priority)}
            className={`laep-chip${isMd ? ' laep-chip-md' : ''}${isLow ? ' laep-chip-neutral' : ''}`}
            style={{ '--tone': meta.color }}
        >
            {`${priority} · ${priorityLabel(priority)}`}
        </span>
    );
}

function TagChip({ tag, compact = false }) {
    return (
        <span
            className={`rounded-full bg-inset text-muted py-[2px] text-[11px] leading-[1.4] tracking-[0.2px] font-medium whitespace-nowrap ${
                compact ? 'px-2' : 'px-[9px]'
            }`}
        >
            {tag}
        </span>
    );
}

function TabBar({ tabs, active, onChange, label }) {
    return (
        <div role="tablist" aria-label={label} className="flex flex-wrap gap-[18px] border-b border-line">
            {tabs.map(([id, text]) => {
                const selected = active === id;
                return (
                    <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        onClick={() => onChange(id)}
                        className={`laep-focus bg-transparent border-0 border-b-2 pb-2 pt-2 px-[2px] -mb-px [font:inherit] text-body cursor-pointer transition-[color,border-color] duration-[120ms] ${
                            selected
                                ? 'border-accent font-semibold text-ink'
                                : 'border-transparent font-medium text-muted'
                        }`}
                    >
                        {text}
                    </button>
                );
            })}
        </div>
    );
}

// ---------------------------------------------------------------- 区块

function Section({ title, count, extra, children, style }) {
    return (
        <section className="min-w-0" style={style}>
            {title !== undefined && title !== null && (
                <header className="flex items-baseline gap-2 pb-1.5 mb-2.5 border-b border-line">
                    <span className="text-section">{title}</span>
                    {count != null && (
                        <span className="text-meta text-caption tabular-nums">{count}</span>
                    )}
                    <span className="flex-1" />
                    {extra}
                </header>
            )}
            {children}
        </section>
    );
}

function Card({ title, extra, children, style, variant = 'surface' }) {
    const shell =
        variant === 'plain'
            ? 'min-w-0'
            : variant === 'outline'
              ? 'min-w-0 bg-transparent border border-line rounded-card p-4'
              : 'min-w-0 bg-paper border border-line rounded-card px-[18px] py-4 shadow-[var(--wb-shadow-card,none)]';
    return (
        <div className={shell} style={style}>
            {title && (
                <div className="flex items-baseline gap-2 mb-3">
                    <span className="text-section">{title}</span>
                    <span className="flex-1" />
                    {extra}
                </div>
            )}
            {children}
        </div>
    );
}

// ---------------------------------------------------------------- 指标

function KpiStrip({ children, columns = 5, style }) {
    const items = React.Children.toArray(children);
    return (
        <div
            className="grid gap-px bg-line border border-line rounded-card overflow-hidden"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, ...style }}
        >
            {items.map((child, index) =>
                React.isValidElement(child)
                    ? React.cloneElement(child, {
                          key: child.key ?? index,
                          className: `${child.props.className ?? ''} bg-paper border-r-0`,
                      })
                    : child,
            )}
        </div>
    );
}

function Kpi({ label, value, accent, hint, onClick, style }) {
    const inner = (
        <>
            <div className="text-[11px] leading-[1.4] tracking-[0.2px] font-semibold text-caption">
                {label}
            </div>
            <div
                className="text-[25px] leading-[1.2] font-bold tracking-[-0.5px] text-ink tabular-nums mt-1"
                style={accent ? { color: accent } : undefined}
            >
                {value}
            </div>
            {hint && <div className="text-meta text-caption mt-0.5">{hint}</div>}
        </>
    );
    const cls = 'text-left bg-paper border-0 py-[13px] px-4 text-ink [font:inherit] min-w-0';
    if (!onClick) return <div className={cls} style={style}>{inner}</div>;
    return (
        <button type="button" className={`laep-focus laep-hover cursor-pointer ${cls}`} onClick={onClick} style={style}>
            {inner}
        </button>
    );
}

function Meter({ value, max, color, height = 6, style }) {
    const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    return (
        <div
            className="rounded-chip bg-inset overflow-hidden"
            style={{ height, ...style }}
        >
            <div
                className={`h-full rounded-chip transition-[width] duration-200 ${color ? '' : 'bg-accent'}`}
                style={{ width: `${ratio * 100}%`, ...(color ? { background: color } : {}) }}
            />
        </div>
    );
}

function UsageMeter({ usage, compact = false, style }) {
    const { bi, lang } = useLanguage();
    if (!usage || (usage.input_tokens == null && usage.output_tokens == null)) {
        return (
            <span className="text-meta text-caption" style={style}>
                {bi('Token 用量未采集', 'Token usage unavailable')}
            </span>
        );
    }
    const input = Number(usage.input_tokens ?? 0);
    const output = Number(usage.output_tokens ?? 0);
    const total = input + output;
    const fmt = (n) => n.toLocaleString(lang === 'zh' ? 'zh-CN' : 'en-US');
    if (compact) {
        return (
            <span className="text-meta text-muted tabular-nums" style={style}>
                {`${fmt(input)} / ${fmt(output)}`}
            </span>
        );
    }
    return (
        <div className="min-w-0" style={style}>
            <div className="flex gap-2.5 items-baseline text-[11px] text-caption mb-1">
                <span className="tabular-nums">{`${bi('输入', 'In')} ${fmt(input)}`}</span>
                <span className="tabular-nums">{`${bi('输出', 'Out')} ${fmt(output)}`}</span>
                <span className="flex-1" />
                <span className="tabular-nums">{`${bi('合计', 'Total')} ${fmt(total)}`}</span>
            </div>
            <div className="flex h-1.5 rounded-chip overflow-hidden bg-inset">
                <div
                    className="bg-accent"
                    style={{ width: `${total ? (input / total) * 100 : 0}%` }}
                />
                <div
                    className="bg-violet"
                    style={{ width: `${total ? (output / total) * 100 : 0}%` }}
                />
            </div>
        </div>
    );
}

// ---------------------------------------------------------------- 时间线与审计

function TimelineEvent({ event, tasks }) {
    const { eventLabel, eventSummary, fmtTime, t } = useLanguage();
    const [open, setOpen] = useState(false);
    return (
        <div className="grid grid-cols-[15px_minmax(0,1fr)] gap-2 pb-2.5">
            <span className="pt-[5px] flex justify-center relative z-[1]">
                <Dot color={event.tone} size={9} />
            </span>
            <div className="min-w-0">
                <div className="flex gap-2 items-baseline">
                    <b className="text-body font-semibold">{eventLabel(event.type)}</b>
                    <span className="flex-1" />
                    <time className="text-meta text-caption whitespace-nowrap tabular-nums">
                        {fmtTime(event.at)}
                    </time>
                    <button
                        type="button"
                        className="laep-focus bg-transparent border-0 p-0 cursor-pointer [font:inherit] text-[11px] leading-[1.4] text-caption whitespace-nowrap"
                        aria-expanded={open}
                        onClick={() => setOpen(!open)}
                    >
                        {t('rawEvent')}
                    </button>
                </div>
                <div className="text-meta text-muted mt-px [overflow-wrap:anywhere]">
                    {eventSummary(event.raw, tasks)}
                </div>
                {open && (
                    <pre className="font-mono text-[11px] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[260px] overflow-auto mt-1.5 p-[9px] rounded-inner bg-inset text-muted">
                        {JSON.stringify(event.payload, null, 2)}
                    </pre>
                )}
            </div>
        </div>
    );
}

function Timeline({ events, tasks = [], empty, limit, style }) {
    const { bi } = useLanguage();
    const source = (events ?? []).slice(0, limit ?? events?.length ?? 0);
    if (!source.length) {
        return <EmptyState>{empty ?? bi('暂无记录。', 'No records yet.')}</EmptyState>;
    }
    const rows = source.map((event) => {
        const grouped = Array.isArray(event.timeline_events) && event.timeline_events.length > 0;
        const type = grouped ? 'TaskTransitionGroup' : event.type;
        const tone = /Failed|Cancelled|Rejected|DeadLettered/.test(type ?? '')
            ? T.err
            : /Delivered|Approved|Resolved|Passed/.test(type ?? '')
              ? T.ok
              : type === 'TaskTransitioned' || grouped
                ? T.accent
                : T.fg3;
        const payload = grouped
            ? event.timeline_events.map((row) => ({ at: row.occurred_at, ...(row.payload ?? {}) }))
            : (event.payload ?? {});
        return {
            id: event.id,
            type,
            raw: event,
            at: event.occurred_at ?? event.created_at,
            tone,
            payload,
        };
    });
    return (
        <div className="relative min-w-0" style={style}>
            <div
                aria-hidden="true"
                className="absolute left-[7px] top-2.5 bottom-2.5 w-px bg-line-strong"
            />
            {rows.map((event) => (
                <TimelineEvent key={event.id} event={event} tasks={tasks} />
            ))}
        </div>
    );
}

function AuditRow({ entry }) {
    const { auditAction, relTime, t } = useLanguage();
    return (
        <div className="border-t border-line py-2 flex gap-2 items-baseline flex-wrap">
            <b className="text-meta font-semibold">{auditAction(entry.action)}</b>
            <span className="text-meta text-caption [overflow-wrap:anywhere]">
                {`${entry.actor} · ${entry.subject_type}:${entry.subject_id}`}
            </span>
            <span className="flex-1" />
            <span className="text-meta text-caption whitespace-nowrap">{relTime(entry.created_at)}</span>
            <details className="basis-full">
                <summary className="cursor-pointer text-meta text-link">{t('rawEvent')}</summary>
                <pre className="font-mono text-[11px] text-muted whitespace-pre-wrap [overflow-wrap:anywhere] mt-1.5">
                    {JSON.stringify(entry.details ?? {}, null, 2)}
                </pre>
            </details>
        </div>
    );
}

// ---------------------------------------------------------------- 其它

function Skeleton({ rows = 3, height = 14, style }) {
    return (
        <div aria-hidden="true" className="flex flex-col gap-2 py-1.5" style={style}>
            {Array.from({ length: rows }, (_, index) => (
                <div
                    key={index}
                    className="laep-skeleton-bar rounded-chip"
                    style={{ height, width: `${100 - index * 12}%` }}
                />
            ))}
        </div>
    );
}

function Evidence({ label, value, open }) {
    const [expanded, setExpanded] = useState(false);
    return value == null ? null : (
        <details open={open} className="min-w-0 mt-[7px]"
            onToggle={(event) => setExpanded(event.currentTarget.open)}>
            <summary className="cursor-pointer text-[12px] text-muted">{label}</summary>
            {(open || expanded) && <pre
                tabIndex={0}
                className="font-mono text-[12px] whitespace-pre-wrap [overflow-wrap:anywhere] max-h-[360px] overflow-auto mt-2 p-2.5 rounded-inner bg-inset text-muted"
            >
                {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
            </pre>}
        </details>
    );
}

function PagedRows({ rows, children, size = 25 }) {
    const { bi } = useLanguage();
    const [page, setPage] = useState(0);
    const lastPage = Math.max(0, Math.ceil(rows.length / size) - 1);
    const current = Math.min(page, lastPage);
    const start = current * size;
    return <>
        {rows.slice(start, start + size).map(children)}
        {lastPage > 0 && <nav className="laep-pagination" aria-label={bi('列表分页', 'List pagination')}>
            <PrimButton disabled={current === 0} onClick={() => setPage(current - 1)}>
                {bi('上一页', 'Previous')}
            </PrimButton>
            <span aria-live="polite">{start + 1}–{Math.min(start + size, rows.length)} / {rows.length}</span>
            <PrimButton disabled={current === lastPage} onClick={() => setPage(current + 1)}>
                {bi('下一页', 'Next')}
            </PrimButton>
        </nav>}
    </>;
}

function EmptyState({ children, action }) {
    return (
        <div className="text-caption text-[12px] py-[18px]">
            {children}
            {action && <div className="mt-2">{action}</div>}
        </div>
    );
}

function Field({ label, children, hint }) {
    return (
        <label className="flex flex-col items-stretch flex-1 min-w-0 mb-[9px]">
            <div className="text-[11px] leading-[1.4] tracking-[0.2px] font-semibold text-caption mb-1">
                {label}
            </div>
            {children}
            {hint && <div className="text-meta text-caption mt-1">{hint}</div>}
        </label>
    );
}

function WorkspacePath({ path: wsPath, branch }) {
    const { t } = useLanguage();
    if (!wsPath) return null;
    return (
        <div className="border-t border-line mt-[9px] pt-2">
            <div className="font-mono text-[11px] text-caption">{wsPath}</div>
            {branch && (
                <div className="font-mono text-[11px] text-muted mt-[3px]">{branch}</div>
            )}
            <div className="text-[11px] text-caption mt-1.5">{t('workspaceNote')}</div>
        </div>
    );
}

export {
    PrimInput,
    PrimButton,
    Pill,
    Dot,
    PriorityChip,
    TagChip,
    TabBar,
    Section,
    Kpi,
    KpiStrip,
    Card,
    Meter,
    UsageMeter,
    Timeline,
    AuditRow,
    Evidence,
    EmptyState,
    PagedRows,
    Field,
    Skeleton,
    WorkspacePath,
};
