"""GitLab REST client shared by the publisher and the dispatcher."""

from __future__ import annotations

import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any


class GitLabError(RuntimeError):
    pass


def resolve_client(config: dict[str, Any]) -> "GitLabClient":
    """Build a client from workflow.yaml target.* with environment fallbacks."""
    target = config.get("target") or {}
    api_url = target.get("gitlab_api_url") or os.getenv("GITLAB_API_URL", "")
    project = target.get("gitlab_project") or os.getenv("GITLAB_PROJECT", "")
    token_env = target.get("publish_token_env", "GITLAB_PR_WRITE_TOKEN")
    token = os.getenv(token_env, "")
    if not api_url:
        raise GitLabError(
            "GitLab API base is not configured: set target.gitlab_api_url or GITLAB_API_URL"
        )
    if not project:
        raise GitLabError(
            "GitLab project is not configured: set target.gitlab_project or GITLAB_PROJECT"
        )
    if not token:
        raise GitLabError(f"The token environment variable {token_env} is not set")
    return GitLabClient(api_url, project, token)


class GitLabClient:
    def __init__(self, api_url: str, project: str, token: str) -> None:
        self.api_url = api_url.rstrip("/")
        self.project = project
        self.token = token
        self.encoded_project = urllib.parse.quote(project, safe="")

    def request(self, method: str, path: str, payload: Any = None) -> Any:
        url = self.api_url + "/api/v4" + path
        data = json.dumps(payload).encode("utf-8") if payload is not None else None
        request = urllib.request.Request(
            url, data=data, method=method,
            headers={"PRIVATE-TOKEN": self.token, "Content-Type": "application/json"},
        )
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                body = response.read()
        except urllib.error.HTTPError as error:
            detail = error.read()[:300].decode(errors="replace")
            raise GitLabError(f"{method} {path} -> HTTP {error.code}: {detail}") from error
        return json.loads(body) if body else None

    # -- issues ------------------------------------------------------------
    def issues_by_label(self, label: str, state: str = "opened") -> list[dict[str, Any]]:
        path = (f"/projects/{self.encoded_project}/issues?state={state}"
                f"&labels={urllib.parse.quote(label, safe='')}&order_by=updated_at")
        return self.request("GET", path) or []

    def issue_update(self, iid: int, payload: dict[str, Any]) -> dict[str, Any]:
        return self.request("PUT", f"/projects/{self.encoded_project}/issues/{iid}", payload)

    def issue_relabel(self, iid: int, current: list[str], add: tuple[str, ...] = (),
                      remove: tuple[str, ...] = ()) -> dict[str, Any]:
        labels = [l for l in current if l not in remove]
        labels += [l for l in add if l not in labels]
        return self.issue_update(iid, {"labels": ",".join(labels)})

    def issue_note(self, iid: int, body: str) -> dict[str, Any]:
        return self.request(
            "POST", f"/projects/{self.encoded_project}/issues/{iid}/notes", {"body": body}
        )

    # -- merge requests ----------------------------------------------------
    def merge_requests_by_label(self, label: str, state: str = "opened") -> list[dict[str, Any]]:
        path = (f"/projects/{self.encoded_project}/merge_requests?state={state}"
                f"&labels={urllib.parse.quote(label, safe='')}")
        return self.request("GET", path) or []

    def merge_request_diff(self, iid: int) -> list[dict[str, Any]]:
        return self.request("GET", f"/projects/{self.encoded_project}/merge_requests/{iid}/diffs")
