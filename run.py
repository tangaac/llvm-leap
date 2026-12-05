# /// script
# requires-python = ">=3.12"
# dependencies = ["PyYAML>=6,<7"]
# ///
"""Describe the workflow, prepare a task, record a case, run one step or the pipeline."""
from argparse import ArgumentParser
from contextlib import redirect_stdout
import json
import os
from pathlib import Path
import sys
from typing import Any

import yaml

from taskio import (
    init_task,
    load_config,
    load_task_evidence,
    read_object,
    record_reproduction,
)


ROOT = Path(__file__).resolve().parent


def load_env_file(path: Path) -> None:
    """Load KEY=VALUE lines from .env without overriding the real environment."""
    if not path.is_file():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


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
    new_task = actions.add_parser("init-task", help="Create a task record from an issue JSON file")
    case = actions.add_parser("record-case", help="Save a reproduction file and its task record")
    live = actions.add_parser("agent", help="Run one OpenHands step")
    pipeline = actions.add_parser("run", help="Run the pipeline for a task until it stops")

    for action in (preview, new_task, case, live, pipeline):
        action.add_argument("--config", type=Path, default=ROOT / "workflow.yaml")

    new_task.add_argument("--task", type=Path, required=True, help="Path to task.json")
    new_task.add_argument("--issue-file", type=Path, required=True,
                          help="JSON with source/iid/title/url/body")
    new_task.add_argument("--target-branch", help="Internal target branch for this task")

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

    pipeline.add_argument("--task", type=Path, required=True, help="Path to task.json")
    pipeline.add_argument("--workspace", type=Path,
                          help="LLVM checkout; defaults to task.workspace or target.checkout")
    pipeline.add_argument("--stop-after", choices=["triage", "reproduce", "develop", "verify", "draft-pr"],
                          help="Stop after this stage completes (shadow runs: reproduce)")
    pipeline.add_argument("--dry-run", action="store_true", help="Print the plan without executing")

    args = parser.parse_args()
    try:
        load_env_file(ROOT / ".env")
        config = load_config(args.config)
        if args.action == "describe":
            describe(config)
            return
        if args.action == "init-task":
            print(json.dumps(init_task(args, config), ensure_ascii=False, indent=2))
            return
        if args.action == "record-case":
            print(json.dumps(record_reproduction(args, config), ensure_ascii=False, indent=2))
            return
        if args.action == "run":
            from orchestrator import run_pipeline

            result = run_pipeline(
                config, ROOT, args.task, args.workspace,
                stop_after=args.stop_after, dry_run=args.dry_run,
            )
            print(json.dumps(
                {k: result[k] for k in ("status", "error") if k in result},
                ensure_ascii=False, indent=2))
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
