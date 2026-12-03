import { makeWorkItem } from '../domain/model.js';
import { audit, emit } from './store.js';

export function normalizeIssueRepository(source, value) {
    if (typeof value !== 'string' || value.length > 255) return null;
    const segments = value.trim().split('/');
    if (
        segments.length < 2 ||
        (source === 'github' && segments.length !== 2) ||
        segments.some((part) => !/^[a-z0-9_][a-z0-9_.-]*$/i.test(part))
    )
        return null;
    const repository = segments.join('/');
    return source === 'github' ? repository.toLowerCase() : repository;
}

function sourceRepository(ref) {
    const explicit = normalizeIssueRepository(ref.system, ref.repo);
    if (explicit) return explicit;
    // Older imports only recorded the URL. Recover the repository when it is unambiguous.
    try {
        const url = new URL(ref.url);
        const issue =
            ref.system === 'github' && url.hostname === 'github.com'
                ? url.pathname.match(/^\/(.+)\/issues\/(\d+)\/?$/)
                : ref.system === 'gitlab'
                  ? url.pathname.match(/^\/(.+)\/-\/issues\/(\d+)\/?$/)
                  : null;
        if (issue && issue[2] === String(ref.id))
            return normalizeIssueRepository(ref.system, issue[1]);
    } catch {
        // Missing or invalid URL on a legacy row.
    }
    return null;
}

export function createWorkItemInState(state, input) {
    const items = Object.values(state.work_items);
    if (input.dedupe_key) {
        const existing = items.find((item) => item.dedupe_key === input.dedupe_key);
        if (existing) return existing;
    }
    const source = input.source_ref;
    if (source?.system && source.id) {
        const sameSource = items.find((item) => {
            const ref = item.source_ref;
            return (
                !['cancelled', 'archived'].includes(item.status) &&
                ref?.system === source.system &&
                String(ref.id) === String(source.id) &&
                sourceRepository(ref) === sourceRepository(source)
            );
        });
        if (sameSource) {
            audit(
                state,
                input.created_by ?? 'system',
                'work_item.dedupe_source_ref',
                'work_item',
                sameSource.id,
                { source_ref: source, requested_key: input.dedupe_key ?? null },
            );
            return sameSource;
        }
    }
    const item = makeWorkItem(input);
    state.work_items[item.id] = item;
    emit(state, 'WorkItemCreated', item.id, { kind: item.kind, title: item.title });
    audit(state, item.created_by, 'work_item.create', 'work_item', item.id, {
        kind: item.kind,
        priority: item.priority,
    });
    return item;
}

export function issueFromAutomationEvent(source, name, payload) {
    const github = source === 'github';
    if (github ? !(name === 'issues' || name.startsWith('issues.')) : name !== 'issue') return null;
    const repo = normalizeIssueRepository(
        source,
        github ? payload?.repository?.full_name : payload?.project?.path_with_namespace,
    );
    const issue = github ? payload?.issue : payload?.object_attributes;
    const number = github ? issue?.number : issue?.iid;
    if (!repo || !Number.isSafeInteger(number) || number < 1) return null;

    let url = github ? `https://github.com/${repo}/issues/${number}` : null;
    if (!github && typeof issue.url === 'string') {
        try {
            const parsed = new URL(issue.url);
            if (
                ['http:', 'https:'].includes(parsed.protocol) &&
                !parsed.username &&
                !parsed.password
            )
                url = parsed.origin + parsed.pathname;
        } catch {
            // The repository and issue number are sufficient for identity.
        }
    }
    return {
        source_ref: { system: source, repo, id: String(number), url },
        title:
            (typeof issue.title === 'string' ? issue.title.trim().slice(0, 500) : '') ||
            `Issue #${number}`,
        description:
            typeof (github ? issue.body : issue.description) === 'string'
                ? (github ? issue.body : issue.description).slice(0, 65536)
                : '',
    };
}
