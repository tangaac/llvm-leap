"""Deterministic git operations. All writes are constrained to ai/* branches."""

from __future__ import annotations

import subprocess
from pathlib import Path


def git(cwd: Path | str, *args: str) -> str:
    result = subprocess.run(
        ["git", *args], cwd=str(cwd), capture_output=True, text=True
    )
    if result.returncode != 0:
        detail = result.stderr.strip() or result.stdout.strip()
        raise RuntimeError(f"git {' '.join(args)} failed: {detail[-400:]}")
    return result.stdout.strip()


def current_sha(cwd: Path | str) -> str:
    return git(cwd, "rev-parse", "HEAD")


def is_clean(cwd: Path | str) -> bool:
    return git(cwd, "status", "--porcelain") == ""


def fetch(cwd: Path | str, remote: str = "origin") -> None:
    git(cwd, "fetch", remote, "--prune")


def checkout(cwd: Path | str, ref: str) -> None:
    git(cwd, "checkout", "--quiet", "--detach", ref)


def diff(cwd: Path | str, start: str, end: str) -> str:
    return git(cwd, "diff", f"{start}..{end}")


def ensure_branch(cwd: Path | str, branch: str, start_ref: str) -> None:
    """Check out `branch`, (re)creating it from start_ref when absent."""
    probe = subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", f"refs/heads/{branch}"],
        cwd=str(cwd), capture_output=True,
    )
    if probe.returncode == 0:
        git(cwd, "checkout", "--quiet", branch)
    else:
        git(cwd, "checkout", "--quiet", "-B", branch, start_ref)


def guard_task_branch(branch: str) -> None:
    """Red line: the pipeline only ever writes to ai/* branches."""
    if not branch.startswith("ai/") or branch.rstrip("/") == "ai":
        raise ValueError(f"Refusing to operate on non-task branch {branch!r}")


def commit_files(cwd: Path | str, files: list[str], message: str, branch_hint: str) -> str:
    guard_task_branch(branch_hint)
    root = Path(cwd).resolve()
    staged = []
    for name in files:
        path = (root / name).resolve()
        if (not path.is_relative_to(root) or ".git" in path.relative_to(root).parts
                or not path.is_file()):
            raise ValueError(f"Edited file is missing or outside the checkout: {name}")
        staged.append(str(path.relative_to(root)))
    if not is_clean_after_add(cwd, staged):
        git(cwd, "add", "--", *staged)
        git(cwd, "commit", "--quiet", "-m", message)
    return current_sha(cwd)


def is_clean_after_add(cwd: Path | str, files: list[str]) -> bool:
    """True when none of the staged files carries modifications."""
    changed = git(cwd, "status", "--porcelain", "--", *files)
    return changed == ""


def push(cwd: Path | str, branch: str, remote: str = "origin") -> None:
    guard_task_branch(branch)
    git(cwd, "push", remote, f"refs/heads/{branch}:refs/heads/{branch}")
