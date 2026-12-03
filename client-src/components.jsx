import React, { useState } from 'react';
import {
    inputStyle,
    btnBase,
    STATUS_META,
    PRIORITY_META,
    T,
    R,
    FS,
    PAD,
    TYPO,
    mono,
} from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

// 一次性注入的全局交互样式：焦点环、悬停反馈与主题派生的状态色无法用 inline style 表达。
const GLOBAL_STYLES = `
body {
    --laep-fg3: color-mix(in srgb, var(--dsw-alias-label-tertiary) 72%, var(--dsw-alias-label-primary));
    --laep-link: color-mix(in srgb, var(--dsw-alias-link) 80%, var(--dsw-alias-label-primary));
    --laep-accent: color-mix(in srgb, var(--dsw-alias-state-business-primary) 75%, var(--dsw-alias-label-primary));
    --laep-ok: color-mix(in srgb, var(--dsw-alias-state-success-primary) 60%, var(--dsw-alias-label-primary));
    --laep-warn: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, var(--dsw-alias-label-primary));
    --laep-err: color-mix(in srgb, var(--dsw-alias-state-error-primary) 70%, var(--dsw-alias-label-primary));
    --laep-idle: var(--dsw-alias-label-secondary);
    --laep-placeholder: color-mix(in srgb, var(--dsw-alias-label-tertiary) 72%, var(--dsw-alias-label-primary));
}
body[data-ds-dark-theme] {
    --laep-fg3: var(--dsw-alias-label-tertiary);
    --laep-link: var(--dsw-alias-link);
    --laep-accent: var(--dsw-alias-state-business-primary);
    --laep-ok: var(--dsw-alias-state-success-primary);
    --laep-warn: var(--dsw-alias-state-warn-primary);
    --laep-err: var(--dsw-alias-state-error-primary);
    --laep-idle: var(--dsw-alias-label-tertiary);
    --laep-placeholder: var(--dsw-alias-label-secondary);
}
.laep-panel input::placeholder {
    color: var(--laep-placeholder, var(--dsw-alias-label-tertiary, #7a818c));
    opacity: 1;
}
.laep-focus:focus-visible {
    outline: 2px solid var(--dsw-alias-state-business-primary, #6f9dff);
    outline-offset: 2px;
    border-radius: 4px;
}
.laep-hover { transition: background-color 120ms ease-out, border-color 120ms ease-out; }
.laep-hover:hover { background-color: var(--dsw-alias-interactive-bg-hover, rgba(128,128,128,.12)); }
.laep-hover:active { background-color: var(--dsw-alias-interactive-bg-active, rgba(128,128,128,.2)); }
.laep-pulse { animation: laep-pulse 1.4s ease-in-out infinite; }
@keyframes laep-pulse {
    0%, 100% { opacity: 1; transform: scale(1); }
    50% { opacity: .45; transform: scale(.82); }
}
@media (prefers-reduced-motion: reduce) {
    .laep-pulse { animation: none; }
}
`;

function LaepStyles() {
    return <style>{GLOBAL_STYLES}</style>;
}

function PrimInput(props) {
    const { primitives } = useHost();
    const style = { ...inputStyle, ...(props.style ?? {}) };
    return primitives?.Input ? (
        <primitives.Input {...props} className="laep-input laep-focus" style={style} />
    ) : (
        <input className="laep-input laep-focus" {...props} style={style} />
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
    type = 'button',
    ...attributes
}) {
    const { primitives } = useHost();
    const content = busy ? '…' : children;
    const dangerStyle =
        variant === 'danger'
            ? {
                  color: T.err,
                  borderColor: 'color-mix(in srgb, var(--wb-error, #ad3734) 42%, transparent)',
                  background: 'color-mix(in srgb, var(--wb-error, #ad3734) 10%, transparent)',
              }
            : null;
    if (primitives?.Button) {
        return (
            <primitives.Button
                {...attributes}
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
            className="laep-focus laep-hover"
            type={type}
            onClick={onClick}
            disabled={disabled || !!busy}
            title={title}
            style={{ ...btnBase(variant), ...(style || {}) }}
        >
            {content}
        </button>
    );
}

function Dot({ color, size = 7, pulse = false }) {
    return (
        <span
            aria-hidden="true"
            className={pulse ? 'laep-pulse' : undefined}
            style={{
                width: size,
                height: size,
                borderRadius: '50%',
                background: color,
                flex: '0 0 auto',
                display: 'inline-block',
            }}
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
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                fontSize: 11,
                fontWeight: 500,
                lineHeight: 1.4,
                padding: '2px 8px',
                borderRadius: 999,
                background: isNeutral
                    ? T.surfaceInset
                    : `color-mix(in srgb, ${tone} 13%, transparent)`,
                border: `1px solid ${
                    isNeutral
                        ? T.hairline
                        : `color-mix(in srgb, ${tone} 28%, transparent)`
                }`,
                color: isNeutral ? T.fg2 : tone,
                whiteSpace: 'nowrap',
            }}
        >
            {meta?.glyph ? (
                <span aria-hidden="true" style={{ color: tone, fontWeight: 700, fontSize: 11 }}>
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
            style={{
                display: 'inline-flex',
                gap: 5,
                alignItems: 'center',
                background: isLow
                    ? T.surfaceInset
                    : `color-mix(in srgb, ${meta.color} 12%, transparent)`,
                border: `1px solid ${
                    isLow
                        ? T.hairline
                        : `color-mix(in srgb, ${meta.color} 28%, transparent)`
                }`,
                borderRadius: 999,
                padding: isMd ? '3px 10px' : '2px 8px',
                color: meta.color,
                ...(isMd ? TYPO.meta : TYPO.label),
                fontWeight: 600,
                whiteSpace: 'nowrap',
            }}
        >
            {`${priority} · ${priorityLabel(priority)}`}
        </span>
    );
}

function TagChip({ tag, compact = false }) {
    return (
        <span
            style={{
                borderRadius: 999,
                background: T.surfaceInset,
                color: T.fg2,
                padding: compact ? '2px 8px' : '2px 9px',
                ...TYPO.label,
                fontWeight: 500,
            }}
        >
            {tag}
        </span>
    );
}

function TabBar({ tabs, active, onChange, label }) {
    return (
        <div
            role="tablist"
            aria-label={label}
            style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 18,
                borderBottom: `1px solid ${T.hairline}`,
            }}
        >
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
                        className="laep-focus"
                        style={{
                            background: 'transparent',
                            border: 'none',
                            borderBottom: `2px solid ${selected ? T.accent : 'transparent'}`,
                            marginBottom: -1,
                            padding: '8px 2px 8px',
                            font: 'inherit',
                            ...TYPO.body,
                            fontWeight: selected ? 600 : 500,
                            color: selected ? T.fg : T.fg2,
                            cursor: 'pointer',
                            transition: 'color 120ms ease-out, border-color 120ms ease-out',
                        }}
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
        <section style={{ minWidth: 0, ...(style || {}) }}>
            {title !== undefined && title !== null && (
                <header
                    style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 8,
                        paddingBottom: 6,
                        marginBottom: 10,
                        borderBottom: `1px solid ${T.border}`,
                    }}
                >
                    <span style={TYPO.sectionTitle}>{title}</span>
                    {count != null && (
                        <span
                            style={{
                                ...TYPO.meta,
                                color: T.fg3,
                                fontVariantNumeric: 'tabular-nums',
                            }}
                        >
                            {count}
                        </span>
                    )}
                    <span style={{ flex: 1 }} />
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
            ? {}
            : variant === 'outline'
              ? {
                    background: 'transparent',
                    border: `1px solid ${T.hairline}`,
                    borderRadius: R.card,
                    padding: 16,
                }
              : {
                    background: T.surface,
                    border: `1px solid ${T.hairline}`,
                    borderRadius: R.card,
                    padding: '16px 18px',
                    boxShadow: 'var(--wb-shadow-card, none)',
                };
    return (
        <div style={{ minWidth: 0, ...shell, ...(style || {}) }}>
            {title && (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 8,
                        marginBottom: 12,
                    }}
                >
                    <span style={TYPO.sectionTitle}>{title}</span>
                    <span style={{ flex: 1 }} />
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
            style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
                gap: 1,
                background: T.hairline,
                border: `1px solid ${T.hairline}`,
                borderRadius: R.card,
                overflow: 'hidden',
                ...(style || {}),
            }}
        >
            {items.map((child, index) =>
                React.isValidElement(child)
                    ? React.cloneElement(child, {
                          key: child.key ?? index,
                          style: {
                              background: T.surface,
                              borderRight: 'none',
                              ...(child.props.style ?? {}),
                          },
                      })
                    : child,
            )}
        </div>
    );
}

function Kpi({ label, value, accent, hint, onClick, style }) {
    const inner = (
        <>
            <div style={{ ...TYPO.label, color: T.fg3 }}>{label}</div>
            <div
                style={{
                    fontSize: 25,
                    lineHeight: 1.2,
                    fontWeight: 700,
                    letterSpacing: -0.5,
                    color: accent || T.fg,
                    fontVariantNumeric: 'tabular-nums',
                    marginTop: 4,
                }}
            >
                {value}
            </div>
            {hint && <div style={{ ...TYPO.meta, color: T.fg3, marginTop: 2 }}>{hint}</div>}
        </>
    );
    const box = {
        textAlign: 'left',
        background: T.surface,
        border: 'none',
        padding: '13px 16px',
        color: T.fg,
        font: 'inherit',
        minWidth: 0,
        cursor: onClick ? 'pointer' : 'default',
        ...(style || {}),
    };
    if (!onClick) return <div style={box}>{inner}</div>;
    return (
        <button type="button" className="laep-focus laep-hover" onClick={onClick} style={box}>
            {inner}
        </button>
    );
}

function Meter({ value, max, color, height = 6, style }) {
    const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0;
    return (
        <div
            style={{
                height,
                borderRadius: R.chip,
                background: T.surfaceInset,
                overflow: 'hidden',
                ...(style || {}),
            }}
        >
            <div
                style={{
                    width: `${ratio * 100}%`,
                    height: '100%',
                    background: color || T.accent,
                    borderRadius: R.chip,
                    transition: 'width 200ms ease-out',
                }}
            />
        </div>
    );
}

function UsageMeter({ usage, compact = false, style }) {
    const { bi, lang } = useLanguage();
    if (!usage || (usage.input_tokens == null && usage.output_tokens == null)) {
        return (
            <span style={{ ...TYPO.meta, color: T.fg3, ...(style || {}) }}>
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
            <span
                style={{
                    ...TYPO.meta,
                    color: T.fg2,
                    fontVariantNumeric: 'tabular-nums',
                    ...(style || {}),
                }}
            >
                {`${fmt(input)} / ${fmt(output)}`}
            </span>
        );
    }
    return (
        <div style={{ minWidth: 0, ...(style || {}) }}>
            <div
                style={{
                    display: 'flex',
                    gap: 10,
                    alignItems: 'baseline',
                    fontSize: 11,
                    color: T.fg3,
                    marginBottom: 4,
                }}
            >
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {`${bi('输入', 'In')} ${fmt(input)}`}
                </span>
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {`${bi('输出', 'Out')} ${fmt(output)}`}
                </span>
                <span style={{ flex: 1 }} />
                <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {`${bi('合计', 'Total')} ${fmt(total)}`}
                </span>
            </div>
            <div
                style={{
                    display: 'flex',
                    height: 6,
                    borderRadius: R.chip,
                    overflow: 'hidden',
                    background: T.surfaceInset,
                }}
            >
                <div
                    style={{
                        width: `${total ? (input / total) * 100 : 0}%`,
                        background: T.accent,
                    }}
                />
                <div
                    style={{
                        width: `${total ? (output / total) * 100 : 0}%`,
                        background: T.violet,
                    }}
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
        <div
            style={{
                display: 'grid',
                gridTemplateColumns: '15px minmax(0, 1fr)',
                gap: 8,
                paddingBottom: 10,
            }}
        >
            <span
                style={{
                    paddingTop: 5,
                    display: 'flex',
                    justifyContent: 'center',
                    position: 'relative',
                    zIndex: 1,
                }}
            >
                <Dot color={event.tone} size={9} />
            </span>
            <div style={{ minWidth: 0 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'baseline' }}>
                    <b style={{ ...TYPO.body, fontWeight: 600 }}>{eventLabel(event.type)}</b>
                    <span style={{ flex: 1 }} />
                    <time
                        style={{
                            ...TYPO.meta,
                            color: T.fg3,
                            whiteSpace: 'nowrap',
                            fontVariantNumeric: 'tabular-nums',
                        }}
                    >
                        {fmtTime(event.at)}
                    </time>
                    <button
                        type="button"
                        className="laep-focus"
                        aria-expanded={open}
                        onClick={() => setOpen(!open)}
                        style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            cursor: 'pointer',
                            font: 'inherit',
                            fontSize: 11,
                            lineHeight: 1.4,
                            color: T.fg3,
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {t('rawEvent')}
                    </button>
                </div>
                <div
                    style={{
                        ...TYPO.meta,
                        color: T.fg2,
                        marginTop: 1,
                        overflowWrap: 'anywhere',
                    }}
                >
                    {eventSummary(event.raw, tasks)}
                </div>
                {open && (
                    <pre
                        style={{
                            ...mono,
                            fontSize: 11,
                            whiteSpace: 'pre-wrap',
                            overflowWrap: 'anywhere',
                            maxHeight: 260,
                            overflow: 'auto',
                            margin: '6px 0 0',
                            padding: 9,
                            borderRadius: R.inner,
                            background: T.surfaceInset,
                            color: T.fg2,
                        }}
                    >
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
        <div style={{ position: 'relative', minWidth: 0, ...(style || {}) }}>
            <div
                aria-hidden="true"
                style={{
                    position: 'absolute',
                    left: 7,
                    top: 10,
                    bottom: 10,
                    width: 1,
                    background: T.border,
                }}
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
        <div
            style={{
                borderTop: `1px solid ${T.hairline}`,
                padding: PAD.rowSub,
                display: 'flex',
                gap: 8,
                alignItems: 'baseline',
                flexWrap: 'wrap',
            }}
        >
            <b style={{ ...TYPO.meta, fontWeight: 600 }}>{auditAction(entry.action)}</b>
            <span style={{ ...TYPO.meta, color: T.fg3, overflowWrap: 'anywhere' }}>
                {`${entry.actor} · ${entry.subject_type}:${entry.subject_id}`}
            </span>
            <span style={{ flex: 1 }} />
            <span style={{ ...TYPO.meta, color: T.fg3, whiteSpace: 'nowrap' }}>
                {relTime(entry.created_at)}
            </span>
            <details style={{ flexBasis: '100%' }}>
                <summary style={{ cursor: 'pointer', ...TYPO.meta, color: T.link }}>
                    {t('rawEvent')}
                </summary>
                <pre
                    style={{
                        ...mono,
                        fontSize: 11,
                        color: T.fg2,
                        whiteSpace: 'pre-wrap',
                        overflowWrap: 'anywhere',
                        margin: '6px 0 0',
                    }}
                >
                    {JSON.stringify(entry.details ?? {}, null, 2)}
                </pre>
            </details>
        </div>
    );
}

// ---------------------------------------------------------------- 其它

function Skeleton({ rows = 3, height = 14, style }) {
    return (
        <div
            aria-hidden="true"
            style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 8,
                padding: '6px 0',
                ...(style || {}),
            }}
        >
            {Array.from({ length: rows }, (_, index) => (
                <div
                    key={index}
                    className="laep-skeleton-bar"
                    style={{
                        height,
                        borderRadius: R.chip,
                        width: `${100 - index * 12}%`,
                    }}
                />
            ))}
        </div>
    );
}

function Evidence({ label, value, open }) {
    return value == null ? null : (
        <details open={open} style={{ minWidth: 0, marginTop: 7 }}>
            <summary style={{ cursor: 'pointer', fontSize: FS.meta, color: T.fg2 }}>
                {label}
            </summary>
            <pre
                tabIndex={0}
                style={{
                    ...mono,
                    fontSize: FS.meta,
                    whiteSpace: 'pre-wrap',
                    overflowWrap: 'anywhere',
                    maxHeight: 360,
                    overflow: 'auto',
                    margin: '8px 0 0',
                    padding: 10,
                    borderRadius: R.inner,
                    background: T.surfaceInset,
                    color: T.fg2,
                }}
            >
                {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
            </pre>
        </details>
    );
}

function EmptyState({ children, action }) {
    return (
        <div style={{ color: T.fg3, fontSize: 12, padding: '18px 0' }}>
            {children}
            {action && <div style={{ marginTop: 8 }}>{action}</div>}
        </div>
    );
}

function Field({ label, children, hint }) {
    return (
        <label
            style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'stretch',
                flex: 1,
                minWidth: 0,
                marginBottom: 9,
            }}
        >
            <div style={{ ...TYPO.label, color: T.fg3, marginBottom: 4 }}>{label}</div>
            {children}
            {hint && <div style={{ ...TYPO.meta, color: T.fg3, marginTop: 4 }}>{hint}</div>}
        </label>
    );
}

function WorkspacePath({ path: wsPath, branch }) {
    const { t } = useLanguage();
    if (!wsPath) return null;
    return (
        <div
            style={{
                borderTop: `1px solid ${T.hairline}`,
                marginTop: 9,
                paddingTop: 8,
            }}
        >
            <div style={{ ...mono, fontSize: FS.hint, color: T.fg3 }}>{wsPath}</div>
            {branch && (
                <div style={{ ...mono, fontSize: FS.hint, color: T.fg2, marginTop: 3 }}>
                    {branch}
                </div>
            )}
            <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 6 }}>
                {t('workspaceNote')}
            </div>
        </div>
    );
}

export {
    LaepStyles,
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
    Field,
    Skeleton,
    WorkspacePath,
};
