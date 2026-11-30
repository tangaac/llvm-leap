# AGENTS.md — AI 协作者硬规则

学自 DS-Bot `AGENTS.md`（原借鉴笔记 docs/dsbot-lessons.md 已移除，见 git 历史）。这些是**必须**条款：AI agent（人亦同）改动本仓库前先读，评审照此核对。

## 硬规则

1. **不打补丁 DSH**。只用缝：`slots`、`defineTool`、`subagents`、`client-ui-primitives`、`--dsw-alias-*`。遇到 DSH 缺失/损坏的能力：在 commit message 里记录（限制/做法/代价/清理计划，原让步总账 docs/dsh-concessions.md 在 git 历史），绝不 monkey-patch 宿主。
2. **上游 GitHub 只读**。机器永不向上游发评论、关 issue、开 PR；上游写动作只能由人做。
3. **无秘密**。token/secret 走 env 或 `~/.llvm-pipeline-*-token/secret`（0600）；不进仓库、不进日志、不进邮件/IM 正文、不进会话档案。
4. **状态只经 engine 写**。`pipeline-state.json` 的写路径只有 `pipeline/engine.js` 事务（`withTx` / `applyCommand`）；tools/ui/planner 不直接 `saveState`。stage 永远是派生值（`stageOf`），写 stage 字段是 bug。
5. **远程副作用必须走写前队列**（`effects.js`），handler 幂等；通知类走一次性守卫，同一条绝不发两遍。
6. **测试隔离**：`LLVM_PIPELINE_HOME` 指向 `mkdtemp` 临时目录；绝不指向真实 `~/.llvm-pipeline`、真实主检出或真实 DSH home。跑 `npm test`（node --test tests/*.spec.js）全绿才算完成。
7. **界面改动要实际看过**：截图贴进评审；`node --check client.js`。
8. **client.js 目前手写**（无构建管线）：保持既有风格（tab 缩进、`h()`、`T.*` token）；构建化是待办不是现状。
9. **提示词是代码**：`pipeline/prompts/*.md` 改动跑 `tests/modes.spec.js`/`tests/digest.spec.js`（措辞断言）；占位符改名要同步 agents.js 调用点。
10. **设计决定随 commit 留痕**：重大行为变更在 commit message 写明为什么 / 不做什么 / 代价（原五段设计模板随 docs/ 移除，样例 docs/webhook-design.md 在 git 历史）。
11. **借鉴有出处**：从外部项目搬的做法在注释/commit message 标注来源（如 `学自 DS-Bot §x.x`，原笔记在 git 历史），便于回溯语境与代价。
