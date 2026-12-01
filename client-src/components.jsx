import React from 'react';
import { inputStyle, btnBase, STATUS, T, R, FS, mono } from './styles.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

function PrimInput(props) {
    const { primitives } = useHost();
    const style = { ...inputStyle, ...(props.style ?? {}) };
    return primitives?.Input ? (
        <primitives.Input {...props} style={style} />
    ) : (
        <input className="__laep-in" {...props} style={style} />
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
    const { text } = useLanguage();
    if (primitives?.Button)
        return (
            <primitives.Button
                {...attributes}
                variant={variant}
                size="sm"
                type={type}
                disabled={disabled || !!busy}
                onClick={onClick}
                title={title}
                style={style}
            >
                {text(busy ? '…' : children)}
            </primitives.Button>
        );
    return (
        <button
            {...attributes}
            type={type}
            onClick={onClick}
            disabled={disabled || !!busy}
            title={title}
            style={{ ...btnBase(variant), ...(style || {}) }}
        >
            {text(busy ? '…' : children)}
        </button>
    );
}

function Pill({ s, color }) {
    const { statusLabel, text } = useLanguage();
    const [rawLabel, c] = STATUS[s] ?? [s, T.fg2];
    const label = statusLabel(s) !== s ? statusLabel(s) : rawLabel;
    return (
        <span
            style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11,
                padding: '1px 8px',
                borderRadius: 10,
                background: T.layer1,
                border: `1px solid ${T.borderSoft}`,
                color: color || c,
                whiteSpace: 'nowrap',
            }}
        >
            <Dot color={color || c} size={6} />
            {text(label)}
        </span>
    );
}
function Dot({ color, size = 7 }) {
    return (
        <span
            style={{
                width: size,
                height: size,
                borderRadius: '50%',
                background: color,
                flex: '0 0 auto',
            }}
        />
    );
}

function Card({ title, extra, children, style }) {
    const { text } = useLanguage();
    return (
        <div
            style={{
                background: T.layer1,
                border: `1px solid ${T.borderSoft}`,
                borderRadius: R.card,
                padding: 14,
                ...(style || {}),
            }}
        >
            {title && (
                <div
                    style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        marginBottom: 10,
                    }}
                >
                    <span style={{ fontSize: 12, fontWeight: 600, color: T.fg2 }}>
                        {Array.isArray(title) ? title.map(text) : text(title)}
                    </span>
                    {text(extra)}
                </div>
            )}
            {text(children)}
        </div>
    );
}

function Evidence({ label, value, open }) {
    const { text } = useLanguage();
    return value == null ? null : (
        <details open={open} style={{ minWidth: 0, marginTop: 7 }}>
            <summary style={{ cursor: 'pointer', fontSize: FS.meta, color: T.fg2 }}>
                {text(label)}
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
                    background: T.layer1,
                }}
            >
                {text(typeof value === 'string' ? value : JSON.stringify(value, null, 2))}
            </pre>
        </details>
    );
}

function StatCard({ label, value, accent }) {
    const { text } = useLanguage();
    return (
        <div
            style={{
                position: 'relative',
                overflow: 'hidden',
                background: T.layer1,
                border: `1px solid ${T.borderSoft}`,
                borderRadius: R.card,
                padding: '11px 13px',
                minWidth: 0,
            }}
        >
            <div
                style={{
                    position: 'absolute',
                    left: 0,
                    top: 0,
                    bottom: 0,
                    width: 3,
                    background: accent || T.fg3,
                    opacity: 0.9,
                }}
            />
            <div style={{ fontSize: FS.meta, color: T.fg3, letterSpacing: 0.2 }}>{text(label)}</div>
            <div
                style={{
                    fontSize: 25,
                    lineHeight: 1.15,
                    fontWeight: 700,
                    letterSpacing: -0.5,
                    color: accent || T.fg,
                    fontVariantNumeric: 'tabular-nums',
                    marginTop: 6,
                }}
            >
                {text(value)}
            </div>
        </div>
    );
}
// 统一空态（原先 inline div / className:"empty" / 缺失 三种写法并存）
function EmptyState({ children, action }) {
    const { text } = useLanguage();
    return (
        <div style={{ color: T.fg3, fontSize: 12, padding: '18px 0' }}>
            {text(children)}
            {action && <div style={{ marginTop: 8 }}>{text(action)}</div>}
        </div>
    );
}

// ---------------------------------------------------------------- workspace data

function Field({ label, children, hint }) {
    const { text } = useLanguage();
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
            <div style={{ fontSize: 11, color: T.fg3, marginBottom: 4 }}>{text(label)}</div>
            {text(children)}
            {hint && (
                <div style={{ fontSize: FS.hint, color: T.fg3, marginTop: 4 }}>{text(hint)}</div>
            )}
        </label>
    );
}

export { PrimInput, PrimButton, Pill, Dot, Card, Evidence, StatCard, EmptyState, Field };
