# LoongArch LLVM OpenHands 工作流模板

把 GitLab issue 变成待人工复核的 MR：分诊 → 复现 → 开发 → 验证 → 发布 → 独立评审（最多两轮）→ 人工交接。Agent 只做判断和改代码；跑测试、提交、推送、发 MR、改标签都由确定性代码完成。

## 代码地图

~~~text
run.py          CLI：describe / init-task / record-case / run / agent
agent.py        OpenHands 会话、工具、受保护路径、结构化结果与护栏
orchestrator.py 按 workflow.yaml 走流水线，状态落 task.json，可断点续跑
dispatcher.py   轮询派发：扫 issue 起流水线、扫 MR 跑只读评审、标签状态机
gitlab.py       GitLab REST 客户端（issue / MR / 评论）
publish.py      推 ai/* 分支并创建或更新 MR
vcs.py          git 操作，写入限定在 ai/* 分支
runner.py       可信回归执行器：基线与候选同一命令、同一用例
taskio.py       task.json 读写、用例记录与校验、.env 加载
workflow.yaml   目标、模型、标签、Runner 命令、流水线与步骤配置
prompts/        triage / reproduce / develop / review-pr / revise 提示词
skills/         llvm-reproduce、loongarch-review
systemd/        派发器 oneshot 单元与 5 分钟 timer
~~~

## 流程与实现状态

~~~text
GitLab issue（AI-todo）
  → 分诊 → 复现（prepare → 基线 → 判读）
  → 开发 → 提交 → 验证 → MR
  → 独立评审 ⇄ 修订（最多 2 轮）
  → 人工交接
~~~

issue 由派发器直接从 GitLab 读取。`workflow.yaml` 的 `pipeline.initial` 还声明了 `collect` 和 `verify-ci`，**代码未实现**：`collect` 没有对应步骤，`verify-ci` 的 `jobs` / `native_jobs` 不被任何代码读取，CI 结果不进入流水线，交接报告的 `pending` 固定是 `["GitLab CI"]`。`run.py describe` 会把这两个步骤打印出来。

| 步骤 | 执行者 | 状态 |
| --- | --- | --- |
| collect | 派发器读 issue | 声明为步骤，walker 未实现 |
| triage | Agent | 已实现 |
| reproduce | Agent（prepare / assess）+ Runner | 已实现 |
| develop | Agent（文件编辑 + TerminalTool）+ vcs 提交 | 已实现 |
| verify | Runner | 已实现；仓库 `runner.checks` 为空，需接入可信命令 |
| draft-pr | publish.py | 已实现 |
| verify-ci | — | 未实现，见上 |
| review-pr | Agent（只读） | 已实现：流水线内评审循环，另由派发器独立扫描 MR |
| revise | Agent + vcs 提交 | 已实现：评审结论为 `changes_requested` 时进入 |
| handoff | orchestrator | 已实现 |

### 步骤之间交接的信息

| 边界 | 交接信息 |
| --- | --- |
| issue → 分诊 | Issue 来源与链接、项目、正文 |
| 分诊 → 复现 | `decision`、`component`、`notes`。`decision: reproduce` 时继续 |
| 复现 → 开发 | 测过的基线 SHA、用例文件、检查方式与参数、实际与预期行为 |
| 开发 → 验证 | 候选提交 SHA、改动文件 |
| 验证 → 评审 | 候选 SHA、diff（起点为 `origin/<目标分支>`）、本地验证状态。**不含 CI job 结果** |
| 评审 → 修订 | 已评审 SHA、结论、可操作问题和文件位置 |
| 修订 → 人工 | MR 链接、候选 SHA、基线 SHA、验证状态、改动文件、评审轮次、成本合计、`pending` |

每次 Agent 调用使用新会话，按当前步骤从 `prompts/` 和 `skills/` 读取提示词与 Skill，结果经 finish 工具按 pydantic 模型校验后返回。开发和修订可以在传入的 LLVM 工作区内编辑源文件与测试，并返回修改的文件路径，由编排器提交。

### 分诊

线索足以设计定向验证时返回 `reproduce`，由复现阶段准备用例并在内部基线上确认。关键线索不足或需要维护者判断时返回 `handoff`。明确超出范围时返回 `skip`。`notes` 记录支持判断的事实，以及下一步检查或缺少的具体信息。

### 复现与验证

reproduce 是同一个 Agent 步骤，支持两种调用模式。

1. Issue 缺少可用复现时，以 `mode=prepare` 和 Issue 内容调用。Agent 返回用例、命令建议、预期行为和故障特征。已有可用用例时，直接交给 Runner。
2. Runner 在内部基线提交上执行用例并记录实际结果。以 `mode=assess` 调用同一个 Agent，输入包含用例和 baseline 结果；省略 mode 时按 assess 处理。结果为 `reproduced` 才进入开发。
3. Runner 保存同一个复现用例。verify 阶段在候选提交上复跑它，生成对比证据；状态不是 `passed` 时任务判为 `failed`。

Runner 的命令只来自 `workflow.yaml`（可信配置），Agent 不能编造。Agent 返回的 `argv_hint` 目前只是提示字段，Runner 不使用。

### 任务分支

目标分支由每条任务提供：`init-task --target-branch`、`record-case --target-branch`，或环境变量 `target.branch_env`（默认 `LLVM_TARGET_BRANCH`）。Issue 中报告的 LLVM 版本只保留为诊断信息。开发步从 `origin/<目标分支>` 建 `ai/<issue-slug>` 分支。

## 自动派发

`dispatcher.py` 每轮一次（oneshot），单飞 `flock` 锁在仓库 `.dispatch.lock`，上一轮未结束则本轮跳过：

1. 扫带 `AI-todo` 的 issue，按闸门决定起新流水线还是续跑；起流水线前打上 `AI-doing`（新建任务时同时摘掉 `AI-todo`）。
2. 流水线结束后按 `task.json` 的 status 改标签并评论。
3. 扫带 `AI-review` 的 MR，跑只读评审并贴评论。

| 闸门 | 动作 |
| --- | --- |
| issue 已带 `AI-doing` | 跳过 |
| `task.json` 不存在 | 建任务记录并起流水线 |
| `task.json` 存在且 status ∈ done / handoff / skip / failed | 跳过（终态不重启） |
| `task.json` 存在且非终态（含 `stopped`） | 续跑 |

| 流水线结果 | issue 标签 |
| --- | --- |
| done | `AI-review` |
| handoff | `AI-handoff`（机器转人工） |
| skip | `AI-skipped` |
| failed | `AI-failed` |
| 其他（未完成） | 保留 `AI-doing`，下轮续跑 |

标签名在 `workflow.yaml` 的 `labels:` 里配置。派发器侧的 MR 评审条件：

- MR 带 `AI-review` 标签、`source_branch` 以 `ai/` 开头、描述含 `loongarch-llvm-workflow-template`（只评本流水线创建的 MR）。**发布端不写 MR 标签**，标签需要人工或外部流程打上才会被扫到。
- `dispatch.review_dedup`（默认 `reviews.json`，在 work_root 下）记录已评审的 head SHA，head 变了才重评；流水线内的评审循环写同一个文件。
- 证据是 MR diff（超过 60000 字符截断）加验证状态。验证记录按分支从 work_root 里找任务的 verify 步，SHA 与 head 不一致就丢弃，并在评论里注明"未包含机器验证背书"。

任务目录根：`dispatch.work_root` 为空时相对当前目录，systemd 的 `WorkingDirectory` 是本仓库，所以任务落在仓库内 `work/`。systemd 下建议在配置里写绝对路径，或用 `--work-root`。

参数：`--config`、`--work-root`、`--dry-run`（只扫描打印，零写操作）、`--skip-review`。GitLab 不可达时 `gitlab.py` 单次请求、超时 60 秒、无重试，异常直接冒泡，本轮以失败退出，timer 下一轮再试。

systemd 安装（每 5 分钟一轮）：

~~~sh
cp systemd/loongarch-workflow-dispatch.* ~/.config/systemd/user/
systemctl --user daemon-reload && systemctl --user enable --now loongarch-workflow-dispatch.timer
~~~

## 手动入口

~~~sh
uv run run.py describe                      # 打印 workflow.yaml 的步骤分组
uv run run.py init-task --task work/issue-42/task.json \
  --issue-file issue.json --target-branch release/19
uv run run.py record-case --task work/issue-42/task.json \
  --case-file /path/to/repro.ll --check llc-filecheck --arg=-mtriple=loongarch64
uv run run.py run --task work/issue-42/task.json \
  --workspace /path/to/llvm-checkout --stop-after reproduce
uv run --with 'openhands-sdk==1.66.0' --with 'openhands-tools==1.66.0' \
  run.py agent review-pr --workspace /path/to/worktree --input /path/to/evidence.json
~~~

- 所有子命令支持 `--config`（默认 `workflow.yaml`；本地覆盖配置可放 `workflow.local.yaml`，已 gitignore）。
- `record-case`：把用例文件存进任务目录，写入相对 `case_path`、`case_id`、`check`、`args`。`--prepared` 改为保存 Agent 准备的用例。`--baseline-sha` 记录实际测过的基线提交（必须是完整 SHA）。用例内容、检查参数或目标分支变化时 `case_id` 变化，旧的 `baseline_sha` 从记录中清除。
- `run`：workspace 优先级 `--workspace` > `task.json` 的 `workspace` > `target.checkout`。`--stop-after`（triage / reproduce / develop / verify / draft-pr）用于影子验证，`--dry-run` 只打印各步状态。每步结果落 `work/<task>/steps/`，状态在 `task.json`；中断或 `--stop-after` 留下的非终态，重跑同一命令即从断点续走。
- `agent`：五个步骤 triage / reproduce / develop / review-pr / revise。`--task` 会附带已记录的用例，并校验用例文件哈希与 `case_id` 一致。
- 评审输入必须含完整 `candidate_sha`、`diff` 和 `verification`；`verification.candidate_sha` 须与外层一致，`status` 取 passed、failed 或 incomplete。

## 配置要点

| 键 | 作用 |
| --- | --- |
| `target.checkout` | 默认 LLVM checkout；派发器的 MR 评审也用它 |
| `target.gitlab_api_url` / `gitlab_project` | 可用 `GITLAB_API_URL` / `GITLAB_PROJECT` 兜底 |
| `target.publish_token_env` | 发布与评审共用的令牌变量名，默认 `GITLAB_PR_WRITE_TOKEN` |
| `target.branch_env` | 任务未指定目标分支时的环境变量，默认 `LLVM_TARGET_BRANCH` |
| `models.profiles.*` | `model_env` / `api_key_env` / `base_url_env` / `budget_usd`；步骤可用 `model_profile`、`budget_usd` 覆盖 |
| `labels.*` | 派发器标签名 |
| `dispatch.*` | `work_root`、`default_target_branch`、`review_dedup` |
| `runner.timeout_s` / `runner.checks` | 回归超时与可信命令 |
| `pipeline.review.max_rounds` | 评审轮数上限；0 或 dry-run 时跳过评审循环 |
| `steps.develop` / `steps.revise` | `tools`、`protected_paths`、`max_iterations`、`budget_usd` |
| `steps.draft-pr` | `title_prefix`、`reuse_existing_pr` |

- `runner.checks`：名称 → `command`。列表形式是 argv 前缀，Runner 追加任务 `args` 和用例路径；字符串形式是 shell 模板，`{case}` / `{args}` 被替换（只有配置可信时才用 shell 形式）。任务 `check` 找不到时回退到 `steps.reproduce.regression_command`。**仓库配置里 `runner.checks` 和 `regression_command` 都是空的，接入可信回归命令前基线与验证都跑不起来。**
- `steps.draft-pr.title_prefix` 现在是 `"[AI] "`，没有 `Draft:` 前缀，GitLab 不会阻止误合并，人工复核是唯一闸门。
- 凭据：仓库 `.env`（已 gitignore）由 `run.py` 和 `dispatcher.py` 自动加载，且不覆盖已有环境变量；当前只放 GitLab 的三项。模型变量（`WORKFLOW_MODEL` 等）由运行环境提供。
- 声明了但代码未读取的键：`sources.*`（派发器只扫 `target.gitlab_project` 的标签）、`pipeline.initial` / `pipeline.review.assess` / `pipeline.review.if_changes_requested` / `pipeline.finish`（只有 `describe` 打印，walker 的步骤顺序是硬编码的）、`steps.*.output`、`steps.verify.case_from`、`steps.draft-pr.target_branch_from`、`steps.verify-ci.jobs` / `native_jobs`。

## 护栏与审计

- 会话预算：`max_budget_per_run`（`models.profiles.*.budget_usd`，步骤可用 `budget_usd` 覆盖）、`max_iteration_per_run`（步骤 `max_iterations`，默认 35）、SDK 卡死检测（默认开启）。
- 写入范围：提交和推送都经 `vcs.guard_task_branch`，只允许 `ai/*` 分支；只提交 Agent 报告的文件，路径越界、指向 `.git` 或文件缺失都会报错。
- 编辑工具限制在传入的 checkout 内，并按 `protected_paths` 拒绝写入 CI 配置等路径（如 `.gitlab-ci*`、`.github/**`、`AGENTS.md`）。**该保护只作用于文件编辑工具**，develop 步挂的 TerminalTool 不受 `protected_paths` 约束。
- 评审结论：`pass` 但带 findings 或验证不是 `passed` 时降级为 `handoff`；`changes_requested` 但没有 findings 时降级为 `handoff`；`notes` 少于 60 字符或含占位文本会被 pydantic 校验拒绝。
- 回归证据：基线和候选用同一条命令、同一个用例文件，日志落 `work/<task>/logs/`；超时记为 `incomplete`。带任务记录调用时校验用例文件哈希，判读基线时还要求 `baseline_sha` 与 `case_id` 和任务记录一致。
- 审计：会话轨迹持久化在 `work/<task>/conversations/`（`delete_on_close=False`）；`task.json` 的 steps 记录 `conversation_id` 与 `cost_usd`；交接报告含各轮评审结论与成本合计。

## 故障排查

本机运行 Agent 步骤需要设置 `LD_PRELOAD`：loongarch 轮子索引的 Pillow 包损坏（引用 ZSTD/WebP/lzma/jbig 等符号但 NEEDED 被剥），用预加载补齐。参考仓库外的 `llvm-workflow-trial/env.sh`，它预加载 libwebp、libzstd、liblzma、libjbig、libdeflate、libtiff、libjpeg、libopenjp2、liblcms2 等库，同时导出模型变量。换到修好的 Pillow 轮子后可删。`systemd/loongarch-workflow-dispatch.service` 本身不设置 `LD_PRELOAD`，需要时在单元里加 `Environment=`，或依赖已修复的轮子。

## 演进

里程碑历史见 `git log`：模板基线 → M1 线性编排与护栏 → R2 派发外壳 → M2 评审循环。
