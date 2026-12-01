# llvm-la automation pipeline

> **设计文档（2026-11-25）**：职责/角色/流程的重构设计（design-v2 的继任：engine 收敛、stage 派生定于一尊、tick 代码化、角色 6→3、扩展点 E1–E6）已于 2026-11-25 迁移完成（5 步全绿）；
> 原设计稿 docs/design-v3.md 及后续笔记已移除，见 git 历史。
> 本文状态机为派生 stage（`stageOf`）视角；工具描述以 `pipeline/tools.js` 注册表为准。

设计来自 2026-11-23 的 grilling 共识 + 2026-11-24 的 GitLab 迁移，逐条对应：

| 共识条目                                                       | 实现                                                                                                                              |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Q1 只修 LoongArch bug（具体判断）                              | `tools.js` 代码门先行（issue 开放 + 无 open 上游 PR）+ `prompts/gate.md` 四条标准全过才受理                                       |
| Q2/Q15 定时轮询发现（6h）                                      | `llvm_pipeline_poll_issues`（`backend:loongarch` 标签 + `LoongArch in:title` 关键词，匿名 GitHub REST，去重后入 discovered 队列） |
| Q3(迁移后) 内部 GitLab 项目                                    | `ai-gitlab.loongnix.cn/sysdev-compiler-team/llvm-project`，MR = 审阅平台                                                          |
| Q4 专用 CI 账号，仅 push `ai/*`                                | `gitlab.js: pushBranch` 强制 `ai/` 前缀；GitLab 侧 main 设保护                                                                    |
| Q5/Q16 MR notes 驱动修订，15min 轮询（webhook 主路径秒级唤醒） | `llvm_pipeline_process_review`（tools.js step）                                                                                   |
| Q6 严格质量门                                                  | lit 子集 `check-llvm-codegen-loongarch` 全绿 + 新增回归测试 + 独立 AI 审查 approve                                                |
| Q7/Q20 上游材料半自动                                          | `upstream-package.js` 生成 commit message + PR 描述（**不含任何内部链接**）；人工提交 GitHub                                      |
| Q9 Triage 留痕                                                 | 判定理由存 state 与 `issues/N/log.md`                                                                                             |
| Q10 串行队列                                                   | `next_action` 同一时刻只放行一个 issue；每 issue 独立 worktree                                                                    |
| Q11 失败保留 + 上限                                            | 自动修复最多 2 轮；修订轮无实质 diff 即停并转 needs_human；分支永不删除                                                           |
| Q12 三渠道通知                                                 | 内部 MR（事实源）+ tick 回复 + `pipeline-state.json`                                                                              |
| Q13 测试子集                                                   | `litTarget` 默认 `check-llvm-codegen-loongarch`                                                                                   |
| Q14 软预算                                                     | `issueBudgetUsd`（占位：按轮数上限执行，金额统计待接 LLM 用量接口）                                                               |
| Q19 抢修检查                                                   | `process_review` 每次复查上游 GitHub issue 状态与他人 PR，命中即关 MR、标 superseded                                              |

## 架构（2026-11-24 迁移后）

```
GitHub llvm/llvm-project                 内部 GitLab sysdev-compiler-team/llvm-project
├─ issue 发现/查重/superseded 检查         ├─ ai/llvm-issue-N 分支（流水线唯一可推分支）
│  （匿名 REST，无需凭证）                 ├─ MR：审阅平台，15min 轮询 notes
├─ 本机 fetch 上游 main（30min 节流）      └─ main：流水线 force-push 转发（= 上游 main）
└─ 最终上游 PR：人工从内部提交
    （上游描述不带内部链接）
```

## 环境配置（一次性，转发模式——不使用 GitLab 镜像）

### 1. 创建 GitLab 项目（空项目即可）

1. 在 `ai-gitlab.loongnix.cn` 上创建项目 `sysdev-compiler-team/llvm-project`（**Empty project**，不要初始化 README）
2. **无需设置拉取镜像**：流水线机器自己从 GitHub fetch 上游 main（本地已有 `refs/pipeline/upstream-main` 缓存），然后 `--force` 推送到项目 main——GitLab main 始终等于上游 main
3. main 同步时机：每次 issue 轮询 tick（6h）+ 每次创建修复 worktree 前（内部 30min 节流）
4. **首次推送为全量 LLVM main（数 GB），走内网，需几分钟**；之后为增量，秒级
5. 分支保护（可选）：若保护 main，需允许 CI 账号 force push，否则同步会失败；不保护则提醒团队不要直接改 main

### 2. 创建 GitLab PAT（流水线用）

1. 头像 → **Preferences → Access Tokens → Add new token**
2. 建议用独立 CI 账号（如 `llvm-la-ci`），不用个人账号
3. **Scopes**: `api` + `write_repository`（读 MR/建 MR/推分支，最小集）
4. 过期时间按需（如 1 年），创建后立即复制

### 3. 部署 token 到流水线机器

```bash
umask 077
cat > ~/.llvm-pipeline-gitlab-token <<< 'glpat-xxxxxxxxxxxxxxxxxxxx'   # 二选一：
export GITLAB_TOKEN=glpat-xxxxxxxxxxxxxxxxxxxx                        # 或环境变量
```

### 4. 调度

两个 scheduled task（15min 推进 tick、6h issue 轮询 tick），投递到专用流水线会话。**推进 tick 的 prompt 只需一句话（design-v3 §6）：`调用 llvm_pipeline_tick，汇报返回 JSON 里的 action 与结果摘要。不要做其他判断。`**——路由判断全部在 `pipeline/tick.js` 代码里；`llvm_pipeline_next_action` 保留为同一决策表的只读预览（preview 模式，不再顺手 park）。配置缺失时 tick 返回 `configure_gitlab`，安静等待。

> 与镜像模式的差异：GitLab 服务器无需出网访问 GitHub；上游同步由本机驱动，依赖本机到 github.com 的连通性（有 30min 节流与 stale-baseline 容错）。

## 状态机

```
discovered → gating → working → checking → publishing → in_review ⇄ revising → in_review
               ↓skip    ↓失败(≤2轮，working 失败侧事实)     ↓无实质修改/手动关闭
            skipped     重试或 needs_human               needs_human
任意阶段 → superseded（上游已关/他人已修）；MR 合入 → merged 终态
publishing --[publishMode=observe]→ ready_observe --[模式切回 auto]→ publishing
skipped/needs_human --[上游新评论,一次性]→ discovered（retriage_queued, L7）
```

## 可靠性机制（2026-11-25，学自 dsh-superagent 原型与 jwangkun fork，原对照笔记 superagent-lessons.md 在 git 历史）

| 机制                       | 实现                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 状态锁（L2）               | `pipeline.lock`（O_EXCL + pid + 陈旧接管）；工具执行与 UI 写操作串行，两个 tick 会话不再竞态；`next_action` 见锁即返回 `busy`                                                                                                                                                                                                                                                                                                                                                                    |
| 暂停开关（L4）             | config `paused` 键（面板按钮）：tick 空转、记录照常；`next_action` 返回 `paused`                                                                                                                                                                                                                                                                                                                                                                                                                 |
| effects 退避（L3）         | 行带 `due_at`；真实失败退避 5→15→45min（3 次死亡）；瞬态错误（408/429/5xx/连接类）推迟不计次；死信可从面板一键重置                                                                                                                                                                                                                                                                                                                                                                               |
| 发布模式（L5）             | `publishMode: auto/observe/off`——observe 生成材料+本地 commit 但不推远端，停在 `ready_observe`；新规则上线先 observe 跑几天                                                                                                                                                                                                                                                                                                                                                                      |
| worker 禁推硬约束（L6）    | worktree 的 `remote.origin.pushurl` 指向无效值（per-worktree config）；流水线自身推送走显式 URL 不受影响                                                                                                                                                                                                                                                                                                                                                                                         |
| 上游活动重评估（L7）       | skipped/needs_human 的 issue 拉新评论；skipped 允许一次重分诊（retriage_count ≤ 1），needs_human 评论并入救援材料；superseded 工单若上游 issue 重新变为 open，下轮 poll 自动重新受理（`retriage_queued` 事件，merged 不重开，2026-11-27）                                                                                                                                                                                                                                                        |
| MR notes 防自触发（L1）    | CI 账号（`ciBotLogin`）自己的 MR 评论永远不驱动修订轮（fork 教训：agent 不能被自己的输出唤醒）                                                                                                                                                                                                                                                                                                                                                                                                   |
| 健康条目（L8）             | `health.json`：github_api / gitlab_api / main_sync / mail / effects_drain；3 连败才上报、成功即清零；面板系统问题区每行带动作                                                                                                                                                                                                                                                                                                                                                                    |
| 通知进队列（L9）           | 邮件走 effects 队列（notify kind），失败退避重试 + `.eml` 兑底；one-shot 防重发语义不变                                                                                                                                                                                                                                                                                                                                                                                                          |
| 中断恢复注记（L10）        | 活跃 stage 最后事件是 `*_started` 且超过阈值（默认 30min）→ 下次代理 prompt 注入 RECOVERY 说明（先查 worktree/git/会话归档再决定重做）；中断的**救援轮**（crash after rescue_started）由 planNext 路回 `resume_issue`（救援备注从事件恢复，不再被降级成 fix 轮，2026-11-27）                                                                                                                                                                                                                     |
| schema 版本（L12）         | `pipeline-state.json` 带 `schema_version`；新版拒绝打开更新的文件                                                                                                                                                                                                                                                                                                                                                                                                                                |
| 测试（L11）                | `npm test`（node:test，158 例）：stage 逐行表 / planner 决策表（state/config/effects/lock 可注入）/ effects 队列行为 / notes 过滤 / tick 驱动规则 / 对话轨迹采集与渲染 / 重试轮 git 行为 / last_fix 链路 / 救援路由                                                                                                                                                                                                                                                                              |
| 对话轨迹（design-v4 C1）   | 角色子会话自定 id（`llvm-issue-<N>-<role>-r<n>-<salt>`）并在 `session/event` 侧实时采集 → `issues/N/sessions/<id>.jsonl`；归档 md 内附「思考 + 工具调用」时间线，面板可读                                                                                                                                                                                                                                                                                                                        |
| 通知一次性守卫（队列级）   | notify 行按 (issue, 通知类型) 记住已投递；不依赖 state 里的 `notified` 标记（会被第二个写者覆盖而丢失）                                                                                                                                                                                                                                                                                                                                                                                          |
| 家务不占业务步（tick）     | tick 排空**仅通知**的 effects 后**继续**走业务步；排空 push/MR 等真实工作才结束本 tick（机械排空不占用业务步）；全部处于退避期（due_at 未到）的行不触发 drain、不占步（2026-11-27 修复：一个退避行曾能白吃 2–3 拍）                                                                                                                                                                                                                                                                              |
| 流程缺陷修复（2026-11-27） | 六项审计修复：① 面板救援按钮改用派生 stage（原 `rec.stage` 恒 undefined，Q20-A 闭环全断）② last_fix 形状改为 `{worker, review, commit_message}`（上游材料包/修订上下文曾拿到空数据）③ 失败轮重试前先归档 diff 再清工作树（原第 2 轮必死在脏树检查上）④ 修订推送走写前队列（原直呼 pushBranch，违反硬规则 5）⑤ publish 零 diff 停车 needs_human、已提交则续推（原「nothing to commit」永久卡死串行队列）⑥ inbox 卡片两段式提交（原 rename 在 tx 内、crash 丢卡）＋ state 损坏文件隔离而非静默清零 |

## 已知边界

- **workflow 引擎已绕开**（2026-11-24）：宿主 workflow 引擎在本 DSH 构建中损坏（任意脚本报 "Node.js is not compiled with TypeScript support"，最小脚本实测复现），角色代理改走 `subagents` seam（`provider.start()`，与 subagent 工具同一机制，实测可用）；旧工具 `llvm_issue_prepare_patch` 已废弃（注册保留，调用即报错提示）
- 接受的亚秒窗口：process_review 取 MR notes 与写 `last_review_check` 之间（几十 ms）新到的评论，本轮 poll 与 webhook（`at <= since`）都看不见；有后续评论即自愈。根治需要按 note id 记账，代价大于风险，暂不做
- 构建：每 issue 专属 build 目录（`~/tangyan/llvm-pipeline/builds/issue-N`，Release+assertions+仅 LoongArch target）；本机未装 ccache，实测全量构建约 10 分钟（64 核 -j32）；建议 `apt install ccache` 后在 cmake 命令加 `-DCMAKE_C_COMPILER_LAUNCHER=ccache -DCMAKE_CXX_COMPILER_LAUNCHER=ccache`
- 两个 tick 分属两个 new_once 会话：并发写竞态已由状态锁根治（2026-11-25，L2）
- 预算金额未接 LLM 用量统计，仅轮数上限生效
- 转发模式下上游同步依赖本机到 github.com 的连通性；fetch 失败时用 stale 基线容错，GitLab main 推送失败不阻塞 issue 轮询（publish 阶段会给出明确报错）
- workflow 引擎曾在本会话报 `Node.js is not compiled with TypeScript support`（workflow 工具路径），插件走宿主内置 workflowEngine，首次真实运行时需观察
