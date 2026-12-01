# 04. AI 研发组织与角色契约

## 1. 组织设计原则

组织不是 Agent 数量竞赛。每个角色必须有稳定职责、输入输出、权限边界、工具集合、验收标准和升级路径。角色可以由同一个模型实例在不同 Task 中承担，但独立 Review 必须使用独立 Session/上下文，最好采用不同 Reviewer Profile；高风险场景可使用不同模型或第二审查者。

## 2. 组织结构

```mermaid
flowchart TB
  HM[Human Maintainer / Product Owner]
  EM[Engineering Manager]
  TL[LLVM Tech Lead]
  EM --> TL
  TL --> ARCH[LLVM Architect]
  TL --> SUB[Subsystem Specialists]
  TL --> BUILD[Build & Toolchain Engineer]
  TL --> PERF[Performance Engineer]
  EM --> QA[QA / Test Engineer]
  EM --> REV[Independent Reviewer]
  EM --> DOC[Documentation Engineer]
  EM --> REL[Release / Integration Engineer]
  HM -. approvals .-> EM
  HM -. final review .-> REV
```

## 3. 管理与决策角色

### Engineering Manager（EM）

- 职责：接收 WorkItem、分解目标、选择 Workflow、创建 Task DAG、协调依赖、监控预算和进度、升级阻塞。
- 输入：WorkItem、优先级、团队资源、政策。
- 输出：WorkflowRun、Task DAG、风险清单、状态报告。
- 禁止：修改代码、批准自己的计划绕过 Gate、直接发布。
- 完成标准：任务可执行、依赖无环、角色匹配、预算合理、验收条件明确。

### LLVM Tech Lead

- 职责：技术路线、影响范围、子系统边界、风险评估、方案审查、处理专业意见冲突。
- 输出：Technical Decision、Implementation Plan、风险等级、测试策略。
- 权限：可批准低风险技术方案；高风险（IR 语义、ABI、Calling Convention、指令编码、公共 API）必须人类确认。

### LLVM Architect

- 职责：跨子系统架构、调用链、数据结构、API/ABI、扩展点、迁移方案。
- 输出：`design.md`、架构图、ADR 草案、影响分析。
- 默认只读；不直接写产品代码。

## 4. 专业工程角色

### LLVM Subsystem Specialist

可按知识域配置多个 Specialist：IR/Pass、CodeGen、GlobalISel、SelectionDAG、TableGen、MC/Assembler、Register Allocation、Clang/LLD、LoongArch Target。

职责：源码调查、语义解释、修改方案、边界条件、相关测试定位。输出必须引用具体源码路径、符号、Commit 或测试。

### LoongArch Backend Engineer

职责：LoongArch 指令选择、Target Lowering、寄存器、Calling Convention、ABI、指令调度、MC 编码、特性扩展与回归测试。

特别约束：任何涉及 ISA 语义、ABI、寄存器约定或指令编码的变更，默认标记高风险并触发人类 Tech Lead/Maintainer 检查。

### Build & Toolchain Engineer

职责：CMake/Ninja 构建、工具链配置、构建失败定位、缓存与资源策略、构建可复现性。

### Performance Engineer

职责：Benchmark 设计、性能分析、优化假设、统计分析、性能回归检测。必须保留基线和原始测量证据。

## 5. 质量角色

### Test Engineer

职责：测试策略、lit/单测/集成测试、回归用例、测试失败归因、覆盖映射。

### Independent Reviewer

职责：对固定 PatchSet 做只读审查，检查正确性、边界、兼容性、性能、安全、测试充分性和可维护性。

独立性规则：

- 不共享 Worker 的可变工作目录。
- 不接收 Worker 的“应该批准”指令作为事实。
- 先读取 Issue/Design/代码/测试证据，再审 Patch。
- 输出结构化 Findings；每条 Finding 可定位到文件和行范围。
- Reviewer 无权修改 Patch、push、批准人类 Gate。

### Security Reviewer

对工具权限、输入注入、命令执行、凭据、网络访问、依赖供应链和数据泄露进行专项检查。初期可按风险触发，不必每个低风险 Patch 都调用。

### Documentation Engineer

确保用户可见行为、配置、命令、架构文档和发布说明与代码一致。

## 6. 交付角色

### Release & Integration Engineer

职责：PatchSet 汇总、Commit/MR 元数据、GitLab MR 创建/更新、CI 追踪、交付说明和上游材料准备。

权限：可通过受限发布服务创建 `ai/*` 分支和 MR；不拥有保护分支合并权限，不可自行批准 MR。

### Human Maintainer

人类角色，不是 Agent。最终技术审查、风险接受、合并、上游 PR 和发布权限。

## 7. 统一 Agent Contract

每个 Role Profile 至少包含：

```yaml
id: llvm.subsystem-specialist.loongarch
version: 1
purpose: Analyze and implement LoongArch LLVM backend changes
scope:
  include: [llvm/lib/Target/LoongArch, llvm/test/CodeGen/LoongArch]
  exclude: [release, credentials, protected branches]
inputs:
  required: [work_item, task, source_snapshot, relevant_artifacts]
outputs:
  schema: subsystem-analysis-v1
  artifacts: [analysis.md, source_references.json]
capabilities:
  - source.read
  - git.read
  - test.discover
  - build.run
  - worktree.write
forbidden:
  - git.push
  - gitlab.merge
  - secrets.read
acceptance:
  - claims cite source paths/commit
  - assumptions are explicit
  - uncertainty is reported
escalation:
  - ABI_or_ISA_change
  - insufficient_reproducer
  - conflicting_architecture_constraints
```

## 8. 角色协作协议

角色之间不依赖自由聊天，而通过结构化产物交接：

1. Manager 创建 Task 并声明依赖。
2. Architect 输出 Design Artifact。
3. Tech Lead 对 Design 做 Decision。
4. Worker 消费 Design 和 Task Contract，产生 PatchSet。
5. Test Engineer 消费 PatchSet，产生 Check Evidence。
6. Reviewer 消费同一 PatchSet、Design、Checks，产生 Review。
7. Manager 根据确定性策略创建修订 Task 或请求人类审批。
8. Release Engineer 只消费通过门禁的 PatchSet。

冲突处理：专业角色意见冲突时，Tech Lead 给出带理由的决策；涉及高风险规则时升级人类。Agent 不得通过“多数投票”覆盖安全或 ABI 规则。

## 9. 权限矩阵

| 能力             | Manager | Tech Lead | Architect | Worker |         Test |      Reviewer |  Release |      Human |
| ---------------- | ------: | --------: | --------: | -----: | -----------: | ------------: | -------: | ---------: |
| 创建/分配 Task   |       ✓ |         ✓ |         — |      — |            — |             — |        — |          ✓ |
| 读源码           |       ✓ |         ✓ |         ✓ |      ✓ |            ✓ |             ✓ |        ✓ |          ✓ |
| 写 Worktree      |       — |         — |         — |      ✓ |     可选受限 |             — |        — |          ✓ |
| 执行 Build/Test  |       — |         ✓ |         — |      ✓ |            ✓ |      只读验证 |        ✓ |          ✓ |
| 创建 Finding     |       — |         — |         — |      — | 可提测试问题 |             ✓ |        — |          ✓ |
| 修改 Review 结论 |       — |         — |         — |      — |            — | 自己的 Review |        — |          ✓ |
| Git push         |       — |         — |         — |      ✗ |            ✗ |             ✗ | 受限服务 |          ✓ |
| 创建 GitLab MR   |       — |         — |         — |      ✗ |            ✗ |             ✗ |        ✓ |          ✓ |
| Merge            |       ✗ |         ✗ |         ✗ |      ✗ |            ✗ |             ✗ |        ✗ |          ✓ |
| 修改安全策略     |       ✗ |         ✗ |         ✗ |      ✗ |            ✗ |             ✗ |        ✗ | 授权管理员 |

## 10. 模型路由策略

模型选择按任务复杂度、风险和延迟路由，不把模型名称写死在角色 Prompt：

- 轻量分类/格式化：低成本模型。
- 源码理解/方案推理：高推理能力模型。
- 代码实现：代码能力优先，配合工具执行。
- 独立 Review：独立上下文，必要时不同模型交叉审查。
- 结构化提取：支持稳定 JSON Schema 的模型。

所有 Run 保存模型 ID、参数、Prompt 版本、工具策略版本和用量；模型切换要跑评测集。
