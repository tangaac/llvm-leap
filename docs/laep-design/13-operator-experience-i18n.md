# LAEP Operator Experience 0.4.0

**Release:** 0.4.0
**Scope:** issue traceability, session observability, bilingual UI, Agent transparency, workflow visualization and Git-oriented patch review.

## 1. Product principles

1. **A status is not a history.** A WorkItem's current status is a projection. The detail view must expose the underlying events, Runs, Tasks, Sessions, PatchSets and (for imported legacy issues) the original pipeline event log.
2. **Never fabricate an AI transcript.** A Session ID, Task output and captured assistant/tool events are different evidence classes. The UI identifies which evidence is available.
3. **Roles are not processes.** `platform/team/roles.json` describes role missions and tool boundaries. `pipeline/prompts/{gate,worker,checker}.md` are the actual Legacy Pipeline prompt templates. The UI presents these separately.
4. **Observability products have distinct meanings.** Domain Events describe domain state transitions; Audit describes administrative actions and actors; Outbox describes delivery state. They are not process stdout/stderr logs and are not AI conversations.
5. **Git evidence is immutable.** PatchSet diff SHA, base/head commit, changed files and review gates are displayed together. No UI action implies an unapproved push or merge.
6. **Bilingual by design.** Navigation, core labels, state labels and explanatory copy use a language dictionary; the selected language is persisted locally.

## 2. Issue 360° view

`GET /api/work-items/:id` (also `/laep/api/work-items/:id`) returns:

- WorkItem fields and current status.
- Runs ordered by creation time, each with its Tasks.
- All Tasks, PatchSets, Session registry rows.
- Domain events associated with the WorkItem, its Runs, Tasks and PatchSets.
- Audit rows associated with the WorkItem, Runs and PatchSets.

The DSH Issue Center and standalone console use this payload to render:

- issue description and metadata;
- workflow run and task nodes with task status, role, attempt count, output summary and error;
- direct navigation to a linked session from a task;
- status/event history with structured payload;
- imported Legacy Pipeline history, worktree, archived log and role sessions when the source issue number is available;
- PatchSet base/head commit and code-change links.

Legacy issue detail is exposed read-only through `GET /api/legacy-pipeline/issues/:number`, delegated to the existing pipeline `issue` reader.

## 3. Session evidence model

The Session workbench supports two paths:

- **Captured transcript:** `pipeline/transcript.js` stores JSONL events for known subagent sessions; `session_detail` renders assistant messages and tool call/result summaries. The UI supports pagination for transcript endpoints.
- **Task-backed session:** LAEP stores the Session ID against a Task. `GET /api/sessions/by-id/:id` returns the linked Task and available task events. If the host adapter did not persist raw messages, the response explicitly says so and the UI shows task state, input artifacts, output and error instead.

Raw hidden model reasoning is not exposed. Tool arguments and raw tool output remain subject to the existing redaction policy.

## 4. Agent and workflow transparency

`GET /api/roles` returns role mission, allowed tools and forbidden operations. `GET /api/prompts` returns the source text for the three actual Legacy Pipeline prompt templates. These are intentionally separate:

| UI concept      | Source                        | Meaning                           |
| --------------- | ----------------------------- | --------------------------------- |
| Agent role      | `platform/team/roles.json`    | Responsibility and tool boundary  |
| Pipeline prompt | `pipeline/prompts/*.md`       | Actual runtime prompt template    |
| Workflow task   | Versioned workflow definition | A unit of work assigned to a role |
| Workflow run    | Persistent state              | One execution instance            |

Workflow diagrams display task dependencies. A displayed dependency is derived from `depends_on`; task order alone is not treated as a dependency edge.

## 5. Observability semantics

| View          | Data                            | Answers                                                             |
| ------------- | ------------------------------- | ------------------------------------------------------------------- |
| Domain Events | `events[]`                      | What domain state changed, and when?                                |
| Audit         | `audit_log[]`                   | Who performed which operation on which subject?                     |
| Outbox        | `outbox[]`                      | Which background messages are pending, delivered, retrying or dead? |
| AI Sessions   | transcript/task session records | What captured Agent messages, tool calls and task outputs exist?    |
| Process logs  | DSH / Node host logging         | What did the server process write to stdout/stderr?                 |

The LAEP API does not currently ingest DSH/Node process stdout/stderr into the domain event store. The UI says this explicitly rather than relabeling events as logs.

## 6. Git-oriented code review

PatchSet detail surfaces immutable diff SHA, base commit, head commit, branch, changed file list, insertion/deletion counts, quality checks, reviews, findings and approval gate. The current diff viewer opens the stored unified diff. This is a read-only review surface; it does not create commits, push branches or merge MRs.

## 7. i18n and visual language

- Locale preference: `laep-lang` in local browser storage (`zh` default, `en` optional).
- State colors: green = successful/approved; amber = waiting/paused; red = failed/blocked; blue = active/information; neutral = queued/unknown.
- Numeric metrics use tabular numerals and consistent scale.
- IDs and commit SHAs use monospace typography; descriptive text uses normal UI typography.
- Empty states explain what has not happened yet; they do not imply an error.
- Destructive or approval actions remain separate from navigation and inspection.

The DSH embedded panel uses DSH primitives when available and inline design tokens as fallbacks. The standalone console is dependency-free HTML/CSS/JS and uses the same terminology and evidence model.

## 8. Known adapter boundary

A complete conversation replay is possible only when the DSH session event capture path is active and the provider preserves the requested session ID. For other execution paths, LAEP can reliably show task metadata and structured outputs but cannot reconstruct messages that were never emitted to or persisted by the adapter. A future DSH session connector can extend this without changing the Issue/Run/Task model.
