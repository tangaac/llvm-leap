// GitLab project integration management. Secrets are read only from the existing
// 0600 token/secret files; API responses never include either plaintext value.
import { config } from './config.js';
import { readGitlabToken } from './gitlab.js';
import { readWebhookSecret } from './webhook.js';

function projectApi(pathname = '') {
    const base = String(config.gitlabUrl ?? '').replace(/\/+$/, '');
    if (!/^https?:\/\//i.test(base)) throw new Error('GitLab URL must be http(s)');
    return `${base}/api/v4/projects/${encodeURIComponent(config.gitlabProject)}${pathname}`;
}
async function request(method, pathname, body) {
    const token = readGitlabToken();
    if (!token) throw new Error('GitLab PAT is not configured');
    const res = await fetch(projectApi(pathname), {
        method,
        headers: { 'PRIVATE-TOKEN': token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
    });
    const raw = await res.text();
    if (!res.ok)
        throw new Error(`GitLab API ${method} returned ${res.status}: ${raw.slice(0, 300)}`);
    return raw ? JSON.parse(raw) : null;
}
export function webhookRegistrationStatus() {
    return {
        configured: Boolean(readWebhookSecret()),
        url: config.webhookPublicUrl ?? null,
        secret_masked: readWebhookSecret() ? `****${readWebhookSecret().slice(-4)}` : null,
    };
}
export async function listProjectWebhooks() {
    const rows = await request('GET', '/hooks?per_page=100');
    return (rows ?? []).map((x) => ({
        id: x.id,
        url: x.url,
        push_events: x.push_events,
        issues_events: x.issues_events,
        merge_requests_events: x.merge_requests_events,
        note_events: x.note_events,
        pipeline_events: x.pipeline_events,
        job_events: x.job_events,
        enable_ssl_verification: x.enable_ssl_verification,
        created_at: x.created_at,
    }));
}
export async function ensureProjectWebhook({ url, events = {} } = {}) {
    const callback = String(url ?? config.webhookPublicUrl ?? '').trim();
    if (!/^https?:\/\//i.test(callback)) throw new Error('Webhook callback URL must be http(s)');
    const secret = readWebhookSecret();
    if (!secret) throw new Error('Webhook secret is not configured');
    const current = await request('GET', '/hooks?per_page=100');
    const prior = (current ?? []).find((x) => x.url === callback);
    const body = {
        url: callback,
        token: secret,
        enable_ssl_verification: true,
        push_events: Boolean(events.push_events),
        issues_events: events.issues_events !== false,
        merge_requests_events: events.merge_requests_events !== false,
        note_events: events.note_events !== false,
        pipeline_events: Boolean(events.pipeline_events),
        job_events: Boolean(events.job_events),
    };
    const saved = prior
        ? await request('PUT', `/hooks/${prior.id}`, body)
        : await request('POST', '/hooks', body);
    return {
        id: saved.id,
        url: saved.url,
        created: !prior,
        events: {
            push_events: saved.push_events,
            issues_events: saved.issues_events,
            merge_requests_events: saved.merge_requests_events,
            note_events: saved.note_events,
            pipeline_events: saved.pipeline_events,
            job_events: saved.job_events,
        },
    };
}
export async function deleteProjectWebhook(id) {
    if (!/^\d+$/.test(String(id))) throw new Error('Invalid webhook id');
    await request('DELETE', `/hooks/${id}`);
    return { ok: true, id: Number(id) };
}
export async function testProjectWebhook(id) {
    if (!/^\d+$/.test(String(id))) throw new Error('Invalid webhook id');
    await request('POST', `/hooks/${id}/test/push_events`);
    return { ok: true, id: Number(id), event: 'push_events' };
}

export async function listMergeRequests({ state = 'all', perPage = 50 } = {}) {
    const rows = await request(
        'GET',
        `/merge_requests?state=${encodeURIComponent(state)}&per_page=${Math.min(100, Math.max(1, Number(perPage) || 50))}&order_by=updated_at&sort=desc`,
    );
    return (rows ?? []).map((x) => ({
        id: x.id,
        iid: x.iid,
        title: x.title,
        state: x.state,
        draft: x.draft,
        web_url: x.web_url,
        source_branch: x.source_branch,
        target_branch: x.target_branch,
        author: x.author?.username ?? null,
        updated_at: x.updated_at,
        created_at: x.created_at,
        merge_status: x.merge_status,
        detailed_merge_status: x.detailed_merge_status,
    }));
}
export async function listAccessibleProjects({ search = '' } = {}) {
    const token = readGitlabToken();
    if (!token) throw new Error('GitLab PAT is not configured');
    const base = String(config.gitlabUrl ?? '').replace(/\/+$/, '');
    const url = new URL(`${base}/api/v4/projects`);
    url.searchParams.set('membership', 'true');
    url.searchParams.set('per_page', '100');
    url.searchParams.set('order_by', 'last_activity_at');
    url.searchParams.set('sort', 'desc');
    if (search) url.searchParams.set('search', String(search).slice(0, 100));
    const res = await fetch(url, {
        headers: { 'PRIVATE-TOKEN': token },
        signal: AbortSignal.timeout(20000),
    });
    const raw = await res.text();
    if (!res.ok)
        throw new Error(`GitLab projects API returned ${res.status}: ${raw.slice(0, 300)}`);
    return (raw ? JSON.parse(raw) : []).map((x) => ({
        id: x.id,
        name: x.name,
        path_with_namespace: x.path_with_namespace,
        web_url: x.web_url,
        default_branch: x.default_branch,
        last_activity_at: x.last_activity_at,
        visibility: x.visibility,
    }));
}
