import React from 'react';
import { PrimButton } from './components.jsx';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';

export function StageReport({ report, summary = true }) {
    const { lang } = useLanguage();
    if (!report) return null;
    const title = (heading) => typeof heading === 'string' ? heading : heading?.[lang] ?? heading?.zh;
    return <div className="laep-stage-report">
        {summary && report.summary && <p>{report.summary}</p>}
        {report.sections.map((section, index) => (
            <section key={index}>
                <h4>{title(section.title)}</h4>
                <ul>{section.rows.map((row, rowIndex) => (
                    <li key={rowIndex}>
                        {row.heading && <strong>{title(row.heading)} · </strong>}{row.value}
                        {row.details?.length > 0 && <ul>{row.details.map((detail, i) =>
                            <li key={i}><strong>{title(detail.title)} · </strong>{detail.value}</li>)}</ul>}
                    </li>
                ))}</ul>
            </section>
        ))}
    </div>;
}

export function MarkdownReport({ title, body, children }) {
    const { bi } = useLanguage();
    const { say } = useWorkspace();
    if (!body) return null;
    return <details className="laep-disclosure">
        <summary>{title}</summary>
        {children}
        <PrimButton variant="text" onClick={async () => {
            try {
                await navigator.clipboard.writeText(body);
                say(bi('已复制 Markdown', 'Markdown copied'));
            } catch {
                say(bi('剪贴板不可用，请选中文本复制。', 'Clipboard is unavailable. Select the text to copy it.'));
            }
        }}>{bi('复制 Markdown', 'Copy Markdown')}</PrimButton>
        <pre className="laep-report-markdown">{body}</pre>
    </details>;
}
