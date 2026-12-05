# 调研:OpenHands GitHub 组织全部仓库与官方文档 — 对「LoongArch LLVM 自动化修复流水线」的可借鉴设计

> 调研时间:2026-12 上旬(以抓取到的 GitHub 页面/PyPI 元数据日期为准)。
> 版本锚点:**克隆的 `software-agent-sdk` main 分支 `openhands-sdk/pyproject.toml` 中 `version = "1.66.0"`,与贵项目锁定的 `openhands-sdk==1.66.0` 完全一致**;PyPI 上 1.66.0 发布于 2026-12-02(来源:https://pypi.org/project/openhands-sdk/1.66.0/ )。因此下文所有 SDK 代码摘录均按「与 1.66.0 同版本的 main」对待,可直接对照本地安装包。
> 证据标注:【直接证据】= 原文/代码原文;【解读】= 对来源的转述;【推断】= 研究员推断,需自行验证。

---

## 摘要

OpenHands 组织现有 **62 个公开仓库**,核心资产集中在 4 个活跃仓库:`OpenHands/OpenHands`(现名 **Agent Canvas**,前端+本地栈编排)、`software-agent-sdk`(Python SDK + **Agent Server**,即 1.66.0 的上游)、`automation`(cron/webhook 触发的编排服务,含 run 状态机、watchdog、phase 上报)、`extensions`(公共 skills/插件注册表)。团队确实在"吃自家狗粮":两个主仓库都有 **issue `ready-for-dev` 就绪门控 + PR 描述门控**(GitHub Actions 脚本),官方文档给出 **Software Factory**(triage → developer → reviewer → watchdog 四个自动化,用 label 状态机驱动 issue→PR→review→merge)——与贵项目流水线形态高度同构。长构建任务方面,SDK 的 Terminal 工具提供了一套完整的 **tmux 持久 PTY + 无输出软超时 + 截断落盘 + 前台超时上限拒绝** 方案,代码在 1.66.0 中可逐行对照。

⚠️ 任务前提勘误:**组织内不存在名为 `agent-server` 的独立仓库**(Agent Server 是 `software-agent-sdk` 内的 workspace 成员 `openhands-agent-server/`);也不存在 `OpenHands/cli`(实际是 **`OpenHands-CLI`,且官方已宣布停止维护**,建议迁移到 Agent Canvas)。

---

## 一、仓库清单(共 62 个)

来源:https://github.com/orgs/OpenHands/repositories?type=all (3 页全量抓取)。活跃度按页面显示"最后更新"分档(截至本次抓取):🟢 活跃(2026-11 之后)、🟡 维护中(2026-08~10)、🟠 低频(2026 上半年)、🔴 停滞(≤2025)。描述为空的仓库标注【推断】。

| # | 仓库 | 用途(一句话) | 活跃度 |
|---|------|----------------|--------|
| 1 | [enterprise](https://github.com/OpenHands/enterprise) | OpenHands Enterprise(商业企业版)主仓库 | 🟢 2026-12-05 |
| 2 | [OpenHands-Cloud](https://github.com/OpenHands/OpenHands-Cloud) | 自托管 OpenHands Cloud | 🟢 2026-12-05 |
| 3 | [docs](https://github.com/OpenHands/docs) | 多仓库聚合文档源(docs.openhands.dev,Mintlify) | 🟢 持续(页面未显示日期) |
| 4 | [OpenHands](https://github.com/OpenHands/OpenHands) | 主仓库,现为 **Agent Canvas**:编码代理控制中心(前端 + 后端选择 + 本地栈编排),95k★ | 🟢 2026-12-05 |
| 5 | [extensions](https://github.com/OpenHands/extensions) | 公共 skills/plugins/automations 注册表 | 🟢 2026-12-05 |
| 6 | [litellm](https://github.com/OpenHands/litellm) | fork 的 LiteLLM(LLM 网关,OpenAI 兼容) | 🟢 fork 同步 2026-12-05 |
| 7 | [software-agent-sdk](https://github.com/OpenHands/software-agent-sdk) | **V1 SDK(1.66.0 上游)**:Python SDK + Agent Server + 工具 + 会话/事件/工作区 + TS 客户端 | 🟢 2026-12-05 |
| 8 | [automation](https://github.com/OpenHands/automation) | 自动化服务:cron/webhook 触发、run 历史、调度分发、沙箱生命周期 | 🟢 2026-12-05 |
| 9 | [champions-list](https://github.com/OpenHands/champions-list) | 无描述【推断:社区大使/贡献者名单】,TypeScript | 🟡 2026-12-04 |
| 10 | [fusey](https://github.com/OpenHands/fusey) | 单客户端优化的 fuse/S3 桥(Go,沙箱工作区存储) | 🟢 2026-12-03 |
| 11 | [oss-agent-canvas](https://github.com/OpenHands/oss-agent-canvas) | "Automations sync of oss-agent-canvas"(自动化同步) | 🟢 2026-12-03 |
| 12 | [third-party-images](https://github.com/OpenHands/third-party-images) | Helm 部署的第三方镜像同版本重建(清 CVE) | 🟢 2026-12-02 |
| 13 | [enterprise-cookbook](https://github.com/OpenHands/enterprise-cookbook) | Enterprise 代码示例与教程 | 🟢 2026-12-01 |
| 14 | [benchmarks](https://github.com/OpenHands/benchmarks) | **V1 评测 harness**(SWE-bench 等) | 🟢 2026-11-24 |
| 15 | [release-actions](https://github.com/OpenHands/release-actions) | 发布流程 GitHub Actions | 🟡 2026-11-19 |
| 16 | [sandbox-server](https://github.com/OpenHands/sandbox-server) | 托管 OpenHands 沙箱的服务器 | 🟡 2026-11-16 |
| 17 | [vulnerability-fixer](https://github.com/OpenHands/vulnerability-fixer) | 漏洞自动修复工具(TypeScript) | 🟡 2026-10-27 |
| 18 | [codescout](https://github.com/OpenHands/codescout) | OSS agentic 代码搜索协作仓库 | 🟡 2026-10-26 |
| 19 | [OpenHands-CLI](https://github.com/OpenHands/OpenHands-CLI) | V1 CLI(单二进制)。**README 宣布"不再积极维护",推荐 Agent Canvas** | 🟡 2026-10-22 |
| 20 | [SkillRefiner](https://github.com/OpenHands/SkillRefiner) | 无描述【推断:用执行反馈自动改进 skill】 | 🟡 2026-10-17 |
| 21 | [canvas-apps](https://github.com/OpenHands/canvas-apps) | Canvas 扩展(Apps)初始测试仓库 | 🟡 2026-10-09 |
| 22 | [generic-device-plugin](https://github.com/OpenHands/generic-device-plugin) | K8s 通用 Linux 设备调度插件(Go,fork) | 🟡 2026-10-09 |
| 23 | [test-owner-change](https://github.com/OpenHands/test-owner-change) | 无描述【推断:所有权变更测试仓库】 | 🟡 2026-09-30 |
| 24 | [ohe-tools](https://github.com/OpenHands/ohe-tools) | 无描述【推断:Enterprise 配套工具】 | 🟡 2026-09-25 |
| 25 | [trajectory-visualizer](https://github.com/OpenHands/trajectory-visualizer) | Agent 轨迹可视化器 | 🟡 2026-09-18 |
| 26 | [openhands-mobile](https://github.com/OpenHands/openhands-mobile) | 手机/平板客户端(规划中) | 🟡 2026-09-17 |
| 27 | [docker-sbx-kit](https://github.com/OpenHands/docker-sbx-kit) | 沙箱(sbx)kit,Shell | 🟡 2026-09-14 |
| 28 | [demos](https://github.com/OpenHands/demos) | 公开 demo 产物 | 🟡 2026-09-02 |
| 29 | [typescript-client](https://github.com/OpenHands/typescript-client) | Agent Server API 的浏览器兼容 TS 客户端 | 🟡 2026-08-30 |
| 30 | [casino-skeleton](https://github.com/OpenHands/casino-skeleton) | 面试 take-home 骨架仓库 | 🟡 2026-08-12 |
| 31 | [app-acm-skin](https://github.com/OpenHands/app-acm-skin) | Agent Canvas 某皮肤(feature/skins)staging 构建 | 🟠 2026-08-05 |
| 32 | [skin-datadog-monitor](https://github.com/OpenHands/skin-datadog-monitor) | Agent Canvas 皮肤:Datadog 监控 | 🟠 2026-08-04 |
| 33 | [skin-linear-admin](https://github.com/OpenHands/skin-linear-admin) | Agent Canvas 皮肤:Linear 管理 | 🟠 2026-08-04 |
| 34 | [rubric](https://github.com/OpenHands/rubric) | 无描述【推断:LLM-as-judge rubric 框架(与 critic-rubrics 配套)】 | 🟠 2026-08-03 |
| 35 | [critic-rubrics](https://github.com/OpenHands/critic-rubrics) | 论文 "A Rubric-Supervised Critic from Sparse Real-World Outcomes" 官方仓库 | 🟠 2026-08-03 |
| 36 | [ToM-SWE](https://github.com/OpenHands/ToM-SWE) | SWE agent 的 Theory-of-Mind 模块 | 🟠 2026-08-03 |
| 37 | [agent-canvas](https://github.com/OpenHands/agent-canvas) | 描述仍为 "OpenHands Agent Canvas…AI coding platform"【推断:旧独立前端仓库,已被主仓库 OpenHands/OpenHands 吸收(与 legacy 同日更新)】 | 🟠 2026-07-27 |
| 38 | [legacy](https://github.com/OpenHands/legacy) | "Legacy code for OpenHands that used to live in OpenHands/OpenHands"(V0 遗留代码) | 🟠 2026-07-27 |
| 39 | [open-operator](https://github.com/OpenHands/open-operator) | 计算机使用(computer use)agent 开源资源集 | 🟠 2026-07-26 |
| 40 | [freeze-on-ready-test](https://github.com/OpenHands/freeze-on-ready-test) | release-actions 发布流程测试沙盒(freeze-on-ready) | 🟠 2026-07-21 |
| 41 | [terraform-gcp-datadog-integration](https://github.com/OpenHands/terraform-gcp-datadog-integration) | GCP→Datadog 日志采集 Terraform | 🟠 2026-07-13 |
| 42 | [openhands-index-results](https://github.com/OpenHands/openhands-index-results) | OpenHands Index 评测结果 | 🟠 2026-07-08 |
| 43 | [eval-monitor](https://github.com/OpenHands/eval-monitor) | benchmark 评测监控(TypeScript) | 🟠 2026-07-01 |
| 44 | [amd-openhands-playbook](https://github.com/OpenHands/amd-openhands-playbook) | 无描述【推断:AMD 合作 playbook】 | 🟠 2026-06-30 |
| 45 | [community-pr-dashboard](https://github.com/OpenHands/community-pr-dashboard) | 社区 PR 看板 | 🟠 2026-06-28 |
| 46 | [release-please-demo](https://github.com/OpenHands/release-please-demo) | release-please 发布流程演示 | 🟠 2026-06-02 |
| 47 | [openhands-custom-image](https://github.com/OpenHands/openhands-custom-image) | 自定义运行镜像使用示例 | 🟠 2026-05-28 |
| 48 | [demorec](https://github.com/OpenHands/demorec) | 按脚本录制 CLI/Web demo | 🟠 2026-05-27 |
| 49 | [incubator-program](https://github.com/OpenHands/incubator-program) | 项目孵化流程与要求 | 🟠 2026-05-18 |
| 50 | [openhands-aci](https://github.com/OpenHands/openhands-aci) | Agent-Computer Interface(**V0 时代遗留**) | 🟠 2026-04-16 |
| 51 | [openhands-chrome-extension](https://github.com/OpenHands/openhands-chrome-extension) | 浏览器扩展(V0 时代) | 🔴 2026-03-07 |
| 52 | [homebrew-openhands](https://github.com/OpenHands/homebrew-openhands) | 用 Homebrew tap 分发 CLI | 🔴 2025-12-08 |
| 53 | [cve-demo](https://github.com/OpenHands/cve-demo) | 无描述【推断:CVE 修复演示】 | 🔴 2025-11-19 |
| 54 | [java-refactor-example](https://github.com/OpenHands/java-refactor-example) | Java 重构示例 | 🔴 2025-11-17 |
| 55 | [rbren-sdk-experiments](https://github.com/OpenHands/rbren-sdk-experiments) | 个人 SDK 实验沙盒 | 🔴 2025-10-08 |
| 56 | [OpenHands-Server](https://github.com/OpenHands/OpenHands-Server) | 旧版 server 功能(V0 时代) | 🔴 2025-10-08 |
| 57 | [Vibe](https://github.com/OpenHands/Vibe) | 无描述 | 🔴 2025-10-08 |
| 58 | [openhands-github-action](https://github.com/OpenHands/openhands-github-action) | 旧版 GitHub Action(V0 时代) | 🔴 2025-10-08 |
| 59 | [openhands-agent-monitor](https://github.com/OpenHands/openhands-agent-monitor) | agent 运行监控(V0 时代) | 🔴 2025-10-08 |
| 60 | [BrowserGym](https://github.com/OpenHands/BrowserGym) | Web 任务自动化 Gym 环境(研究 fork) | 🔴 2026-05-21 |
| 61 | [liteLLM-proxy](https://github.com/OpenHands/liteLLM-proxy) | LiteLLM proxy 配置 | 🔴 2025-05-16 |
| 62 | [agent-analysis](https://github.com/OpenHands/agent-analysis) | SWE agent 分析脚本/工具集 | 🔴 2025-05-07 |

**架构主线**(【直接证据】,主仓库 README "Repository boundaries" 表,https://github.com/OpenHands/OpenHands#repository-boundaries ):`OpenHands/OpenHands`=Canvas 前端与本地栈编排;`software-agent-sdk`=SDK、Agent Server、工具、会话、事件、REST/WS API;`typescript-client`=Agent Server API 的 TS 客户端;`automation`=自动化定义、调度、webhook、run 历史、分发。SDK 仓库 pyproject 确认 workspace 成员:`openhands-sdk`、`openhands-tools`、`openhands-workspace`、`openhands-agent-server`(https://github.com/OpenHands/software-agent-sdk/blob/main/pyproject.toml )。

---

## 二、按主题整理的「可借鉴设计」

### 主题 A|流水线编排范式:Software Factory(label 状态机 + 确定性 watchdog)

来源(均为官方文档,【直接证据】):https://docs.openhands.dev/openhands/usage/use-cases/software-factory

这是官方公开的、与贵项目最同构的参考:**4 个独立自动化**驱动「GitHub issue → 实现 → 评审 → 合并」:

1. **GitHub Issue Triage**:排优先级、查依赖、形成验收标准,达标后打 `ready-for-dev` label;
2. **GitHub Issue to PR**:触发 label = `ready-for-dev`,分支前缀 `factory/issue`,PR 模式 "Ready for review";
3. **GitHub Code Review**:触发 label = `openhands-review`;"The reviewer checks out the exact PR head … runs its relevant tests, posts a readable native review, and records exact-head review and test statuses"(检出精确 PR head、跑相关测试、回写精确 head 的 review/test 状态);
4. **GitHub Delivery Watchdog**:**"The watchdog is deterministic and starts no agent"** —— 只在「分支仍为最新 + 独立验收状态通过 + Actions 通过」时合并;stale 则更新分支并等待新的 exact-head review。

其他可直接抄的细节:
- 调度统一 `*/5 * * * *` 轮询 label 状态,而非 webhook 编排;
- **角色最小权限分 token**:triage(issues rw)、developer(contents/issues/PR rw)、reviewer(不能 push code)、watchdog 复用 developer token;
- 每个 automation 绑定独立 **agent profile**,并**禁用模型切换与 sub-agents**("disable model switching and sub-agents"),保证行为可复现;
- **断点续跑实测**:"The final two reviews resumed after a graceful Canvas restart; when earlier merges made an accepted branch stale, the watchdog updated it and waited for a fresh exact-head review before merging"(优雅重启后评审续跑;合并致 stale 后 watchdog 等新评审)。

### 主题 B|编排器实现参考:`automation` 仓库(生产级组件 + watchdog + phase 上报)

这是他们自己跑生产的 Python 编排服务(beta),与贵项目「Python 编排器 + task.json 状态机」直接对应。

**B1. 组件划分**(【直接证据】,AGENTS.md 仓库结构注释,https://github.com/OpenHands/automation/blob/main/AGENTS.md ):
- `scheduler.py` — cron 轮询,创建 PENDING run;`dispatcher.py` — 轮询 PENDING run 分发(fire-and-forget);`watchdog.py` — **把挂死的 RUNNING run 标记为 FAILED**;`execution.py` — 沙箱生命周期 create→upload→execute→delete;`event_router/trigger_matcher/filter_eval(JMESPath)` — webhook 事件匹配;`outcome_*` — 运行结果聚合/解析;`backends/` — Cloud/Local 两种执行后端;另有 KV store、git_sync、draft(草稿+试运行)。

**B2. run 状态机的持久化字段**(【直接证据】,alembic 迁移文件名清单):`016_add_run_status_detail`、`020_add_automation_disabled_reason`、`021_add_run_current_phase`、`022_add_run_subject_key`、`026_add_state_and_trigger_source`、`038_add_run_deferred_until`、`042_add_automation_outcome_values` 等 —— 状态机 = `PENDING/RUNNING + COMPLETED/FAILED/CANCELLED/SKIPPED` 终态,外加 `current_phase`(见 B4)、`status_detail`、`deferred_until`、`disabled_reason`。

**B3. watchdog 的长任务超时设计**(【直接证据】,https://github.com/OpenHands/automation/blob/main/openhands/automation/watchdog.py 模块 docstring):
> "Periodically scans for runs stuck in RUNNING state past their pre-computed `timeout_at` deadline. Before marking as FAILED, attempts to verify the actual run status by querying the execution environment. A verification result that means 'the bash command may still be executing' **defers the deadline (bounded by a hard cap)** instead of terminalizing the run. … `timeout_at` is set to a provisioning-phase deadline … then reset to **bash-start + run budget + margin** once the bash command starts."

即:预计算 deadline → 终态化前先向执行环境核实 → 仍在跑则**有上限地延期** → 起跑后按「预算+余量」重置。同一循环兼任唯一 janitor(清理事件/工作区/到期沙箱),并批量限流(`PRUNE_BATCH_SIZE = 5000`)防止长事务锁表。

**B4. 阶段(phase)上报协议**(【直接证据】,https://github.com/OpenHands/automation/blob/main/docs/run-phase-reporting.md ):run 进行中可 `POST {AUTOMATION_PHASE_URL}` 上报 ≤200 字符的当前阶段(如 "Running QA checks");**"They never affect the run outcome"**、仅保留最新一条、终态后拒绝(409)、示例代码全部 `|| true` / 吞异常("phases are cosmetic; never fail the run because of them");安全守则:不得含密钥/堆栈/客户数据,只在有意义的步骤边界上报。

**B5. 编排器改动评审清单**(【直接证据】,AGENTS.md "Review-Facing Implementation Checklist"):涉及调度/分发/run 状态/沙箱生命周期的 PR 必须:
> "Enumerate the affected run-state transitions and competing actors (scheduler, dispatcher, callback, watchdog, retry, and cleanup). Make claims and terminal writes idempotent, release leases on every exit, and make persisted status reflect the real sandbox or process outcome. Compare maximum duration, schedule interval, retry policy … Prevent self-overlap or apply explicit backpressure … Forward only the secrets required by the sandboxed workload."

(idempotent 终态写入、每次退出释放租约、持久状态必须反映真实结果、防自重叠/显式背压、最小 secrets 转发——可直接当作贵项目 Runner/编排器的 code review checklist。)

**B6. 沙箱内 run 脚本模式**(【直接证据】,https://github.com/OpenHands/automation/blob/main/openhands/automation/presets/plugin/sdk_main.py docstring):
> "The workspace context is entered early so that ANY exception (skill loading, prompt parsing, etc.) triggers the `__exit__` callback, **avoiding silent failures that require watchdog timeout**."

生成式脚本在执行环境内:探测运行模式(cloud/local)→ 早开 context(任何异常都会触发完成回调)→ clone repos → 载 skills → 取 LLM/secrets/MCP → 建会话并跑 → 退出时回调完成。还支持「服务已启动会话,脚本仅 attach」模式。

### 主题 C|headless 会话运行(in-process SDK 1.66.0 原生能力)

**C1. 会话持久化布局**(【直接证据】,https://docs.openhands.dev/sdk/guides/convo-persistence 与示例 https://github.com/OpenHands/software-agent-sdk/blob/main/examples/01_standalone_sdk/10_persistence.py ):
```
<workspace>/conversations/<conversation-id>/
├── base_state.json          # agent 配置、执行状态、统计、secrets、agent_state
└── events/
    ├── event-00000-<event-id>.json
    └── event-00001-<event-id>.json
```
> "Events are appended incrementally (one file per event), while base state is overwritten on each change." 自动持久化:修改 `ConversationState` 任何公共字段即触发序列化+回调;事件可懒加载。文档明确:"The collection of event files … represents the same trajectory data … from OpenHands V0 `trajectory.json`, but split into individual files for better performance and granular access."

恢复 = 用同一 `conversation_id + persistence_dir` 重建 `Conversation(...)` 即续跑。**对贵项目意义:task.json 可升级为「状态/事件分离」布局,天然获得崩溃恢复与轨迹审计。**

**C2. 卡死检测**(【直接证据】,https://docs.openhands.dev/sdk/guides/agent-stuck-detector ;源码:https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/stuck_detector.py ):默认开启(`stuck_detection=True`),识别 5 类模式(重复 action-observation ≥4、重复 action-error ≥3、连续独白 ≥3、乒乓交替 ≥6、上下文窗口错误),可随时 `conversation.stuck_detector.is_stuck()`。**review 循环防打转可直接复用。**

**C3. 其他会话控制**(【直接证据】,docs 索引 https://docs.openhands.dev/llms.txt 列出的指南):Fork a Conversation(从既有对话分支,不污染原对话)、Pause and Resume、Send Message While Running、Async、Goal Completion Loop(judge 驱动直至可验证目标)——均为 SDK guide 页。

**C4. CLI(headless)现状**(【直接证据】,https://github.com/OpenHands/OpenHands-CLI README 与 https://docs.openhands.dev/openhands/usage/cli/headless ):
> "⚠️ **This project is no longer actively maintained.** We recommend using Agent Canvas …"

headless 用法:`openhands --headless -t "task"` / `-f instructions.md` / `--json`(JSONL 逐事件输出,便于 CI 解析);**"Headless mode always runs in `always-approve` mode"**(无确认模式,勿用于不可信环境)。贵项目已自研 Runner,CLI 只值得借鉴其 JSONL 事件输出约定。

**C5. Agent Server 归属与每会话容器隔离**(【直接证据】):Agent Server 在 SDK 仓库内(https://github.com/OpenHands/software-agent-sdk/blob/main/pyproject.toml workspace 成员;文档 https://docs.openhands.dev/sdk/guides/agent-server/overview );Canvas 支持 `OH_CONVERSATION_RUNTIME=docker` —— "Run each new conversation in its own Docker container, with its own Agent Server and tools … Each container mounts its conversation's workspace and persisted state, so workspace files and conversation history survive container replacement"(主仓库 README,https://github.com/OpenHands/OpenHands#option-3-with-multiple-docker-sandboxes )。另有 warm-pool 模式:预热线程 + `POST /api/init` 激活(https://docs.openhands.dev/sdk/guides/agent-server/deferred-init ,文档索引收录,未深挖)。

### 主题 D|团队自身的自动化运维实践(吃自家狗粮的公开配置)

**D1. Issue `ready-for-dev` 门控**(【直接证据】,https://docs.openhands.dev/overview/issue-lifecycle ):
- OpenHands/OpenHands:issue 表单创建即打类型 label(`bug`/`enhancement`)→ all-hands-bot 补 topic/priority label → 类型 label 一旦就位,"the issue readiness workflow evaluates the body … applies the `ready-for-dev` label within about a minute";
- 就绪判据按类型结构化解析 **`###` 三级标题**(bug:Steps to Reproduce 需含支持的运行方式 + Actual Behavior 内嵌截图/视频 + Acceptance Criteria 至少一条 checklist);可本地复跑:`python .github/scripts/check_issue_readiness.py --body-file /tmp/issue.md --labels bug`;
- 机器分类不确定时 bot 会弃权("if it abstains, the issue waits for a human triager")——**机器与人工的显式交接点设计**。
- `automation` 仓库对应 workflow 文件存在:`.github/workflows/issue-readiness-check.yml`、`pr-description-check.yml`(仓库文件清单,【直接证据】)。

**D2. PR 描述门控**(【直接证据】,同页):首行必须 `HUMAN:`(≥20 字符人工说明)后接 `AGENT:` 段;`## Why/## Summary/## How to Test` 必填;前端改动需截图/视频;bug 修复需修复前后证据;必须链接至少一个 `ready-for-dev` issue 且 PR 类型与 issue 类型匹配;可本地复跑 `check_pr_description.py`。

**D3. PR review 自动化**(**官方自用且可复制**,【直接证据】,https://github.com/OpenHands/software-agent-sdk/blob/main/examples/03_github_workflows/02_pr_review/workflow.yml 与同目录 README):触发条件 `label == 'review-this'` 或 `requested_reviewer == 'openhands-agent'`;实际执行体在 https://github.com/OpenHands/extensions/tree/main/plugins/pr-review (composite action,`@main`/可 pin 版本)。长 diff 处理值得抄:
> "Each file's patch is capped at `MAX_PER_FILE_PATCH` (8,000 chars) … The combined patch block is capped at `MAX_TOTAL_DIFF` (100,000 chars); files past the cap appear in the manifest but their patch is replaced with a `[patch omitted: ...]` marker. The agent has full repository access and is instructed to read truncated files directly from the workspace."

还有评审历史感知(见过的已解决问题不重复提)、行内评论而非一条大评论;仓库可用 `.agents/skills/code-review.md` **覆盖默认评审 skill** 而不用 fork 脚本。

**D4. 其他自用自动化**(【直接证据】,仓库文件清单):OpenHands-CLI 仓库自带 `.openhands/hooks/on_stop.sh` + `hooks.json`(stop hook 阻止过早收工类约束)与 `.github/workflows/qa-changes-by-openhands.yml`、`good-first-issue-labeler.yml`(+`scripts/good_first_issue_labeler.py`);SDK 仓库 `examples/03_github_workflows/` 提供 01_basic_action、02_pr_review、03_todo_management、04_datadog_debugging、05_posthog_debugging 五个 CI 集成样例(https://github.com/OpenHands/software-agent-sdk/tree/main/examples/03_github_workflows )。

**D5. 自动化即代码(Git 管理 + CI 部署 + 校验端点)**(【直接证据】,https://docs.openhands.dev/openhands/usage/agent-canvas/ci-deployment ):
- automation 导出为 `automations/<slug>/automation.yaml` 进 Git,PR 审查、staging→main 分支晋级;
- 部署前**试运行校验**:`POST /api/automation/v1/validate`(draft + `sampleEvent` 测事件匹配;"Check `valid` even on HTTP 200. If you sent a sample event, check `sampleEventMatched` too.");
- 新建一律 `state=INACTIVE`,审批后 PATCH 激活;**同一 automation ID 重复部署**便于回滚("Roll back by deploying an earlier approved definition to the same automation ID");记录「后端 URL + automation ID + 已批准 commit」。

### 主题 E|skills/提示词组织(渐进披露)

来源(【直接证据】,https://docs.openhands.dev/overview/skills ;SDK 侧:https://docs.openhands.dev/sdk/guides/skill ):

| 需求 | 载体 | 位置 | 加载行为 |
|---|---|---|---|
| 仓库级每任务都要的约定 | `AGENTS.md` | 仓库根 | 全文进初始 system prompt(须精简) |
| 特定任务的可复用 expertise/workflow | `SKILL.md` | `.agents/skills/<name>/SKILL.md` | 先只载 name+description,命中才载全文 |
| 关键词触发 | `SKILL.md` + `triggers` | 同上 | 保持可被模型调用,命中关键词时额外注入 |
| 按路径确定性注入(= Claude Code "rules") | `SKILL.md` + `paths` | 同上或 `.agents/skills/<rule>.md` | 读/改/建匹配 glob 的文件时确定性注入,不依赖模型选择 |

三层渐进披露:"1. Discovery(name+description 进目录)2. Invocation(任务匹配时才载全文)3. Resources(`scripts/`、`references/`、`assets/` 按需读取)"。优先级:project > user > public,显式传入 > 自动加载;旧 `.openhands/skills/` 与 `.openhands/microagents/` 仍支持但新写法用 `.agents/skills/`;公共注册表 = https://github.com/OpenHands/extensions (skills/、plugins/pr-review 等)。

**真实样例**(【直接证据】,https://github.com/OpenHands/OpenHands/blob/main/.agents/skills/e2e-testing/SKILL.md ):frontmatter 的 `description` 用「何时使用」句式罗列触发场景;正文给 Workflow 5 条 + `references/guide.md` 引用——正是「短 SKILL.md + 厚 references」结构。组织各活跃仓库统一带 `.agents/skills/`(OpenHands 主仓库 10 个 skill,含 verify-openhands 的 feature-map F01~F32 与 evidence backfills;SDK 仓库含 cross-repo-testing、manage-evals(带 `scripts/manage_evals.py`)、sdk-release(带 post-release-checklist);automation 仓库含 verify-automation F01~F20)【直接证据:仓库结构列表】。**「verify-* + feature-map + 可执行 scripts」= 仓库内建 QA harness 的可复用组织法。**

### 主题 F|长构建任务(编译级测试):长输出、超时、PTY 背压

以下均为 SDK 1.66.0(main)代码【直接证据】,文件在 `openhands-tools/openhands/tools/terminal/`:

**F1. 持久 PTY = tmux 优先**(constants.py + impl.py + README,https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-tools/openhands/tools/terminal/README.md ):
> "Multiple backend support: Auto-detects and uses tmux when available, falls back to subprocess-based PTY"

- tmux 会话固定 `TMUX_SESSION_WIDTH=256 × TMUX_SESSION_HEIGHT=200`、"leave scrollback retention to HISTORY_LIMIT=10_000"(constants.py 注释:拒绝 1000×1000 超大虚拟终端网格 —— **用固定视口+限长 scrollback 控制 PTY 内存,即背压手段之一**);
- 并行命令用 pane 池(`TmuxPanePool`,`max_panes` 上限;impl.py);
- 进程降优先级防饿死:"Terminal processes run below the agent server's CPU priority … `nice -n 10` on Linux"(README)。

**F2. 软超时(无输出超时)而非死等**:
- `NO_CHANGE_TIMEOUT_SECONDS = 30`(constants.py);"If you don't set a value, the command will instead pause and ask for confirmation when it produces no new output for 30 seconds."(definition.py 的 `timeout` 字段描述);
- 超时后观察 `exit_code = -1`("the process hit the soft timeout and is not yet finished"),**发空命令 `''` 继续读日志**;提示语给出全部出路:"send empty command '' … send other commands to interact … send keys ("C-c","C-z","C-d") to interrupt/kill … or use the timeout parameter"(constants.py `TIMEOUT_MESSAGE_TEMPLATE`);
- 轮询自适应:命令刚启动 `MIN_POLL_INTERVAL=0.02s`,随后 `POLL_INTERVAL=0.5s`(constants.py);另有 `max_observation_wait_seconds` 为观察循环加有限上限("Does not terminate running commands",impl.py 构造器)。

**F3. 前台硬超时的上限拒绝(托管环境的背压)**(timeout_policy.py,https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-tools/openhands/tools/terminal/timeout_policy.py ):`OH_RUNTIME_IDLE_TIMEOUT_SECONDS` 存在时,前台命令 `timeout` 超过 `0.9 × idle` 直接拒绝,拒绝文案明示替代方案:
> "For long-running work, use a shorter timeout, omit the timeout to use the terminal soft-timeout/polling flow, **or start the command in the background and poll its log file**."

**F4. 长输出截断 + 全量落盘**:
- `MAX_CMD_OUTPUT_SIZE = 30000`,观测转 LLM 内容前统一 `maybe_truncate`;
- `openhands-sdk/openhands/sdk/utils/truncate.py`(https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/utils/truncate.py ):`maybe_truncate` **保头尾、中间插入截断通知**,并"Optionally saves the full content to a file for later investigation"(文件名 `terminal_output_<sha256前8>.txt` 去重落盘,通知中带文件路径与截断起始行号)。

**F5. 会话自愈与不可靠结果显式声明**(impl.py):
- 下一条命令前发现 session 不活着 → 先重建再执行,把 `[RESET]` 文本并进观测;
- tmux server 消失类错误(`"no server running"` 等 marker)触发池重建,并返回明确文案:"the interrupted command's result is **not reliable and was not retried**";同时用结构化提示阻止模型再犯(如禁止 top-level `exit`:"Avoid top-level `exit` … use `test "$code" -eq 0`");
- `interrupt()` 从另一线程向所有会话发 C-c,解除阻塞的 `session.execute()` 轮询(线程安全中断);
- 每次 `__call__` 先拦下"把 Python/JSON 字面量当 shell 命令"的畸形调用,返回结构化 hint(`looks_like_python_literal_argument`)。

**F6. 秘密处理**:`SecretRegistry` 按命令内容注入环境变量、观测输出统一 `mask_secrets_in_output` 后才进事件流(impl.py `_export_envs`/`_mask_observation`)。

**F7. 编排层兜底**:见 B3 watchdog(deadline 预计算 + 核实 + 有界延期)。SDK 层另有 LLM Fallback / 异常分类指南(docs 索引)。

---

## 三、矛盾与不一致(记录,不擅自消解)

1. **CLI 的维护状态**:OpenHands-CLI README 与 headless 文档页均声明"no longer actively maintained / 将来会移除"(https://github.com/OpenHands/OpenHands-CLI 、https://docs.openhands.dev/openhands/usage/cli/headless ),但该仓库 2026-10-22 仍有更新且 docs 站仍保留其全部页面 —— 状态为「官方弃养但文档暂留」。【直接证据冲突已如实并列】
2. **agent-canvas 仓库 vs OpenHands/OpenHands 仓库**:两者描述都称 Agent Canvas;`agent-canvas` 于 2026-07-27 后无 issue/PR 活动,同日 `legacy` 仓库出现("Legacy code … used to live in OpenHands/OpenHands")。【推断】2026-07-27 前后做过一次仓库大换血:V0 代码迁往 `legacy`,Canvas 成为主仓库 `OpenHands/OpenHands`,`agent-canvas` 为旧址。此推断未经官方公告证实。
3. **任务前提 vs 实际**:`OpenHands/agent-server`、`OpenHands/cli` 两个仓库名不存在(见摘要勘误);主仓库内已无 `microagents/` 目录,新组织方式为 `.agents/skills/`(旧 `.openhands/microagents/` 仅作为兼容路径保留,docs 原文:"Both the legacy `.openhands/skills/` and `.openhands/microagents/` directories remain supported")。

## 四、Missing evidence(未找到/未验证)

- **未找到**名为 "PTY 背压" 的专门文档页;F1/F3 的背压手段是**从实现代码归纳**的(【解读】代码),官方没有单独文档化这一术语。
- 未深挖:`sandbox-server`、`enterprise`(权限边界)、warm-pool deferred-init 全文、benchmarks 对超长评测的输出策略 —— 如需可作后续专项。
- 未逐字 diff `main` 与 `v1.66.0` tag;依据是克隆 `openhands-sdk/pyproject.toml` 的 `version = "1.66.0"`(【直接证据】)以及 PyPI 1.66.0 发布于 2026-12-02,推断两者极接近。个别文件在 tag 与 main 间可能存在毫厘差异。
- `OpenHands/OpenHands` 的 `.github/scripts/check_issue_readiness.py` 具体代码未逐行读取(引用其行为来自官方 docs 描述;`automation` 仓库的同名 workflow 文件存在性为直接证据)。
- 仓库描述为空的 8 个(champions-list、rubric、Vibe、ohe-tools、test-owner-change、cve-demo、amd-openhands-playbook、agent-canvas 归属)含义为【推断】,未采信为事实。

## 五、对我们项目的 ≤5 条可落地建议(每条注明采纳成本)

> 贵项目:LoongArch LLVM 修复流水线 = triage → reproduce(prepare/基线/判读)→ develop → verify → draft MR → review 循环;每步全新 Conversation(进程内 SDK 1.66.0);确定性 Runner 负责构建/测试(AI 无 shell);Python 编排器持有 task.json 状态机。

1. **把「label 门控 + 确定性 watchdog」映射进 task.json 状态机**(参考主题 A/B3)。
   每个阶段只由**机器可校验的验收条件**放行进入下一阶段(reproduce=基线判读可复算;verify=测试结果与状态回写;MR 合并只由 watchdog 式确定性代码执行——"starts no agent"),review 失败回退并要求「exact-head 重新评审」以防 stale 放行;所有终态写入幂等、退出即释放租约(AGENTS.md checklist 可直接当评审清单)。
   **采纳成本:低**(Runner 判读函数已有,补 2-3 个 gate + watchdog 分支;若需 MR 平台状态回写则 +中)。
2. **给每次 run 增加 phase 上报**(参考 B4)。
   task.json 加 `current_phase` 字段;Runner 在 prepare/基线/判读等边界写入 ≤200 字、无密钥的人类可读阶段;写入失败永不影响主流程(`|| true` 语义);终态后拒绝更新。
   **采纳成本:低**(一个字段+一个 helper 函数)。
3. **把 SDK Terminal 的长命令策略移植进确定性 Runner 的 PTY 层**(参考 F1-F5)。
   无输出软超时(默认 30s,可配)+ `exit_code=-1`「仍在跑」语义与空命令续读;C-c 中断 + 观察循环有限上限;输出 >30k 保头尾截断且全量落盘(hash 文件名、通知带路径);tmux 256×200 视口 + scrollback 上限控内存;若 Runner 有空闲回收,抄 `timeout_policy` 的 0.9× 上限拒绝过长前台 timeout,超长编译改「后台 + 轮询日志文件」。
   **采纳成本:中**(核心是把 polling/truncation 逻辑移植到自研 Runner;SDK 代码 1.66.0 可直接对照/抄写)。
4. **task.json 升级为 SDK 同款「base_state + 事件流」持久化布局,并接入 stuck detector / fork**(参考 C1/C2/C3)。
   `task.json`(可变状态,变更即写) + `events/event-*.json`(追加,即轨迹)分离,获得崩溃恢复与审计;review 循环用 `conversation.stuck_detector.is_stuck()` 防打转,重试用 fork 而不是零起点新会话(需保留上下文时)。
   **采纳成本:中**(文件布局改造;fork/persistence/stuck 均为 1.66.0 原生能力)。
5. **提示词重组为「AGENTS.md + .agents/skills/」两层**(参考主题 E)。
   仓库根 `AGENTS.md` 只放极短常驻项(构建/测试命令、判读规则入口);每个流水线阶段一个 `SKILL.md`(description 写清"何时用",LoongArch/LLVM 相关文件用 `paths` 规则确定性注入);运维脚本进 `scripts/`、长知识进 `references/`,SKILL.md 保持一页。格式即 Agent Skills 标准,未来可被多客户端复用。
   **采纳成本:低-中**(纯内容迁移;结构成本低,工作量在文案沉淀)。

## 来源

**保留(核心)**:
- OpenHands org repositories(62 个全量):https://github.com/orgs/OpenHands/repositories?type=all
- OpenHands/OpenHands(README=Agent Canvas+架构边界):https://github.com/OpenHands/OpenHands#readme
- software-agent-sdk(README、pyproject、terminal 工具、truncate、示例):https://github.com/OpenHands/software-agent-sdk
- automation(README、AGENTS.md、watchdog.py、run-phase-reporting.md):https://github.com/OpenHands/automation
- docs:software-factory / issue-lifecycle / skills / convo-persistence / agent-stuck-detector / ci-deployment / cli-headless(正文均已附 permalink)
- PyPI openhands-sdk 1.66.0:https://pypi.org/project/openhands-sdk/1.66.0/
- OpenHands-CLI(deprecation 声明):https://github.com/OpenHands/OpenHands-CLI
- extensions(注册表+pr-review 插件):https://github.com/OpenHands/extensions

**弃用/降权**:第三方转述博客与 SEO 页(未采信);V0 时代仓库(openhands-aci、OpenHands-Server、openhands-github-action 等,仅作清单列示);`agent-canvas`/`legacy` 的换血推断(仅标注为推断)。

## Next steps(后续最值得做的调研)

- 深挖 `automation` 的 `dispatcher.py`/`backends/local.py`,提取 PENDING→RUNNING→终态的完整迁移与租约实现细节(对建议 1/2 有直接代码价值)。
- 核对 `software-agent-sdk` 的 `v1.66.0` tag 与 main 的差异清单,确认 F 组代码逐字适用。
- 若采用建议 3,精读 `openhands/tools/terminal/terminal/terminal_session.py` 的轮询/软超时实现(本次未逐行展开)。
