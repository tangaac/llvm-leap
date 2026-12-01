# 03. 业务工作流目录

## 1. 工作流模型

每个工作流是可版本化定义，包含：

- `id / version / name / description`
- `trigger`：来源事件、人工命令或计划任务
- `input_schema`：必须具备的输入
- `tasks`：Task DAG、角色、工具和产物契约
- `gates`：进入下一阶段的确定性条件
- `human_checkpoints`：必须等待人的位置
- `failure_policy`：重试、降级、阻塞和升级策略
- `output_schema`：最终交付物
- `policy_profile`：风险等级、权限、预算、模型策略

## 2. 工作流目录总览

| ID                        | 工作流               | 优先级 | 主要产物                    |
| ------------------------- | -------------------- | -----: | --------------------------- |
| `llvm.issue-fix`          | 上游 Issue 修复      |     P0 | PatchSet、测试报告、内部 MR |
| `llvm.internal-feature`   | 内部功能开发         |     P0 | RFC、PatchSet、MR           |
| `llvm.patch-review`       | 上游/内部 Patch 审查 |     P0 | Review Findings、结论       |
| `llvm.ci-triage`          | CI/构建失败诊断      |     P1 | 根因报告、修复建议或 Patch  |
| `llvm.regression-bisect`  | 回归定位             |     P1 | Reproducer、Bisect 结果     |
| `llvm.performance`        | 性能分析与优化       |     P1 | Benchmark 报告、优化 Patch  |
| `llvm.subsystem-research` | 子系统技术研究       |     P1 | 技术报告、知识条目          |
| `llvm.design-rfc`         | 架构设计/RFC         |     P1 | RFC、决策记录               |
| `llvm.test-authoring`     | 测试补齐             |     P1 | 新测试、覆盖说明            |
| `llvm.docs-maintenance`   | 文档维护             |     P2 | 文档 Patch                  |
| `llvm.upstream-sync`      | 上游同步/版本兼容    |     P2 | 同步报告、冲突清单          |
| `llvm.tech-debt`          | 技术债识别           |     P2 | 技术债清单、路线图          |

## 3. `llvm.issue-fix` — 首个工作流

### 触发

GitHub Issue 轮询/Webhook、内部 Inbox、人工创建。来源 Adapter 规范化为 WorkItem，去重键使用 `(source_system, source_project, external_id)`。

### 任务 DAG

```mermaid
flowchart TD
  A[Intake / Normalize] --> B[Deterministic Source Gate]
  B --> C[Issue Triage Agent]
  C --> D[Subsystem Research]
  D --> E[Tech Lead Plan Review]
  E --> F[Implementation Task]
  F --> G[Build & Test]
  G --> H[Independent AI Review]
  H --> I{Findings?}
  I -->|P0/P1 or required changes| F
  I -->|No blocking findings| J[Human Review Gate]
  J --> K[Create Internal GitLab MR]
  K --> L[Track MR / CI / Notes]
  L --> M[Human Maintainer Decision]
  M -->|Changes requested| F
  M -->|Merged| N[Delivery Complete]
```

### 具体步骤

1. Intake：抓取 Issue 标题、正文、标签、评论、关联 PR、状态、时间；保存来源快照。
2. Deterministic Gate：Issue 是否开放、是否已有上游 PR/修复、是否属于支持范围、是否重复；硬规则先于模型调用。
3. Triage：分类 bug/feature/question、子系统、严重度、复现信息、可能根因、证据与置信度。
4. Research：读取相关源码、历史提交、相关测试、文档；输出可引用证据的调查报告。
5. Plan：技术负责人制定文件范围、实现策略、风险、测试计划、回滚策略；高风险改动等待人类批准。
6. Implement：在独立 Worktree 中修改；Worker 不得 push、改保护分支或读取发布凭据。
7. Verify：按项目策略运行格式、编译、lit 子集、相关单测、回归测试；测试失败进入修复回路，超过预算则阻塞。
8. AI Review：独立只读 Reviewer 审查固定 PatchSet；发现问题生成 Finding，Worker 修订后创建新 PatchSet。
9. Human Review：提供 Diff、测试证据、设计说明和风险摘要；人类批准后才能创建或更新 MR（策略可允许先建 Draft MR）。
10. GitLab Delivery：通过 Outbox 创建/更新内部 MR；绑定 Patch SHA、Pipeline、Review 状态。
11. Follow-up：接收 Notes、CI 状态、MR 更新；识别新意见，去重并转成 Review Task。
12. Closeout：MR 合并/关闭、上游已修复、取消或长期阻塞时完成收尾，归档知识候选。

### 首版策略

- 保留现有 GitHub Issue 轮询、`backend:loongarch` 与 `LoongArch in:title` 筛选作为可配置 Source Policy，不把它写死到通用平台。
- 保留当前 `check-llvm-codegen-loongarch` 作为默认验证集，但验证矩阵由 workflow policy 决定。
- 保留内部 `ai/*` 分支约束和 Worker 禁止 push 的硬边界。
- 保留 GitLab Webhook 主路径和 Pull fallback。
- 内部 MR 是交付点；上游 PR/合并在第一版仍由人类执行。

## 4. `llvm.internal-feature` — 内部功能开发

1. 接收需求并补齐验收标准。
2. Tech Lead 判断影响范围、兼容性和是否需要 RFC。
3. Architect 输出设计、API/ABI 影响、测试计划。
4. 人类批准方案（涉及 IR/ABI/指令语义等高风险时强制）。
5. Worker 分解实现任务，可按子系统并行，但同一文件冲突由 Integrator 协调。
6. Build/Test/Static Analysis。
7. Independent Review。
8. GitLab MR、CI、Human Review。
9. 变更说明、文档和迁移指南。

交付物：`design.md`、Task DAG、PatchSet、测试报告、兼容性说明、MR。

## 5. `llvm.patch-review` — Patch 审查

输入：MR/PR URL、Commit SHA 或 PatchSet。

步骤：确认基线、读取 Diff、关联 Issue/RFC、构建影响图、检查正确性/ABI/性能/测试/风格/安全、运行可行的只读验证、输出 Findings。审查结论不能仅凭风格建议阻塞；Finding 必须给出文件、行范围、证据、严重度、可操作建议和置信度。

Reviewer 默认只读，不自动修改 Patch。若需要修复，创建独立 WorkItem 或把 Finding 转成实现 Task。

## 6. `llvm.ci-triage` — CI/构建失败诊断

触发：GitLab Pipeline failed、定时构建失败或人工提交日志。

步骤：收集 Job 元数据与日志 → 分类环境故障/测试失败/编译失败/超时/基础设施 → 关联最近 Commit 和变更文件 → 检索历史失败 → 复现 → 定位根因 → 输出建议或创建修复 WorkItem。

门禁：环境失败不得伪装成代码失败；无法复现必须标记 `Inconclusive`；自动重试次数有限。

## 7. `llvm.regression-bisect` — 回归定位

输入：失败测试、性能退化指标、最后已知通过版本、当前失败版本。

步骤：确认可重复 → 固定构建环境 → 定义 good/bad → git bisect 或二分提交 → 对候选提交复验 → 生成最小 Reproducer → 输出疑似引入提交、证据和置信度。

如果构建结果不稳定，先量化噪声，不应直接给出唯一根因。

## 8. `llvm.performance` — 性能分析与优化

步骤：定义目标指标与基线 → 固定硬件/编译器/输入数据 → 多轮 Benchmark → 分析热点 → 提出假设 → Tech Lead 风险审查 → 实现候选优化 → A/B Benchmark → correctness tests → 回归门禁 → Review。

性能 Patch 必须附原始数据、命令、环境、重复次数、统计方法；仅有“快了 5%”的自然语言结论不算证据。

## 9. `llvm.subsystem-research` — 子系统研究

范围示例：LLVM IR、Pass Manager、CodeGen、GlobalISel、SelectionDAG、TableGen、MC、Register Allocation、Clang、LLD、LoongArch Backend。

输出：概览、关键目录/类/函数、关键调用链、关键数据结构、测试入口、扩展点、已知限制、历史设计链接、知识置信度和源码版本 SHA。

知识条目必须注明适用 LLVM commit/version，避免把旧版本结论当成当前事实。

## 10. `llvm.design-rfc` — 技术设计/RFC

输入：问题陈述、目标、非目标、约束。

输出：背景、备选方案、权衡、API/IR/ABI 影响、迁移方案、测试计划、性能风险、失败模式、开放问题。Tech Lead 组织专业角色评审；高影响 RFC 需要人类维护者批准后才进入实现。

## 11. `llvm.test-authoring` — 测试补齐

步骤：识别行为边界 → 查找相邻测试风格 → 设计正向/负向/边界用例 → 新增测试 → 执行相关测试 → 验证测试确实能捕获目标回归（必要时 mutation/manual fault injection）→ 输出覆盖映射。

测试本身也必须 Review；不能只为了通过 Gate 添加脆弱或无意义断言。

## 12. `llvm.docs-maintenance` — 文档维护

来源：API/行为变更、文档过期报告、用户请求。步骤：确认事实来源 → 找到文档归属 → 修改 → 链接/命令检查 → 与代码版本核对 → Review。

## 13. `llvm.upstream-sync` — 上游同步与版本兼容

收集上游变更 → 识别内部 Patch 冲突 → 评估 API/ABI/测试变化 → 生成迁移计划 → 在隔离分支验证 → 输出冲突和风险；不自动覆盖内部维护分支。

## 14. `llvm.tech-debt` — 技术债识别

定期扫描 TODO、复杂度热点、重复代码、长期 flaky 测试、构建耗时、过期 API。输出带证据的候选列表，不能直接把模型主观判断当成债务事实。由人类排序后创建 WorkItem。

## 15. 工作流组合

工作流可以调用子工作流，例如 `internal-feature` 在发现缺少测试时调用 `test-authoring`；`ci-triage` 发现确定的代码回归后创建 `regression-bisect`，最终转为 `issue-fix`。组合通过 WorkItem/Run/Artifact 引用，不共享可变的内部状态。
