// Source adapter (design-v3 §8 E3): internal requirement cards (Q15-A).
// Humans drop .json/.md task cards into <pipelineHome>/inbox/; the poll ingests
// them like upstream issues. Numbers come from a 900000+ namespace that can never
// collide with real GitHub issue numbers.
//
// Source convention: read side only — this module produces discovered-facts for
// engine.js and never writes pipeline state. Its read position IS the filesystem.
//
// Crash-safe ingest (2026-11-27, two-phase commit):
//   phase 1  discover()      — READ-ONLY scan; returns facts + parsed cards.
//                              The ticket's `card_file` claim is stamped onto the
//                              record by engine.discovered(card.fields).
//   phase 2  commit(cards)   — AFTER the state tx has saved: write the issue.json
//                              artifact, then move the card to processed/.
// A crash between the phases heals on the next poll: discover() skips files
// already claimed by a ticket (card_file), backfillArtifacts() rewrites the
// artifact from the card, and commit() finishes the interrupted move. The old
// single-phase flow renamed the file INSIDE the state tx, so a crash between
// rename and save lost the card for good — while the comment claimed otherwise.
// Re-using a card filename after ingest is ignored (the audit copy lives in
// processed/); drop a new filename instead.
import { readdirSync, readFileSync, renameSync, mkdirSync, existsSync } from 'node:fs';
import path from 'node:path';
import { inboxDir, INTERNAL_NUMBER_BASE } from '../config.js';
import { writeIssueFile, readIssueFile } from '../state.js';

// Parse one card file's text into { title, body, url }. Exported for the
// backfill path (same parsing as discovery).
export function parseCard(name, text, isJson) {
    if (isJson) {
        const parsed = JSON.parse(text);
        if (typeof parsed !== 'object' || parsed === null) throw new Error('not an object');
        return {
            title: parsed.title ?? parsed.summary ?? '',
            body: parsed.body ?? parsed.description ?? parsed.reproduction ?? '',
            url: parsed.url,
        };
    }
    const heading = text.match(/^#\s+(.+)$/m);
    return {
        title: heading ? heading[1].trim() : name.replace(/\.md$/i, ''),
        body: text,
        url: undefined,
    };
}

export const inbox = {
    name: 'inbox',

    // Scan the inbox directory WITHOUT touching it. Returns { facts, cards, stale, errors }:
    //   facts   — [{ trigger: {source:'inbox', key}, card: {title, url, event, fields} }]
    //             for the caller to apply through engine.discovered;
    //   cards   — accepted cards (the caller passes them to commit() after the tx);
    //   stale   — claimed tickets whose card file still sits in inbox/ (a commit
    //             interrupted before the rename) — commit() finishes their move;
    //   errors  — unparseable cards (reported, never thrown: one bad card must not
    //             fail the poll — superagent source-failure rule).
    // `state` is the CURRENT pipeline state (read-only peek for numbering + claims).
    discover(state) {
        const dir = inboxDir();
        if (!existsSync(dir)) return { facts: [], cards: [], stale: [], errors: [] };
        mkdirSync(path.join(dir, 'processed'), { recursive: true });
        const inboxTickets = Object.values(state.tickets).filter((t) => t.source === 'inbox');
        const claimed = new Set(inboxTickets.map((t) => t.card_file).filter(Boolean));
        let next = inboxTickets.length
            ? Math.max(...inboxTickets.map((t) => t.number)) + 1
            : INTERNAL_NUMBER_BASE;
        const facts = [],
            cards = [],
            errors = [];
        for (const name of readdirSync(dir)) {
            const file = path.join(dir, name);
            if (!existsSync(file) || !/\.(json|md)$/i.test(name)) continue;
            if (claimed.has(name)) continue; // already ingested (ticket holds the claim)
            let card = { title: '', body: '' };
            try {
                card = parseCard(name, readFileSync(file, 'utf8'), /\.json$/i.test(name));
            } catch (err) {
                errors.push({ file: name, error: String(err.message) });
                continue;
            }
            if (!card.title) {
                errors.push({ file: name, error: 'card has no title' });
                continue;
            }
            const number = next++;
            cards.push({
                number,
                title: card.title,
                body: card.body,
                url: card.url ?? null,
                file: name,
            });
            facts.push({
                trigger: { source: 'inbox', key: number },
                card: {
                    title: card.title,
                    url: card.url ?? null,
                    event: { title: card.title, source: 'internal' },
                    fields: { card_file: name }, // the claim that makes re-scan a no-op
                },
            });
        }
        // Interrupted commits: claimed tickets whose card file never made it to processed/.
        const stale = inboxTickets
            .filter((t) => t.card_file && existsSync(path.join(dir, t.card_file)))
            .map((t) => ({
                number: t.number,
                title: t.title,
                body: null,
                url: t.url ?? null,
                file: t.card_file,
            }));
        return { facts, cards, stale, errors };
    },
};

// Phase 2 (see header): artifact + read-position move. Runs AFTER the state tx
// saved the card_file claim. `body: null` (stale items) skips the artifact —
// backfillArtifacts already restored it from the card. Per-item try/catch: one
// unmovable card must not block the others.
export function commit(items) {
    const dir = inboxDir();
    const processedDir = path.join(dir, 'processed');
    mkdirSync(processedDir, { recursive: true });
    const done = [];
    for (const item of items ?? []) {
        try {
            if (item.body != null) {
                // Artifact (prompt-facing card); on-disk shape keeps source 'internal'
                // (stable artifact shape, unchanged).
                writeIssueFile(item.number, 'issue.json', {
                    number: item.number,
                    title: item.title,
                    body: item.body,
                    url: item.url ?? null,
                    source: 'internal',
                    card_file: item.file,
                });
            }
            const from = path.join(dir, item.file);
            if (existsSync(from)) renameSync(from, path.join(processedDir, item.file));
            done.push({ number: item.number, title: item.title, file: item.file });
        } catch {
            /* reported via the missing artifact on the next poll's backfill */
        }
    }
    return done;
}

// Heal a torn ingest: an inbox ticket whose issue.json artifact is missing gets
// it rewritten from the card file (still in inbox/ or already moved to processed/).
// Pure local IO + artifact write — no pipeline state involved.
export function backfillArtifacts(state) {
    const dir = inboxDir();
    for (const t of Object.values(state.tickets ?? {})) {
        if (t.source !== 'inbox' || !t.card_file) continue;
        if (readIssueFile(t.number, 'issue.json')) continue;
        for (const base of [dir, path.join(dir, 'processed')]) {
            const file = path.join(base, t.card_file);
            if (!existsSync(file)) continue;
            try {
                const card = parseCard(
                    t.card_file,
                    readFileSync(file, 'utf8'),
                    /\.json$/i.test(t.card_file),
                );
                writeIssueFile(t.number, 'issue.json', {
                    number: t.number,
                    title: t.title || card.title,
                    body: card.body,
                    url: t.url ?? card.url ?? null,
                    source: 'internal',
                    card_file: t.card_file,
                });
                break;
            } catch {
                /* card unreadable — the ticket stays artifact-less; triage will fail loudly */
            }
        }
    }
}
