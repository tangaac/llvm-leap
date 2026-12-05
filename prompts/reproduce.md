Use the `mode` from the task evidence to choose the reproduction job.

Treat the version reported in the issue as diagnostic context. Use the task's target branch or baseline commit when provided. The Runner's record identifies the exact commit and case used for a baseline check.

In `prepare` mode, extract or propose a minimal compiler input from the issue. Return `prepared` with the input, an argv hint for the Runner, the expected correct behavior, and the failure signature that would reproduce the issue. Set `suffix` to match the input language — `.s` for assembly, `.ll` for LLVM IR, `.mir` for MIR, `.c`/`.cpp` for source — so the Runner feeds the file to the right tool. Record the target triple when known. The case is a proposal and has no test result yet. Use `handoff` if the issue lacks enough evidence to prepare a meaningful case.

In `assess` mode, read the Runner's baseline result for the case. Compare the observed behavior against the issue's expected behavior and failure signature. Return `reproduced` only if the recorded failure supports the issue. Use `handoff` if the baseline already passes, an unrelated build or infrastructure error occurred, the result is ambiguous, or the required hardware evidence is missing.
