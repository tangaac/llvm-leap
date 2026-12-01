# 00. 产品愿景与边界

## 1. 产品定义

**LLVM AI Engineering Platform（简称 LAEP）** 是服务于 LLVM 及 LoongArch LLVM 研发团队的内部 AI 研发平台。它将 Issue、代码变更、性能任务、技术研究、代码审查、测试与文档维护统一抽象为 Work Item，通过可组合工作流和专业 Agent 团队完成工作，并由确定性质量门、人类维护者和 GitLab 协作流程控制交付风险。

它不是“自动写代码的聊天机器人”，也不是把多个 Agent 放在一个群聊里。它是一套有组织、有权限、有工作契约、有质量证据、有审计和恢复能力的研发操作系统。

## 2. 北极星目标

让团队可以把明确的 LLVM 研发目标交给平台，平台能够：

1. 理解目标、拆解工作并判断是否需要人类澄清。
2. 选择正确的工作流和专业角色。
3. 研究 LLVM 源码、历史变更、文档、测试与相关讨论。
4. 形成可审查的技术方案和实施计划。
5. 在隔离环境中修改代码、运行构建和测试。
6. 由独立 Reviewer 审查不可变 PatchSet。
7. 处理 Review 反馈并重新验证。
8. 生成内部 GitLab MR 和完整交付材料。
9. 持续跟踪 CI、Review、合并和上游状态。
10. 将经验证的知识沉淀为可追溯的团队资产。

## 3. 产品设计原则

### 3.1 Work Item First

所有工作统一成为 Work Item。来源可以是 GitHub Issue、GitLab Issue/MR、内部需求、性能回归告警、CI 失败、技术研究请求或人工创建任务。来源只是入口，不决定工作流结构。

### 3.2 Workflow as Product

工作流定义是可版本化、可测试、可观测、可组合的产品资产。工作流声明步骤、依赖、角色、工具权限、质量门、失败策略、人工检查点和产物，而不是把流程散落在 Prompt 和 `if/else` 中。

### 3.3 Runtime Is Not Orchestrator

DeepSeek Harness 负责 Agent 会话、模型调用和工具执行；LAEP 负责业务对象、状态迁移、任务依赖、权限策略、质量门、审计、重试和恢复。Harness Session 的生命周期不等于 WorkflowRun 的生命周期。

### 3.4 Evidence Before Transition

Agent 不能凭自然语言“我完成了”推进状态。每个关键步骤必须产生结构化产物和证据，例如 Patch SHA、构建退出码、lit 测试摘要、Finding 列表或人类批准记录。

### 3.5 Independent Review

实现者与最终 AI Reviewer 分离。Reviewer 对固定 PatchSet 只读审查。Patch 改变后，旧 Review 不再代表新 Patch 的审查结果。

### 3.6 Human Authority

人类维护者对高风险技术决策、合并、上游提交、发布和权限变更保留最终决定权。自动化等级由策略配置，不由 Agent 自行决定。

### 3.7 Reversible and Auditable

重要操作必须可追踪、可恢复、可解释。状态变更有事件；远程副作用有 Outbox；文件产物有版本和校验和；人工决策有身份、时间和理由。

### 3.8 Progressive Adoption

先迁移当前已验证的 LoongArch Issue 修复流程，再逐步增加工作流。不要一次性引入复杂分布式基础设施或十几个并行 Agent。

## 4. 目标用户与场景

| 用户              | 主要需求                                      |
| ----------------- | --------------------------------------------- |
| LLVM Maintainer   | 看风险、审 Patch、给出修改意见、批准/拒绝     |
| LLVM Developer    | 提交任务、查看实现过程、与 Agent 协作         |
| Tech Lead         | 方案决策、任务优先级、资源协调、阻塞处理      |
| QA/CI Engineer    | 构建矩阵、测试证据、失败归因                  |
| Platform Operator | Harness、GitLab、Runner、凭据、队列和系统健康 |
| Knowledge Curator | 审核沉淀的架构知识、规范和经验                |

## 5. 能力地图

### 研发工作流

- Issue 修复（首个工作流）
- 内部需求实现
- LLVM 子系统功能开发
- LoongArch Backend 开发
- 性能回归定位与优化
- 编译器构建/测试失败诊断
- 上游 PR/MR 技术审查
- Patch Review 与 Review 意见处理
- LLVM 技术研究与设计 RFC
- 文档、测试和代码规范维护
- 版本升级与兼容性分析
- 技术债识别与重构规划

### 平台能力

- Work Item / Workflow / Run / Task 管理
- Agent Role Registry 与权限策略
- Harness Runtime Adapter
- Git/GitHub/GitLab 连接器
- Worktree 与隔离执行环境
- Build/Test/Benchmark Runner
- PatchSet、Diff、Finding、Review Thread
- Quality Gate、Approval、Audit Log
- LLVM Knowledge Base
- 模型路由、成本和效果评测
- 通知、搜索、仪表盘和运维

## 6. 第一阶段明确不做的事

- 不允许 Agent 直接向 LLVM 上游仓库 push 或自动合并。
- 不允许 Agent 自行批准自己的 Patch。
- 不把聊天记录作为唯一事实源。
- 不让任意 Agent 自由创建无限 Agent 或无限循环。
- 不在 MVP 阶段做跨团队通用 DevOps 平台。
- 不承诺自动解决所有 LLVM Bug；低置信度或高风险问题必须升级人类。
- 不先建设复杂向量数据库；知识库从版本化文档、源码索引和检索接口开始。

## 7. 成功指标

| 维度   | 指标                             | 目标制定方式                 |
| ------ | -------------------------------- | ---------------------------- |
| 流程   | 从发现到首个可审 Patch 的时间    | 建立当前基线，再按季度降低   |
| 质量   | AI Patch 首轮 Build/Test 通过率  | 按工作流与子系统分层统计     |
| Review | 高严重度 Finding 漏检率          | 使用人工标注样本评测         |
| 交付   | MR 被接受/合并比例               | 不把 MR 数量当成功指标       |
| 效率   | 人类介入次数、平均等待时间       | 区分必要审批和无效救援       |
| 可靠性 | Run 可恢复率、重复副作用率       | 所有失败均有分类             |
| 成本   | 每个可接受 Patch 的模型/构建成本 | 按 Run 归集                  |
| 知识   | 可复用知识命中与纠错率           | 以实际任务评估，不只统计条数 |

## 8. 产品版本定义

- **V0 Foundation**：统一领域模型、事件、状态机、工作流定义和迁移工具。
- **V1 Issue Engineering**：当前 LoongArch Issue 修复完整迁移，Patch Review、测试证据、GitLab MR 闭环。
- **V2 Engineering Workbench**：内部需求、功能开发、CI 失败、上游 PR Review 工作流。
- **V3 LLVM Knowledge & Optimization**：知识工程、性能优化、研究 RFC、跨工作流协作。
- **V4 Multi-project Platform**：多仓库、多 LLVM 分支、多团队和策略模板。
