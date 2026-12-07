import contextlib
import io
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import run


BASE = "a" * 40
HEAD = "b" * 40
GITHUB_PR = "https://github.com/llvm/llvm-project/pull/42"
GITLAB = "http://ai-gitlab.loongnix.cn/sysdev-compiler-team/llvm-project"


class WorkflowTests(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()
        self.workspace = self.root / "checkout"

    def json_file(self, name, value):
        path = self.root / name
        path.write_text(json.dumps(value), encoding="utf-8")
        return str(path)

    def call(self, *args):
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            run.main(args)
        return json.loads(output.getvalue())

    def checkout(self):
        self.workspace.mkdir()
        self.git("init", "-q")
        self.git("-c", "user.name=Tester", "-c", "user.email=test@example.test",
                 "commit", "--allow-empty", "-qm", "Baseline")
        return self.git("rev-parse", "HEAD")

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.workspace), *args], text=True).strip()

    def test_triage_accepts_an_old_task_as_explicit_issue_input(self):
        issue = {"title": "Regression", "body": "LLVM IR example"}
        source = self.json_file("task.json", {"issue": issue, "baseline_sha": BASE})
        result = {"decision": "reproduce", "component": "LoongArch CodeGen", "notes": "Try llc."}
        with patch("run.run_session", return_value=result) as session:
            self.assertEqual(self.call("triage", source), result)
        session.assert_called_once()
        self.assertEqual(session.call_args.args[2], {"work_item": issue})

    def test_github_urls_use_read_only_inputs(self):
        url = "https://github.com/llvm/llvm-project/issues/42"
        issue = {"url": url, "title": "Fix", "state": "OPEN"}
        with (patch("github.GitHubClient._gh_json", return_value=issue) as gh,
              patch("run.run_session", return_value={"decision": "reproduce"}) as session):
            self.call("triage", url)
        self.assertEqual(gh.call_args.args[:3], ("issue", "view", "42"))
        self.assertEqual(session.call_args.args[2]["work_item"]["source"], "upstream")

        pr = {"url": GITHUB_PR, "title": "Fix", "body": "", "baseRefName": "main",
              "baseRefOid": BASE, "headRefOid": HEAD, "changedFiles": 1,
              "statusCheckRollup": [{"conclusion": "SUCCESS"}]}
        files = [[{"filename": "a.ll", "patch": "@@\n-old\n+new"}]]
        with (patch("github.GitHubClient._gh_json", side_effect=[pr, files, pr]) as gh,
              patch("run.run_session", return_value={"decision": "pass", "findings": []}) as session):
            report = self.call("review", GITHUB_PR)
        self.assertIn("--paginate", gh.call_args_list[1].args)
        self.assertEqual(session.call_args.args[0], "review")
        self.assertEqual(report["reviewed_sha"], HEAD)
        self.assertEqual(report["verification"]["status"], "passed")

    def test_gitlab_review_uses_diff_pages_and_ci_for_current_head(self):
        mr = {"sha": HEAD, "target_branch": "main", "changes_count": "2",
              "diff_refs": {"base_sha": BASE, "head_sha": HEAD},
              "head_pipeline": {"sha": "c" * 40, "status": "success"}}
        row = {"old_path": "a.ll", "new_path": "a.ll", "diff": "@@\n-old\n+new"}
        with (patch("gitlab.GitLabClient._get", side_effect=[
                  (mr, ""), ([row], "2"), ([row], ""), (mr, ""),
              ]) as get, patch("run.run_session", return_value={
                  "decision": "pass", "findings": [], "notes": "The changes look correct.",
              })):
            result = self.call("review", GITLAB + "/-/merge_requests/42")
        self.assertEqual([call.args[0] for call in get.call_args_list], [
            "/merge_requests/42", "/merge_requests/42/diffs?per_page=100&page=1",
            "/merge_requests/42/diffs?per_page=100&page=2", "/merge_requests/42",
        ])
        self.assertEqual(result["decision"], "handoff")
        self.assertEqual(result["verification"]["status"], "incomplete")

    def test_incomplete_diff_cannot_be_approved(self):
        source = self.json_file("review-input.json", {
            "base_sha": BASE, "candidate_sha": HEAD, "diff": "@@\n-old\n+new",
            "diff_incomplete": True, "verification": {"candidate_sha": HEAD, "status": "passed"},
        })
        with patch("run.run_session", return_value={
            "decision": "pass", "findings": [], "notes": "The visible diff is correct.",
        }):
            result = self.call("review", source)
        self.assertEqual(result["decision"], "handoff")

    def test_changed_mr_revision_stops_before_review(self):
        mr = {"target_branch": "main", "diff_refs": {"base_sha": BASE, "head_sha": HEAD}}
        latest = {**mr, "diff_refs": {**mr["diff_refs"], "head_sha": "c" * 40}}
        with (patch("gitlab.GitLabClient._get", side_effect=[(mr, ""), ([], ""), (latest, "")]),
              patch("run.run_session") as session, contextlib.redirect_stderr(io.StringIO())):
            with self.assertRaises(SystemExit) as error:
                self.call("review", GITLAB + "/-/merge_requests/42")
        self.assertEqual(error.exception.code, 2)
        session.assert_not_called()

    def test_development_leaves_patch_in_checkout_and_uses_explicit_review(self):
        base = self.checkout()
        self.git("-c", "user.name=Tester", "-c", "user.email=test@example.test",
                 "commit", "--allow-empty", "-qm", "Candidate")
        head = self.git("rev-parse", "HEAD")
        issue = self.json_file("issue.json", {"title": "Fix LoongArch regression"})
        review = self.json_file("review.json", {
            "reviewed_sha": head, "findings": [{"text": "Cover the adjacent case."}],
        })

        def edit(action, _config, evidence, workspace, _persistence):
            self.assertEqual(action, "develop")
            self.assertEqual(evidence["baseline_sha"], base)
            self.assertEqual(evidence["review"]["reviewed_sha"], head)
            (workspace / "regression.ll").write_text("; regression case\n", encoding="utf-8")
            return {"decision": "ready", "checks": [{"command": "llvm-lit regression.ll",
                                                    "observation": "PASS"}]}

        with patch("run.run_session", side_effect=edit) as session:
            result = self.call("develop", issue, "--workspace", str(self.workspace),
                               "--base", base, "--review", review)
        session.assert_called_once()
        self.assertEqual(result["changes"], "?? regression.ll")
        self.assertEqual(self.git("rev-parse", "HEAD"), head)
        self.assertFalse((self.workspace / "candidate.json").exists())

    def test_development_rejects_stale_feedback(self):
        base = self.checkout()
        issue = self.json_file("issue.json", {"title": "Fix LoongArch regression"})
        review = self.json_file("review.json", {
            "reviewed_sha": HEAD, "findings": [{"text": "Cover the adjacent case."}],
        })
        errors = io.StringIO()
        with patch("run.run_session") as session, contextlib.redirect_stderr(errors):
            with self.assertRaises(SystemExit):
                self.call("develop", issue, "--workspace", str(self.workspace),
                          "--base", base, "--review", review)
        self.assertIn("current HEAD", errors.getvalue())
        session.assert_not_called()


if __name__ == "__main__":
    unittest.main()
