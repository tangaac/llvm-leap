# LAEP UI productization and unified control plane

**Implementation baseline:** `issue-workflow.tar.gz` (original uploaded project)
**Product decisions:** React in DSH client, unified LAEP control plane, persistent scheduler
**Implementation release:** 0.3.0

## 1. Product scope

The DSH embedded React workspace is the primary operator UI. It is backed by `/laep/api/*`; the standalone `npm start` server delegates to the same API and store, retaining `platform/ui/index.html` as a compatibility console. There is one LAEP state store and one command/query API. The legacy `/llvm-pipeline/api/*` surface remains for existing pipeline tools and UI functions.

## 2. Delivered phases

### Phase 0 — baseline and compatibility

- Keep the DSH plugin entry points and `client.js` host ModuleLoader contract.
- Keep `pipeline/` as the production-tested LLVM/GitLab adapter while LAEP becomes the unified work management/control plane.
- Add JSON Store schema v2 defaults and read-time migration from schema v1.
- Standalone HTTP mode delegates `/api/*` to the same `laepDispatch` handler and same `LAEP_HOME` as the embedded API.

### Phase 1 — Command Center and unified work management

- Dashboard, Issue Center, Workflow Runs, Patch Review, Workflow Editor, Agents, Schedules, GitLab, Sessions, Knowledge, Analytics, Logs/Audit, Settings.
- WorkItem list filtering and incremental legacy ticket synchronization by stable `legacy:<ticket-id>` identity.
- Legacy status is derived from the existing pipeline stage model; import does not invent PatchSets, reviews or approvals.
- Versioned Workflow Definitions are persisted in the LAEP store and immutable per `(id, version)`.
- Workflow DAG validation checks IDs, types, titles, dependency references and cycles.

### Phase 2 — persistent scheduling and orchestration

- Persistent interval and cron schedules with IANA timezone validation.
- Workflow, legacy issue-poll, legacy advance and DSH Schedule Task targets.
- Schedule create/update/enable/disable/delete/manual-run APIs and UI.
- Execution history, leases, retry backoff, misfire policy (`fire_once` / `skip`) and bounded history retention.
- Workflow schedule dispatch creates a WorkItem and versioned WorkflowRun with an idempotency key.
- Durable Outbox uses leases, retry backoff and dead-letter state. `workflow.run_requested` is consumed and marks the Run ready for DSH execution.
- Task claims are atomic; task leases prevent duplicate concurrent execution and expired leases are recovered according to attempt budgets.
- Run pause/cancel is cooperative. An already-running DSH subagent cannot be forcibly killed by the HTTP control plane; cancellation blocks future tasks and ignores late results.

### Phase 3 — GitLab integration

- GitLab URL, project path, target branch, PAT and webhook callback configuration.
- PAT remains in the existing 0600 token file; the API returns only masked metadata.
- Webhook secret generation/rotation remains in the 0600 secret file; plaintext is returned only at generation time.
- Project webhook list, create/update by callback URL, test and delete through GitLab REST API.
- Accessible project listing and Merge Request listing.
- Existing inbound webhook receiver remains responsible for signature validation, event deduplication and event logging.
- Webhook event history is a redacted receipt log; GitLab-side raw delivery replay is not claimed because raw payloads are intentionally not persisted.

### Phase 4 — AI Session Workbench

- Legacy transcript sessions and LAEP task sessions are shown in one Session Registry.
- DSH `sessionId` is returned from the existing subagent activation and attached to Task, Run and WorkItem.
- Session timeline API supports bounded pagination and redacted event summaries.
- Session metadata includes the DSH navigation target where available; the UI can copy the target payload.
- Direct in-shell navigation is not implemented because the current plugin contract does not expose a documented navigation action.
- Raw chain-of-thought, raw tool arguments and full tool outputs are not displayed by default.

### Phase 5 — operational readiness

- Analytics for WorkItems, Runs, Tasks, PatchSets and quality checks.
- Domain event feed, audit log, Outbox visibility and dead-letter retry.
- Knowledge Base with draft/approved/archived lifecycle, optimistic version checks and search.
- DSH tools `laep_search_knowledge` only return maintainer-approved knowledge; agents can submit draft candidates.
- Independent automatic issue-scan and automatic AI-fix switches.
- Model routing and email/IM notification configuration surfaced in Settings.

## 3. Important API routes

All embedded routes are under `/laep/api` (standalone aliases are `/api`).

| Method   | Route                                           | Purpose                         |
| -------- | ----------------------------------------------- | ------------------------------- |
| GET      | `/command-center`                               | Dashboard aggregate             |
| GET      | `/work-items`, `/work-items/:id`                | Unified work items              |
| GET      | `/workflows` / POST `/workflows`                | Versioned definitions           |
| GET      | `/runs`, `/runs/:id`                            | Runs and task DAG               |
| POST     | `/runs`                                         | Start a run                     |
| POST     | `/runs/:id/{pause,resume,cancel,retry,advance}` | Run lifecycle                   |
| GET/POST | `/schedules`                                    | Persistent schedules            |
| POST     | `/schedules/:id/run`                            | Manual schedule trigger         |
| GET      | `/schedule-runs`                                | Schedule execution history      |
| GET/POST | `/automation`                                   | Automatic scan/fix switches     |
| GET      | `/sessions`, `/sessions/:issue/:id`             | Session registry and transcript |
| GET      | `/analytics`, `/events`, `/audit`, `/outbox`    | Operations and observability    |
| POST     | `/outbox/drain`, `/outbox/:id/retry`            | Outbox operations               |
| GET/POST | `/integrations/gitlab/webhooks`                 | GitLab webhook management       |
| GET      | `/integrations/gitlab/projects`                 | Accessible projects             |
| GET      | `/integrations/gitlab/merge-requests`           | MR list                         |
| GET/POST | `/knowledge`                                    | Knowledge management            |
| POST     | `/knowledge/:id/approve`                        | Approve knowledge               |

## 4. DSH tools

- `laep_create_work_item`
- `laep_start_workflow`
- `laep_run_next_task`
- `laep_command_center`
- `laep_create_patchset`
- `laep_submit_review`
- `laep_record_quality_check`
- `laep_record_approval`
- `laep_search_knowledge`
- `laep_submit_knowledge`

The HTTP API never executes an Agent. Agent work runs only through `laep_run_next_task` in a DSH Harness tool context. A persistent Workflow schedule creates a WorkItem/Run and marks it ready; it does not manufacture a DSH subagent context. For unattended execution, bind a persistent schedule to a DSH task whose prompt explicitly drains eligible LAEP Runs via the registered DSH tool, or use the DSH Schedule Task compatibility target. Validate the exact DSH profile and permission model before enabling this.

## 5. Safety and production boundaries

- `LAEP_ENABLE_AGENT_WRITES` remains opt-in. Implementation tasks require a dedicated linked worktree and validate it against the main checkout.
- No automatic push, MR creation, upstream PR, protected-branch write or merge is added by LAEP.
- GitLab integration APIs are explicit user-triggered actions; webhook registration requires a valid PAT and callback URL.
- The host DSH webServer is the embedded API security boundary. The standalone server binds to loopback by default; remote binding requires bearer authentication.
- No fine-grained application RBAC/SSO is implemented. Use DSH profile access controls and an authenticated reverse proxy/VPN for remote access.
- Storage is a single-node JSON store with an exclusive file lock and atomic rename. Do not run multiple writers against the same `LAEP_HOME`; use PostgreSQL before multi-instance deployment.
- Validate DSH >= 0.2.2-rc.1 and Node >= 24.9.0 in the deployment environment. Tests in the implementation sandbox were also executed on Node 22.16.0.

## 6. Verification

- `npm test`: 212 tests passing in the final implementation run.
- `node --check` over all project JavaScript files: passed.
- `npm run doctor`: storage/workflow diagnostics passed in the sandbox; the sandbox runtime is Node 22.16.0, below the declared DSH production requirement.
- Real DSH activation, GitLab credentials/network, webhook reachability, LLVM build/test farm, and workspace sandbox policy remain deployment acceptance tests.
