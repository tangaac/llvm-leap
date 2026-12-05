# LoongArch LLVM OpenHands 工作流模板

当前版本实现了五个可单独调用的 OpenHands Agent。收集、GitLab 发布、CI 调度和两轮循环目前在配置中描述，留给编排器接入。

~~~text
run.py          配置预览和单阶段 Agent 入口
agent.py        OpenHands 会话、工具和结构化结果
workflow.yaml   Issue 来源、目标、模型、阶段和两轮规则
prompts/        分诊、复现、开发、独立评审、修订提示词
skills/         LLVM 复现和 LoongArch 代码评审 Skill
~~~

## 流程

~~~text
上游 Issue / 内部 GitLab Issue
  → 收集 → 分诊 → 复现（按需准备用例 → 跑内部基线 → 判读）
  → 开发 → 在候选提交复跑同一用例 → Draft PR
  → GitLab CI → 独立评审 → 按需修订并复验，最多两轮 → 人工交接
~~~

| 边界 | 交接信息 |
| --- | --- |
| 收集 → 分诊 | Issue 来源与链接、项目、工单正文 |
| 分诊 → 复现 | `decision`、`component`、`notes`。`decision: reproduce` 时继续 |
| 复现 → 开发和验证 | 测过的基线 SHA、用例文件、测试方式和实际与预期行为 |
| 验证 → 评审 | 候选提交 SHA、定向测试结果，所需的真机 CI job 及结果 |
| 评审 → 修订 | 已评审 SHA、结论、可操作问题和文件位置 |
| 修订 → 人工 | Draft PR 链接、当前 SHA、最后评审 SHA、验证结果和待处理项 |

每次 Agent 调用使用新会话，按当前步骤从 prompts/ 和 skills/ 读取提示词与 Skill。开发和修订可以在传入的 LLVM 工作区内编辑源文件与测试。独立评审读取提交对应的 diff 和验证证据，返回带 reviewed_sha 的结论。开发和修订返回修改的文件路径，留给编排器验证并提交。

### 分诊

线索足以设计定向验证时返回 `reproduce`，由复现阶段准备用例并在内部基线上确认。关键线索不足或需要维护者判断时返回 `handoff`。明确超出范围时返回 `skip`。`notes` 记录支持判断的事实，以及下一步检查或缺少的具体信息。真机验证按复现方式和实际改动由验证配置决定。

### 复现与验证

reproduce 是同一个 Agent 步骤，支持两种调用模式。

1. Issue 缺少可用复现时，以 mode=prepare 和 Issue 内容调用。Agent 返回用例、命令建议、预期行为和故障特征。已有可用用例时，直接交给 Runner。
2. Runner 在内部基线提交上执行用例并记录实际结果。以 mode=assess 调用同一个 Agent，输入包含用例和 baseline 结果。省略 mode 时按 assess 处理。结果为 reproduced 时才进入开发。
3. Runner 保存同一个复现用例。verify 阶段在候选提交上复跑它，生成对比证据。

Runner 使用工作流配置中的可信回归命令和复现输入。Agent 提供的 argv_hint 用于准备或复核命令。

### 任务分支与用例文件

目标分支由每条任务提供。record-case 可从 `--target-branch` 写入目标分支，也可用运行环境的 `LLVM_TARGET_BRANCH` 初始化任务记录。Issue 中报告的 LLVM 版本保留为诊断信息。复现可以只记录基线提交，创建 Draft PR 时从任务读取目标分支。

~~~sh
uv run run.py record-case --task work/issue-42/task.json \
  --case-file /path/to/repro.ll --check llc-filecheck --arg=-mtriple=loongarch64
~~~

将 `--case-file` 换成 `--prepared /path/to/prepare-result.json` 可保存 Agent 准备的用例。该命令在任务目录中保存实际文件，写入相对 `case_path`、`case_id`、检查方式和参数。实际测过的基线提交可用 `--baseline-sha` 记录。用例、检查条件或目标分支变动时，旧的基线 SHA 会从记录中清除。

判读基线时，`run.py agent reproduce` 可通过 `--task` 读取这份记录。传入的 `baseline` 结果应包含相同的 `case_id` 和 `baseline_sha`。候选验证也从同一记录取文件、检查方式和参数。两个步骤分属不同 Runner 时，将复现文件和 `task.json` 一起交接。

流程内部使用 PR 命名。接入 GitLab 时，发布端用 GitLab 原生 merge_requests 接口创建或更新 Draft PR。真实 Runner、ABI 和 sysroot 由团队已有的 GitLab CI job 配置，workflow.yaml 记录哪些 job 需要等待。

## M1 编排（人工触发）

orchestrator 按线性顺序走：分诊 → 复现（prepare → 基线 → 判读）→ 开发 → 提交 → 验证 → Draft PR → 交接。每步结果落 `work/<task>/steps/`，状态在 `task.json`，中断后重跑同一命令即从断点续走。评审循环（review-pr/revise）暂不进 walker，仍用 `run.py agent` 手动执行。

~~~sh
uv run run.py init-task --task work/issue-42/task.json \
  --issue-file issue.json --target-branch release/19
uv run run.py run --task work/issue-42/task.json \
  --workspace /path/to/llvm-checkout --stop-after reproduce
~~~

影子验证阶段用 `--stop-after reproduce`，只跑分诊与复现；`--dry-run` 只打印计划不执行。workspace 优先级：`--workspace` > `task.json` 的 `workspace` > `workflow.yaml` 的 `target.checkout`。

Runner 的可信回归命令在 `workflow.yaml` 的 `runner.checks` 配置（名称 → command）：列表形式是 argv 前缀，Runner 追加任务 args 和用例路径；字符串形式是 shell 模板，`{case}`/`{args}` 被替换。基线和候选复用同一条命令，结果不可由 Agent 编造。

Draft PR 发布需要：`target.gitlab_api_url` 或 `GITLAB_API_URL`、`target.gitlab_project` 或 `GITLAB_PROJECT`、以及 `target.publish_token_env`（默认 `GITLAB_PR_WRITE_TOKEN`）指向的令牌。发布只推 `ai/*` 分支（代码内强制），`reuse_existing_pr` 开启时修订轮更新同一 MR。编辑步的 `protected_paths` 拒绝写入 CI 配置等保护路径（如 `.gitlab-ci*`、`.github/**`）。

护栏：每次会话带 `max_budget_per_run`（`models.profiles.*.budget_usd`，步骤可用 `budget_usd` 覆盖）、`max_iteration_per_run`（步骤 `max_iterations`）与 SDK 卡死检测（默认开启）。轨迹持久化在 `work/<task>/conversations/`（`delete_on_close=False`），`task.json` 的 steps 记录 `conversation_id` 与 `cost_usd` 供审计。本机运行 Agent 步骤需要设置 `LD_PRELOAD`：loongarch 轮子索引的 Pillow 包损坏（引用 ZSTD/WebP/lzma/jbig 等符号但 NEEDED 被剥），用预加载补齐，参考 `llvm-workflow-trial/env.sh`；换修好的 Pillow 轮子后可删。

## R2 派发外壳

`dispatcher.py` 每轮：扫 `AI-todo` issue → 闸门（AI-doing 在位硬拒；task.json 已存在且终态则跳过，非终态续跑）→ 起流水线 → 按结果转标签并评论；扫 `AI-review` 的 `ai/*` MR → exact-head 去重后跑只读评审 → 贴 MR 评论。单飞 `flock`；串行一次一个任务。

~~~sh
uv run --python 3.14 run.py describe          # 检查配置
python3 dispatcher.py --dry-run               # 只扫描打印，零写操作
~~

标签语义（workflow.yaml `labels:` 可改）：`AI-todo → AI-doing → AI-review | AI-failed | AI-skipped | AI-handoff`（handoff = 机器转人工）。MR 标题前缀 `title_prefix: "[AI] "` 可配；去掉 `Draft:` 前缀意味着 GitLab 不再阻止误合并，人工复核是唯一闸门。

systemd 安装（每 5 分钟一轮）：

~~~sh
cp systemd/loongarch-workflow-dispatch.* ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now loongarch-workflow-dispatch.timer
~~~

凭据：发布/评审用 `target.publish_token_env` 指向的环境变量（仓库 `.env` 已 gitignore）；LLM/端点同前。

## 预留的接入配置

- 内网 LLVM checkout、任务的目标分支来源和 GitLab 项目
- 运行环境注入的 Issue 读取、模型及 PR 发布凭据
- 基线与候选共用的定向回归命令
- Draft PR 的 CI job 与 LoongArch 真机 job 名称

## 命令入口

describe 读取 YAML 并打印步骤。

~~~sh
uv run run.py describe
~~~

agent 接受一个步骤名、已准备好的本地工作区和 JSON 证据文件，并在标准输出返回结构化 JSON。配置中的模型环境变量供 SDK 使用。

其它入口：`init-task` 从 issue JSON 建任务记录；`record-case` 保存复现用例（见上文）；`run` 按 workflow.yaml 走流水线（见 M1 编排）。

~~~sh
uv run --with 'openhands-sdk==1.66.0' --with 'openhands-tools==1.66.0' \
  run.py agent review-pr --workspace /path/to/worktree --input /path/to/evidence.json
~~~

评审输入包含 candidate_sha、diff 和 verification。verification 的 candidate_sha 须与外层一致，status 取 passed、failed 或 incomplete。可以在同一份输入中提供任务单、目标 ABI 和对应的 CI 证据。
