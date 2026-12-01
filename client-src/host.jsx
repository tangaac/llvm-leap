import React, { createContext, useContext, useMemo } from 'react';
import { createLaepHostApi } from './modules/host-api.js';

const HostContext = createContext(null);

function loadPrimitives() {
    try {
        return require('@deepseek-ai/dsh-client-ui-primitives');
    } catch {
        return null;
    }
}

function loadPortal() {
    try {
        return require('react-dom').createPortal ?? null;
    } catch {
        return null;
    }
}

export function HostProvider({ ctx, children }) {
    const host = useMemo(
        () => ({
            ...createLaepHostApi(),
            primitives: loadPrimitives(),
            createPortal: loadPortal(),
            betterSidebarService() {
                try {
                    return ctx?.get?.('betterSidebar') ?? null;
                } catch {
                    return null;
                }
            },
        }),
        [ctx],
    );

    return <HostContext.Provider value={host}>{children}</HostContext.Provider>;
}

export function useHost() {
    return useContext(HostContext);
}
