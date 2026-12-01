import { useRef, useState, useEffect, useCallback, createContext, useContext } from 'react';
import { useNarrow, useWorkspaceData, sessionPath } from './hooks.js';
import { useHost } from './host.jsx';
import { useLanguage } from './language.jsx';

function useWorkspaceState() {
    const { api } = useHost();
    const { lang, t } = useLanguage();
    const panelRef = useRef(null);
    const narrow = useNarrow(panelRef);
    const [view, setView] = useState('dash'); // LAEP control-plane views
    const [selectedWorkItem, setSelectedWorkItem] = useState(null);
    const [issueDetail, setIssueDetail] = useState(null);
    const [issueSection, setIssueSection] = useState('overview');
    const [issueWorkflowChoice, setIssueWorkflowChoice] = useState('');
    const [settingsSection, setSettingsSection] = useState('general');
    const [pipelineIssueDetail, setPipelineIssueDetail] = useState(null);
    const [selectedTask, setSelectedTask] = useState(null);
    const [selectedRole, setSelectedRole] = useState(null);
    const [editingSchedule, setEditingSchedule] = useState(null);
    const [gitlabTest, setGitlabTest] = useState(null);
    const [newWebhookSecret, setNewWebhookSecret] = useState('');
    const [gitlabHooks, setGitlabHooks] = useState([]);
    const [webhookInfo, setWebhookInfo] = useState(null);
    const [issueQuery, setIssueQuery] = useState('');
    const [issueStatusFilter, setIssueStatusFilter] = useState('');
    const [issuePriorityFilter, setIssuePriorityFilter] = useState('');
    const [issueKindFilter, setIssueKindFilter] = useState('');
    const [issueTagFilter, setIssueTagFilter] = useState('');
    const [issuePage, setIssuePage] = useState(1);
    const [mergeRequests, setMergeRequests] = useState([]);
    const [gitlabProjects, setGitlabProjects] = useState([]);
    const [workflowJson, setWorkflowJson] = useState('');
    const [workflowEditorOpen, setWorkflowEditorOpen] = useState(false);
    const [knowledgeQuery, setKnowledgeQuery] = useState('');
    const [sessionDetail, setSessionDetail] = useState(null);
    const [selectedSession, setSelectedSession] = useState(null);
    const [sessionReturn, setSessionReturn] = useState(null);
    const sessionRequest = useRef(null);
    const [runTasks, setRunTasks] = useState({}); // run id → detail (tasks)
    const [patchDetails, setPatchDetails] = useState({}); // patchset id → detail
    const [expanded, setExpanded] = useState({}); // id → bool (runs / patchsets)
    const [creating, setCreating] = useState(false);
    const [busy, setBusy] = useState(null);
    const [toast, setToast] = useState('');
    // worktree 对账（P3）：可观测性页的工作树卡片数据。
    const [worktreeAudit, setWorktreeAudit] = useState(null);
    const workItemRequest = useRef(null);
    const patchRequests = useRef(new Map());
    const toastTimer = useRef(null);
    useEffect(
        () => () => {
            workItemRequest.current?.abort();
            sessionRequest.current?.abort();
            clearTimeout(toastTimer.current);
            for (const request of patchRequests.current.values()) request.abort();
            patchRequests.current.clear();
        },
        [],
    );
    const { data, failures, refresh, refreshing, setAutomation } = useWorkspaceData(view);
    const {
        cc,
        wfs = [],
        roles = [],
        promptFiles = [],
        laepTemplate,
        schedules = [],
        gitlabConfig,
        sessions = [],
        dshSchedules = { available: false, items: [] },
        analytics,
        runs = [],
        auditRows = [],
        eventRows = [],
        scheduleRuns = [],
        knowledgeEntries = [],
        automation = { issue_scan_enabled: true, auto_fix_enabled: false },
        waitingQueue = [],
    } = data;
    useEffect(() => {
        if (view !== 'dash' || !waitingQueue.length) return;
        let active = true;
        setExpanded((previous) =>
            Object.hasOwn(previous, waitingQueue[0].id)
                ? previous
                : { ...previous, [waitingQueue[0].id]: true },
        );
        waitingQueue.forEach((run) => {
            if (runTasks[run.id]) return;
            api('runs/' + run.id)
                .then((detail) => {
                    if (active) setRunTasks((previous) => ({ ...previous, [run.id]: detail }));
                })
                .catch(() => {});
        });
        return () => {
            active = false;
        };
    }, [api, view, waitingQueue]);

    const say = useCallback((msg) => {
        setToast(msg);
        clearTimeout(toastTimer.current);
        toastTimer.current = setTimeout(() => setToast(''), 3500);
    }, []);

    const reloadWorktreeAudit = useCallback(async () => {
        try {
            setWorktreeAudit(await api('worktrees/audit'));
        } catch {
            /* 下次刷新/进入页面再试 */
        }
    }, [api]);
    useEffect(() => {
        if (view === 'logs') reloadWorktreeAudit();
    }, [view, reloadWorktreeAudit]);

    const act = useCallback(
        async (label, fn) => {
            setBusy(label);
            try {
                const out = await fn();
                await refresh({ afterWrite: true });
                say(out?.summary || label + '完成');
                return out;
            } catch (e) {
                say(label + '失败：' + String(e.message ?? e));
            } finally {
                setBusy(null);
            }
        },
        [refresh, say],
    );

    const toggleRun = async (id) => {
        const next = !expanded[id];
        setExpanded((s) => ({ ...s, [id]: next }));
        if (next && !runTasks[id]) {
            try {
                const d = await api('runs/' + id);
                setRunTasks((s) => ({ ...s, [id]: d }));
            } catch (e) {
                say(String(e.message ?? e));
            }
        }
    };
    const loadPatch = async (id) => {
        if (patchDetails[id] || patchRequests.current.has(id)) return;
        const request = new AbortController();
        patchRequests.current.set(id, request);
        try {
            const detail = await api('patchsets/' + id, { signal: request.signal });
            if (!request.signal.aborted) setPatchDetails((s) => ({ ...s, [id]: detail }));
        } catch (error) {
            if (!request.signal.aborted) say(String(error.message ?? error));
        } finally {
            if (patchRequests.current.get(id) === request) patchRequests.current.delete(id);
        }
    };
    const togglePatch = (id) => {
        const next = !expanded[id];
        setExpanded((s) => ({ ...s, [id]: next }));
        if (!next) {
            patchRequests.current.get(id)?.abort();
            patchRequests.current.delete(id);
        } else loadPatch(id);
    };
    const openWorkItem = async (id) => {
        workItemRequest.current?.abort();
        for (const request of patchRequests.current.values()) request.abort();
        patchRequests.current.clear();
        const request = new AbortController();
        workItemRequest.current = request;
        try {
            setSelectedWorkItem(id);
            setIssueDetail(null);
            setSelectedTask(null);
            setIssueSection('overview');
            setIssueWorkflowChoice('');
            setPipelineIssueDetail(null);
            const detail = await api('work-items/' + id, { signal: request.signal });
            if (request.signal.aborted) return;
            setIssueDetail(detail);
            setView('issues');
            const external = detail.source_ref?.id;
            if (external && /^\d+$/.test(String(external))) {
                try {
                    const pipeline = await api(`pipeline/issues/${external}`, {
                        signal: request.signal,
                    });
                    if (!request.signal.aborted) setPipelineIssueDetail(pipeline);
                } catch {
                    /* issue may be native LAEP */
                }
            }
        } catch (e) {
            if (!request.signal.aborted)
                say(
                    (lang === 'zh' ? '无法加载工单：' : 'Unable to load issue: ') +
                        String(e.message ?? e),
                );
        }
    };
    const openSession = async (row, back = null) => {
        sessionRequest.current?.abort();
        const request = new AbortController();
        sessionRequest.current = request;
        try {
            const detail = await api(sessionPath(row), { signal: request.signal });
            if (request.signal.aborted) return;
            setSelectedSession(row);
            setSessionDetail(detail);
            setSessionReturn(back);
            setView('sessions');
        } catch (error) {
            if (!request.signal.aborted) say(String(error.message ?? error));
        }
    };
    const openTaskSession = (task) => {
        setSelectedTask(task);
        if (!task.session_id) {
            say(t('noSession'));
            return;
        }
        return openSession(
            { id: task.session_id, source: 'laep', task_id: task.id, run_id: task.run_id },
            view === 'issues' ? 'issues' : null,
        );
    };

    const reloadPatch = async (id) => {
        try {
            const d = await api('patchsets/' + id);
            setPatchDetails((s) => ({ ...s, [id]: d }));
        } catch {
            /* 20s 轮询会再刷 */
        }
    };

    const itemTitle = (id) => cc?.work_items?.find((w) => w.id === id)?.title ?? id;
    const waitingRuns = cc?.counts?.waiting_human ?? 0;

    return {
        act,
        analytics,
        auditRows,
        automation,
        busy,
        cc,
        creating,
        data,
        dshSchedules,
        editingSchedule,
        eventRows,
        expanded,
        failures,
        gitlabConfig,
        gitlabHooks,
        gitlabProjects,
        gitlabTest,
        issueDetail,
        issueKindFilter,
        issuePage,
        issuePriorityFilter,
        issueQuery,
        issueSection,
        issueStatusFilter,
        issueTagFilter,
        issueWorkflowChoice,
        itemTitle,
        knowledgeEntries,
        knowledgeQuery,
        laepTemplate,
        loadPatch,
        mergeRequests,
        narrow,
        newWebhookSecret,
        openSession,
        openTaskSession,
        openWorkItem,
        panelRef,
        patchDetails,
        pipelineIssueDetail,
        promptFiles,
        refresh,
        refreshing,
        reloadPatch,
        reloadWorktreeAudit,
        roles,
        runTasks,
        runs,
        say,
        scheduleRuns,
        schedules,
        selectedRole,
        selectedSession,
        selectedTask,
        selectedWorkItem,
        sessionDetail,
        sessionReturn,
        sessions,
        setAutomation,
        setBusy,
        setCreating,
        setEditingSchedule,
        setExpanded,
        setGitlabHooks,
        setGitlabProjects,
        setGitlabTest,
        setIssueDetail,
        setIssueKindFilter,
        setIssuePage,
        setIssuePriorityFilter,
        setIssueQuery,
        setIssueSection,
        setIssueStatusFilter,
        setIssueTagFilter,
        setIssueWorkflowChoice,
        setKnowledgeQuery,
        setMergeRequests,
        setNewWebhookSecret,
        setPipelineIssueDetail,
        setSelectedRole,
        setSelectedSession,
        setSelectedWorkItem,
        setSessionDetail,
        setSessionReturn,
        setSettingsSection,
        setView,
        setWebhookInfo,
        setWorkflowEditorOpen,
        setWorkflowJson,
        settingsSection,
        toast,
        togglePatch,
        toggleRun,
        view,
        waitingQueue,
        waitingRuns,
        webhookInfo,
        wfs,
        workflowEditorOpen,
        workflowJson,
        worktreeAudit,
    };
}

const WorkspaceContext = createContext(null);
export const WorkspaceProvider = WorkspaceContext.Provider;
export const useWorkspace = () => useContext(WorkspaceContext);
export { useWorkspaceState };
