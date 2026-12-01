import { randomUUID } from 'node:crypto';
import { emit } from './store.js';

const iso = () => new Date().toISOString();
export class OutboxWorker {
    constructor(
        store,
        { handlers = {}, leaseMs = 30000, maxAttempts = 8, baseBackoffMs = 1000 } = {},
    ) {
        this.store = store;
        this.handlers = handlers;
        this.leaseMs = leaseMs;
        this.maxAttempts = maxAttempts;
        this.baseBackoffMs = baseBackoffMs;
        this.busy = false;
    }
    async drain({ limit = 20, now = new Date() } = {}) {
        if (this.busy) return { claimed: 0, skipped: 'worker_busy' };
        this.busy = true;
        try {
            const claims = await this.store.transaction((s) => {
                const rows = s.outbox
                    .filter(
                        (x) =>
                            (x.status === 'pending' || x.status === 'processing') &&
                            Date.parse(x.next_attempt_at ?? 0) <= now.getTime() &&
                            (!x.lease || Date.parse(x.lease.expires_at) <= now.getTime()),
                    )
                    .sort((a, b) => a.created_at.localeCompare(b.created_at))
                    .slice(0, Math.max(1, Math.min(100, limit)));
                return rows.map((x) => {
                    const leaseId = randomUUID();
                    x.status = 'processing';
                    x.lease = {
                        id: leaseId,
                        expires_at: new Date(now.getTime() + this.leaseMs).toISOString(),
                    };
                    x.updated_at = iso();
                    return {
                        id: x.id,
                        kind: x.kind,
                        payload: structuredClone(x.payload),
                        leaseId,
                        attempts: x.attempts,
                    };
                });
            });
            const results = [];
            for (const claim of claims) {
                let result, error;
                try {
                    const handler = this.handlers[claim.kind];
                    if (!handler) throw new Error(`No outbox handler registered for ${claim.kind}`);
                    result = await handler(claim.payload, {
                        id: claim.id,
                        attempt: claim.attempts + 1,
                    });
                } catch (e) {
                    error = String(e?.message ?? e).slice(0, 500);
                }
                await this.store.transaction((s) => {
                    const row = s.outbox.find((x) => x.id === claim.id);
                    if (!row || row.lease?.id !== claim.leaseId) return;
                    row.lease = null;
                    row.updated_at = iso();
                    if (!error) {
                        row.status = 'done';
                        row.last_error = null;
                        row.completed_at = iso();
                        row.result = result ?? null;
                        emit(s, 'OutboxDelivered', row.id, { kind: row.kind });
                    } else {
                        row.attempts = (row.attempts ?? 0) + 1;
                        row.last_error = error;
                        if (row.attempts >= this.maxAttempts) {
                            row.status = 'dead';
                            emit(s, 'OutboxDeadLettered', row.id, { kind: row.kind, error });
                        } else {
                            row.status = 'pending';
                            row.next_attempt_at = new Date(
                                Date.now() +
                                    this.baseBackoffMs * Math.min(3600, 2 ** (row.attempts - 1)),
                            ).toISOString();
                            emit(s, 'OutboxDeliveryDeferred', row.id, {
                                kind: row.kind,
                                error,
                                attempts: row.attempts,
                                next_attempt_at: row.next_attempt_at,
                            });
                        }
                    }
                });
                results.push({
                    id: claim.id,
                    ok: !error,
                    error: error ?? null,
                    result: result ?? null,
                });
            }
            return { claimed: claims.length, results };
        } finally {
            this.busy = false;
        }
    }
    async retry(id) {
        return this.store.transaction((s) => {
            const row = s.outbox.find((x) => x.id === id);
            if (!row)
                throw Object.assign(new Error('outbox event not found'), { code: 'NOT_FOUND' });
            if (row.status === 'processing')
                throw Object.assign(new Error('outbox event is leased'), { code: 'CONFLICT' });
            row.status = 'pending';
            row.attempts = 0;
            row.last_error = null;
            row.next_attempt_at = iso();
            row.lease = null;
            row.updated_at = iso();
            emit(s, 'OutboxRetryRequested', row.id, { kind: row.kind });
            return row;
        });
    }
}
