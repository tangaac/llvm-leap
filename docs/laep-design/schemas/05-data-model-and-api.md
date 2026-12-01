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
