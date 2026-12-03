# Triage report

Write the plan so implementation can begin from the recorded handoff and plan alone. Include the source of the reproduction, the first change to make, and the result to verify.

- `summary`: State the observable problem, affected behavior, and scope in one sentence.
- `reproduction_status`: Use `reported` for steps supplied by the reporter, `inferred` for a plausible recipe, or `unavailable` when there is no reproducible input. Reading source or a log does not mean you reproduced the issue.
- `implementation_plan.reproduction`: Record the smallest input or command, expected behavior, and reported actual behavior. Call out unavailable information.
- `implementation_plan.suspected_cause`: Give the most likely cause and point to the evidence. Note what would confirm it.
- `implementation_plan.steps`: Order the planned changes. Name the target symbol or file when known, and describe where the repair should stop.
- `implementation_plan.proposed_checks`: Give targeted regression checks with observable success criteria. Distinguish the targeted test from broader coverage.
- `scope_limits`: List relevant boundaries, assumptions, or uncovered configurations. Leave empty if none.
- `blockers`: List concrete blockers. Use `needs_human` when implementation cannot start safely.

Use `completed` when the implementation plan is actionable. An inferred reproduction can be enough if the plan gives an explicit first check.
