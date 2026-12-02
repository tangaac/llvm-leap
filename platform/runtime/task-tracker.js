import { randomUUID } from 'node:crypto';
import { assert, now } from '../domain/model.js';
import { makeExecutionEvent } from './executor-contract.js';
import { recordExecutionEvent } from './session-observability.js';

const STEP_STATUSES = ['pending', 'in_progress', 'completed', 'blocked', 'skipped'];

export class TaskTracker {
    #lists = new Map();
    #onEvent;

    constructor({ onEvent = null } = {}) {
        this.#onEvent = onEvent;
    }

    #emit(key, meta, action, items) {
        const event = makeExecutionEvent({
            type: 'task_tracker.updated',
            runId: meta.runId ?? null,
            taskId: meta.taskId ?? key,
            attemptId: meta.attemptId ?? null,
            childSessionId: meta.sessionId ?? null,
            role: meta.role ?? null,
            payload: {
                action,
                total: items.length,
                completed: items.filter((i) => i.status === 'completed').length,
                in_progress: items.filter((i) => i.status === 'in_progress').length,
                items: structuredClone(items),
            },
        });
        recordExecutionEvent(event);
        if (typeof this.#onEvent === 'function') this.#onEvent(event);
        return event;
    }

    list(scopeId) {
        return structuredClone(this.#lists.get(scopeId) ?? []);
    }

    summary(scopeId) {
        const items = this.#lists.get(scopeId) ?? [];
        const completed = items.filter((i) => i.status === 'completed').length;
        return {
            scope_id: scopeId,
            total: items.length,
            completed,
            in_progress: items.filter((i) => i.status === 'in_progress').length,
            blocked: items.filter((i) => i.status === 'blocked').length,
            progress_pct: items.length ? Math.round((completed / items.length) * 100) : 0,
            items: structuredClone(items),
        };
    }

    setPlan(scopeId, steps, meta = {}) {
        assert(Array.isArray(steps) && steps.length > 0, 'steps must be a non-empty array');
        const items = steps.map((step, idx) => {
            const title = typeof step === 'string' ? step.trim() : String(step?.title ?? '').trim();
            assert(title, `step ${idx + 1} requires a title`);
            const status = typeof step === 'object' && step?.status ? step.status : 'pending';
            assert(STEP_STATUSES.includes(status), `invalid step status: ${status}`);
            return {
                id: (typeof step === 'object' && step?.id) || `step_${randomUUID().slice(0, 8)}`,
                title,
                status,
                notes: typeof step === 'object' ? String(step?.notes ?? '') : '',
                updated_at: now(),
            };
        });
        this.#lists.set(scopeId, items);
        const event = this.#emit(scopeId, meta, 'set_plan', items);
        return { summary: this.summary(scopeId), event };
    }

    addStep(scopeId, { title, notes = '', status = 'pending' }, meta = {}) {
        assert(typeof title === 'string' && title.trim(), 'step title is required');
        assert(STEP_STATUSES.includes(status), `invalid step status: ${status}`);
        const items = this.#lists.get(scopeId) ?? [];
        const entry = {
            id: `step_${randomUUID().slice(0, 8)}`,
            title: title.trim(),
            status,
            notes: String(notes ?? ''),
            updated_at: now(),
        };
        items.push(entry);
        this.#lists.set(scopeId, items);
        const event = this.#emit(scopeId, meta, 'add', items);
        return { step: structuredClone(entry), summary: this.summary(scopeId), event };
    }

    updateStep(scopeId, stepId, { status, notes, title } = {}, meta = {}) {
        const items = this.#lists.get(scopeId) ?? [];
        const item = items.find((x) => x.id === stepId);
        assert(item, `step ${stepId} not found`, 'NOT_FOUND');
        if (status !== undefined) {
            assert(STEP_STATUSES.includes(status), `invalid step status: ${status}`);
            item.status = status;
        }
        if (notes !== undefined) item.notes = String(notes);
        if (title !== undefined && String(title).trim()) item.title = String(title).trim();
        item.updated_at = now();
        const event = this.#emit(scopeId, meta, 'update', items);
        return { step: structuredClone(item), summary: this.summary(scopeId), event };
    }

    completeStep(scopeId, stepId, notes = '', meta = {}) {
        return this.updateStep(scopeId, stepId, { status: 'completed', ...(notes ? { notes } : {}) }, meta);
    }

    allSnapshots() {
        return Object.fromEntries([...this.#lists.keys()].map((k) => [k, this.summary(k)]));
    }
}

export function createTaskTrackerTool(tracker, { scopeId, runId = null, taskId = null, sessionId = null, role = null } = {}) {
    const key = scopeId ?? taskId ?? sessionId ?? 'default';
    const meta = { runId, taskId, sessionId, role };
    return {
        name: 'task_tracker',
        description:
            'Maintain a structured checklist of subtasks for long-running agent execution. Updates stream live to the operator dashboard.',
        parameters: {
            action: { type: 'string', required: true, enum: ['plan', 'add', 'update', 'complete', 'list'] },
            steps: { type: 'array', description: 'List of steps when action=plan' },
            step_id: { type: 'string', description: 'Target step id for update/complete' },
            title: { type: 'string' },
            status: { type: 'string', enum: STEP_STATUSES },
            notes: { type: 'string' },
        },
        async execute(args) {
            switch (args.action) {
                case 'plan':
                    return tracker.setPlan(key, args.steps ?? [], meta).summary;
                case 'add':
                    return tracker.addStep(key, { title: args.title, notes: args.notes, status: args.status ?? 'pending' }, meta).summary;
                case 'update':
                    return tracker.updateStep(key, args.step_id, { status: args.status, notes: args.notes, title: args.title }, meta).summary;
                case 'complete':
                    return tracker.completeStep(key, args.step_id, args.notes ?? '', meta).summary;
                case 'list':
                    return tracker.summary(key);
                default:
                    throw new Error(`Unsupported task_tracker action: ${args.action}`);
            }
        },
    };
}
