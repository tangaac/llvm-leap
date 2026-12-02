# LAEP 全流程验证台账 — e2e-full-flow-20261202

验证方案：`llvm.issue-fix@3` 端到端真实链路（P0-P8）。
数据隔离：`LAEP_HOME=/home/llvm-ci/tangyan/laep-e2e-20261202`（全新），现有 `~/tangyan/laep` 未动。
证据目录：`/home/llvm-ci/tangyan/laep-e2e-20261202/evidence/`。

## 台账条目

| ID | 日期 | 发现步骤 | 类型 | 描述 | 证据 | 优先级 | 状态 |
|---|---|---|---|---|---|---|---|
| Q-001 | 2026-12-02 | P0 | 疑问 | LLVM 主检出存在旧会话遗留的 `refs/laep/patchsets/run_0833c273...` ref（旧 LAEP home 时期的补丁快照），是否需要定期清理策略？ | p0-llvm-checkout.txt | P3 | 草稿 |
| R-001 | 2026-12-02 | P0 | 需求 | P7 前需操作者提供 GitLab token（`GITLAB_TOKEN` 或 `~/.laep-gitlab-token`，0600）；当前两者均缺失。 | p0 预检记录 | P1 | 草稿 |
| N-001 | 2026-12-02 | P0 | 备注 | LLVM 主检出有无关未跟踪目录 `pipeline-pkg/`、`results/`；worktree 脏检查只作用于尝试 worktree，不阻塞。 | p0-llvm-checkout.txt | P3 | 不处理 |
| BUG-001 | 2026-12-02 | P2 | 缺陷 | `tests/fixtures/laep-dsh/verify.sh` 用 `mktemp -d -t 模板`（无 X 后缀），coreutils ≥9.9 不再自动补 X 导致启动即失败；已改为显式 XXXXXXXX 模板。 | p2-dsh-fixture.txt | P2 | 确认（已修） |
| BUG-002 | 2026-12-02 | P2 | 缺陷（环境） | npx 缓存的 dsh@0.2.2-rc.5 在 loong64 上无法启动：① `node-addon-require-builtin@0.1.10` 无 loong64 预编译（上游支持矩阵不含 loong64，安装 fail-closed）；② `@deepseek-ai/node-addon-system` 缺 loong64 平台包。修复：用 2026-11-11 本地编译的 loong64 napi 二进制与平台包补齐 npx 缓存（经包比对确认 0.1.9→0.1.10 的 lib/ 零差异，JS 契约不变）。 | p2 现场诊断记录 | P1 | 确认（环境修复） |
| BUG-003 | 2026-12-02 | P4 | 缺陷（根因已修正） | rc.5 全局全新安装上 triage 两次尝试均失败："DSH selected an unexpected LAEP preset"。**最终根因（实机插桩定位）：`platform/runtime/dsh-executor.js` 的版本错位——`bindRoleSession` 静态导入自 v2 策略模块，v3 运行的角色会话被绑进 v2 的 active Map；v2 的 agent/created 守卫（前缀 `laep-issue-fix-v2-`）读不到 v3 preset（`laep-issue-fix-v3-*`）即误判并抛错。与 rc.5 安装、日常 profile 组成、provider 能力均无关（spawn provider capabilities 全部合格，实机诊断确认）。** 早期「安装/profile 组合」假设有误，以此条为准。 | evidence/p4-dsh-revert-investigation.md + 宿主日志 [laep-debug] 记录 | P1 | 确认（已修复，见 FIX-003） |
| BUG-004 | 2026-12-02 | P4 | 缺陷（环境，应验 R-002） | rc.1 实机复测：preset 绑定错误消失但 startActivation 流程报 "Cannot read properties of undefined (reading 'maxDepth')"（dsh-subagent resolveMaxDepth 读到未初始化 config），两棵 rc.1 树（备份 bak / 全新安装）同裂。R-002/CODE-002 结论实机确认：插件执行流最低需要 rc.5。 | evidence/p4-dsh-revert-investigation.md | P1 | 确认 |
| BUG-005 | 2026-12-02 | P4 | 缺陷（测试覆盖缺口，BUG-003 的伴生根因） | P2 fixture（tests/fixtures/laep-dsh/verify.sh）实机验证的是 llvm.issue-fix@**2** 流程（实机诊断：agentPreset 为 `laep-issue-fix-v2-*`），从未覆盖 v3 链路，因此 v3 执行器的版本错位在 fixture 上不可见——给 P4 前的「插件代码健康」结论带来了虚假信心。 | /tmp/laep-dsh-role-test.e3ve779r 会话日志（fixture root，LAEP_KEEP_DSH_FIXTURE=1） | P1 | 确认 |
| FIX-003 | 2026-12-02 | P4 | 修复 | `dsh-executor.js` 按运行钉住的契约版本选择策略模块（ISSUE_FIX_POLICIES[2|3]，`release.manifest.workflow_version`；未知版本回退 v2）：bind 与 policiesAvailable 同源、同版本。新增回归测试 `issue-fix v3 role sessions bind into the v3 policy module, not v2`（断言 v3 装配 configured=true 且 v2 Map/guard 不接收该绑定）。npm test 77/77。 | tests/laep-platform.spec.js | P1 | 确认 |
| R-002 | 2026-12-02 | P2 | 需求 | loong64 部署需持久化的 dsh@0.2.2-rc.5 安装或脚本化 npx 缓存补丁；npx 缓存被清理后宿主会再次无法启动。本机全局 dsh 仍是 0.2.2-rc.1（缺 maxDepth 配置，插件 startActivation 流程无法在其上运行）。 | p2 诊断 | P1 | 确认（已处置：全局替换 rc.5） |
| CODE-001 | 2026-12-02 | P2 | 缺陷 | `platform/runtime/dsh-agent.js` 的 provider 枚举依赖 rc.1 的 `runtime.list()`，rc.5 已移除（改为 providers Map），导致 `No DSH subagent provider is registered`。已做跨版本兼容（list() / providers Map / getProvider 探测）。 | p2 诊断 | P1 | 确认（已修） |
| REQ-003 | 2026-12-02 | P2 | 需求 | 观测缺口：`runDshAgent` 硬编码 `observedModel/usage: null`，与 fixture 验收契约（observed_model=model、usage>0、来源标记）不符。新增非钉住的 `platform/runtime/session-observability.js`：经根上下文 `agent/created` 公共事件保留角色子 agent 引用，从会话事件 request/header 取模型、从 sessionProjections（tokenUsage/modelSelection）取用量，来源标记 `dsh_provider_response` / `dsh_session_projection`，缺失明确置 null。不触碰钉住契约（release digest 不变）。 | p2 验收通过输出 | P1 | 确认（已实现） |
| CODE-002 | 2026-12-02 | P2 | 需求 | engines.dsh 下限从 `>=0.2.2-rc.1` 升至 `>=0.2.2-rc.5`（rc.1 的 dsh-subagent 配置无 maxDepth，插件 startActivation 流程在其上必然失败）。 | package.json | P2 | 确认 |

## 阶段记录

### P0 准备与预检 — 2026-12-02 ✅ 门通过（含 1 项偏差记录）
- `npm test`：76/76 通过（evidence/p0-npm-test.txt）
- `node --check index.js`、`node --check client.js`：通过
- `npm run check:client`：client.js 与 React 源码一致，无需重建（evidence/p0-check-client.txt）
- `doctor`（e2e home）：ok，Node v24.22.2，注册 llvm.issue-fix@1/2/3 + llvm.patch-review@1，全空库（evidence/p0-doctor.txt）
- 构建工具：cmake 4.3.4 / ninja 1.13.2（evidence/p0-build-tools.txt）
- GitHub 上游 `git ls-remote` 可达
- 偏差：GitLab token 缺失 → 记 R-001，P7 前补齐，不阻塞本阶段门

### P1 确定性模拟基线 — 2026-12-02 ✅ 门通过
- `mock-run --home=<e2e>/mock`：run_status=succeeded，v2 生命周期五任务全 succeeded，PatchSet 门审批前 ready:false → 审批后 ready:true，execution_contract sha256 已钉住（evidence/p1-mock-run.txt）
- Outbox `workflow.run_requested` → done；事件序列完整（WorkItemCreated → … → ApprovalRecorded）；审计记录 work_item.create / workflow.start / patchset.create
- 结论：状态机、Outbox 语义、审批绑定基线符合预期，无台账条目

### P2 DSH 接线 fixture 验证 — 2026-12-02 ✅ 门通过（修复后重入三次）
- 最终验收输出：`DSH Web: three independent role sessions, read-only denials, attempt-only write and PatchSet review passed.`（Fixture Run: run_f785e4fcb8994be2b5d02fdf4e7117d5，evidence/p2-dsh-fixture.txt）
- 验收覆盖：4 步 advance 全部 isError=false；任务状态 [succeeded×4, pending]；3 个独立角色会话证据（contract_sha256 / preset / tool_policy / observed_model=deepseek-flash / usage>0）；read-only 角色写拒绝；implementation 仅在尝试工作区写入；PatchSet 与运行绑定一致
- 过程发现并修复：BUG-001（mktemp）、BUG-002（loong64 原生件×2）、CODE-001（provider 枚举）、REQ-003（观测采集）、CODE-002（engines 下限）
- `npm test` 全程保持 76/76；钉住契约文件（releases/*/）零改动，release digest 未变

### P3 独立控制台 + 真实库空跑 — 2026-12-02 ✅ 门通过（截图待用户补看）
- 演练 WorkItem 创建：`wi_50a6a46868cd4f6ebaadd1d13a981ee5`（kind=bug，[E2E] 前缀，dedupe_key=e2e:synthetic-fperm-20261202，描述限定仅新增一个 .ll 测试）
- Run 启动：`run_c19d24823644426ea0e1ff6a8e8d3d1b`，llvm.issue-fix@3，执行契约 digest `dda238f7…` 钉住，6 任务按 triage→implement→verify→review→publish_mr→maintainer 依赖排列
- Outbox：`workflow.run_requested` pending → `POST /api/outbox/drain` → done，Run dispatch_status=ready，事件 `WorkflowRunReadyForExecution` 落账（evidence/p3-outbox-drain.json）
- **安全属性验证**：`POST /api/runs/:id/advance` 返回 `requires_dsh`，全部任务 attempt_count=0（HTTP 不认领、不执行 agent）（evidence/p3-advance-requires-dsh.json）
- 事件链：WorkItemCreated → WorkflowRunStarted → OutboxDelivered → WorkflowRunReadyForExecution；审计：work_item.create、workflow.start（evidence/p3-events-audit.txt）
- 待用户动作：控制台 `http://127.0.0.1:8787` 目视工单详情/Run 视图/Outbox 视图（服务保持运行中）

### P4 DSH 嵌入式真实执行 — 2026-12-02 宿主就绪
- 按操作者决策：废弃临时 5870 端口方案，**全局替换 dsh**：`npm install -g --prefix ~/.local --allow-scripts=@deepseek-ai/dsh-subprocess-local,koffi,node-pty,protobufjs @deepseek-ai/dsh@0.2.2-rc.5`，随后补齐 loong64（require_builtin.node → build/napi/napi-v9-linux-loong64-gnu/；node-addon-system-linux-loong64 平台包），加载验证 `requireBuiltin ok`、flock 模块加载 OK（R-002 处置）
- 日常宿主以原命令重启（10.40.61.241:5869），进程环境确认：LAEP_HOME=e2e home、LAEP_LLVM_CHECKOUT、AGENT_WRITES=1、LOCAL_VERIFICATION=1、LIT_TARGET；**无 LAEP_ENABLE_HTTP_EXECUTION**（HTTP 执行保持默认关闭 ✓）
- 插件控制面在线：`/laep/api/command-center` 返回 e2e 数据（work_items:1, runs:1）；日常库 `~/tangyan/laep` 核对为空库、无实质写入
- 备注：rc.5 web 为双进程（primary/worker），首次重启曾出现启动竞态横幅（EADDRINUSE 后自愈/干净重启后消失）；旧实例短暂读过默认 home 但无实质变更，已记录
- 启动前提示词审查（操作者要求）：triage 实际提示词已渲染并存证 evidence/p4-triage-prompt.txt；promptSource.version=dda238f7… 与 Run 钉住契约一致；随发契约 preset=laep-issue-fix-v3-triage / 只读工具白名单 / triage 输出 schema / 55 分钟超时
- 下一步：操作者在 5869 会话中逐步调用 `laep_run_next_task`（run_id=run_c19d24823644426ea0e1ff6a8e8d3d1b），首个任务 triage

### P4 DSH 真实执行 — 2026-12-02 下午：宿主版本回退/恢复与 BUG-003 根因闭合
- 操作者指令回退 rc.1（重装 + 插件重编译 76/76），实机复测撞 maxDepth 缺口（BUG-004，R-002 应验）；决策采用方案 A：将验证通过的 npx rc.5 组合**持久化**为全局安装（bin shim/lib/bin.js 对齐，`dsh --version`=0.2.2-rc.5），engines 回 `>=0.2.2-rc.5`
- 宿主守护机制查明：systemd 用户服务 `dsh.service`（Restart=always）；e2e 变量经 drop-in `~/.config/systemd/user/dsh.service.d/e2e-override.conf` 注入（EnvironmentFile=e2e 捕获 + LAEP_HOME/LAEP_LLVM_CHECKOUT/LAEP_LIT_TARGET + HTTP 执行显式关闭）；验证期后需删除 drop-in 并重启
- BUG-003 根因实机定位（临时插桩 [laep-debug]，已移除）：请求侧完全正确（spawn caps 全真、binding、agentPreset），obs 处理器四路读取均正确；抛错者为 **v2 策略模块的守卫**——executor 把 v3 会话绑进 v2 active Map（BUG-003 修正：版本错位，与 profile/rc.5 无关；早期假设作废）
- BUG-005：P2 fixture 验证的是 v2 流程，从未覆盖 v3——fixture 通过不能证明 v3 链路健康
- FIX-003：executor 按钉住契约版本选策略模块 + 回归测试；诊断轮 run_20eb0712（钉诊断版 digest，仅诊断用）；恢复钉住契约后 retry 产生 run_11d6b3b9
- 驱动通道备注：`laep_run_next_task` 的 run_id 为必填参数（多 queued run 场景必须显式传），一次性任务 prompt 需带 `{"run_id": ...}`

### P4-triage ✅ 门通过（FIX-003 后真实链路）- run_11d6b3b908924eada129f596bcce345d（钉 dda238f7…）：**triage succeeded，1 次尝试**，会话 `laep-68da86fe-32e2-489b-ba89-0c61a0b9845c`
- 会话证据：header + `agent-preset/selected` 均为 laep-issue-fix-v3-triage，delegationDepth=1；工具调用仅 structured_output（只读白名单内）
- execution_evidence：contract_sha256=dda238f7…、preset/tool_policy=laep-issue-fix-v3-triage/read-only、promptSource.path=v3 release 目录、version=契约摘要；**REQ-003**：observed_model={glm-5.3-flash/llvm-ci, source=dsh_provider_response}，usage={in:12247, out:10775, source=dsh_session_projection}
- 结构化输出质量：范围判定正确（纯测试演练、无缺陷）、诚实标注 reproduction 为报告方供给、有序实施计划（配 checkout→对照邻近用例定约定→仅新增目标 .ll→lit 验证）、可执行验收检查；blockers 诚实记录 triage 阶段无源码树访问（按设计：triage 无 workspace，源码工具不注册）
- 证据：evidence/p4-triage-run_11d6b3b9-task-output.json、p4-triage-session-lae68da86fe-events.jsonl、fix-003-executor-version-skew.diff、fix-003-regression-test.diff；npm test 77/77（含新增回归测试）
- 下一步：驱动 implementation（隔离工作区 + AGENT_WRITES=1 已就位）

### P4v4 真实链演练（llvm.issue-fix@4，实现自证流程，ADR-004）
- 流程变更（操作者决策）：实现阶段必须编译并跑过回归测试才可交付，独立 verification 阶段移除；新平台工具 `laep_build_test`（白名单 configure/build/lit/gate 四步、尝试工作区内执行、平台捕获机器证据、模型不可伪造退出码、写后失效 stale 判定）；`LAEP_ENABLE_AGENT_BUILDS=1` 显式启用
- v4 发布：definitions/llvm.issue-fix.v4.json + releases/llvm.issue-fix.v4/（manifest 摘要链，release digest `e2c3bbdf12674652…`）；宿主 drop-in 增加 AGENT_BUILDS 开关后重启加载；npm test 84/84（新增 7 个 v4 覆盖）
- 首次演练（wi_f0ea6cb1）发现演练提示词歧义：triage 把实现阶段 gate 要求当成自身前置条件报 needs_human——平台行为正确（agent 任务无人工确认通道，防人替 agent 背书），修正描述后重开（wi_b3fe3871，run_5df908fa）
- **triage succeeded**：1 次尝试，8 步实施计划 + 6 项验收检查
- **implementation succeeded（本演练核心验证点）**：1 次尝试（55 分钟预算内完成），`laep_build_test` 轨迹：configure → build(llc/not/count/FileCheck 真实编译 17:07–17:15) → lit×9 迭代（写→跑→按 lit 输出修 CHECK→再跑）→ **gate `ninja check-llvm-codegen-loongarch` exit 0**；build_gate 14 条平台证据 + environment_fingerprint；恰好一个新文件 e2e-synthetic-fperm-v4.ll（558 行，9 函数×3 RUN 配置 LA64D/LA64F/LA64S）；用量 in=4.82M/out=156K tokens（dsh_session_projection）；PatchSet `patch_aea36034` 与 gate check 同事务绑定
- **independent_review succeeded**：语义级评审（逐条 CHECK 对照 TableGen FSEL/SELECT_CC 规范模式），findings 5 条无阻塞：medium=工单要求的 bcnez 覆盖未在断言中出现（honest finding，实现注释有记录）、low=证据 provenance 说明、info×3（语义交叉验证通过/LA64D 冗余/上游 .prefalign 环境注记）；review=accepted
- PatchSet 质量门：`{reviewed:true, checks_passed:true, blocking_findings:0}`——v4 的 `patchsetGate` 对 implementation 任务 gate check 的判定生效；只差 maintainer 人工审批
- 演练工单迭代记录：wi_f0ea6cb1（取消，提示词歧义）→ wi_e7fc3624（取消，描述否定语义笔误）→ wi_b3fe387143（生效）；前者留档为 v4 提示词工程的观测数据
- 对比结论：v3 实现盲写 CHECK 无反馈（验证失败无法定位，首次 ninja 失败连输出尾部都不落盘）；v4 实现用真实 lit 闭环迭代 9 轮后 gate 全绿——流程改进达到预期
- 证据：evidence/p4v4-{impl-gate-passed,review-done,patchset-detail,build-gate-check}.json、p4v4-review-session-readable.txt；ADR-004
- 待办：publish_mr 需要 GitLab token（R-001，唯一待用户提供物）；三份快照与 .laep-attempt-TswzXp 构建目录随演练结束清理
