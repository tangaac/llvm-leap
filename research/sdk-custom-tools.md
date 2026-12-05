# Research: OpenHands SDK 自定义工具机制（为「受限命令执行工具」提供实现模式）

**适用版本**：`openhands-sdk` / `openhands-tools` **v1.66.0**（tag 对应 commit `8d806dc`，发布于 2026-12-02，见 [release v1.66.0](https://github.com/OpenHands/software-agent-sdk/releases/tag/v1.66.0)）。本报告所有代码结论均按该 tag 的源码核对（仓库克隆 + raw 抽查一致）。引用 permalink 一律使用 `blob/v1.66.0/` 形式。

## Summary

v1.66.0 中 SDK 自带的 shell 执行工具只有一个：`terminal` 工具（`TerminalTool` / `TerminalExecutor`，旧的 `ExecuteBash*`/`BashTool` 已更名，见矛盾一节）；其 action 的 `command` 是 **str**（整条 shell 命令交给持久 shell 会话），**不是 argv 列表**。自定义工具的官方最小模式是：`Action` + `Observation`（pydantic 模型）→ `ToolExecutor` 子类 `__call__` → `ToolDefinition[Action, Observation]` 子类 + `@classmethod create(conv_state, **params)` → `register_tool(name, cls)` → `Agent(tools=[Tool(name=..., params=...)])`；你们现有的 WorktreeEditorTool 模式与官方模式一致、**不过时**（仅注意 v1.66.0 的 `FileEditorTool.create` 已不再接收 `executor` 形参）。SDK **没有**现成的「argv 白名单受限执行」工具；要"禁 shell"就必须绕开 TerminalTool 的持久 shell 会话，自己写 executor 用 `subprocess` + argv 列表（`shell=False`）实现，网络禁用需依赖 workspace 级沙箱（如 DockerWorkspace）而非 SDK 工具层。

## Findings

### 1. SDK 自带的执行类工具：只有 `terminal`（TerminalTool）；`command` 是 str

**Claim:** v1.66.0 的 `openhands-tools/openhands/tools/` 目录下没有独立的 `bash/` 或 `execute/` 包，shell 执行工具是 `terminal/`，注册名 `TerminalTool.name == "terminal"`（类名自动转 snake_case 去掉 `_tool` 后缀）。`openhands.tools` 包公开导出面 `__all__` 中执行类工具也只有 `TerminalTool`。

**Sources:**
- [openhands-tools/openhands/tools/\_\_init\_\_.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/__init__.py)
- [openhands-tools/openhands/tools/terminal/\_\_init\_\_.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/__init__.py)
- [openhands-tools/openhands/tools/terminal/definition.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/definition.py)

**Support:** direct evidence。`__init__.py` 片段：

```python
from openhands.tools.terminal import TerminalTool
__all__ = [..., "TerminalTool", ...]
```

目录清单（v1.66.0，tools 包）：`apply_patch/ ask_oracle/ ask_user/ browser_use/ child_conversation/ conversation_mentions/ delegate/ file_editor/ gemini/ glob/ grep/ message_edit/ planning_file_editor/ preset/ project/ reaction/ task/ task_tracker/ terminal/ tom_consult/ utils/ workflow/` —— 无 bash/execute 目录（直接证据，来自 [tools 目录树](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/openhands-tools/openhands/tools)）。

**Action/Observation schema**（direct evidence，[definition.py](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/definition.py)）：

```python
class TerminalAction(Action):
    command: str          # 整条 shell 命令（str，不是 argv 列表）
    is_input: bool = False      # True 时 command 作为运行中进程的 stdin（含 C-c/C-d 等按键）
    timeout: float | None = None  # 硬超时秒数
    reset: bool = False          # 重置会话

class TerminalObservation(Observation):
    command: str | None
    exit_code: int | None        # -1 = 软超时仍在运行
    timeout: bool
    metadata: CmdOutputMetadata  # 从 PS1 解析 working_dir/py_interpreter/exit_code/pid
    full_output_save_dir: str | None  # 输出超长时完整输出落盘目录
```

`TerminalTool.create()` 形参（v1.66.0）：`conv_state, username, no_change_timeout_seconds, terminal_type("tmux"|"subprocess"|"powershell"), shell_path, executor=None, env=..., max_observation_wait_seconds=...` —— 注意它接受可选 `executor` 覆盖。工具描述按平台选 `UNIX_TOOL_DESCRIPTION` / `WINDOWS_TOOL_DESCRIPTION`（[descriptions.py](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/descriptions.py)），并向 LLM 声明"一次只跑一条命令、可用 `&&`/`;` 串联、会话持久、输出可能被截断"。

**Confidence:** high。

### 2. 自定义工具官方最小模式：ToolDefinition + ToolExecutor + create + register_tool；你们的模式正确、不过时

**Claim:** 基类是 `ToolDefinition[ActionT, ObservationT]`（`openhands.sdk.tool.tool`）与 `ToolExecutor[ActionT, ObservationT]`（抽象 `__call__(action, conversation=None)`）。`register_tool(name, factory)` 有两条路：**(a)** 传 `ToolDefinition` 实例（必须有非 None executor，成为固定实例，不支持 params）；**(b)** 传 `ToolDefinition` 子类（必须有具体 `@classmethod create(**params)`，每次 `resolve_tool` 时以 `create(conv_state=conv_state, **params)` 调用）。`Agent(tools=[Tool(name=..., params={...})])` 中 `Tool` 是 `{name, params}` spec（[spec.py](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/tool/spec.py)）；`Agent._initialize` 对每个 spec 调 `resolve_tool(spec, state)`（[agent/base.py](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/agent/base.py)）。`register_tool` 里重名只 warning 不报错（`TODO: throw exception when registering duplicate name tools`）。

**Sources:**
- [openhands-sdk/openhands/sdk/tool/tool.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/tool/tool.py)
- [openhands-sdk/openhands/sdk/tool/registry.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/tool/registry.py)（已用 raw.githubusercontent 按 tag 抽查，与克隆一致）
- [examples/01_standalone_sdk/02_custom_tools.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/examples/01_standalone_sdk/02_custom_tools.py)
- [官方文档 Custom Tools](https://docs.openhands.dev/sdk/guides/custom-tools)

**Support:** direct evidence。官方示例 `GrepTool` 即"子类覆写 create 换 executor"的范本：

```python
class GrepTool(ToolDefinition[GrepAction, GrepObservation]):
    @classmethod
    def create(cls, conv_state, terminal_executor: TerminalExecutor | None = None):
        if terminal_executor is None:
            terminal_executor = TerminalExecutor(working_dir=conv_state.workspace.working_dir)
        return [cls(description=_GREP_DESCRIPTION, action_type=GrepAction,
                    observation_type=GrepObservation, executor=GrepExecutor(terminal_executor))]

register_tool("BashAndGrepToolSet", _make_bash_and_grep_tools)   # 或 GrepTool 子类本身
tools = [Tool(name=FileEditorTool.name), Tool(name="BashAndGrepToolSet")]
agent = Agent(llm=llm, tools=tools)
```

工具名自动派生（direct evidence，tool.py）：`__init_subclass__` 里 `cls.name = _camel_to_snake(cls.__name__).removesuffix("_tool")` —— 即 `WorktreeEditorTool.name == "worktree_editor"`、`TerminalTool.name == "terminal"`。`register_tool(WorktreeEditorTool.name, WorktreeEditorTool)` + `Tool(name=WorktreeEditorTool.name)` 这对用法在 v1.66.0 完全有效（研究者确认：与官方示例对 `FileEditorTool.name` / `TerminalTool.name` 的用法一致）。

**对你们现有模式的评估**（researcher inference，基于上述源码）：
- "写 Executor 子类覆写 `__call__` + 写 ToolDefinition 子类覆写 `create(cls, conv_state)` 换 executor + `register_tool(name, cls)` + `Tool(name=...)`" —— 与官方 GrepExample/Tool System 文档同构，**正确且仍是 v1.66.0 的现行模式**。
- 注意点 1：v1.66.0 的 [`FileEditorTool.create(cls, conv_state)`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/file_editor/definition.py) **不再接收 `executor` 形参**（它内部自己构造 `FileEditorExecutor(workspace_root=...)`），所以子类 `create` 里必须自己实例化 executor 后以 `cls(action_type=..., observation_type=..., description=..., annotations=..., executor=...)` 构造，不能靠给 `super().create()` 传 executor 完成替换（若你们旧代码这么做，属于对旧版本的依赖）。
- 注意点 2：`create` 返回值必须是 `Sequence[ToolDefinition]`，否则注册路径抛 `TypeError`（registry.py direct evidence）。
- 另一条路：不注册、直接把 `ToolDefinition` 实例放进 `Agent(tools=...)` 的旧文档写法（docs 中 `Agent(tools=[BashTool.create(), ...])`）与 v1.66.0 的 `tools: list[Tool]` 类型不符，勿用（见矛盾）。

**Confidence:** high。

### 3. TerminalTool 实现细节：持久 shell 会话（tmux 或 PTY subprocess）；软/硬超时；30k 字符截断 + 完整输出落盘；无命令白名单机制

**Claim:** TerminalExecutor 在初始化时创建持久 shell 会话：Unix 上优先 tmux（libtmux，独立 socket `openhands`），tmux 不可用则回退到 **PTY 版 subprocess 后端**（`SubprocessTerminal`，模块 docstring 明言 "PTY-based terminal backend (replaces pipe-based subprocess)"，起一个交互式 bash，装自定义 PS1 输出 `###PS1JSON###` 元数据）；Windows 用 PowerShell。命令以 str 形式发送进该 shell —— **所有命令都经真实 shell 解释**，因此 TerminalTool 天然无法满足"禁 shell"。超时机制：`timeout` 字段为硬超时（观测返回 `exit_code=-1` 且不杀进程，可 `is_input`/`C-c` 跟进）；无输出默认 `NO_CHANGE_TIMEOUT_SECONDS=30` 秒进入软超时暂停。输出截断：`MAX_CMD_OUTPUT_SIZE=30000` 字符，`maybe_truncate` 保留头尾、把完整输出以 sha256 命名落盘到 `full_output_save_dir`（v1.66.0 中由 `conv_state.env_observation_persistence_dir` 提供），并在截断提示里给出文件路径与行号。安全机制：只有 (a) Python/JSON 字面量误用短路提示、(b) 会话 env 注入 + 观测密钥掩码（secret registry）、(c) `security_risk` 风险字段 + 确认策略（见第 4 条）——**没有任何命令白名单/黑名单**。

**Sources:**
- [terminal/impl.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/impl.py)
- [terminal/terminal/factory.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/terminal/factory.py)
- [terminal/terminal/subprocess_terminal.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/terminal/subprocess_terminal.py)
- [terminal/terminal/terminal_session.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/terminal/terminal_session.py)
- [terminal/constants.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/constants.py)
- [openhands-sdk/openhands/sdk/utils/truncate.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/utils/truncate.py)
- [terminal/README.md (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/README.md)

**Support:** direct evidence（各文件原文）。factory 自动探测逻辑：Windows→PowerShell；`_is_tmux_available()`（跑 `tmux -V`）→TmuxTerminal；否则警告并回退 `SubprocessTerminal`。`TerminalSession._handle_nochange_timeout_command` / `_handle_hard_timeout_command` / `_handle_completed_command` 展示三种结局；`TerminalCommandStatus = {CONTINUE, COMPLETED, INTERRUPTED, NO_CHANGE_TIMEOUT, HARD_TIMEOUT}`。轮询间隔 `MIN_POLL_INTERVAL=0.02s → POLL_INTERVAL=0.5s`，历史缓冲 `HISTORY_LIMIT=10_000` 行。tmux 池模式（`TmuxPanePool`）支持并发 pane；`TerminalTool.declared_resources` 据此声明 `"terminal:session"` 资源锁。

**Confidence:** high。

### 4. 「受限/沙箱命令」现成程度：无白名单执行器；有确定性 shell 风险分析器 + 确认策略 + workspace 级 Docker 沙箱 + tree-sitter 解析构件

**Claim:** 仓库内**未找到**"argv/命令白名单的受限 bash 工具"实现。现有的相关构件是：
1. **确定性安全分析器（放行前风险评估，不是执行闸门）**：`openhands/sdk/security/defense_in_depth/` 提供 `PatternSecurityAnalyzer`（regex 特征）与 `PolicyRailSecurityAnalyzer`（结构化规则，v1 有 `fetch-to-exec`（curl/wget 接管道）、`raw-disk-op`、`catastrophic-delete` 三条 rail，命中 → `SecurityRisk.HIGH`；无法解析的结构 → `UNKNOWN`）。底层是 tree-sitter-bash AST 视图 `_shell_ast.py`（`ShellCommand/ShellWord/ShellPipeline`，可静态解析出每条简单命令的 argv 词）。
2. **确认策略**：`confirmation_policy.py` 的 `AlwaysConfirm / NeverConfirm / ConfirmRisky(threshold=HIGH, confirm_unknown=True)`，与 `SecurityAnalyzerBase.should_require_confirmation` 配合实现"高危动作先确认"。
3. **workspace 级沙箱**：`openhands-workspace` 包提供 `docker/`、`agent_sandbox/`、`apptainer/`、`cloud/`、`remote_api/` 等后端（网络隔离需在容器/命名空间层面做，SDK 工具层没有 per-command 网络开关 —— 未找到）。
4. **命令解析构件**：`openhands.tools.terminal.utils.command` 的 `split_bash_commands(commands) -> list[str]`（tree-sitter 切分：仅按换行切分；`;`、`&&`、`||`、`|`、`&` 连接的语句**仍算一条**）、`escape_bash_special_chars`。若坚持接收 str 命令，白名单校验必须落到 AST 层（拒绝含 pipeline/命令替换/重定向的语句），仅切分不够。

**Sources:**
- [defense_in_depth/\_\_init\_\_.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/defense_in_depth/__init__.py)
- [defense_in_depth/policy_rails.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/defense_in_depth/policy_rails.py)
- [defense_in_depth/shell_semantics.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/defense_in_depth/shell_semantics.py)
- [\_shell_ast.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/_shell_ast.py)
- [confirmation_policy.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/confirmation_policy.py)
- [analyzer.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/analyzer.py)
- [risk.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/security/risk.py)
- [terminal/utils/command.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/utils/command.py)
- [openhands-workspace 目录 (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/openhands-workspace/openhands/workspace)

**Support:** direct evidence（policy_rails.py: `RAIL_FETCH_TO_EXEC/RAIL_RAW_DISK_OP/RAIL_CATASTROPHIC_DELETE`；`_FETCH_COMMANDS = frozenset({"curl","wget"})`；shell_semantics.py 的 `_SHELL_RUNNERS = {"sh","bash","dash","zsh","ksh","ash"}` 嵌套脚本追踪）。"白名单执行器不存在"为**未找到**类结论（基于 tools 目录清单 + terminal 源码全文 + security 模块清单 + 官方文档/示例检索）。

**Confidence:** high（对"存在性否定"保持 medium-high：已核对主要目录与文档，未见此类工具；不排除极边缘 PR）。

### 5. 工具 schema 生成：pydantic `model_json_schema()` → MCP 兼容化；`description` 字段即 LLM 工具描述；`prompt_guidance` 可注入系统提示

**Claim:** schema 完全从 pydantic 类生成：`ToolDefinition.to_openai_tool()/to_responses_tool()/to_mcp_tool()` 用 `self.action_type.to_mcp_schema()`，其中 `Schema.to_mcp_schema()` = `model_json_schema()` 经 `_process_schema_node` 展开 `$ref`、削平 `anyOf` 并剔除判别字段。每个 `Field(..., description=...)` 直接成为 LLM 看到的参数描述。发给 Agent 的工具描述就是 `ToolDefinition.description: str` 字段（可传任意长文本，官方 file_editor 即大段 TOOL_DESCRIPTION + 运行时拼接工作目录）。框架还会动态给 action schema 注入两个元字段：`summary`（"约 10 词的动作摘要"，总是加）与 `security_risk`（LLM 自评风险，非 readOnly 工具可启用），并把这两个字段排到 properties 最前。工具还能携带 `prompt_guidance: str`（会去重后并入系统提示 `_tool_guidance()`）、`annotations`（MCP 风格 readOnlyHint/destructiveHint 等）、`catalog_description`（面向用户的目录描述，非 LLM）。

**Sources:**
- [tool.py（to_openai_tool/_get_tool_schema/_create_action_type_with_summary/prompt_guidance）(v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/tool/tool.py)
- [schema.py（Schema.to_mcp_schema）(v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/tool/schema.py)
- [agent/base.py（`_tool_guidance` 并入 system prompt）(v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/agent/base.py)

**Support:** direct evidence。

**Confidence:** high。

### 6. 「输出落文件返回 tail」SDK 已有现成工具函数：`maybe_truncate`

**Claim:** `openhands.sdk.utils.maybe_truncate(content, truncate_after, save_dir, tool_prefix)` 超限时保留头+尾、在中间插入截断提示，并把完整输出写入 `save_dir/{tool_prefix}_output_{sha256[:8]}.txt`，提示中带文件路径与截断行号；TerminalTool 的 `full_output_save_dir=conv_state.env_observation_persistence_dir` 就是这么接的。受限工具可直接复用同一函数与同一 `conv_state` 目录。默认全局文本上限 `DEFAULT_TEXT_CONTENT_LIMIT=50_000`，terminal 用 30_000。

**Sources:** [truncate.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/utils/truncate.py)、[terminal/definition.py `to_llm_content`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/definition.py)。

**Support:** direct evidence。**Confidence:** high。

## Contradictions

1. **官方文档 vs v1.66.0 代码的工具命名**：[docs Custom Tools](https://docs.openhands.dev/sdk/guides/custom-tools) 的"Built-in Tools"小节仍写 `from openhands.tools import BashTool` / `BashExecutor` / `execute_bash_tool`，而 v1.66.0 代码只有 `TerminalTool`/`TerminalExecutor`/`terminal`；[terminal/README.md](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/README.md) 明确注明 "`TerminalAction` and `TerminalObservation` replace the deprecated `ExecuteBashAction` and `ExecuteBashObservation` (which will be removed in version 1.5.0)"。结论：文档滞后，以代码为准（本报告按 v1.66.0 代码）。
2. **文档示例 `Agent(tools=[BashTool.create(), ...])` 直接传 ToolDefinition 实例** vs v1.66.0 `AgentBase.tools: list[Tool]`（`{name, params}` spec，`_initialize` 里经 `resolve_tool` 实例化）。同样以 v1.66.0 代码为准：应传 `Tool(name=...)`。
3. **超时文案差异（内部小口径）**：`TerminalAction.timeout` 字段描述说无输出 30 秒（`NO_CHANGE_TIMEOUT_SECONDS=30`）后暂停确认，而 `UNIX_TOOL_DESCRIPTION` 文案写 "after 10 seconds"。两者均来自 v1.66.0 源码，属于文档字符串不一致；实际常量以 constants.py 的 30 秒为准（direct evidence 冲突，未强行裁决）。

## Missing evidence

- **未找到**：SDK 内置任何"argv 白名单 / deny-list 命令过滤"的执行工具或 executor 钩子（terminal 执行路径全文无此类代码）。
- **未找到**：工具层/executor 层的网络禁用机制（无 per-command 网络开关）；"禁网络"只能依赖 workspace 沙箱（docker/命名空间）或外部包装器，SDK 文档与代码均未见现成参数。
- **未验证**：本环境无 shell，无法实际 `pip install openhands-sdk==1.66.0` 做运行验证；但核心文件（registry.py、terminal/definition.py）已用 v1.66.0 tag 的 raw 内容抽查，与克隆（main，2026-12 初）一致。其余文件引用均为 tag permalink。
- 测试佐证：`tests/tools/terminal/` 含 `test_literal_arg_guard.py`、`test_observation_truncation.py`、`test_secrets_masking.py` 等（[测试目录](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/tests/tools/terminal)），可作为上述行为存在的旁证；未逐文件核对内容。

## Sources

**Kept:**
- [v1.66.0 release](https://github.com/OpenHands/software-agent-sdk/releases/tag/v1.66.0) — 锚定版本/commit 8d806dc
- [openhands/tools/terminal/definition.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/definition.py) — Action/Observation schema、create 签名、register
- [openhands/tools/terminal/impl.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-tools/openhands/tools/terminal/impl.py) — executor 执行路径、掩码、reset、无白名单
- [terminal/terminal/factory.py + subprocess_terminal.py + terminal_session.py + constants.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/openhands-tools/openhands/tools/terminal) — 后端选择、PTY、超时/截断常量
- [openhands/sdk/tool/tool.py + registry.py + spec.py + schema.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/openhands-sdk/openhands/sdk/tool) — 基类/注册/解析/schema 生成
- [openhands/sdk/security/（analyzer/confirmation_policy/risk/defense_in_depth/shell_parser/_shell_ast）(v1.66.0)](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/openhands-sdk/openhands/sdk/security) — 风险分析与确认策略
- [examples/01_standalone_sdk/02_custom_tools.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/examples/01_standalone_sdk/02_custom_tools.py) — 官方最小自定义工具范本
- [docs.openhands.dev/sdk/guides/custom-tools](https://docs.openhands.dev/sdk/guides/custom-tools) — 官方文档（Step1-4 模式）
- [openhands/sdk/utils/truncate.py (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/utils/truncate.py) — 输出落盘/截断
- [openhands-workspace/openhands/workspace (v1.66.0)](https://github.com/OpenHands/software-agent-sdk/tree/v1.66.0/openhands-workspace/openhands/workspace) — docker 等沙箱后端

**Rejected/deprioritized:**
- [DeepWiki Tools Package 页](https://deepwiki.com/OpenHands/software-agent-sdk/2.2-tools-package-(openhands-tools)) — 第三方二手总结，仅用于发现，未作证据
- khiwniti/openhands-agent-sdk 镜像仓库 — 非官方 fork，弃用
- docs 里 `BashTool` 命名片段 — 与 v1.66.0 代码矛盾，仅作滞后证据保留

## Next steps

- 若需要网络硬隔离：调研 `DockerWorkspace`（openhands-workspace/docker）的启动参数与 `--network none`/自定义网桥能力，确认与你们流水线的本地 LLVM worktree 挂载方式兼容。
- 若坚持 str 命令而非 argv：细读 `_shell_ast.py` 的简单命令遍历 API（私有视图 `ShellCommand/ShellWord`），设计"每条简单命令的 argv[0] 都须命中白名单"的 AST 级校验，并补 tree-sitter 解析失败一律拒绝的策略与单测。
- 参考 `tests/tools/terminal/test_literal_arg_guard.py` 的写法为白名单拒绝路径写单测。

---

# 我们受限命令工具的实现骨架建议

设计原则：**不经过任何 shell**（不用 TerminalExecutor/tmux），executor 直接 `subprocess.Popen(argv, shell=False)`；白名单按 argv 前缀校验；超时杀进程组；输出写临时文件、经 `maybe_truncate` 落盘并返回 tail；拒绝时返回 `is_error=True` 的结构化提示（模仿 terminal 的 `_LITERAL_ARG_HINT_TEMPLATE` 风格引导模型自我纠正）。完全复用你们 WorktreeEditorTool 的"Executor 子类 + Tool 子类覆写 create + register_tool + Tool(name=...)"模式。

### 类结构

```python
# restricted_shell.py（你们的流水线包内）
from collections.abc import Sequence
from typing import TYPE_CHECKING, ClassVar
import os, re, signal, shutil, subprocess, tempfile
from pydantic import Field
from openhands.sdk.llm import TextContent
from openhands.sdk.tool import (
    Action, Observation, ToolAnnotations, ToolDefinition, ToolExecutor, register_tool,
)
from openhands.sdk.utils import maybe_truncate
# 可选：输出上限对齐 terminal 工具
MAX_OUTPUT = 30000

if TYPE_CHECKING:
    from openhands.sdk.conversation.state import ConversationState


# ── 1. Action：argv 列表，天然"禁 shell" ─────────────────────────────
class RestrictedShellAction(Action):
    argv: list[str] = Field(
        description=("Exact argv to execute WITHOUT any shell. argv[0] must be one "
                     "of the allowlisted executables (e.g. ninja, llvm-lit, python3 "
                     "running an allowlisted update_*_test_checks.py). No pipes, no "
                     ";/&&, no redirection, no command substitution, no network "
                     "tools, no git.")
    )
    timeout: float = Field(default=600, ge=1, le=3600,
                           description="Hard timeout in seconds; process group is killed on expiry.")
    # 注意：框架会自动注入 summary 字段；如启用 risk 预测还会注入 security_risk。

class RestrictedShellObservation(Observation):
    argv: list[str]
    exit_code: int | None = None      # None = 超时被杀/被拒绝
    timed_out: bool = False
    full_output_file: str | None = None   # 可从 tail 提示中解析；也可自己填
    rejected_reason: str | None = None

    @property
    def to_llm_content(self) -> Sequence[TextContent]:
        # self.text 由 content 中的 TextContent 拼出；is_error 时基类自动加错误头
        return [TextContent(text=self.text)]


# ── 2. 白名单规则（数据驱动，便于流水线配置） ─────────────────────────
# 规则语义：exe 命中 basename 后，其余 argv 逐段校验
ALLOWED_RULES = {
    "ninja":     {"args": "any"},
    "llvm-lit":  {"args": "any"},
    "python3":   {"args": "script",   # 仅允许跑白名单脚本
                  "scripts": [r"^.*/update_\w*_test_checks\.py$"]},
    # 显式不包含：bash/sh、git、curl/wget/ssh、pip、rm、sudo …（默认全拒）
}
PINNED_PATHS = {  # 可选：把 exe 钉到绝对路径，防 PATH 劫持
    "ninja": "/usr/bin/ninja", "llvm-lit": "/usr/local/bin/llvm-lit",
    "python3": "/usr/bin/python3",
}

def check_whitelist(argv: list[str]) -> str | None:
    """返回拒绝原因；None=放行。"""
    if not argv or any(not isinstance(a, str) or not a for a in argv):
        return "argv must be a non-empty list of non-empty strings"
    exe = os.path.basename(argv[0])
    rule = ALLOWED_RULES.get(exe)
    if rule is None:
        return f"executable {argv[0]!r} is not allowlisted; allowed: {sorted(ALLOWED_RULES)}"
    # 防 PATH 劫持：解析实际路径并与钉死路径比对
    resolved = shutil.which(argv[0]) if os.path.sep not in argv[0] else argv[0]
    pinned = PINNED_PATHS.get(exe)
    if pinned and resolved != pinned:
        return f"{exe} resolved to {resolved!r}, expected {pinned!r}"
    if rule["args"] == "any":
        # 追加黑名单兜底：argv 里不允许再出现解释器/git/网络工具等
        banned = {"sh","bash","dash","zsh","git","curl","wget","ssh","nc","pip","pip3","rm","sudo"}
        rest = [os.path.basename(a) for a in argv[1:]]
        if banned & set(rest):
            return f"arguments reference banned executables: {sorted(banned & set(rest))}"
        return None
    if rule["args"] == "script":
        for cand in argv[1:]:
            if cand.endswith(".py"):
                if not any(re.match(p, cand) for p in rule["scripts"]):
                    return f"script {cand!r} is not allowlisted"
        return None
    return "unhandled rule"
```

### Executor

```python
class RestrictedShellExecutor(ToolExecutor[RestrictedShellAction, RestrictedShellObservation]):
    def __init__(self, working_dir: str, full_output_save_dir: str | None = None):
        self._working_dir = working_dir
        self.full_output_save_dir = full_output_save_dir

    def __call__(self, action, conversation=None) -> RestrictedShellObservation:
        reason = check_whitelist(action.argv)
        if reason:                                   # 硬闸门：拒绝即不启动进程
            return RestrictedShellObservation(
                argv=action.argv, is_error=True, rejected_reason=reason,
                content=[TextContent(text=f"Rejected: {reason}")],
            )

        with tempfile.TemporaryFile("w+", encoding="utf-8", errors="replace") as out:
            proc = subprocess.Popen(
                action.argv, shell=False,               # 禁 shell 的核心
                cwd=self._working_dir,
                stdout=out, stderr=subprocess.STDOUT,
                stdin=subprocess.DEVNULL,               # 禁交互
                env=_hardened_env(),                    # 去代理/凭据类变量（弱网络抑制）
                start_new_session=True,                 # 独立进程组，便于整组击杀
            )
            try:
                proc.wait(timeout=action.timeout)
                exit_code, timed_out = proc.returncode, False
            except subprocess.TimeoutExpired:
                os.killpg(proc.pid, signal.SIGKILL)     # 杀整组（ninja 会派生子进程）
                proc.wait()
                exit_code, timed_out = None, True
            out.seek(0); full = out.read()

        tail = maybe_truncate(full, truncate_after=MAX_OUTPUT,
                              save_dir=self.full_output_save_dir,   # 完整输出落盘
                              tool_prefix="restricted_shell")
        return RestrictedShellObservation(
            argv=action.argv, exit_code=exit_code, timed_out=timed_out,
            content=[TextContent(text=tail)],
        )

def _hardened_env() -> dict[str, str]:
    env = {k: v for k, v in os.environ.items()
           if not k.lower().startswith(("http_proxy", "https_proxy", "npm_token"))}
    env.pop("GIT_ALLOW_PROTOCOL", None)
    return env
```

### Tool 子类（与 WorktreeEditorTool 同构）

```python
class RestrictedShellTool(ToolDefinition[RestrictedShellAction, RestrictedShellObservation]):
    catalog_description: ClassVar[str] = "Run allowlisted build/test commands."

    @classmethod
    def create(cls, conv_state: "ConversationState", **params) -> Sequence["RestrictedShellTool"]:
        working_dir = conv_state.workspace.working_dir
        executor = RestrictedShellExecutor(
            working_dir=working_dir,
            full_output_save_dir=conv_state.env_observation_persistence_dir,  # 同 terminal 落盘目录
        )
        description = (
            "Run a build/test command WITHOUT a shell. Only these argv[0] are allowed: "
            "ninja, llvm-lit, python3 running update_*_test_checks.py. "
            "No shell syntax, no network, no git. Output is truncated; the full log "
            f"path is returned when clipped. Working directory: {working_dir}."
        )
        return [cls(
            action_type=RestrictedShellAction,
            observation_type=RestrictedShellObservation,
            description=description,                       # LLM 看到的工具描述
            annotations=ToolAnnotations(title="restricted_shell", readOnlyHint=False,
                                        destructiveHint=False, idempotentHint=False,
                                        openWorldHint=False),   # openWorldHint=False：封闭世界
            executor=executor,
        )]

register_tool(RestrictedShellTool.name, RestrictedShellTool)   # name == "restricted_shell"
```

### 流水线接入（develop 步）

```python
tools = [
    Tool(name=FinishTool.__name__),
    Tool(name=WorktreeEditorTool.name),
    Tool(name=RestrictedShellTool.name),          # 白名单常量放模块内即可；
    # 或经 params 传入：Tool(name="restricted_shell", params={...}) 时 create 需接受同名 kwargs
]
agent = Agent(llm=llm, tools=tools)
```

要点回顾（均对应上文 findings）：
1. **argv 而非 str** 是"禁 shell"的唯一可靠形态 —— SDK 内置 terminal 工具的 `command: str` 走持久 shell，勿复用其 executor。
2. 白名单校验放在 **executor 进入处**（进程未启动即拒绝），拒绝信息作为 `is_error` observation 回给模型（terminal 的字面量守卫即此模式）。
3. "禁网络/禁 git 写"在本工具内的保障是：白名单不含网络/git 程序 + argv 形态排除 shell 语法；**进程级网络隔离不在 SDK 能力范围内**（未找到），若需硬隔离，把整个 conversation 跑在 `DockerWorkspace`（网络关闭）或用 `unshare -n`/bwrap 作为白名单包装前缀。
4. 超时用 `Popen.wait(timeout=...)` + `killpg` 整组击杀（ninja/lit 会 fork 子进程）；输出经 `maybe_truncate(save_dir=conv_state.env_observation_persistence_dir)` 实现现成的"完整输出落盘 + tail 返回 + 文件路径提示"。
5. `openWorldHint=False` + 描述里明示白名单，可显著降低模型尝试越权的频次；如需再兜一层，可叠加 SDK 的 `ConfirmRisky` 确认策略与 `security_risk` 字段（findings #4/#5），但那属于"确认流"，不能替代 executor 硬闸门。
