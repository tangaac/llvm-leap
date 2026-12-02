# LAEP operator experience and internationalization

## Product principles

1. A WorkItem status is a projection. The UI shows its Domain Events, Workflow Runs, Tasks, Sessions and PatchSets as separate evidence.
2. Never fabricate an Agent transcript. If DSH does not expose raw session messages, show the Task input, output, status and an explicit adapter notice.
3. A role definition describes responsibilities and tool boundaries. A Workflow Task assigns work to a role; neither is a running process.
4. Domain Events, Audit, Outbox and process logs answer different questions and stay separate in the UI.
5. PatchSet review evidence binds to immutable diff and commit identifiers. Inspection does not imply a push or merge.
6. Navigation, core labels, state labels and explanatory copy are available in Chinese and English.

## WorkItem detail

`GET /api/work-items/:id` (also `/laep/api/work-items/:id`) returns WorkItem fields, Runs and Tasks, Session registry rows, PatchSets, related Domain Events and relevant Audit records.

The embedded and standalone consoles use this response to show:

- WorkItem description, source and current status;
- Workflow Run and Task DAGs with roles, attempts, outputs and errors;
- navigation from a Task to its Session;
- the WorkItem event timeline;
- PatchSet commit IDs, changed files and quality gates.

## Session evidence

LAEP associates DSH Session IDs with Task attempts. `GET /api/sessions/by-id/:id` returns the Task, available attempt record, redacted prompt evidence and session timeline. When the DSH host does not expose raw messages, the UI says so and presents stored task evidence instead.

Raw hidden model reasoning is never exposed. Prompt and trace evidence follows the runtime redaction rules.

## Agent and Workflow transparency

`GET /api/roles` returns the role catalog released with the selected Workflow. `GET /api/prompts` returns versioned prompt assets from that same Workflow release. These views distinguish:

| UI concept | Source | Meaning |
|---|---|---|
| Agent role | `platform/team/roles.json` and Workflow release manifest | Responsibilities and tool boundaries |
| Prompt asset | Versioned Workflow release | Text supplied to the role |
| Workflow Task | Published Workflow definition | A unit of work assigned to a role |
| Workflow Run | LAEP store | One execution of a pinned Workflow version |

Workflow diagrams use `depends_on` to draw dependency edges; task ordering alone does not create a dependency.

The standalone Run Inspector is addressable as `#runs/:id` and shows the pinned Workflow, dependency graph, Task attempts, available Session links and Run events. Attempt counters without structured attempt records are labeled as incomplete evidence. Both command centers label the connectivity check as API liveness; it does not claim that every integration or worker is healthy.

## Observability

| View | Data | Answers |
|---|---|---|
| Domain Events | `events[]` | Which domain state changed, and when? |
| Audit | `audit_log[]` | Who performed an operation on which subject? |
| Outbox | `outbox[]` | Which background messages are pending, retrying, delivered or dead? |
| Sessions | Task attempt and Session records | What prompt, tool and task evidence was recorded? |
| Process logs | DSH / Node host logging | What did the server process write to stdout or stderr? |

The LAEP API does not ingest DSH or Node process logs into the Domain Event store.

## Patch review and locale

PatchSet detail shows the immutable diff hash, base/head commits, changed files, checks, reviews, findings and approval gate. The diff viewer is read-only.

Human review and approval IDs are supplied by the authenticated operator adapter for governed `llvm.issue-fix` PatchSets. Browser request bodies do not choose the reviewer or approver identity. Human reviews for those PatchSets must use the operator channel; AI and security review records retain their role identity.

The standalone PatchSet detail groups gate state, review findings, quality-check evidence, approvals and diff under one PatchSet digest. Approval verification state and any missing check evidence are shown explicitly. The DSH Patch Review card uses the same gate and evidence fields while providing the available review actions.

The browser stores locale preference in `laep-lang` (`zh` by default, `en` optional). State colors distinguish success, waiting, failure, active and neutral states. Empty states explain what has not happened yet without presenting absence as an error.

The embedded panel uses DSH UI primitives when available; the standalone console uses its own styles while following the same terminology and API semantics.
