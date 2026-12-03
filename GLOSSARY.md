# GLOSSARY — 领域词汇表

LAEP 是本仓库唯一的工程工作流平台。产品代码、提交信息和评审意见统一使用以下领域名称。

## 领域对象（platform/）

- **WorkItem（工作项）**：LLVM 工程工作的通用入口，例如 bug、feature、补丁评审、性能或研究任务。
- **Automation（自动化）**：触发器与动作的可编辑配置。每次触发产生一条持久化 Automation Run。
- **Workflow（工作流）**：可作为 Automation 动作运行的任务 DAG。工作流运行记录引用创建时使用的配置版本。
- **Workflow Run（工作流运行）**：WorkItem 上的一次工作流执行。
- **Task（任务）**：Run 内的最小执行单元；human checkpoint 由人完成，HTTP 通道不执行 Agent。
- **Attempt（尝试）**：Task 的一次独立执行，使用独立标识、租约与隔离工作区。
- **PatchSet（补丁集）**：不可变代码快照；Review、Quality Check 与 Approval 全部绑定其 diff SHA-256。
- **Knowledge Entry（知识条目）**：LLVM 工程经验；Agent 只能读取 `approved` 状态。
- **Schedule / ScheduleRun（定时任务 / 运行记录）**：PersistentScheduler 的调度对象与历史。
- **Outbox（待发事件表）**：在 `store.transaction` 中登记、事务提交后异步处理的领域事件队列。
- **Delivery（GitLab 投递，ADR-003）**：LAEP 唯一的远端写路径（内部 GitLab：push `ai/*` 分支 + 开 MR）。意图经 `requestGitlabMr` 在事务内登记为 Outbox 事件（`gitlab.create_mr`，每 PatchSet 幂等），由组合根注入的 outbox handler 执行；死信后人工经 `laep_retry_delivery` 或 `POST /laep/api/deliveries/:id/retry` 重推。上游 GitHub 永不写。

## 模块与接缝

- **LAEP runtime（组合根）**：`platform/runtime.js` —— 唯一组装 `{store, registry, service, runner, scheduler, outbox}` 的地方。
- **传输适配器（transport adapter）**：`platform/web-api.js`（HTTP）与 `platform/dsh-tools.js`（DSH 工具）——只翻译调用形状，不组装对象图。
- **DSH 执行器适配**：`platform/runtime/dsh-executor.js` —— 把 DSH 工具执行上下文交给 WorkflowRunner。
- **GitLab 适配**：`platform/integrations/gitlab.js` —— 管理连接凭据、读取项目与 MR，并承载唯一允许的远程写（`pushBranch`/`createMergeRequest`，仅由组合根注入的 outbox handler 调用，ADR-003）。
- **Knowledge 模块**：`platform/application/knowledge.js` —— 管理草稿、审批、归档与版本绑定编辑。

## 工程约定

- **界面即测试面**：PlatformService 的公开方法是应用行为契约；测试尽量从公开接口进入。
- **事务一致性**：领域状态、事件和相关 Outbox 记录在同一 `store.transaction` 中提交。
