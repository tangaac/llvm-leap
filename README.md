# LLVM Leap

用 OpenHands 分诊 LoongArch LLVM Issue、在本地修复问题、独立评审 GitHub PR 或 GitLab MR。每次运行读取一项请求，并把结果以 JSON 写到标准输出。

| 命令 | 交付 |
| --- | --- |
| `triage` | 分诊结论、涉及的 LLVM 部分和下一步所需证据 |
| `develop` | 指定 checkout 里的补丁、实际执行的检查及其结果 |
| `review` | 绑定 base/head SHA 的评审报告 |

## 运行

需要 Python 3.12+、`uv` 和 `WORKFLOW_MODEL`。模型凭据通过 `WORKFLOW_LLM_API_KEY` 和可选的 `WORKFLOW_LLM_BASE_URL` 提供。可以放在项目根目录的 `.env` 里，进程环境优先。

GitHub 链接使用已登录的 `gh`，也可提供 `GH_TOKEN` 或 `GITHUB_TOKEN`。GitLab 链接使用 `workflow.yaml` 中配置的实例和项目，通过 `GITLAB_TOKEN` 提供只读访问。每个命令都可用 `--config` 指定配置、用 `--conversation-dir` 保留 OpenHands 会话。

```sh
uv run run.py triage https://github.com/llvm/llvm-project/issues/123
uv run run.py review https://github.com/llvm/llvm-project/pull/123 > review.json
```

三个命令也接受本地 JSON 文件。Issue 数据至少包含 `title`，可附 `body` 或 `description`。旧 `task.json` 可以作为 Issue 数据输入，命令会读取其中的 `issue`。本地评审证据包含 `base_sha`、`candidate_sha`、`diff` 和 `verification`，其中 `verification` 包含相同的 `candidate_sha` 及 `passed`、`failed` 或 `incomplete` 状态。用 `diff_incomplete: true` 标记缺失的 diff。

## 开发和返修

准备专用的 LLVM checkout 和构建目录。新修复从待验证的基线开始，返修从已评审的候选提交开始。开发会话使用本机终端和编辑工具，请在适合执行 LLVM 构建的工作环境中运行。

```sh
baseline_sha=$(git -C /path/to/llvm rev-parse HEAD)
uv run run.py develop issue.json --workspace /path/to/llvm --base "$baseline_sha"
uv run run.py develop issue.json --workspace /path/to/llvm --base "$baseline_sha" --review review.json
```

`--base` 必须是本地仓库已有的完整提交 SHA。`--review` 使用包含修改意见的评审 JSON，报告的 `reviewed_sha` 须匹配 checkout 的 HEAD。维护者检查补丁和测试结果，再通过自己的 Git 或平台客户端提交、发布或发表评论。

## 从旧版切换

迁移前停用已安装的 `loongarch-workflow-dispatch.timer`。旧的 Issue/MR 标签留作团队参考，使用上面的命令发起新请求。旧工作目录中的用例、日志和会话仍可供查阅，开发入口用显式的 checkout、基线和评审报告接手。

LoongArch 节点若仍使用有缺失动态依赖的 Pillow 轮子，请沿用已部署的 `LD_PRELOAD` 环境设置，或切到修复后的轮子。
