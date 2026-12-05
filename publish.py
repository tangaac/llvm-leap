"""Deterministic GitLab publisher: push the ai/* branch and manage a Draft MR.

No AI involved. Credentials come from the environment named by
workflow.yaml target.publish_token_env; the API base and project come from
config with environment fallbacks.
"""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any

from taskio import now
from vcs import push as git_push


class PublishError(RuntimeError):
    pass


def resolve_target(config: dict[str, Any]) -> dict[str, str]:
    target = config.get("target") or {}
    api_url = target.get("gitlab_api_url") or os.getenv("GITLAB_API_URL", "")
    project = target.get("gitlab_project") or os.getenv("GITLAB_PROJECT", "")
    token_env = target.get("publish_token_env", "GITLAB_PR_WRITE_TOKEN")
    token = os.getenv(token_env, "")
    if not api_url:
        raise PublishError(
            "GitLab API base is not configured: set target.gitlab_api_url or GITLAB_API_URL"
        )
    if not project:
        raise PublishError(
            "GitLab project is not configured: set target.gitlab_project or GITLAB_PROJECT"
        )
    if not token:
        raise PublishError(f"The publish token environment variable {token_env} is not set")
    return {"api_url": api_url, "project": project, "token": token}


def _request(target: dict[str, str], method: str, path: str, payload: Any = None) -> Any:
    url = target["api_url"].rstrip("/") + "/api/v4" + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(
        url, data=data, method=method,
        headers={"PRIVATE-TOKEN": target["token"], "Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=60) as response:
            body = response.read()
    except urllib.error.HTTPError as error:
        detail = error.read()[:300].decode(errors="replace")
        raise PublishError(f"{method} {path} -> HTTP {error.code}: {detail}") from error
    return json.loads(body) if body else None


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
    lines += ["", "---", "由 loongarch-llvm-workflow-template 流水线创建（Draft MR，待人工评审）。"]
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
        raise PublishError("The task has no target_branch; set it in task.json")
    title = task.get("issue", {}).get("title", "LoongArch fix")
    if step.get("draft", True) and not title.lower().startswith(("draft", "wip")):
        title = f"Draft: {title}"
    description = build_description(task, task_dir, steps_state)
    payload = {
        "source_branch": source_branch,
        "target_branch": target_branch,
        "title": title,
        "description": description,
    }
    if dry_run:
        return {"dry_run": True, "push": source_branch, "payload": payload, "finished_at": now()}

    target = resolve_target(config)
    git_push(workspace, source_branch, remote=config["target"].get("remote", "origin"))
    encoded = urllib.parse.quote(target["project"], safe="")
    existing = _request(
        target, "GET",
        f"/projects/{encoded}/merge_requests?source_branch={urllib.parse.quote(source_branch, safe='')}&state=opened",
    )
    if existing and step.get("reuse_existing_pr", True):
        mr = _request(target, "PUT", f"/projects/{encoded}/merge_requests/{existing[0]['iid']}", payload)
        action = "updated"
    else:
        mr = _request(target, "POST", f"/projects/{encoded}/merge_requests", payload)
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
