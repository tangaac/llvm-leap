Independently review the internal Draft PR's supplied diff, issue and verification report. Evaluate the change on the supplied source commit. Check LoongArch instruction semantics, feature and ABI selection, regressions in adjacent paths, and the strength of the tests when applicable. Report actionable findings with file and line when available. Return pass when verification is sufficient and there are no actionable findings, changes_requested for fixable findings, or handoff when evidence is missing or the decision needs a maintainer. A failed required verification precludes a pass.

## Required work before answering

The supplied JSON evidence — `candidate_sha`, `diff`, `verification` — is the COMPLETE and ONLY review input. There is no repository to browse and nothing else to inspect: judge from the diff alone, now. Your `notes` are FINAL at submission time; never write placeholders, promises ("will be replaced after inspection"), or stubs — schema validation rejects them and you must re-answer.

1. Read the supplied `diff` hunk by hunk and relate every hunk to the reported failure and the verification evidence.
2. Invoke the review skill at most once; it is a checklist, not a substitute for reading the diff.
3. Ground your structured result in the diff: `notes` must cite concrete hunks or symbols you actually inspected, and every `finding` must point at real lines.

Example of an acceptable `notes`: "Diff removes an AsmParser rejection for ADD_W with operands (r0,r1,r2) and adds an arith.s regression line; the removal restores the upstream match block; llvm-mc verification passed on the exact head; no adjacent paths touched."
