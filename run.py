# /// script
# requires-python = ">=3.12"
# dependencies = ["PyYAML>=6,<7", "openhands-sdk==1.66.0", "openhands-tools==1.66.0"]
# ///
"""Run one LLVM Leap task and print its result as JSON."""

from argparse import ArgumentParser
from contextlib import redirect_stdout
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from typing import Literal
from urllib.parse import urlsplit

import yaml


ROOT = Path(__file__).resolve().parent
SHA = re.compile(r"(?:[0-9a-f]{40}|[0-9a-f]{64})")
DIFF_LIMIT = 60_000


def load_env_file(path):
    if path.is_file():
        for line in path.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if line and not line.startswith("#") and "=" in line:
                key, _, value = line.partition("=")
                os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def read_object(path):
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return value


def read_input(source, action, config):
    if "://" not in source:
        return read_object(Path(source))
    if urlsplit(source).netloc.lower() == "github.com":
        from github import GitHubClient

        client = GitHubClient(config)
        return client.pull_request(source) if action == "review" else client.issue(source)

    from gitlab import GitLabClient

    client = GitLabClient(config)
    return client.merge_request(source) if action == "review" else client.issue(source)


def git(workspace, *args):
    result = subprocess.run(["git", *args], cwd=workspace, capture_output=True, text=True)
    if result.returncode:
        raise ValueError(result.stderr.strip() or f"git {args[0]} failed")
    return result.stdout.rstrip("\n")


def run_session(action, config, evidence, workspace, conversation_dir):
    from openhands.sdk import Agent, AgentContext, Conversation, LLM, Tool
    from openhands.sdk.skills import Skill
    from openhands.sdk.tool import FinishTool
    from pydantic import BaseModel, Field, SecretStr

    class Triage(BaseModel):
        decision: Literal["reproduce", "handoff", "skip"]
        component: str
        notes: str = Field(min_length=1)

    class Check(BaseModel):
        command: str
        observation: str

    class Development(BaseModel):
        decision: Literal["ready", "handoff"]
        notes: str = Field(min_length=1)
        checks: list[Check]

    class Finding(BaseModel):
        text: str
        path: str | None = None
        line: int | None = Field(default=None, ge=1)

    class Review(BaseModel):
        decision: Literal["pass", "changes_requested", "handoff"]
        notes: str = Field(min_length=1)
        findings: list[Finding]

    schema = {"triage": Triage, "develop": Development, "review": Review}[action]
    settings = config.get("agent") or {}
    model = settings.get("model") or os.getenv("WORKFLOW_MODEL")
    if not model:
        raise ValueError("Set WORKFLOW_MODEL or agent.model in workflow.yaml")
    api_key = os.getenv("WORKFLOW_LLM_API_KEY")
    llm = LLM(model=model, api_key=SecretStr(api_key) if api_key else None,
              base_url=os.getenv("WORKFLOW_LLM_BASE_URL"),
              timeout=settings.get("timeout_s", 900))

    tools = [Tool(name=FinishTool.name, params={"response_schema": schema})]
    skills = []
    if action == "develop":
        from openhands.tools.file_editor import FileEditorTool
        from openhands.tools.terminal import TerminalTool

        tools.extend([Tool(name=FileEditorTool.name), Tool(name=TerminalTool.name)])
        skills.append(Skill.load(ROOT / "skills/llvm-reproduce/SKILL.md", skip_mcp=True))
    elif action == "review":
        skills.append(Skill.load(ROOT / "skills/loongarch-review/SKILL.md", skip_mcp=True))

    agent = Agent(llm=llm, tools=tools, include_default_tools=[],
                  agent_context=AgentContext(skills=skills, load_project_skills=False,
                                             load_user_skills=False, load_public_skills=False))
    options = {}
    if "budget_usd" in settings:
        options["max_budget_per_run"] = float(settings["budget_usd"])
    if conversation_dir is not None:
        options.update(persistence_dir=str(conversation_dir.resolve()), delete_on_close=False)
    prompt = "review-pr" if action == "review" else action
    instructions = (ROOT / "prompts" / f"{prompt}.md").read_text(encoding="utf-8")
    iterations = settings.get("max_iterations", {}).get(action, 35)
    conversation = Conversation(agent=agent, workspace=workspace, visualizer=None,
                                max_iteration_per_run=iterations, **options)
    try:
        conversation.send_message(
            instructions + "\n\nUse the following JSON as task evidence and report via the finish tool.\n"
            + json.dumps(evidence, ensure_ascii=False, indent=2)
        )
        conversation.run()
        result = conversation.agent.tools_map[FinishTool.name].parse_last_response(
            conversation.state.events
        )
        if not isinstance(result, schema):
            raise RuntimeError(f"OpenHands {action} returned no validated result")
        return {**result.model_dump(), "conversation_id": str(conversation.state.id)}
    finally:
        conversation.close()


def develop(args, config, issue):
    workspace = args.workspace.resolve()
    if Path(git(workspace, "rev-parse", "--show-toplevel")).resolve() != workspace:
        raise ValueError("--workspace must be the root of the task's LLVM checkout")
    if not SHA.fullmatch(args.base):
        raise ValueError("--base must be a full Git commit SHA")
    baseline = git(workspace, "rev-parse", "--verify", f"{args.base}^{{commit}}")
    head = git(workspace, "rev-parse", "HEAD")
    evidence = {"work_item": issue, "baseline_sha": baseline, "candidate_sha": head}
    if args.review:
        review = read_object(args.review)
        if review.get("reviewed_sha") != head or not review.get("findings"):
            raise ValueError("--review must contain findings for the checkout's current HEAD")
        evidence["review"] = review

    result = run_session("develop", config, evidence, workspace, args.conversation_dir)
    if git(workspace, "rev-parse", "HEAD") != head:
        raise ValueError("The development session changed HEAD. Inspect the checkout before proceeding")
    return {**result, "workspace": str(workspace), "baseline_sha": baseline,
            "head_sha": head, "changes": git(workspace, "status", "--short", "--untracked-files=all")}


def review_change(config, change, conversation_dir):
    head = change.get("candidate_sha")
    base = change.get("base_sha")
    if not SHA.fullmatch(head or "") or not SHA.fullmatch(base or ""):
        raise ValueError("Review requires full base and head commit SHAs")
    verification = change.get("verification")
    if (not isinstance(verification, dict) or verification.get("candidate_sha") != head
            or verification.get("status") not in ("passed", "failed", "incomplete")):
        raise ValueError("Review requires verification status for the same head SHA")

    diff = change.get("diff")
    if not isinstance(diff, str):
        raise ValueError("Review requires a text diff")
    incomplete = bool(change.get("diff_incomplete")) or len(diff) > DIFF_LIMIT
    if diff.strip():
        evidence = {**change, "diff_incomplete": incomplete}
        if len(diff) > DIFF_LIMIT:
            evidence["diff"] = diff[:DIFF_LIMIT] + "\n[diff truncated]"
        result = run_session("review", config, evidence, ROOT, conversation_dir)
        if result["decision"] == "pass" and (
            incomplete or verification["status"] != "passed" or result["findings"]
        ):
            result["decision"] = "handoff"
            result["notes"] += "\n通过评审需要完整的 diff、通过的验证和无待处理发现。"
        elif result["decision"] == "changes_requested" and not result["findings"]:
            result["decision"] = "handoff"
            result["notes"] += "\n当前结论缺少可执行的修改意见。"
    else:
        result = {"decision": "handoff", "findings": [],
                  "notes": "当前版本没有可读取的文本 diff，需人工评审。"}
    return {**result, "reviewed_sha": head, "base_sha": base, "verification": verification,
            "target_branch": change.get("target_branch"), "url": change.get("url")}


def main(argv=None):
    parser = ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    triage = actions.add_parser("triage", help="Triage one issue")
    development = actions.add_parser("develop", help="Fix one issue in a task checkout")
    review = actions.add_parser("review", help="Review one PR or MR revision")
    for action in (triage, development, review):
        action.add_argument("input", help="Issue, PR, or MR URL, or a local JSON file")
        action.add_argument("--config", type=Path, default=ROOT / "workflow.yaml")
        action.add_argument("--conversation-dir", type=Path, help="Save the OpenHands session here")
    development.add_argument("--workspace", type=Path, required=True, help="Task's LLVM checkout")
    development.add_argument("--base", required=True, help="Full SHA for the reproduction baseline")
    development.add_argument("--review", type=Path, help="JSON review report with findings for HEAD")

    args = parser.parse_args(argv)
    try:
        load_env_file(ROOT / ".env")
        config = yaml.safe_load(args.config.read_text(encoding="utf-8"))
        if not isinstance(config, dict):
            raise ValueError("Expected a YAML configuration object")
        evidence = read_input(args.input, args.action, config)
        os.environ.setdefault("OPENHANDS_SUPPRESS_BANNER", "1")
        with redirect_stdout(sys.stderr):
            if args.action == "review":
                result = review_change(config, evidence, args.conversation_dir)
            else:
                # Older task records can still supply the issue as explicit input.
                issue = evidence.get("issue", evidence)
                if not isinstance(issue, dict) or not issue.get("title"):
                    raise ValueError("Issue evidence must include a title")
                if args.action == "develop":
                    result = develop(args, config, issue)
                else:
                    result = run_session("triage", config, {"work_item": issue},
                                         ROOT, args.conversation_dir)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except (OSError, ValueError, KeyError, RuntimeError, yaml.YAMLError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
