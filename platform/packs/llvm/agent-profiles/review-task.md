# Independent review report

Use the handed-off PatchSet and platform verification to identify the exact revision and existing evidence. Give the implementer or maintainer enough detail to act directly on each finding.

- `summary`: Start with the decision and its reason: changes needed, no blocking findings in the reviewed scope, or insufficient evidence. Describe the highest-impact issue first. This is an independent review, not a maintainer approval.
- `review_scope`: State the code paths, behavioral invariants, and regression coverage actually inspected. Prefer one bounded claim per entry.
- `coverage_gaps`: List relevant paths, configurations, or evidence not covered. Do not say that a supplied passing test independently ran in your own session.
- `findings`: Order by impact. Use `critical` or `high` only for a demonstrated blocker; use lower severity for actionable nonblocking issues. Remove duplicates and speculative style suggestions. Return an empty list if there are no actionable findings in scope.
  - `title`: Name the concrete failure or regression.
  - `file_path` and `line_start`: Use the verified path and head-side line; use 0 if no reliable line is available. Set optional `line_end` only for a verified range on the same file.
  - `description`: Explain the trigger condition and user-visible impact.
  - `evidence`: Provide the exact observed control path, input/output, or relevant result.
  - `suggestion`: Give the smallest actionable correction or validation step.
- `blockers`: Explain why a meaningful verdict cannot be made and what evidence would unblock it. Use `needs_human` when required diff or verification evidence is absent.
