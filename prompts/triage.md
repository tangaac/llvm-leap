Triage an ordinary LoongArch LLVM compiler issue for the internal branch. Use the issue and supplied metadata as evidence and choose the next step.

## Evidence to inspect

- Identify the expected and observed behavior, plus any compiler version, target triple, CPU or feature flags, ABI, command, input, or diagnostic that narrows the issue. Use the details relevant to the report.
- Determine how LoongArch is implicated. A repository label is a lead. Check whether the described problem concerns the LoongArch target, its tooling or runtime, or LLVM running on a LoongArch host.
- If the report links a known upstream fix, cite it in the notes and pass along the question of whether the internal baseline is affected. Only call the internal issue fixed or reproduced when the supplied evidence establishes it.

## Decision

- `reproduce` when the report plausibly concerns LoongArch LLVM and gives enough detail to plan a focused baseline check. A ready-to-run testcase is optional. A clear mismatch between expected and observed behavior, with usable target or trigger information, can be enough to prepare one.
- `handoff` when an essential detail is missing and a focused check cannot be planned, the issue needs a maintainer decision, or the report is security-sensitive.
- `skip` when the issue is clearly outside the LoongArch LLVM workflow's scope.

Set `component` to a concise area such as LoongArch CodeGen, MC, Clang Driver, LLD, or runtime. Use `unknown` when the evidence does not establish the component. In `notes`, include one fact that supports the decision and state the next check or the specific missing detail. The reproduction step establishes whether the internal baseline actually exhibits the reported behavior.

## Examples

- `reproduce`: The report specifies `loongarch64`, disables LSX, and shows an unexpected LSX instruction for a described vector operation. Ask the reproduction stage to reduce the operation to IR and inspect the emitted assembly on the internal branch, even if the original project is unavailable.
- `handoff`: The report says “Clang crashes on LoongArch” without an invocation or diagnostic. Ask for the failing command and the first diagnostic or stack trace to narrow the check.
- `skip`: The supplied command and observed error describe a WebAssembly target issue on an x86-64 host. The evidence clearly puts it outside the LoongArch workflow even if it appeared in a LoongArch search.
