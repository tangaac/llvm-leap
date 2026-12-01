# LAEP delivery guide

LAEP (LLVM AI Engineering Platform) is the unified operator/control plane for the LLVM automation plugin.

- `client.js`: primary embedded React workspace mounted inside DSH.
- `platform/ui/index.html`: standalone responsive bilingual operator console.
- `platform/`: unified WorkItem, versioned Workflow, Run/Task state machine, persistent Scheduler, Outbox, Session Registry, Patch Review, Knowledge Base and API.
- `pipeline/`: retained compatibility/execution adapter for upstream LLVM issue polling, DSH role agents, transcript capture, GitLab webhook processing and existing internal MR flow.

## Product decisions

1. React is hosted by the existing DSH client ModuleLoader; no second React runtime or frontend build chain is introduced.
2. LAEP is the unified control plane. Pipeline tickets are synchronized into WorkItems by stable external identity; pipeline state remains untouched.
3. Schedule definitions and execution history are persistent LAEP entities. DSH Schedule Service is retained only as a compatibility delivery adapter for DSH Task targets.

## Local verification

```bash
npm test
npm run doctor
npm start
```

`npm start` starts the standalone authenticated bilingual operator console at `http://127.0.0.1:8787`. The full React workspace is embedded in DSH after the plugin is installed/reloaded. Data defaults to `~/tangyan/laep`; override with `LAEP_HOME`.

Supported DSH production line: Node.js >=24.9.0, DSH >=0.2.2-rc.1 <0.3.0. The test suite is also compatible with Node 22.

## DSH installation

Follow the plugin installation procedure in [`README.md`](README.md), reload the DSH profile, then open the LLVM Issue Workflow panel. Both `llvm_pipeline_*` and `laep_*` tool families remain registered.

## Operator experience 0.4.0

- Issue 360°: current state, complete recorded lifecycle/events, Run/Task DAG, per-step session links, pipeline event history, worktree and PatchSet references.
- Session workbench: captured transcript events where available; otherwise explicit task input/output and adapter limitation notice.
- Agent transparency: role catalog (mission/tool allowlist/forbidden actions) is separate from the actual `gate.md`, `worker.md`, and `checker.md` runtime prompt templates.
- Observability: Domain Events, Audit Log, and Outbox are explained separately. Process stdout/stderr remain in DSH/Node host logs.
- i18n: Chinese/English language preference in both embedded and standalone operator surfaces; state labels and key explanations are localized.
- Git-oriented review: base/head commit IDs, changed file list, insertions/deletions, immutable PatchSet diff and review gate.

See [`docs/laep-design/13-operator-experience-i18n.md`](docs/laep-design/13-operator-experience-i18n.md) for UX model and data semantics.

## Important automation semantics

- Automatic Issue Scanning and Automatic AI Fix are separate persisted switches. Manual triggers remain available while automatic triggers are disabled.
- A Workflow schedule creates a WorkItem and WorkflowRun. It does not execute an Agent outside a DSH Harness tool context.
- For unattended execution, configure a DSH Schedule Task whose prompt calls `laep_run_next_scheduled_task`. Each invocation claims one Outbox-ready Workflow schedule step when Automatic AI Fix is enabled. Include `work_item_template.workspace_path` in the Workflow schedule for an issue-fix Run that should reach implementation.
- Implementation needs `LAEP_ENABLE_AGENT_WRITES=1` and a clean `ai/*` linked worktree of the configured LLVM checkout as its baseline. Each attempt gets its own temporary checkout. Configure the DSH/OS sandbox to allow the attempt checkout and restrict the Agent's tools.
- Local verification is opt-in with `LAEP_ENABLE_LOCAL_VERIFICATION=1`. Enable it on a dedicated isolated build host with Git, CMake and Ninja. The verifier checks out the recorded commit, runs the configured LLVM test target, and records command outcomes and output digests.
- To finish an `llvm.issue-fix` Run, record an explicit maintainer approval for its PatchSet, then complete the checkpoint. Standalone approvals for these Runs require the API bearer token. The embedded panel uses the DSH host's access policy and records a shared operator identity.
- Cancel prevents subsequent workflow tasks and ignores late results; it cannot forcibly terminate an already running DSH subagent.

## Migration

Back up `~/tangyan/llvm-pipeline` and `~/tangyan/laep` before rollout. The LAEP JSON store migrates schema v1 to v2 on read/write. Ticket synchronization is incremental and idempotent. For an in-flight `llvm.issue-fix` Run, a single existing run-local PatchSet can be reused. If a Run is already waiting for approval with older Agent-reported checks, retry the Run to produce verifiable evidence.

For the full implementation details, routes, operational boundaries and verification record, see [`docs/laep-design/12-ui-productization-implementation.md`](docs/laep-design/12-ui-productization-implementation.md) and [`platform/README.md`](platform/README.md).
