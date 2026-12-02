# ADR-004  实现角色自带构建/测试质量门（Verified Implementation）

**状态**　已实施（`llvm.issue-fix@4`；2026-12-02 E2E 实机演练暴露流程缺陷后由操作者决策）

## 背景

v3 流程把「构建 + 回归测试」放在独立的 verification 阶段，由 runner 侧固定管线（`llvm-verifier.js`：cmake + ninja + lit）执行，不在任何 agent 手里。2026-12-02 的实机演练（run_11d6b3b9，合成演练工单 wi_50a6a46868）暴露了三个结构性问题：

1. **实现交付未经编译验证**：implementation 角色只有源码读写工具，交付的是「未经编译的 CHECK 推导」；实现会话自己在 blockers 里承认无法运行 `update_llc_test_checks.py`。
2. **失败反馈盲区**：verification 失败后 agent 拿不到任何构建输出，只能盲目重写；首次 ninja 失败（exit 1）连诊断所需的输出尾部都没有持久化（证据只有退出码 + 输出摘要），人也无法定位。
3. **双倍构建成本与阶段割裂**：验证与实现分离，同一 PatchSet 的构建在不同临时目录重复发生，且「能编译运行、通过回归」本应是实现的完成定义（definition of done），而不是后续阶段的发现。

操作者决策（2026-12-02）：实现阶段就应当编译测试，交付物 = 能编译、能通过回归测试的补丁；随后进入 independent review；独立 verification 阶段移除（操作者确认）。

## 决策

**实现角色 = 平台受限构建工具自证；gate 证据平台捕获，绑定不可变 PatchSet。**

1. **新工具 `laep_build_test`**（v4 `dsh-tools.js`）：仅接受四个白名单步骤——`configure`（cmake 固定参数：Release + assertions + LoongArch-only）、`build`（`ninja llc not count FileCheck`）、`lit`（`build/bin/llvm-lit -sv`，可选单个 `llvm/test/**` 路径）、`gate`（`ninja <LAEP_LIT_TARGET>` 全量套件）。命令在本次尝试的临时隔离工作区内执行（`git worktree add --detach`，用后即焚），无网络语义，超时上限 6/20/15/45 分钟，输出尾部脱敏（复用 `redactSessionText`）并记录 `output_sha256`。模型无法伪造退出码——证据由平台代码捕获。
2. **写后失效（stale gate）**：尝试级证据存储维护源码写入计数器；gate 条目记录起止写序号，两者不一致或与当前计数不一致即视为过期。执行器对声明 `completed` 的实现输出强制校验：无 gate / 过期 gate / 失败 gate 一律判 `failed`（消耗重试）。
3. **同一事务绑定 PatchSet**：`WorkflowRunner` 在实现成功后捕获快照（`refs/laep/patchsets/<run>-<lease>`），并在同一 `store.transaction` 内把 gate 证据作为 `build_and_lit` 质量检查写入（`finishTask` 断言：v4 实现成功必须携带 `passed` 检查、`head_commit_sha` 与快照一致）。AGENTS 规范 3「验证证据绑定同一不可变 PatchSet」由此满足。
4. **独立 verification 阶段移除**：v4 任务链 triage → implement（含构建测试）→ review → publish_mr → maintainer。评审的 `verification` 输入改从实现依赖的平台捕获 gate check 解析；`patchsetGate` 的校验判定（`isVerifiedRunCheck`）按运行版本接受 implementation 任务的检查（v2/v3 语义不变）。
5. **显式启用开关**：`LAEP_ENABLE_AGENT_BUILDS=1` 才允许构建执行（未设置时实现任务停在待人工，不启动 agent）；与 `LAEP_ENABLE_AGENT_WRITES` 并列，符合「Agent 的代码写入须显式启用并限定隔离工作区」的规范要求。构建/测试进程环境最小化（`PATH/LC_ALL/TMPDIR`），`TMPDIR` 固定在尝试工作区内。
6. **双层防线**：executor 层强制 gate 校验之外，runner 层对 v4 实现成功输出再做一次 gate 存在性检查（防 mock 或未来 harness 绕过适配器），service 层事务断言为最终防线。
7. **执行契约照常按版本发布**：v4 定义与 release 资产经 manifest 摘要链发布（`definitions/llvm.issue-fix.v4.json` + `releases/llvm.issue-fix.v4/`），v2/v3 契约不动，已存在 Run 按创建时契约继续运行。

## 兼容与回退

- v2/v3 Run 不受影响：verifier 管线保留（供 v3 及人工重验使用），角色策略按钉住契约版本装配。
- 新工单默认走 v4（`latestVersion`）。回退：新 Run 显式指定 v3 即回到独立验证流程。
- 成本变化：每次实现尝试含真实构建（64 核 / LoongArch-only Release 约 15–25 分钟，55 分钟会话预算内）；后续可按 base commit 建立构建缓存（记录为后续项，暂不实施）。
- mock 控制台种子场景钉在 v3 语义（其演示数据含 verification 任务绑定）；后续项：补充 v4 形态种子场景。

## 验证

- 单元/集成：`npm test` 84/84，新增覆盖——v4 DAG 与角色工具表、attempt 存储 stale 判定、`laep_build_test` 白名单/路径逃逸/停用拒绝/伪造工具链证据捕获、executor gate 强制（缺 gate / 过期 gate / 停用构建）、runner→service 组合（gate check 同事务绑定 PatchSet、评审 `verification` 产物解析、无 gate 实现进入重试）。
- 实机：P4 真实链演练改用 v4 重跑（见 `docs/verification/e2e-full-flow-20261202.md` P4v4 节）。
