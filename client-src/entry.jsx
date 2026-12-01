import React from 'react';
import { App } from './app.jsx';

// ---------------------------------------------------------------- entry

// Mount as a global main-area panel of the host shell (the same seam the
// host's own 自动化任务/schedule page uses): one icon row in the left rail
// (order 11 = directly under the schedule panel) + a "main" slot entry keyed
// by the panel id. ctx.layout.selectPanel(id) swaps the center column to us.
const PANEL_ID = 'llvm-laep';
const inject = ['slots'];

function LaepRailIcon(props) {
    const size = props?.size ?? 18;
    // Platform glyph: stacked boards (work items / runs / patchsets).
    return (
        <svg
            viewBox="0 0 20 20"
            width={size}
            height={size}
            aria-hidden={true}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {[
                <rect key={1} x={2.5} y={2.5} width={15} height={5} rx={1.2} />,
                <rect key={2} x={2.5} y={11.5} width={9.5} height={5} rx={1.2} />,
                <path key={3} d="M14.8 12.6v3.2M13.2 14.2h3.2" />,
            ]}
        </svg>
    );
}

function apply(ctx) {
    ctx.effect(() => {
        try {
            ctx.slots.inject('sidebar.panellist', () =>
                ctx.slots.register(
                    {
                        name: 'sidebar.panellist',
                        id: PANEL_ID,
                        order: 11, // schedule (自动化任务) is 10 → we sit right below it
                        label: 'LAEP 平台',
                    },
                    LaepRailIcon,
                ),
            );
            ctx.slots.inject('main', () =>
                ctx.slots.register(
                    {
                        name: 'main',
                        key: PANEL_ID,
                    },
                    () => <App ctx={ctx} />,
                ),
            );
        } catch (err) {
            console.warn('llvm-issue-workflow: LAEP panel registration failed:', err);
        }
    }, 'llvm-laep: main panel');
}

export { inject, apply };
