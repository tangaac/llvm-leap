import { useState, useEffect, useRef, useCallback } from 'react';
import { useHost } from './host.jsx';

function useNarrow(panelRef) {
    const [narrow, setNarrow] = useState(true);
    useEffect(() => {
        const panel = panelRef.current;
        if (!panel) return undefined;
        const measure = () => setNarrow(panel.clientWidth < 760);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(panel);
        return () => observer.disconnect();
    }, [panelRef]);
    return narrow;
}

const sessionPath = (row) => `sessions/by-id/${encodeURIComponent(row.id)}`;

const WORKSPACE_RESOURCES = {
    cc: 'command-center',
    workItems: 'work-items?limit=500',
    health: 'health',
    packs: 'packs',
    executors: 'executors',
    verifiers: 'verifiers',
    skills: 'skills',
    subagents: 'subagents',
    actionApprovals: 'action-approvals',
    webhookRules: 'webhooks/rules',
    webhookLogs: 'webhooks/logs',
    wfs: 'workflows',
    roles: 'roles',
    promptFiles: 'prompts',
    laepTemplate: 'prompts/laep',
    schedules: 'schedules',
    automations: 'automations',
    automationRuns: 'automation-runs',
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
    deliveries: 'deliveries',
};

// 每页只声明自身需要的资源，避免轮询拉取无关历史和外部集成数据。
const PAGE_RESOURCES = {
    dash: ['cc', 'health', 'waitingQueue', 'deliveries', 'actionApprovals'],
    issues: ['workItems', 'roles'],
    runs: ['cc', 'workItems', 'runs'],
    review: ['cc', 'workItems'],
    workflows: ['wfs', 'roles', 'promptFiles', 'laepTemplate', 'sessions', 'skills'],
    automations: ['automations', 'automationRuns'],
    schedules: ['schedules', 'wfs', 'dshSchedules', 'scheduleRuns'],
    sessions: ['sessions', 'roles'],
    knowledge: ['knowledgeEntries'],
    analytics: ['analytics'],
    logs: ['cc', 'auditRows', 'eventRows', 'subagents', 'actionApprovals'],
    settings: ['cc', 'gitlabConfig', 'automation', 'webhookRules', 'webhookLogs'],
};

const CATALOG_RESOURCES = new Set(['wfs', 'packs', 'executors', 'verifiers', 'roles', 'promptFiles', 'laepTemplate', 'skills']);
const CATALOG_TTL = 120_000;

function useWorkspaceData(view) {
    const { api, directoryBase } = useHost();
    const [data, setData] = useState({});
    const [failuresByView, setFailuresByView] = useState({});
    const [refreshing, setRefreshing] = useState(true);
    const request = useRef(null);
    const catalogFetchedAt = useRef(new Map());
    const viewRef = useRef(view);
    viewRef.current = view;

    const refresh = useCallback(
        ({ afterWrite = false, routeChanged = false, background = false } = {}) => {
            if (request.current && !afterWrite && !routeChanged) return request.current.promise;
            request.current?.abort();
            const controller = new AbortController();
            request.current = controller;
            if (!background) setRefreshing(true);

            controller.promise = (async () => {
                // 全局顶部 Domain Pack 切换器与「新建工单」弹窗在任意页面都可打开，始终保留核心目录。
                const activeView = viewRef.current;
                const keys = new Set([
                    ...(PAGE_RESOURCES[activeView] ?? PAGE_RESOURCES.dash),
                    'wfs',
                    'packs',
                    'executors',
                    'verifiers',
                ]);
                const now = Date.now();
                const resources = [...keys]
                    .filter((key) => afterWrite || !CATALOG_RESOURCES.has(key)
                        || now - (catalogFetchedAt.current.get(key) ?? 0) >= CATALOG_TTL)
                    .map((key) => [key, WORKSPACE_RESOURCES[key]]);
                const results = await Promise.allSettled(
                    resources.map(([, path]) => api(path, { signal: controller.signal })),
                );
                if (controller.signal.aborted) return;
                const updated = {};
                const errors = [];
                results.forEach((result, index) => {
                    const [key, path] = resources[index];
                    if (result.status === 'fulfilled') {
                        updated[key] = result.value;
                        if (CATALOG_RESOURCES.has(key)) catalogFetchedAt.current.set(key, now);
                    }
                    else {
                        errors.push(path + ' — ' + String(result.reason?.message ?? result.reason));
                    }
                });
                setData((previous) => ({ ...previous, ...updated }));
                setFailuresByView((previous) => ({ ...previous, [activeView]: errors }));
                if (request.current === controller) {
                    setRefreshing(false);
                    request.current = null;
                }
            })();
            return controller.promise;
        },
        [api],
    );

    // 挂载期维持单一 SSE 与 20s 轮询连接，切页不销毁重连。
    useEffect(() => {
        let queued;
        const refreshVisible = () => {
            if (document.visibilityState !== 'hidden') refresh({ background: true });
        };
        const onEvent = () => {
            if (document.visibilityState === 'hidden' || queued != null) return;
            queued = setTimeout(() => {
                queued = null;
                refreshVisible();
            }, 650);
        };
        const timer = setInterval(refreshVisible, 20000);
        document.addEventListener('visibilitychange', refreshVisible);
        let stream;
        try {
            stream = new EventSource(new URL('laep/api/events/stream', directoryBase()));
            stream.addEventListener('domain', onEvent);
        } catch {
            /* 不支持 EventSource 时仅依赖轮询。 */
        }
        return () => {
            clearInterval(timer);
            clearTimeout(queued);
            document.removeEventListener('visibilitychange', refreshVisible);
            stream?.close();
            request.current?.abort();
            request.current = null;
        };
    }, [directoryBase, refresh]);

    // 首次挂载及切换视图时拉取新页面的声明资源。
    useEffect(() => {
        refresh({ routeChanged: true });
    }, [view, refresh]);

    const setAutomation = useCallback(
        (automation) => setData((previous) => ({ ...previous, automation })),
        [],
    );

    const failures = failuresByView[view] ?? [];
    const loadingView = failuresByView[view] === undefined;
    return { data, failures, loadingView, refresh, refreshing, setAutomation };
}

// 通用按键缓存的可取消详情加载器（runs / patchsets 复用）。
function useAbortableCache(pathFor, onError) {
    const { api } = useHost();
    const [items, setItems] = useState({});
    const itemsRef = useRef(items);
    itemsRef.current = items;
    const inflight = useRef(new Map());

    const abort = useCallback((id) => {
        inflight.current.get(id)?.abort();
        inflight.current.delete(id);
    }, []);

    const abortAll = useCallback(() => {
        for (const controller of inflight.current.values()) controller.abort();
        inflight.current.clear();
    }, []);

    useEffect(() => abortAll, [abortAll]);

    const load = useCallback(
        async (id, { force = false, silent = false } = {}) => {
            if (!id) return null;
            if (!force && (itemsRef.current[id] || inflight.current.has(id))) {
                return itemsRef.current[id] ?? null;
            }
            if (force) abort(id);
            const controller = new AbortController();
            inflight.current.set(id, controller);
            try {
                const detail = await api(pathFor(id), { signal: controller.signal });
                if (controller.signal.aborted) return null;
                setItems((prev) => {
                    const { [id]: previous, ...rest } = prev;
                    return Object.fromEntries([...Object.entries(rest).slice(-23), [id, detail]]);
                });
                return detail;
            } catch (error) {
                if (!controller.signal.aborted && !silent && onError) onError(error);
                return null;
            } finally {
                if (inflight.current.get(id) === controller) inflight.current.delete(id);
            }
        },
        [api, pathFor, abort, onError],
    );

    return { items, load, abort, abortAll };
}

// 通用单实例可取消加载器（issueDetail / sessionDetail 复用）。
function useAbortableValue(onError) {
    const { api } = useHost();
    const [value, setValue] = useState(null);
    const active = useRef(null);

    const abort = useCallback(() => {
        active.current?.abort();
        active.current = null;
    }, []);

    useEffect(() => abort, [abort]);

    const load = useCallback(
        async (path, { reset = false, errorPrefix } = {}) => {
            abort();
            const controller = new AbortController();
            active.current = controller;
            if (reset) setValue(null);
            try {
                const result = await api(path, { signal: controller.signal });
                if (controller.signal.aborted) return null;
                setValue(result);
                return result;
            } catch (error) {
                if (!controller.signal.aborted && onError) {
                    const msg = String(error.message ?? error);
                    onError(errorPrefix ? errorPrefix + msg : msg);
                }
                return null;
            } finally {
                if (active.current === controller) active.current = null;
            }
        },
        [api, abort, onError],
    );

    return { value, setValue, load, abort };
}

export { useNarrow, sessionPath, useWorkspaceData, useAbortableCache, useAbortableValue };
