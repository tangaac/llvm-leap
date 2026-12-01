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
