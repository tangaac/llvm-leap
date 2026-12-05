---
name: loongarch-review
description: Review LoongArch changes to code generation, encoding, ABI selection, linking or runtime with commit-bound evidence.
---

Follow the changed layer. CodeGen checks include register constraints, instruction semantics, immediate ranges and subtarget features. MC checks include encoding and decoding and LLD checks include relocation and relaxation behavior. ABI and runtime findings must identify the target configuration and what was exercised. Read the verification report for the exact PR head and record gaps in evidence.
