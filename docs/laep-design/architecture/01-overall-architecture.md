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
