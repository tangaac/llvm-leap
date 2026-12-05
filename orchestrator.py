"""Linear pipeline walker over workflow.yaml with task.json state.

M1 scope: triage → reproduce(prepare/run-baseline/assess) → develop → commit
→ verify → draft-pr → handoff. The review loop (review-pr/revise) stays
manual via `run.py agent` until M2. Any step can be resumed: steps recorded
as done in task.json are skipped.
"""

from __future__ import annotations

from argparse import Namespace
import json
import os
import re
import sys
from contextlib import redirect_stdout
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from publish import publish as publish_mr
from runner import run_case
from taskio import load_task_evidence, now, read_object, record_reproduction, write_json
import vcs

PIPELINE = ["triage", "reproduce", "develop", "verify", "draft-pr"]
STOP_KEYS = {"triage", "reproduce", "develop", "verify", "draft-pr"}


def _stage(key: str) -> str:
    return key.split(".")[0] if key.startswith("reproduce") else ("develop" if key == "commit" else key)


def _slug(task: dict[str, Any]) -> str:
    issue = task.get("issue", {})
    number = issue.get("iid") or issue.get("number")
    prefix = "u" if issue.get("source") == "upstream" else "i"
    words = re.sub(r"[^a-z0-9]+", "-", issue.get("title", "issue").lower()).strip("-")
    return f"{prefix}{number}-{words[:40]}"


def _read_step(task_dir: Path, steps_state: dict[str, Any], key: str) -> dict[str, Any]:
    entry = steps_state[key]
    return read_object(task_dir / entry["result"])


class Pipeline:
    def __init__(
        self, config: dict[str, Any], root: Path, task_path: Path, workspace: Path,
        stop_after: str | None = None, dry_run: bool = False,
    ) -> None:
        self.config = config
        self.root = root
        self.task_path = task_path.resolve()
        self.task_dir = self.task_path.parent
        self.workspace = workspace
        self.stop_after = stop_after
        self.dry_run = dry_run
        self.task = read_object(self.task_path)
        self.steps: dict[str, Any] = self.task.setdefault("steps", {})

    # -- state helpers -----------------------------------------------------
    def save(self) -> None:
        self.task["updated_at"] = now()
        write_json(self.task_path, self.task)

    def done(self, key: str) -> bool:
        return self.steps.get(key, {}).get("status") == "done"

    def record(self, key: str, payload: dict[str, Any]) -> dict[str, Any]:
        path = self.task_dir / "steps" / f"{key.replace('/', '-')}.json"
        write_json(path, payload)
        entry = {"status": "done", "result": str(path.relative_to(self.task_dir)),
                 "finished_at": now()}
        if payload.get("conversation_id"):
            entry["conversation_id"] = payload["conversation_id"]
        if payload.get("cost_usd") is not None:
            entry["cost_usd"] = payload["cost_usd"]
        self.steps[key] = entry
        self.save()
        return payload

    def finish(self, status: str, error: str | None = None) -> None:
        self.task["status"] = status
        if error:
            self.task["error"] = error
        self.save()

    # -- steps -------------------------------------------------------------
    def run_agent(self, name: str, evidence: dict[str, Any]) -> dict[str, Any]:
        os.environ.setdefault("OPENHANDS_SUPPRESS_BANNER", "1")
        with redirect_stdout(sys.stderr):
            from agent import run_agent_step

            return run_agent_step(name, self.config, self.root, self.workspace, evidence,
                                  persistence_dir=self.task_dir / "conversations")

    def triage(self) -> None:
        if not self.done("triage"):
            result = self.run_agent("triage", {"work_item": self.task["issue"]})
            self.record("triage", result)
        decision = _read_step(self.task_dir, self.steps, "triage")["decision"]
        if decision != "reproduce":
            self.finish("handoff" if decision == "handoff" else "skip")
            raise SystemExit(0)

    def reproduce(self) -> None:
        if self.task.get("case_path") is None:
            if not self.done("reproduce.prepare"):
                prepared = self.run_agent(
                    "reproduce", {"work_item": self.task["issue"], "mode": "prepare"}
                )
                self.record("reproduce.prepare", prepared)
            prepared = _read_step(self.task_dir, self.steps, "reproduce.prepare")
            if prepared["decision"] != "prepared":
                self.finish("handoff")
                raise SystemExit(0)
            args = SimpleNamespace(
                task=self.task_path, case_file=None, prepared=self.task_dir / self.steps["reproduce.prepare"]["result"],
                suffix=(prepared.get("case") or {}).get("suffix", ".ll"),
                check=self.task.get("check", "regression_command"),
                arg=self.task.get("args", []), target_branch=None, baseline_sha=None,
            )
            record_reproduction(args, self.config)
            self.task = read_object(self.task_path)
            self.steps = self.task["steps"]  # 同步刷新：record_reproduction 重写过磁盘上的 task.json

        if not self.done("reproduce.run-baseline"):
            if not vcs.is_clean(self.workspace):
                raise ValueError("The workspace has uncommitted changes; cannot test the baseline")
            remote = self.config["target"].get("remote", "origin")
            vcs.fetch(self.workspace, remote)
            if not self.task.get("baseline_sha"):
                self.task["baseline_sha"] = vcs.current_sha(self.workspace)
                self.save()
            vcs.checkout(self.workspace, self.task["baseline_sha"])
            result = run_case(self.config, self.task, self.task_dir, self.workspace,
                              role="baseline", logs_dir=self.task_dir / "logs")
            self.record("reproduce.run-baseline", result)

        if not self.done("reproduce.assess"):
            baseline = _read_step(self.task_dir, self.steps, "reproduce.run-baseline")
            evidence = load_task_evidence(self.task_path, {
                "work_item": self.task["issue"], "mode": "assess",
                "baseline": {k: baseline[k] for k in
                             ("case_id", "sha", "exit_code", "status", "log", "output_excerpt")}
                | {"baseline_sha": baseline["sha"]},
            }, "reproduce")
            assessed = self.run_agent("reproduce", evidence)
            self.record("reproduce.assess", assessed)
        assessed = _read_step(self.task_dir, self.steps, "reproduce.assess")
        if assessed["decision"] != "reproduced":
            self.finish("handoff")
            raise SystemExit(0)

    def develop(self) -> None:
        branch = f"ai/{_slug(self.task)}"
        if not self.done("develop"):
            remote = self.config["target"].get("remote", "origin")
            target_branch = self.task.get("target_branch")
            if not target_branch:
                raise ValueError("The task has no target_branch; set it before developing")
            if not vcs.is_clean(self.workspace):
                raise ValueError("The workspace has uncommitted changes before develop")
            vcs.ensure_branch(self.workspace, branch, f"{remote}/{target_branch}")
            reproduction = _read_step(self.task_dir, self.steps, "reproduce.assess")
            evidence = load_task_evidence(self.task_path, {
                "work_item": self.task["issue"], "reproduction": reproduction,
            }, "develop")
            edit = self.run_agent("develop", evidence)
            self.record("develop", edit)
        edit = _read_step(self.task_dir, self.steps, "develop")
        if edit["decision"] != "ready":
            self.finish("handoff")
            raise SystemExit(0)

        if not self.done("commit"):
            title = self.task["issue"].get("title", "LoongArch fix")
            message = f"[LoongArch] {title}\n\n{edit.get('notes', '')}".strip()
            sha = vcs.commit_files(self.workspace, edit["files"], message, branch_hint=branch)
            self.record("commit", {"branch": branch, "sha": sha, "files": edit["files"]})
        self.task["branch"] = _read_step(self.task_dir, self.steps, "commit")["branch"]
        self.save()

    def verify(self) -> None:
        if not self.done("verify"):
            if not vcs.is_clean(self.workspace):
                raise ValueError("The workspace has uncommitted changes; commit before verify")
            result = run_case(self.config, self.task, self.task_dir, self.workspace,
                              role="candidate", logs_dir=self.task_dir / "logs")
            self.record("verify", result)
        verification = _read_step(self.task_dir, self.steps, "verify")
        if verification["status"] != "passed":
            self.finish("failed", "Candidate verification failed; see steps/verify.json")
            raise SystemExit(1)

    def draft_pr(self) -> None:
        if not self.done("draft-pr"):
            commit = _read_step(self.task_dir, self.steps, "commit")
            result = publish_mr(self.config, self.task, self.task_dir, self.workspace,
                                source_branch=commit["branch"], steps_state=self.steps,
                                dry_run=self.dry_run)
            self.record("draft-pr", result)
        if self.dry_run:
            self.finish("stopped")
            raise SystemExit(0)

    def handoff(self) -> None:
        verification = _read_step(self.task_dir, self.steps, "verify")
        pr = _read_step(self.task_dir, self.steps, "draft-pr")
        commit = _read_step(self.task_dir, self.steps, "commit")
        report = {
            "issue": self.task["issue"].get("url") or self.task["issue"].get("iid"),
            "pull_request": pr.get("web_url"),
            "candidate_sha": verification["sha"],
            "baseline_sha": self.task.get("baseline_sha"),
            "verification": verification["status"],
            "changed_files": commit["files"],
            "pending": ["review-pr（人工或 run.py agent review-pr）", "GitLab CI"],
        }
        self.record("handoff", report)
        self.finish("done")

    # -- walker ------------------------------------------------------------
    def run(self) -> None:
        actions = {
            "triage": self.triage,
            "reproduce": self.reproduce,
            "develop": self.develop,
            "verify": self.verify,
            "draft-pr": self.draft_pr,
            "handoff": self.handoff,
        }
        keys = ["triage", "reproduce", "develop", "verify", "draft-pr", "handoff"]
        if self.dry_run:
            for key in keys:
                state = "已跳过（已完成）" if self.done(key) else "待执行"
                print(f"{key}: {state}")
            return
        for key in keys:
            actions[key]()
            if self.stop_after and _stage(key) == self.stop_after:
                self.finish("stopped")
                return


def run_pipeline(
    config: dict[str, Any], root: Path, task_path: Path, workspace: Path | None = None,
    stop_after: str | None = None, dry_run: bool = False,
) -> dict[str, Any]:
    task_path = task_path.resolve()
    task = read_object(task_path)
    if stop_after and stop_after not in STOP_KEYS:
        raise ValueError(f"--stop-after must be one of {sorted(STOP_KEYS)}")
    resolved = workspace or task.get("workspace") or config["target"].get("checkout")
    if not resolved:
        raise ValueError("Provide --workspace, task.workspace, or workflow.yaml target.checkout")
    workspace = Path(resolved).resolve()
    if not workspace.is_dir():
        raise ValueError(f"The workspace directory does not exist: {workspace}")
    pipeline = Pipeline(config, root, task_path, workspace, stop_after, dry_run)
    pipeline.task["workspace"] = str(workspace)
    pipeline.save()
    try:
        pipeline.run()
    except SystemExit:
        raise
    except Exception as error:
        pipeline.finish("failed", str(error))
        raise
    return read_object(task_path)
