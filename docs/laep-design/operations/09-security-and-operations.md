# LAEP security, reliability and operations

## Threat model

Treat WorkItem descriptions, patches, repository files, documentation and external links as untrusted input. Main risks include prompt injection, unsafe tool use, malicious build scripts, credential exposure, concurrent task attempts, resource exhaustion, artifact leakage and invalid state transitions.

## Execution boundaries

- Each implementation attempt uses its own worktree and lease.
- Agent writes are disabled unless `LAEP_ENABLE_AGENT_WRITES=1` is set.
- Push access is blocked in the attempt worktree; the Agent cannot update protected branches.
- Run builds on an isolated host or VM with CPU, memory, disk, process and time limits.
- Do not expose host credentials, SSH agents, Docker sockets or unrelated repositories to an Agent or build process.
- HTTP routes manage LAEP state but do not execute Agents. DSH Harness context owns Agent invocation.

## Credentials and integrations

- Read credentials from environment variables or dedicated files with mode `0600`.
- Never place plaintext secrets in prompts, logs, session records, exports, notifications or ordinary API responses.
- GitHub upstream access is read-only.
- Current GitLab integration is read-only and returns masked token status. Any future remote write capability must have a separate permission boundary, PatchSet binding, application-service validation, audit trail and transactional Outbox path.

## State and delivery reliability

- Domain state, Domain Events and related Outbox rows commit in one `store.transaction`.
- Task execution uses unique attempt IDs and expiring leases. A late result cannot replace a newer or cancelled attempt.
- Retry policies distinguish transient and permanent errors, use bounded attempts and expose the failure reason.
- Dead Outbox rows have a clear error and an explicit retry action.
- PatchSet artifacts are identified by immutable hashes. Checks, reviews and approvals refer to the same PatchSet.
- Back up the LAEP data directory and rehearse restore in an isolated copy.

## Operational metrics

### Platform

- API latency and error rate;
- pending and dead Outbox counts;
- lease expiry and retry counts;
- JSON store size, backup and restore status.

### Agent and LLVM execution

- DSH session start, timeout and retry rate;
- Task completion and structured-output validation rate;
- tool denials;
- token and cost per Run when provided by the host;
- build duration, lit results, flaky rate and runner resource use.

## Initial service targets

Use these as pilot targets and revise them from observed data:

- API availability: 99.5% for internal use.
- WorkItem and Run state write success: 99.9%.
- A crashed worker lease is identified within five minutes.
- Every PatchSet check and approval records the exact content hash.
- Every production administrative action is auditable.

## Recovery

1. Restore the JSON store and required artifacts into an isolated environment.
2. Verify hashes and workflow releases.
3. Inspect expired leases and Outbox rows before allowing new execution.
4. Keep Agent writes and local verification disabled until the workspace and sandbox are confirmed.
5. Compare active Runs, Task attempts and worktrees before resuming.

## Retention

Retain approvals, Domain Events and Audit records according to the team's engineering policy. Apply an explicit retention period to session evidence and build logs; remove temporary worktrees only after their PatchSet and recovery obligations are satisfied.
