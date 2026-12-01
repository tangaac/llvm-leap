// Internal GitLab client (review platform): push ai/* branches, create MRs,
// poll MR notes for review comments, close MRs.
// Token: GITLAB_TOKEN env or ~/.llvm-pipeline-gitlab-token (PAT with api + write_repository).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { config } from './config.js';
import { record as recordHealth } from './health.js';

export function readGitlabToken() {
    const envTok = process.env.GITLAB_TOKEN;
    if (envTok) return envTok;
    try {
        return readFileSync(homedir() + '/.llvm-pipeline-gitlab-token', 'utf8').trim() || null;
    } catch {
        return null;
    }
}

export function gitlabConfigured() {
    return Boolean(config.gitlabUrl && config.gitlabProject && readGitlabToken());
}

const apiBase = () => `${config.gitlabUrl}/api/v4`;
const projectId = () => encodeURIComponent(config.gitlabProject);

async function glJson(method, path, body) {
    const token = readGitlabToken();
    if (!token)
        throw new Error(
            'GitLab token missing: set GITLAB_TOKEN env or ~/.llvm-pipeline-gitlab-token (PAT scope: api + write_repository)',
        );
    let res;
    try {
        res = await fetch(apiBase() + path, {
            method,
            headers: { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(60_000),
        });
    } catch (err) {
        recordHealth('gitlab_api', false, `${method} ${path}: ${err.message}`); // L8: transport failures count too
        throw err;
    }
    const text = await res.text();
    if (!res.ok) {
        const msg =
            `GitLab ${method} ${path} -> ${res.status}: ${text.slice(0, 300)}` +
            (res.status === 404
                ? ` (does project ${config.gitlabProject} exist and is the token valid?)`
                : '');
        recordHealth('gitlab_api', false, msg);
        throw new Error(msg);
    }
    recordHealth('gitlab_api', true);
    return text ? JSON.parse(text) : null;
}

export async function getProject() {
    return glJson('GET', `/projects/${projectId()}`);
}

// Forward-mode sync (mirror abandoned 2026-11-24): GitLab main = upstream main exactly.
// The pipeline machine fetches upstream (see git.js) and force-pushes the cached ref here.
// First push transfers full LLVM main (GBs, one-time); later pushes are incremental.
export function pushMainToGitlab() {
    const token = readGitlabToken();
    if (!token)
        throw new Error('GitLab token missing: set GITLAB_TOKEN or ~/.llvm-pipeline-gitlab-token');
    const url = new URL(config.gitlabUrl);
    const remote = `${url.protocol}//oauth2:${encodeURIComponent(token)}@${url.host}/${config.gitlabProject}.git`;
    execFileSync(
        'git',
        [
            '-C',
            config.mainCheckout,
            'push',
            '--force',
            remote,
            'refs/pipeline/upstream-main:refs/heads/main',
        ],
        {
            encoding: 'utf8',
            timeout: 1_800_000,
            maxBuffer: 64 * 1024 * 1024,
        },
    );
}

// --- Branch push (the only direct branch write; ai/* only, enforced by usage) ---

export function pushBranch({ worktree, branch }) {
    const token = readGitlabToken();
    if (!token)
        throw new Error('GitLab token missing: set GITLAB_TOKEN or ~/.llvm-pipeline-gitlab-token');
    if (!branch.startsWith('ai/'))
        throw new Error(`refusing to push non-ai branch ${branch} (agreed Q4)`);
    const url = new URL(config.gitlabUrl);
    const remote = `${url.protocol}//oauth2:${encodeURIComponent(token)}@${url.host}/${config.gitlabProject}.git`;
    execFileSync(
        'git',
        ['-C', worktree, 'push', remote, `${branch}:${branch}`, '--force-with-lease'],
        {
            encoding: 'utf8',
            timeout: 600_000,
            maxBuffer: 64 * 1024 * 1024,
        },
    );
}

// --- Merge requests ---------------------------------------------------------

export async function createMR({ branch, title, body }) {
    const mr = await glJson('POST', `/projects/${projectId()}/merge_requests`, {
        source_branch: branch,
        target_branch: config.gitlabTargetBranch,
        title,
        description: body,
        remove_source_branch: false,
    });
    return { number: mr.iid, url: mr.web_url };
}

export async function getMR(iid) {
    const mr = await glJson('GET', `/projects/${projectId()}/merge_requests/${iid}`);
    return { state: mr.state, title: mr.title, url: mr.web_url, source_branch: mr.source_branch };
}

// Open MR for a source branch, if any (create_mr idempotency in effects.js).
export async function findOpenMRByBranch(branch) {
    const mrs = await glJson(
        'GET',
        `/projects/${projectId()}/merge_requests?source_branch=${encodeURIComponent(branch)}&state=opened&per_page=20`,
    );
    const mr = (mrs ?? [])[0];
    return mr ? { number: mr.iid, url: mr.web_url } : null;
}

export async function closeMR(iid, comment) {
    if (comment)
        await glJson('POST', `/projects/${projectId()}/merge_requests/${iid}/notes`, {
            body: comment,
        });
    await glJson('PUT', `/projects/${projectId()}/merge_requests/${iid}`, { state_event: 'close' });
}

// Pure note filter (unit-tested in tests/notes.spec.js). System notes (status
// changes) never drive revision rounds; neither do the pipeline's own CI-account
// notes — jwangkun-fork lesson: an agent must never be woken by its own output.
// close_mr's reason note is ALREADY posted as the CI account, and any future
// "pipeline posts progress" feature would otherwise self-trigger revisions.
export function filterNewNotes(notes, sinceIso, ciLogin) {
    const ci = String(ciLogin ?? '')
        .trim()
        .toLowerCase();
    return (notes ?? [])
        .filter((n) => !n.system)
        .filter(
            (n) =>
                ci === '' ||
                String(n.author?.username ?? '')
                    .trim()
                    .toLowerCase() !== ci,
        )
        .filter((n) => new Date(n.created_at) > new Date(sinceIso))
        .map((n) => ({ author: n.author?.username ?? 'reviewer', at: n.created_at, body: n.body }));
}

// New human notes since a timestamp (agreed Q5/Q16); see filterNewNotes.
// Newest page first (sort=desc, 2026-11-27): with sort=asc+per_page=100 an MR that
// ever exceeds 100 total notes would stop seeing NEW notes entirely (close_mr's
// reason notes accumulate). The 100 newest notes are far beyond any review window;
// a window containing >100 brand-new notes would need real pagination, which no
// caller can produce. Reversed at the end so callers keep chronological order.
export async function listNewMRNotes(iid, sinceIso) {
    const notes = await glJson(
        'GET',
        `/projects/${projectId()}/merge_requests/${iid}/notes?sort=desc&order_by=created_at&per_page=100`,
    );
    return filterNewNotes(notes, sinceIso, config.ciBotLogin).reverse();
}
