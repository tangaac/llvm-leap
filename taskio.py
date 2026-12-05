"""Task record IO shared by the CLI, the orchestrator, and the Runner."""

from hashlib import sha256
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from typing import Any

import yaml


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
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as staged:
        temporary = Path(staged.name)
        try:
            staged.write(content)
            staged.close()
            temporary.replace(path)
        finally:
            temporary.unlink(missing_ok=True)


def write_json(path: Path, value: dict[str, Any]) -> None:
    write_bytes(path, (json.dumps(value, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))


def now() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat(timespec="seconds")


CASE_FIELDS = ("check", "args", "expected_behavior", "failure_signature", "target_triple")


def case_id(content: bytes, record: dict[str, Any], suffix: str) -> str:
    details = {key: record[key] for key in CASE_FIELDS if key in record}
    details["content_sha256"] = sha256(content).hexdigest()
    details["suffix"] = suffix
    return sha256(json.dumps(details, sort_keys=True).encode()).hexdigest()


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


def init_task(config: dict[str, Any], task_path: Path, issue: dict[str, Any],
              target_branch: str | None = None) -> dict[str, Any]:
    if not issue.get("title"):
        raise ValueError("The issue must contain a title")
    if not issue.get("iid") and not issue.get("number"):
        raise ValueError("The issue must contain iid (or number)")
    task_path = Path(task_path).resolve()
    existing = read_object(task_path) if task_path.exists() else {}
    updated = {key: value for key, value in existing.items() if key != "issue"}
    updated["issue"] = issue
    updated.setdefault("status", "new")

    branch_env = config["target"].get("branch_env", "LLVM_TARGET_BRANCH")
    branch = target_branch or existing.get("target_branch") or os.getenv(branch_env)
    if branch:
        updated["target_branch"] = branch
    for raw in issue.get("labels", []):
        label = raw.get("title") if isinstance(raw, dict) else raw
        if isinstance(label, str) and label.startswith("check:"):
            updated["check"] = label.split(":", 1)[1]  # Runner 按名查 runner.checks
    updated["updated_at"] = now()
    write_json(task_path, updated)
    return updated


def init_task_cli(args, config: dict[str, Any]) -> dict[str, Any]:
    return init_task(config, args.task, read_object(args.issue_file), args.target_branch)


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
        content = source.encode("utf-8")
        suffix = case.get("suffix") or args.suffix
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
        import re

        if not re.fullmatch(r"(?:[0-9a-f]{40}|[0-9a-f]{64})", args.baseline_sha):
            raise ValueError("Use the full Git commit SHA for --baseline-sha")
        updated["baseline_sha"] = args.baseline_sha

    artifact = task_path.parent / updated["case_path"]
    if artifact == task_path:
        raise ValueError("The task record and reproduction file must have separate paths")
    updated["updated_at"] = now()
    write_bytes(artifact, content)
    write_json(task_path, updated)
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
