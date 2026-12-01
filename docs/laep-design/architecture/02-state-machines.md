# 02. 状态机与事件模型

## 1. 总原则：多个小状态机，而不是一个巨型 Stage

WorkItem、WorkflowRun、Task、QualityGate、Review 与 Approval 各自维护状态。LAEP 应用服务在事务中执行转换并写入 Domain Events；WorkItem 阶段由相关领域状态派生，不用一个字段代表整个团队状态。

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
