import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

const DiffViewerContext = createContext(null);

// 宿主主题变量定义在 body 上，弹窗是独立文档，拿不到这些变量；
// 打开弹窗时把解析后的取值复制过去，diff 才能跟着宿主深浅主题走。
const DIFF_THEME_TOKENS = [
    '--dsw-alias-bg-base',
    '--dsw-alias-bg-layer-1',
    '--dsw-alias-bg-layer-2',
    '--dsw-alias-bg-module-platform',
    '--dsw-alias-border-l1',
    '--dsw-alias-border-l2',
    '--dsw-alias-label-primary',
    '--dsw-alias-label-secondary',
    '--dsw-alias-label-tertiary',
    '--dsw-alias-link',
    '--dsw-alias-code-diff-added',
    '--dsw-alias-code-diff-deleted',
    '--dsw-alias-file-diff-added-bg',
    '--dsw-alias-file-diff-added-gutter',
    '--dsw-alias-file-diff-added-marker',
    '--dsw-alias-file-diff-deleted-bg',
    '--dsw-alias-file-diff-deleted-gutter',
    '--dsw-alias-file-diff-deleted-marker',
];

function copyThemeTo(target) {
    if (!target?.document?.body) return;
    const source = getComputedStyle(document.body);
    const root = target.document.documentElement;
    for (const token of DIFF_THEME_TOKENS) {
        const value = source.getPropertyValue(token).trim();
        if (value) root.style.setProperty(token, value);
    }
    const dark = document.body.getAttribute('data-ds-dark-theme');
    if (dark != null) target.document.body.setAttribute('data-ds-dark-theme', dark);
    else target.document.body.removeAttribute('data-ds-dark-theme');
}

const diffStyles = `
    .laep-diff {
        background: var(--dsw-alias-bg-base, #0b1017);
        color: var(--dsw-alias-label-primary, #e8eef6);
        font: 13px/1.55 system-ui;
    }
    .laep-diff header {
        position: sticky; top: 0; z-index: 1;
        display: flex; gap: 12px; align-items: center; justify-content: space-between;
        background: var(--dsw-alias-bg-layer-2, #101a26);
        padding: 10px 16px;
        border-bottom: 1px solid var(--dsw-alias-border-l2, #263649);
        font-weight: 600;
    }
    .laep-diff header button {
        background: transparent;
        border: 1px solid var(--dsw-alias-border-l2, #263649);
        border-radius: 6px;
        color: var(--dsw-alias-label-primary, #e8eef6);
        font: inherit; font-size: 12px;
        padding: 3px 10px; cursor: pointer;
    }
    .laep-diff main {
        display: grid;
        grid-template-columns: minmax(110px, 250px) minmax(0, 1fr);
        min-height: calc(100vh - 44px);
    }
    .laep-diff aside {
        position: sticky; top: 44px; align-self: start;
        height: calc(100vh - 72px);
        padding: 12px 14px;
        border-right: 1px solid var(--dsw-alias-border-l2, #263649);
        overflow: auto;
    }
    .laep-diff aside a {
        display: block; color: var(--dsw-alias-link, #9abce6);
        padding: 5px 4px; font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; text-decoration: none; overflow-wrap: anywhere;
    }
    .laep-diff aside a:hover { text-decoration: underline; }
    .laep-diff section { padding: 12px 16px; min-width: 0; }
    .laep-diff article {
        margin: 0 0 16px;
        border: 1px solid var(--dsw-alias-border-l2, #263649);
        border-radius: 8px; overflow: hidden;
        scroll-margin-top: 44px;
    }
    .laep-diff h3 {
        font: 12px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; margin: 0; padding: 8px 12px;
        background: var(--dsw-alias-bg-module-platform, #162231);
        border-bottom: 1px solid var(--dsw-alias-border-l2, #263649);
        display: flex; gap: 10px; align-items: baseline;
    }
    .laep-diff h3 .stat { color: var(--dsw-alias-label-tertiary, #91a3b8); font-weight: 400; }
    .laep-diff .code { overflow: auto; font: 12px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace; }
    .laep-diff .row {
        display: grid;
        grid-template-columns: 46px 46px 16px minmax(0, 1fr);
        min-width: max-content;
    }
    .laep-diff .row > span { padding: 0 4px; white-space: pre; }
    .laep-diff .no {
        text-align: right;
        color: var(--dsw-alias-label-tertiary, #91a3b8);
        user-select: none;
    }
    .laep-diff .marker { text-align: center; user-select: none; }
    .laep-diff .row.full { grid-template-columns: minmax(0, 1fr); }
    .laep-diff .add { background: var(--dsw-alias-file-diff-added-bg, #123324); }
    .laep-diff .add .marker, .laep-diff .add .no {
        color: var(--dsw-alias-file-diff-added-marker, #9be2bd);
    }
    .laep-diff .del { background: var(--dsw-alias-file-diff-deleted-bg, #3b2026); }
    .laep-diff .del .marker, .laep-diff .del .no {
        color: var(--dsw-alias-file-diff-deleted-marker, #ffb1b7);
    }
    .laep-diff .hunk {
        color: var(--dsw-alias-link, #8db9f1);
        background: var(--dsw-alias-bg-layer-1, #101a26);
        border-block: 1px solid var(--dsw-alias-border-l2, #263649);
    }
    .laep-diff .meta { color: var(--dsw-alias-label-tertiary, #91a3b8); }
`;

const META_LINE =
    /^(diff --git |index |--- |\+\+\+ |new file mode |deleted file mode |similarity index |rename |old mode |new mode )/;
const HUNK_LINE = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/;

// 把 unified diff 拆成带行号的行，行号来自 @@ hunk 头。
function annotate(lines) {
    let oldNo = 0;
    let newNo = 0;
    return lines.map((line) => {
        if (HUNK_LINE.test(line)) {
            const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
            oldNo = Number(hunk?.[1] ?? 0);
            newNo = Number(hunk?.[2] ?? 0);
            return { line, kind: 'hunk' };
        }
        if (META_LINE.test(line) || line.startsWith('\\')) return { line, kind: 'meta' };
        if (line.startsWith('+')) return { line, kind: 'add', old: '', next: newNo++ };
        if (line.startsWith('-')) return { line, kind: 'del', old: oldNo++, next: '' };
        return { line, kind: 'ctx', old: oldNo++, next: newNo++ };
    });
}

function diffFiles(diff, metadataLabel) {
    const files = [];
    let current;
    for (const line of String(diff ?? '').split('\n')) {
        const match = /^diff --git a\/(.+) b\/(.+)$/.exec(line);
        if (match || !current) {
            current = { name: match?.[2] ?? metadataLabel, lines: [] };
            files.push(current);
        }
        current.lines.push(line);
    }
    return files;
}

function DiffViewer({ diff, id, title, onClose }) {
    const { bi } = useLanguage();
    const files = diffFiles(diff, bi('Diff 元信息', 'Diff metadata'));

    return (
        <div className="laep-diff">
            <style>
                {onClose
                    ? diffStyles
                    : 'body { margin: 0; background: var(--dsw-alias-bg-base, #0b1017); }' +
                      diffStyles}
            </style>
            <header>
                <span>{title}</span>
                {onClose && (
                    <button type="button" onClick={onClose}>
                        {bi('关闭', 'Close')}
                    </button>
                )}
            </header>
            <main>
                <aside>
                    {files.map(({ name }, index) => (
                        <a key={index} href={`#${id}-${index}`}>
                            {name}
                        </a>
                    ))}
                </aside>
                <section>
                    {files.map(({ name, lines }, index) => {
                        const rows = annotate(lines);
                        const added = rows.filter((row) => row.kind === 'add').length;
                        const removed = rows.filter((row) => row.kind === 'del').length;
                        return (
                            <article key={index} id={`${id}-${index}`}>
                                <h3>
                                    <span>{name}</span>
                                    <span className="stat">{`+${added} −${removed}`}</span>
                                </h3>
                                <div className="code">
                                    {rows.map((row, rowIndex) => {
                                        if (row.kind === 'hunk' || row.kind === 'meta') {
                                            return (
                                                <div
                                                    key={rowIndex}
                                                    className={`row full ${row.kind}`}
                                                >
                                                    <span>{row.line || ' '}</span>
                                                </div>
                                            );
                                        }
                                        return (
                                            <div key={rowIndex} className={`row ${row.kind}`}>
                                                <span className="no">{row.old}</span>
                                                <span className="no">{row.next}</span>
                                                <span className="marker">
                                                    {row.kind === 'add'
                                                        ? '+'
                                                        : row.kind === 'del'
                                                          ? '−'
                                                          : ''}
                                                </span>
                                                <span>{row.line || ' '}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </article>
                        );
                    })}
                </section>
            </main>
        </div>
    );
}

export function DiffViewerProvider({ children }) {
    const { createPortal } = useHost();
    const [popups, setPopups] = useState([]);
    const [inline, setInline] = useState(null);
    const windows = useRef(new Map());
    const sequence = useRef(0);

    useEffect(() => {
        const opened = windows.current;
        return () => {
            for (const [popup, onClose] of opened) {
                popup.removeEventListener('pagehide', onClose);
                popup.close();
            }
            opened.clear();
        };
    }, []);

    // 宿主切换深浅主题时，把新令牌同步到已打开的独立 Diff 弹窗。
    useEffect(() => {
        if (!popups.length) return;
        const observer = new MutationObserver(() => {
            for (const [popup] of windows.current) {
                if (!popup.closed) copyThemeTo(popup);
            }
        });
        observer.observe(document.body, {
            attributes: true,
            attributeFilter: ['data-ds-dark-theme', 'class', 'style'],
        });
        return () => observer.disconnect();
    }, [popups.length]);

    // 内嵌兜底弹层支持 Esc 关闭。
    useEffect(() => {
        if (!inline) return;
        const onKey = (event) => {
            if (event.key === 'Escape') setInline(null);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [inline]);

    function open(diff, title) {
        const id = `laep-diff-${sequence.current++}`;
        const popup = createPortal ? window.open('', '_blank') : null;
        if (!popup) {
            setInline({ id, diff, title });
            return;
        }

        popup.document.title = title;
        popup.opener = null;
        copyThemeTo(popup);
        const close = () => {
            windows.current.delete(popup);
            setPopups((previous) => previous.filter((item) => item.id !== id));
        };
        windows.current.set(popup, close);
        popup.addEventListener('pagehide', close, { once: true });
        setPopups((previous) => [...previous, { id, diff, title, target: popup.document.body }]);
        popup.focus();
    }

    return (
        <DiffViewerContext.Provider value={open}>
            {children}
            {popups.map(({ target, ...viewer }) =>
                createPortal(<DiffViewer {...viewer} />, target, viewer.id),
            )}
            {inline && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={inline.title}
                    onClick={(event) => {
                        if (event.target === event.currentTarget) setInline(null);
                    }}
                    style={{
                        position: 'fixed',
                        inset: 0,
                        zIndex: 60,
                        background: 'rgba(8, 12, 20, .5)',
                        overflow: 'auto',
                        padding: '4vh 4vw',
                    }}
                >
                    <div
                        style={{
                            borderRadius: 10,
                            overflow: 'hidden',
                            boxShadow: '0 24px 64px rgba(0, 0, 0, .35)',
                        }}
                    >
                        <DiffViewer {...inline} onClose={() => setInline(null)} />
                    </div>
                </div>
            )}
        </DiffViewerContext.Provider>
    );
}

export function useDiffViewer() {
    return useContext(DiffViewerContext);
}
