# LAEP roadmap and acceptance

## Current delivery

The repository contains one LAEP runtime and one persisted state model. Current capabilities include:

- WorkItem creation and query;
- versioned Workflow definitions and DAG validation;
- Run and Task lifecycle, attempts, leases, cancellation and retries;
- DSH Harness execution with isolated attempt workspaces;
- immutable PatchSets, review findings, verification records and maintainer approval;
- persistent Workflow and DSH Schedule Task targets;
- transactional Outbox and operational read models;
- bilingual embedded and standalone operator interfaces;
- GitLab connection, project and Merge Request reads.

The current system does not discover upstream Issues automatically, execute Agents over HTTP, create or merge GitLab MRs, or submit GitHub changes. Those capabilities need separate product and security decisions before implementation.

## Next delivery areas

1. Productionize the DSH execution contract and its cancellation, timeout and permission behavior.
2. Add a read-only upstream source connector if operators need WorkItems created from external Issues.
3. Add a guarded GitLab delivery service only after a PatchSet-bound approval and auditable Outbox flow are defined.
4. Add durable artifact storage and database support when single-node JSON limits become operational constraints.
5. Add fine-grained operator identity and authorization before exposing the standalone console beyond loopback.

## Acceptance criteria

- Repeated commands with the same idempotency key do not create duplicate WorkItems, Runs or Outbox records.
- Invalid Workflow definitions and illegal state transitions fail before persistence.
- A task attempt owns its lease and isolated workspace; stale or cancelled results cannot replace a newer attempt.
- Reviews, checks and approvals refer to the exact immutable PatchSet digest.
- HTTP and DSH entry points use the same application service and validation rules.
- The operator interfaces explain empty, waiting and failed states and keep Domain Events, Audit, Outbox and Session evidence distinct.
- A production rollout documents its DSH version, LLVM checkout, credentials source, data directory, sandbox and recovery procedure.

## Operational risks

| Risk | Impact | Mitigation |
|---|---|---|
| DSH execution contract changes | Agent work cannot start or resume | Keep a narrow adapter and validate the supported DSH version |
| Agent output is unstable | Incorrect state or artifacts | Validate structured output and keep state transitions in the application service |
| Prompt injection | Tool misuse | Use task-specific tool allowlists, isolated workspaces and host sandboxing |
| LLVM build resources are unavailable | Verification stalls | Run verification on a dedicated build host with explicit resource limits |
| State migration is incorrect | Lost history or failed recovery | Back up, rehearse migrations and compare entity/event counts |
| Concurrent Runs touch the same source | Patch conflict | Isolate attempts and verify the recorded baseline |
| Knowledge becomes stale | Agent uses outdated guidance | Track source/version and require maintainer review |
