// Upstream (github.com/llvm/llvm-project) issue client. Anonymous REST — discovery needs
// no token (rate limits are ample for 6h polling: a few requests per poll).
// The review platform is the internal GitLab; see gitlab.js.
import { config } from './config.js';
import { record as recordHealth } from './health.js';

const API = 'https://api.github.com';

async function ghJson(path) {
    let res;
    try {
        res = await fetch(API + path, {
            headers: {
                'User-Agent': 'llvm-la-pipeline',
                Accept: 'application/vnd.github+json',
                'X-GitHub-Api-Version': '2022-11-28',
            },
            signal: AbortSignal.timeout(60_000),
        });
    } catch (err) {
        recordHealth('github_api', false, `GET ${path}: ${err.message}`); // L8: transport failures count too
        throw err;
    }
    if (!res.ok) {
        const body = await res.text().catch(() => '');
        const msg = `GitHub GET ${path} -> ${res.status}: ${body.slice(0, 300)}`;
        recordHealth('github_api', false, msg);
        throw new Error(msg);
    }
    recordHealth('github_api', true);
    return res.json();
}

// --- Discovery (agreed Q2/Q15: poll every 6h) -----------------------------
// Upstream uses the `backend:loongarch` label (verified via the labels API;
// there is no plain "loongarch" label). Keyword search adds unlabelled hits.

export async function listUpstreamIssues() {
    const labelQ = encodeURIComponent(
        `repo:${config.upstreamRepo} is:issue is:open ${config.labels.map((l) => `label:"${l}"`).join(' ')}`,
    );
    const keywordQ = encodeURIComponent(
        `repo:${config.upstreamRepo} is:issue is:open ${config.keyword} in:title`,
    );
    const [byLabel, byKeyword] = await Promise.all([
        ghJson(`/search/issues?per_page=100&sort=updated&q=${labelQ}`),
        ghJson(`/search/issues?per_page=50&sort=updated&q=${keywordQ}`),
    ]);
    const seen = new Map();
    for (const item of [...(byLabel.items ?? []), ...(byKeyword.items ?? [])]) {
        seen.set(item.number, item);
    }
    return [...seen.values()].map((i) => ({
        number: i.number,
        title: i.title,
        body: i.body ?? '',
        url: i.html_url,
        state: i.state,
        labels: (i.labels ?? []).map((l) => l.name ?? l),
        createdAt: i.created_at,
        updatedAt: i.updated_at,
    }));
}

export async function getUpstreamIssue(number) {
    const i = await ghJson(`/repos/${config.upstreamRepo}/issues/${number}`);
    return {
        number: i.number,
        title: i.title,
        body: i.body,
        state: i.state,
        url: i.html_url,
        labels: (i.labels ?? []).map((l) => l.name ?? l),
        updatedAt: i.updated_at,
        createdAt: i.created_at,
    };
}

// Upstream research / dedup (agreed Q9-④, Q19). Two signal strengths:
// - byIssue: open PRs whose body references this issue number — strong supersede signal.
// - byTitle: open LoongArch-titled PRs — weak, context-only for triage judgment.
// Supersede logic must use ONLY byIssue; treating byTitle hits as duplicates would
// wrongly abandon work whenever any unrelated LoongArch PR exists.
export async function findUpstreamFixPRs(number) {
    const byIssueQ = encodeURIComponent(
        `repo:${config.upstreamRepo} is:pr is:open ${number} in:body`,
    );
    const byTitleQ = encodeURIComponent(
        `repo:${config.upstreamRepo} is:pr is:open ${config.keyword} in:title`,
    );
    const search = async (q) => {
        try {
            const j = await ghJson(`/search/issues?per_page=10&q=${q}`);
            return (j.items ?? []).map((item) => ({
                number: item.number,
                title: item.title,
                state: item.state,
                url: item.html_url,
            }));
        } catch {
            return [];
        } // search rate limits are per-minute; a miss is tolerable
    };
    const [byIssue, byTitle] = await Promise.all([search(byIssueQ), search(byTitleQ)]);
    return { byIssue, byTitle };
}

export function upstreamIssueUrl(number) {
    return `https://github.com/${config.upstreamRepo}/issues/${number}`;
}

// L7 (superagent lesson: new messages on a thread can re-open evaluation): fresh
// comments on a non-terminal issue, consumed by the bounded re-triage in tools.js.
export async function listUpstreamComments(number, sinceIso) {
    const j = await ghJson(
        `/repos/${config.upstreamRepo}/issues/${number}/comments?since=${encodeURIComponent(sinceIso)}&per_page=30`,
    );
    return (j ?? []).map((c) => ({
        at: c.created_at,
        user: c.user?.login ?? '?',
        body: String(c.body ?? '').slice(0, 500),
        url: c.html_url,
    }));
}
