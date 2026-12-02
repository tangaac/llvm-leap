import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

// Parse standard SKILL.md frontmatter (compatible with Pi / Codex / Claude Code).
export function parseSkillMarkdown(raw, { filePath = null, fallbackName = null } = {}) {
    const text = String(raw ?? '');
    const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
    const meta = {};
    let body = text.trim();
    if (match) {
        body = match[2].trim();
        let currentKey = null;
        for (const line of match[1].split(/\r?\n/)) {
            const listItem = /^\s*-\s+(.+)$/.exec(line);
            if (listItem && currentKey) {
                if (!Array.isArray(meta[currentKey])) meta[currentKey] = [];
                meta[currentKey].push(listItem[1].trim().replace(/^["']|["']$/g, ''));
                continue;
            }
            const kv = /^([a-zA-Z0-9_-]+):\s*(.*)$/.exec(line);
            if (!kv) continue;
            const key = kv[1].trim();
            const val = kv[2].trim();
            currentKey = key;
            if (!val) {
                meta[key] = [];
            } else if (val.startsWith('[') && val.endsWith(']')) {
                meta[key] = val
                    .slice(1, -1)
                    .split(',')
                    .map((s) => s.trim().replace(/^["']|["']$/g, ''))
                    .filter(Boolean);
            } else if (val === 'true' || val === 'false') {
                meta[key] = val === 'true';
            } else {
                meta[key] = val.replace(/^["']|["']$/g, '');
            }
        }
    }
    const asArray = (v) =>
        Array.isArray(v)
            ? v.map(String)
            : typeof v === 'string' && v.trim()
              ? v.split(',').map((s) => s.trim()).filter(Boolean)
              : [];
    const name = String(meta.name ?? fallbackName ?? 'unnamed-skill').trim();
    return {
        id: name,
        name,
        description: String(meta.description ?? '').trim(),
        roles: asArray(meta.roles),
        paths: asArray(meta.paths),
        keywords: asArray(meta.keywords).map((k) => k.toLowerCase()),
        pack: meta.pack ? String(meta.pack) : null,
        always: meta.always === true,
        source_path: filePath,
        content: body,
    };
}

export function discoverSkillsInDir(baseDir) {
    if (!baseDir || !existsSync(baseDir)) return [];
    const skillsDir = path.join(baseDir, '.agents', 'skills');
    if (!existsSync(skillsDir)) return [];
    const discovered = [];
    for (const entry of readdirSync(skillsDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const skillFile = path.join(skillsDir, entry.name, 'SKILL.md');
        if (!existsSync(skillFile)) continue;
        try {
            const raw = readFileSync(skillFile, 'utf8');
            discovered.push(
                parseSkillMarkdown(raw, {
                    filePath: skillFile,
                    fallbackName: entry.name,
                }),
            );
        } catch {
            // Skip unreadable skill files without blocking discovery
        }
    }
    return discovered;
}

const BUILTIN_SKILLS = [
    {
        id: 'repo-triage-protocol',
        name: 'repo-triage-protocol',
        description: 'Structured root-cause analysis and minimal reproduction planning for any Git repository.',
        roles: ['tech_lead', 'llvm_tech_lead', 'triage_engineer'],
        paths: [],
        keywords: ['bug', 'crash', 'regression', 'failure', 'triage', 'issue'],
        pack: null,
        always: false,
        source_path: 'builtin:repo-triage-protocol',
        content:
            'Before proposing edits, identify the exact failing symbol/module, list minimal reproduction commands, state root-cause hypotheses with file:line references, and define concrete verification checks.',
    },
    {
        id: 'safe-patch-discipline',
        name: 'safe-patch-discipline',
        description: 'Minimal, focused diff hygiene and mandatory post-edit test verification.',
        roles: ['software_engineer', 'loongarch_backend_engineer', 'implementation_engineer'],
        paths: [],
        keywords: ['fix', 'implement', 'patch', 'refactor'],
        pack: null,
        always: true,
        source_path: 'builtin:safe-patch-discipline',
        content:
            'Keep changes strictly scoped to the work item. Never run git commit or git push. After your final edit, execute the configured verification gate and include observed test evidence.',
    },
    {
        id: 'independent-review-checklist',
        name: 'independent-review-checklist',
        description: 'Severity-calibrated code review focusing on correctness, edge cases, security, and test coverage.',
        roles: ['independent_reviewer', 'security_reviewer'],
        paths: [],
        keywords: ['review', 'audit', 'security', 'patchset'],
        pack: null,
        always: false,
        source_path: 'builtin:independent-review-checklist',
        content:
            'Inspect the diff against the pinned base commit. Verify boundary conditions, error handling, resource cleanup, and regression test coverage. Only report concrete, evidence-backed findings.',
    },
];

function pathMatches(pattern, filePath) {
    const p = String(pattern ?? '').trim();
    const f = String(filePath ?? '').trim();
    if (!p || !f) return false;
    if (p.includes('*')) {
        const regex = new RegExp(
            '^' +
                p
                    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
                    .replace(/\*\*/g, '.*')
                    .replace(/\*/g, '[^/]*') +
                '$',
        );
        return regex.test(f);
    }
    return f.includes(p);
}

export class SkillRegistry {
    #skills = new Map();
    #roots = new Set();

    constructor({ roots = [], includeBuiltins = true } = {}) {
        if (includeBuiltins) {
            for (const s of BUILTIN_SKILLS) this.register(s);
        }
        for (const root of roots) this.addRoot(root);
    }

    register(skill) {
        if (!skill?.name) throw new Error('skill name is required');
        this.#skills.set(skill.name, { ...skill, id: skill.id ?? skill.name });
        return skill;
    }

    addRoot(dir) {
        if (!dir) return [];
        const resolved = path.resolve(dir);
        this.#roots.add(resolved);
        const found = discoverSkillsInDir(resolved);
        for (const s of found) this.register(s);
        return found;
    }

    reload() {
        for (const root of this.#roots) {
            for (const s of discoverSkillsInDir(root)) this.register(s);
        }
        return this.list();
    }

    get(name) {
        return this.#skills.get(name) ?? null;
    }

    list({ role = null, packId = null } = {}) {
        return [...this.#skills.values()].filter((s) => {
            if (packId && s.pack && s.pack !== packId) return false;
            if (role && s.roles.length > 0 && !s.roles.includes(role)) return false;
            return true;
        });
    }

    match({ role = null, taskType = null, text = '', files = [], packId = null, explicitNames = [] } = {}) {
        const lowerText = String(text ?? '').toLowerCase();
        const fileList = Array.isArray(files) ? files : [];
        const explicitSet = new Set(Array.isArray(explicitNames) ? explicitNames : []);
        const matched = [];
        for (const skill of this.#skills.values()) {
            if (packId && skill.pack && skill.pack !== packId) continue;
            const reasons = [];
            if (explicitSet.has(skill.name)) reasons.push('explicit');
            if (skill.always) reasons.push('always');
            if (role && skill.roles.length > 0 && skill.roles.includes(role)) reasons.push(`role:${role}`);
            if (taskType && skill.roles.length > 0 && skill.roles.includes(taskType))
                reasons.push(`task:${taskType}`);
            if (
                skill.paths.length > 0 &&
                fileList.some((f) => skill.paths.some((pat) => pathMatches(pat, f)))
            ) {
                reasons.push('path_match');
            }
            if (
                skill.keywords.length > 0 &&
                skill.keywords.some((kw) => kw && lowerText.includes(kw))
            ) {
                reasons.push('keyword_match');
            }
            if (reasons.length > 0) {
                // Respect role scoping when explicit roles are declared and no explicit override was requested
                if (
                    role &&
                    skill.roles.length > 0 &&
                    !skill.roles.includes(role) &&
                    !explicitSet.has(skill.name)
                ) {
                    continue;
                }
                matched.push({ ...skill, matched_by: reasons });
            }
        }
        return matched;
    }
}
