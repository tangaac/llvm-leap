import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

const DiffViewerContext = createContext(null);

const diffStyles = `
    .laep-diff { background: #0b1017; color: #e8eef6; font: 13px/1.55 system-ui; }
    .laep-diff header { position: sticky; top: 0; background: #101a26; padding: 12px 18px; border-bottom: 1px solid #263649; font-weight: 650; }
    .laep-diff main { display: grid; grid-template-columns: minmax(110px, 250px) minmax(0, 1fr); min-height: calc(100vh - 48px); }
    .laep-diff aside { position: sticky; top: 48px; align-self: start; height: calc(100vh - 76px); padding: 14px; border-right: 1px solid #263649; overflow: auto; }
    .laep-diff aside a { display: block; color: #9abce6; padding: 6px 4px; font: 11px ui-monospace; text-decoration: none; overflow-wrap: anywhere; }
    .laep-diff section { padding: 12px 18px; min-width: 0; }
    .laep-diff article { margin: 0 0 18px; border: 1px solid #263649; border-radius: 8px; overflow: hidden; scroll-margin-top: 48px; }
    .laep-diff h3 { font: 12px ui-monospace; margin: 0; padding: 9px 12px; background: #162231; border-bottom: 1px solid #263649; }
    .laep-diff pre { margin: 0; padding: 10px 0; overflow: auto; font: 12px/1.6 ui-monospace; }
    .laep-diff pre span { display: block; padding: 0 12px; white-space: pre; }
    .laep-diff .add { background: #123324; color: #9be2bd; }
    .laep-diff .del { background: #3b2026; color: #ffb1b7; }
    .laep-diff .hunk { color: #8db9f1; background: #172b43; }
    .laep-diff .meta { color: #91a3b8; }
`;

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

function lineClass(line) {
    if (line.startsWith('@@')) return 'hunk';
    if (/^(diff --git|index |---|\+\+\+)/.test(line)) return 'meta';
    if (line.startsWith('+')) return 'add';
    if (line.startsWith('-')) return 'del';
    return undefined;
}

function DiffViewer({ diff, id, title, onClose }) {
    const { lang } = useLanguage();
    const files = diffFiles(diff, lang === 'zh' ? 'Diff 元信息' : 'Diff metadata');

    return (
        <div className="laep-diff">
            <style>
                {onClose ? diffStyles : 'body { margin: 0; background: #0b1017; }' + diffStyles}
            </style>
            <header>
                {title}
                {onClose && (
                    <button type="button" onClick={onClose} style={{ float: 'right' }}>
                        {lang === 'zh' ? '关闭' : 'Close'}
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
                    {files.map(({ name, lines }, index) => (
                        <article key={index} id={`${id}-${index}`}>
                            <h3>{name}</h3>
                            <pre>
                                {lines.map((line, lineNumber) => (
                                    <span key={lineNumber} className={lineClass(line)}>
                                        {line || ' '}
                                    </span>
                                ))}
                            </pre>
                        </article>
                    ))}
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

    function open(diff, title) {
        const id = `laep-diff-${sequence.current++}`;
        const popup = createPortal ? window.open('', '_blank') : null;
        if (!popup) {
            setInline({ id, diff, title });
            return;
        }

        popup.document.title = title;
        popup.opener = null;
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
                    style={{ position: 'fixed', inset: '5%', zIndex: 60, overflow: 'auto' }}
                >
                    <DiffViewer {...inline} onClose={() => setInline(null)} />
                </div>
            )}
        </DiffViewerContext.Provider>
    );
}

export function useDiffViewer() {
    return useContext(DiffViewerContext);
}
