"""Label-driven dispatcher: poll GitLab, gate, run the pipeline, transition labels.

One pass per invocation (--once); cadence comes from the systemd timer.
Single-flight via flock. Dedup is task.json state itself: a task that is
terminal (done/handoff/skip/failed) is never restarted; a fresh or
interrupted one resumes.
"""

from __future__ import annotations

from argparse import ArgumentParser
from contextlib import redirect_stdout
import fcntl
import json
import os
from pathlib import Path
import sys
from typing import Any

from gitlab import resolve_client
from taskio import init_task, load_config, load_env_file, read_object, write_json

ROOT = Path(__file__).resolve().parent
TERMINAL = {"done", "handoff", "skip", "failed"}


def _labels(config: dict[str, Any]) -> dict[str, str]:
    return config.get("labels") or {
        "todo": "AI-todo", "doing": "AI-doing", "review": "AI-review",
        "failed": "AI-failed", "skipped": "AI-skipped", "handoff": "AI-handoff",
    }


def _work_root(config: dict[str, Any], override: str | None) -> Path:
    raw = override or (config.get("dispatch") or {}).get("work_root") or "work"
    root = Path(raw)
    return root if root.is_absolute() else (Path.cwd() / root)


def _task_path(work_root: Path, iid: int) -> Path:
    return work_root / f"issue-{iid}" / "task.json"


def _read_result(task_dir: Path, entry: dict[str, Any]) -> dict[str, Any]:
    return read_object(task_dir / entry["result"])


def _handoff_notes(task_dir: Path, steps: dict[str, Any]) -> str:
    """Notes from the newest step that decided handoff."""
    for key in ("handoff", "review-pr", "develop", "reproduce.assess", "triage"):
        entry = steps.get(key)
        if not entry:
            continue
        try:
            result = _read_result(task_dir, entry)
        except (OSError, ValueError, KeyError):
            continue
        if result.get("decision") == "handoff" and result.get("notes"):
            return result["notes"]
    return ""


def _comment_body(task: dict[str, Any], task_dir: Path) -> tuple[str, str]:
    """Return (label_key, comment body) for a finished pipeline run."""
    status = task.get("status")
    steps = task.get("steps", {})
    labels = None
    if status == "done":
        pr = steps.get("draft-pr")
        url = ""
        verification = ""
        if pr:
            result = _read_result(task_dir, pr)
            url = result.get("web_url", "")
            verify = steps.get("verify")
            if verify:
                verification = _read_result(task_dir, verify).get("status", "")
        return "review", f"流水线完成，Draft MR：{url or '(未获取链接)'}（验证：{verification}）"
    if status == "handoff":
        return "handoff", f"流水线转人工：{_handoff_notes(task_dir, steps)[:600] or '(无备注)'}"
    if status == "skip":
        return "skipped", "流水线判定超出范围（skip）。"
    if status == "failed":
        error = (task.get("error") or "")[:600]
        return "failed", f"流水线失败：{error or '(无错误信息)'}"
    return "doing", f"流水线未完成（status={status}），保留 doing 下次续跑。"


def _run_pipeline(config: dict[str, Any], task_path: Path) -> None:
    os.environ.setdefault("OPENHANDS_SUPPRESS_BANNER", "1")
    from orchestrator import run_pipeline

    with redirect_stdout(sys.stderr):
        run_pipeline(config, ROOT, task_path)


def dispatch_fixes(client, config: dict[str, Any], work_root: Path,
                   dry_run: bool = False) -> None:
    labels = _labels(config)
    default_branch = (config.get("dispatch") or {}).get("default_target_branch", "main")
    for issue in client.issues_by_label(labels["todo"]):
        iid = issue.get("iid") or issue.get("number")
        issue_labels = [l.get("title") if isinstance(l, dict) else str(l)
                        for l in issue.get("labels", [])]
        task_path = _task_path(work_root, iid)
        gate = "start"
        if labels["doing"] in issue_labels:
            gate = "skip-doing"
        elif task_path.exists():
            status = read_object(task_path).get("status", "new")
            gate = "resume" if status not in TERMINAL else f"skip-terminal({status})"
        print(f"[fix] issue !{iid} {issue.get('title', '')[:40]!r} → {gate}")
        if dry_run or gate.startswith("skip-"):
            continue
        if gate == "start":
            task = init_task(config, task_path, issue, target_branch=default_branch)
        else:
            task = read_object(task_path)
        client.issue_relabel(iid, issue_labels, add=(labels["doing"],),
                             remove=(labels["todo"],) if gate == "start" else ())
        try:
            _run_pipeline(config, task_path)
        except (SystemExit, Exception) as error:  # run_pipeline already recorded status
            print(f"[fix] issue !{iid} pipeline raised: {type(error).__name__}: {error}")
        task = read_object(task_path)
        label_key, body = _comment_body(task, task_path.parent)
        final_labels = [l for l in issue_labels if l != labels["doing"]]
        if label_key == "doing":
            final_labels.append(labels["doing"])
        for key in ("review", "handoff", "skipped", "failed"):
            if label_key == key:
                final_labels.append(labels[key])
        client.issue_relabel(iid, final_labels)
        client.issue_note(iid, body)
        print(f"[fix] issue !{iid} → {label_key}（已评论）")


def _find_verification(work_root: Path, source_branch: str) -> dict[str, Any] | None:
    if not work_root.exists():
        return None
    for task_path in sorted(work_root.glob("issue-*/task.json")):
        try:
            task = read_object(task_path)
        except (OSError, ValueError):
            continue
        if task.get("branch") != source_branch:
            continue
        entry = (task.get("steps") or {}).get("verify")
        if not entry:
            continue
        result = _read_result(task_path.parent, entry)
        return {"candidate_sha": result["sha"], "status": result["status"]}
    return None


def _review_one(client, config: dict[str, Any], work_root: Path, mr: dict[str, Any],
                dry_run: bool) -> bool:
    """Run a read-only review and post findings. Returns True when posted."""
    iid = mr.get("iid")
    head = mr.get("sha", "")
    if dry_run:
        print(f"[review] MR !{iid}（dry-run）将运行评审：head {head[:12]}")
        return False
    workspace = (config.get("target") or {}).get("checkout")
    if not workspace or not Path(workspace).is_dir():
        print(f"[review] MR !{iid} 跳过：无可用工作区（target.checkout）")
        return False
    diffs = client.merge_request_diff(iid)
    parts, total = [], 0
    for d in diffs:
        chunk = f"--- a/{d.get('old_path')}\n+++ b/{d.get('new_path')}\n{d.get('diff', '')}"
        parts.append(chunk)
        total += len(chunk)
    diff_text = "\n".join(parts)
    if total > 60000:
        diff_text = diff_text[:60000] + "\n[diff truncated: exceeds 60000 chars]"
    verification = _find_verification(work_root, mr.get("source_branch", ""))
    if verification and verification.get("candidate_sha") != head:
        verification = None  # branch moved on; evidence no longer exact-head
    evidence = {
        "candidate_sha": head,
        "diff": diff_text,
        "verification": verification or {"candidate_sha": head, "status": "incomplete"},
    }
    os.environ.setdefault("OPENHANDS_SUPPRESS_BANNER", "1")
    with redirect_stdout(sys.stderr):
        from agent import run_agent_step

        result = run_agent_step("review-pr", config, ROOT, Path(workspace), evidence)
    decision_map = {"pass": "通过", "changes_requested": "需修改", "handoff": "转人工"}
    lines = [f"## [AI] 评审意见（head `{head[:12]}`）",
             f"结论：**{decision_map.get(result.get('decision'), result.get('decision'))}**",
             "", result.get("notes", "")]
    findings = result.get("findings") or []
    if findings:
        lines.append("\n**问题清单：**")
        for f in findings:
            loc = f"（{f['path']}:{f['line']}）" if f.get("path") else ""
            lines.append(f"- {f.get('text', '')}{loc}")
    if not verification:
        lines.append("\n注：无精确 head 的验证证据，本结论未包含机器验证背书。")
    client.request("POST", f"/projects/{client.encoded_project}/merge_requests/{iid}/notes",
                   {"body": "\n".join(lines)})
    print(f"[review] MR !{iid} head {head[:12]} → 已贴评审（{result.get('decision')}）")
    return True


def dispatch_reviews(client, config: dict[str, Any], work_root: Path,
                     dry_run: bool = False) -> None:
    labels = _labels(config)
    dedup_name = (config.get("dispatch") or {}).get("review_dedup", "reviews.json")
    dedup_path = work_root / dedup_name
    reviewed: dict[str, str] = {}
    if dedup_path.exists():
        reviewed = read_object(dedup_path)
    for mr in client.merge_requests_by_label(labels["review"]):
        branch = mr.get("source_branch", "")
        if not branch.startswith("ai/"):
            continue
        if "loongarch-llvm-workflow-template" not in (mr.get("description") or ""):
            continue  # 影子期只评本流水线创建的 MR，避免与 llvm-ai-ops 评审重复
        iid, head = mr.get("iid"), mr.get("sha", "")
        if reviewed.get(str(iid)) == head:
            continue
        print(f"[review] MR !{iid} {branch} head {head[:12]} → 待评审")
        try:
            if _review_one(client, config, work_root, mr, dry_run):
                reviewed[str(iid)] = head
                work_root.mkdir(parents=True, exist_ok=True)
                write_json(dedup_path, reviewed)
        except (SystemExit, Exception) as error:
            print(f"[review] MR !{iid} 评审失败（下轮重试）：{type(error).__name__}: {error}")


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=ROOT / "workflow.yaml")
    parser.add_argument("--work-root", help="任务目录根（默认 dispatch.work_root 或 ./work）")
    parser.add_argument("--dry-run", action="store_true", help="只扫描打印，不做任何写操作")
    parser.add_argument("--skip-review", action="store_true", help="本轮不跑 MR 评审")
    args = parser.parse_args()

    load_env_file(ROOT / ".env")
    lock_path = Path(__file__).resolve().parent / ".dispatch.lock"
    with open(lock_path, "w") as lock:
        try:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except BlockingIOError:
            print("上一轮 dispatch 仍在运行，本轮跳过。")
            return
        config = load_config(args.config)
        client = resolve_client(config)
        work_root = _work_root(config, args.work_root)
        dispatch_fixes(client, config, work_root, dry_run=args.dry_run)
        if not args.skip_review:
            dispatch_reviews(client, config, work_root, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
