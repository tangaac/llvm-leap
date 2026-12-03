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
    const [view, setActiveView] = useState('dash');
    const [activePack, setActivePack] = useState('all');
    const [selectedWorkItem, setSelectedWorkItem] = useState(null);
    const [issueTarget, setIssueTarget] = useState(null);
    const [issueLoading, setIssueLoading] = useState(false);
    const [issueError, setIssueError] = useState(false);
    const latestIssueRequest = useRef(null);
    const [selectedTask, setSelectedTask] = useState(null);
    const [selectedSession, setSelectedSession] = useState(null);
    const [sessionReturn, setSessionReturn] = useState(null);
    const [expanded, setExpanded] = useState({});
    const expandedRef = useRef(expanded);
    expandedRef.current = expanded;
    const [focusRun, setFocusRun] = useState(null);
    const [creating, setCreating] = useState(false);
    const [checkpointDrafts, setCheckpointDrafts] = useState({});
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

    const { data, failures, loadingView, refresh, refreshing, setAutomation } = useWorkspaceData(view);
    const runCache = useAbortableCache(runPath, onError);
    const patchCache = useAbortableCache(patchPath, onError);
    const issueLoader = useAbortableValue(say);
    const sessionLoader = useAbortableValue(say);

    const setView = useCallback(
        (nextView) => {
            sessionLoader.abort();
            setActiveView(nextView);
        },
        [sessionLoader.abort],
    );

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

    const openRun = useCallback((id) => {
        setFocusRun(id);
        setView('runs');
    }, [setView]);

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
        async (id, section = 'overview', patchId = null, runId = null) => {
            setIssueTarget({ section, patchId, runId });
            patchCache.abortAll();
            setSelectedWorkItem(id);
            setSelectedTask(null);
            setView('issues');
            const request = {};
            latestIssueRequest.current = request;
            setIssueLoading(true);
            setIssueError(false);
            const detail = await issueLoader.load(`work-items/${id}`, {
                reset: true,
                errorPrefix: bi('无法加载工单：', 'Unable to load issue: '),
            });
            if (latestIssueRequest.current === request) {
                setIssueLoading(false);
                setIssueError(!detail);
            }
        },
        [patchCache.abortAll, issueLoader.load, bi, setView],
    );

    const openSession = useCallback(
        async (row, back = null) => {
            const detail = await sessionLoader.load(sessionPath(row));
            if (!detail) return;
            setSelectedSession(row);
            setSessionReturn(back);
            setActiveView('sessions');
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
                ['issues', 'runs'].includes(view) ? view : null,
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

    const allWfs = data.wfs ?? [];
    const allRoles = data.roles ?? [];
    const allWorkItems = data.workItems ?? data.cc?.work_items ?? [];
    const allRuns = data.runs ?? [];
    const packs = data.packs ?? [];
    const matchPack = useCallback(
        (packId) => activePack === 'all' || !packId || packId === activePack,
        [activePack],
    );
    const filteredWfs = useMemo(
        () =>
            activePack === 'all'
                ? allWfs
                : allWfs.filter((wf) => (wf.pack_id ?? 'generic') === activePack),
        [allWfs, activePack],
    );
    const filteredRoles = useMemo(
        () =>
            activePack === 'all'
                ? allRoles
                : allRoles.filter((role) => !role.pack_id || role.pack_id === activePack),
        [allRoles, activePack],
    );
    const filteredWorkItems = useMemo(
        () =>
            activePack === 'all'
                ? allWorkItems
                : allWorkItems.filter((item) => matchPack(item.pack_id)),
        [allWorkItems, activePack, matchPack],
    );
    const filteredRuns = useMemo(
        () => (activePack === 'all' ? allRuns : allRuns.filter((run) => matchPack(run.pack_id))),
        [allRuns, activePack, matchPack],
    );

    const value = useMemo(
        () => ({
            // 数据集
            data,
            cc: data.cc,
            packs,
            activePack,
            setActivePack,
            executors: data.executors ?? [],
            verifiers: data.verifiers ?? [],
            skills: data.skills ?? [],
            subagents: data.subagents ?? { sessions: [], trees: [] },
            actionApprovals: data.actionApprovals ?? [],
            webhookRules: data.webhookRules ?? null,
            webhookLogs: data.webhookLogs ?? [],
            allWfs,
            allWorkItems,
            workItems: filteredWorkItems,
            health: data.health,
            wfs: filteredWfs,
            roles: filteredRoles,
            promptFiles: data.promptFiles ?? [],
            laepTemplate: data.laepTemplate,
            schedules: data.schedules ?? [],
            gitlabConfig: data.gitlabConfig,
            sessions: data.sessions ?? [],
            dshSchedules: data.dshSchedules ?? { available: false, items: [] },
            analytics: data.analytics,
            runs: filteredRuns,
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
            issueTarget,
            issueLoading,
            issueError,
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
            setFocusRun,
            creating,
            setCreating,
            checkpointDrafts,
            setCheckpointDrafts,
            busy,
            setBusy,
            toast,
            failures,
            loadingView,
            refreshing,
            // 全局命令
            refresh,
            setAutomation,
            say,
            act,
            openRun,
            loadRun: runCache.load,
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
            packs,
            activePack,
            allWfs,
            allWorkItems,
            filteredWorkItems,
            filteredWfs,
            filteredRoles,
            filteredRuns,
            narrow,
            view,
            setView,
            selectedWorkItem,
            issueTarget,
            issueLoading,
            issueError,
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
            checkpointDrafts,
            busy,
            toast,
            failures,
            loadingView,
            refreshing,
            refresh,
            setAutomation,
            say,
            act,
            openRun,
            runCache.load,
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
