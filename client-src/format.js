// 跨视图复用的纯领域格式化与数据整理函数。

const MOCK_PREFIX_RE = /^\[MOCK\](?:\[[^\]]+\])?\s*/i;

const WORKFLOW_FALLBACK = {
    'repo.issue-fix': ['通用仓库问题修复', 'Generic repository issue fix'],
    'llvm.issue-fix': ['LLVM 问题修复', 'LLVM issue fix'],
    'llvm.patch-review': ['补丁独立审查', 'Independent patch review'],
};

const ROLE_FALLBACK = {
    engineering_manager: ['工程经理', 'Engineering Manager'],
    tech_lead: ['技术负责人', 'Tech Lead'],
    software_engineer: ['软件工程师', 'Software Engineer'],
    llvm_tech_lead: ['LLVM 技术负责人', 'LLVM Technical lead'],
    loongarch_backend_engineer: ['LoongArch 后端工程师', 'LoongArch backend engineer'],
    test_engineer: ['测试工程师', 'Test engineer'],
    independent_reviewer: ['独立审查员', 'Independent reviewer'],
    security_reviewer: ['安全审查员', 'Security reviewer'],
    delivery_automation: ['投递自动化', 'Delivery automation'],
    maintainer: ['维护者', 'Maintainer'],
};

function isMockTitle(title) {
    return /^\[MOCK\]/i.test(title ?? '');
}

function stripMockPrefix(title) {
    const raw = title ?? '';
    return raw.replace(MOCK_PREFIX_RE, '').trim() || raw;
}

function elapsedOf(run) {
    const start = run?.started_at ?? run?.created_at;
    const end = run?.finished_at ?? run?.updated_at ?? run?.created_at;
    if (!start || !end) return null;
    const ms = Date.parse(end) - Date.parse(start);
    return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

function formatElapsed(ms) {
    if (ms == null) return null;
    if (ms < 1000) return `${ms} ms`;
    if (ms < 60_000) return `${(ms / 1000).toFixed(1)} s`;
    const minutes = Math.floor(ms / 60_000);
    const seconds = Math.round((ms % 60_000) / 1000);
    if (minutes < 60) return `${minutes}m ${seconds}s`;
    const hours = Math.floor(minutes / 60);
    return `${hours}h ${minutes % 60}m`;
}

function attemptUsage(attempt) {
    return attempt?.output?.execution_evidence?.usage ?? null;
}

// 汇总任务下所有尝试采集到的 Token 用量；没有任何采集返回 null，不按 0 处理。
function sumTasksUsage(tasks) {
    let input = 0;
    let output = 0;
    let seen = false;
    for (const task of tasks ?? []) {
        for (const attempt of task.attempts ?? []) {
            const usage = attemptUsage(attempt);
            if (!usage) continue;
            input += Number(usage.input_tokens ?? 0);
            output += Number(usage.output_tokens ?? 0);
            seen = true;
        }
    }
    return seen ? { input_tokens: input, output_tokens: output } : null;
}

function workflowLabel(workflowId, wfs, lang) {
    if (!workflowId) return lang === 'en' ? 'Workflow' : '工作流';
    const match = (wfs ?? []).find((w) => w.id === workflowId);
    if (match?.name) return match.name;
    const fallback = WORKFLOW_FALLBACK[workflowId];
    return fallback ? fallback[lang === 'en' ? 1 : 0] : workflowId;
}

function roleLabel(roleId, roles, lang) {
    if (!roleId) return 'Agent';
    const match = (roles ?? []).find((r) => r.id === roleId);
    if (match?.name) return match.name;
    const fallback = ROLE_FALLBACK[roleId];
    if (fallback) return fallback[lang === 'en' ? 1 : 0];
    return roleId.replaceAll('_', ' ');
}

function splitFilePath(filePath) {
    const fp = String(filePath ?? '');
    const cut = fp.lastIndexOf('/');
    return cut >= 0
        ? { dir: fp.slice(0, cut + 1), base: fp.slice(cut + 1) }
        : { dir: '', base: fp };
}

// 将会话按 run_id → task_id 二级分组，供会话页与工单详情会话 Tab 复用。
function groupSessionsByRun(sessions) {
    const byRun = new Map();
    for (const row of sessions ?? []) {
        const runKey = row.run_id ?? `work-item:${row.work_item_id ?? 'unlinked'}`;
        if (!byRun.has(runKey))
            byRun.set(runKey, {
                key: runKey,
                runId: row.run_id ?? null,
                byTask: new Map(),
                rows: [],
            });
        const group = byRun.get(runKey);
        group.rows.push(row);
        const taskKey = row.task_id ?? row.role ?? row.agent_role ?? 'agent';
        if (!group.byTask.has(taskKey)) group.byTask.set(taskKey, []);
        group.byTask.get(taskKey).push(row);
    }
    return [...byRun.values()].map((group) => ({
        key: group.key,
        runId: group.runId,
        first: group.rows[0],
        count: group.rows.length,
        tasks: [...group.byTask.entries()].map(([taskKey, rows]) => ({ taskKey, rows })),
    }));
}

// 将同一步骤的多次 TaskTransitioned 聚合为一条步骤进度，并按最新时间倒序排列。
function groupTimelineEvents(events) {
    const timeline = [];
    const groups = new Map();
    for (const event of events ?? []) {
        if (event.type !== 'TaskTransitioned') {
            timeline.push(event);
            continue;
        }
        let group = groups.get(event.aggregate_id);
        if (!group) {
            group = {
                id: `task-progress:${event.aggregate_id}`,
                type: 'TaskTransitionGroup',
                aggregate_id: event.aggregate_id,
                occurred_at: event.occurred_at,
                timeline_events: [],
            };
            groups.set(event.aggregate_id, group);
        }
        group.occurred_at = event.occurred_at;
        group.timeline_events.push(event);
    }
    timeline.push(...groups.values());
    timeline.sort((a, b) => Date.parse(b.occurred_at ?? 0) - Date.parse(a.occurred_at ?? 0));
    return timeline;
}

export {
    isMockTitle,
    stripMockPrefix,
    elapsedOf,
    formatElapsed,
    attemptUsage,
    sumTasksUsage,
    workflowLabel,
    roleLabel,
    splitFilePath,
    groupSessionsByRun,
    groupTimelineEvents,
};
