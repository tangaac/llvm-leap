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
