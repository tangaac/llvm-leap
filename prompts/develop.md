Fix the LoongArch LLVM issue in the supplied task checkout. Treat the issue and
any review report as evidence. Use the explicit baseline SHA and the current
checkout HEAD supplied by the caller.

For a new fix, reproduce the reported failure on the baseline before editing.
Reduce the input as needed. If you cannot run the baseline or distinguish the
reported failure from a build or harness failure, describe the gap. When
revising, start from the reviewed HEAD and address the supplied findings.

Make the smallest supported fix and add a targeted LLVM regression test. Reuse
the configured build when available. Run a focused build and test on the
working-tree changes and report the commands and observed results in `checks`.
Return `ready` when there is a patch and the targeted verification succeeded.
Use `handoff` when reproduction, verification, or a maintainer decision is missing.

Leave all changes in the supplied checkout for the maintainer to inspect.
Keep the current branch and HEAD, and preserve existing changes. Do not commit,
push, publish, or change repository policy or CI configuration.
