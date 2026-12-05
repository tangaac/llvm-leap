"""Trusted regression executor: run the recorded case on a checkout.

The command comes from workflow.yaml (trusted config), never from the Agent.
Baseline and candidate run the exact same argv against the exact same case so
the two results stay comparable.
"""

from __future__ import annotations

import shlex
import subprocess
from pathlib import Path
from typing import Any

from taskio import now


def resolve_check(config: dict[str, Any], task: dict[str, Any]) -> tuple[str, Any]:
    name = task.get("check", "regression_command")
    checks = (config.get("runner") or {}).get("checks") or {}
    if name in checks:
        return name, checks[name]["command"]
    command = (config.get("steps", {}).get("reproduce", {}) or {}).get("regression_command")
    if not command:
        raise ValueError(
            f"workflow.yaml has no runner.checks[{name!r}] and no regression_command fallback"
        )
    return name, command


def run_case(
    config: dict[str, Any],
    task: dict[str, Any],
    task_dir: Path,
    workspace: Path,
    role: str,
    logs_dir: Path,
) -> dict[str, Any]:
    """Run the recorded case in `workspace`; never raises on test failure."""
    from vcs import current_sha

    name, command = resolve_check(config, task)
    case_path = (Path(task_dir) / task["case_path"]).resolve()
    if not case_path.is_file():
        raise ValueError(f"The recorded case file is missing: {case_path}")
    args = [str(a) for a in task.get("args", [])]
    if isinstance(command, str):
        shell = True
        argv = command.replace("{case}", shlex.quote(str(case_path)))
        if args:
            argv = argv.replace("{args}", shlex.join(args))
    else:
        shell = False
        argv = [*command, *args, str(case_path)]

    timeout_s = int((config.get("runner") or {}).get("timeout_s", 3600))
    logs_dir.mkdir(parents=True, exist_ok=True)
    stamp = now().replace(":", "")
    log_path = logs_dir / f"{role}-{stamp}.log"
    try:
        with log_path.open("wb") as log:
            proc = subprocess.run(
                argv, cwd=str(workspace), shell=shell, stdout=log, stderr=subprocess.STDOUT,
                timeout=timeout_s,
            )
        exit_code, status = proc.returncode, ("passed" if proc.returncode == 0 else "failed")
    except subprocess.TimeoutExpired:
        exit_code, status = None, "incomplete"

    excerpt = log_path.read_text(errors="replace")[-2000:] if log_path.exists() else ""
    return {
        "role": role,
        "case_id": task["case_id"],
        "sha": current_sha(workspace),
        "check": name,
        "command": argv,
        "exit_code": exit_code,
        "status": status,
        "log": str(log_path.relative_to(task_dir)),
        "output_excerpt": excerpt,
        "finished_at": now(),
    }
