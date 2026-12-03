import { assert, id, now } from './model.js';
import { defaultPackRegistry } from '../packs/registry.js';

function resolveRunGovernance(run) {
    if (!run) return defaultPackRegistry().governanceForWorkflow(null, null);
    if (run.governance && typeof run.governance === 'object') return run.governance;
    return defaultPackRegistry().governanceForWorkflow(run.workflow_id, run.workflow_version);
}
export function submitReview(store, patchsetId, x) {
    const p = store.patchsets[patchsetId];
    assert(p, `patchset ${patchsetId} not found`, 'NOT_FOUND');
    assert(
        ['ai', 'human', 'security'].includes(x.kind),
        'review kind must be ai, human or security',
    );
    assert(
        ['draft', 'submitted', 'accepted', 'changes_requested', 'rejected'].includes(
            x.status ?? 'submitted',
        ),
        'invalid review status',
    );
    assert(Array.isArray(x.findings), 'findings must be an array');
    for (const f of x.findings)
        assert(
            ['critical', 'high', 'medium', 'low', 'info'].includes(f.severity ?? 'medium'),
            'invalid finding severity',
        );
    const r = {
        id: id('review'),
        patchset_id: patchsetId,
        patch_sha256: p.diff_sha256,
        kind: x.kind,
        reviewer_id: x.reviewer_id ?? 'unknown',
        status: x.status ?? 'submitted',
        policy_version: x.policy_version ?? '1',
        summary: x.summary ?? '',
        review_scope: Array.isArray(x.review_scope) ? x.review_scope.filter((entry) => typeof entry === 'string').slice(0, 12) : [],
        coverage_gaps: Array.isArray(x.coverage_gaps) ? x.coverage_gaps.filter((entry) => typeof entry === 'string').slice(0, 12) : [],
        findings: x.findings.map((f) => ({
            id: id('finding'),
            fingerprint: f.fingerprint ?? `${f.file_path}:${f.line_start}:${f.title}`,
            severity: f.severity ?? 'medium',
            category: f.category ?? 'correctness',
            file_path: f.file_path ?? '',
            line_start: f.line_start ?? null,
            line_end: f.line_end ?? null,
            title: f.title ?? 'Finding',
            description: f.description ?? '',
            evidence: f.evidence ?? '',
            suggestion: f.suggestion ?? '',
            confidence: f.confidence ?? 0.5,
            resolution_status: 'open',
        })),
        created_at: now(),
    };
    store.reviews[r.id] = r;
    return r;
}
export function createApproval(store, x) {
    const p = store.patchsets[x.subject_id];
    assert(x.subject_type === 'patchset' && p, 'approval must target an existing patchset');
    assert(
        x.subject_version === p.diff_sha256,
        'approval subject version does not match patchset',
        'STALE_VERSION',
    );
    assert(['approved', 'rejected'].includes(x.decision), 'invalid approval decision');
    assert(
        (x.actor_role ?? 'maintainer') === 'maintainer',
        'only a maintainer may record release approval',
        'FORBIDDEN',
    );
    assert(x.actor_id && x.actor_id !== 'unknown', 'actor_id is required for an approval');
    if (x.decision === 'approved') {
        const gate = patchsetGate(store, p.id);
        assert(
            gate.reviewed,
            'cannot approve a patchset without an accepted review',
            'APPROVAL_GATE',
        );
        assert(
            gate.checks_passed,
            'cannot approve a patchset without a passed quality check',
            'APPROVAL_GATE',
        );
        assert(
            gate.blocking_findings === 0,
            'cannot approve a patchset with unresolved critical/high findings',
            'APPROVAL_GATE',
        );
    }
    const a = {
        id: id('approval'),
        subject_type: 'patchset',
        subject_id: p.id,
        subject_version: p.diff_sha256,
        approval_type: x.approval_type ?? 'release',
        decision: x.decision,
        actor_id: x.actor_id ?? 'unknown',
        actor_role: x.actor_role ?? 'maintainer',
        verified_operator: x.verified_operator === true,
        reason: x.reason ?? '',
        policy_version: x.policy_version ?? '1',
        created_at: now(),
        revoked_at: null,
    };
    store.approvals[a.id] = a;
    return a;
}
export function patchsetGate(state, patchsetId) {
    const patch = state.patchsets[patchsetId];
    assert(patch, 'patchset not found', 'NOT_FOUND');
    const run = state.workflow_runs?.[patch.run_id] ?? null;
    const gov = resolveRunGovernance(run);
    const requireVerifiedOperator = Boolean(gov.require_verified_operator);
    const requireVerifiedRunCheck = Boolean(gov.require_verified_run_check);
    const reviews = Object.values(state.reviews).filter(
        (r) => r.patchset_id === patchsetId && r.patch_sha256 === patch.diff_sha256,
    );
    const approvals = Object.values(state.approvals).filter(
        (a) =>
            a.subject_id === patchsetId && a.subject_version === patch.diff_sha256 && !a.revoked_at,
    );
    const approved = requireVerifiedOperator
        ? approvals.findLast((a) => a.verified_operator)?.decision === 'approved'
        : approvals.some((a) => a.decision === 'approved');
    const reviewed = reviews.some((r) => r.status === 'accepted');
    const checks_passed = Object.values(state.quality_checks ?? {}).some(
        (check) =>
            check.patchset_id === patchsetId &&
            check.patch_sha256 === patch.diff_sha256 &&
            check.status === 'passed' &&
            check.evidence?.length > 0 &&
            (!requireVerifiedRunCheck || isVerifiedRunCheck(state, patch, check, gov)),
    );
    const blocking_findings = reviews
        .flatMap((r) => r.findings)
        .filter(
            (f) => f.resolution_status === 'open' && ['critical', 'high'].includes(f.severity),
        ).length;
    return {
        patchset_id: patchsetId,
        reviewed,
        checks_passed,
        approved,
        blocking_findings,
        ready: reviewed && checks_passed && approved && blocking_findings === 0,
    };
}

function isVerifiedRunCheck(state, patch, check, gov) {
    const task = state.tasks?.[check.task_id];
    const implGate =
        Boolean(gov?.implementation_includes_verification_gate) ||
        Boolean(task?.requires_build_gate);
    const gateTypes = implGate ? ['verification', 'implementation'] : ['verification'];
    return (
        task?.run_id === patch.run_id &&
        gateTypes.includes(task.task_type) &&
        task.status === 'succeeded' &&
        task.patchset_id === patch.id &&
        check.head_commit_sha === patch.head_commit_sha &&
        check.exit_code === 0 &&
        Boolean(check.command && check.environment_fingerprint)
    );
}
