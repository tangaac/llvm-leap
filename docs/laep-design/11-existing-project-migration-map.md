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
