# LLVM AI Engineering Platform (LAEP)

LAEP is a modular-monolith engineering control plane layered beside the existing `pipeline/` issue automation. It makes WorkItem, WorkflowRun, Task, PatchSet, Review and Approval first-class objects. The original `llvm_pipeline_*` tools remain supported as a compatibility workflow; LAEP does not overwrite their state file.

## Quick start

Requirements: Node.js 24.9+ for the supported DSH plugin line. The core tests also run on Node 22.

```bash
npm test
npm run doctor
npm start
```

Open `http://127.0.0.1:8787`. Data is stored under `~/tangyan/laep` by default; override with `LAEP_HOME`. The control plane binds to loopback by default. Do not expose it directly to a network. If you set `LAEP_HOST` to a non-loopback address, LAEP requires bearer authentication and creates a 0600 `api-token` file in the data directory. Prefer an authenticated reverse proxy / VPN for remote access.

Useful environment variables:

```bash
LAEP_HOME=$HOME/tangyan/laep
LAEP_HOST=127.0.0.1
LAEP_PORT=8787
```

## DSH installation

The plugin now registers both the original `llvm_pipeline_*` tool family and these LAEP tools:

- `laep_create_work_item`
- `laep_start_workflow`
- `laep_run_next_task`
- `laep_command_center`
- `laep_create_patchset`
- `laep_submit_review`
- `laep_record_approval`

Install/reload using the existing DSH plugin procedure in the root README. `laep_run_next_task` dispatches role work through the existing `pipeline/agents.js` subagent runtime and structured output schema. It deliberately stops at maintainer checkpoints. Implementation tasks require an explicit `workspace_path` pointing to a linked Git worktree on an `ai/*` branch; the worktree must be separate from the configured main checkout. Agent writes are disabled unless `LAEP_ENABLE_AGENT_WRITES=1` is explicitly set. Without these conditions, implementation stops for a human rather than editing the main checkout. After implementation, LAEP snapshots tracked and untracked changes into a PatchSet using a temporary Git index and a retained local `refs/laep/patchsets/*` ref; it does not change the worktree branch, real index, commit history or remote refs.

## Workflows included

- `llvm.issue-fix@1`: triage → implementation → verification → independent review → maintainer checkpoint.
- `llvm.patch-review@1`: inspect → review report → maintainer checkpoint.

Definitions are versioned JSON DAGs under `platform/workflows/definitions/`. The registry validates unique task IDs, dependency references and cycles before registration.

## API

The standalone console exposes:

| Method | Route | Purpose |
|---|---|---|
| GET | `/healthz` | Liveness |
| GET | `/api/health` | Storage and workflow readiness |
| GET | `/api/command-center` | Aggregated engineering dashboard |
| GET | `/api/workflows` | Workflow definitions |
| GET | `/api/roles` | Agent role catalog |
| POST | `/api/work-items` | Create a WorkItem |
| POST | `/api/runs` | Start a versioned workflow |
| GET | `/api/work-items/:id` | WorkItem detail |
| GET | `/api/runs/:id` | Run and task graph |
| POST | `/api/runner/advance` | Execute one ready task (standalone mode waits for configured executor) |
| POST | `/api/runner/drain` | Advance until a gate/terminal state |
| POST | `/api/tasks/:id/complete` | Complete a human checkpoint |
| POST | `/api/patchsets` | Register immutable PatchSet |
| GET | `/api/patchsets/:id` | PatchSet, reviews, approvals and gate |
| POST | `/api/patchsets/:id/reviews` | Submit review |
| POST | `/api/patchsets/:id/checks` | Record quality check evidence |
| POST | `/api/approvals` | Record exact-version approval |

All API writes are commands; clients do not write state files. JSON state updates are serialized with a lock and atomic rename. Domain events are append-only within the state store. Remote side effects are represented by an idempotent Outbox record; no automatic remote push or merge handler is registered.

## Patch review integrity

A PatchSet is content-addressed by SHA-256 of its diff and records base/head SHA. Review and Approval reference that exact diff hash. Creating a newer PatchSet does not mutate old records; previous reviews/approvals do not satisfy the new PatchSet's gate. The current gate requires at least one passed quality check, one accepted review, an approved exact-version approval, and no open critical/high finding. The DSH runner automatically binds verification output and independent-review findings to the latest PatchSet when those tasks complete.

## Migration from the existing pipeline

Back up the old pipeline home first. Then run:

```bash
LLVM_PIPELINE_HOME="$HOME/tangyan/llvm-pipeline" npm run import:legacy
```

Import is idempotent by `legacy:<ticket-id>` dedupe key. It creates WorkItems only; it does not fabricate historical PatchSet SHA values, approvals, review bindings or full WorkflowRun task history. Original state and issue artifacts are left untouched.

## Operational boundaries / known limitations

1. The existing pipeline is still the production-tested path for upstream issue polling, GitLab MR creation and review-note processing. LAEP's initial issue-fix workflow is a new orchestration layer; it does not silently replace that pipeline.
2. DSH role execution uses the existing subagent activation path. Deployment must ensure the DSH profile's tool permissions and OS/container sandbox enforce the role's allowlist. The prompt-level restrictions are not a substitute for an enforced tool gateway. Set `LAEP_ENABLE_AGENT_WRITES=1` only after your DSH profile and OS/container sandbox actually deny push/merge/secret access to implementation agents.
3. `workspace_path` must point to a dedicated disposable worktree/container, never the primary LLVM checkout. Until a deployment-specific sandbox/tool gateway is configured, keep implementation agents disabled or human-supervised. The application intentionally refuses to start implementation without a workspace path.
4. Standalone `npm start` has no Harness executor configured; task execution returns a human checkpoint. Use the DSH `laep_run_next_task` tool for Harness-backed execution.
5. Storage is a single-node JSON repository with an exclusive lock, not PostgreSQL. Do not run multiple LAEP instances against the same home directory. Move to PostgreSQL before multi-worker/multi-instance production.
6. No automatic Git push, upstream PR, merge or protected-branch write is implemented. Internal delivery remains a human-approved step.
7. Cost budgets, full artifact object storage, fine-grained RBAC/SSO, CI connector adapters, live collaboration and production deployment manifests remain follow-on hardening work.

## Test coverage

`npm test` runs the legacy pipeline regression suite plus LAEP tests for workflow DAG validation, idempotent WorkItem creation, task transitions, human checkpoints, immutable PatchSet binding, and stale approval invalidation. A passing test suite is not a substitute for validating the real DSH provider, LLVM build farm, GitLab credentials, repository sandbox and deployment network in your environment.
