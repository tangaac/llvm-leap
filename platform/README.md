# LAEP Platform

LAEP is the sole workflow and operator platform in this repository. It provides the WorkItem / Workflow / Run / Task / PatchSet / Review / Approval model for LLVM engineering work.

## Components

| Path | Responsibility |
|---|---|
| `domain/` | WorkItem, Workflow, Task, Run, PatchSet and approval invariants |
| `workflows/` | Editable workflow recipes and validation |
| `application/automations.js` | Automation definitions, triggers, persistent Run queue and dispatcher |
| `application/service.js` | Transactional commands, queries, Knowledge Base |
| `application/store.js` | Schema v2 JSON store, lock, atomic rename, events, audit, outbox |
| `application/scheduler.js` | Persistent interval/cron scheduler, leases, misfire and retry policy |
| `application/outbox.js` | Durable event delivery, leases, exponential retry and dead letters |
| `application/runner.js` | Atomic task claims, DSH Harness invocation, PatchSet/quality/review binding |
| `runtime/dsh-executor.js` | DSH subagent bridge and implementation safety checks |
| `runtime/git-snapshot.js` | Immutable local PatchSet snapshot without changing the user's index or branch |
| `dsh-tools.js` | `laep_*` tools registered in DSH |
| `web-api.js` | Embedded DSH Control Plane API `/laep/api/*` |
| `api/server.js` | Standalone HTTP server delegating to the same `web-api.js` and store |
| `ui/index.html` | Standalone bilingual operator console |

## Storage and migration

Default data directory: `~/tangyan/laep` (override using `LAEP_HOME`). The JSON store is single-writer: each transaction acquires an exclusive lock, reads the latest state, writes a temporary file and atomically renames it. Schema v1 is accepted and upgraded to schema v2 defaults on read/write.

Schema v2 includes:

- `work_items`, `workflow_runs`, `workflow_definitions`, `tasks`
- `patchsets`, `quality_checks`, `reviews`, `approvals`
- `schedules`, `schedule_runs`, `outbox`
- `sessions`, `automation`, `automation_definitions`, `automation_runs`, `automation_deliveries`
- `knowledge_entries`, `events`, `audit_log`

Do not run multiple LAEP processes against one `LAEP_HOME`. Use PostgreSQL before multi-instance or high-write deployment.

## Workflow lifecycle

1. Create a WorkItem.
2. Start a versioned WorkflowRun. The definition version is immutable.
3. Tasks are claimed atomically with a unique attempt lease. Task completion and its PatchSet, verification or review record commit together.
4. Expired leases are requeued within `retry_policy.max_attempts`. Pre-isolation implementation attempts that shared a worktree stop for manual intervention on expiry.
5. Failed task outputs are retried within the same attempt budget.
6. Human checkpoints move the Run to `waiting_human`.
7. Implementation runs in an attempt-specific checkout. Verification and independent review each check out the resulting PatchSet's exact commit.
8. The `llvm.issue-fix` maintainer checkpoint completes only when its pinned PatchSet has a passing recorded verification, an accepted review, no unresolved critical or high findings, and an approval from the operator channel.

Pause is cooperative: an already-running subagent can finish, but the Run remains paused and no next task is claimed. Cancel prevents future task claims and ignores late results; it cannot forcibly kill a DSH subagent already executing in another host context.

## Automations

Use **Automations** in either console or POST a JSON definition to `/api/automations`
(`/laep/api/automations` in DSH). For example, this queues an audit at 9 AM Shanghai time on weekdays:

```json
{
  "name": "Workspace audit",
  "enabled": true,
  "trigger": { "type": "cron", "schedule": "0 9 * * 1-5", "timezone": "Asia/Shanghai" },
  "action": { "type": "script", "script": "worktree_audit" }
}
```

- For manual dispatch only, use `{ "type": "manual" }`. **Queue run** also works on
  disabled definitions. Disabling a definition stops future automatic triggers.
- Event triggers specify `source` (`github` or `gitlab`), `on` (an event name
  such as `issues.labeled`, or a trailing wildcard), and optional `equals` filters keyed
  by dotted JSON paths. POST provider deliveries to `/api/automations/events/<source>`.
  Set `LAEP_GITHUB_WEBHOOK_SECRET` or `LAEP_GITLAB_WEBHOOK_SECRET` on the host.
  The receiver requires the provider signature or token and its delivery ID.
  The delivery ID is recorded with all matched runs in one transaction.
- For an agent action, use `{ "type": "agent", "work_item_id": "wi_…", "agent_profile": "llvm.triage", "instructions": "Summarize the issue and propose checks." }`.
  Agent actions use a guarded read-only profile.
- For a workflow action, use `{ "type": "workflow", "work_item_id": "wi_…", "workflow_id": "llvm.issue-fix", "workflow_version": 4 }`.
  Each agent step in an Automation recipe must select a guarded `agent_profile`.
  Task `instructions` allow recipe authors to add directions within that profile's
  tool permissions. Workflow actions use the same PatchSet and approval rules as the console.

To let an issue event resolve the work item, set the action's `work_item` to
`{ "type": "event_issue", "repository": "llvm/llvm-project" }` in place of `work_item_id`.
For example, this rule queues the LLVM recipe for each issue that receives the label:

```json
{
  "name": "LLVM issues marked ai-fix",
  "enabled": true,
  "trigger": { "type": "event", "source": "github", "on": "issues.labeled", "equals": { "label.name": "ai-fix" } },
  "action": {
    "type": "workflow",
    "workflow_id": "llvm.issue-fix",
    "work_item": { "type": "event_issue", "repository": "llvm/llvm-project" }
  },
  "timeout_seconds": 3600
}
```

GitHub issue events use `repository.full_name` and `issue.number`. GitLab issue
events use `project.path_with_namespace` and `object_attributes.iid` (trigger
`on: "issue"`). An event must match the configured repository to create or reuse a work item.
The provider, repository and issue number together identify the item. The queued run
stores the resolved LAEP ID, so later definition edits and webhook retries use the
original target. Manual dispatch of an event-bound rule requires a LAEP
`work_item_id`. Repository selection identifies the issue. The workflow checkout
comes from the work item's workspace configuration or the host configuration.

The host polls for cron triggers and script actions every five seconds. Missed cron
intervals collapse into one run after a restart. Queued runs preserve the action
configuration they received at trigger time. The JSON store assumes one service host.
A claim expires after 30 seconds without a heartbeat. The worker renews it every
10 seconds while working, including the linked workflow task claim. The per-claim
execution limit is `timeout_seconds` (1–3600, default 3600) and is fixed when the
run is queued. Each step of a multi-step workflow gets its own limit.
An expired worker cannot publish results or register a new GitLab delivery intent.

When the worker restarts, an expired run returns to the queue with backoff.
An unlinked workflow, a read-only agent or a registered script marked replay safe
gets up to three automatic recoveries. Once a workflow has been created, recovery
resumes the same workflow and uses each task's attempt budget. A recorded GitLab
delivery intent is reconciled by the Outbox. A script without a replay guarantee
stops with an unknown outcome if execution may already have started. Inspect its
effects before dispatching again.

For unattended DSH execution, give the DSH schedule task the
[Automation worker prompt](prompts/automation-worker.md). It calls
`laep_dispatch_automation` once and summarizes the recorded outcome. Either let it
run on a recurring schedule or set
`LAEP_AUTOMATION_DSH_TASK_ID` to that task's ID so the plugin requests it when
Agent or workflow work is queued. The DSH tool can also be invoked directly.
The standalone console can queue these actions. Run in DSH mode to execute them.
To switch modes using the same data, stop the standalone server and use the same
`LAEP_HOME` for DSH. Each worker invocation advances one workflow
step and puts the action back in the queue until it finishes or awaits a human decision.

Each claimed workflow step saves a Markdown handoff for that attempt. Expand
**Handoff document** in the run to see the previous result, inputs, current
PatchSet and gates, and acceptance criteria. **Task evidence** shows the handoff
for each attempt. See [stage reports and handoff examples](REPORTS.md).

| Method | Route | Behavior |
|---|---|---|
| GET/POST | `/automations` | List or create definitions |
| GET/POST | `/automations/:id` | Read or update one definition |
| POST | `/automations/:id/dispatch` | Queue a manual run. Accepts an optional `idempotency_key` and a `work_item_id` for event-bound definitions. |
| GET | `/automation-runs`, `/automations/:id/runs` | Run history |
| POST | `/automation-runs/:id/cancel` | Cancel a queued run before execution or workflow creation |
| POST | `/automations/events/:source` | Receive an authenticated provider event |

The prior schedule and webhook endpoints remain available for existing data and clients.
Move triggers to the new Automation API explicitly. Disable the corresponding old
schedule or webhook route before enabling a replacement to avoid duplicate work.

## Existing schedule API

Supported schedule kinds: `interval`, `cron`. Cron timezone uses IANA names such as `Asia/Shanghai`.

Supported target types:

- `workflow`: create a WorkItem and start a versioned LAEP Run.
- `dsh_task`: call DSH Schedule Service `schedule.run({ id })` for a DSH-hosted LAEP task.

The scheduler records execution history, leases, idempotency keys, retry backoff and misfire behavior. `fire_once` (default) runs once after downtime; `skip` discards an occurrence that is more than one cadence window late. Overlap is intentionally serialized per schedule.

A Workflow schedule creates a queued Run. For unattended processing, schedule a DSH task whose prompt calls `laep_run_next_scheduled_task`. The tool claims one Outbox-ready step from a Workflow schedule, with a single live scheduled claim and the Automatic AI Fix switch applied at claim time. Pass `work_item_template.workspace_path` when creating a schedule with an implementation workspace. For manual runs, use `laep_run_next_task` with the Run ID.

## Outbox

`workflow.run_requested` is enqueued transactionally with Run creation. The Outbox worker claims events with leases, dispatches registered handlers, retries with exponential backoff and dead-letters after the attempt limit. The current handler marks a Run `dispatch_status=ready` for DSH execution; it does not execute an Agent.

## DSH tools

- `laep_create_work_item`
- `laep_start_workflow`
- `laep_run_next_task`
- `laep_run_next_scheduled_task`
- `laep_command_center`
- `laep_create_patchset`
- `laep_submit_review`
- `laep_record_quality_check`
- `laep_record_approval`
- `laep_search_knowledge`
- `laep_submit_knowledge`

HTTP advance returns `requires_dsh` without claiming a task. The `laep_record_approval` tool is available for manually managed PatchSets. For `llvm.issue-fix`, use the maintainer channel in the embedded panel or authenticate to the standalone API using its bearer token.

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
| GET/POST | `/automation` | Automatic Workflow execution setting |
| GET | `/sessions`, `/sessions/by-id/:id` | Session registry and task evidence |
| GET | `/analytics`, `/events`, `/audit`, `/outbox` | Observability |
| POST | `/outbox/drain`, `/outbox/:id/retry` | Outbox operations |
| GET | `/integrations/gitlab` | GitLab connection and masked token status |
| POST | `/integrations/gitlab/config`, `/token`, `/test` | Update connection, save token, test access |
| GET | `/integrations/gitlab/projects` | Accessible projects |
| GET | `/integrations/gitlab/merge-requests` | Merge Request list |
| GET/POST | `/knowledge` | Knowledge entries |
| POST | `/knowledge/:id/approve`, `/archive` | Knowledge lifecycle |
| POST | `/patchsets` | Create immutable PatchSet |
| GET | `/patchsets/:id` | PatchSet and quality gate |
| POST | `/patchsets/:id/reviews`, `/checks`, `/findings` | Review/check/finding commands |
| POST | `/approvals` | Exact-version approval |

## Security

- GitLab token uses `GITLAB_TOKEN` or `~/.laep-gitlab-token` with mode `0600`; API responses expose masked values.
- Session timeline is redacted; raw reasoning/tool payloads are not shown by default.
- Agent implementation requires `LAEP_ENABLE_AGENT_WRITES=1` and a clean source worktree validated against the main checkout. DSH and OS-level sandboxing enforce tool allowlists.
- `LAEP_ENABLE_LOCAL_VERIFICATION=1` enables the CMake/Ninja verifier. Run it in an isolated deployment with no credentials accessible to build processes. The verifier stores commands, exit codes, environment fingerprints and output digests. Use `LAEP_LIT_TARGET` to select the LLVM test target.
- No automatic push, MR merge, upstream PR or protected branch mutation is implemented.
- No fine-grained application RBAC/SSO is implemented. The embedded API relies on DSH host access controls. Standalone server binds to loopback by default and requires bearer authentication on non-loopback binds.

## Validation

```bash
npm test
npm run doctor
node --check index.js
```

The test suite uses isolated state and simulated integrations. A real DSH profile, GitLab project and LLVM build farm still require deployment acceptance testing.

## Full mock lifecycle

Run `node platform/cli.js mock-run` to execute a deterministic, network-free lifecycle against the real LAEP application services and state machine: create a sample WorkItem, start `llvm.issue-fix@4`, deliver the transactional Outbox event, run scripted triage/implementation/independent-review roles with a platform-captured build gate, register the GitLab delivery intent and complete it through the Outbox, record an immutable mock PatchSet and passing verification evidence, bind a maintainer approval to its digest, and complete the human checkpoint. It prints a JSON report with IDs, task/session states, Outbox, event and audit summaries. The default temporary store is removed after success. Use `--keep` to retain it under a temporary directory, or `--home=/absolute/path` to inspect data in a chosen isolated directory. The mock does not call DSH, Git, CMake/Ninja, GitHub, GitLab or mail; successful mock evidence is lifecycle evidence only, not LLVM build evidence.

The verified recipe is available as `llvm.issue-fix@4` for existing work items and API callers. Its agent steps select independent reusable profiles through `agent_profile`. You can copy and edit the recipe, or configure a read-only agent action directly. Reproduce the DSH role checks with `bash tests/fixtures/laep-dsh/verify.sh` from the repository root. The fixture uses DSH Web, a local scripted Messages endpoint, Git, CMake and Ninja.

For UI debugging, run `node platform/cli.js mock-seed --home=/absolute/path/to/isolated-laep`. This idempotently adds a broad fixture set without deleting existing records: WorkItem kinds and statuses, queued/running/waiting/failed/paused/cancelled Runs, pending and retryable Tasks, passing and failing PatchSet gates, schedules and schedule history, draft/approved/archived knowledge, sessions, audit/events, analytics and Outbox pending/processing/dead-letter cases. Every fixture is synthetic and marked `[MOCK]`; the seeder does not dispatch schedules, call integrations, or create credentials. Point the console's `LAEP_HOME` at that same directory. The fixture version marker prevents duplicate seeding on repeat runs.


## Operator UI

The embedded DSH panel (`../client.js`) and standalone console (`ui/index.html`) provide bilingual WorkItem detail, workflow task/session navigation, prompt transparency, Git-oriented PatchSet inspection, and explained Domain Events / Audit / Outbox views.

The work item, run and review queues open a shared work item view. Use its
Progress, Runs, Patch & review, Sessions and History sections to follow one
item. The DSH panel shows findings beside the selected commit's diff and keeps
the decision controls in the patch section. Session traces open in a drawer.
The standalone console preserves older run and patch links and opens them in
the shared work item view.

See [Automation reports and GitLab message examples](REPORTS.md).
