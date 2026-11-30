# LAEP Platform

LAEP is a modular-monolith engineering control plane. It provides the shared WorkItem / Workflow / Run / Task / PatchSet / Review / Approval model for the LLVM issue automation plugin while preserving the legacy `pipeline/` implementation as a compatibility adapter.

## Components

| Path | Responsibility |
|---|---|
| `domain/` | WorkItem, Workflow, Task, Run, PatchSet and approval invariants |
| `workflows/` | Versioned JSON DAG definitions and validation |
| `application/service.js` | Transactional commands, queries, legacy synchronization, Knowledge Base |
| `application/store.js` | Schema v2 JSON store, lock, atomic rename, events, audit, outbox |
| `application/scheduler.js` | Persistent interval/cron scheduler, leases, misfire and retry policy |
| `application/outbox.js` | Durable event delivery, leases, exponential retry and dead letters |
| `application/runner.js` | Atomic task claims, DSH Harness invocation, PatchSet/quality/review binding |
| `runtime/dsh-executor.js` | DSH subagent bridge and implementation safety checks |
| `runtime/git-snapshot.js` | Immutable local PatchSet snapshot without changing the user's index or branch |
| `dsh-tools.js` | `laep_*` tools registered in DSH |
| `web-api.js` | Embedded DSH Control Plane API `/laep/api/*` |
| `api/server.js` | Standalone HTTP server delegating to the same `web-api.js` and store |
| `ui/index.html` | Compatibility console for standalone mode; not the primary React workspace |

## Storage and migration

Default data directory: `~/tangyan/laep` (override using `LAEP_HOME`). The JSON store is single-writer: each transaction acquires an exclusive lock, reads the latest state, writes a temporary file and atomically renames it. Schema v1 is accepted and upgraded to schema v2 defaults on read/write.

Schema v2 includes:

- `work_items`, `workflow_runs`, `workflow_definitions`, `tasks`
- `patchsets`, `quality_checks`, `reviews`, `approvals`
- `schedules`, `schedule_runs`, `outbox`
- `sessions`, `legacy_sync`, `automation`
- `knowledge_entries`, `events`, `audit_log`

Do not run multiple LAEP processes against one `LAEP_HOME`. Use PostgreSQL before multi-instance or high-write deployment.

## Workflow lifecycle

1. Create or synchronize a WorkItem.
2. Start a versioned WorkflowRun. The definition version is immutable.
3. Tasks are claimed atomically with a lease. Concurrent workers cannot claim the same live task.
4. Expired leases are requeued within the task's `retry_policy.max_attempts` budget.
5. Failed task outputs are retried within the same attempt budget.
6. Human checkpoints move the Run to `waiting_human`.
7. Implementation output is snapshotted into a content-addressed PatchSet; verification and independent review bind to that exact diff hash.
8. Maintainer approval is required for the final quality gate.

Pause is cooperative: an already-running subagent can finish, but the Run remains paused and no next task is claimed. Cancel prevents future task claims and ignores late results; it cannot forcibly kill a DSH subagent already executing in another host context.

## Persistent scheduler

Supported schedule kinds: `interval`, `cron`. Cron timezone uses IANA names such as `Asia/Shanghai`.

Supported target types:

- `workflow`: create a WorkItem and start a versioned LAEP Run.
- `legacy_poll`: invoke the legacy upstream issue poller.
- `legacy_advance`: invoke one legacy pipeline step.
- `dsh_task`: call DSH Schedule Service `schedule.run({ id })` for compatibility.

The scheduler records execution history, leases, idempotency keys, retry backoff and misfire behavior. `fire_once` (default) runs once after downtime; `skip` discards an occurrence that is more than one cadence window late. Overlap is intentionally serialized per schedule.

A Workflow schedule creates a queued Run; it does not create a DSH agent execution context. Agent execution must happen inside `laep_run_next_task` in a DSH Harness tool context. For unattended processing, bind a DSH Schedule Task to a prompt that invokes the LAEP run tool, or use the DSH Task compatibility target.

## Outbox

`workflow.run_requested` is enqueued transactionally with Run creation. The Outbox worker claims events with leases, dispatches registered handlers, retries with exponential backoff and dead-letters after the attempt limit. The current handler marks a Run `dispatch_status=ready` for DSH execution; it does not execute an Agent.

## DSH tools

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

The HTTP API never executes Agents. This is deliberate: the DSH subagent seam and per-profile tool permissions are only available in a DSH tool context.

## API

Embedded DSH prefix: `/laep/api/*`. Standalone alias: `/api/*`.

| Method | Route | Purpose |
|---|---|---|
| GET | `/health`, `/command-center` | Health and dashboard |
| GET | `/work-items`, `/work-items/:id` | WorkItem list/detail |
| POST | `/work-items` | Create WorkItem |
| GET/POST | `/workflows` | List/publish immutable workflow version |
| GET | `/runs`, `/runs/:id` | Run list/detail |
| POST | `/runs` | Start Run |
| POST | `/runs/:id/pause`, `/resume`, `/cancel`, `/retry`, `/advance` | Run control |
| POST | `/tasks/:id/complete` | Human checkpoint |
| GET/POST | `/schedules` | Schedule CRUD |
| POST | `/schedules/:id/run` | Manual trigger |
| GET | `/schedule-runs` | Schedule history |
| GET/POST | `/automation` | Independent auto-scan/auto-fix flags |
| GET | `/sessions`, `/sessions/:issue/:id` | Session registry/transcript |
| GET | `/analytics`, `/events`, `/audit`, `/outbox` | Observability |
| POST | `/outbox/drain`, `/outbox/:id/retry` | Outbox operations |
| GET/POST | `/integrations/gitlab/webhooks` | Project Webhook management |
| GET | `/integrations/gitlab/projects` | Accessible projects |
| GET | `/integrations/gitlab/merge-requests` | Merge Request list |
| GET/POST | `/knowledge` | Knowledge entries |
| POST | `/knowledge/:id/approve`, `/archive` | Knowledge lifecycle |
| POST | `/patchsets` | Create immutable PatchSet |
| GET | `/patchsets/:id` | PatchSet and quality gate |
| POST | `/patchsets/:id/reviews`, `/checks`, `/findings` | Review/check/finding commands |
| POST | `/approvals` | Exact-version approval |

## Security

- GitLab PAT and Webhook Secret use existing 0600 files; API responses expose masked values.
- Webhook registration uses the configured GitLab URL and project; callback URL must be HTTP(S).
- Session timeline is redacted; raw reasoning/tool payloads are not shown by default.
- Agent implementation requires `LAEP_ENABLE_AGENT_WRITES=1` and a dedicated linked worktree validated against the main checkout. Keep disabled until DSH and OS-level sandboxing enforce tool allowlists.
- No automatic push, MR merge, upstream PR or protected branch mutation is implemented.
- No fine-grained application RBAC/SSO is implemented. The embedded API relies on DSH host access controls. Standalone server binds to loopback by default and requires bearer authentication on non-loopback binds.

## Validation

```bash
npm test
npm run doctor
node --check index.js
```

The final implementation test run covers 212 tests. A real DSH profile, GitLab project, webhook network path, LLVM build farm and isolated worktree still require deployment acceptance testing.


## Operator UI 0.4.0

The embedded DSH panel (`../client.js`) and standalone console (`ui/index.html`) provide bilingual Issue 360° detail, workflow task/session navigation, legacy issue history, prompt transparency, Git-oriented PatchSet inspection, and explained Domain Events / Audit / Outbox views. See [`../docs/laep-design/13-operator-experience-i18n.md`](../docs/laep-design/13-operator-experience-i18n.md) for evidence semantics and adapter limits.
