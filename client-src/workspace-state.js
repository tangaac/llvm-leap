import React, {
    useRef,
    useState,
    useEffect,
    useCallback,
    useMemo,
    createContext,
    useContext,
} from 'react';
import {
    useNarrow,
    useWorkspaceData,
    useAbortableCache,
    useAbortableValue,
    sessionPath,
} from './hooks.js';
import { useLanguage } from './language.jsx';

const WorkspaceContext = createContext(null);

const runPath = (id) => `runs/${id}`;
const patchPath = (id) => `patchsets/${id}`;

function WorkspaceProvider({ children }) {
    const { bi, t } = useLanguage();
    const panelRef = useRef(null);
    const narrow = useNarrow(panelRef);
    const [view, setView] = useState('dash');
    const [selectedWorkItem, setSelectedWorkItem] = useState(null);
    const [selectedTask, setSelectedTask] = useState(null);
    const [selectedSession, setSelectedSession] = useState(null);
    const [sessionReturn, setSessionReturn] = useState(null);
    const [expanded, setExpanded] = useState({});
    const expandedRef = useRef(expanded);
    expandedRef.current = expanded;
    const [focusRun, setFocusRun] = useState(null);
    const [creating, setCreating] = useState(false);
    const [busy, setBusy] = useState(null);
    const [toast, setToast] = useState('');
    const toastTimer = useRef(null);

    useEffect(() => () => clearTimeout(toastTimer.current), []);

    const say = useCallback((msg) => {
        setToast(msg);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(''), 3500);
    }, []);

    const onError = useCallback((error) => say(String(error?.message ?? error)), [say]);

    const { data, failures, refresh, refreshing, setAutomation } = useWorkspaceData(view);
    const runCache = useAbortableCache(runPath, onError);
    const patchCache = useAbortableCache(patchPath, onError);
    const issueLoader = useAbortableValue(say);
    const sessionLoader = useAbortableValue(say);

    const waitingQueue = data.waitingQueue ?? [];
    useEffect(() => {
        if (view !== 'dash' || !waitingQueue.length) return;
        setExpanded((previous) =>
            Object.hasOwn(previous, waitingQueue[0].id)
                ? previous
                : { ...previous, [waitingQueue[0].id]: true },
        );
        waitingQueue.forEach((run) => {
            runCache.load(run.id, { silent: true });
        });
    }, [view, waitingQueue, runCache.load]);

    const act = useCallback(
        async (label, fn) => {
            setBusy(label);
            try {
                const out = await fn();
                await refresh({ afterWrite: true });
                say(out?.summary || `${label} ${bi('完成', 'completed')}`);
                return out;
            } catch (error) {
                say(`${label} ${bi('失败：', 'failed: ')}${String(error.message ?? error)}`);
                return null;
            } finally {
                setBusy(null);
            }
        },
        [refresh, say, bi],
    );

    const openRun = useCallback(
        async (id) => {
            setView('runs');
            setFocusRun(id);
            setExpanded((prev) => ({ ...prev, [id]: true }));
            await runCache.load(id);
        },
        [runCache.load],
    );

    const toggleRun = useCallback(
        async (id) => {
            const nextOpen = !expandedRef.current[id];
            setExpanded((prev) => ({ ...prev, [id]: nextOpen }));
            if (nextOpen) await runCache.load(id);
        },
        [runCache.load],
    );

    const reloadRun = useCallback(
        (id) => runCache.load(id, { force: true, silent: true }),
        [runCache.load],
    );

    const loadPatch = useCallback((id) => patchCache.load(id), [patchCache.load]);
    const reloadPatch = useCallback(
        (id) => patchCache.load(id, { force: true, silent: true }),
        [patchCache.load],
    );

    const togglePatch = useCallback(
        (id) => {
            const nextOpen = !expandedRef.current[id];
            setExpanded((prev) => ({ ...prev, [id]: nextOpen }));
            if (!nextOpen) patchCache.abort(id);
            else patchCache.load(id);
        },
        [patchCache.abort, patchCache.load],
    );

    const openWorkItem = useCallback(
        async (id) => {
            patchCache.abortAll();
            setSelectedWorkItem(id);
            setSelectedTask(null);
            setView('issues');
            await issueLoader.load(`work-items/${id}`, {
                reset: true,
                errorPrefix: bi('无法加载工单：', 'Unable to load issue: '),
            });
        },
        [patchCache.abortAll, issueLoader.load, bi],
    );

    const openSession = useCallback(
        async (row, back = null) => {
            const detail = await sessionLoader.load(sessionPath(row));
            if (!detail) return;
            setSelectedSession(row);
            setSessionReturn(back);
            setView('sessions');
        },
        [sessionLoader.load],
    );

    const openTaskSession = useCallback(
        (task) => {
            setSelectedTask(task);
            if (!task.session_id) {
                say(t('noSession'));
                return;
            }
            return openSession(
                { id: task.session_id, source: 'laep', task_id: task.id, run_id: task.run_id },
                view === 'issues' ? 'issues' : null,
            );
        },
        [openSession, say, t, view],
    );

    const itemTitle = useCallback(
        (id) =>
            data.workItems?.find((w) => w.id === id)?.title ??
            data.cc?.work_items?.find((w) => w.id === id)?.title ??
            id,
        [data.workItems, data.cc],
    );

    const value = useMemo(
        () => ({
            // 数据集
            data,
            cc: data.cc,
            workItems: data.workItems ?? data.cc?.work_items ?? [],
            health: data.health,
            wfs: data.wfs ?? [],
            roles: data.roles ?? [],
            promptFiles: data.promptFiles ?? [],
            laepTemplate: data.laepTemplate,
            schedules: data.schedules ?? [],
            gitlabConfig: data.gitlabConfig,
            sessions: data.sessions ?? [],
            dshSchedules: data.dshSchedules ?? { available: false, items: [] },
            analytics: data.analytics,
            runs: data.runs ?? [],
            auditRows: data.auditRows ?? [],
            eventRows: data.eventRows ?? [],
            scheduleRuns: data.scheduleRuns ?? [],
            knowledgeEntries: data.knowledgeEntries ?? [],
            automation: data.automation ?? { auto_fix_enabled: false },
            waitingQueue: data.waitingQueue ?? [],
            waitingRuns: data.cc?.counts?.waiting_human ?? 0,
            deliveries: data.deliveries ?? [],
            // 跨页状态
            panelRef,
            narrow,
            view,
            setView,
            selectedWorkItem,
            setSelectedWorkItem,
            issueDetail: issueLoader.value,
            setIssueDetail: issueLoader.setValue,
            selectedTask,
            selectedSession,
            setSelectedSession,
            sessionDetail: sessionLoader.value,
            setSessionDetail: sessionLoader.setValue,
            sessionReturn,
            setSessionReturn,
            runTasks: runCache.items,
            patchDetails: patchCache.items,
            expanded,
            setExpanded,
            focusRun,
            creating,
            setCreating,
            busy,
            setBusy,
            toast,
            failures,
            refreshing,
            // 全局命令
            refresh,
            setAutomation,
            say,
            act,
            openRun,
            toggleRun,
            reloadRun,
            loadPatch,
            reloadPatch,
            togglePatch,
            openWorkItem,
            openSession,
            openTaskSession,
            itemTitle,
        }),
        [
            data,
            narrow,
            view,
            selectedWorkItem,
            issueLoader.value,
            issueLoader.setValue,
            selectedTask,
            selectedSession,
            sessionLoader.value,
            sessionLoader.setValue,
            sessionReturn,
            runCache.items,
            patchCache.items,
            expanded,
            focusRun,
            creating,
            busy,
            toast,
            failures,
            refreshing,
            refresh,
            setAutomation,
            say,
            act,
            openRun,
            toggleRun,
            reloadRun,
            loadPatch,
            reloadPatch,
            togglePatch,
            openWorkItem,
            openSession,
            openTaskSession,
            itemTitle,
        ],
    );

    return React.createElement(WorkspaceContext.Provider, { value }, children);
}

export const useWorkspace = () => useContext(WorkspaceContext);
export { WorkspaceProvider };
