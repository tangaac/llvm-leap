# LAEP operator guide

LAEP is the repository's workflow and operator platform for LLVM engineering. It manages WorkItems, versioned Workflows, Runs, Task attempts, PatchSets, review gates, persistent schedules, and the Outbox.

## Product surfaces

- `client-src/` builds the React workspace embedded in DSH.
- `platform/ui/index.html` serves the standalone operator console.
- `platform/` owns WorkItem, Workflow, Run, Task, PatchSet, Review, Approval, Schedule, Session, Knowledge, and Outbox behavior.

Both consoles use `/laep/api/*` (standalone alias `/api/*`) and the same application service and store.

## Start

```sh
npm install
npm run build:client
npm start
```

Standalone console: `http://127.0.0.1:8787`.

For the embedded workspace, start DSH Web at the repository root with `npx @deepseek-ai/dsh web --no-open`, then install or reload the plugin. DSH hosts the client with its own React runtime and supported UI primitives.

## Persistent data and runtime

Data defaults to `~/tangyan/laep`; set `LAEP_HOME` to use another directory. The JSON store currently accepts schema v1 and v2 and writes schema v2. Do not run multiple LAEP processes against one data directory.

Set `LAEP_LLVM_CHECKOUT` to choose the local LLVM checkout. LAEP fetches GitHub upstream read-only into its own `refs/laep/upstream-main` baseline. Agent writes require `LAEP_ENABLE_AGENT_WRITES=1` and use an isolated attempt worktree. Local LLVM verification additionally requires `LAEP_ENABLE_LOCAL_VERIFICATION=1` on a host with Git, CMake and Ninja.

The GitLab settings page stores URL, project path, target branch and a masked Personal Access Token. Supply the token through `GITLAB_TOKEN` or `~/.laep-gitlab-token` (mode `0600`). The current integration reads accessible projects and Merge Requests; GitLab Webhook management and remote writes are not part of this runtime.

## Automation and workflow execution

Create and inspect automations in the operator console. Definitions select a manual, cron or event trigger and a guarded Agent, registered script or workflow action. See [Automation setup and examples](platform/README.md#automations) for the DSH dispatcher and API.

- Workflows are versioned and immutable after publication. A Run pins its workflow definition and execution contract.
- A WorkItem can have multiple Runs. Each Task attempt gets a unique lease and isolated workspace.
- HTTP routes can create and control Runs, but do not execute Agents. DSH tools use the Harness context to run one task at a time.
- A Workflow schedule creates a WorkItem and Run. A DSH Schedule Task may call `laep_run_next_scheduled_task` for unattended DSH execution.
- Task results, attempt history, PatchSets, reviews and checks are recorded through the application service.
- Maintainer approval is tied to the exact PatchSet. Changing the patch requires fresh review and verification evidence.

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

## Safety and access

- GitHub upstream remains read-only. Humans perform upstream comments, issue changes and PR creation.
- Agent code writes are disabled unless explicitly enabled and are confined to the current attempt worktree.
- Cancelled and superseded attempts cannot write results over a newer attempt.
- The embedded API relies on DSH host access controls. The standalone server binds to loopback by default; non-loopback binds require its bearer token.
- Session views redact sensitive values and show task input/output when the DSH host does not expose raw messages.

For API routes, store details and operational limits, see [`platform/README.md`](platform/README.md).
