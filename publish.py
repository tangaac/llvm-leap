"""Deterministic GitLab publisher: push the ai/* branch and manage a Draft MR.

No AI involved. Credentials come from the environment named by
workflow.yaml target.publish_token_env; the API base and project come from
config with environment fallbacks.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from gitlab import GitLabError, resolve_client
from taskio import now
from vcs import push as git_push


def build_description(task: dict[str, Any], task_dir: Path, steps_state: dict[str, Any]) -> str:
    issue = task.get("issue", {})
    lines = [
        f"Issue: {issue.get('url') or issue.get('iid', '?')}",
        f"Target branch: `{task.get('target_branch', '?')}`",
        "",
        "## 复现与验证",
        f"- 用例: `{task.get('case_path', '?')}` (case_id `{task.get('case_id', '?')[:16]}`)",
        f"- 检查: `{task.get('check', '?')}` {task.get('args', [])}",
    ]
    for role, key in (("基线", "reproduce.run-baseline"), ("候选", "verify")):
        entry = steps_state.get(key)
        if entry:
            result = json.loads((task_dir / entry["result"]).read_text(encoding="utf-8"))
            lines.append(
                f"- {role}: `{result['sha'][:12]}` {result['status']} "
                f"(exit {result['exit_code']}, log `{result['log']}`)"
            )
    develop = steps_state.get("develop")
    if develop:
        result = json.loads((task_dir / develop["result"]).read_text(encoding="utf-8"))
        files = ", ".join(f"`{f}`" for f in result.get("files", []))
        lines += ["", "## 改动", files]
    lines += ["", "---", "由 loongarch-llvm-workflow-template 流水线创建（AI 辅助，待人工复核）。"]
    return "\n".join(lines)


def publish(
    config: dict[str, Any],
    task: dict[str, Any],
    task_dir: Path,
    workspace: Path,
    source_branch: str,
    steps_state: dict[str, Any],
    dry_run: bool = False,
) -> dict[str, Any]:
    step = config["steps"]["draft-pr"]
    target_branch = task.get("target_branch")
    if not target_branch:
        raise GitLabError("The task has no target_branch; set it in task.json")
    title = task.get("issue", {}).get("title", "LoongArch fix")
    prefix = step.get("title_prefix", "[AI] ")
    if prefix and not title.startswith(prefix):
        title = prefix + title
    description = build_description(task, task_dir, steps_state)
    payload = {
        "source_branch": source_branch,
        "target_branch": target_branch,
        "title": title,
        "description": description,
    }
    if dry_run:
        return {"dry_run": True, "push": source_branch, "payload": payload, "finished_at": now()}

    client = resolve_client(config)
    git_push(workspace, source_branch, remote=config["target"].get("remote", "origin"))
    existing = client.request(
        "GET",
        f"/projects/{client.encoded_project}/merge_requests"
        f"?source_branch={source_branch}&state=opened",
    )
    if existing and step.get("reuse_existing_pr", True):
        mr = client.request(
            "PUT", f"/projects/{client.encoded_project}/merge_requests/{existing[0]['iid']}",
            payload,
        )
        action = "updated"
    else:
        mr = client.request(
            "POST", f"/projects/{client.encoded_project}/merge_requests", payload
        )
        action = "created"
    return {
        "action": action,
        "iid": mr["iid"],
        "web_url": mr["web_url"],
        "source_branch": source_branch,
        "target_branch": target_branch,
        "title": title,
        "finished_at": now(),
    }
