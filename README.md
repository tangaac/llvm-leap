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

~~~sh
uv run --with 'openhands-sdk==1.66.0' --with 'openhands-tools==1.66.0' \
  run.py agent review-pr --workspace /path/to/worktree --input /path/to/evidence.json
~~~

评审输入包含 candidate_sha、diff 和 verification。verification 的 candidate_sha 须与外层一致，status 取 passed、failed 或 incomplete。可以在同一份输入中提供任务单、目标 ABI 和对应的 CI 证据。
