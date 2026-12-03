import React from 'react';
import { useLanguage } from './language.jsx';
import { useWorkspace } from './workspace-state.js';
import { Pill, PriorityChip } from './components.jsx';
import { isMockTitle, stripMockPrefix } from './format.js';

function WorkItemRow({ item }) {
    const { bi, relTime, kindLabel } = useLanguage();
    const { openWorkItem } = useWorkspace();
    const mock = isMockTitle(item.title);
    const meta = [
        item.source_ref?.id ? '#' + item.source_ref.id : null,
        kindLabel(item.kind),
        relTime(item.updated_at),
        mock ? bi('模拟', 'Mock') : null,
    ]
        .filter(Boolean)
        .join(' · ');

    return (
        <button
            type="button"
            className="laep-record laep-item-row"
            onClick={() => openWorkItem(item.id)}
        >
            <span className="laep-record-copy">
                <span className="laep-record-title">{stripMockPrefix(item.title)}</span>
                <span className="laep-record-meta">{meta}</span>
            </span>
            <span className="laep-item-status">
                <PriorityChip priority={item.priority} />
                <Pill s={item.status} />
            </span>
            <span className="laep-record-trailing" aria-hidden="true">
                ›
            </span>
        </button>
    );
}

export { WorkItemRow };
