# GLOSSARY — 领域词汇表

架构评审（2026-11-30）起，LAEP 层用这些名字称呼领域对象与模块接缝；代码、提交信息、评审意见照此措辞，不再叫"某某 Handler / 某某服务"。

## 领域对象（platform/）

- **WorkItem（工作项）**：LLVM 工程工作的通用入口（bug / feature / patch 评审 / 性能 / 研究）。
- **Workflow Run（工作流运行）**：WorkItem 上按版本化 Workflow 展开的一次执行；版本不可变。
- **Task（任务）**：Run 内的最小执行单元；human checkpoint 由人完成，HTTP 通道不执行 Agent。
- **PatchSet（补丁集）**：不可变快照；Review / Quality Check / Approval 全部绑定其 diff SHA-256。
- **Knowledge Entry（知识条目）**：LLVM 工程经验；Agent 只能读 `approved` 状态。
- **Schedule / ScheduleRun（定时任务 / 其运行记录）**：PersistentScheduler 的调度对象与历史。
- **Outbox（待发事件表）**：store 事务内登记、事务后异步投递的领域事件队列。
- **自动化闸门（automation gate）**：`pipeline_poll` / `workflow` / `pipeline_advance` 的非手动调度受 `issue_scan_enabled` / `auto_fix_enabled` 控制；手动运行绕过闸门。实现只存在于组合根。
- **Ticket（Pipeline 工单）**：pipeline/ 状态里的 issue 会话单元，经 `pipeline/sync` 同步为 LAEP WorkItem。

## 模块与接缝

- **LAEP runtime（组合根）**：`platform/runtime.js` —— 唯一组装 `{store, registry, service, runner, scheduler, outbox}` 的地方；策略（HTTP 不执行 Agent、自动化闸门、outbox handler）也只住在这里。
- **传输适配器（transport adapter）**：`platform/web-api.js`（HTTP）与 `platform/dsh-tools.js`（DSH 工具）——只翻译调用形状，不组装对象图。
- **DSH 执行器适配**：`platform/runtime/dsh-executor.js` —— 把 DSH 工具 exec 上下文变成 WorkflowRunner 的 `runTask`。
- **Pipeline 适配（pipeline adapter）**：`pipeline/state.js` + `pipeline/ui-api.js`；仅组合根允许 import，application/domain 模块不沾。
- **Knowledge 模块**：`platform/application/knowledge.js` —— KnowledgeService：draft / approved / archived 生命周期、指纹去重、版本绑定编辑；接缝是 store（与 PlatformService 共享事务路径），不依赖 workflow 聚合。

## 测试词汇

- **界面即测试面**：PlatformService 的公开方法就是行为契约；测试尽量从接口进，不开后门读内部状态。
- **删除测试**：删掉一个模块后复杂度若只是**平移**，它本该存在；若是**集中**，说明它是浅模块。
