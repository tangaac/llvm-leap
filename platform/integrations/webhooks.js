import { createHmac, timingSafeEqual } from 'node:crypto';
import { assert, id, now } from '../domain/model.js';
import { emit, audit } from '../application/store.js';

export const DEFAULT_WEBHOOK_RULES = Object.freeze({
    enabled: true,
    issue_trigger_labels: ['ai-fix', 'laep', 'auto-fix'],
    default_workflow_id: 'repo.issue-fix',
    default_pack_id: 'generic',
    auto_start_workflow: true,
    mr_revision_keywords: ['changes requested', 'please fix', '/laep retry', '/revise'],
    ci_failure_auto_fix: true,
});

function safeEqual(a, b) {
    const bufA = Buffer.from(String(a ?? ''));
    const bufB = Buffer.from(String(b ?? ''));
    if (bufA.length !== bufB.length) return false;
    return timingSafeEqual(bufA, bufB);
}

export function verifyGitHubSignature(rawBody, signatureHeader, secret) {
    if (!secret) return { ok: true, mode: 'unconfigured' };
    if (!signatureHeader || !String(signatureHeader).startsWith('sha256=')) {
        return { ok: false, reason: 'missing or malformed X-Hub-Signature-256 header' };
    }
    const expected = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex');
    return safeEqual(expected, signatureHeader)
        ? { ok: true, mode: 'hmac_sha256' }
        : { ok: false, reason: 'GitHub webhook HMAC-SHA256 signature mismatch' };
}

export function verifyGitLabToken(tokenHeader, secret) {
    if (!secret) return { ok: true, mode: 'unconfigured' };
    if (!tokenHeader) return { ok: false, reason: 'missing X-Gitlab-Token header' };
    return safeEqual(tokenHeader, secret)
        ? { ok: true, mode: 'token' }
        : { ok: false, reason: 'GitLab webhook token mismatch' };
}

export function getWebhookRules(store) {
    return {
        ...DEFAULT_WEBHOOK_RULES,
        ...(store.read().webhook_rules ?? {}),
    };
}

export async function updateWebhookRules(store, patch, actor = 'web-user') {
    return store.transaction((s) => {
        s.webhook_rules = {
            ...DEFAULT_WEBHOOK_RULES,
            ...(s.webhook_rules ?? {}),
            ...(patch ?? {}),
        };
        audit(s, actor, 'webhook.rules.update', 'webhook', 'rules', s.webhook_rules);
        emit(s, 'WebhookRulesUpdated', 'webhook', s.webhook_rules);
        return s.webhook_rules;
    });
}

export function listWebhookDeliveries(store, { provider = null, limit = 100 } = {}) {
    return (store.read().webhook_deliveries ?? [])
        .filter((d) => !provider || d.provider === provider)
        .slice(-limit)
        .reverse();
}

function resolveTargetWorkflow(registry, rules) {
    try {
        const version = registry.latestVersion(rules.default_workflow_id);
        return { id: rules.default_workflow_id, version };
    } catch {
        const current = registry.listCurrent();
        if (current.length > 0) return { id: current[0].id, version: current[0].version };
        return null;
    }
}

export async function handleWebhookEvent({
    provider,
    headers = {},
    rawBody = '',
    payload = {},
    store,
    service,
    registry,
    secret = null,
}) {
    assert(['github', 'gitlab'].includes(provider), `unsupported webhook provider: ${provider}`);
    const lowerHeaders = Object.fromEntries(
        Object.entries(headers).map(([k, v]) => [k.toLowerCase(), v]),
    );

    // 1. Signature / token verification
    const effectiveSecret =
        secret ??
        (provider === 'github'
            ? process.env.LAEP_GITHUB_WEBHOOK_SECRET
            : process.env.LAEP_GITLAB_WEBHOOK_SECRET) ??
        null;

    if (provider === 'github') {
        const check = verifyGitHubSignature(
            rawBody || JSON.stringify(payload),
            lowerHeaders['x-hub-signature-256'],
            effectiveSecret,
        );
        if (!check.ok) {
            throw Object.assign(new Error(check.reason), { code: 'FORBIDDEN' });
        }
    } else {
        const check = verifyGitLabToken(lowerHeaders['x-gitlab-token'], effectiveSecret);
        if (!check.ok) {
            throw Object.assign(new Error(check.reason), { code: 'FORBIDDEN' });
        }
    }

    const eventName =
        provider === 'github'
            ? String(lowerHeaders['x-github-event'] ?? payload.event ?? 'unknown')
            : String(lowerHeaders['x-gitlab-event'] ?? payload.object_kind ?? 'unknown');

    const deliveryId =
        provider === 'github'
            ? String(lowerHeaders['x-github-delivery'] ?? '')
            : String(lowerHeaders['x-gitlab-event-uuid'] ?? lowerHeaders['x-gitlab-delivery'] ?? '');

    const dedupeKey = deliveryId ? `webhook:${provider}:${deliveryId}` : null;

    // 2. Idempotency check
    if (dedupeKey) {
        const existing = (store.read().webhook_deliveries ?? []).find(
            (d) => d.dedupe_key === dedupeKey,
        );
        if (existing) {
            return { ...existing, duplicate: true };
        }
    }

    const rules = getWebhookRules(store);
    const recordDelivery = async (outcome) => {
        return store.transaction((s) => {
            s.webhook_deliveries ??= [];
            const entry = {
                id: id('wh'),
                provider,
                event: eventName,
                delivery_id: deliveryId || null,
                dedupe_key: dedupeKey,
                status: outcome.status,
                action: outcome.action,
                summary: outcome.summary,
                work_item_id: outcome.work_item_id ?? null,
                run_id: outcome.run_id ?? null,
                received_at: now(),
            };
            s.webhook_deliveries.push(entry);
            if (s.webhook_deliveries.length > 500) {
                s.webhook_deliveries = s.webhook_deliveries.slice(-500);
            }
            emit(s, 'WebhookReceived', entry.id, {
                provider,
                event: eventName,
                action: outcome.action,
                work_item_id: entry.work_item_id,
                run_id: entry.run_id,
            });
            audit(s, `webhook:${provider}`, 'webhook.received', 'webhook', entry.id, {
                event: eventName,
                action: outcome.action,
            });
            return entry;
        });
    };

    if (!rules.enabled) {
        return recordDelivery({
            status: 'ignored',
            action: 'rules_disabled',
            summary: 'Webhook automation rules are disabled.',
        });
    }

    const targetWorkflow = resolveTargetWorkflow(registry, rules);

    // 3. Classify & dispatch domain actions
    // Case A: Issue opened or labeled (GitHub `issues` / GitLab `issue` or `Issue Hook`)
    const isIssueEvent =
        (provider === 'github' && eventName === 'issues') ||
        (provider === 'gitlab' &&
            (eventName === 'Issue Hook' || payload.object_kind === 'issue'));

    if (isIssueEvent) {
        const issue = provider === 'github' ? payload.issue : payload.object_attributes;
        const labels =
            provider === 'github'
                ? (issue?.labels ?? []).map((l) => (typeof l === 'string' ? l : l.name)).filter(Boolean)
                : (payload.labels ?? issue?.labels ?? []).map((l) => l.title ?? l.name ?? l).filter(Boolean);
        const action = provider === 'github' ? payload.action : issue?.action;
        const labelTriggered =
            rules.issue_trigger_labels.length === 0 ||
            labels.some((l) =>
                rules.issue_trigger_labels.some((t) => t.toLowerCase() === String(l).toLowerCase()),
            );

        if (!['opened', 'open', 'labeled', 'update'].includes(action ?? 'opened') || !labelTriggered) {
            return recordDelivery({
                status: 'ignored',
                action: 'issue_filter_skipped',
                summary: `Issue event (${action}) did not match trigger labels.`,
            });
        }

        const issueNum = issue?.number ?? issue?.iid ?? issue?.id;
        const repoName =
            provider === 'github'
                ? payload.repository?.full_name
                : payload.project?.path_with_namespace;
        const item = await service.createWorkItem({
            title: String(issue?.title ?? `Issue #${issueNum}`),
            description: String(issue?.body ?? issue?.description ?? ''),
            kind: 'bug',
            priority: 'P2',
            pack_id: rules.default_pack_id,
            source_ref: {
                system: provider,
                id: String(issueNum),
                url: issue?.html_url ?? issue?.url ?? null,
                repo: repoName ?? null,
            },
            dedupe_key: `webhook-issue:${provider}:${repoName ?? 'repo'}:${issueNum}`,
            created_by: `webhook:${provider}`,
        });

        let runId = null;
        if (rules.auto_start_workflow && targetWorkflow) {
            const started = await service.startRun(item.id, targetWorkflow.id, targetWorkflow.version, {
                idempotency_key: `webhook-run:${provider}:${repoName ?? 'repo'}:${issueNum}:${targetWorkflow.id}`,
                created_by: `webhook:${provider}`,
            });
            runId = started.run.id;
        }
        return recordDelivery({
            status: 'processed',
            action: 'issue_work_item_started',
            summary: `Created/matched WorkItem ${item.id}` + (runId ? ` and started ${targetWorkflow.id}` : ''),
            work_item_id: item.id,
            run_id: runId,
        });
    }

    // Case B: MR / PR Review Comment requesting revision
    const isReviewComment =
        (provider === 'github' &&
            (eventName === 'pull_request_review' || eventName === 'issue_comment')) ||
        (provider === 'gitlab' &&
            (eventName === 'Note Hook' || payload.object_kind === 'note'));

    if (isReviewComment) {
        const reviewState = String(payload.review?.state ?? '').toLowerCase();
        const commentBody = String(
            payload.review?.body ??
                payload.comment?.body ??
                payload.object_attributes?.note ??
                '',
        );
        const branch =
            payload.pull_request?.head?.ref ??
            payload.merge_request?.source_branch ??
            null;
        const mrIid = payload.merge_request?.iid ?? payload.pull_request?.number ?? null;

        const keywordHit = rules.mr_revision_keywords.some((kw) =>
            commentBody.toLowerCase().includes(kw.toLowerCase()),
        );
        const changesRequested = reviewState === 'changes_requested' || keywordHit;

        if (!changesRequested) {
            return recordDelivery({
                status: 'ignored',
                action: 'comment_not_revision',
                summary: 'Comment/review did not request changes.',
            });
        }

        // Find matching work item by delivery mr_iid or workspace branch
        const state = store.read();
        const matchedItem = Object.values(state.work_items ?? {}).find(
            (w) =>
                (mrIid != null && String(w.delivery?.mr_iid) === String(mrIid)) ||
                (branch && (w.workspace_branch === branch || w.delivery?.branch === branch)),
        );
        if (!matchedItem) {
            return recordDelivery({
                status: 'ignored',
                action: 'no_matching_work_item',
                summary: `No LAEP work item matched MR/PR ${mrIid ?? branch ?? '(unknown)'}.`,
            });
        }
        const latestRun = Object.values(state.workflow_runs ?? {})
            .filter((r) => r.work_item_id === matchedItem.id)
            .sort((a, b) => b.created_at.localeCompare(a.created_at))[0];

        if (latestRun && ['failed', 'cancelled', 'succeeded', 'waiting_human'].includes(latestRun.status)) {
            const retried = await service.retryRun(latestRun.id, {
                idempotency_key: dedupeKey ? `retry:${dedupeKey}` : undefined,
                created_by: `webhook:${provider}`,
            });
            return recordDelivery({
                status: 'processed',
                action: 'mr_revision_triggered',
                summary: `Triggered revision run ${retried.run.id} from reviewer feedback on ${matchedItem.id}`,
                work_item_id: matchedItem.id,
                run_id: retried.run.id,
            });
        }
        return recordDelivery({
            status: 'ignored',
            action: 'run_not_retryable',
            summary: `WorkItem ${matchedItem.id} has an active or non-retryable run.`,
            work_item_id: matchedItem.id,
            run_id: latestRun?.id ?? null,
        });
    }

    // Case C: CI / Pipeline failure callback
    const isCiFailure =
        (provider === 'github' &&
            (eventName === 'workflow_run' || eventName === 'check_suite') &&
            ['failure', 'timed_out'].includes(
                payload.workflow_run?.conclusion ?? payload.check_suite?.conclusion,
            )) ||
        (provider === 'gitlab' &&
            (eventName === 'Pipeline Hook' || payload.object_kind === 'pipeline') &&
            payload.object_attributes?.status === 'failed');

    if (isCiFailure && rules.ci_failure_auto_fix) {
        const ref =
            payload.workflow_run?.head_branch ??
            payload.check_suite?.head_branch ??
            payload.object_attributes?.ref ??
            'main';
        const sha =
            payload.workflow_run?.head_sha ??
            payload.check_suite?.head_sha ??
            payload.object_attributes?.sha ??
            '';
        const pipelineId =
            payload.workflow_run?.id ?? payload.check_suite?.id ?? payload.object_attributes?.id ?? sha;
        const pipelineName =
            payload.workflow_run?.name ?? payload.project?.path_with_namespace ?? 'CI Pipeline';
        const url =
            payload.workflow_run?.html_url ?? payload.project?.web_url ?? null;

        const item = await service.createWorkItem({
            title: `[CI Failure] ${pipelineName} on ${ref} (${String(sha).slice(0, 8)})`,
            description: `Automated CI failure reported by ${provider} webhook.\nRef: ${ref}\nCommit: ${sha}\nURL: ${url ?? 'N/A'}`,
            kind: 'ci_failure',
            priority: 'P1',
            pack_id: rules.default_pack_id,
            base_revision: sha || null,
            source_ref: {
                system: `${provider}-ci`,
                id: String(pipelineId),
                url,
            },
            dedupe_key: `webhook-ci:${provider}:${pipelineId}`,
            created_by: `webhook:${provider}`,
        });
        let runId = null;
        if (rules.auto_start_workflow && targetWorkflow) {
            const started = await service.startRun(item.id, targetWorkflow.id, targetWorkflow.version, {
                idempotency_key: `webhook-ci-run:${provider}:${pipelineId}`,
                created_by: `webhook:${provider}`,
            });
            runId = started.run.id;
        }
        return recordDelivery({
            status: 'processed',
            action: 'ci_failure_work_item_started',
            summary: `Created CI failure WorkItem ${item.id}` + (runId ? ` and started ${targetWorkflow.id}` : ''),
            work_item_id: item.id,
            run_id: runId,
        });
    }

    return recordDelivery({
        status: 'ignored',
        action: 'unhandled_event',
        summary: `Event "${eventName}" from ${provider} had no matching automation rule.`,
    });
}
