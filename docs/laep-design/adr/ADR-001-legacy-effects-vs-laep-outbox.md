# ADR-001: legacy effects 队列与 LAEP Outbox 不合并——两条投递路径各管各的

- 状态：Accepted
- 日期：2026-11-30
- 决策人：架构评审 2026-11-30（候选 #5，Speculative → 记录为决策，避免未来评审重复提议）
- 相关文档：GLOSSARY.md（Outbox / 旧流水线适配 词条）、docs/laep-design/architecture/01-overall、pipeline/effects.js、platform/application/outbox.js

## 背景

仓库里存在两条"写前队列/异步投递"机制，形状相似（都是先把副作用登记进状态、事务提交后再执行、handler 幂等）：

1. **legacy effects 队列**（`pipeline/effects.js`，~180 行）：旧流水线专属。为 `pipeline/engine.js` 的单写者事务服务，副作用围绕 GitHub/GitLab 远端写动作（AGENTS.md 硬规则 2/5 的执行点：上游只读由它保证，通知类一次性守卫由它保证）。
2. **LAEP Outbox**（`platform/application/outbox.js`）：新平台层。消费 `store.transaction` 内 `enqueue()` 的领域事件（如 `workflow.run_requested`），handler 幂等，策略住在组合根（platform/runtime.js）。

2026-11-30 架构评审产生的自然疑问：两条队列形状几乎一样，是否应合并为一个"统一投递模块"？

## 约束与驱动因素

- 可靠性：legacy effects 的幂等/一次性守卫语义与旧流水线 stage 机绑定（哪些 effect 已发过、何时允许重发），抽出来共享会把这些不变量暴露给第二个写方。
- 安全：AGENTS.md 硬规则 5 要求远程副作用必须走写前队列且 handler 幂等；effects.js 是该规则在 legacy 侧的唯一执行点。合并后 Outbox handler 将能触达远程写动作，等于把"上游只读"护栏从一个模块扩大到所有 handler——攻击面变大。
- 成本：effects.js 的调用点全部在 pipeline/engine.js 事务路径内，迁移要同时动旧流水线核心（当前不在活跃变更区）。
- 可维护性：两边的"状态只经 engine/store 事务写"实现不同（engine.js withTx vs store.transaction），合并需要先统一事务层，那是另一个大工程。
- 与 DSH/LLVM/GitLab 的兼容性：无直接影响。

## 候选方案

### 方案 A：合并为统一投递模块

把 effects 语义搬进 OutboxWorker（或反过来），全仓一个队列。
优点：删除一套机制，概念减少；新平台可直接复用 legacy 的 GitHub/GitLab 投递 handler。
缺点：Outbox handler 获得远程写能力（安全面扩大）；旧流水线核心被迫返工（不在活跃区，YAGNI）；两套幂等语义（stage 机绑定 vs 领域事件绑定）硬捏在一起，接口变成最大公约数的浅接口。

### 方案 B：两条队列并存，各管各的（本 ADR）

legacy 副作用只走 effects.js；LAEP 领域事件只走 Outbox。 Outbox 是幸存者：新代码一律 enqueue 进 store，不再给 effects 增加任何新 effect 类型。
优点：安全护栏边界清晰（远程写只在 legacy effects，且上游只读规则不变）；互不阻塞对方的演化；代价接近零。
缺点：两套形状相似的机制并存，新人需读本 ADR 才知道为什么不合并。

## 决策

选方案 B。**Outbox 是幸存者**：平台层（platform/）的所有异步投递只走 Outbox；effects.js 仅服务旧流水线（pipeline/），冻结——只修 bug，不加能力。未来若旧流水线退役，effects.js 随之删除，不迁移。

**不再重提"统一投递模块"**，除非同时满足：旧流水线进入活跃改造、且事务层已统一。届时本 ADR 由新 ADR Supersede。

## 后果

正面：安全边界（远程写能力）不扩大；评审有了可引用的"为什么不合并"出处；两队列各自保持深接口。
负面：仓库长期存在两条相似队列（认知成本，由本 ADR 承担）；Outbox handler 永远不得触达 GitHub/GitLab 远端写（若未来 LAEP 需要远端副作用，须新开 ADR 走 effects 同级护栏，不是顺手加 handler）。
迁移成本：无（纯决策记录，代码零改动）。
需要新增的测试：无。现有 guard（Outbox handler 仅 dispatch-ready 标记）已在组合根注释中声明。

## 验证方式

- CI 既有测试全绿即证明决策未破坏现状（本次改动零代码）。
- 评审时用本 ADR 拦截重复提议；grep Outbox handler 中不得出现 gitlab-integration/github 调用作为守卫检查（人工评审项）。
