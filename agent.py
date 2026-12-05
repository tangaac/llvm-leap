"""Run one OpenHands step against a workspace supplied by the caller."""

import fnmatch
import json
import os
import re
from pathlib import Path
from typing import Any, ClassVar, Literal

from openhands.sdk import Agent, AgentContext, Conversation, LLM, Tool
from openhands.sdk.skills import Skill
from openhands.sdk.tool import FinishTool, register_tool
from openhands.tools.file_editor import (
    FileEditorAction,
    FileEditorExecutor,
    FileEditorObservation,
    FileEditorTool,
)
from pydantic import BaseModel, Field, SecretStr, field_validator


_RE_NOTE_PAT = re.compile(r"placeholder|will be replaced|to be filled|n/a", re.I)


def _check_notes(v: str, what: str) -> str:
    """Structured 结果的 notes 防偷懒闸：拒绝占位/敷衍文本，SDK 在会话内原生重试。"""
    if len(v) < 30:
        raise ValueError(
            f"notes too short: {what} must cite concrete evidence (files, symbols, observations)"
        )
    if _RE_NOTE_PAT.search(v):
        raise ValueError(
            f"notes must be the final {what}, not placeholder text or a promise to fill it in later"
        )
    return v


class TriageResult(BaseModel):
    decision: Literal["reproduce", "handoff", "skip"]
    component: str
    notes: str

    @field_validator("notes")
    @classmethod
    def _notes_ok(cls, v: str) -> str:
        return _check_notes(v, "triage reasoning")


class ReproductionCase(BaseModel):
    input: str = Field(min_length=1)
    argv_hint: list[str] = Field(min_length=1)
    expected_behavior: str = Field(min_length=1)
    failure_signature: str = Field(min_length=1)
    target_triple: str | None = None
    suffix: Literal[".ll", ".mir", ".s", ".c", ".cpp"] = ".ll"


class ReproductionPreparation(BaseModel):
    decision: Literal["prepared", "handoff"]
    notes: str
    case: ReproductionCase | None = None

    @field_validator("notes")
    @classmethod
    def _notes_ok(cls, v: str) -> str:
        return _check_notes(v, "preparation reasoning")


class ReproductionResult(BaseModel):
    decision: Literal["reproduced", "handoff"]
    notes: str
    target_triple: str | None = None

    @field_validator("notes")
    @classmethod
    def _notes_ok(cls, v: str) -> str:
        return _check_notes(v, "reproduction reasoning")


class EditResult(BaseModel):
    decision: Literal["ready", "handoff"]
    notes: str
    files: list[str]

    @field_validator("notes")
    @classmethod
    def _notes_ok(cls, v: str) -> str:
        return _check_notes(v, "development reasoning")
    commit_message: str | None = Field(
        default=None,
        description="Commit message for the fix: first line `[LoongArch] <essence>`, then motivation/tests body",
    )


class Finding(BaseModel):
    text: str
    path: str | None = None
    line: int | None = Field(default=None, ge=1)


class ReviewResult(BaseModel):
    decision: Literal["pass", "changes_requested", "handoff"]
    notes: str = Field(
        description="Concrete reasoning grounded in the diff — hunks/symbols inspected, never a placeholder",
    )
    findings: list[Finding]

    @field_validator("notes")
    @classmethod
    def _notes_ok(cls, v: str) -> str:
        return _check_notes(v, "review reasoning")


SCHEMAS = {
    "triage": TriageResult,
    "reproduce": ReproductionResult,
    "develop": EditResult,
    "review-pr": ReviewResult,
    "revise": EditResult,
}
EDIT_STEPS = {"develop", "revise"}


WRITE_COMMANDS = {"create", "write", "insert", "str_replace", "edit", "append", "undo"}


class WorktreeEditorExecutor(FileEditorExecutor):
    """Keep the SDK file editor inside this checkout and off protected paths."""

    def __init__(self, workspace: str | Path,
                 protected_paths: list[str] | None = None) -> None:
        self.root = Path(workspace).resolve()
        self.protected = list(protected_paths or [])
        super().__init__(workspace_root=str(self.root))

    def __call__(self, action: FileEditorAction, conversation=None) -> FileEditorObservation:
        path = (self.root / action.path).resolve()
        if not path.is_relative_to(self.root) or ".git" in path.relative_to(self.root).parts:
            return FileEditorObservation.from_text(
                text="Use a source path inside the supplied LLVM checkout.",
                command=action.command,
                is_error=True,
            )
        relative = path.relative_to(self.root).as_posix()
        if action.command in WRITE_COMMANDS and any(
            fnmatch.fnmatch(relative, pattern) for pattern in self.protected
        ):
            return FileEditorObservation.from_text(
                text=f"{relative} is protected by workflow policy and cannot be modified.",
                command=action.command,
                is_error=True,
            )
        return super().__call__(action.model_copy(update={"path": str(path)}), conversation)


class WorktreeEditorTool(FileEditorTool):
    protected_paths: ClassVar[list[str]] = []

    @classmethod
    def create(cls, conv_state):
        editor, = super().create(conv_state)
        editor.executor.close()
        return [editor.model_copy(update={
            "executor": WorktreeEditorExecutor(
                conv_state.workspace.working_dir, cls.protected_paths)
        })]


register_tool(WorktreeEditorTool.name, WorktreeEditorTool)


def _asset(root: Path, relative_path: str) -> Path:
    path = (root / relative_path).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError(f"Invalid workflow asset: {relative_path}")
    return path


def _environment(profile: dict[str, Any], key: str) -> str | None:
    name = profile.get(key)
    return os.getenv(name) if name else None


def run_agent_step(
    name: str,
    config: dict[str, Any],
    root: Path,
    workspace: Path,
    evidence: dict[str, Any],
    persistence_dir: str | Path | None = None,
) -> dict[str, Any]:
    """Use a fresh conversation and return a validated result for the orchestrator."""
    if name not in SCHEMAS:
        raise ValueError(f"No OpenHands Agent is configured for step {name!r}")
    root, workspace = root.resolve(), workspace.resolve()
    if not workspace.is_dir():
        raise ValueError("The supplied workspace must be an existing directory")
    candidate_sha = _review_sha(evidence) if name == "review-pr" else None
    schema = SCHEMAS[name]
    if name == "reproduce":
        mode = evidence.get("mode", "assess")
        if mode == "prepare":
            schema = ReproductionPreparation
        elif mode == "assess":
            baseline = evidence.get("baseline")
            if not isinstance(baseline, dict) or not baseline:
                raise ValueError("Reproduction assessment requires a baseline result from the Runner")
        else:
            raise ValueError("Reproduction mode must be prepare or assess")
        evidence = {**evidence, "mode": mode}

    step = config["steps"][name]
    models = config["models"]
    profile_name = step.get("model_profile", models["default"])
    profile = models["profiles"][profile_name]
    model = profile.get("model") or _environment(profile, "model_env")
    if not model:
        raise ValueError(f"Set the model ID for profile {profile_name!r} in workflow.yaml or its environment variable")
    api_key = _environment(profile, "api_key_env")
    llm = LLM(
        model=model,
        api_key=SecretStr(api_key) if api_key else None,
        base_url=profile.get("base_url") or _environment(profile, "base_url_env"),
        timeout=int(profile["timeout_s"]) if profile.get("timeout_s") else None,
    )
    prompt = _asset(root, step["prompt"]).read_text(encoding="utf-8")
    skills = [Skill.load(_asset(root, path), skip_mcp=True) for path in step.get("skills", [])]
    tools = [Tool(name=FinishTool.name, params={"response_schema": schema})]
    if name in EDIT_STEPS and not step.get("read_only", False):
        WorktreeEditorTool.protected_paths = list(
            step.get("protected_paths", config.get("protected_paths", [])))
        tools.append(Tool(name=WorktreeEditorTool.name))
    step_tools = step.get("tools", [])
    if "terminal" in step_tools and not step.get("read_only", False):
        from openhands.tools.terminal import TerminalTool

        terminal_params: dict[str, Any] = {}
        for key in ("no_change_timeout_seconds", "terminal_type", "max_observation_wait_seconds"):
            if key in step:
                terminal_params[key] = step[key]
        tools.append(Tool(name=TerminalTool.name, params=terminal_params))
    agent = Agent(
        llm=llm,
        tools=tools,
        include_default_tools=[],
        agent_context=AgentContext(
            skills=skills,
            load_project_skills=False,
            load_user_skills=False,
            load_public_skills=False,
        ),
    )
    # 护栏：max_iteration_per_run（步骤配置）、max_budget_per_run（profile/步骤 budget_usd）、
    # stuck_detection（SDK 默认开启）。传入 persistence_dir 时保留会话轨迹供审计/续跑。
    budget = step.get("budget_usd", profile.get("budget_usd"))
    conversation_kwargs: dict[str, Any] = dict(
        agent=agent,
        workspace=workspace,
        max_iteration_per_run=step.get("max_iterations", 35),
        visualizer=None,
    )
    if budget is not None:
        conversation_kwargs["max_budget_per_run"] = float(budget)
    if persistence_dir is not None:
        conversation_kwargs["persistence_dir"] = str(persistence_dir)
        conversation_kwargs["delete_on_close"] = False
    conversation = Conversation(**conversation_kwargs)
    last_error: Exception | None = None
    for attempt in (1, 2):
        # 模型偷懒（结构化结果被 schema 拒）→ 换全新会话重跑一次；
        # LLM 基础设施错误（超时/断连）不在重试范围（SDK 内部已重试多次）。
        conversation = Conversation(**conversation_kwargs)
        try:
            conversation.send_message(
                prompt + "\n\nUse the following JSON as task evidence. "
                "Return the structured result through the finish tool.\n"
                + json.dumps(evidence, ensure_ascii=False, indent=2)
            )
            conversation.run()
            finish = conversation.agent.tools_map[FinishTool.name]
            result = finish.parse_last_response(conversation.state.events)
            if not isinstance(result, schema):
                raise RuntimeError(f"OpenHands step {name!r} returned no validated result")
            payload = _result_payload(result, name, model, workspace, evidence, candidate_sha)
            payload["conversation_id"] = str(conversation.state.id)
            payload["cost_usd"] = float(
                conversation.conversation_stats.get_combined_metrics().accumulated_cost
            )
            if persistence_dir is not None:
                payload["persistence_dir"] = str(persistence_dir)
            payload["attempts"] = attempt
            return payload
        except ValueError as error:
            last_error = error
        finally:
            conversation.close()
    raise RuntimeError(
        f"OpenHands step {name!r} failed schema validation after retry: {last_error}"
    )


def _review_sha(evidence: dict[str, Any]) -> str:
    sha = evidence.get("candidate_sha")
    verification = evidence.get("verification")
    if not isinstance(sha, str) or not re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", sha):
        raise ValueError("Review requires a full candidate_sha")
    if not isinstance(evidence.get("diff"), str) or not evidence["diff"].strip():
        raise ValueError("Review requires the candidate diff")
    if not isinstance(verification, dict) or verification.get("candidate_sha") != sha:
        raise ValueError("The verification report must reference the same candidate_sha")
    if verification.get("status") not in ("passed", "failed", "incomplete"):
        raise ValueError("Verification status must be passed, failed, or incomplete")
    return sha


def _result_payload(
    result: BaseModel,
    name: str,
    model: str,
    workspace: Path,
    evidence: dict[str, Any],
    candidate_sha: str | None,
) -> dict[str, Any]:
    data = result.model_dump()
    if name == "reproduce":
        data["mode"] = evidence["mode"]
        if (isinstance(result, ReproductionPreparation)
                and result.decision == "prepared" and result.case is None):
            raise ValueError("A prepared reproduction must include a case for the Runner")
    if isinstance(result, EditResult) and result.decision == "ready":
        if not result.files:
            raise ValueError("An edit result marked ready must list the changed files")
        for filename in result.files:
            path = Path(filename)
            resolved = (workspace / path).resolve()
            if (not path.parts or path.is_absolute() or ".." in path.parts
                    or not resolved.is_relative_to(workspace)
                    or ".git" in resolved.relative_to(workspace).parts):
                raise ValueError(f"Invalid path reported in edit result: {filename}")
    if isinstance(result, ReviewResult):
        data["reviewed_sha"] = candidate_sha
        if result.decision == "pass" and (result.findings or evidence["verification"]["status"] != "passed"):
            data["decision"] = "handoff"
            data["notes"] += " Review cannot pass with findings or incomplete/failed verification."
        elif result.decision == "changes_requested" and not result.findings:
            data["decision"] = "handoff"
            data["notes"] += " No actionable findings were supplied."
    return {"step": name, "model": model, **data}
