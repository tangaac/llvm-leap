import React from 'react';
import { App } from './app.jsx';
import { HostProvider } from './host.jsx';
import { PrimButton } from './components.jsx';

const PANEL_ID = 'llvm-laep';
const ENTRY_SLOT = 'conversation.header.leading';
const inject = ['slots', 'layout'];

function apply(ctx) {
    ctx.effect(() => {
        ctx.slots.inject('main', () =>
            ctx.slots.register(
                { name: 'main', key: PANEL_ID },
                () => <App ctx={ctx} onBack={() => ctx.layout.selectPanel(null)} />,
            ),
        );
        ctx.slots.inject(ENTRY_SLOT, () =>
            ctx.slots.register({ name: ENTRY_SLOT }, () => (
                <HostProvider ctx={ctx}>
                    <PrimButton onClick={() => ctx.layout.selectPanel(PANEL_ID)}>LAEP</PrimButton>
                </HostProvider>
            )),
        );
    }, 'llvm-laep: main panel');
}

export { inject, apply };
