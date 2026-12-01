import { mkdirSync, readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { issueDir } from './config.js';

export function validSessionKey(key) {
    return /^(?:\d+|wi_[a-f0-9]{32})$/.test(String(key));
}

export function validSessionId(id) {
    return /^[A-Za-z0-9_-][A-Za-z0-9_.-]{0,199}$/.test(String(id));
}

export function redactSessionText(value, { assignments = true } = {}) {
    let text = String(value ?? '');
    for (const [name, secret] of Object.entries(process.env)) {
        if (secret?.length >= 8 && /(?:TOKEN|API_KEY|SECRET|PASSWORD|CREDENTIALS?)$/i.test(name)) {
            text = text.replaceAll(secret, '[redacted]');
        }
    }
    text = text
        .replace(
            /-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?-----END [^-\n]*PRIVATE KEY-----/g,
            '[redacted private key]',
        )
        .replace(/\b(?:gh[pousr]_|github_pat_|glpat-|sk-)[A-Za-z0-9_-]{12,}\b/g, '[redacted]')
        .replace(/\bBearer\s+[A-Za-z0-9._~+\/-]+=*/gi, 'Bearer [redacted]')
        .replace(/(https?:\/\/[^\s/@:]+:)[^\s/@]+(?=@)/gi, '$1[redacted]');
    if (!assignments) return text;
    return text.replace(
        /((?:["']?)(?:[\w-]*[_-])?(?:token|api[_-]?key|secret|password)["']?\s*[:=]\s*)(?:"([^"\n]+)"|'([^'\n]+)'|([^\s,;{}"']+))/gi,
        (_match, prefix, doubleQuoted, singleQuoted) =>
            prefix + (doubleQuoted ? '"[redacted]"' : singleQuoted ? "'[redacted]'" : '[redacted]'),
    );
}

function evidencePath(key, id) {
    if (!validSessionKey(key) || !validSessionId(id)) return null;
    return path.join(issueDir(key), 'sessions', `${id}.evidence.json`);
}

export function sessionUsage(usage) {
    const cached = (usage?.cacheReadTokens ?? 0) + (usage?.cacheWriteTokens ?? 0);
    const fields = {
        input_tokens:
            usage?.input_tokens ??
            usage?.prompt_tokens ??
            (Number.isFinite(usage?.inputTokens) ? usage.inputTokens + cached : undefined),
        output_tokens: usage?.output_tokens ?? usage?.outputTokens ?? usage?.completion_tokens,
        cost_usd: usage?.cost_usd ?? usage?.costUsd,
    };
    const known = Object.entries(fields).filter(
        ([, value]) => Number.isFinite(value) && value >= 0,
    );
    return known.length ? Object.fromEntries(known) : null;
}

export function archiveSessionEvidence(key, id, evidence) {
    const file = evidencePath(key, id);
    if (!file) return;
    const temp = `${file}.${randomUUID()}.tmp`;
    try {
        mkdirSync(path.dirname(file), { recursive: true });
        const { prompt, usage, ...meta } = evidence;
        const snapshot = {
            ...meta,
            usage: sessionUsage(usage),
            prompt: { ...prompt, text: redactSessionText(prompt.text) },
        };
        writeFileSync(temp, JSON.stringify(snapshot), { mode: 0o600 });
        renameSync(temp, file);
    } catch {
        try {
            rmSync(temp, { force: true });
        } catch {
            /* Evidence is best effort. */
        }
    }
}

export function readSessionEvidence(key, id) {
    const file = evidencePath(key, id);
    if (!file) return null;
    try {
        return JSON.parse(readFileSync(file, 'utf8'));
    } catch {
        return null;
    }
}
