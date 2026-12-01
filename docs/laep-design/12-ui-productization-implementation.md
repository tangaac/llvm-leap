# LAEP UI implementation

## Entry points

- `client-src/` is the embedded React workspace source. `npm run build:client` generates `client.js` for the DSH client loader.
- `platform/ui/index.html` is the standalone bilingual console.
- Both interfaces call the same LAEP HTTP API and application service.

## Current pages

Command Center, Work Items, Runs, Patch Review, Workflows, Agent Catalog, Schedules, GitLab, Sessions, Knowledge, Analytics, Observability and Settings.

WorkItem detail combines its event history, Workflow Runs, Task attempts, Sessions and PatchSets. Session pages show transcript events when the DSH adapter provides them; otherwise they identify the available task input, output and status evidence.

GitLab settings configure the base URL, project, target branch and token, then read accessible projects and Merge Requests. Webhook administration and remote GitLab writes are not implemented in this interface.

## Runtime boundaries

- Embedded routes use `/laep/api/*`; standalone routes use `/api/*`.
- HTTP and DSH tools share `platform/runtime.js` and `PlatformService`.
- HTTP requests do not execute Agents. Agent work runs through DSH Harness context.
- Schedules may target a LAEP Workflow or a DSH Schedule Task that calls a LAEP tool.

## UI change review

For interface changes, inspect the affected embedded or standalone entry in a real browser. Cover the changed action, its empty state and its failure state. Include a screenshot in the review record. Keep translations and both interface implementations aligned with the same LAEP API contract.
