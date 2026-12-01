// Role prompt loader (design-v2 §4 / design-v3 §3, Q24-B): one file per role under
// pipeline/prompts/. Files are code-level assets (git-versioned); edits take effect on
// the next agent start, no restart needed (short mtime cache). Missing file falls back
// to a minimal built-in so a bad edit can never wedge the pipeline.
//
// Mode sections (design-v3 step 4, E4): a role file may contain `<!-- mode: name -->`
// markers splitting the body into variants (worker: fix | revise; checker: fix |
// rescue). renderPrompt(role, { mode, ... }) returns the shared head + the requested
// section. A file without markers renders whole (gate.md). All HTML comments are
// stripped before the text reaches the model.
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const PROMPTS_DIR = path.dirname(fileURLToPath(import.meta.url)) + '/prompts';

// Minimal degraded-mode templates (used only if a role file is missing/broken).
const FALLBACKS = {
    gate:
        'Decide whether the upstream issue qualifies for automated LoongArch repair. ' +
        'Issue: {{issue_json}}\nCandidates: {{candidate_prs_json}}\nGate: {{gate_note}}',
    worker:
        'Work ONLY in {{worktree}}. Investigate, implement the smallest correct patch, ' +
        'and run the lit gate ({{lit_target}}, build dir {{build_dir}}). ' +
        'Issue: {{issue_json}}\nComments: {{comments_json}}\nContext: {{context_json}}',
    checker:
        'Independently verify the patch in {{worktree}}: rerun the lit gate and review ' +
        'the diff. Issue: {{issue_json}}\nConclusion and evidence: {{conclusion_json}}\n' +
        'Rescue note: {{rescue_note}}',
};

export const ROLES = Object.keys(FALLBACKS); // gate | worker | checker (design-v3 §3)

const cache = new Map(); // role -> { mtime, text }
const CACHE_MS = 2000;

function fileMtime(file) {
    try {
        return statSync(file).mtimeMs;
    } catch {
        return -1;
    }
}

function stripComments(text) {
    return text.replace(/<!--[\s\S]*?-->/g, '').trim();
}

// Split a template into its shared head and mode sections. `<!-- mode: x -->` markers
// are consumed here; everything else passes through for per-section comment stripping.
function splitModes(text) {
    const marker = /<!--\s*mode:\s*(\w+)\s*-->/g;
    const modes = {};
    const first = marker.exec(text);
    if (!first) return { head: text, modes };
    const head = text.slice(0, first.index);
    let name = first[1];
    let start = first.index + first[0].length;
    let m;
    while ((m = marker.exec(text))) {
        modes[name] = text.slice(start, m.index);
        name = m[1];
        start = m.index + m[0].length;
    }
    modes[name] = text.slice(start);
    return { head, modes };
}

// Load the raw template for a role (mtime-cached, comments intact — modes live in them).
export function loadPromptTemplate(role) {
    const file = path.join(PROMPTS_DIR, `${role}.md`);
    const mtime = fileMtime(file);
    const hit = cache.get(role);
    if (hit && hit.mtime === mtime) return hit.text;
    let text;
    try {
        text = readFileSync(file, 'utf8');
    } catch {
        text = FALLBACKS[role] ?? '';
    }
    cache.set(role, { mtime, text });
    return text;
}

// Render: shared head + the requested mode section (whole file if no sections),
// comments stripped, then {{placeholder}} replaced with vars[name].
export function renderPrompt(role, vars = {}) {
    return renderPromptWithSource(role, vars).prompt;
}

export function renderPromptWithSource(role, vars = {}) {
    const template = loadPromptTemplate(role);
    const { head, modes } = splitModes(template);
    let body;
    if (!Object.keys(modes).length) {
        body = head; // no sections — render whole (gate.md)
    } else {
        const section = modes[vars.mode];
        if (!section) {
            throw new Error(
                `prompt ${role}.md has mode sections but none matches mode=${vars.mode ?? '(none)'}; available: ${Object.keys(modes).join(', ')}`,
            );
        }
        body = head + '\n\n' + section;
    }
    const prompt = stripComments(body).replace(/\{\{(\w+)\}\}/g, (m0, name) => {
        const v = vars[name];
        return v === undefined || v === null ? '' : String(v);
    });
    return {
        prompt,
        promptSource: {
            path: `pipeline/prompts/${role}.md`,
            version: createHash('sha256').update(template).digest('hex'),
            mode: vars.mode ?? null,
        },
    };
}

// Which roles have files (for the UI workshop page / status).
export function listPromptRoles() {
    return ROLES.map((role) => {
        const file = path.join(PROMPTS_DIR, `${role}.md`);
        const mtime = fileMtime(file);
        return {
            role,
            file,
            exists: mtime >= 0,
            mtime: mtime >= 0 ? new Date(mtime).toISOString() : null,
        };
    });
}

// Read a role's raw file text for UI display (read-only, Q29-A) — comments included,
// so the workshop page shows the mode markers and human docs.
export function readPromptSource(role) {
    try {
        return readFileSync(path.join(PROMPTS_DIR, `${role}.md`), 'utf8');
    } catch {
        return null;
    }
}
