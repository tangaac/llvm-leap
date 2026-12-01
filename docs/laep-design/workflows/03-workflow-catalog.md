# LAEP Workflow catalog

## Workflow model

A Workflow is an immutable, versioned definition containing task types, roles, dependencies, tool policies, input and output contracts, human checkpoints and failure policy. A Run pins the published version it started with.

Current WorkItems are created through the operator interface, HTTP API, DSH tools or a configured LAEP schedule. External Issue discovery is not enabled in this runtime.

## Published Workflows

| ID | Current version | Purpose |
|---|---:|---|
| `llvm.issue-fix` | 2 | Analyze, implement and verify a fix; record independent review and maintainer approval against one PatchSet |
| `llvm.patch-review` | 1 | Inspect a PatchSet, report evidence-backed findings and record a maintainer decision |

The `llvm.issue-fix@1` definition stays available only so an existing Run can resolve its pinned history. New workflow listings and default starts use the latest published version (`llvm.issue-fix@2`).

## `llvm.issue-fix@2`

```mermaid
flowchart TD
  A[Issue analysis and technical plan] --> B[Implement in isolated worktree]
  B --> C[Build and test verification]
  C --> D[Independent PatchSet review]
  D --> E[Maintainer approval]
```

The implementation role cannot push. Verification and independent review bind to the implementation PatchSet. The maintainer decision applies only to that PatchSet digest. The workflow completes without creating a remote Merge Request.

## `llvm.patch-review@1`

1. Inspect the supplied patch and relevant context with read-only tools.
2. Record evidence-backed, line-anchored findings and a review verdict.
3. Record a maintainer decision.

## Adding a Workflow

1. Define input kinds, Task DAG, roles, tool policies and acceptance criteria.
2. Pin prompts, output schemas and role policy in a new immutable release.
3. Validate dependency IDs, cycles, task contracts and role/tool permissions.
4. Define failure, retry, cancellation and human checkpoint behavior.
5. Add mock lifecycle coverage and document the release and rollback path.

External Issue ingestion, automated GitLab delivery, CI event ingestion and additional LLVM workflows require separate product and security decisions before publication.
