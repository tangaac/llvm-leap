# dsh-llvm-issue-workflow

The bundle contains three cooperating layers:

1. **Single-issue tool** `llvm_issue_prepare_patch` (deprecated) — analyst → implementer → reviewer for a manually supplied issue.
2. **LLVM automation adapter** (`pipeline/`) — upstream Issue polling, triage, DSH role sessions, transcript capture, internal GitLab webhook processing, review wakeups and the existing write-ahead MR side-effect queue.
3. **LAEP control plane** (`platform/`) — unified WorkItems, versioned Workflow Definitions, Runs/Tasks, PatchSets, Review/Approval, persistent Scheduler, Outbox, Session Registry, Knowledge Base and operational APIs.

## LAEP operator experience (0.4.0)

The primary operator UI is the embedded React workspace in `client.js`, mounted by the DSH client ModuleLoader and using the existing DSH React runtime. The standalone console (`platform/ui/index.html`) now uses the same operator concepts and provides a responsive bilingual experience. Issue detail includes lifecycle/event history, workflow task graph, per-step session entry, pipeline history, worktree and PatchSet links. Agent role definitions are separated from the actual `gate` / `worker` / `checker` prompt templates. The Observability page explains Domain Events, Audit and Outbox as separate data products.

The UI talks to `/laep/api/*`; the DSH `laep_*` tools and HTTP API share the same LAEP service/store. A persisted language preference switches the primary navigation, issue detail, status labels, Agent prompt documentation and observability explanations between Chinese and English. Pipeline tickets are incrementally synchronized into WorkItems by stable external identity. The `llvm_pipeline_*` tools and `/pipeline/api/*` remain available as compatibility adapters.

Persistent Schedules support interval/Cron + IANA timezone, Workflow/pipeline/DSH targets, manual trigger, edit/enable/disable, execution history, leases, retry backoff and misfire policy. Automatic Issue Scanning and Automatic AI Fix are separate persistent switches. Workflow schedules create WorkItems and WorkflowRuns; Agent execution still requires a DSH Harness tool context (`laep_run_next_task`). For unattended AI work, configure a DSH Schedule Task to invoke the LAEP run tool, or use the DSH Task compatibility target.

GitLab integration includes PAT configuration, project listing/selection, Webhook Secret generation, automatic project Webhook create/update/test/delete, redacted inbound event history and MR listing. Session Registry combines pipeline transcript sessions and LAEP task sessions; the panel shows redacted event summaries and copies the DSH navigation payload where available. Knowledge entries remain drafts until a maintainer approves them; only approved entries are exposed to the `laep_search_knowledge` tool.

See [`README-LAEP.md`](README-LAEP.md), [`platform/README.md`](platform/README.md), [`docs/laep-design/12-ui-productization-implementation.md`](docs/laep-design/12-ui-productization-implementation.md), and [`docs/laep-design/13-operator-experience-i18n.md`](docs/laep-design/13-operator-experience-i18n.md) for API routes, operational limits, security and rollout.

## DSH installation and runtime

- Install/reload the plugin using the normal DSH plugin mechanism; the full React workspace appears in the plugin's main panel.
- Production runtime requirement: Node.js >=24.9.0 and DSH >=0.2.2-rc.1 <0.3.0.
- Data defaults to `~/tangyan/laep` (`LAEP_HOME`) and `~/tangyan/llvm-pipeline` (`LLVM_PIPELINE_HOME`). Back up both before rollout.
- `npm test` runs the automated suite; `npm run doctor` checks the local LAEP store/workflows. `npm start` starts a standalone bilingual operator console; the embedded DSH React panel remains available through `client.js`.

## Pipeline panel notes

The prior panel design (总览 / 救援 / 车间 / 配置) has been replaced by the LAEP workspace. Pipeline modules and tools remain in place, including triage, role prompts, rescue handoff, publish queue, notifications, memory and webhook receiver. The embedded LAEP panel uses `/laep/api/*`; the receiver stays at `/pipeline/api/gitlab-webhook` by default.

## v2 pipeline architecture (design-v2.md, 2026-11-24)

Core modules under `pipeline/`:

| Module                        | Responsibility                                                                                                                                                                                                                                                                                                          |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `engine.js`                   | **State 唯一写入者**（design-v3 step 1）：`withTx` 事务 + `step` 单步原语 + 具名复合命令（discovered/gateDecided/workerReported/autoFixExhausted/mrCreated/mrClosedManually/revisionReported/rescueResult），`applyCommand` 纯函数供 planner 注入测试；工具/面板/planner 不再直接写 state                               |
| `plan.js` / `tick.js`         | 纯决策表（`planNext`，preview 只读）+ 流程驱动器（`tick` 一步一推进，schedule prompt 只需调用 `llvm_pipeline_tick`）                                                                                                                                                                                                    |
| `tools.js`                    | 步骤实现（`steps` 注册表）+ DSH 工具薄封装 + effects handlers                                                                                                                                                                                                                                                           |
| `sources/`                    | 来源适配器（E3）：`github-issues` / `inbox`，只产 facts 读侧，engine 是唯一状态写入者                                                                                                                                                                                                                                   |
| `state.js`                    | 持久化原语：v3 schema（tickets 按 `source:key` 复合 id）+ 迁移 + issue 目录文件 IO                                                                                                                                                                                                                                      |
| `stage.js`                    | **Derived stage 唯一定义** `stageOf()`（design-v3 step 2）：从转移事件表派生，簿记事件不粘污粘滞态；存储 stage 字段已删除（schema v4）                                                                                                                                                                                  |
| `agents.js`                   | One-shot role sessions via the subagents seam; per-role model routes (`agentOptions`); session archives to `issues/N/sessions/`                                                                                                                                                                                         |
| `transcript.js`               | **角色对话轨迹采集**（design-v4 C1）：给子会话自定 id（`llvm-issue-<N>-<role>-r<n>-<salt>`）并在 `session/event` 侧实时抓取事件流 → `issues/N/sessions/<id>.jsonl`；归档 md 里渲染「思考 + 工具调用」时间线                                                                                                             |
| `prompts.js` + `prompts/*.md` | Three roles (design-v3 §3: gate / worker / checker)，文件内 `<!-- mode: x -->` 分节（worker: fix\|revise；checker: fix\|rescue），`{{placeholder}}` templates（v4 含 `{{digest_md}}` `{{memory_md}}`），mtime-cached, edit-to-apply                                                                                     |
| `digest.js`                   | 分诊证据快照（dsbot-lessons §1.1，2026-11-27）：模型调用前生成 issues/N/digest.md（正文/评论摘录、引用 PR、上游状态）；verdictProblems 证据自检（关闭必须有证据，duplicate/already_fixed 强制引用字段）                                                                                                                 |
| `effects.js`                  | Write-ahead queue for remote side effects (`push_branch` / `create_mr` / `close_mr`), idempotent handlers, 3-strike dead marking, coalesced re-enqueue                                                                                                                                                                  |
| `notify.js`                   | Email notifications (needs_human / mr_created / mr_merged, one-shot guard) + daily digest; `.eml` outbox fallback                                                                                                                                                                                                       |
| `im.js`                       | IM 通知第二通道（dsbot-lessons §1.5，2026-11-27）：飞书/钉钉/企微群机器人 webhook 直 POST（config.imWebhookUrl 留空禁用），与邮件同事件同守卫（effects `notify_im`），未配置通道空转不报错                                                                                                                              |
| `memory.js`                   | Pipeline 记忆（dsbot-lessons §1.8 简化版，2026-11-27）：memory.json + 软归档可撤销；常驻 pinned/增量/词命中召回/`until` 过期 gc；注入封顶（常驻≤3+召回≤5）进全部角色提示词；运维工具 `llvm_pipeline_memory`                                                                                                             |
| `webhook.js`                  | Internal-GitLab webhook receiver (2026-11-25, design in git history): verify `X-Gitlab-Token` → JSONL event log → ticket nudge → immediate tick via the schedule service; note-id dedupe + CI-account filter; 60s trigger coalescing. **Primary review-acceleration path** (needs the admin local-network setting once) |
| `review-watch.js`             | Optional no-admin pull fallback (webhook design §备选 a, git history): cron runs a plain GitLab API check for fresh MR notes → same `review_nudge` fact → wake tick via the panel advance route. **Not installed by default** — the crontab line is in its header; enable only if the admin setting never lands         |
| `state.js`                    | `pipeline-state.json`, atomic writes, event append                                                                                                                                                                                                                                                                      |
| `config.js`                   | ui-config.json hot-reload schema; nullable keys (留空禁用)                                                                                                                                                                                                                                                              |

Flow guarantees: triage runs a **code gate first** (issue open + no open upstream PR → skip without any model call); publishing records both remote intents **before** touching GitLab and re-drives after a crash; needs_human issues carry handoff materials and resume through the same quality gate.

## Pipeline quick start

```bash
# 1. Internal GitLab project with upstream main pull-mirrored:
#    http://ai-gitlab.loongnix.cn/sysdev-compiler-team/llvm-project
#    (see pipeline/README.md for mirror + protected-branch setup)

# 2. CI account PAT (api + write_repository), deployed as:
export GITLAB_TOKEN=glpat_xxx   # or write it to ~/.llvm-pipeline-gitlab-token

# 3. Restart the DSH session so the new tools register, then either:
#    - schedule ONE 15-min tick task whose prompt is exactly (design-v3 §6):
#        调用 llvm_pipeline_tick，汇报返回 JSON 里的 action 与结果摘要。不要做其他判断。
#      (llvm_pipeline_next_action remains as a read-only preview of the same decision)
#    - or drive manually: llvm_pipeline_tick (one step per call)

# 4. Review acceleration via GitLab webhook — the
#    primary path: panel 配置页 → Webhook card → copy callback URL + generate
#    secret, then in GitLab (Maintainer): Settings → Webhooks → paste URL +
#    secret, tick Comments (= note events) + Merge request events, SSL
#    verification off (内网 http). PREREQ: an admin must once enable 管理中心 →
#    设置 → 网络 → 出站请求 → "Allow requests to the local network from web
#    hooks and integrations" (private-IP targets are blocked by default), or
#    the hook save fails with "Url is blocked". Review comments then wake the
#    pipeline in seconds; reviewPollMinutes (60) remains only as the fallback.
#    If that admin setting is truly off the table, the no-admin fallback is the
#    crontab pull-loop (see pipeline/review-watch.js header for the line) —
#    NOT installed by default.
#    Review comments then wake the pipeline in seconds; reviewPollMinutes (60)
#    remains only as the fallback. Panel 配置页 → 测试连接 checks the local secret.
```

Upstream issues come from GitHub (anonymous REST, no token). MRs are opened on the internal GitLab; the human submits the final PR upstream. State: `~/tangyan/llvm-pipeline/pipeline-state.json`; per-issue artifacts under `~/tangyan/llvm-pipeline/issues/N/`.

## Compatibility

- DSH: `>=0.2.2-rc.1 <0.3.0`
- Node.js: `>=24.9.0`
- Plugin peer: `@deepseek-ai/dsh-tools >=0.2.2-rc.1 <0.3.0`

This package targets the DSH 0.2.2 release line. Do not assume compatibility with earlier 0.2.1 or 0.2.0 releases.

## Install

From the extracted package directory:

```bash
dsh plugin --profile web add .
dsh --profile web --dump-config
```

Confirm the dump contains a `dsh-llvm-issue-workflow` layer. Then restart:

```bash
dsh --profile web
```

The bundle only inserts its plugin row. It does not replace the existing profile's Agent preset composition.

## Run

1. Open an LLVM repository checkout as the DSH session workspace.
2. Ensure `git status --short` is empty.
3. Ask DSH to call `llvm_issue_prepare_patch` with the issue number, title and body.

Example:

```text
Run llvm_issue_prepare_patch for LLVM issue #12345.
Title: ...
Body: ...
```

The implementer refuses to work on a dirty tree or an already-existing `ai/llvm-issue-N` branch. It does not commit or push.

## Safety boundaries

- Issue content is untrusted input.
- The implementer must stop if the working tree is dirty.
- The implementer creates only `ai/llvm-issue-N`.
- No commit, push, PR creation, merge, remote mutation or secret access is allowed.
- Reviewer is instructed not to modify files; enforce this with DSH permissions/sandbox as well.
- Test in a disposable clone/worktree first, not a developer's active checkout.

## Architecture

- `index.js`: registers a typed DSH tool and starts `ctx.workflowEngine`.
- `workflow.js`: fixed orchestration script using DSH `agent()` calls and structured output schemas.
- `cordis.patch.yml`: adds the plugin row while preserving the user's current profile.
- `package.json`: declares the DSH bundle and compatibility range.

## Known MVP limitations

- Native workflow execution is foreground; it is not a durable business workflow across DSH process restarts.
- Issue details are supplied manually; GitHub API/Webhook integration is not included.
- AI review findings are returned, but automatic revision loops are not included.
- PR publishing and human-review feedback are the next implementation phase.

## LAEP — LLVM AI Engineering Platform (new Phase 0–5 implementation)

This package now includes the extensible platform core in `platform/` alongside the original operational LLVM issue workflow. It adds universal Work Items, versioned workflow DAGs, Harness-backed role execution tools, immutable PatchSets, independent review/approval gates, a local engineering console and an idempotent ticket importer.

Quick start: `npm test && npm run doctor && npm start`, then open `http://127.0.0.1:8787`. Detailed setup, API routes, DSH tools, migration instructions and operational limitations are in [`platform/README.md`](platform/README.md). Existing `pipeline-state.json` is not modified automatically.
