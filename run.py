# /// script
# requires-python = ">=3.12"
# dependencies = ["PyYAML>=6,<7"]
# ///
"""Describe the workflow, record a reproduction case, or run one Agent step."""
from argparse import ArgumentParser
from contextlib import redirect_stdout
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys
from tempfile import NamedTemporaryFile
from typing import Any

import yaml


ROOT = Path(__file__).resolve().parent


def load_config(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as stream:
        config = yaml.safe_load(stream)
    if not isinstance(config, dict):
        raise ValueError("workflow.yaml must contain a configuration object")
    return config


def read_object(path: Path) -> dict[str, Any]:
    value = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(value, dict):
        raise ValueError(f"Expected a JSON object in {path}")
    return value


def write_bytes(path: Path, content: bytes) -> None:
    with NamedTemporaryFile(dir=path.parent, delete=False) as staged:
        temporary = Path(staged.name)
        try:
            staged.write(content)
            staged.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


CASE_FIELDS = ("check", "args", "expected_behavior", "failure_signature", "target_triple")


def case_id(content: bytes, record: dict[str, Any], suffix: str) -> str:
    details = {key: record[key] for key in CASE_FIELDS if key in record}
    details["content_sha256"] = sha256(content).hexdigest()
    details["suffix"] = suffix
    return sha256(json.dumps(details, sort_keys=True).encode()).hexdigest()


def record_reproduction(args, config: dict[str, Any]) -> dict[str, Any]:
    task_path = args.task.resolve()
    task = read_object(task_path) if task_path.exists() else {}
    updated = {key: value for key, value in task.items() if key not in CASE_FIELDS}
    updated.update(check=args.check, args=args.arg)

    if args.case_file:
        content = args.case_file.read_bytes()
        suffix = args.case_file.suffix
    else:
        prepared = read_object(args.prepared)
        case = prepared.get("case")
        if prepared.get("decision") != "prepared" or not isinstance(case, dict):
            raise ValueError("The prepare output must contain a prepared case")
        source = case.get("input")
        if not isinstance(source, str) or not source.strip():
            raise ValueError("The prepared case must contain source text")
        content, suffix = source.encode("utf-8"), args.suffix
        for key in ("expected_behavior", "failure_signature", "target_triple"):
            if key in case:
                updated[key] = case[key]
    if not content:
        raise ValueError("The reproduction file is empty")

    branch_env = config["target"].get("branch_env", "LLVM_TARGET_BRANCH")
    branch = args.target_branch or task.get("target_branch") or os.getenv(branch_env)
    if branch:
        updated["target_branch"] = branch
    updated["case_id"] = case_id(content, updated, suffix)
    updated["case_path"] = f"repro-{updated['case_id'][:16]}{suffix}"
    if updated["case_id"] != task.get("case_id") or branch != task.get("target_branch"):
        updated.pop("baseline_sha", None)
    if args.baseline_sha:
        if not re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", args.baseline_sha):
            raise ValueError("Use the full Git commit SHA for --baseline-sha")
        updated["baseline_sha"] = args.baseline_sha

    artifact = task_path.parent / updated["case_path"]
    if artifact == task_path:
        raise ValueError("The task record and reproduction file must have separate paths")
    task_path.parent.mkdir(parents=True, exist_ok=True)
    write_bytes(artifact, content)
    write_bytes(task_path, (json.dumps(updated, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    return updated


def load_task_evidence(path: Path, evidence: dict[str, Any], step: str) -> dict[str, Any]:
    path = path.resolve()
    task = read_object(path)
    artifact = (path.parent / task["case_path"]).resolve()
    if not artifact.is_relative_to(path.parent):
        raise ValueError("The reproduction file must be inside the task directory")
    if case_id(artifact.read_bytes(), task, artifact.suffix) != task.get("case_id"):
        raise ValueError("The reproduction file or check parameters changed. Record the case again")
    if step == "reproduce" and evidence.get("mode", "assess") == "assess":
        baseline = evidence.get("baseline")
        if (not isinstance(baseline, dict) or not task.get("baseline_sha")
                or baseline.get("baseline_sha") != task["baseline_sha"]
                or baseline.get("case_id") != task["case_id"]):
            raise ValueError("The baseline result must match the task's baseline_sha and case_id")
    return {**evidence, "task": task}


def describe(config: dict[str, Any]) -> None:
    pipeline = config["pipeline"]
    review = pipeline["review"]
    groups = {
        "创建 Draft PR": pipeline["initial"],
        f"评审与修订（最多 {review['max_rounds']} 轮）": [
            review["assess"], *review["if_changes_requested"]
        ],
        "人工交接": [pipeline["finish"]],
    }
    for label, names in groups.items():
        print(label)
        for name in names:
            step = config["steps"][name]
            print(f"  {name} → {step['output']}")
            if sequence := step.get("sequence"):
                print(f"    order:  {' → '.join(sequence)}")
            if condition := step.get("continue_if"):
                requirements = ", ".join(f"{key}={value}" for key, value in condition.items())
                print(f"    continue if: {requirements}")
            if prompt := step.get("prompt"):
                print(f"    prompt: {prompt}")
            for skill in step.get("skills", []):
                print(f"    skill:  {skill}")


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    actions = parser.add_subparsers(dest="action", required=True)
    preview = actions.add_parser("describe", help="Print the configured workflow")
    case = actions.add_parser("record-case", help="Save a reproduction file and its task record")
    live = actions.add_parser("agent", help="Run one OpenHands step")
    for action in (preview, case, live):
        action.add_argument("--config", type=Path, default=ROOT / "workflow.yaml")
    case.add_argument("--task", type=Path, required=True, help="Path to task.json")
    case_source = case.add_mutually_exclusive_group(required=True)
    case_source.add_argument("--case-file", type=Path, help="Existing reproduction file")
    case_source.add_argument("--prepared", type=Path, help="JSON output from reproduce.prepare")
    case.add_argument("--suffix", choices=[".ll", ".mir", ".s", ".c", ".cpp"], default=".ll",
                      help="File suffix for a prepared case")
    case.add_argument("--check", default="regression_command", help="Name of the Runner check")
    case.add_argument("--arg", action="append", default=[], help="Argument for the Runner check")
    case.add_argument("--target-branch", help="Internal target branch selected for this task")
    case.add_argument("--baseline-sha", help="Full Git commit SHA actually tested on the baseline")
    live.add_argument("step", choices=["triage", "reproduce", "develop", "review-pr", "revise"])
    live.add_argument("--workspace", type=Path, required=True)
    live.add_argument("--input", type=Path, required=True, help="JSON file with step evidence")
    live.add_argument("--task", type=Path, help="Include a saved reproduction case and baseline")
    args = parser.parse_args()
    try:
        config = load_config(args.config)
        if args.action == "describe":
            describe(config)
            return
        if args.action == "record-case":
            print(json.dumps(record_reproduction(args, config), ensure_ascii=False, indent=2))
            return

        evidence = read_object(args.input)
        if args.task:
            evidence = load_task_evidence(args.task, evidence, args.step)
        os.environ.setdefault("OPENHANDS_SUPPRESS_BANNER", "1")
        with redirect_stdout(sys.stderr):
            from agent import run_agent_step

            result = run_agent_step(args.step, config, ROOT, args.workspace, evidence)
        print(json.dumps(result, ensure_ascii=False, indent=2))
    except ModuleNotFoundError as error:
        if error.name and error.name.startswith(("openhands", "pydantic")):
            parser.error("Install the OpenHands Agent dependencies listed in README.md")
        raise
    except (OSError, ValueError, KeyError, RuntimeError, yaml.YAMLError) as error:
        parser.error(str(error))


if __name__ == "__main__":
    main()
