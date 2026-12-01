// Pipeline state lock (superagent lesson #4: the store has exactly one writer; a
// state directory is locked before it is opened). Two scheduled tick sessions can
// otherwise interleave load->patch->save cycles on pipeline-state.json and lose
// updates — the old README called this a known race "mitigated by staggered ticks".
//
// The lock is a file created with O_EXCL semantics holding {pid, at}. It is stale
// when its pid no longer runs (crashed holder — the fast, reliable signal on a
// single machine) or when it is older than MAX_AGE_MS (fallback covering, say, an
// NFS-mounted home). UI *reads* never take the lock; tool executes and UI writes
// take it, so at most one pipeline mutation runs at a time.
//
// Known tiny race: two processes taking over the SAME stale lock simultaneously
// both succeed (rename last-wins). That window only opens when the previous holder
// crashed, i.e. exactly the situation the lock does not make worse.
import {
    openSync,
    closeSync,
    writeSync,
    readFileSync,
    unlinkSync,
    mkdirSync,
    renameSync,
} from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

const lockFile = () => path.join(config.pipelineHome, 'pipeline.lock');
const MAX_AGE_MS = 4 * 60 * 60 * 1000; // longer than the longest legitimate hold (a cold fix+build)

function pidAlive(pid) {
    try {
        process.kill(pid, 0);
        return true;
    } catch (err) {
        return err.code === 'EPERM';
    }
}

function readLock() {
    try {
        return JSON.parse(readFileSync(lockFile(), 'utf8'));
    } catch {
        return null;
    }
}

function isStale(lock) {
    if (!lock || typeof lock.pid !== 'number') return true;
    if (!pidAlive(lock.pid)) return true;
    return Date.now() - new Date(lock.at ?? 0).getTime() > MAX_AGE_MS;
}

function writeLockAtomically() {
    const tmp = lockFile() + '.tmp';
    const fd = openSync(tmp, 'w');
    writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
    closeSync(fd);
    renameSync(tmp, lockFile()); // atomic takeover of a stale lock
}

function acquire() {
    mkdirSync(config.pipelineHome, { recursive: true });
    try {
        const fd = openSync(lockFile(), 'wx');
        writeSync(fd, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
        closeSync(fd);
        return true;
    } catch (err) {
        if (err.code !== 'EEXIST') throw err;
        if (isStale(readLock())) {
            writeLockAtomically();
            return true;
        }
        return false;
    }
}

// Non-blocking check used by the planner: a held lock means another tick session is
// mid-step, so the next_action answer is "busy" instead of a step that would just
// block on the lock.
export function isLocked() {
    const lock = readLock();
    return Boolean(lock && !isStale(lock));
}

// For the status panel: who holds it, since when, and whether it looks stale.
export function lockInfo() {
    const lock = readLock();
    if (!lock) return null;
    return { pid: lock.pid, at: lock.at, stale: isStale(lock), mine: lock.pid === process.pid };
}

// Run fn (sync or async) while holding the pipeline lock. Throws when the lock
// cannot be acquired within timeoutMs. UI writes use a short timeout so the
// operator sees "流水线正忙" instead of a hanging request.
export async function withLock(fn, { timeoutMs = 30_000, pollMs = 250 } = {}) {
    const deadline = Date.now() + timeoutMs;
    while (!acquire()) {
        if (Date.now() >= deadline) {
            const holder = readLock();
            throw new Error(
                `pipeline is busy: lock held by pid ${holder?.pid ?? '?'} since ${holder?.at ?? '?'}`,
            );
        }
        await new Promise((r) => setTimeout(r, pollMs));
    }
    try {
        return await fn();
    } finally {
        try {
            unlinkSync(lockFile());
        } catch {
            /* already gone */
        }
    }
}
