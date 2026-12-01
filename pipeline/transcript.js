// Role-agent session transcripts (design-v4 §4 C1「看」).
//
// WHY: the pipeline's role agents (gate / worker / checker) run as subagent
// children of the tick session. Until now we archived only the input package
// and the final structured verdict, so the operator could not see WHAT the
// agent did — the "black box" complaint. DSH keeps every child session's
// durable event log (reasoning, tool calls, tool results); we now capture it.
//
// HOW: the child session is DISPOSED when the activation settles, so reading
// it afterwards finds nothing. We therefore capture the event stream LIVE
// (ctx.on('session/event')) for the sessions we named ourselves, and write it
// to issues/<N>/sessions/<sessionId>.jsonl. The role runner then renders that
// file into the session archive (issues/<N>/sessions/<role>-r<N>-<stamp>.md).
//
// Only sessions whose id starts with SESSION_PREFIX are captured — the user's
// own DSH sessions are never touched.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { issueDir } from './config.js';
import { redactSessionText, validSessionId, validSessionKey } from './session-evidence.js';

// Session ids we mint for role agents: llvm-issue-<number>-<role>-r<round>-<salt>
export const SESSION_PREFIX = 'llvm-issue-';

const MAX_TEXT = 1500;
const MAX_EVENTS = 4000;

// The issue number encoded in a session id, or null for ids we do not own.
export function issueNumberOf(sessionId) {
    const m = /^llvm-issue-(\d+)-/.exec(String(sessionId ?? ''));
    return m ? Number(m[1]) : null;
}

// A unique session id for one role run. The salt keeps a retried round from
// colliding with an existing session (the session store rejects a duplicate id).
export function sessionIdFor(number, role, round, salt) {
    return `${SESSION_PREFIX}${number}-${role}-r${round ?? 0}-${salt}`;
}

// --- live capture -------------------------------------------------------------

// The last event sequence written per session. Two listeners (the plugin scope
// and the parent agent's scope) may see the same event; the sequence number
// tells them apart, so an event is never written twice.
const lastSeq = new Map();

function writeEvent(sessionId, record) {
    const key = /^llvm-issue-(\d+|wi_[a-f0-9]{32})-/.exec(sessionId)?.[1];
    if (!key || !validSessionId(sessionId)) return;
    const seq = record?.seq;
    if (typeof seq === 'number') {
        const prev = lastSeq.get(sessionId);
        if (prev !== undefined && seq <= prev) return;
        lastSeq.set(sessionId, seq);
    }
    try {
        const dir = path.join(issueDir(key), 'sessions');
        mkdirSync(dir, { recursive: true });
        appendFileSync(
            path.join(dir, `${sessionId}.jsonl`),
            JSON.stringify(record, (key, value) => {
                if (/^(?:access_?token|api_?key|authorization|password|secret|token)$/i.test(key))
                    return '[redacted]';
                return typeof value === 'string' ? redactSessionText(value) : value;
            }) + '\n',
            { mode: 0o600 },
        );
    } catch {
        /* capture must never break a run */
    }
}

// Attach the capture listeners to one context. Returns a disposer.
//
// We attach TWICE on purpose: once on the plugin scope (installed at boot) and
// once on the parent agent's scope (per role run). Scope filtering may hide a
// child session from one of them; the sequence-number dedupe makes the overlap
// harmless.
export function attachSessionCapture(ctx) {
    if (!ctx || typeof ctx.on !== 'function') return () => {};
    const disposers = [];
    try {
        disposers.push(
            ctx.on('session/created', (session) => {
                const id = String(session?.id ?? '');
                if (!id.startsWith(SESSION_PREFIX)) return;
                const header = session?.header ?? {};
                writeEvent(id, {
                    type: 'session/created',
                    seq: -1, // before every logged event; keeps the two scopes from writing it twice
                    time: Date.now(),
                    data: {
                        cwd: header.cwd ?? null,
                        parent: header.parentSession ?? null,
                        preset: header.agentPreset ?? null,
                        origin: header.origin ?? null,
                    },
                });
            }),
        );
        disposers.push(
            ctx.on('session/event', (session, event) => {
                const id = String(session?.id ?? '');
                if (!id.startsWith(SESSION_PREFIX)) return;
                writeEvent(id, {
                    type: event?.type ?? 'unknown',
                    seq: event?.seq,
                    time: event?.time ?? Date.now(),
                    data: event?.data ?? null,
                });
            }),
        );
    } catch {
        /* a context without the session service simply captures nothing */
    }
    return () => {
        for (const d of disposers) {
            try {
                d();
            } catch {
                /* already gone */
            }
        }
    };
}

// Install the host-side listener. Called once from the plugin entry (index.js).
export function installTranscriptCapture(ctx) {
    ctx.effect(() => {
        attachSessionCapture(ctx);
    }, 'llvm-pipeline: role session transcript capture');
}

// --- reading ------------------------------------------------------------------

// The role and round encoded in a session id, or nulls for ids we do not own.
export function roleOf(sessionId) {
    const m = /^llvm-issue-(\d+|wi_[a-f0-9]{32})-([A-Za-z0-9_.-]+)-r(\d+)-[A-Za-z0-9_-]+$/.exec(
        String(sessionId ?? ''),
    );
    return m
        ? { number: /^\d+$/.test(m[1]) ? Number(m[1]) : null, role: m[2], round: Number(m[3]) }
        : null;
}

// The metadata the client needs to deep-link into a role session: who the
// parent session is (the tick session that ran the role), the subagent mode
// (continuable → the human may keep talking to it) and a human label.
//
// Everything is read from the captured header events — no extra state, and it
// keeps working for sessions captured before this function existed.
export function readSessionMeta(number, sessionId, events = readTranscript(number, sessionId)) {
    const owned = roleOf(sessionId);
    const meta = {
        id: String(sessionId),
        role: owned?.role ?? null,
        round: owned?.round ?? null,
        label: null,
        title: null,
        parent: null,
        mode: null,
        cwd: null,
        started_at: null,
        events: events.length,
    };
    for (const ev of events) {
        const d = ev?.data ?? {};
        if (ev?.type === 'session/created') {
            meta.parent = d.parent ?? meta.parent;
            if (d.cwd) meta.cwd = redactSessionText(d.cwd);
            const stamp = new Date(ev.time ?? NaN);
            if (Number.isFinite(stamp.getTime())) meta.started_at = stamp.toISOString();
        } else if (ev?.type === 'subagent/descriptor') {
            if (d.label) meta.label = redactSessionText(d.label);
            meta.mode = d.mode ?? meta.mode;
        } else if (ev?.type === 'session/title') {
            if (d.title) meta.title = redactSessionText(d.title);
        }
    }
    return meta;
}

// The navigation target the DSH client understands: a child session is
// addressed through its DIRECT parent (the tick session), with the subagent
// mode it was created in.
export function deepLinkTarget(meta) {
    if (!meta?.id) return null;
    if (!meta.parent) return meta.id;
    return {
        parentSessionId: meta.parent,
        childSessionId: meta.id,
        mode: meta.mode === 'one-shot' ? 'one-shot' : 'continuable',
    };
}

// The captured events of one role session (may be empty when the provider
// ignored our session id — e.g. an external backend that mints its own).
export function readTranscript(number, sessionId) {
    if (!validSessionKey(number) || !validSessionId(sessionId)) return [];
    const p = path.join(issueDir(number), 'sessions', `${sessionId}.jsonl`);
    try {
        if (!existsSync(p)) return [];
        const out = [];
        for (const line of readFileSync(p, 'utf8').split('\n')) {
            if (!line.trim()) continue;
            try {
                out.push(JSON.parse(line));
            } catch {
                /* skip a torn line */
            }
            if (out.length >= MAX_EVENTS) break;
        }
        return out;
    } catch {
        return [];
    }
}

// --- rendering ----------------------------------------------------------------

const clip = (text, max = MAX_TEXT) => {
    const t = String(text ?? '');
    if (t.length <= max) return t;
    return `${t.slice(0, max)}\n…（已截断，全文 ${t.length} 字符，见同名 .jsonl）`;
};

const textOf = (content) =>
    (Array.isArray(content) ? content : [])
        .map((c) => (typeof c === 'string' ? c : (c?.text ?? '')))
        .filter(Boolean)
        .join('\n');

// Render the event stream as a human-readable timeline: what the agent thought,
// which tools it called, and what came back.
export function renderTimeline(events, { maxText = MAX_TEXT } = {}) {
    const out = [];
    const clipTo = (s) => clip(s, maxText);
    for (const ev of events ?? []) {
        const d = ev?.data ?? {};
        switch (ev?.type) {
            case 'session/created':
                out.push(
                    `- 会话建立 · 工作目录 \`${d.cwd ?? '?'}\`${d.preset ? ` · preset \`${d.preset}\`` : ''}`,
                );
                break;
            case 'user/message': {
                const text = textOf(d.content).trim();
                if (text) out.push(`**用户消息**\n\n${clipTo(text)}`);
                break;
            }
            case 'assistant/message': {
                for (const c of d.message?.content ?? []) {
                    if (c?.type === 'reasoning' && c.text) {
                        out.push(`> **思考**\n>\n> ${clipTo(c.text).split('\n').join('\n> ')}`);
                    } else if (c?.type === 'text' && c.text) {
                        out.push(`**助手**\n\n${clipTo(c.text)}`);
                    }
                }
                break;
            }
            case 'tool/call':
                out.push(
                    `**工具** \`${d.name ?? '?'}\`\n\n\`\`\`json\n${clipTo(d.arguments ?? '')}\n\`\`\``,
                );
                break;
            case 'tool/result': {
                const text = textOf(d.message?.content);
                out.push(
                    `↩ **结果**${d.error ? '（出错）' : ''}\n\n\`\`\`\n${clipTo(text)}\n\`\`\``,
                );
                break;
            }
            case 'job/settled':
            case 'job/registered':
                break; // background jobs are noise in the transcript
            default:
                break;
        }
    }
    return out.join('\n\n');
}
