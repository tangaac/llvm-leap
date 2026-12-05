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
    if key.startswith("reproduce"):
        return "reproduce"
    if key == "commit":
        return "develop"
    if key.startswith(("review.", "revise.", "commit.r")):
        return "review"
    return key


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
        else:
            self.task.pop("error", None)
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

    def _commit_edits(self, key: str, edit: dict[str, Any], branch: str,
                      start_sha: str) -> None:
        title = self.task["issue"].get("title", "LoongArch fix")
        message = (edit.get("commit_message") or f"[LoongArch] {title}").strip()
        sha = vcs.commit_files(self.workspace, edit["files"], message, branch_hint=branch)
        self.record(key, {"branch": branch, "sha": sha, "files": edit["files"],
                          "start_sha": start_sha})

    def develop(self) -> None:
        branch = f"ai/{_slug(self.task)}"
        remote = self.config["target"].get("remote", "origin")
        target_branch = self.task.get("target_branch")
        if not target_branch:
            raise ValueError("The task has no target_branch; set it before developing")
        start_ref = f"{remote}/{target_branch}"
        if not self.done("develop"):
            if not vcs.is_clean(self.workspace):
                raise ValueError("The workspace has uncommitted changes before develop")
            vcs.ensure_branch(self.workspace, branch, start_ref)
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
            start_sha = vcs.git(self.workspace, "rev-parse", "--verify", start_ref)
            self._commit_edits("commit", edit, branch, start_sha)
        self.task["branch"] = _read_step(self.task_dir, self.steps, "commit")["branch"]
        self.save()

    def verify(self, key: str = "verify") -> None:
        if not self.done(key):
            if not vcs.is_clean(self.workspace):
                raise ValueError("The workspace has uncommitted changes; commit before verify")
            result = run_case(self.config, self.task, self.task_dir, self.workspace,
                              role="candidate", logs_dir=self.task_dir / "logs")
            self.record(key, result)
        verification = _read_step(self.task_dir, self.steps, key)
        if verification["status"] != "passed":
            self.finish("failed", f"Candidate verification failed; see steps/{key}.json")
            raise SystemExit(1)

    def draft_pr(self, key: str = "draft-pr") -> None:
        if not self.done(key):
            commit = _read_step(self.task_dir, self.steps, "commit")
            result = publish_mr(self.config, self.task, self.task_dir, self.workspace,
                                source_branch=commit["branch"], steps_state=self.steps,
                                dry_run=self.dry_run)
            self.record(key, result)
        if self.dry_run:
            self.finish("stopped")
            raise SystemExit(0)

    def _latest_verification(self, candidate: str) -> dict[str, Any]:
        best = None
        for key, entry in self.steps.items():
            if key == "verify" or key.startswith("verify.r"):
                if best is None or entry.get("finished_at", "") >= best[0]:
                    best = (entry.get("finished_at", ""),
                            _read_step(self.task_dir, self.steps, key))
        if best is None:
            return {"candidate_sha": candidate, "status": "incomplete"}
        result = best[1]
        status = result["status"] if result["sha"] == candidate else "incomplete"
        return {"candidate_sha": candidate, "status": status}

    def _post_review_comment(self, pr: dict[str, Any], head: str,
                             review: dict[str, Any]) -> None:
        from gitlab import resolve_client

        try:
            client = resolve_client(self.config)
        except Exception as error:
            print(f"[review] 未贴 MR 评论（无 GitLab 配置）：{error}")
            return
        decision_map = {"pass": "通过", "changes_requested": "需修改", "handoff": "转人工"}
        lines = [f"## [AI] 评审意见（head `{head[:12]}`）",
                 f"结论：**{decision_map.get(review.get('decision'), review.get('decision'))}**",
                 "", review.get("notes", "")]
        for f in review.get("findings") or []:
            loc = f"（{f['path']}:{f['line']}）" if f.get("path") else ""
            lines.append(f"- {f.get('text', '')}{loc}")
        try:
            client.request(
                "POST",
                f"/projects/{client.encoded_project}/merge_requests/{pr['iid']}/notes",
                {"body": "\n".join(lines)},
            )
        except Exception as error:
            print(f"[review] MR 评论失败：{error}")
        work_root = self.task_dir.parent.parent
        dedup_name = (self.config.get("dispatch") or {}).get("review_dedup", "reviews.json")
        dedup = work_root / dedup_name
        reviewed = read_object(dedup) if dedup.exists() else {}
        reviewed[str(pr.get("iid"))] = head  # 与派发器共享 exact-head 去重
        write_json(dedup, reviewed)

    def review_round(self, round_no: int) -> str:
        key = f"review.r{round_no}"
        if self.done(key):
            return _read_step(self.task_dir, self.steps, key).get("decision", "handoff")
        commit = _read_step(self.task_dir, self.steps, "commit")
        start_sha = commit.get("start_sha")
        if not start_sha:
            remote = self.config["target"].get("remote", "origin")
            start_sha = vcs.git(self.workspace, "merge-base", vcs.current_sha(self.workspace),
                                f"{remote}/{self.task.get('target_branch')}")
        candidate = vcs.current_sha(self.workspace)
        evidence = {
            "candidate_sha": candidate,
            "diff": vcs.diff(self.workspace, start_sha, candidate),
            "verification": self._latest_verification(candidate),
        }
        review = self.run_agent("review-pr", evidence)
        self.record(key, review)
        pr_keys = [k for k in self.steps if k == "draft-pr" or k.startswith("draft-pr.r")]
        if pr_keys:
            latest = max(pr_keys, key=lambda k: self.steps[k].get("finished_at", ""))
            pr = _read_step(self.task_dir, self.steps, latest)
            if pr.get("web_url") and not pr.get("dry_run"):
                self._post_review_comment(pr, candidate, review)
        return review.get("decision", "handoff")

    def handoff(self) -> None:
        verify_keys = [k for k in self.steps if k == "verify" or k.startswith("verify.r")]
        latest_verify = max(verify_keys, key=lambda k: self.steps[k].get("finished_at", ""),
                            default="verify")
        verification = _read_step(self.task_dir, self.steps, latest_verify)
        pr = _read_step(self.task_dir, self.steps, "draft-pr")
        commit = _read_step(self.task_dir, self.steps, "commit")
        review_rounds = {}
        for key in sorted(self.steps):
            if key.startswith("review.r"):
                review_rounds[key] = _read_step(self.task_dir, self.steps, key).get("decision")
        total_cost = round(sum(e.get("cost_usd") or 0 for e in self.steps.values()), 4)
        report = {
            "issue": self.task["issue"].get("url") or self.task["issue"].get("iid"),
            "pull_request": pr.get("web_url"),
            "candidate_sha": verification["sha"],
            "baseline_sha": self.task.get("baseline_sha"),
            "verification": verification["status"],
            "changed_files": commit["files"],
            "review_rounds": review_rounds or None,
            "cost_usd": total_cost,
            "pending": ["GitLab CI"],
        }
        self.record("handoff", report)
        self.finish("done")

    def review_loop(self) -> None:
        review_cfg = self.config["pipeline"].get("review") or {}
        max_rounds = int(review_cfg.get("max_rounds", 0))
        if max_rounds <= 0 or self.dry_run:
            return
        for round_no in range(1, max_rounds + 1):
            decision = self.review_round(round_no)
            if decision == "pass":
                return
            if decision == "handoff":
                self.finish("handoff")
                raise SystemExit(0)
            if round_no == max_rounds:
                self.finish("handoff", f"评审 {max_rounds} 轮未通过（changes_requested），转人工。")
                raise SystemExit(0)
            self.revise_round(round_no)
            self.verify(f"verify.r{round_no}")
            self.draft_pr(f"draft-pr.r{round_no}")

    def revise_round(self, round_no: int) -> None:
        review = _read_step(self.task_dir, self.steps, f"review.r{round_no}")
        branch = self.task.get("branch") or _read_step(self.task_dir, self.steps, "commit")["branch"]
        evidence = load_task_evidence(self.task_path, {
            "work_item": self.task["issue"],
            "review": {"decision": review.get("decision"), "notes": review.get("notes", ""),
                       "findings": review.get("findings", [])},
        }, "revise")
        edit = self.run_agent("revise", evidence)
        self.record(f"revise.r{round_no}", edit)
        if edit["decision"] != "ready":
            self.finish("handoff")
            raise SystemExit(0)
        original = _read_step(self.task_dir, self.steps, "commit")
        self._commit_edits(f"commit.r{round_no}", edit, branch,
                           original.get("start_sha") or original["sha"])

    # -- walker ------------------------------------------------------------
    def run(self) -> None:
        actions = {
            "triage": self.triage,
            "reproduce": self.reproduce,
            "develop": self.develop,
            "verify": self.verify,
            "draft-pr": self.draft_pr,
            "review": self.review_loop,
            "handoff": self.handoff,
        }
        keys = ["triage", "reproduce", "develop", "verify", "draft-pr", "review", "handoff"]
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
