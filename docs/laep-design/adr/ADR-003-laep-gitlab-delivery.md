# ADR-003  GitLab 投递队列（Delivery）

**状态**　已实施（`llvm.issue-fix@3` 引入 `publish_mr` 步骤）

## 背景

复盘 2026-12-01 工单 #244525：同一上游 GitHub issue 从 pipeline 同步、API、调度三条路径重复建单（三条路径的 `dedupe_key` 命名空间互不相交），处置重复工单时还发现平台没有任何受控通道把已批准的 PatchSet 送到评审平台（内部 GitLab）。在此之前，唯一具备 GitLab 写能力的代码在已移除的 legacy pipeline（`pipeline/effects.js`，已随旧管线冻结删除）。

AGENTS 规范 2 要求：新增远程写操作必须先落入 LAEP 应用服务，经过权限校验、审计和事务内 Outbox 登记；所有 LAEP 异步投递走事务内登记的 Outbox，handler 必须可重试和去重。

## 决策

**投递 = Outbox 事件 + 组合根 handler，不引入独立队列组件。**

1. **意图写前登记**：`PlatformService.requestGitlabMr` 在 `store.transaction` 内以 `gitlab.create_mr` 事件登记投递意图，幂等键 `gitlab-mr:<patchset_id>`（每 PatchSet 至多一条意图，重复调用与 runner 重试复用同一条）。登记事务同时写审计与领域事件。
2. **执行在组合根**：`platform/runtime.js` 是唯一 import `platform/integrations/gitlab.js` 远程写函数（`pushBranch`/`createMergeRequest`）的地方，以 outbox handler 注入。handler 只允许写内部 GitLab：push `ai/*` 分支（非 `ai/*` 直接拒绝）+ 开 MR；上游 GitHub 永不写。
3. **幂等执行**：handler 先查同分支已开放 MR，命中则采纳（`adopted: true`），否则 push + createMR。崩溃后重试不会重复开 MR。
4. **重试与死信**：完全继承 `OutboxWorker` 语义（租约、指数退避、`maxAttempts` 后死信）。死信行由人工经 `laep_retry_delivery` 工具或 `POST /laep/api/deliveries/:id/retry` 重推。
5. **落账分工**：handler 成功后调 `recordGitlabMrDelivery` 回写工单 `delivery` 字段（幂等）；`publish_mr` 任务的完成由 WorkflowRunner 正常路径落账；`reconcileGitlabDeliveries` 在每次 outbox tick 后对账，补齐崩溃窗口（事件 done 但任务/工单未落账）。任务状态机归 WorkflowRunner 管，投递层不直接改任务。
6. **工作流接线**：`llvm.issue-fix@3` 在独立评审之后、维护者检查点之前插入 `publish_mr`（`delivery` 类型，角色 `delivery_automation`，无提示词与工具）。维护者审批时 MR 已在内部 GitLab 就绪。runner 对 `delivery` 任务走组合根注入的 `deliver` 执行器，未配置时安全停在待人工。
7. **投递可观测**：Outbox 事件投递视图经 `laep_list_deliveries` / `GET /laep/api/deliveries`（list/get/retry）暴露；工单详情返回 `delivery`（MR iid/url/branch/patchset）。
8. **重复建单收敛**（同批复盘决策）：调度模板支持 `upstream_ref`；声明后 `dedupe_key`/`source_ref` 派生自上游 issue，跨路径收敛到同一工单；活跃 run 闸门让重触发 skip；`cancelWorkItem` 取消重复工单并级联取消活跃 run，指向 canonical（`superseded_by`）。

## 兼容与回退

- v2 Run 继续按创建时的执行契约运行，无需回填；新工单默认走 v3（`latestVersion`）。
- GitLab 未配置（token / 项目）时 handler 失败进入退避，`publish_mr` 停在待人工并说明原因；配置就绪后自动续推，无需重建任务。
- 回退：新 Run 切回 v2/v1 即回到「维护者人工提交上游 PR、无自动投递」的现状；既有投递记录仅作历史读取。

## 验证

`npm test`：`tests/delivery.spec.js`（意图幂等登记、非 ai 分支拒绝、MR 回写幂等、runner delivery 分支、崩溃对账、投递视图、source_ref 收敛、cancelWorkItem 级联）、`tests/laep-platform.spec.js`（v3 注册与 publish_mr 顺序、release 证据脱敏）、`tests/laep-web-api.spec.js`（deliveries/cancel 路由、上游引用调度的 skip 语义）、`tests/scheduler.spec.js`（upstream_ref 校验与持久化）。

## 参考

- 远程写收口与 Outbox 边界：AGENTS.md 规范 2/3；Outbox 语义见 `platform/application/outbox.js`。
- 幂等开 MR（先采纳同分支开放 MR）的做法源自旧 pipeline `effects.js` 的 create_mr 语义（已删除），在本 ADR 中以 outbox handler 形式重新落地。
