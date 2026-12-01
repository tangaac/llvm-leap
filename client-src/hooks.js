import { useState, useEffect, useRef, useCallback } from 'react';
import { useHost } from './host.jsx';

function useNarrow(panelRef) {
    const [narrow, setNarrow] = useState(true);
    useEffect(() => {
        const panel = panelRef.current;
        const measure = () => setNarrow(panel.clientWidth < 760);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(panel);
        return () => observer.disconnect();
    }, [panelRef]);
    return narrow;
}

const sessionPath = (row) =>
    row.source === 'pipeline'
        ? `sessions/${row.number}/${encodeURIComponent(row.id)}`
        : `sessions/by-id/${encodeURIComponent(row.id)}`;

const WORKSPACE_RESOURCES = {
    cc: 'command-center',
    wfs: 'workflows',
    roles: 'roles',
    promptFiles: 'prompts',
    laepTemplate: 'prompts/laep',
    schedules: 'schedules',
    gitlabConfig: 'integrations/gitlab',
    sessions: 'sessions',
    dshSchedules: 'integrations/dsh-schedules',
    analytics: 'analytics',
    runs: 'runs?limit=200',
    auditRows: 'audit?limit=100',
    eventRows: 'events?limit=100',
    scheduleRuns: 'schedule-runs',
    knowledgeEntries: 'knowledge?status=all',
    automation: 'automation',
    waitingQueue: 'runs?status=waiting_human&limit=5',
};

// Each page declares the data it owns. Polling only the active page keeps
// unrelated integrations and long histories out of every refresh cycle.
const PAGE_RESOURCES = {
    dash: ['cc', 'waitingQueue'],
    issues: ['cc', 'sessions'],
    runs: ['cc', 'runs', 'sessions'],
    review: ['cc'],
    workflows: ['wfs'],
    team: ['wfs', 'roles', 'promptFiles', 'laepTemplate', 'sessions'],
    schedules: ['schedules', 'wfs', 'dshSchedules', 'scheduleRuns'],
    sessions: ['sessions'],
    knowledge: ['knowledgeEntries'],
    analytics: ['analytics'],
    logs: ['cc', 'auditRows', 'eventRows'],
    settings: ['cc', 'gitlabConfig', 'automation'],
};

function useWorkspaceData(view) {
    const { api, directoryBase } = useHost();
    const [data, setData] = useState({});
    const [failures, setFailures] = useState([]);
    const [refreshing, setRefreshing] = useState(true);
    const request = useRef(null);

    const refresh = useCallback(
        ({ afterWrite = false } = {}) => {
            if (request.current && !afterWrite) return request.current.promise;
            request.current?.abort();
            const controller = new AbortController();
            request.current = controller;
            setRefreshing(true);

            controller.promise = (async () => {
                // The global creation form can be opened from any page.
                const keys = new Set([...(PAGE_RESOURCES[view] ?? PAGE_RESOURCES.dash), 'wfs']);
                const resources = [...keys].map((key) => [key, WORKSPACE_RESOURCES[key]]);
                const results = await Promise.allSettled(
                    resources.map(([, path]) => api(path, { signal: controller.signal })),
                );
                if (controller.signal.aborted) return;
                const updated = {};
                const errors = [];
                results.forEach((result, index) => {
                    const [key, path] = resources[index];
                    if (result.status === 'fulfilled') updated[key] = result.value;
                    else {
                        errors.push(path + ' — ' + String(result.reason?.message ?? result.reason));
                    }
                });
                setData((previous) => ({ ...previous, ...updated }));
                setFailures(errors);
                if (request.current === controller) {
                    setRefreshing(false);
                    request.current = null;
                }
            })();
            return controller.promise;
        },
        [api, view],
    );

    useEffect(() => {
        refresh();
        const timer = setInterval(refresh, 20000);
        let stream;
        try {
            stream = new EventSource(new URL('laep/api/events/stream', directoryBase()));
            stream.addEventListener('domain', refresh);
        } catch {
            /* Polling also works on hosts without event streaming. */
        }
        return () => {
            clearInterval(timer);
            stream?.close();
            request.current?.abort();
            request.current = null;
        };
    }, [directoryBase, refresh]);

    const setAutomation = (automation) => setData((previous) => ({ ...previous, automation }));

    return { data, failures, refresh, refreshing, setAutomation };
}

export { useNarrow, sessionPath, useWorkspaceData };
