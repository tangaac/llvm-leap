"""Read issue and merge request evidence from the configured GitLab project."""

import json
import os
import re
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlsplit
from urllib.request import Request, urlopen


class GitLabClient:
    def __init__(self, config):
        target = config.get("target") or {}
        self.api_url = (target.get("gitlab_api_url") or os.getenv("GITLAB_API_URL", "")).rstrip("/")
        self.project = target.get("gitlab_project") or os.getenv("GITLAB_PROJECT")
        self.token_env = target.get("token_env", "GITLAB_TOKEN")
        if not self.api_url or not self.project:
            raise ValueError("Configure the GitLab URL and project in workflow.yaml")
        self.project_path = f"/projects/{quote(str(self.project), safe='')}"

    def _number(self, url, kind):
        link, server = urlsplit(url), urlsplit(self.api_url)
        resource = re.fullmatch(
            rf"{re.escape(server.path)}/{re.escape(self.project)}/-/{kind}/([1-9]\d*)/?",
            unquote(link.path),
        )
        if (link.scheme, link.netloc.lower()) != (server.scheme, server.netloc.lower()) or not resource:
            raise ValueError(f"Expected a GitLab {kind} URL under {self.api_url}/{self.project}")
        return int(resource[1])

    def _get(self, path):
        token = os.getenv(self.token_env)
        if not token:
            raise ValueError(f"Set {self.token_env} to a GitLab token with read access")
        request = Request(self.api_url + "/api/v4" + self.project_path + path)
        request.add_unredirected_header("PRIVATE-TOKEN", token)
        try:
            with urlopen(request, timeout=60) as response:
                return json.load(response), response.headers.get("X-Next-Page", "")
        except HTTPError as error:
            raise RuntimeError(f"GitLab GET {path} returned HTTP {error.code}") from error

    def issue(self, url):
        iid = self._number(url, "issues")
        issue, _ = self._get(f"/issues/{iid}")
        return {**issue, "source": "internal"}

    @staticmethod
    def _revision(mr):
        refs = mr.get("diff_refs") or {}
        head = mr.get("sha") or refs.get("head_sha")
        base = refs.get("base_sha")
        if not base or not head or refs.get("head_sha") != head:
            raise ValueError("GitLab is still preparing the MR diff. Retry when it is ready")
        return base, head, mr["target_branch"]

    def merge_request(self, url):
        iid = self._number(url, "merge_requests")
        path = f"/merge_requests/{iid}"
        mr, _ = self._get(path)
        base, head, target = self._revision(mr)
        rows = []
        page = "1"
        while page:
            entries, page = self._get(f"{path}/diffs?per_page=100&page={page}")
            rows.extend(entries)
        latest, _ = self._get(path)
        if self._revision(latest) != (base, head, target):
            raise ValueError("GitLab changed the MR revision while collecting evidence. Retry")

        diff = "\n".join(
            f"--- a/{row['old_path']}\n+++ b/{row['new_path']}\n{row.get('diff') or ''}"
            for row in rows
        )
        count = str(mr.get("changes_count", ""))
        incomplete = (
            any(row.get("collapsed") or row.get("too_large") or not row.get("diff") for row in rows)
            or (count.isdigit() and int(count) > len(rows))
            or count.endswith("+")
        )
        pipeline = latest.get("head_pipeline") or {}
        status = "incomplete"
        if pipeline.get("sha") == head:
            status = {"success": "passed", "failed": "failed"}.get(pipeline.get("status"), status)
        return {
            "url": mr.get("web_url", url), "title": mr.get("title"), "description": mr.get("description"),
            "target_branch": target, "base_sha": base, "candidate_sha": head, "diff": diff,
            "diff_incomplete": incomplete,
            "verification": {"candidate_sha": head, "status": status, "source": "gitlab-ci"},
        }
