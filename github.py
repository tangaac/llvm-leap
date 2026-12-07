"""Read upstream issue and pull request evidence with the GitHub CLI."""

import json
import os
import re
import subprocess
from urllib.parse import urlparse


class GitHubClient:
    def __init__(self, config):
        upstream = (config.get("sources") or {}).get("upstream") or {}
        self.repository = upstream.get("repository", "llvm/llvm-project")
        self.token_env = upstream.get("token_env")

    def _number(self, url, kind):
        parsed = urlparse(url)
        match = re.fullmatch(rf"/{re.escape(self.repository)}/{kind}/([1-9]\d*)/?",
                             parsed.path, re.IGNORECASE)
        if parsed.scheme != "https" or parsed.netloc.lower() != "github.com" or not match:
            raise ValueError(f"Expected a GitHub {kind} URL under {self.repository}")
        return int(match[1])

    def _gh_json(self, *args):
        env = {**os.environ, "GH_HOST": "github.com", "GH_PROMPT_DISABLED": "1"}
        if self.token_env and (token := env.get(self.token_env)):
            env["GH_TOKEN"] = token
        try:
            result = subprocess.run(["gh", *args], env=env, capture_output=True, text=True,
                                    timeout=60)
        except FileNotFoundError as error:
            raise RuntimeError("GitHub URL commands require the GitHub CLI (gh)") from error
        except subprocess.TimeoutExpired as error:
            raise RuntimeError("GitHub CLI request timed out") from error
        if result.returncode:
            raise RuntimeError(result.stderr.strip() or f"gh exited with status {result.returncode}")
        return json.loads(result.stdout)

    def issue(self, url):
        number = self._number(url, "issues")
        issue = self._gh_json("issue", "view", str(number), "--repo", self.repository,
                              "--json", "number,title,body,url,state,labels")
        return {**issue, "source": "upstream", "state": issue["state"].lower()}

    def _verification(self, pr):
        states = {str(check.get("state") or check.get("conclusion") or "pending").lower()
                  for check in pr.get("statusCheckRollup") or []}
        if states & {"failure", "error", "timed_out", "action_required", "startup_failure"}:
            status = "failed"
        elif "success" in states and states <= {"success", "neutral", "skipped"}:
            status = "passed"
        else:
            status = "incomplete"
        return {"candidate_sha": pr["headRefOid"], "status": status, "source": "github-ci"}

    def pull_request(self, url):
        number = self._number(url, "pull")
        view = ("pr", "view", str(number), "--repo", self.repository, "--json")
        revision = "baseRefOid,headRefOid,baseRefName"
        pr = self._gh_json(*view, f"{revision},url,title,body,changedFiles,statusCheckRollup")
        pages = self._gh_json("api", "--method", "GET", "--hostname", "github.com",
                              "--paginate", "--slurp",
                              f"repos/{self.repository}/pulls/{number}/files?per_page=100")
        files = [row for page in pages for row in page]
        latest = self._gh_json(*view, revision)
        if any(latest[key] != pr[key] for key in revision.split(",")):
            raise ValueError("GitHub changed the PR revision while collecting evidence; retry")
        diff = "\n".join(
            f"--- a/{row.get('previous_filename', row['filename'])}\n"
            f"+++ b/{row['filename']}\n{row.get('patch', '')}" for row in files
        )
        return {
            "url": pr["url"], "title": pr["title"], "description": pr["body"],
            "target_branch": pr["baseRefName"], "base_sha": pr["baseRefOid"],
            "candidate_sha": pr["headRefOid"],
            "diff": diff, "diff_incomplete": (len(files) != pr["changedFiles"]
                                             or any(not row.get("patch") for row in files)),
            "verification": self._verification(pr),
        }
