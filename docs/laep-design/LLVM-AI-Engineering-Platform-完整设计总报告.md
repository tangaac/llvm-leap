# LLVM AI Engineering Platform

> 全面产品设计、系统架构、工作流目录、Agent 组织、质量治理、交互设计与实施蓝图
>
> 文档版本：1.0-draft | 日期：2026-11-30 | 基线项目：dsh-llvm-issue-workflow

## 文档导航

| 文档                                                            | 内容                                                  |
| --------------------------------------------------------------- | ----------------------------------------------------- |
| [产品愿景与边界](00-product-vision.md)                          | 平台定位、目标用户、原则、非目标、能力地图            |
| [总体架构](architecture/01-overall-architecture.md)             | 分层架构、模块边界、数据流、部署拓扑、技术决策        |
| [状态机与事件模型](architecture/02-state-machines.md)           | Work Item、Run、Task、Gate、Review、Approval 状态机   |
| [工作流目录](workflows/03-workflow-catalog.md)                  | 未来业务工作流全景、触发器、步骤、交付物、门禁        |
| [AI 研发组织](team/04-agent-organization.md)                    | 团队结构、角色职责、协作协议、角色契约、权限矩阵      |
| [数据模型与 API](schemas/05-data-model-and-api.md)              | 核心实体、关系、事件、命令/查询 API、迁移模型         |
| [质量与 Patch Review](quality/06-quality-and-review.md)         | Diff 工作台、Finding、验证矩阵、质量门、Review 规则   |
| [产品与 UI/UX](product/07-product-ui-ux.md)                     | 信息架构、页面规格、关键交互、可观测性                |
| [DeepSeek Harness 集成](architecture/08-harness-integration.md) | Runtime Adapter、Session 生命周期、工具权限、模型路由 |
| [安全与运维](operations/09-security-and-operations.md)          | 威胁模型、沙箱、凭据、备份、恢复、监控、SLO           |
| [路线图与验收](10-roadmap-and-acceptance.md)                    | 阶段计划、迁移顺序、验收标准、风险与未决决策          |
| [ADR 模板](adr/ADR-TEMPLATE.md)                                 | 架构决策记录模板                                      |
| [领域事件 Schema](schemas/event-envelope.example.json)          | 标准事件信封示例                                      |
| [工作流定义 Schema](schemas/workflow-definition.example.yaml)   | 可配置工作流示例                                      |

## 设计结论摘要

1. 平台以 `WorkItem` 为业务统一入口，不以 GitHub Issue 为核心实体。
2. 工作流是可版本化的定义，执行时创建独立 `WorkflowRun`。
3. `WorkItem`、`WorkflowRun`、`Task`、`QualityGate`、`Review`、`Approval` 分别管理状态，禁止一个 `stage` 字段承担全部语义。
4. DeepSeek Harness 是 Agent Runtime，不是业务编排器，也不是业务数据库。
5. 所有状态写入经过 Domain Command；所有远程副作用经过 Outbox/Effects；所有执行都可审计、恢复和幂等重放。
6. AI Review 与人类 Review 分离；Review 绑定不可变 PatchSet/Commit SHA。
7. 任何自动化发布都必须经过显式质量门；合并、上游提交和发布权限默认由人类掌握。
8. 第一阶段先把当前 Issue 自动修复流程作为 `llvm.issue-fix` 工作流迁移，不先做全量多 Agent 并发。

## 当前项目基线（已检查）

现有项目已经具备：GitHub Issue 轮询、内部 Inbox、Ticket 复合 ID、Engine 单写者、事件派生 Stage、Planner/Tick、GitLab 分支与 MR、Worktree、独立 Gate/Worker/Checker、Review note/Webhook、Effects 写前队列、恢复机制、Memory、通知和 Dashboard API/UI。

在上传的源码包中执行 `npm test`，结果为 **160 tests / 160 pass / 0 fail**。这只是当前单元与模拟集成测试基线，不代表生产环境端到端、真实 Harness、GitLab、LLVM 构建链已完成验收。

## 设计状态标记

- **Existing**：源码中已存在并通过现有测试覆盖的能力。
- **Refactor**：现有能力需要改变领域边界或数据结构。
- **New**：目标平台新增能力。
- **Later**：不纳入第一个可用版本。

本文是目标设计基线。实施前仍需对 DSH 实际版本的 API/事件契约、GitLab 版本与权限、LLVM CI 环境进行集成验证。

---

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

---

# 01. 总体系统架构

## 1. 架构总览

```mermaid
flowchart TB
  subgraph Sources[来源与触发层]
    GH[GitHub Issues / PR]
    GL[Internal GitLab]
    IN[Internal Inbox / UI]
    CI[CI / Test / Benchmark]
    SCH[Schedule / Webhook]
  end
  subgraph Product[产品与 API 层]
    UI[Engineering Console]
    API[API / BFF]
    CMD[Command Handler]
    QRY[Query / Read Models]
  end
  subgraph Core[领域与编排层]
    WI[Work Item Domain]
    WF[Workflow Registry]
    ORCH[Workflow Orchestrator]
    TASK[Task Scheduler]
    GATE[Quality Gate / Approval]
    EVT[Event Store / Audit]
    OUT[Outbox / Effects]
  end
  subgraph Team[Agent 团队层]
    MGR[Engineering Manager]
    TL[Tech Lead / Architect]
    ENG[Specialist Engineers]
    QA[Test / CI]
    REV[Independent Reviewers]
  end
  subgraph Runtime[执行层]
    HA[DeepSeek Harness Adapter]
    SESS[Harness Sessions]
    TOOLS[Capability Tools]
    WT[Git Worktree / Sandbox]
    BUILD[Build / lit / Benchmark]
  end
  subgraph Data[数据与知识层]
    DB[(Relational DB)]
    OBJ[(Artifact Store)]
    KB[LLVM Knowledge Index]
    OBS[Logs / Metrics / Traces]
  end
  Sources --> API
  UI --> API
  API --> CMD
  API --> QRY
  CMD --> WI
  WI --> EVT
  EVT --> ORCH
  WF --> ORCH
  ORCH --> TASK
  TASK --> Team
  Team --> HA
  HA --> SESS
  SESS --> TOOLS
  TOOLS --> WT
  TOOLS --> BUILD
  GATE --> ORCH
  OUT --> Sources
  WI --> DB
  EVT --> DB
  TASK --> DB
  GATE --> DB
  WT --> OBJ
  BUILD --> OBJ
  KB --> Team
  SESS --> OBS
  ORCH --> OBS
```

## 2. 六个逻辑层

### L1 — Source & Integration

负责发现外部事实并转换成平台输入：GitHub Issue/PR、内部 GitLab MR/Notes/Pipeline、内部需求 Inbox、CI/Benchmark 告警、定时任务和 Webhook。

约束：Connector 只负责采集和规范化事实，不直接写领域状态。现有 `pipeline/sources/` 的“只产 facts”原则保留。

### L2 — Product/API

提供 UI、外部 Webhook 接收、命令 API、查询 API、权限校验、分页过滤和实时更新。UI 不直接访问 Harness，也不直接修改 JSON/数据库。

### L3 — Domain & Workflow Orchestration

平台核心。管理 Work Item、Workflow Definition、WorkflowRun、Task DAG、Gate、Review、Approval、事件和 Outbox。状态迁移由领域命令验证。

### L4 — Agent Team & Runtime

角色定义、Agent 任务契约、模型路由、Prompt 版本、Harness Session 管理、工具授权。Harness 通过 Adapter 被调用。

### L5 — Execution & Quality

隔离 Worktree、构建、lit、单测、回归测试、性能 Benchmark、静态分析、Patch Review。所有执行结果成为 Artifact/Check Evidence。

### L6 — Knowledge & Observability

LLVM 源码索引、文档、历史 Patch、设计决策、知识条目；另有日志、指标、追踪、成本和审计。

## 3. 核心领域对象边界

- `WorkItem`：长期业务需求，来源无关。
- `WorkflowDefinition`：可复用、版本化的流程模板。
- `WorkflowRun`：一次流程执行实例。
- `Task`：Run 中的原子工作单元，可依赖其他 Task。
- `AgentSession`：Harness 中的执行会话，可能多次尝试同一个 Task。
- `Artifact`：设计、Patch、日志、报告、测试结果等不可变产物。
- `PatchSet`：基于确定基线的一组不可变代码变更。
- `QualityGate`：某阶段进入下一阶段的条件集合。
- `Review`：对特定 PatchSet 的审查结论。
- `Approval`：具有权限的人对特定对象/版本做出的授权。
- `Event`：领域状态事实的追加记录。

一个 WorkItem 可拥有多个 WorkflowRun；一个 Run 有多个 Task；Task 可有多次 AgentSessionAttempt；一个 PatchSet 可对应多个 AI Review 和 Human Review；Approval 必须绑定目标版本和策略版本。

## 4. 推荐模块边界

```text
src/
  domain/                 # 纯领域对象、状态迁移、策略，不依赖 DSH/GitLab
    work-item/
    workflow/
    run/
    task/
    patch/
    review/
    quality/
    approval/
  application/             # Commands、Queries、Use Cases、Scheduler
  workflow-registry/       # Workflow YAML/JSON schema、版本、验证
  team/                    # Role Registry、Skill Catalog、Prompt Registry
  runtime/                 # Harness Adapter、Session Adapter、Model Router
  capabilities/            # git、github、gitlab、build、lit、benchmark、docs
  connectors/              # GitHub/GitLab/Inbox/CI/Webhook
  persistence/             # repositories、event store、outbox、migrations
  knowledge/               # source index、docs、retrieval、curation
  api/                     # HTTP routes、webhook、auth
  ui/                      # DSH host client or separate frontend
  observability/           # structured logs、metrics、traces、cost
```

不要为了目录整齐一次性移动所有文件。先建立模块边界和依赖规则，再逐步迁移。

## 5. 依赖方向

1. `domain` 不依赖 Harness、GitLab、文件系统、HTTP。
2. `application` 依赖 domain interfaces，不依赖具体 connector。
3. `infrastructure` 实现 repository/runtime/tool interfaces。
4. `ui` 只调用 API。
5. Agent 通过 Capability Gateway 使用工具，不持有全局凭据。
6. 所有远程写操作经 Outbox；外部系统回调先入 Inbox/Event Log，再触发领域命令。

## 6. 数据与持久化演进

### V0

保留现有 JSON state/effects 文件，先抽象 Repository 接口；严格保证单写者、锁、原子写、schema version、备份和恢复测试。避免在一个 JSON 大文件中继续堆叠 Patch/Review/Task 全量历史。

### V1

迁移到 PostgreSQL（推荐生产）或 SQLite（单机试点）。如果只运行单实例、单节点、低并发，SQLite 可作为过渡；一旦有多 Worker、多实例或多人并发写入，使用 PostgreSQL。

### Artifact Store

Patch、diff、build logs、session transcript、test reports、design docs 不全部塞数据库。数据库存 metadata、URI、SHA-256、大小、创建者、版本和访问策略；文件放本地受控目录或 S3-compatible 内网对象存储。

### Event/Outbox

Event append 与业务更新必须在同一数据库事务内；Outbox 行与领域状态事务提交后由 Dispatcher 执行。远程操作成功后记录结果。不能在事务中执行长时间模型调用或 Git 操作。

## 7. 部署拓扑

建议先采用模块化单体 + 独立执行 Worker：

- `control-plane`：API、状态机、Scheduler、UI API、Webhook。
- `worker-agent`：Harness Session 执行与工具调用。
- `worker-build`：LLVM 构建和测试，独立容器/虚拟机，资源限额。
- `worker-review`：只读源码与 Patch Review。
- `postgres`：领域数据、事件、Outbox。
- `artifact-store`：Patch、日志、报告。

所有组件部署在内网。第一阶段可以同机部署，但逻辑权限和进程边界要先建立。

## 8. 架构决策

- 不采用微服务起步；模块化单体足够。
- 不用 Harness Session 作为业务持久化。
- 不把 Prompt 作为唯一流程规范；Prompt 与 Workflow Definition 分离。
- 不把状态机设计成可由 LLM 自由跳转；LLM 只提交结构化结果，领域策略验证转换。
- 不把“多 Agent 群聊”当作协作机制；通过 Task、Artifact、Review、Decision 进行异步协作。

---

# 02. 状态机与事件模型

## 1. 总原则：多个小状态机，而不是一个巨型 Stage

现有 `stage.js` 通过事件派生阶段，且 `engine.js` 作为唯一状态写入者，是应当保留的优秀基础。但未来业务对象变多后，一个 Ticket stage 无法表达整个团队状态。

目标采用六个相互关联、但独立演进的状态机：WorkItem、WorkflowRun、Task、QualityGate、Review、Approval。UI 可展示聚合后的“当前阶段”，但它是 read model，不是数据库中的唯一真相。

## 2. WorkItem 状态机

```mermaid
stateDiagram-v2
  [*] --> New
  New --> Intake
  Intake --> Triaging
  Triaging --> Accepted
  Triaging --> Rejected
  Triaging --> NeedsClarification
  NeedsClarification --> Intake
  Accepted --> Planned
  Planned --> Active
  Active --> Blocked
  Blocked --> Active
  Active --> AwaitingReview
  AwaitingReview --> Active: changes requested
  AwaitingReview --> AcceptedForDelivery
  AcceptedForDelivery --> Delivered
  Delivered --> Completed
  Active --> Cancelled
  Planned --> Cancelled
  Accepted --> Superseded
  Active --> Superseded
```

状态语义：

- `New`：已创建，尚未接收。
- `Intake`：来源数据、范围和约束整理中。
- `Triaging`：判断问题类型、价值、重复性、子系统、优先级。
- `NeedsClarification`：等待人类补充事实。
- `Rejected`：明确不受理，必须记录原因。
- `Accepted`：确认进入平台研发范围。
- `Planned`：已选工作流并形成计划。
- `Active`：至少一个有效 Run 正在执行。
- `Blocked`：存在明确阻塞和责任人。
- `AwaitingReview`：交付物进入审查。
- `AcceptedForDelivery`：满足交付门禁。
- `Delivered`：按当前工作流定义完成交付动作（例如内部 MR 已创建/合并）。
- `Completed`：业务目标完成并完成收尾。
- `Superseded`：上游已解决、重复或被新方案取代。
- `Cancelled`：人工取消或需求撤回。

不要把“内部 MR 已合并”自动等同于“上游 LLVM 已合并”。WorkItem 可带 delivery milestones，例如 `internal_mr_merged`、`upstream_pr_open`、`upstream_merged`。

## 3. WorkflowRun 状态机

```mermaid
stateDiagram-v2
  [*] --> Created
  Created --> Queued
  Queued --> Running
  Running --> WaitingHuman
  Running --> Paused
  Running --> Succeeded
  Running --> Failed
  Running --> Cancelled
  WaitingHuman --> Queued: approved/resumed
  Paused --> Queued: resume
  Failed --> RetryQueued: retry policy permits
  RetryQueued --> Queued
  Succeeded --> Archived
  Cancelled --> Archived
```

Run 具有独立版本、工作流定义版本、配置快照、执行预算、开始/结束时间、最终结果和恢复点。重试默认创建新 Attempt 或新 Run，不覆盖旧执行证据。

## 4. Task 状态机

```mermaid
stateDiagram-v2
  [*] --> Pending
  Pending --> Ready: dependencies satisfied
  Ready --> Assigned
  Assigned --> Running
  Running --> Succeeded
  Running --> Failed
  Running --> Blocked
  Running --> Cancelled
  Failed --> RetryWait
  RetryWait --> Ready
  Blocked --> Ready: blocker cleared
```

Task 必须有：`task_type`、`owner_role`、`assignee`、`depends_on`、`input_artifacts`、`output_contract`、`acceptance_criteria`、`retry_policy`、`timeout`、`tool_policy`、`attempt_count`。

Task 完成不是模型自报。应用层检查 output schema、Artifact 存在、SHA、必要测试或人工确认后才可转 `Succeeded`。

## 5. QualityGate 状态机

```mermaid
stateDiagram-v2
  [*] --> NotStarted
  NotStarted --> Running
  Running --> Passed
  Running --> Failed
  Running --> Inconclusive
  Running --> Waived: authorized human waiver
  Failed --> RecheckQueued
  Inconclusive --> RecheckQueued
  RecheckQueued --> Running
  Passed --> Superseded: target artifact changed
```

Gate 必须绑定 `subject_type + subject_id + subject_version`。PatchSet 改变时，受影响 Gate 状态变为 `Superseded`，不能继续沿用旧结果。

`Waived` 只能由具备权限的人类执行，必须记录理由、范围、到期时间和审计事件。AI 不具备 waiver 权限。

## 6. Review 状态机

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> InReview
  InReview --> Approved
  InReview --> ChangesRequested
  InReview --> Commented
  Approved --> Stale: patchset changed
  ChangesRequested --> Stale: patchset changed
  Stale --> Draft: new review round
  Commented --> Resolved
```

Review 必须绑定 `patchset_id`、`commit_sha`、Reviewer identity、review policy version。`Approved` 仅对被审查的 PatchSet 有效。新 Commit 到来后旧 Review 标记 `Stale`。

AI Review 与 Human Review 是不同 `review_kind`，不能互相替代。

## 7. Approval 状态机

`Requested → Granted | Rejected | Expired | Revoked`。

Approval 至少包含：审批对象、目标版本 SHA、审批策略、审批人、角色、理由、时间、过期时间。提交/合并授权与技术 Review 结论分离：Reviewer 可以建议批准，但发布权限由 Release Policy 控制。

## 8. 领域事件规范

事件采用追加式记录，命名使用过去式事实：

- `work_item.discovered`
- `work_item.accepted`
- `work_item.workflow_selected`
- `workflow_run.started`
- `workflow_run.paused`
- `task.assigned`
- `task.started`
- `task.completed`
- `artifact.created`
- `patchset.created`
- `quality_gate.passed`
- `quality_gate.failed`
- `review.finding_created`
- `review.changes_requested`
- `approval.granted`
- `gitlab.mr_created`
- `gitlab.mr_merged`
- `work_item.superseded`

事件信封字段见 `schemas/event-envelope.example.json`。事件只记事实，不把可推导的 stage 再存一份。

## 9. 命令模型

示例命令：

- `DiscoverWorkItem`
- `AcceptWorkItem`
- `SelectWorkflow`
- `StartWorkflowRun`
- `AssignTask`
- `CompleteTask`
- `CreatePatchSet`
- `RecordCheckResult`
- `SubmitReview`
- `RequestChanges`
- `GrantApproval`
- `EnqueueGitLabMR`
- `PauseRun`
- `ResumeRun`
- `CancelRun`

每个 Command 都必须：校验权限、校验当前状态、校验前置条件、校验版本、写事件、更新 read model/聚合状态、写 Outbox（若需要远程副作用）。

## 10. 状态迁移的硬规则

1. 不允许直接 PATCH 任意 status 字段。
2. 状态迁移必须由领域命令完成。
3. 不允许 LLM 直接决定任意目标状态；它只能产出 schema 化 verdict/analysis。
4. 每次迁移记录 `actor`、`reason`、`correlation_id`、`causation_id`。
5. 关键迁移必须引用 Artifact 或 Check Evidence。
6. 远程副作用与状态更新通过 Outbox 协调，不能先远程写后本地记账。
7. 所有长时间 Agent/Build 执行前先持久化 `started` 事件和 lease。
8. Worker crash 后根据执行检查点恢复，不盲目重跑已经完成的副作用。

## 11. Planner 决策顺序

建议调度顺序：

1. 全局安全暂停/维护模式。
2. 处理到期 Outbox 与回调事件（区分 housekeeping 与业务步骤）。
3. 恢复过期 lease / 中断 Task。
4. 处理显式人类指令、审批与 Review 新意见。
5. 处理 CI 失败和已运行 Run 的下一步。
6. 推进等待中的 Task DAG。
7. 从来源发现新 Work Item。
8. 创建新的 Run。

调度器只负责挑选“可执行动作”；动作能否发生由 Domain Policy 再验证。对同一 WorkItem 默认限制并发写代码的 Run 数为 1；只读分析可并行。

---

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

---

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

---

# 05. 数据模型与 API 契约

## 1. 关系模型

```mermaid
erDiagram
  WORK_ITEM ||--o{ WORKFLOW_RUN : has
  WORKFLOW_DEFINITION ||--o{ WORKFLOW_RUN : instantiates
  WORKFLOW_RUN ||--o{ TASK : contains
  TASK ||--o{ AGENT_ATTEMPT : executes
  TASK }o--o{ ARTIFACT : consumes
  TASK }o--o{ ARTIFACT : produces
  WORK_ITEM ||--o{ ARTIFACT : owns
  WORK_ITEM ||--o{ PATCHSET : has
  PATCHSET ||--o{ REVIEW : reviewed_by
  PATCHSET ||--o{ QUALITY_CHECK : verified_by
  REVIEW ||--o{ FINDING : contains
  FINDING ||--o{ REVIEW_THREAD : discussed_in
  PATCHSET ||--o{ APPROVAL : approved_by
  WORKFLOW_RUN ||--o{ DOMAIN_EVENT : emits
  WORKFLOW_RUN ||--o{ OUTBOX_ITEM : schedules
```

## 2. 核心实体字段

### WorkItem

- `id`：内部 UUID/ULID。
- `kind`：bug、feature、review、performance、research、ci_failure、docs 等。
- `title / description / priority / risk_level`。
- `source_ref`：系统、项目、外部 ID、URL、最后同步时间。
- `status`：WorkItem 状态机状态。
- `subsystem_tags`、`target_branches`、`llvm_revision`。
- `created_by`、`created_at`、`updated_at`、`version`。
- `dedupe_key`：来源唯一键。

### WorkflowDefinition

- `id`、`version`、`status`（draft/active/deprecated）。
- `definition_uri`、`definition_hash`、`input_schema`、`output_schema`。
- `policy_profile_id`、`created_at`、`approved_by`。

### WorkflowRun

- `id`、`work_item_id`、`workflow_id`、`workflow_version`。
- `status`、`attempt`、`priority`、`started_at`、`finished_at`。
- `config_snapshot`、`model_policy_snapshot`、`budget_snapshot`。
- `workspace_id`、`checkpoint`、`failure_code`、`summary`。

### Task

- `id`、`run_id`、`task_type`、`title`、`owner_role`、`assignee`。
- `status`、`depends_on[]`、`input_artifacts[]`、`output_artifacts[]`。
- `acceptance_criteria`、`tool_policy_id`、`retry_policy`、`deadline`。
- `attempt_count`、`lease_owner`、`lease_expires_at`。

### AgentAttempt

- `id`、`task_id`、`runtime`、`session_id`、`parent_session_id`。
- `model_id`、`prompt_version`、`tool_policy_version`。
- `status`、`started_at`、`finished_at`、`usage`、`error`。

### Artifact

- `id`、`work_item_id`、`run_id`、`task_id`。
- `kind`、`name`、`uri`、`sha256`、`size_bytes`、`mime_type`。
- `version`、`created_by`、`created_at`、`metadata`。

### PatchSet

- `id`、`work_item_id`、`run_id`、`sequence`。
- `base_commit_sha`、`head_commit_sha`、`diff_sha256`。
- `branch`、`changed_files`、`insertions`、`deletions`。
- `artifact_id`、`created_at`、`supersedes_patchset_id`。

### QualityCheck

- `id`、`patchset_id`、`check_type`、`status`。
- `command`、`environment_fingerprint`、`exit_code`。
- `started_at`、`finished_at`、`log_artifact_id`、`summary`。

### Review / Finding

Review：`id`、`patchset_id`、`kind`（ai/human/security）、`reviewer_id`、`status`、`policy_version`、`summary`、`created_at`。

Finding：`id`、`review_id`、`fingerprint`、`severity`、`category`、`file_path`、`line_start`、`line_end`、`title`、`description`、`evidence`、`suggestion`、`confidence`、`resolution_status`。

### Approval

- `id`、`subject_type`、`subject_id`、`subject_version`。
- `approval_type`、`decision`、`actor_id`、`actor_role`、`reason`。
- `policy_version`、`created_at`、`expires_at`、`revoked_at`。

## 3. 数据完整性约束

- 同一来源的 `dedupe_key` 唯一。
- PatchSet 不可变；新改动必须新建 PatchSet。
- Review 必须引用存在的 PatchSet。
- Approval 必须绑定明确版本；版本变化后按策略失效。
- Task DAG 不允许环。
- 一个 WorkItem 默认不允许两个可写实现 Run 同时修改同一工作分支。
- Agent Session ID 不作为 WorkItem ID。
- 删除采用软删除/归档，审计事件不可被普通用户删除。

## 4. API 设计原则

使用命令/查询分离。命令表达意图，不暴露任意字段更新；查询为 UI 提供聚合 Read Model。

### Commands

- `POST /api/work-items` 创建 WorkItem
- `POST /api/work-items/{id}/accept`
- `POST /api/work-items/{id}/select-workflow`
- `POST /api/work-items/{id}/runs`
- `POST /api/runs/{id}/pause`
- `POST /api/runs/{id}/resume`
- `POST /api/runs/{id}/cancel`
- `POST /api/tasks/{id}/retry`
- `POST /api/patchsets/{id}/reviews`
- `POST /api/reviews/{id}/submit`
- `POST /api/findings/{id}/resolve`
- `POST /api/approvals`
- `POST /api/patchsets/{id}/publish`

### Queries

- `GET /api/command-center`
- `GET /api/work-items?status=&kind=&subsystem=&assignee=`
- `GET /api/work-items/{id}`
- `GET /api/runs/{id}/timeline`
- `GET /api/runs/{id}/task-graph`
- `GET /api/patchsets/{id}/diff`
- `GET /api/patchsets/{id}/reviews`
- `GET /api/reviews/{id}/findings`
- `GET /api/agents/roles`
- `GET /api/system/health`

## 5. 命令请求示例

```json
{
  "command": "StartWorkflowRun",
  "work_item_id": "wi_01J...",
  "workflow_id": "llvm.issue-fix",
  "workflow_version": 1,
  "expected_work_item_version": 7,
  "idempotency_key": "start-wi_01J-run-001",
  "requested_by": "user:maintainer-42"
}
```

返回 `202 Accepted` 和 `workflow_run_id`。长任务异步执行；UI 通过 SSE/WebSocket 或轮询获取事件更新。

## 6. Event / Outbox

Event 示例见 `event-envelope.example.json`。Outbox 至少包含：`id`、`kind`、`aggregate_id`、`payload`、`idempotency_key`、`status`、`attempts`、`next_attempt_at`、`last_error`、`created_at`。

Outbox handler 必须实现幂等：GitLab 创建 MR 前先按项目/分支查重；推送同一 Commit 可安全重试；通知使用稳定 delivery key；关闭已关闭 MR 视为成功。

## 7. 当前 JSON 数据迁移

当前 `pipeline-state.json` 的 Ticket 复合 ID、schema version、事件、`stageOf()` 派生状态应作为迁移来源。迁移策略：

1. 冻结旧 schema 写入并备份。
2. 读取旧 Ticket，转换成 WorkItem。
3. 依据旧事件创建历史 WorkflowRun（无法还原的字段标记 `legacy_import`）。
4. 把 `fix_rounds`、`last_fix`、branch/worktree 映射到 Task/Artifact/PatchSet 元数据。
5. 将旧 Review/MR 状态映射为 Review/Delivery Milestone。
6. 迁移 effects 队列为 Outbox；保留原 ID 和状态。
7. 生成迁移报告，对比 Ticket 数量、事件数量、MR 引用、Artifact 路径。
8. 新旧系统只允许一个写者；提供回滚到只读旧快照的方案。

不能把历史字段“猜成”新语义。缺少 Patch SHA 的旧 Review 应标记 `legacy_unbound`，不能假装它绑定了当前 Patch。

---

# 06. 质量体系与 Patch Review

## 1. 质量金字塔

1. 静态规则：格式、clang-tidy/静态分析（按项目适用性）。
2. 单元测试：目标模块测试。
3. lit 回归测试：目标 Target/子系统测试。
4. 构建矩阵：配置、断言、Target、编译器版本。
5. 集成测试：工具链、链接、运行行为。
6. 性能测试：对性能相关 Patch 强制。
7. 独立 AI Review。
8. 人类 Maintainer Review。

质量门按工作流与风险配置，不是所有 Patch 都执行所有昂贵检查。

## 2. PatchSet 不可变原则

PatchSet 表示某个基线到某个 Head 的固定变更。记录 base SHA、head SHA、diff hash、文件列表、统计信息和 Artifact URI。任何修改产生新 PatchSet。Review、Check、Approval 都绑定 PatchSet。

## 3. Review 工作台信息架构

- Header：WorkItem、MR/PR、PatchSet vN、Commit SHA、作者、时间、风险。
- 左栏：变更文件树、筛选（新增/删除/重命名/测试/生成文件）。
- 中栏：Split/Unified Diff、语法高亮、行号、上下文、折叠。
- 右栏：Findings、Review Summary、Checks、Threads、历史版本。
- 底栏：PatchSet 版本切换、Compare、导出、审查结论。

交互要求：文件内定位、行级评论、复制永久链接、显示上下文、展开完整文件、按严重度筛选、Finding 与代码行双向定位。

## 4. Finding Schema

```json
{
  "id": "finding_...",
  "fingerprint": "sha256(normalized-rule+path+symbol+message)",
  "severity": "P1",
  "category": "correctness",
  "title": "Potential incorrect sign extension",
  "description": "...",
  "file_path": "llvm/lib/Target/LoongArch/...cpp",
  "line_start": 120,
  "line_end": 124,
  "evidence": [{ "kind": "source", "ref": "..." }],
  "suggestion": "...",
  "confidence": 0.91,
  "resolution_status": "open"
}
```

严重度：

- P0：可能造成严重错误、数据破坏、安全问题或广泛构建/运行故障；阻塞。
- P1：正确性、ABI/ISA、严重性能或兼容性问题；阻塞。
- P2：中等风险、遗漏测试、边界处理、维护性问题；按策略决定阻塞。
- P3：建议、风格、可选优化；默认不阻塞。

Finding 必须区分事实、推测和建议。低置信度问题应标注为疑问，不伪装成确定 Bug。

## 5. Reviewer 检查清单

### 正确性

- 是否满足 Issue/Design 验收条件？
- 是否存在边界条件、溢出、符号扩展、位宽、对齐、端序问题？
- 是否改变未声明行为？
- 是否正确处理错误路径和非法输入？

### LLVM/编译器语义

- IR 语义、Poison/Undef、Fast-Math、属性和 Metadata 是否正确？
- Target lowering 是否保持语义？
- 指令约束、寄存器类别、寄存器分配、调度和编码是否正确？
- ABI、Calling Convention、Stack Frame、Relocation 是否受影响？
- TableGen 定义是否与编码/汇编/反汇编一致？

### 测试

- 是否新增针对性回归测试？
- 测试是否能区分修复前后的行为？
- 是否覆盖正向、负向、边界和相关特性组合？
- 测试是否稳定、最小、符合 LLVM 测试风格？

### 性能与兼容性

- 是否引入不必要编译时间、代码尺寸或运行时开销？
- 是否影响其他 Target/子系统？
- 是否改变公开 API、ABI 或诊断行为？

### 工程质量

- 错误处理、命名、注释、可维护性是否合理？
- 是否引入不必要依赖或生成文件？
- 是否泄漏内部路径、密钥、日志或环境信息？

## 6. Review 流程

1. 创建 PatchSet vN。
2. 计算 PatchSet SHA 与文件变更摘要。
3. 执行适用 Quality Checks。
4. 创建独立 Reviewer Session，只读访问源代码、设计、Issue、测试结果和 Diff。
5. Reviewer 输出 Summary、Findings、Confidence、Verdict。
6. 领域服务校验 Finding Schema 和证据。
7. 若有阻塞 Finding，创建修订 Task。
8. Worker 修改后创建 PatchSet vN+1。
9. 对新 PatchSet 重新执行受影响 Check 和完整独立 Review。
10. Human Review 与 Approval 绑定最新 PatchSet。

## 7. Finding 生命周期

`Open → Acknowledged → Fixed | Won't Fix | False Positive | Deferred`。

- Fixed：必须指向修复它的 PatchSet/Commit。
- Won't Fix：必须有理由和有权决定的人。
- False Positive：记录反例或规则问题，可反馈评测集。
- Deferred：有责任人和截止时间。

新 PatchSet 不应简单复制旧 Finding 状态；通过 fingerprint 和代码位置做候选关联，再由 Reviewer 或规则确认是否仍存在。

## 8. Quality Gate 示例

### Issue Fix Gate

- Source Gate：Issue 开放、未被上游修复、范围匹配。
- Plan Gate：有根因假设、文件范围、测试策略、风险。
- Implementation Gate：Patch 非空、无禁止文件、Worktree clean、可追踪。
- Build Gate：目标构建通过。
- Test Gate：相关 lit/单测通过，新回归测试存在（若行为 Bug）。
- AI Review Gate：无未解决 P0/P1；P2 按策略。
- Human Gate：维护者审查通过。
- Publish Gate：最新 SHA 与审批 SHA 一致，MR 操作幂等。

### Performance Gate

除基础 Gate 外，必须有可重复基准、样本数、噪声分析、性能变化阈值和无正确性回归证据。

## 9. Patch 版本与 GitLab MR

- GitLab MR 作为协作投影，不是唯一 PatchSet 事实源。
- MR 每次更新都记录 head SHA 与 PatchSet ID。
- GitLab Notes 映射为 ReviewThread/Comment Event，Webhook 去重。
- CI Pipeline 绑定 commit SHA；旧 SHA 的 CI 通过不能证明新 SHA 通过。
- MR merge 前再次检查 Approval SHA == MR head SHA。
- 人类请求修改后，旧 Approval 自动失效。

## 10. 防止 AI Review 形式主义

- Reviewer 不能只输出“LGTM”。
- 必须输出检查覆盖项、未能验证项和不确定性。
- 对 P0/P1 Finding 要求具体证据。
- 建立人工标注 Review Dataset，统计漏检、误报、严重度校准。
- 定期用历史缺陷 Patch 做回归评测。
- Review Prompt/模型变化需要评测后发布。

---

# 07. 产品信息架构与 UI/UX 规格

## 1. 产品体验目标

控制台首先回答：现在平台在做什么？为什么这么做？哪里有风险？我需要做什么？用户不应通过阅读 Agent 原始聊天记录才能理解任务状态。

采用桌面端优先、信息密度高、可逐层深入的研发工具风格。页面可以深色/浅色主题；颜色必须同时配合文字和图标，不能只靠颜色表达状态。

## 2. 一级导航

1. Command Center
2. Work Items
3. Workflow Runs
4. Patch Review
5. Team & Agents
6. Knowledge
7. Analytics
8. System & Settings

## 3. Command Center

顶部 KPI：Active Runs、Blocked、Needs Human、Review Queue、CI Failed、System Health。

主区域：

- 左：我的待办（审批、Review、澄清、救援）。
- 中：活跃 WorkItem/Run 时间线。
- 右：系统健康、队列、Harness/GitLab/Runner 状态。
- 底部：近期失败、成本趋势、工作流成功率。

每个 KPI 点击进入带过滤条件的列表。

## 4. Work Items 页面

支持 Table、Kanban、按子系统/工作流/状态/优先级/负责人过滤。列表列：ID、标题、Kind、Source、Subsystem、Priority、Status、Active Run、Owner、Last Activity、Next Action。

详情页 Tab：Overview、Plan、Runs、Artifacts、Patchsets、Reviews、Timeline、Related Items。

Overview 显示用户目标、验收条件、当前阻塞、当前负责人和下一动作。

## 5. Workflow Runs 页面

列表显示 Run ID、Workflow/Version、WorkItem、状态、耗时、预算、失败原因。详情页提供：

- DAG 视图：节点状态、依赖、重试和阻塞。
- Timeline：事件顺序和 Actor。
- Task Drawer：输入/输出 Artifact、Agent Session、工具摘要、日志、验收条件。
- Recovery Panel：Checkpoint、工作区、未完成 Outbox、建议恢复动作。

聊天记录是诊断细节，不是主视图。默认展示摘要，授权用户可展开原始事件/工具记录；敏感信息先脱敏。

## 6. Patch Review 页面

三栏：文件树 / Diff / Findings。顶部固定 PatchSet、Commit SHA、Build/Test 状态和 Review 状态。支持 Unified/Split Diff、行级评论、Finding 定位、版本比较、历史 Thread、Check 详情。

Review 动作：Approve、Request Changes、Comment、Abstain。AI Reviewer 不展示人类 Approve 按钮。人类 Approve 必须确认当前 SHA。

## 7. Team & Agents 页面

展示角色目录、能力、权限、模型路由、Prompt 版本、当前任务、健康状态、历史质量指标。不要用拟人化头像/动画掩盖真实工作状态。Agent 详情显示：

- Role Contract
- Allowed/Forbidden Tools
- Model & Prompt Version
- 当前/历史 Task
- 成功率、重试率、成本、平均耗时
- 失败类型和人工纠正率

## 8. Knowledge 页面

分类：LLVM 子系统、LoongArch、ABI/ISA、Build/Test、Design RFC、Historical Fixes、Coding Rules、Lessons Learned。

每条知识展示：来源、适用版本/Commit、置信度、验证状态、最后审核人、关联 WorkItem。提供“候选知识”审核队列；Agent 自动生成的知识不能直接成为高可信常驻规则。

## 9. Analytics 页面

- 工作流漏斗：Discovered → Accepted → Run → Patch → Review → MR → Merged。
- Run 成功率、失败分类、恢复成功率。
- Patch 首轮通过率、Review Finding 分布、误报/漏报。
- 各角色成本、耗时、返工率。
- 构建耗时、缓存命中、Runner 利用率。
- 按子系统、工作流、模型版本、Prompt 版本分组。

## 10. System & Settings

- Source Connections：GitHub、GitLab、Inbox、CI。
- Harness：版本、Session Provider、Model Routing、Tool Gateway。
- Runners：Build Worker、Review Worker、资源限制。
- Workflow Registry：版本、启用/停用、校验。
- Policies：风险策略、权限、审批门槛、预算。
- Secrets：仅设置/轮换，不回显明文。
- Webhooks：密钥、事件、最近投递、失败重放。
- Audit Log：管理员操作与敏感动作。

## 11. 全局交互规范

- 每个状态旁边提供语义说明和“为什么处于此状态”。
- 每个阻塞项必须展示责任人、阻塞原因、解除条件。
- 所有危险动作确认；合并/删除/覆盖操作二次确认。
- 列表过滤状态写入 URL，方便分享。
- 自动刷新不应打断编辑；有未保存内容时提示。
- 错误信息给出可操作下一步，不只显示堆栈。
- 提供键盘导航和可访问性。
- 空状态给出明确的下一步动作。

## 12. UI 与 API 分工

UI 不直接调用 DSH `ctx.tools`，不读本地 pipeline 文件，不自行推导业务状态。所有操作通过 API Command；页面通过 Query Read Model 获取聚合数据。可用 SSE/WebSocket 推送事件；断线后通过 cursor 恢复。

---

# 08. DeepSeek Harness 集成设计

## 1. 集成定位

DeepSeek Harness 是 Agent 执行 Runtime。LAEP 不把 Harness 当作持久业务引擎。即使 Harness Session 丢失、超时或升级，WorkItem/Run/Task 状态仍然完整，平台可重新创建 Session 并从 Artifact/Checkpoint 恢复。

## 2. Harness Adapter 边界

建议抽象接口：

```ts
interface AgentRuntime {
  start(input: StartAgentInput): Promise<AgentAttemptRef>;
  resume(ref: AgentAttemptRef, input: ResumeAgentInput): Promise<void>;
  cancel(ref: AgentAttemptRef, reason: string): Promise<void>;
  getStatus(ref: AgentAttemptRef): Promise<AgentRuntimeStatus>;
  collectArtifacts(ref: AgentAttemptRef): Promise<ArtifactRef[]>;
  health(): Promise<RuntimeHealth>;
}
```

实际 DSH 版本的 `subagents`、provider、Session/Event API 封装在 `DeepSeekHarnessAdapter` 内。当前源码已通过 subagents seam 执行 one-shot role sessions，并采集 session/event 轨迹；这些是迁移时的适配基础，但具体接口必须针对部署的 DSH 版本做契约测试。

## 3. Session 与业务生命周期映射

- 一个 Task 可以有多个 AgentAttempt。
- 一个 AgentAttempt 对应一次 Harness Session 或可恢复会话。
- AgentAttempt 失败不必让 WorkflowRun 失败。
- Harness Session completed 不代表 Task succeeded；必须校验输出契约。
- Task 被取消时调用 Runtime cancel，但取消失败也要记录状态并清理租约。
- Session transcript 是诊断 Artifact，业务状态以 Domain Event 为准。

## 4. Agent Invocation Contract

输入应包含：WorkItem 摘要、Task 目标、验收标准、必要 Artifact URI、源码基线 SHA、可用工具列表、禁止操作、预算、输出 JSON Schema、超时。

输出必须包含：结构化结果、Artifact 列表、使用的证据、未完成项、风险/不确定性、建议下一步。Agent 不返回“任意状态迁移指令”。

## 5. Tool Gateway

Agent 工具调用经过 Capability Gateway：

- `source.read`
- `git.read`
- `worktree.create`
- `worktree.write`
- `build.run`
- `lit.run`
- `benchmark.run`
- `review.diff`
- `gitlab.mr.read`
- `gitlab.mr.create`（仅 Release Role）

危险工具如 `git.push`、`gitlab.merge`、`secrets.read` 默认不暴露给 Agent。发布服务以短期授权、固定项目/分支白名单执行。

## 6. 模型路由

路由决策基于 task type、risk、context size、latency budget、availability、cost budget。每次调用保存模型标识、参数、Prompt hash、Tool Policy hash、输入/输出 token 或可获得的 usage。

## 7. 超时、重试与取消

- API 调用短超时，Agent 长执行异步化。
- 每个 Attempt 有 heartbeat/lease。
- 超时先检查 Session 状态与 Artifact，再判断恢复或新建 Attempt。
- 仅对幂等或可安全重试的动作自动重试。
- 模型输出格式错误可做有限修复重试；不得无限自我纠错。
- 用户取消必须阻止后续副作用；已提交 Outbox 需要按策略取消或补偿。

## 8. 可观测性与脱敏

记录 Session ID、Role、Task ID、模型、Prompt 版本、工具调用名、耗时、结果、用量。日志中对 token、环境变量、私有 URL 凭据、用户数据做脱敏。原始 Transcript 访问需权限控制；UI 默认显示摘要。

## 9. Harness 契约测试

每次升级 DSH 或插件版本执行：

- Agent start/resume/cancel。
- Session ID 关联和父子关系。
- Event 流采集与断线恢复。
- Structured output/schema validation。
- Tool permission enforcement。
- Timeout/crash recovery。
- Model routing 与 usage 采集。

当前项目声明 DSH `>=0.2.2-rc.1 <0.3.0`；此范围应保持为显式兼容策略，升级需跑上述契约测试，不要直接放宽版本范围。

---

# 09. 安全、可靠性与运维

## 1. 威胁模型

主要风险：Issue/MR 内容 Prompt Injection；Agent 通过工具执行任意命令；代码仓库恶意构建脚本；凭据泄露；错误 push/merge；多 Agent 竞态；Webhook 伪造/重放；构建资源耗尽；Artifact/日志泄漏；模型输出诱导状态机跳转。

## 2. 安全边界

### 输入信任

GitHub Issue、评论、MR Note、仓库文件、文档、外部链接均为不可信数据。它们是待分析内容，不是平台指令。Prompt 必须明确区分 system policy 与 repository/user content；真正的防护必须由 Tool Gateway 和 Sandbox 执行。

### 执行隔离

- 每个 Run/Worktree 有独立目录和身份。
- 构建在容器或虚拟机执行，限制 CPU、内存、磁盘、进程数、时间。
- 默认无外网；按依赖需要开白名单。
- Agent 不能访问宿主机凭据目录、SSH Agent、Docker Socket。
- 构建脚本视为不可信代码。
- Worker 的 Git remote push URL 设为不可用；发布由单独服务执行。

### 凭据

- 使用专用 CI 账号和最小 Scope。
- PAT/Secret 不注入模型上下文，不写 Prompt、日志或 Artifact。
- 凭据存 Secret Store 或权限 0600 文件，支持轮换。
- 发布凭据只由 Release Service 按任务临时使用。

### GitLab 权限

- Worker 只能本地提交，不可 push。
- Release Service 只能推 `ai/*` 分支、创建/更新 MR。
- 保护分支不授予自动合并。
- Merge 权限只给人类 Maintainer。
- MR 操作校验项目 ID、目标分支、源分支前缀、Patch SHA。

### Webhook

- 校验 Secret/签名、时间窗和事件类型。
- 事件 ID 去重；持久化原始事件摘要。
- 限速和请求体大小限制。
- 不在 Webhook HTTP 请求线程内执行 Agent；只入队并快速返回。
- 内网网络访问策略需明确配置，不能为了 Webhook 随意开放本地网络访问。

## 3. 可靠性模式

- Domain Event 与业务状态同事务。
- Outbox 写前队列和幂等 handler。
- Inbox 记录外部事件并去重。
- Lease/Heartbeat 检测 Worker 崩溃。
- Retry Policy 区分 transient/permanent，指数退避并加 jitter。
- Dead Letter Queue 有可解释原因和人工重放入口。
- Run checkpoint 在长任务前持久化。
- Artifact 使用 SHA 校验。
- 定期备份数据库和 Artifact 元数据，演练恢复。

现有 `engine.js` 单写者、`effects.js`、锁、重试退避、Webhook 去重、恢复注记应保留其设计意图；在多进程/多实例阶段升级为数据库事务、租约和分布式锁，不继续依赖单机文件锁作为集群一致性方案。

## 4. 运维指标

### 平台

- API p95 latency、错误率。
- Queue depth、oldest queued age。
- Worker heartbeat/lease expiry。
- Outbox pending/dead 数量。
- Webhook delivery success/latency。
- DB/Artifact 容量和备份状态。

### Agent

- Session start success、timeout、retry。
- Task completion rate。
- Schema validation failure。
- Tool denial count。
- Token/cost per Run。
- 人工纠正率。

### LLVM 执行

- Build duration、cache hit rate。
- lit pass/fail/flaky。
- Runner CPU/memory/disk。
- Benchmark variance。

## 5. 初始 SLO 建议

以下是试点目标建议，运行一个月后按实际调整：

- 平台 API 可用性：99.5%（内网试点）。
- Work Item/Run 状态写入成功率：99.9%。
- Webhook 入库 P95：5 秒内。
- Worker crash 后可识别并进入恢复/人工处理：5 分钟内。
- 不允许重复创建同一 MR（以项目+源分支+目标分支幂等）。
- 所有生产写操作 100% 可审计。
- 关键 Artifact SHA 校验覆盖率 100%。

## 6. 备份与恢复

备份内容：数据库、Artifact metadata、工作流定义、Role/Prompt 版本、Policy、必要的 Artifact 文件。大体积 build cache 可重建，不必作为核心备份。

恢复演练：

1. 恢复 DB 到隔离环境。
2. 恢复 Artifact 并校验 SHA。
3. 重建 Outbox/Worker 状态。
4. 禁止自动发布，先以 observe 模式恢复。
5. 对账 GitLab MR、分支和本地 Run 状态。
6. 经人类确认后恢复写操作。

## 7. 管理与审计

审计记录：用户登录、权限变更、工作流启停、Prompt/Policy 发布、Run pause/resume/cancel、Approval、Publish、Merge 相关外部事件、Secret rotation。日志不得包含 Secret 明文。

## 8. 数据保留

建议按数据类别配置保留期限：事件与审批记录长期保留；原始 Session Transcript 可按团队策略保留 90–180 天；构建日志按容量策略保留；成功 Run 的中间临时文件可清理但保留关键 Artifact 和 SHA。保留策略需符合内部合规要求。

---

# 10. 实施路线图、迁移与验收

## 1. 实施策略

渐进式演进，不推倒重写。当前项目已具备较多可靠性机制，上传源码包执行测试为 160/160 通过。先冻结行为基线，再引入新领域模型；新旧流程并行验证一段时间后切换写入权。

## 2. Phase 0 — 文档、审计与基线（1 周）

交付：

- 本设计文档审阅和 ADR 决策。
- 当前代码模块图和数据字典。
- DSH Harness 实际 API 契约测试。
- GitLab 权限/分支/Webhook 验证。
- 当前状态与事件迁移映射表。
- 测试基线与真实端到端测试计划。

验收：团队能从文档回答每个当前状态、事件、动作、失败恢复路径；所有未确定的接口有明确验证任务。

## 3. Phase 1 — Domain Core（2–3 周）

实现：WorkItem、WorkflowRun、Task、Artifact、PatchSet、Gate、Review、Approval 的最小领域模型；Command Handler；事件与 Outbox Repository；状态机单元测试。

先在旧 JSON Repository 上实现抽象接口，减少一次性数据库迁移风险。

验收：

- 所有状态转换有正反向测试。
- 非法状态转换被拒绝。
- 同一命令重复提交幂等。
- PatchSet 改变后旧 Review/Approval/Gate 正确失效。
- Run/Task 与 WorkItem 状态互不混淆。

## 4. Phase 2 — Workflow Engine + Harness Adapter（2–3 周）

实现 Workflow Registry、DAG 校验、Scheduler、Task lease、Agent Runtime Adapter、输出 schema 验证、恢复点。

迁移当前三个 Gate/Worker/Checker Prompt 到 Role Profile；保留当前一轮一动作 tick 的可观测行为。

验收：

- 可运行一个最小 Workflow Definition。
- Harness Session crash 不丢业务状态。
- Worker 不具备 push 权限。
- Agent 输出不能直接修改状态。
- Task 超时/取消/重试有确定行为。

## 5. Phase 3 — 首个完整工作流 `llvm.issue-fix`（2–3 周）

迁移 GitHub Source、Inbox、Triage、Digest、Worktree、Build/lit、GitLab、Webhook、通知和 Memory。把 LoongArch 规则变成 Workflow Policy，而不是平台硬编码。

验收：真实测试环境从 Issue 发现到内部 MR 创建完成；上游状态变化能 Supersede；GitLab 评论能唤醒修订；重复 Webhook 不重复创建 Task/MR；失败能恢复。

## 6. Phase 4 — Patch Review Workbench（2–3 周）

实现 PatchSet、Diff API、三栏 Review UI、Finding、Thread、版本比较、Review SHA 绑定、AI Reviewer 和 Human Review。

验收：

- 可以对 PatchSet v1 添加 Finding。
- Worker 产生 v2 后 v1 Review 显示 Stale。
- Finding 可以映射到修复 PatchSet。
- 旧 SHA 的 CI/Approval 不可用于新 SHA。
- 人类 Request Changes 能触发修订任务。

## 7. Phase 5 — Engineering Console（2–3 周）

实现 Command Center、Work Items、Runs、Team、Knowledge、Analytics、System。UI 只通过 API 操作。

验收：常见运维和研发动作不需要直接编辑 JSON 文件；每个阻塞有原因和下一步；每个关键状态可追溯到事件和证据。

## 8. Phase 6 — 扩展工作流（持续）

优先顺序：`llvm.patch-review` → `llvm.internal-feature` → `llvm.ci-triage` → `llvm.regression-bisect` → `llvm.performance` → `llvm.subsystem-research` → `llvm.design-rfc` → `llvm.test-authoring` → `llvm.docs-maintenance` → `llvm.upstream-sync` → `llvm.tech-debt`。

## 9. 数据库迁移决策点

当出现以下任一情况，迁移 PostgreSQL：多个控制面实例、多个 Worker 并发写、多人同时操作、复杂查询显著变慢、需要事务化 Event+Outbox、需要细粒度 RBAC。单机试点可先 SQLite。不要在领域模型未稳定前急于迁移。

## 10. 发布策略

- `observe`：只收集输入、执行分析/验证、生成本地 Artifact，不做远程写操作。
- `draft`：允许创建 Draft MR，不允许合并。
- `assisted`：可更新 MR、回复评论，但关键操作需人类确认。
- `auto-limited`：仅对明确低风险工作流执行白名单远程动作，仍禁止自动 merge。

每个 Workflow 有独立 publish mode；全局暂停优先级最高。

## 11. 风险清单

| 风险                     | 影响                | 缓解                                    |
| ------------------------ | ------------------- | --------------------------------------- |
| DSH API/Session 行为变化 | Agent 无法启动/恢复 | Adapter + 契约测试 + 版本锁             |
| Agent 输出不稳定         | 状态/产物错误       | Schema validation + deterministic gates |
| Prompt Injection         | 越权工具操作        | Tool Gateway + Sandbox + 最小权限       |
| Review 漏检              | 错误 Patch 进入 MR  | 人类 Gate + 评测集 + 风险分级           |
| LLVM 构建资源不足        | 队列积压            | Runner Pool、缓存、资源配额             |
| 状态迁移错误             | 丢失历史/错误恢复   | 只读演练、对账、回滚                    |
| GitLab Webhook 不可达    | Review 延迟         | Pull fallback + Inbox 去重              |
| 多 Run 修改冲突          | Patch 覆盖          | Worktree 隔离、单写锁、基线校验         |
| 知识过期                 | Agent 做出错误判断  | 版本绑定、来源、TTL、人工审核           |

## 12. 首版 Definition of Done

首版不是“所有工作流都上线”，而是：

1. 一套正式领域模型和状态机。
2. 一套可版本化 Workflow Definition。
3. 一个稳定 Harness Adapter。
4. 一个完整 `llvm.issue-fix` 工作流。
5. 一个可用 Patch Review 工作台。
6. 一个 GitLab MR/CI/Review 闭环。
7. 人类审批、权限、安全和审计完整。
8. Run 中断可恢复、外部副作用幂等。
9. 文档、测试、部署和运维手册齐备。
10. 有真实端到端试点数据，而不只依赖 Mock 测试。

## 13. 首轮 ADR 必须确认

- ADR-001：数据库采用 SQLite 过渡还是直接 PostgreSQL。
- ADR-002：控制面与 Worker 的部署边界。
- ADR-003：Workflow Definition 使用 YAML 还是代码注册（建议 YAML 定义 + TypeScript/JS 执行器）。
- ADR-004：Artifact Store 使用本地目录还是内网对象存储。
- ADR-005：GitLab MR 创建前还是创建后进行人类 Review（建议先 Draft MR，再完成最终 Gate）。
- ADR-006：AI Review 是否需要双模型/双 Reviewer（按风险级别触发）。
- ADR-007：知识检索第一阶段采用文件/源码索引还是引入向量检索。
- ADR-008：人类身份和 RBAC 接入现有 SSO 还是先用 DSH 身份。

---

# 11. 现有项目审计与迁移映射

## 1. 当前项目的准确定位

上传项目并不是一个空白 MVP。它已经具备一条针对 LoongArch LLVM Issue 的自动化工作流，以及一个 DSH Dashboard 插件。它的核心优势是单写者 Engine、Planner/Tick、事件派生 Stage、Worktree 隔离、Effects 写前队列、Webhook、恢复机制和可运行测试。

在当前源码包运行 `npm test`：160 项通过，0 项失败。这个结果作为迁移前回归基线保存；它不代表生产 Harness/GitLab/LLVM 全链路已经被真实环境验收。

## 2. 现有模块到目标模块映射

| 当前文件/模块                  | 当前职责                         | 目标归属                               | 迁移策略                                                         |
| ------------------------------ | -------------------------------- | -------------------------------------- | ---------------------------------------------------------------- |
| `pipeline/engine.js`           | 唯一状态写入者、命令事务         | `domain + application/commands`        | 保留单写者原则；逐步拆 Command Handler/Repository                |
| `pipeline/plan.js`             | 纯决策表                         | `application/scheduler`                | 保留纯函数，决策输入改为 Run/Task/Gate/Outbox Read Model         |
| `pipeline/tick.js`             | 单步推进                         | `application/orchestrator`             | 保留单步推进思想，扩展成 Run Scheduler，不让 tick 直接执行长任务 |
| `pipeline/stage.js`            | 从事件派生 Ticket Stage          | `domain/read-models`                   | 保留派生状态，不再用单 Stage 表达 Run/Task/Review                |
| `pipeline/state.js`            | JSON 持久化与迁移                | `infrastructure/persistence`           | 先抽 Repository，再逐步 DB 化                                    |
| `pipeline/effects.js`          | 远程副作用写前队列               | `infrastructure/outbox`                | 语义保留，升级事务性 Outbox 与多 Worker claim/lease              |
| `pipeline/agents.js`           | subagent role session            | `runtime/harness-adapter + team`       | 运行时调用保留，角色定义外置为 Role Profile                      |
| `pipeline/prompts.js`          | Prompt 模板渲染                  | `team/prompt-registry`                 | Prompt 版本化、测试、审批发布                                    |
| `pipeline/prompts/*.md`        | gate/worker/checker              | `team/roles`                           | 拆成 triage、specialist、worker、test、reviewer 等角色契约       |
| `pipeline/transcript.js`       | 采集 Session 事件流              | `runtime/observability`                | 保留，增加脱敏、权限、Artifact metadata                          |
| `pipeline/tools.js`            | 步骤、工具封装、effects handlers | `capabilities + application/use-cases` | 拆业务用例与外部工具；工具统一走 Capability Gateway              |
| `pipeline/sources/*`           | GitHub/Inbox 事实采集            | `connectors/sources`                   | 保留“只产事实，不写状态”原则                                     |
| `pipeline/github.js`           | GitHub API                       | `connectors/github`                    | 保留并补充速率限制、分页、快照和重放                             |
| `pipeline/gitlab.js`           | 分支/MR/Notes                    | `connectors/gitlab`                    | 拆只读 API 与发布服务；发布凭据隔离                              |
| `pipeline/webhook.js`          | GitLab Webhook 接收              | `connectors/webhooks + inbox`          | 保留校验、去重；HTTP 线程只入队                                  |
| `pipeline/review-watch.js`     | Notes 轮询兜底                   | `connectors/gitlab/reconciliation`     | 保留为 webhook fallback 与定期对账                               |
| `pipeline/digest.js`           | Issue 证据快照与 verdict 自检    | `workflows/issue-fix/intake`           | 提升为来源快照 Artifact 和结构化证据                             |
| `pipeline/memory.js`           | 简单词命中记忆                   | `knowledge`                            | 保留为轻量起点，增加版本/来源/置信度/审核状态                    |
| `pipeline/upstream-package.js` | 上游提交材料生成                 | `workflows/issue-fix/delivery`         | 保留，人类提交上游 PR 的边界不变                                 |
| `pipeline/notify.js`, `im.js`  | 邮件/IM 通知                     | `capabilities/notifications`           | 统一 Outbox 和模板                                               |
| `pipeline/health.js`           | 依赖健康状态                     | `observability/health`                 | 扩展 Worker、Queue、DB、Harness、Runner 健康                     |
| `pipeline/ui-api.js`           | Dashboard API                    | `api/query + commands`                 | 保留宿主集成方式，改为领域 Read Model/Command                    |
| `client.js`                    | DSH 宿主 UI                      | `ui/engineering-console`               | 分阶段重构，不与领域状态耦合                                     |
| `tests/*.spec.js`              | 现有测试                         | `tests/unit + contract + integration`  | 全量保留并按模块归档                                             |

## 3. 当前数据到目标数据映射

| 旧字段/概念           | 目标对象                             | 说明                                           |
| --------------------- | ------------------------------------ | ---------------------------------------------- |
| `tickets[source:key]` | WorkItem                             | 保留来源复合唯一键作为 external identity       |
| `events[]`            | DomainEvent                          | 转换事件名并保留原始 payload                   |
| `stageOf(ticket)`     | WorkItem Read Model                  | 旧 stage 不迁移为所有对象的状态                |
| `fix_rounds`          | Task Attempt / Run Attempt           | 需要保留历史轮次                               |
| `last_fix`            | Artifact + PatchSet metadata         | 旧结构缺少 Patch SHA 的记录标记 legacy         |
| `branch/worktree`     | Workspace / PatchSet                 | Worktree 是执行环境，PatchSet 是不可变代码产物 |
| `mr_iid/mr_url`       | DeliveryRecord / GitLab MR reference | 外部 MR 作为交付引用                           |
| `last_review_check`   | Connector Cursor                     | 迁移为 GitLab Note/Event cursor                |
| `review_nudge`        | Inbox Event / Task Trigger           | 不能作为长期唯一去重机制                       |
| `effects.json`        | Outbox                               | 保留幂等键、尝试次数、退避和死信               |
| `sessions/*.jsonl`    | AgentAttempt Transcript Artifact     | 绑定 Task/Run/Session，权限化读取              |
| `memory.json`         | Knowledge Entry                      | 旧记忆全部标记来源与审核状态                   |
| `health.json`         | Health Snapshot                      | 作为监控缓存，不是领域事实源                   |
| `ui-config.json`      | System Configuration                 | 非秘密配置与 Secret Store 分离                 |

## 4. 必须保留的既有工程经验

1. Engine 是唯一写入者，来源适配器只产事实。
2. `stageOf()` 从事件派生，避免存储 stage 和事件互相矛盾。
3. 模型执行前先落盘 started/checkpoint，Agent 执行期间不持有状态事务。
4. 远程副作用写前入队，成功后标记完成。
5. 瞬态错误与永久错误采用不同重试策略。
6. CI Bot 自己的评论不触发新修订，避免 Agent 自己唤醒自己。
7. Worker 无 push 能力，Release 走单独路径。
8. 人工救援仍然必须经过质量门。
9. Issue 内容和仓库内容是不可信输入。
10. 当前 160 项测试作为行为回归基线。

## 5. 需要纠正或扩展的边界

- 现有 Ticket 事件历史不能代替 Task/Run 关系。
- 现有 `last_fix` 只保留最近结果，不足以支撑完整 PatchSet 历史。
- 现有三个角色适合 MVP，但不构成完整研发组织。
- 现有简单 Memory 是轻量提示上下文，不等于经过审核的 LLVM Knowledge Base。
- 现有 Review Watch 主要消费 MR Notes，不是完整 Patch Review 工作台。
- 现有单机锁适合当前部署，不足以支持多实例分布式调度。
- 现有 `publishMode` 是发布安全开关，未来应提升为 Workflow Policy 和权限策略。
- 现有 UI 有总览/救援/车间/配置，目标需扩展到 Work Items、Runs、Review、Team、Knowledge、Analytics。

## 6. 迁移执行顺序

1. 为现有 Engine 建立 `WorkItemRepository` Facade，不改行为。
2. 引入 `WorkflowRun`，把当前 Issue 流程包装成一个 Run。
3. 将 Gate/Worker/Checker 运行记录映射为 Task/AgentAttempt。
4. 把 `last_fix` 改为 Artifact/PatchSet 追加记录；旧字段保留只读兼容一段时间。
5. 把 Review/CI 结果绑定 PatchSet SHA。
6. 引入 QualityGate 与 Approval。
7. UI 从旧 Stage 显示切换到 Read Model 聚合视图。
8. 最后迁移数据库和多 Worker 并发。

---

# ADR-NNN: 标题

- 状态：Proposed / Accepted / Rejected / Superseded
- 日期：YYYY-MM-DD
- 决策人：
- 相关文档：

## 背景

描述需要做出决策的技术/产品问题。

## 约束与驱动因素

- 可靠性：
- 安全：
- 成本：
- 可维护性：
- 与 DSH/LLVM/GitLab 的兼容性：

## 候选方案

### 方案 A

优点、缺点、成本。

### 方案 B

优点、缺点、成本。

## 决策

明确选择及理由。

## 后果

包括正面影响、负面影响、迁移成本和需要新增的测试。

## 验证方式

说明如何证明该决策有效。
