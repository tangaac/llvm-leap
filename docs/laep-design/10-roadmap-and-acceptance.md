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
