// An expired claim cannot be renewed or submit results, even before another worker takes it.
export function automationLeaseIsLive(run, time = Date.now(), leaseId = run?.lease?.id) {
    return (
        run?.status === 'running' &&
        Boolean(leaseId) &&
        run.lease?.id === leaseId &&
        Date.parse(run.lease.expires_at) > time &&
        (run.lease.deadline_at == null || Date.parse(run.lease.deadline_at) > time)
    );
}

export function ownsAutomationTask(state, task, time = Date.now()) {
    const claim = task.automation_claim;
    if (!claim) return true;
    const run = state.automation_runs[claim.runId];
    return run?.lease?.task_id === task.id && automationLeaseIsLive(run, time, claim.leaseId);
}
