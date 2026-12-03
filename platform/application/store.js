import {
    mkdirSync,
    readFileSync,
    writeFileSync,
    renameSync,
    existsSync,
    openSync,
    closeSync,
    unlinkSync,
    statSync,
} from 'node:fs';
import path from 'node:path';
import { homedir } from 'node:os';
import { randomUUID } from 'node:crypto';
const empty = () => ({
    schema_version: 2,
    work_items: {},
    workflow_runs: {},
    workflow_definitions: {},
    tasks: {},
    patchsets: {},
    quality_checks: {},
    reviews: {},
    approvals: {},
    events: [],
    outbox: [],
    idempotency: {},
    schedules: {},
    schedule_runs: {},
    sessions: {},
    audit_log: [],
    analytics_snapshots: [],
    knowledge_entries: {},
    action_approvals: {},
    webhook_deliveries: [],
    webhook_rules: null,
    automation_definitions: {},
    automation_runs: {},
    automation_deliveries: {},
    automation: { auto_fix_enabled: false },
});
// Recognize a dead local writer on restart without stealing a live transaction.
function stateLockIsStale(file) {
    const owner = readFileSync(file, 'utf8').trim();
    if (!/^[1-9]\d{0,9}$/.test(owner))
        return Date.now() - statSync(file).mtimeMs > 300000;
    try {
        process.kill(Number(owner), 0);
        return false;
    } catch (error) {
        return error.code === 'ESRCH';
    }
}
export class JsonStore {
    constructor(home = process.env.LAEP_HOME ?? path.join(homedir(), 'tangyan', 'laep')) {
        this.home = path.resolve(home);
        this.file = path.join(this.home, 'platform-state.json');
        this.lock = path.join(this.home, 'platform-state.lock');
        mkdirSync(this.home, { recursive: true });
    }
    read() {
        if (!existsSync(this.file)) return empty();
        const x = JSON.parse(readFileSync(this.file, 'utf8'));
        if (![1, 2].includes(x.schema_version))
            throw new Error(`Unsupported LAEP schema ${x.schema_version}`);
        return { ...empty(), ...x, schema_version: 2 };
    }
    async transaction(fn) {
        let fd;
        for (let i = 0; i < 100; i++) {
            try {
                fd = openSync(this.lock, 'wx', 0o600);
                break;
            } catch (e) {
                if (e.code !== 'EEXIST') throw e;
                try {
                    if (stateLockIsStale(this.lock)) unlinkSync(this.lock);
                } catch {}
                await new Promise((r) => setTimeout(r, 25));
            }
        }
        if (fd === undefined) throw new Error('LAEP state lock timeout');
        try {
            writeFileSync(fd, String(process.pid));
            const s = this.read();
            const result = await fn(s);
            const tmp = this.file + '.' + randomUUID() + '.tmp';
            writeFileSync(tmp, JSON.stringify(s, null, 2) + '\n', { mode: 0o600 });
            renameSync(tmp, this.file);
            return result;
        } finally {
            closeSync(fd);
            try {
                unlinkSync(this.lock);
            } catch {}
        }
    }
}
export function emit(s, type, aggregateId, payload = {}) {
    const e = {
        id: `evt_${randomUUID().replaceAll('-', '')}`,
        type,
        aggregate_id: aggregateId,
        occurred_at: new Date().toISOString(),
        payload,
    };
    s.events.push(e);
    if (s.events.length > 10000) s.events = s.events.slice(-10000);
    return e;
}
export function enqueue(s, kind, aggregateId, payload, key) {
    if (s.outbox.some((x) => x.idempotency_key === key))
        return s.outbox.find((x) => x.idempotency_key === key);
    const x = {
        id: `ob_${randomUUID().replaceAll('-', '')}`,
        kind,
        aggregate_id: aggregateId,
        payload,
        idempotency_key: key,
        status: 'pending',
        attempts: 0,
        next_attempt_at: new Date().toISOString(),
        lease: null,
        last_error: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };
    s.outbox.push(x);
    return x;
}
export function audit(s, actor, action, subjectType, subjectId, details = {}) {
    const row = {
        id: `aud_${randomUUID().replaceAll('-', '')}`,
        actor: String(actor ?? 'system').slice(0, 120),
        action: String(action),
        subject_type: String(subjectType),
        subject_id: String(subjectId ?? ''),
        details,
        created_at: new Date().toISOString(),
    };
    s.audit_log ??= [];
    s.audit_log.push(row);
    if (s.audit_log.length > 20000) s.audit_log = s.audit_log.slice(-20000);
    return row;
}
