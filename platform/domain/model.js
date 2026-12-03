import { randomUUID, createHash } from 'node:crypto';
export const WORK_ITEM_STATES = [
    'new',
    'accepted',
    'active',
    'blocked',
    'done',
    'cancelled',
    'archived',
];
export const RUN_STATES = [
    'queued',
    'running',
    'paused',
    'waiting_human',
    'succeeded',
    'failed',
    'cancelled',
];
export const TASK_STATES = [
    'pending',
    'ready',
    'running',
    'waiting_human',
    'succeeded',
    'failed',
    'skipped',
    'cancelled',
];
export const id = (p) => `${p}_${randomUUID().replaceAll('-', '')}`;
export const now = () => new Date().toISOString();
export const hash = (v) => createHash('sha256').update(v).digest('hex');
export function assert(ok, msg, code = 'VALIDATION_ERROR') {
    if (!ok) {
        const e = new Error(msg);
        e.code = code;
        throw e;
    }
}
export function makeWorkItem(x) {
    assert(x && typeof x.title === 'string' && x.title.trim(), 'title is required');
    assert(
        [
            'bug',
            'feature',
            'review',
            'performance',
            'research',
            'ci_failure',
            'docs',
            'tech_debt',
        ].includes(x.kind ?? 'bug'),
        'invalid work item kind',
    );
    assert(['P0', 'P1', 'P2', 'P3'].includes(x.priority ?? 'P2'), 'invalid priority');
    assert(Array.isArray(x.subsystem_tags ?? []), 'subsystem_tags must be an array');
    return {
        id: id('wi'),
        kind: x.kind ?? 'bug',
        title: x.title.trim(),
        description: String(x.description ?? ''),
        priority: x.priority ?? 'P2',
        risk_level: x.risk_level ?? 'medium',
        source_ref: x.source_ref ?? null,
        dedupe_key: x.dedupe_key ?? null,
        subsystem_tags: x.subsystem_tags ?? [],
        target_branches: x.target_branches ?? ['main'],
        pack_id: x.pack_id ?? null,
        repo_config: x.repo_config ?? null,
        base_revision: x.base_revision ?? x.llvm_revision ?? null,
        llvm_revision: x.llvm_revision ?? x.base_revision ?? null,
        workspace_path: x.workspace_path ?? null,
        workspace_branch: x.workspace_branch ?? null,
        delivery: x.delivery ?? null,
        superseded_by: x.superseded_by ?? null,
        cancel_reason: null,
        status: 'new',
        version: 1,
        created_by: x.created_by ?? 'system',
        created_at: now(),
        updated_at: now(),
    };
}
export function makeRun(item, def, x = {}) {
    return {
        id: id('run'),
        work_item_id: item.id,
        pack_id: x.pack_id ?? def.pack_id ?? item.pack_id ?? null,
        workflow_id: def.id,
        workflow_version: def.version,
        status: 'queued',
        attempt: 0,
        priority: x.priority ?? item.priority,
        executor: x.executor ?? def.executor ?? 'dsh',
        verifier_profile: x.verifier_profile ?? def.verifier_profile ?? null,
        governance: x.governance ?? def.governance ?? null,
        started_at: null,
        finished_at: null,
        config_snapshot: x.config ?? {},
        model_policy_snapshot: x.model_policy ?? {},
        budget_snapshot: x.budget ?? null,
        parent_run_id: x.parent_run_id ?? null,
        schedule_id: x.schedule_id ?? null,
        schedule_run_id: x.schedule_run_id ?? null,
        checkpoint: null,
        failure_code: null,
        summary: null,
        created_at: now(),
        updated_at: now(),
    };
}
export function makeTask(run, s) {
    return {
        id: id('task'),
        run_id: run.id,
        task_type: s.type,
        title: s.title,
        owner_role: s.role ?? 'engineering_manager',
        assignee: null,
        status: 'pending',
        depends_on: s.depends_on ?? [],
        input_artifacts: [],
        output_artifacts: [],
        acceptance_criteria: s.acceptance ?? [],
        tool_policy_id: s.tool_policy ?? 'read-only',
        agent_profile: s.agent_profile ?? null,
        instructions: s.instructions ?? null,
        executor: s.executor ?? run.executor ?? 'dsh',
        model_route: s.model_route ?? null,
        verifier_profile: s.verifier_profile ?? run.verifier_profile ?? null,
        requires_patch: Boolean(s.requires_patch ?? false),
        requires_build_gate: Boolean(s.requires_build_gate ?? false),
        subagents: s.subagents ?? null,
        skills: s.skills ?? [],
        retry_policy: s.retry ?? { max_attempts: 2 },
        attempt_count: 0,
        lease_owner: null,
        lease_expires_at: null,
        created_at: now(),
        updated_at: now(),
    };
}
export function makePatchSet(x) {
    assert(
        x?.work_item_id && x?.base_commit_sha && x?.head_commit_sha && typeof x.diff === 'string',
        'work_item_id, base_commit_sha, head_commit_sha and diff are required',
    );
    assert(Array.isArray(x.changed_files ?? []), 'changed_files must be an array');
    return {
        id: id('patch'),
        work_item_id: x.work_item_id,
        run_id: x.run_id ?? null,
        sequence: x.sequence ?? 1,
        base_commit_sha: x.base_commit_sha,
        head_commit_sha: x.head_commit_sha,
        snapshot_ref: x.snapshot_ref ?? null,
        diff_sha256: hash(x.diff),
        diff: x.diff,
        branch: x.branch ?? null,
        changed_files: x.changed_files ?? [],
        insertions: x.insertions ?? 0,
        deletions: x.deletions ?? 0,
        supersedes_patchset_id: x.supersedes_patchset_id ?? null,
        created_at: now(),
    };
}
