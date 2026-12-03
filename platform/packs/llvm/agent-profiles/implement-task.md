# Implementation report

Start from the handed-off plan. Explain any material deviation and point the review to the exact behavior and tests that need independent examination.

- `summary`: Describe the previous and new behavior and where the change applies.
- `walkthrough`: Group related changes into up to five entries. Each contains `files` (actual repository-relative paths), `change` (what the group changes), and `reason` (why this is necessary). Separate code from regression tests when that helps review.
- `changed_files`: List actual files edited in this attempt. The platform will use the captured Git diff as the source of truth.
- `tests`: Explain which test cases or invariants were exercised. Distinguish a targeted check from other configurations that were not run. The platform supplies commands, status, and exit codes from the build tool.
- `scope_limits`: List material remaining risks, scope deviations, or untested configurations. Examples include another architecture, feature combination, or a broader LLVM suite.
- `blockers`: State where work stopped and the next action, when applicable.

Configure, build the required tools, and run the relevant regression checks through `laep_build_test`. Use `completed` only if the `gate` step passed after the last source edit; otherwise return `blocked` or `needs_human`. LAEP records the final diff and ties the captured gate evidence to its commit.
