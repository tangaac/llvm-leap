# 调研报告：OpenHands SDK 的预算/成本控制 API（针对 openhands-sdk==1.66.0）

> 调研对象：GitHub 组织 [OpenHands](https://github.com/OpenHands)，主仓库 `OpenHands/software-agent-sdk`（pip 包 `openhands-sdk`）。
> 结论均以 **tag `v1.66.0`**（commit `8d806dc`，即 PyPI 上最新的 1.66.0）的源码逐文件核对；次要信息标注 main 分支或版本时间线。
> 方法说明：本环境无 shell，无法本地克隆 grep；改用 GitHub raw（固定 `v1.66.0` tag）逐文件抓取 + 全文检索（budget / cost / accumulated / max_budget / MaxBudgetReached / max_iterations），并用 GitHub compare/commits API 核定版本时间线。

## 结论摘要

**有。`max_budget_per_run: float | None` 就在 `Conversation`（工厂参数）/ `LocalConversation` / `ConversationState` 上，1.66.0 完整支持**：在 `Conversation(...)` 构造时传入美元金额即可获得任务级硬上限，每步之后用「会话累计成本（含 condenser 等所有已注册 LLM）」比较，达到即把 `execution_status` 置为 `ERROR`、发出 `ConversationErrorEvent(code="MaxBudgetReached")` 并终止本轮 run（**不抛异常**）。成本经 `Telemetry → Metrics.accumulated_cost → ConversationStats（state.stats，持久化于 base_state.json）` 累计，会话结束后用 `conversation.conversation_stats.get_combined_metrics().accumulated_cost` 读总花费。agent-server 的 `max_budget_per_run` 只是把这个参数透传给同一个 `LocalConversation` 实现，本地 SDK 会话天然复用同样逻辑，无需自己实现。

**一处对任务前提的更正：`OpenHands/agent-server` 仓库不存在**（GitHub API 返回 404，验证于 2026-12）；agent-server 的代码在 `software-agent-sdk` monorepo 的 `openhands-agent-server/` 目录下（v1.66.0 起也是该 monorepo 发布的一部分）。

---

## Findings（逐问题结论）

### 1）SDK 里有没有 per-conversation/per-run 预算上限字段？在哪个类上？

**Claim：有，字段名 `max_budget_per_run`，类型 `float | None`（USD 累计上限，`None` = 不限）。它挂在 Conversation / LocalConversation / ConversationState 三层；LLM 和 Agent 上没有。适用 v1.66.0（直接验证）。**

**Sources:**
- 工厂参数：[`conversation.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/conversation.py)
- LocalConversation 参数/property/setter：[`local_conversation.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/impl/local_conversation.py)
- ConversationState 字段：[`state.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/state.py)
- LLM 无预算字段：[`llm.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/llm.py)；Agent 无预算字段：[`agent/base.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/agent/base.py)

**Support：direct evidence（v1.66.0 tag 源码）。** 关键片段：

```python
# conversation.py @ v1.66.0 —— Conversation 工厂（Local/Remote 两个 overload 都有）
max_iteration_per_run: int = 500,
max_budget_per_run: float | None = None,   # → 透传给 LocalConversation / RemoteConversation

# local_conversation.py @ v1.66.0 —— LocalConversation.__init__（注释：追加在参数表末尾，不改变既有位置参数）
# Appended at the end to avoid shifting the position of any existing positional argument.
max_budget_per_run: float | None = None,
...
# docstring:
#   max_budget_per_run: Accumulated LLM cost limit. On resume, None keeps
#       the persisted cap; a number replaces it. Assign None to the
#       conversation's max_budget_per_run property to clear a saved cap.
...
self._state = ConversationState.create(
    ...,
    max_iterations=max_iteration_per_run,
    max_budget_per_run=max_budget_per_run,
    ...
)
...
@property
def max_budget_per_run(self) -> float | None:
    """The persisted accumulated-cost limit; None means unbounded."""
    return self._state.max_budget_per_run

@max_budget_per_run.setter
def max_budget_per_run(self, value: float | None) -> None:
    with self._state:
        self._state.max_budget_per_run = value
```

```python
# state.py @ v1.66.0 —— ConversationState（持久化字段，随 base_state.json 落盘）
max_iterations: int = Field(default=500, gt=0, ...)
max_budget_per_run: float | None = Field(
    default=None,
    description="USD limit on accumulated conversation LLM cost; None means unbounded.",
)
# 工厂：ConversationState.create(..., max_budget_per_run: float | None = None)
# docstring: "None preserves a resumed state's cap and leaves new conversations unbounded."
```

层级结论：
- **Conversation（工厂）**：关键字参数，可从 `from openhands.sdk import Conversation` 直接使用（你们项目的用法完全匹配）。
- **LocalConversation**：`__init__` 参数 + 可读可写 property（写时会持久化）。
- **ConversationState**：持久化字段（`base_state.json`），这是上限的 single source of truth。
- **LLM：没有**成本预算字段（已核对 v1.66.0 `LLM` 全部 config 字段：只有 `max_input_tokens`/`max_output_tokens`、`input_cost_per_token`/`output_cost_per_token`（定价用）、`extended_thinking_budget`（思考 token 预算）等，无成本上限）。
- **Agent（AgentBase）：没有**预算字段（已核对 v1.66.0 `agent/base.py` 全部字段定义：llm/tools/mcp_config/agent_context/system_prompt*/condenser/critic/tool_concurrency_limit 等）。
- ⚠️ 命名陷阱：`Metrics.max_budget_per_task`（[metrics.py @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/utils/metrics.py) 中 `MetricsSnapshot.max_budget_per_task`）是**遗留死字段**——引入预算功能时明确说明 "`Metrics.max_budget_per_task` existed but was dead — stored/merged, never enforced"（[PR #3703](https://github.com/OpenHands/software-agent-sdk/pull/3703)）；官方文档也强调 "The legacy per-LLM `max_budget_per_task` metric is not this conversation limit"。不要往 LLM metrics 上找/设预算。

**版本时间线（Support：GitHub compare/commits API，direct evidence）：**
- SDK 侧预算 enforcement 由 [PR #3703](https://github.com/OpenHands/software-agent-sdk/pull/3703)（"feat(task): enforce a per-run cost budget for agents and sub-agents"，merge commit [`84f1f9c`](https://github.com/OpenHands/software-agent-sdk/commit/84f1f9c50fab444c3a5c7e00926f182ffaf61231)，2026-06-14 合入）引入。compare `v1.28.0...84f1f9c` → merge base = v1.28.0（**不含**）；compare `v1.29.3...84f1f9c` → status `behind`（**含**，v1.29.3 发布于 2026-06-26）。⇒ **自 v1.29.x（2026-06 下旬）起可用；v1.66.0 已直接验证包含**。确切是 v1.29.0/1.29.1/1.29.2 中哪个 tag 首次包含未逐一验证（见「未找到」）。
- 服务端/远程会话请求字段 `StartConversationRequest.max_budget_per_run` 与动态改配额（`UpdateConversationRequest`）是 2026-10-27 由 commit [`ff62a33`](https://github.com/OpenHands/software-agent-sdk/commit/ff62a333b803384751abbb7dc46fbf8af59686f1)（"feat(agent-server): set and update a per-conversation cost budget (#6257)"）和 commit [`46b1fa5`](https://github.com/OpenHands/software-agent-sdk/commit/46b1fa5cb91ada17e6ec938c7e8624a4fa19fa98)（"feat(sdk): let clients read and track the conversation budget (#6279)"）合入的——比 SDK 侧 enforcement 晚 4 个多月。**对你们的意义：只要 ≥ v1.29.x 就能用本地 `Conversation(max_budget_per_run=...)`；1.66.0 两者都有。**

**Confidence: high**（v1.66.0 直接源码验证；时间线有 API 佐证）。

### 2）成本如何累计？会话结束后怎么读总花费？

**Claim：每个 LLM 调用后由 `Telemetry` 计算成本并 `add_cost` 到该 usage_id 的 `Metrics.accumulated_cost`；会话级聚合在 `ConversationState.stats`（`ConversationStats`，按 `usage_id` → `Metrics` 映射，同一对象共享），并持久化在 `base_state.json`。结束后用 `conversation.conversation_stats.get_combined_metrics().accumulated_cost` 读总花费。**

**Sources:** [`telemetry.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/utils/telemetry.py) · [`metrics.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/utils/metrics.py) · [`conversation_stats.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/conversation_stats.py) · [官方文档 Metrics Tracking](https://docs.openhands.dev/sdk/guides/metrics)

**Support：direct evidence。**

```python
# telemetry.py @ v1.66.0 —— 每次 LLM 响应后
def on_response(self, resp, ...) -> Metrics:
    ...
    # 2) cost
    cost = self._compute_cost(resp, provider_info=provider_info)
    if cost is not None:
        self.metrics.add_cost(cost, model_name=self.model_name)
# _compute_cost 优先级：LiteLLM 代理响应头 llm_provider-x-litellm-response-cost
#   → usage.cost（>0 时）→ litellm completion_cost（模型价目表 / 自定义单价）。
# 都拿不到 → 返回 None 并 warning，本次调用不产生 cost 条目。
```

```python
# metrics.py @ v1.66.0
accumulated_cost: float   # 累计成本（≥0）
costs: list[Cost]         # 每次调用的成本记录
def add_cost(self, value, ...): self.accumulated_cost += value; self.costs.append(...)

# conversation_stats.py @ v1.66.0 —— 会话级聚合
class ConversationStats(BaseModel):
    usage_to_metrics: dict[str, Metrics]   # usage_id → 该 LLM 的 Metrics（注册时直接引用同一对象）
    def get_combined_metrics(self) -> Metrics:  # 所有 usage_id 的累计合并
        total_metrics = Metrics()
        for metrics in self.usage_to_metrics.values():
            total_metrics.merge(metrics)
        ...
```

- `ConversationState.stats: ConversationStats` 字段随状态持久化（state.py @ v1.66.0），`ConversationStats.register_llm` 在 resume 时把持久化的 metrics 回灌给 LLM registry 的 session（`session.restore_metrics(...)`），所以**跨进程 resume 后成本仍在**。
- **读取方式（官方示例）**：主 LLM 单项 `llm.metrics.accumulated_cost`；会话总计 `conversation.conversation_stats.get_combined_metrics().accumulated_cost`；按 usage_id 拆分 `conversation.conversation_stats.usage_to_metrics`（[docs 示例 13_get_llm_metrics.py / 21_generate_extraneous_conversation_costs.py](https://docs.openhands.dev/sdk/guides/metrics)）。运行中可通过 `ConversationStateUpdateEvent(key="stats")` 拿到实时更新。
- ⚠️ **对流水线很重要的告警**（docs "Reported costs and custom model names"，与 `_compute_cost` 代码一致）：累计值为 0 **不代表真的没花钱**——如果价目表查不到且未给单价，SDK 只发 warning、不加 cost 条目，预算检查将永远不会触发。**自建/代理模型（如你们 LoongArch 流水线可能用的本地 vLLM/网关）务必在 `LLM(...)` 上显式给 `input_cost_per_token` + `output_cost_per_token`（USD/token）**（两个字段在 v1.66.0 `llm.py` 中存在，direct evidence）。

**Confidence: high**。

### 3）达到预算上限时的行为：抛什么？会话怎么终止？

**Claim：不抛异常。run 循环在每个 agent step 之后检查一次（等待工具确认时不检查）；`spent >= max_budget` 且本 step 没有把任务做完（状态非 FINISHED）时，执行 `execution_status → ERROR` 并发出 `ConversationErrorEvent(source="environment", code="MaxBudgetReached", detail=...)`，随后 `break` 结束本轮 run —— `run()`/`arun()` 正常返回。没有名为 `MaxBudgetReached` 的异常类。**

**Sources:** [`local_conversation.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/impl/local_conversation.py)（run/arun 循环 + 两个私有方法）· [`conversation_error.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/event/conversation_error.py) · [docs Conversation Budgets](https://docs.openhands.dev/sdk/guides/metrics)

**Support：direct evidence（sync `run()` 与 async `arun()` 两处循环同构）。**

```python
# run 循环内（每步之后）：
if self.state.execution_status == ConversationExecutionStatus.WAITING_FOR_CONFIRMATION:
    break
budget_detail = self._budget_exceeded_detail()
if budget_detail and (
    self._state.execution_status != ConversationExecutionStatus.FINISHED
):
    self._emit_run_limit_error("MaxBudgetReached", budget_detail)
    break

def _budget_exceeded_detail(self) -> str | None:
    """Error detail if the run has hit its cost budget, else None.
    Bounds total spend across all of the run's LLMs (agent, condenser, ...),
    complementing the iteration cap which only bounds step count."""
    max_budget = self.max_budget_per_run
    if max_budget is None:
        return None
    spent = self.conversation_stats.get_combined_metrics().accumulated_cost
    if spent < max_budget:      # 触发条件：spent >= max_budget
        return None
    return (f"Agent reached maximum budget limit "
            f"(${max_budget:.4f}); accumulated cost ${spent:.4f}.")

def _emit_run_limit_error(self, code: str, detail: str) -> None:
    """Mark the run failed with a run-limit ConversationErrorEvent."""
    logger.error(detail)
    self._state.transition(ConversationExecutionStatus.ERROR, code)
    self._on_event(ConversationErrorEvent(source="environment", code=code, detail=detail))
```

行为要点（docs 与代码互相印证，direct evidence）：
- **事件而非异常**：`ConversationErrorEvent` 字段为 `code`/`detail`/`classification`；"Conversation-level failure that is NOT sent back to the LLM"。在回调里判 `event.code == "MaxBudgetReached"`，或在 run() 返回后判 `conversation.state.execution_status == ConversationExecutionStatus.ERROR`。`ConversationErrorEvent` 导入路径：`from openhands.sdk.event.conversation_error import ConversationErrorEvent`（v1.66.0 中的实际 import，见 event_service.py）。
- **收尾 step 的宽容**：如果触顶的那一步恰好完成了任务（状态 FINISHED），不报错、保持 `finished`（含轻微超额）；docs: "A step that finishes the task keeps `finished` status, including when it overshoots."
- **允许超额（soft-after-the-fact）**：检查在 step 之后，单步的 LLM 调用不会被截断，最终花费可超上限（"An LLM call or step can overshoot the budget"）。要更紧的硬截止需另配更小的 `max_iteration_per_run` 或外部定时取消（`interrupt()`）。
- **预算跨 run 累计**：同一 conversation 再次 `run()` 不重置累计值（docs: "Starting another run does not reset that cost"）——上限是会话级的，不是单轮的。

**Confidence: high**。

### 4）与 `max_iteration_per_run` 的关系；官方推荐的任务级成本控制方式

**Claim：两者是同一套 "run limit" 机制（共用 `_emit_run_limit_error`），互补关系——iteration cap 只限步数，budget 限美元总额；官方推荐就是「创建 Conversation 时同时给 `max_iteration_per_run` 和 `max_budget_per_run`」。**

**Sources:** [`local_conversation.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/impl/local_conversation.py) · [`state.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/state.py) · [docs Conversation Budgets](https://docs.openhands.dev/sdk/guides/metrics) · [PR #3703](https://github.com/OpenHands/software-agent-sdk/pull/3703)

**Support：direct evidence。** 迭代上限路径（与预算路径逐行同构）：

```python
if iteration >= self.max_iteration_per_run:
    # If the agent finished on this final iteration, preserve FINISHED...
    if self._state.execution_status == ConversationExecutionStatus.FINISHED:
        break
    error_msg = (f"Agen...")            # "…maximum iteration…" 文案
    self._state.transition(ConversationExecutionStatus.ERROR, "maximum iterations reached")
    self._on_event(ConversationErrorEvent(
        source="environment", code="MaxIterationsReached", detail=error_msg))
    break
```

- 默认值：`Conversation(max_iteration_per_run=500)`；state 字段 `max_iterations: int = Field(default=500, gt=0)`。
- 官方推荐（docs "Conversation Budgets" 原文）：**任务级成本控制 = `Conversation(max_budget_per_run=USD)`**；并说明该值与「所有已注册 LLM（含 condenser）的累计成本」比较、跨 run 不重置、持久化于 `base_state.json`；`_budget_exceeded_detail` 的 docstring 也写明它是 iteration cap（"only bounds step count"）的互补。PR #3703 的动机陈述同样指出此前 "A run was bounded only by the iteration cap, which limits step count but not spend"。
- 生命周期语义（docs，direct evidence）：
  - 重开本地会话时**省略或传 `None` = 保留已保存上限；传数字 = 覆盖**；`conversation.max_budget_per_run = None` 可清除并持久化。
  - fork 默认保留上限、成本清零（`ForkConversationRequest.reset_metrics` 默认 True；False 则继承成本）。

**Confidence: high**。

### 5）agent-server 的 `max_budget_per_run` 在哪实现？本地 SDK 会话能否复用？

**Claim：能，而且就是同一份代码。agent-server 没有任何独立的预算实现——它只是把 `StartConversationRequest.max_budget_per_run` 一路透传给 `LocalConversation(..., max_budget_per_run=...)`；本地进程内 Conversation 走的正是同一个类。另外：`OpenHands/agent-server` 独立仓库不存在（404），agent-server 代码在 `software-agent-sdk` monorepo 的 `openhands-agent-server/` 下。**

**Sources:** [`models.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/models.py) · [`conversation_service.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/conversation_service.py) · [`event_service.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/event_service.py) · [`conversation_router.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/conversation_router.py) · [`request.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/request.py)

**Support：direct evidence。数据流（v1.66.0）：**

```
POST /api/conversations  (StartConversationRequest.max_budget_per_run,
                          Field(gt=0, allow_inf_nan=False)，"When reached, the run stops
                          with a MaxBudgetReached error. None disables the check.")
  └→ ConversationService.start_conversation
       └→ _launch_prepared_conversation(..., max_budget_per_run=request.max_budget_per_run)
            └→ _start_event_service(...) → EventService(initial_max_budget_per_run=...)
                 └→ LocalConversation(..., max_budget_per_run=self.initial_max_budget_per_run, ...)
                      └→ ConversationState.create(..., max_budget_per_run=...)   # base_state.json 落盘
                           └→ run 循环 _budget_exceeded_detail / MaxBudgetReached   # 见问题 3

PATCH /api/conversations/{id}  (UpdateConversationRequest.max_budget_per_run,
                                gt=0, allow_inf_nan=False；"send `null` to remove the limit")
  └→ ConversationService.update_conversation:
       budget_updated = "max_budget_per_run" in request.model_fields_set   # 区分「没传」和「显式 null」
       └→ event_service.set_max_budget_per_run(v)
            └→ setattr(conversation, "max_budget_per_run", v)  # 持有 state 锁，"taking effect from its next step"
```

- 字段定义：`_ConversationInfoBase.max_budget_per_run`（`ConversationInfo` 回显，"Hard cost ceiling in USD for the conversation's accumulated LLM cost"）；`StoredConversation` 刻意**不**把它放进 `meta.json`（"The same holds for the conversation budget"），budget 的 single source of truth 是 `base_state.json`；`StoredConversation` 落盘时也 `exclude={"max_budget_per_run", ...}`。
- **子会话继承**：server 侧 "A child spends under the same cap as its parent"——`start_child_conversation` 把父会话的 `max_budget_per_run` 传给子会话（conversation_service.py）。
- **RemoteConversation 客户端**（`remote_conversation.py` @ v1.66.0）：构造参数 `max_budget_per_run: float | None = None` 会随 `StartConversationRequest` 发给服务端；`RemoteState.max_budget_per_run` 是只读 property（从会话信息读取），与 LocalConversation 的可写 property 不同——**远程模式下改配额要走 `PATCH /api/conversations/{id}`，不能直接赋值**。
- **复用结论（researcher inference，基于上述同构证据）**：本地 SDK 会话与 server 的差别只在「谁替你把参数传进 LocalConversation」，预算检查/成本累计逻辑 100% 相同；因此**无需**把 agent-server 的逻辑抄一份。

**Confidence: high**（逐文件直接读取）。

---

## 对我们 agent.py 的可落地接线建议（伪代码）

针对现状：`from openhands.sdk import Agent, AgentContext, Conversation, LLM, Tool`，每步骤新建进程内 `Conversation`。改动最小、收益最大的接法：

```python
# agent.py（伪代码，openhands-sdk==1.66.0）
from openhands.sdk import Agent, Conversation, LLM, Tool
from openhands.sdk.event.conversation_error import ConversationErrorEvent
from openhands.sdk.conversation.state import ConversationExecutionStatus

def run_step(task_id: str, prompt: str, *, budget_usd: float, max_iters: int = 120):
    # 1) LLM：自建/代理模型必须给单价，否则 cost 算不出来 → accumulated_cost 恒 0 → 预算永不触发
    llm = LLM(
        usage_id=f"loongarch-{task_id}",
        model=PIPELINE_MODEL,
        api_key=API_KEY,
        input_cost_per_token=IN_USD_PER_TOKEN,    # e.g. 0.000003
        output_cost_per_token=OUT_USD_PER_TOKEN,  # e.g. 0.000015
    )
    agent = Agent(llm=llm, tools=[Tool(name=TerminalTool.name), ...])

    # 2) 收集终止原因：预算/迭代上限不抛异常，靠事件上报
    stop_reasons: dict[str, str] = {}
    def on_event(e) -> None:
        if isinstance(e, ConversationErrorEvent):
            stop_reasons[e.code] = e.detail   # "MaxBudgetReached" | "MaxIterationsReached" | ...

    # 3) 创建会话：预算硬上限就在这里
    conv = Conversation(
        agent=agent,
        workspace=f"workspaces/{task_id}",
        persistence_dir=f"workspace/conversations/{task_id}",
        max_iteration_per_run=max_iters,   # 步数保险丝（默认 500，建议按任务收紧）
        max_budget_per_run=budget_usd,     # ← 任务级 USD 硬上限（累计口径，含 condenser 等全部 LLM）
        callbacks=[on_event],
    )

    # 4) 运行：超限时 run() 正常返回（status=ERROR + MaxBudgetReached 事件），不抛异常
    conv.send_message(prompt)
    conv.run()

    # 5) 结算与判定
    spent = conv.conversation_stats.get_combined_metrics().accumulated_cost
    status = conv.state.execution_status          # FINISHED / ERROR / ...
    if "MaxBudgetReached" in stop_reasons:
        return StepResult(ok=False, reason="budget_exceeded",
                          spent=spent, detail=stop_reasons["MaxBudgetReached"])
    if "MaxIterationsReached" in stop_reasons:
        return StepResult(ok=False, reason="iteration_limit", spent=spent)
    if status is not ConversationExecutionStatus.FINISHED:
        return StepResult(ok=False, reason=f"status={status}", spent=spent)
    return StepResult(ok=True, spent=spent)

    # 6) conv.close() 按 delete_on_close 语义清理（持久化已随每步落盘 base_state.json + events/）
```

接线注意点（均有上文源码/文档依据）：
1. **你们「每步骤一个新 Conversation」的模式**：预算天然就是 per-task 的，直接传 `max_budget_per_run` 即可；不要复用同一个 conversation 跑多个 task，否则累计成本会跨任务叠加（预算不随 `run()` 重置）。
2. **成本可计算性是预算生效的前提**：对未知价目的自建端点务必给 `input_cost_per_token/output_cost_per_token`；上线后可用 `conv.conversation_stats.get_combined_metrics().accumulated_cost == 0 且有真实调用` 作为「成本统计失效」的自检信号。
3. **硬上限 ≠ 精确截止**：检查发生在每步之后，单步可能超额；对超支敏感的步骤把 `max_iteration_per_run` 调小（如 60–120）并接受少量 overshoot，或在回调里发现趋势后调用 `conv.interrupt()` 主动截断。
4. **resume 语义**（若改为跨步骤复用持久会话）：重开时省略/`None` = 保留旧上限，传数字 = 覆盖，`conv.max_budget_per_run = None` = 清除；fork 默认保留上限、成本清零。
5. **不要碰 `Metrics.max_budget_per_task`**（遗留死字段，从不生效）。
6. **若将来切到 agent-server / RemoteConversation**：同样在创建时传 `max_budget_per_run`；运行中调整用 `PATCH /api/conversations/{id}`（`UpdateConversationRequest`，显式 `null` 移除上限）；远程的 `conversation.max_budget_per_run` 是只读回显。

---

## Contradictions（矛盾与已澄清项）

- **Issue #5561（2026-10-07，open）声称 "`StartConversationRequest` 无可设预算"**，而 v1.66.0 的 `StartConversationRequest.max_budget_per_run` 存在。澄清：非矛盾而是时间线——该字段 2026-10-27 才由 PR #6257/#6279 加入（commits API 佐证）；issue 早于该提交。来源：[issue #5561](https://github.com/OpenHands/software-agent-sdk/issues/5561)、[commit ff62a33](https://github.com/OpenHands/software-agent-sdk/commit/ff62a333b803384751abbb7dc46fbf8af59686f1)。
- **任务前提 "OpenHands/agent-server 仓库"**：GitHub API 返回 404（验证于本次调研）。agent-server 位于 `software-agent-sdk` monorepo 的 `openhands-agent-server/`；个别搜索结果出现的 `OpenHands/agent-sdk` 链接亦非 canonical（canonical 为 `software-agent-sdk`，GitHub API 确认）。本文所有 permalink 均指向 canonical 仓库。
- **命名 vs 语义**：字段名是 `max_budget_per_run`，但语义是**会话级累计**（跨 run 不重置）；docs 明确提示 "Despite the option's name…"。按「会话预算」理解，勿按「单轮预算」理解。

## Missing evidence（未找到 / 未验证）

- **未找到 `MaxBudgetReached` / `MaxIterationsReached` 异常类**：它们只是 `ConversationErrorEvent.code` 字符串，无对应 exception 类型（全仓检索仅见事件用法）。
- **PR #3703 首个发布 tag 未精确定位**：已证明不在 v1.28.0、在 v1.29.3；v1.29.0/1.29.1/1.29.2 未逐一 compare。
- **v1.66.0 仓库根没有 `CHANGELOG.md`**（raw 404），无法用 changelog 交叉核对引入版本。
- **`examples/` 中是否有专门的 budget 示例脚本未逐个检索**（docs 的 Conversation Budgets 章节与官方 metrics 示例已足够佐证 API 用法）。
- `run()` 外层是否会把循环后的其它异常包成 `ConversationRunError` 未系统核对；但**预算触发路径本身不 raise**（`_emit_run_limit_error` 后 `break`，direct evidence）。
- agent-server 是否存在独立 PyPI 包/镜像仓库未深究（与本地 SDK 接线无关）。

## Sources

**Kept（核心证据）：**
- [`conversation.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/conversation.py) — Conversation 工厂的 `max_budget_per_run` 参数
- [`local_conversation.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/impl/local_conversation.py) — 参数/property/setter + run 循环预算检查 + `_budget_exceeded_detail` + `_emit_run_limit_error` + MaxIterationsReached
- [`state.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/state.py) — `ConversationState.max_budget_per_run` 持久化字段 + `create()`
- [`metrics.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/utils/metrics.py) — `accumulated_cost`/`add_cost`/遗留 `max_budget_per_task`
- [`telemetry.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/utils/telemetry.py) — 每次 LLM 调用的成本计算与入账
- [`conversation_stats.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/conversation_stats.py) — 会话级聚合与恢复
- [`conversation_error.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/event/conversation_error.py) — `ConversationErrorEvent(code/detail)`
- [`request.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/conversation/request.py) — `StartConversationRequest.max_budget_per_run`
- [`agent/base.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/agent/base.py) 与 [`llm.py` @ v1.66.0](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-sdk/openhands/sdk/llm/llm.py) — 证明 Agent/LLM 上无预算字段
- agent-server：[`models.py`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/models.py) / [`conversation_service.py`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/conversation_service.py) / [`event_service.py`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/event_service.py) / [`conversation_router.py`](https://github.com/OpenHands/software-agent-sdk/blob/v1.66.0/openhands-agent-server/openhands/agent_server/conversation_router.py)（PATCH 端点）— 服务端透传实现
- [docs.openhands.dev — Metrics Tracking / Conversation Budgets](https://docs.openhands.dev/sdk/guides/metrics) — 官方推荐用法与行为语义
- [PR #3703](https://github.com/OpenHands/software-agent-sdk/pull/3703)、[commit 84f1f9c](https://github.com/OpenHands/software-agent-sdk/commit/84f1f9c50fab444c3a5c7e00926f182ffaf61231)、[commit ff62a33](https://github.com/OpenHands/software-agent-sdk/commit/ff62a333b803384751abbb7dc46fbf8af59686f1)、[commit 46b1fa5](https://github.com/OpenHands/software-agent-sdk/commit/46b1fa5cb91ada17e6ec938c7e8624a4fa19fa98)、[compare v1.28.0...84f1f9c](https://github.com/OpenHands/software-agent-sdk/compare/v1.28.0...84f1f9c50fab444c3a5c7e00926f182ffaf61231)、[compare v1.29.3...84f1f9c](https://github.com/OpenHands/software-agent-sdk/compare/v1.29.3...84f1f9c50fab444c3a5c7e00926f182ffaf61231)、[PyPI openhands-sdk 1.66.0](https://pypi.org/project/openhands-sdk/1.66.0/)、[issue #5561](https://github.com/OpenHands/software-agent-sdk/issues/5561) — 版本时间线与动机

**Rejected/deprioritized：**
- 搜索引擎引用的 `github.com/OpenHands/agent-sdk/...` 链接 — 非 canonical 仓库名，易与 `OpenHands/agent-server`（404）混淆；统一改用 `software-agent-sdk` permalink。
- 无第三方博客/SEO 来源被采信（本题全部结论以官方仓库/文档为准）。

## Next steps（仅列最有用的）

1. 若需要精确的「首个可用版本」：对 `v1.29.0 / v1.29.1 / v1.29.2` 逐个执行 `compare <tag>...84f1f9c`（status=behind 即包含）。
2. 若流水线将来迁移到独立 agent-server 进程：抓取 `openhands-agent-server` 的 OpenAPI（`/openapi.json`）核对 `POST/PATCH /api/conversations` 的请求示例，并关注 issue #5561 的后续（live accumulated cost 推送等增强）。
3. 在你们环境里做一次真实冒烟：给一个极小预算（如 $0.001）跑一步，验证事件 `MaxBudgetReached` 与 `accumulated_cost` 数值（同时验证自建模型定价字段生效）。
