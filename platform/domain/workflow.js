import { assert } from './model.js';
export function validateDefinition(d) {
    assert(d && /^[a-z0-9][a-z0-9._-]+$/.test(d.id), 'workflow id is invalid');
    assert(Number.isInteger(d.version) && d.version > 0, 'workflow version must be positive');
    assert(typeof d.name === 'string' && d.name.trim(), 'workflow name is required');
    assert(
        Array.isArray(d.tasks) && d.tasks.length > 0 && d.tasks.length <= 100,
        'workflow must define 1..100 tasks',
    );
    const ids = new Set(d.tasks.map((t) => t.id));
    assert(ids.size === d.tasks.length, 'task ids must be unique');
    for (const t of d.tasks) {
        assert(t && /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(t.id), 'task id is invalid');
        assert(typeof t.title === 'string' && t.title.trim(), `task title is required: ${t.id}`);
        assert(typeof t.type === 'string' && t.type.trim(), `task type is required: ${t.id}`);
        assert(Array.isArray(t.depends_on ?? []), `depends_on must be an array: ${t.id}`);
        assert(Array.isArray(t.acceptance ?? []), `acceptance must be an array: ${t.id}`);
        for (const dep of t.depends_on ?? []) {
            assert(dep !== t.id, `task cannot depend on itself: ${t.id}`);
            assert(ids.has(dep), `unknown dependency ${dep} in ${t.id}`);
        }
    }
    const visiting = new Set(),
        visited = new Set();
    const visit = (k) => {
        assert(!visiting.has(k), 'workflow task graph contains a cycle');
        if (visited.has(k)) return;
        visiting.add(k);
        for (const dep of d.tasks.find((t) => t.id === k).depends_on ?? []) visit(dep);
        visiting.delete(k);
        visited.add(k);
    };
    for (const k of ids) visit(k);
    return d;
}
export function readyTasks(tasks) {
    const byId = new Map(tasks.map((t) => [t.id, t]));
    return tasks.filter(
        (t) =>
            t.status === 'pending' &&
            (t.depends_on ?? []).every((k) =>
                ['succeeded', 'skipped'].includes(byId.get(k)?.status),
            ),
    );
}
export function deriveRunStatus(tasks) {
    if (tasks.some((t) => t.status === 'failed')) return 'failed';
    if (tasks.some((t) => t.status === 'waiting_human')) return 'waiting_human';
    if (tasks.length && tasks.every((t) => ['succeeded', 'skipped'].includes(t.status)))
        return 'succeeded';
    if (tasks.some((t) => t.status === 'running')) return 'running';
    return 'queued';
}
export function assertTaskTransition(a, b) {
    const m = {
        pending: ['ready', 'cancelled', 'skipped'],
        ready: ['running', 'cancelled', 'skipped'],
        running: ['succeeded', 'failed', 'waiting_human', 'pending', 'cancelled'],
        waiting_human: ['pending', 'succeeded', 'failed', 'cancelled'],
        failed: ['pending', 'cancelled'],
        succeeded: [],
        skipped: [],
        cancelled: [],
    };
    assert(m[a]?.includes(b), `invalid task transition ${a} -> ${b}`, 'INVALID_TRANSITION');
}
