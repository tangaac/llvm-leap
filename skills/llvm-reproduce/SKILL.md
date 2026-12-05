---
name: llvm-reproduce
description: Establish a focused LLVM compiler regression using the given baseline and candidate inputs.
---

Use the actual compiler version, target triple and affected feature or ABI. Identify the smallest C/C++, LLVM IR, MIR, or assembly example that demonstrates the issue. Keep existing LLVM test conventions and compare the same check at baseline and on the candidate. Distinguish a compiler or check failure from an unavailable tool, harness error or skipped test.
