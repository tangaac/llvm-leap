// Pipeline memory (dsbot-lessons §1.8, simplified four-reads v1):
//   常驻  — pinned entries ride every role prompt (frozen at read time)
//   增量  — everything else is appended by the operator / tick housekeeping
//   召回  — keyword-overlap scoring against the issue title/context, capped
//   按需  — llvm_pipeline_memory tool (list/add/retire/restore)
//
// Storage: <pipelineHome>/memory.json (active entries) and memory-retired.jsonl
// (soft archive — retirement is undoable, nothing is ever hard-deleted here).
// Entry: { id, text, source, at, until?, pinned?, hits? }
//   until  — ISO date; an expired entry is gc-ed into the archive (built-in
//            expiry so "该问题在 v21.1 已修，等发版" 类条目不会烂在常驻里)
//   pinned — survives the 40-entry cap and expiry gc; only explicit retire moves it
//
// Economy (DS-Bot lesson: token 额度是稀缺资源): injection is capped — pinned ≤3,
// recalled ≤5, each entry ≤240 chars. A big memory never silently eats the
// role prompts; pruning happens at write time (oldest non-pinned retires first).
import {
    readFileSync,
    writeFileSync,
    appendFileSync,
    existsSync,
    renameSync,
    mkdirSync,
} from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { randomUUID } from 'node:crypto';

const MEMORY_CAP = 40;
const TEXT_CAP = 240;
const PINNED_INJECT = 3;
const RECALL_INJECT = 5;

// Test seam: redirect both files (production: config.pipelineHome).
let storeDir = null;
export function setMemoryDir(p) {
    storeDir = p;
}
const dir = () => storeDir ?? config.pipelineHome;
const activeFile = () => path.join(dir(), 'memory.json');
const retiredFile = () => path.join(dir(), 'memory-retired.jsonl');

function loadActive() {
    try {
        const j = JSON.parse(readFileSync(activeFile(), 'utf8'));
        return Array.isArray(j.entries) ? j.entries : [];
    } catch {
        return [];
    }
}
function saveActive(entries) {
    mkdirSync(dir(), { recursive: true });
    const tmp = activeFile() + '.tmp';
    writeFileSync(tmp, JSON.stringify({ entries }, null, 2) + '\n');
    renameSync(tmp, activeFile());
}
function archive(entry) {
    try {
        mkdirSync(dir(), { recursive: true });
        appendFileSync(retiredFile(), JSON.stringify(entry) + '\n');
    } catch {
        /* archiving must never break the pipeline */
    }
}
export function loadRetired() {
    try {
        return readFileSync(retiredFile(), 'utf8')
            .split('\n')
            .filter(Boolean)
            .map((l) => {
                try {
                    return JSON.parse(l);
                } catch {
                    return null;
                }
            })
            .filter(Boolean);
    } catch {
        return [];
    }
}

const expired = (e) => e.until && new Date(e.until).getTime() <= Date.now();
const byRecency = (a, b) => String(b.at).localeCompare(String(a.at));

// gc: expired entries (unpinned only) move to the archive. Cheap, run on write.
function gc(entries) {
    const keep = [],
        gone = [];
    for (const e of entries) (expired(e) && !e.pinned ? gone : keep).push(e);
    for (const e of gone) archive(e);
    return keep;
}

export function appendMemory(text, { source = 'operator', until = null, pinned = false } = {}) {
    const t = String(text ?? '').trim();
    if (!t) return { ok: false, why: '记忆内容为空' };
    let entries = gc(loadActive());
    const e = {
        id: `mem-${Date.now().toString(36)}-${randomUUID().slice(0, 4)}`,
        text: t.slice(0, TEXT_CAP),
        source,
        at: new Date().toISOString(),
        ...(until ? { until } : {}),
        ...(pinned ? { pinned: true } : {}),
    };
    // 近似去重：一字不差的旧条目不再追加（内容级去重交给召回排序）
    if (entries.some((x) => x.text === e.text)) return { ok: false, why: '已存在相同条目' };
    entries.push(e);
    // cap: 腾位淘汰最老的未固定条目 → 软归档（DS-Bot 写入腾位规则的简化版）
    if (entries.length > MEMORY_CAP) {
        const evictable = entries
            .filter((x) => !x.pinned)
            .sort((a, b) => String(a.at).localeCompare(String(b.at))); // oldest first
        for (const e2 of evictable.slice(0, entries.length - MEMORY_CAP)) {
            entries = entries.filter((x) => x.id !== e2.id);
            archive(e2);
        }
    }
    saveActive(entries);
    return { ok: true, entry: e };
}

// 常驻 read: pinned first (stable order by at desc), then everything still alive.
export function readMemory() {
    const entries = gc(loadActive());
    const pinned = entries.filter((e) => e.pinned).sort(byRecency);
    const rest = entries.filter((e) => !e.pinned).sort(byRecency);
    return { pinned, rest };
}

const tokens = (s) =>
    String(s ?? '')
        .toLowerCase()
        .split(/[^a-z0-9\u4e00-\u9fa5]+/)
        .filter((t) => t.length > 1);

// 召回: term-overlap scoring (BM25 简化为词命中数). Query = issue title + triage
// coordinates. Score 0 entries are not "recalled" — silence beats noise.
export function recallMemory(query, { limit = RECALL_INJECT } = {}) {
    const { pinned, rest } = readMemory();
    const q = tokens(query);
    if (q.length === 0) return { pinned: pinned.slice(0, PINNED_INJECT), recalled: [] };
    const scored = rest
        .map((e) => {
            const t = new Set(tokens(e.text));
            let hits = 0;
            for (const tok of new Set(q)) if (t.has(tok)) hits++;
            return { e, hits };
        })
        .filter((x) => x.hits > 0)
        .sort((a, b) => b.hits - a.hits);
    for (const x of scored) x.e.hits = x.hits; // visible in the tool output
    return {
        pinned: pinned.slice(0, PINNED_INJECT),
        recalled: scored.slice(0, limit).map((x) => x.e),
    };
}

// Prompt injection block ({{memory_md}}): fixed shape so role prompts can
// reference it unconditionally; empty memory renders a quiet one-liner.
export function memoryBlock(query) {
    const { pinned, recalled } = recallMemory(query);
    const lines = [];
    for (const e of pinned) lines.push(`- [常驻] ${e.text}`);
    for (const e of recalled) lines.push(`- [相关×${e.hits ?? 0}] ${e.text}`);
    if (lines.length === 0) return '(memory: no relevant entries)';
    return lines.join('\n');
}

export function retireMemory(id) {
    const entries = loadActive();
    const e = entries.find((x) => x.id === id);
    if (!e) return { ok: false, why: `没有这条记忆：${id}` };
    saveActive(entries.filter((x) => x.id !== id));
    archive(e);
    return { ok: true, entry: e };
}

export function restoreMemory(id) {
    const e = loadRetired().find((x) => x.id === id);
    if (!e) return { ok: false, why: `归档里没有这条记忆：${id}` };
    const entries = gc(loadActive()).filter((x) => x.id !== id);
    entries.push(e);
    saveActive(entries);
    // 可撤销 = 从归档里真正移除，避免 restore 两次产生重复
    try {
        const rest = loadRetired().filter((x) => x.id !== id);
        const tmp = retiredFile() + '.tmp';
        writeFileSync(
            tmp,
            rest.map((r) => JSON.stringify(r)).join('\n') + (rest.length ? '\n' : ''),
        );
        renameSync(tmp, retiredFile());
    } catch {
        /* best effort */
    }
    return { ok: true, entry: e };
}

// For the operator tool output.
export function memorySummary() {
    const { pinned, rest } = readMemory();
    return {
        pinned: pinned.length,
        active: rest.length,
        retired: loadRetired().length,
        entries: [...pinned, ...rest],
    };
}
