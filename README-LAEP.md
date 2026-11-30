# LAEP delivery guide

LAEP (LLVM AI Engineering Platform) is the unified operator/control plane for the LLVM automation plugin.

- `client.js`: primary embedded React workspace mounted inside DSH.
- `platform/ui/index.html`: standalone responsive bilingual operator console.
- `platform/`: unified WorkItem, versioned Workflow, Run/Task state machine, persistent Scheduler, Outbox, Session Registry, Patch Review, Knowledge Base and API.
- `pipeline/`: retained compatibility/execution adapter for upstream LLVM issue polling, DSH role agents, transcript capture, GitLab webhook processing and existing internal MR flow.

## Product decisions

1. React is hosted by the existing DSH client ModuleLoader; no second React runtime or frontend build chain is introduced.
2. LAEP is the unified control plane. Legacy pipeline tickets are synchronized into WorkItems by stable external identity; legacy pipeline state remains untouched.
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

- Issue 360°: current state, complete recorded lifecycle/events, Run/Task DAG, per-step session links, legacy pipeline event history, worktree and PatchSet references.
- Session workbench: captured transcript events where available; otherwise explicit task input/output and adapter limitation notice.
- Agent transparency: role catalog (mission/tool allowlist/forbidden actions) is separate from the actual `gate.md`, `worker.md`, and `checker.md` runtime prompt templates.
- Observability: Domain Events, Audit Log, and Outbox are explained separately. Process stdout/stderr remain in DSH/Node host logs.
- i18n: Chinese/English language preference in both embedded and standalone operator surfaces; state labels and key explanations are localized.
- Git-oriented review: base/head commit IDs, changed file list, insertions/deletions, immutable PatchSet diff and review gate.

See [`docs/laep-design/13-operator-experience-i18n.md`](docs/laep-design/13-operator-experience-i18n.md) for UX model and data semantics.

## Important automation semantics

- Automatic Issue Scanning and Automatic AI Fix are separate persisted switches. Manual triggers remain available while automatic triggers are disabled.
- A Workflow schedule creates a WorkItem and WorkflowRun. It does not execute an Agent outside a DSH Harness tool context.
- For unattended DSH execution, configure a DSH schedule task to call the LAEP run tool, or use the DSH Task compatibility schedule target. Do not assume a scheduled LAEP Run will execute itself without a Harness context.
- Implementation remains disabled unless `LAEP_ENABLE_AGENT_WRITES=1`, a dedicated linked worktree is configured, and the DSH/OS sandbox enforces the intended tool allowlist.
- Cancel prevents subsequent workflow tasks and ignores late results; it cannot forcibly terminate an already running DSH subagent.

## Migration

Back up `~/tangyan/llvm-pipeline` and `~/tangyan/laep` before rollout. The LAEP JSON store migrates schema v1 to v2 on read/write. Legacy issue synchronization is incremental and idempotent; it does not fabricate historical PatchSets, reviews, approvals or Run history.

For the full implementation details, routes, operational boundaries and verification record, see [`docs/laep-design/12-ui-productization-implementation.md`](docs/laep-design/12-ui-productization-implementation.md) and [`platform/README.md`](platform/README.md).
