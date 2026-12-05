# Research: OpenHands SDK 本体用法与官方自动化实践全景

> 调研对象：`OpenHands/software-agent-sdk`（pip 包 `openhands-sdk`）、`OpenHands/automation`、`OpenHands/OpenHands-CLI`、`OpenHands/extensions`、docs.openhands.dev SDK 章节。
> **版本基线**：我们使用 `openhands-sdk==1.66.0`（PyPI 最新版即 1.66.0，`requires_python>=3.12`，见 [PyPI JSON](https://pypi.org/project/openhands-sdk/1.66.0/)）。仓库最新 tag 为 `v1.66.0`（commit `8d806dc`，见 [tags API](https://api.github.com/repos/OpenHands/software-agent-sdk/tags)）。本文引用源码处逐一标注 `@v1.66.0` 或 `@main`；已逐字比对过：`Conversation` 工厂类在 `v1.66.0` 与 `main` 上**完全一致**（见 §1.2），其余文件默认按 `@main` 阅读，v1.66.x 与 main 差异风险在「Missing evidence」中说明。
> 证据标注约定：**【直接证据】**=引用的代码/文档原文；**【解读】**=对来源的解释；**【推断】**=研究者的推断，非来源明说。

---

## Summary

OpenHands SDK 的官方自动化姿势与我们的用法高度同构：官方自己的 CI 就是用「Python 脚本 + `Conversation` 进程内会话」跑的（`examples/03_github_workflows/01_basic_action/agent_script.py`），以及一个 `OpenHands/automation` 服务（cron + webhook → 调度 Agent Server 会话）。SDK 的心智模型是：**Agent = 无状态配置（LLM+工具+上下文），Conversation = 有状态的事件流容器（自动持久化到 `base_state.json` + 逐条事件文件，可用相同 `(conversation_id, persistence_dir)` 无缝恢复）**。对我们流水线最有价值的吸收点：官方持久化/恢复机制替代自研 task.json 中的会话部分、`max_iteration_per_run / max_budget_per_run / stuck_detection` 三护栏、`response_schema` 结构化输出、callbacks + `llm.metrics` 审计，以及把确定性构建/测试包装成自定义工具。

---

## Findings

### 1. SDK 整体架构与心智模型

#### 1.1 四包架构与两种部署模式【直接证据】

官方文档（[docs.openhands.dev/sdk/arch/overview](https://docs.openhands.dev/sdk/arch/overview)）：

| 包 | 作用 | 何时需要 |
| - | - | - |
| `openhands.sdk` | 核心 Agent 框架 + 基础 workspace 类 | 始终需要 |
| `openhands.tools` | 预置工具（bash、file editor 等） | 可选 |
| `openhands.workspace` | 扩展 workspace（Docker、Remote API） | 可选 |
| `openhands.agent_server` | 多用户 HTTP/WebSocket API 服务 | 可选（远端模式） |

两种模式：**Mode 1 本地开发**（`pip install openhands-sdk openhands-tools`，单进程、`LocalWorkspace`，"Everything runs in one process"）；**Mode 2 生产/沙箱**（全部四包，`DockerWorkspace`/`RemoteAPIWorkspace` 自动在容器里拉起 agent-server）。关键结论【直接证据】：**"Same agent code works in both modes—just swap the workspace type"**——同一份 Agent 代码换 workspace 参数即可从进程内切换到远端沙箱。

#### 1.2 Agent / Conversation / LLM / Tool / Event / State 各是什么

**Agent = 无状态、完全由配置定义**【直接证据，@main [`openhands-sdk/openhands/sdk/agent/base.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/agent/base.py)】：

> `class AgentBase(...): """Abstract base class for OpenHands agents. Agents are stateless and should be fully defined by their configuration."""`

字段（同一文件）：`llm`、`tools: list[Tool]`、`mcp_config`（MCP 服务器直接挂为工具）、`filter_tools_regex`、`include_default_tools`（默认含 `FinishTool`，可显式加 `ThinkTool` 或置空）、`agent_context`（skills/上下文注入，见下）、`system_prompt`/`system_prompt_filename`。文档（[arch/agent](https://docs.openhands.dev/sdk/arch/agent.md)）称 Agent "Implements the reasoning-action loop"。

**Conversation 是工厂类，按 workspace 类型产出 Local/Remote 两个实现**【直接证据，`v1.66.0` 与 `main` 一致，[`conversation/conversation.py`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/conversation.py)】：

```python
class Conversation:
    """Factory class ... LocalConversation if workspace is local,
    RemoteConversation if workspace is remote."""

    def __new__(cls, agent, *, workspace="workspace/project", plugins=None,
                persistence_dir=None, conversation_id=None, callbacks=None,
                token_callbacks=None, hook_config=None,
                max_iteration_per_run=500, max_budget_per_run=None,
                stuck_detection=True, stuck_detection_thresholds=None,
                visualizer=DefaultConversationVisualizer, secrets=None,
                delete_on_close=True, tags=None, user_id=None,
                client_tools=None, observability_metadata=None, ...):
```

【解读】我们现在的「每步新建 Conversation」用法正是官方快路径；但有三个自动化关键参数值得注意：`max_iteration_per_run`（默认 500，单次 run 的迭代上限）、`max_budget_per_run`（单次 run 预算上限）、`stuck_detection`（卡死检测，[stuck-detector 指南](https://docs.openhands.dev/sdk/guides/agent-stuck-detector.md)）。另外 `delete_on_close=True` 是默认值——若我们的编排器没有显式持久化，会话关闭后轨迹默认被删【直接证据：签名默认值】。

**LLM = LiteLLM 封装的配置对象**，带 `usage_id`（计量标识）、重试与遥测，`llm.metrics.accumulated_cost` 累计成本【直接证据，[examples/01_standalone_sdk/10_persistence.py](https://github.com/OpenHands/software-agent-sdk/blob/main/examples/01_standalone_sdk/10_persistence.py) 结尾 `cost = llm.metrics.accumulated_cost`；[arch/llm](https://docs.openhands.dev/sdk/arch/llm.md)】。模型名走 LiteLLM 约定 `provider/model`。

**Tool = ToolDefinition[Action, Observation] + Executor**【直接证据，[custom-tools 指南](https://docs.openhands.dev/sdk/guides/custom-tools.md)】：三件套模式（Action 定义入参 schema、Observation 定义出参且实现 `to_llm_content` 格式化给 LLM、Executor 实现逻辑），由 `ToolDefinition.create(conv_state)` 实例化，用 `register_tool("名字", 工厂)` 注册后以 `Tool(name="名字")` 引用。内置工具：`TerminalTool`、`FileEditorTool`、`TaskTrackerTool`、`FinishTool` 等（[openhands-tools 源码](https://github.com/OpenHands/software-agent-sdk/tree/main/openhands-tools/openhands/tools)）。

**Event = 类型化 Pydantic 事件流**【直接证据，@main [`agent/base.py` 头部 import](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/agent/base.py)】：`MessageEvent`、`ActionEvent`、`ObservationEvent`、`AgentErrorEvent`、`SystemPromptEvent`、`ConversationStateUpdateEvent`、`Condensation` 等；`LLMConvertibleEvent.to_llm_message()` 可把事件还原成 LLM 消息（这也意味着**持久化的事件流可以离线重放/转换**，见 `examples/01_standalone_sdk/36_event_json_to_openai_messages.py`）。

**State = ConversationState + 执行状态机**【直接证据，@main [`conversation/state.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/state.py)】：

```python
class ConversationExecutionStatus(str, Enum):
    IDLE = "idle"          # 就绪
    RUNNING = "running"    # 处理中
    PAUSED = "paused"      # 用户暂停
    WAITING_FOR_CONFIRMATION = "waiting_for_confirmation"
    FINISHED = "finished"  # 当前任务完成
```

**AgentContext = 提示词上下文的统一容器**【直接证据，@main [`context/agent_context.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/context/agent_context.py)】：

> `"""AgentContext unifies all the contextual inputs that shape how the system extends and interprets user prompts... Repository context / Repo Skills... Runtime context... Conversation instructions... Knowledge Skills"""`

字段含 `skills`（repo 型/knowledge 型带 `trigger` 关键词触发）、`system_message_suffix`、`user_message_prefix`。即：**给 agent 注入仓库规则/领域知识，官方机制是 `AgentContext`（挂在 `Agent(agent_context=...)`），而不是拼 system prompt 字符串**【解读】。

#### 1.3 会话生命周期与协作【直接证据 + 解读】

官方时序（[arch/overview 的 sequenceDiagram](https://docs.openhands.dev/sdk/arch/overview)）：`You → Conversation.send_message → Agent → LLM 决策 → Tool 执行 → Observation → Agent → LLM（直到完成）→ 状态更新回 Conversation`。进程内典型生命周期（综合 10_persistence.py 与 convo-persistence 文档）：

1. `LLM(...)` → `Agent(llm=llm, tools=[...], agent_context=...)` → `Conversation(agent, workspace=cwd, persistence_dir, conversation_id, callbacks=[...])`；
2. `conversation.send_message(text)` 入队用户消息；`conversation.run()` 阻塞执行到 `FINISHED`；
3. 执行期间每个字段变更/事件**即时自动落盘**（见 §1.4），`callbacks` 收到每个 `Event`（可同时挂 token 级 `token_callbacks` 做流式）；
4. `del conversation` 后，用**相同的 `persistence_dir + conversation_id` 重新实例化 Conversation 即恢复全部状态**继续 `send_message/run`；
5. 成本与用量从 `llm.metrics.accumulated_cost` 读取。

#### 1.4 持久化 = 官方的"会话状态机"【直接证据】

[convo-persistence 指南](https://docs.openhands.dev/sdk/guides/convo-persistence.md) + @main [`conversation/persistence_const.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/persistence_const.py)：

```python
BASE_STATE = "base_state.json"
EVENTS_DIR = "events"
EVENT_FILE_PATTERN = "event-{idx:05d}-{event_id}.json"
```

目录结构：`<persistence_dir>/<conversation-id>/base_state.json` + `events/event-00000-<event-id>.json ...`。指南明说**自动保存**："When you modify any public field on ConversationState, the SDK automatically: detects the field change ... serializes the entire base state to base_state.json ... triggers callbacks"；事件**逐条追加**、base state 整体覆写，"state is always recoverable, even if the process crashes unexpectedly"。持久化内容【直接证据】：消息历史、Agent 配置（LLM/工具/MCP）、执行状态（状态枚举、迭代计数、卡死检测设置）、工具输出、token 统计、工作目录、已激活 skills、secrets、agent 自定义 state。

> 相关机制：暂停/恢复 [convo-pause-and-resume](https://docs.openhands.dev/sdk/guides/convo-pause-and-resume.md)；服务端分支 [convo-fork](https://docs.openhands.dev/sdk/guides/convo-fork.md)；运行中插话 [convo-send-message-while-running](https://docs.openhands.dev/sdk/guides/convo-send-message-while-running.md)。

### 2. examples/ 目录全景（@main，一句话分类）

顶层 5 组（[examples/ 目录](https://github.com/OpenHands/software-agent-sdk/tree/main/examples)）：`01_standalone_sdk`（58 个独立脚本/目录）、`02_remote_agent_server`（client-server + WebSocket）、`03_github_workflows`（CI 自动化）、`04_llm_specific_tools`（特定 LLM 的工具）、`05_skills_and_plugins`（skills/插件市场）。

**01_standalone_sdk 按主题归类**（编号即官方推荐阅读顺序；文件名逐一到自 [GitHub API 列举](https://api.github.com/repos/OpenHands/software-agent-sdk/contents/examples/01_standalone_sdk)，个别说明取自文件 docstring/文档）：

- **headless 运行 / 基础**：`01_hello_world.py`（最小可运行：LLM+Agent+Conversation+run）；`10_persistence.py`（持久化+恢复范式）；`11_async.py` / `50_async_cancellation.py`（异步与取消）；`09_pause_example.py`（暂停）；`18_send_message_while_processing.py`（运行中插话）；`48_conversation_fork.py`（分支会话）；`28_ask_agent_example.py`（不污染主线的旁路提问）。
- **工具定制**：`02_custom_tools.py`（Action/Observation/Executor 全流程）；`53_client_defined_tools.py`（客户端定义工具）；`45_parallel_tool_execution.py`（并行工具执行）；`41_task_tool_set.py`（子 agent 任务工具集）；`07_mcp_integration.py` / `08_mcp_with_oauth.py`（MCP）；`15_browser_use.py` / `38_browser_session_recording.py`（浏览器）。
- **结构化输出与规划**：`56_structured_output.py`（给任意工具挂 `response_schema`，含 FinishTool 返回类型化结果——docstring："Attach a Pydantic model to *any* tool spec and the agent must populate those fields"）；`24_planning_agent_workflow.py`（规划工作流）；`31_iterative_refinement.py`（评审-迭代精化循环）；`54_goal_completion_loop.py`（目标完成闭环）。
- **多 Agent 协作**：`25_agent_delegation.py`（委派）；`42_file_based_subagents.py`（Markdown 定义子 agent）；`52_dynamic_workflow.py`（父 agent 动态编排扇出）；`30_tom_agent.py`（Theory of Mind）；`58_ask_oracle_tool/`（Oracle 二次意见）。
- **skills / 上下文**：`03_activate_skill.py`（启用公共 skills 市场）；`14_context_condenser.py`（历史压缩）；`55_persistent_memory.py`（跨会话记忆）；`46_agent_settings.py`（Agent 设置序列化）。
- **可靠性/安全/审计**：`20_stuck_detector.py`（卡死检测）；`16_llm_security_analyzer.py` / `32_configurable_security_policy.py` / `47_defense_in_depth_security.py`（确认模式与安全策略）；`13_get_llm_metrics.py` / `21_generate_extraneous_conversation_costs.py`（成本核算）；`39_llm_fallback.py`（LLM 故障回退）；`19_llm_routing.py` / `49_switch_llm_tool.py` / `44_model_switching_in_convo.py`（模型路由/热切换）；`12_custom_secrets.py`（密钥注入）；`26_custom_visualizer.py` / `27_observability_laminar.py`（可视化与遥测）；`33_hooks/` `51_agent_hooks/` `57_prompt_hooks/`（生命周期钩子）。
- **事件流离线消费**：`36_event_json_to_openai_messages.py`（读回 `events/*.json` → `LLMConvertibleEvent.events_to_messages` → LLM 消息）。
- **杂项**：`04_confirmation_mode_example.py`、`05_use_llm_registry.py`、`06_interactive_terminal_w_reasoning.py`、`17_image_input.py`、`22_anthropic_thinking.py`、`23_responses_reasoning.py`、`29_llm_streaming.py`、`34_critic_example.py`、`35_subscription_login.py`、`37_llm_profile_store/`、`40_acp_agent_example.py`（注：编号无 43，为官方目录原状）。

**03_github_workflows**【直接证据，[目录列举](https://github.com/OpenHands/software-agent-sdk/tree/main/examples/03_github_workflows)】：`01_basic_action`（**例行维护 cron 工作流**：`workflow.yml` 可复制到 `.github/workflows/`，`agent_script.py` 接受 prompt 文件/URL/PROMPT_STRING，用 `get_default_agent(llm, cli_mode=True)` 起进程内 Conversation——**这就是官方"in-process SDK 跑 CI"的标准样例**）；`02_pr_review`（PR 审查）；`03_todo_management`（TODO 清理）；`04_datadog_debugging` / `05_posthog_debugging`（把告警/事件喂给 agent 排查）。

`02_remote_agent_server`、`04_llm_specific_tools`、`05_skills_and_plugins` 的逐文件清单未逐一抓取（GitHub API 限流），仅按仓库 README 的官方描述收录【见 Missing evidence】。

### 3. 自动化三件套

#### 3.1 Agent Server 的 HTTP API（`openhands.agent_server`，FastAPI）

**首先纠正一个前提**：不存在独立的 `OpenHands/agent-server` 仓库（访问 404）。Agent Server 是 `software-agent-sdk` 仓库内的包 [`openhands-agent-server/openhands/agent_server/`](https://github.com/OpenHands/software-agent-sdk/tree/main/openhands-agent-server/openhands/agent_server)，pip 包名 `openhands-agent-server`。以下端点均【直接证据】自 `@main` 的 [`conversation_router.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-agent-server/openhands/agent_server/conversation_router.py) 与 [`event_router.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-agent-server/openhands/agent_server/event_router.py)；客户端基准路径 `CONVERSATIONS_PATH = "/api/conversations"` 取自 [`conversation/impl/remote_conversation.py`](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/impl/remote_conversation.py)。

- **创建**：`POST /api/conversations`，body 为 `StartConversationRequest`，官方示例（router 内嵌 `START_CONVERSATION_EXAMPLES`）：
  ```json
  {"agent_settings": {"llm": {"usage_id": "your-llm-service",
      "model": "your-model-provider/your-model-name", "api_key": "..."}},
   "workspace": {"working_dir": "workspace/project"},
   "initial_message": {"role": "user", "content": [{"type": "text", "text": "Flip a coin!"}]}}
  ```
  新建返回 201，复用已有返回 200。
- **运行/控制**：`POST /{id}/run`（后台启动 run，"Start running the conversation in the background"，已运行则 409 Conflict）、`POST /{id}/pause`（等当前 LLM 调用结束后暂停）、`POST /{id}/interrupt`（立刻取消在飞请求转 paused）、`DELETE /{id}`。
- **取结果/轮询**：`GET /{id}`（`ConversationInfo`，含状态）、`GET /{id}/agent_final_response`（"Returns the text of the last agent finish message (FinishAction) or the last agent text response... empty string if not yet"）、`GET /conversations/search?status=&limit=&sort_order=`、`GET /conversations/count`。另有同步快捷端点 `POST /{id}/events/_gateway/run`（内部标注 `include_in_schema=False`），在 deadline（120s）内执行一轮并直接返回 `{"status", "final_response", "usage"}`【直接证据，event_router.py 的 `run_gateway_message`】。
- **事件**：`GET /{id}/events/search?kind=ActionEvent&source=agent&body=&timestamp__gte=`、`GET /{id}/events/count`、`GET /{id}/events/{event_id}`、`GET /{id}/events?event_ids=...`（批量，另有浏览器友好的 `POST /{id}/events/batch`）、发消息 `POST /{id}/events`（`SendMessageRequest`，带 `run` 标志可发完即跑）。
- **恢复/派生**：`POST /{id}/fork`（深拷贝事件历史，"The fork starts in idle status... run resumes from the copied state"）、`POST /{id}/condense`、`POST /{id}/goal`（+`/goal/stop`、`/goal/resume` 目标闭环）、`POST /{id}/secrets`、`POST /{id}/confirmation_policy`、`POST /{id}/security_analyzer`、`POST /{id}/ask_agent`（"Ask the agent a simple question without affecting conversation state"）、`PATCH /{id}`（改标题/tags）、`switch_llm`/`switch_profile`/`model_router` 等热切换。
- **WebSocket**：客户端连接 `{host}/sockets/events/{conversation_id}`，连接后先发 auth 帧（`{"type": "auth", <session-api-key 字段>: ...}`），服务器随即推送 `ConversationStateUpdateEvent`，断线按 1s→30s 指数退避重连【直接证据，remote_conversation.py `_client_loop`】。
- **OpenAI 兼容网关**：agent-server 还暴露 `/v1/chat/completions` 与 `/v1/responses`（[openai-gateway 指南](https://docs.openhands.dev/sdk/guides/agent-server/openai-gateway.md)，arch/overview 亦列明）。

官方还提供四种远端形态文档：[Local Agent Server](https://docs.openhands.dev/sdk/guides/agent-server/local-server.md)、[Docker Sandbox](https://docs.openhands.dev/sdk/guides/agent-server/docker-sandbox.md)、[API Sandbox](https://docs.openhands.dev/sdk/guides/agent-server/api-sandbox.md)、[OpenHands Cloud Workspace](https://docs.openhands.dev/sdk/guides/agent-server/cloud-workspace.md)；以及 warm-pool [deferred-init](https://docs.openhands.dev/sdk/guides/agent-server/deferred-init.md)（`POST /api/init`）。

#### 3.2 CLI 的非交互用法（注意：已进入维护终止）

**重大发现**：`OpenHands/OpenHands-CLI`（没有 `OpenHands/cli` 仓库）README 与官方文档都标注 **"This project is no longer actively maintained. We recommend using Agent Canvas"**（[README](https://github.com/OpenHands/OpenHands-CLI) / [headless 文档顶部 WARNING](https://docs.openhands.dev/openhands/usage/cli/headless)）【直接证据】。其非交互用法（若仍使用遗留 CLI）：

```bash
openhands --headless -t "Write unit tests for auth.py"   # 或 -f instructions.md
openhands --headless --json -t "..." > output.jsonl      # JSONL 事件流输出
openhands --resume <id> | --resume --last                # 恢复会话
openhands --always-approve                                # (=--yolo) 自动批准
```

【直接证据】headless 文档警告：**"Headless mode always runs in `always-approve` mode... `--llm-approve` is not available in headless mode"**；`--json` 每行一个事件 JSON。配置存于 `~/.openhands/`（`agent_settings.json`、`cli_config.json`、`mcp.json`）；**默认忽略 `LLM_API_KEY/LLM_MODEL/LLM_BASE_URL` 环境变量，需 `--override-with-envs`**（CLI README）。

#### 3.3 配置体系

- **SDK 本体：配置即代码 + 环境变量约定**【直接证据：所有官方示例均为 `LLM(model=os.getenv("LLM_MODEL", ...), api_key=os.getenv("LLM_API_KEY"), base_url=os.getenv("LLM_BASE_URL"))` 的 Python 对象；SDK 无 YAML/TOML 全局配置文件】。需要复用配置时官方给两个机制：[LLM Registry](https://docs.openhands.dev/sdk/guides/llm-registry.md)（按 `usage_id` 动态选择/配置）与 [LLM Profile Store](https://docs.openhands.dev/sdk/guides/llm-profile-store.md)（命名 profile 存取，agent-server 的 `switch_profile` 也基于它）。
- **Secrets**：`Conversation(secrets={...})` 注入 + [Secret Registry 指南](https://docs.openhands.dev/sdk/guides/secrets.md)；持久化状态里的 secrets 有加密（state.py 引入 `Cipher`/`cipher_context`【直接证据】）。
- **agent-server**：有自己的 settings/profile 存储层（`FileSettingsStore`、`LLMProfileStore`、`run_store`【直接证据，router imports】）。

### 4. 官方自动化案例（OpenHands 组织自己怎么用）

1. **OpenHands/automation 服务**（[github.com/OpenHands/automation](https://github.com/OpenHands/automation)，**Beta**）【直接证据 README】："Scheduled and event-driven automation execution for OpenHands Cloud... create automations that run on a schedule (cron) or in response to events (webhooks)"。FastAPI + PostgreSQL + Alembic，`dispatcher.py` 把 pending run 派发给 Agent Server 执行；具备 run history、run cost、outcome parsers、watchdog/auto-disable、GitHub/Jira/Linear/Bitbucket 事件 schema（`event_schemas/`）、自定义 webhook、Teams 回调等。镜像 `ghcr.io/openhands/automation`。README 明确分工："The Automation Service owns automation definitions, cron scheduling, webhooks, run history, dispatch... the Agent Server and software-agent-sdk execute the agent conversations"。
2. **官方可复用自动化目录**（[OpenHands/extensions](https://github.com/OpenHands/extensions) `automations/catalog/`，各含 `manifest.json`）【直接证据，目录列举】：`github-issue-to-pr`、`github-issue-triage`、`github-pr-reviewer`、`qa-changes`、`github-stale-ci-pr-closer`、`github-repo-monitor`、`github-agents-md-maintainer`、`software-factory`（文档版见 [use-cases/software-factory](https://docs.openhands.dev/openhands/usage/use-cases/software-factory.md)：四个独立自动化串「开发→审查→测试→合并」）、`upstream-fork-sync`、`incident-retrospective-drafter`、Slack/Linear/Jira/GitLab 系列等 30+。另有 74 个 skills / 11 个 plugins 的官方市场（`plugins/qa-changes` 同时是可复用 GitHub Action）。
3. **OpenHands 自己仓库里跑 OpenHands**【直接证据】：
   - [`OpenHands-CLI/.github/workflows/qa-changes-by-openhands.yml`](https://github.com/OpenHands/OpenHands-CLI/blob/main/.github/workflows/qa-changes-by-openhands.yml)：PR 打 `qa-this` 标签 → `uses: OpenHands/extensions/plugins/qa-changes@main`，参数化 `llm-model: litellm_proxy/openai/gpt-5.5`、`llm-base-url`、`max-budget: '10.0'`、`timeout-minutes: '30'`、`max-iterations: '500'`、`concurrency` 组按 PR 号去重——**预算/超时/迭代三护栏直接写进 CI 参数**。
   - 同仓库还有 `good-first-issue-labeler.yml`、`update-pr-description.yml`、`.openhands/hooks.json + hooks/on_stop.sh`（agent 钩子）等自动化工作流【直接证据，仓库文件列举；labeler 是否由 LLM 驱动未验证】。
   - `software-agent-sdk` 仓库自带 `.agents/skills/`（`manage-evals`、`sdk-release`、`verify-agent-server`（含 40+ feature-map 验收文档）、`pr-design-doc` 等 SKILL.md）【直接证据，克隆目录】——他们用「repo 内 skills」固化自家维护流程，让 agent 按 SKILL.md 执行发布/验证/评测管理。
4. **官方 GitHub Actions 范例**（`examples/03_github_workflows/`，见 §2）：cron 例行维护、PR review、TODO 管理、Datadog/PostHog 告警驱动调试【直接证据】。`01_basic_action` 的 [README](https://github.com/OpenHands/software-agent-sdk/blob/main/examples/03_github_workflows/01_basic_action/README.md) 给出建议用例：依赖更新 PR、测试覆盖补强、README 刷新、lint 修复、死链检查开 issue。
5. **产品化文档**：[Automations Overview](https://docs.openhands.dev/openhands/usage/automations/overview.md)、[Creating Automations](https://docs.openhands.dev/openhands/usage/automations/creating-automations.md)、[Event-Based Automations（自定义 webhook）](https://docs.openhands.dev/openhands/usage/automations/event-automations.md)、预置自动化 [Issue→PR](https://docs.openhands.dev/openhands/usage/agent-canvas/prebuilt/issue-to-pr.md) 等——即「Automate 视图 + cron/webhook + sandbox」是官方产品化的自动化闭环。

### 5. 对比与建议：进程内 SDK vs agent-server HTTP；task.json vs 官方 persistence

**进程内 LocalConversation（我们现状）**【解读 + 直接证据佐证】：
- 优点：零部署、低延迟、编排器与 agent 同进程可直接传 Python 对象（回调拿事件、拿 metrics）；官方 CI 样例（`agent_script.py`）就是这个模式；不给 `TerminalTool`/`FileEditorTool` 就天然实现"AI 无 shell"。
- 局限：与编排器同生命周期（进程崩了会话执行也断，尽管磁盘状态可恢复后**由下一次 run 续跑**——注意 SDK 没有进程内"自动续跑"守护，恢复动作由调用方重新实例化触发【解读】）；无隔离；并发受单进程限制。

**agent-server HTTP 方式**：
- 优点：执行与编排解耦（崩了可重连：WS 指数退避重连 + 服务端持久化）、可用 Docker 沙箱隔离、天然多用户/多任务并发、有 fork/condense/goal/ask_agent 等运维端点、还有 OpenAI 兼容网关和 warm-pool。
- 成本：多一个服务与认证面（`X-Session-API-Key` 类 auth，feature-map F02【来源：仓库 `.agents/skills/verify-agent-server/references/feature-map/` 目录存在 F02-auth-and-sessions.md，内容未读】），运维复杂度上升。
- **迁移是平滑的**：同一份 Agent 代码只换 `workspace` 参数（`LocalWorkspace` → `DockerWorkspace`/`APIRemoteWorkspace`），`Conversation` 自动变 `RemoteConversation`【直接证据，conversation.py 分支逻辑 + arch/overview "just swap the workspace type"】。

**task.json 状态机 vs 官方 conversation persistence/resume**：
- 重叠面：task.json 里凡是「会话级」的状态（当前步骤、迭代计数、token/成本、消息历史）官方 `base_state.json + events/*.json` 已原生覆盖，且崩溃安全（字段级自动落盘 + 事件 append-only）【直接证据】。
- 不重叠面：任务级业务状态（步骤 DAG、构建/测试的确定性结果、产出物指针）官方不管，仍应留在编排器；官方机制管的是"每个会话本身可恢复、可审计、可续聊"。
- 值得吸收的官方机制清单：`ConversationExecutionStatus` 枚举语义（idle/running/paused/waiting_for_confirmation/finished）、`(conversation_id, persistence_dir)` 恢复协议、`max_iteration_per_run/max_budget_per_run/stuck_detection` 护栏、callbacks/token_callbacks 事件管道、`llm.metrics.accumulated_cost` 成本口径、事件离线重放（36 号示例）、`response_schema` 结构化产出、`AgentContext` 管理上下文注入。

#### 对我们流水线的可落地建议（≤5 条）

1. **给每个任务一个稳定的 `conversation_id` + `persistence_dir`，跨步骤复用会话而不是"每步新建后即弃"**。官方恢复协议（重新 `Conversation(agent, persistence_dir=..., conversation_id=...)`）可直接把"步骤 N 失败重试/人工介入后续跑"变成 SDK 原生能力，task.json 只需记 `(conversation_id, persistence_dir, execution_status)`。注意显式设置 `delete_on_close=False`（默认 True 会删轨迹）。
   采纳成本：**低**（编排器改构造参数 + 状态字段映射，~半天）。
2. **用官方三护栏替代自研循环/预算上限**：`max_iteration_per_run`（官方 CI 默认 500，`qa-changes` action 亦用 500）、`max_budget_per_run`（美元预算）、`stuck_detection(+thresholds)`；再叠加 `callbacks` 里对 `AgentErrorEvent` 的处理。task.json 中自研的"最大轮次/花费"逻辑可逐条映射删除。
   采纳成本：**低**（构造参数级改动，~2 小时）。
3. **用 `response_schema` 让步骤产出结构化结论**：给 `FinishTool` 挂 `params={"response_schema": <我们的判定模型>}`（字段如 `diagnosis/root_cause/fix_applied/verification_status`），或给自定义工具挂强制注解字段（官方示例连 `TerminalTool` 每条命令都强制带 `purpose/expected_outcome`）。这把"AI 结果→下游确定性代码"的接口从文本解析升级为 Pydantic 校验，参考 `examples/01_standalone_sdk/56_structured_output.py`。
   采纳成本：**低-中**（定义若干 schema + 结果读取路径改造，~1 天）。
4. **建立官方口径的事件与成本审计**：`callbacks=[...]` 收 `LLMConvertibleEvent` 落盘为 JSONL（或直接读 `events/*.json` + `LLMConvertibleEvent.events_to_messages`），每次 run 结束把 `llm.metrics.accumulated_cost` 与 token usage 写进 task.json/日志。排障时"重放事件流"比翻进程日志可靠得多（官方 36 号示例即此用途）。
   采纳成本：**低**（~半天）。
5. **把确定性构建/测试包装成自定义 Tool（可选放权），并为远端化预留 workspace 切换**：按 Action/Observation/Executor 三件套（02 号示例）实现 `BuildTool`/`TestTool`（executor 内部调用我们现有的确定性命令），既保持"确定性执行"又允许 agent 在需要时主动触发并拿到结构化 Observation；同时保持 Agent 构造不变，未来要隔离/并发时仅把 `workspace=` 换成 `DockerWorkspace(server_image="ghcr.io/openhands/agent-server:latest-python")` 即可上 agent-server 沙箱（或直接 `POST /api/conversations` + `/{id}/run` + 轮询 `agent_final_response`）。不建议现在迁 HTTP：单机流水线 + 编排器已持有状态，进程内是最优解【推断，基于两类模式官方定位】。
   采纳成本：**中**（自定义工具 ~1 天；远端化另计，建议仅做演练不切换）。

---

## Contradictions

1. **任务前提 vs 实际仓库布局**：`OpenHands/agent-server` 与 `OpenHands/cli` 仓库不存在/不对——agent-server 是 `software-agent-sdk` 内的包（`openhands-agent-server/`），CLI 仓库名为 `OpenHands/OpenHands-CLI`（[README 链接](https://github.com/OpenHands/OpenHands-CLI)；`github.com/OpenHands/cli` 抓取失败，GitHub org 内未见该名仓库）。
2. **CLI 的定位**：README/文档一边保留完整的 headless 自动化用法，一边声明 **"no longer actively maintained"**、推荐迁移 Agent Canvas——把它当作"官方当前主推的自动化入口"是过时的；官方自动化重心在 `OpenHands/automation` + `extensions` 自动化目录 + Agent Canvas。
3. **文档间默认模型名不一致**（`gpt-5.5` vs `anthropic/claude-sonnet-4-5-...`）：不同页面示例默认值不同，非实质矛盾，只影响复制粘贴。
4. **`delete_on_close` 默认 True** 与"持久化保安全"的直觉相悖：持久化只在提供 `persistence_dir` 且会话目录存在时保护数据，默认关闭行为会删除——以源码签名为准【直接证据】。

## Missing evidence

- **v1.66.0 与 main 的其余差异未逐一 diff**：仅 `conversation.py` 逐字比对过两版一致；`conversation_router.py`/`state.py`/`remote_conversation.py` 等按 main 阅读，1.66.x 应大体一致但个别端点/字段可能有增删（升级或锁版本时建议按 tag 复核）。
- `examples/02_remote_agent_server`、`04_llm_specific_tools`、`05_skills_and_plugins` 的逐文件清单与用途：GitHub API 限流未抓全，仅有 README 级描述。
- WebSocket auth 帧的 **字段名字面值**（源码中为常量 `_WEBSOCKET_SESSION_API_KEY_FIELD`，未读到其字符串值）；不影响机制描述。
- `OpenHands-CLI` 的 `good_first_issue_labeler` 是否由 LLM/agent 驱动：未验证。
- `OpenHands/automation` 派发给 agent-server 的**确切 API 契约**：仓库存在 feature-map F16-agent-server-contract.md 但未读取内容。
- OpenHands 组织是否存在名为 `automate` 的仓库：**未找到**；与自动化对应的是 `OpenHands/automation`。
- 1.66.0 的 PyPI `requires_dist` 含 `litellm<1.109`、`fastmcp<5` 等锁定，未见与我们 `Python>=3.12` 冲突项【直接证据，PyPI JSON】。

## Sources

**Kept（一手/权威）**
- software-agent-sdk 仓库（本地克隆 + GitHub）：[README](https://github.com/OpenHands/software-agent-sdk#readme)、[conversation.py @v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/conversation.py)、[agent/base.py @main](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/agent/base.py)、[conversation/state.py](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/state.py)、[persistence_const.py](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/persistence_const.py)、[remote_conversation.py](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-sdk/openhands/sdk/conversation/impl/remote_conversation.py)、[agent-server conversation_router.py](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-agent-server/openhands/agent_server/conversation_router.py)、[event_router.py](https://github.com/OpenHands/software-agent-sdk/blob/main/openhands-agent-server/openhands/agent_server/event_router.py)、[examples/](https://github.com/OpenHands/software-agent-sdk/tree/main/examples)、[10_persistence.py](https://github.com/OpenHands/software-agent-sdk/blob/main/examples/01_standalone_sdk/10_persistence.py)、[03_github_workflows/01_basic_action](https://github.com/OpenHands/software-agent-sdk/tree/main/examples/03_github_workflows/01_basic_action)、[56_structured_output.py](https://github.com/OpenHands/software-agent-sdk/blob/main/examples/01_standalone_sdk/56_structured_output.py)
- 官方文档：[arch/overview](https://docs.openhands.dev/sdk/arch/overview)、[convo-persistence](https://docs.openhands.dev/sdk/guides/convo-persistence.md)、[agent-server/overview](https://docs.openhands.dev/sdk/guides/agent-server/overview.md)、[custom-tools](https://docs.openhands.dev/sdk/guides/custom-tools.md)、[headless CLI](https://docs.openhands.dev/openhands/usage/cli/headless)、[llms.txt 索引](https://docs.openhands.dev/llms.txt)
- 自动化相关仓库：[OpenHands/automation](https://github.com/OpenHands/automation)、[OpenHands/extensions](https://github.com/OpenHands/extensions)、[OpenHands-CLI](https://github.com/OpenHands/OpenHands-CLI)、[qa-changes-by-openhands.yml](https://github.com/OpenHands/OpenHands-CLI/blob/main/.github/workflows/qa-changes-by-openhands.yml)
- 版本锚点：[PyPI openhands-sdk 1.66.0](https://pypi.org/project/openhands-sdk/1.66.0/)、[tags API（v1.66.0 存在）](https://api.github.com/repos/OpenHands/software-agent-sdk/tags)

**Rejected/deprioritized**
- `github.com/OpenHands/agent-server`（404，仓库不存在）；`github.com/OpenHands/cli`（抓取失败，非正确仓库名）
- SEO/第三方教程与博客：全部未采用，仅用官方仓库/文档/PyPI
- 旧版（V0）OpenHands 文档与 `all-hands.dev` 部分链接（仅作历史参照）

## Next steps

- 若决定吸收持久化机制：对 `v1.66.0` tag 逐一复核 `conversation_router.py`/`state.py` 与 main 的差异（一次 `git diff v1.66.0..main -- openhands-agent-server openhands-sdk/openhands/sdk/conversation` 即可）。
- 读取 `OpenHands/automation` 的 `dispatcher.py` 与 feature-map F16，确认官方"自动化→agent-server"派发契约细节，作为未来若上 agent-server 的参照。
- 跑通 `examples/01_standalone_sdk/10_persistence.py` 与 `56_structured_output.py` 于 1.66.0 环境，验证恢复协议与 response_schema 在锁版本下的行为。
