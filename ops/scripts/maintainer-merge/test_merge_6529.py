import hashlib
import unittest
from pathlib import Path
from subprocess import CompletedProcess
from unittest.mock import patch

import merge_6529 as m

HEAD = "a" * 40
BASE = "b" * 40
REPO = m.ORG + "/sample"


def pull():
    return {
        "state": "OPEN",
        "isDraft": False,
        "headRefOid": HEAD,
        "baseRefName": "main",
        "baseRef": {"target": {"oid": BASE}, "branchProtectionRule": None},
        "isInMergeQueue": False,
        "mergeable": "MERGEABLE",
        "mergeStateStatus": "BLOCKED",
        "reviewDecision": None,
        "latestReviews": {"nodes": [], "pageInfo": {"hasNextPage": False}},
        "reviewThreads": {"nodes": [], "pageInfo": {"hasNextPage": False}},
    }


class MergeTest(unittest.TestCase):
    def test_documented_checksum(self):
        source = Path(m.__file__)
        digest = hashlib.sha256(source.read_bytes().replace(b"\r\n", b"\n")).hexdigest()
        self.assertIn(
            f"`{digest}`", (source.parents[3] / "AGENTS.md").read_text("utf-8")
        )

    def test_blocked_is_not_a_denial(self):
        self.assertEqual(m.validate_pr(pull(), HEAD), (BASE, HEAD))

    def test_refuse_unready(self):
        for field, value in [
            ("state", "CLOSED"),
            ("isDraft", True),
            ("headRefOid", BASE),
            ("mergeable", "CONFLICTING"),
            ("mergeStateStatus", "BEHIND"),
            ("reviewDecision", "CHANGES_REQUESTED"),
            ("baseRefName", "other"),
            (
                "reviewThreads",
                {"nodes": [{"isResolved": False}], "pageInfo": {"hasNextPage": False}},
            ),
        ]:
            with self.subTest(field=field), self.assertRaises(ValueError):
                m.validate_pr({**pull(), field: value}, HEAD)

    def test_required_checks(self):
        for state in ["PENDING", "FAILURE", "CANCELLED", "UNKNOWN"]:
            with self.assertRaises(ValueError):
                m.validate_checks({"test"}, [{"name": "test", "state": state}])
        with self.assertRaises(ValueError):
            m.validate_checks({"test"}, [])
        m.validate_checks({"test"}, [{"name": "test", "state": "SUCCESS"}])

    def test_blocked_by_classic_required_check(self):
        pr = pull()
        pr["baseRef"]["branchProtectionRule"] = {
            "requiresStatusChecks": True,
            "requiredStatusCheckContexts": ["classic"],
        }
        with (
            patch.object(
                m, "run", return_value='[{"name":"classic","state":"PENDING"}]'
            ),
            self.assertRaisesRegex(ValueError, "classic PENDING"),
        ):
            self.invoke(["--merge", HEAD], before=pr)
        with self.assertRaisesRegex(ValueError, "classic checks changed"):
            self.invoke(["--merge", HEAD], after=pr)
        pr["baseRef"]["branchProtectionRule"]["requiredStatusCheckContexts"] = None
        with self.assertRaisesRegex(ValueError, "verify classic"):
            m.classic_checks(pr)

    def test_team_and_authority(self):
        group = {
            "current_user_can_bypass": "pull_requests_only",
            "rules": [{"type": "update"}],
            "bypass_actors": [
                {"actor_id": 6, "actor_type": "Team", "bypass_mode": "pull_request"}
            ],
        }
        permissions = {"push": True, "admin": True}
        with patch.object(
            m, "api", side_effect=[[[{"id": 6, "slug": "team"}]], {"state": "active"}]
        ):
            self.assertEqual(m.authority(REPO, "user", permissions, group), "team")
        with (
            patch.object(m, "api", return_value=[[{"id": 7, "slug": "team"}]]),
            self.assertRaises(ValueError),
        ):
            m.authority(REPO, "user", permissions, group)
        group["rules"].append({"type": "required_status_checks"})
        with self.assertRaises(ValueError):
            m.authority(REPO, "user", permissions, group)

    def test_verify_later_team(self):
        pages = [[{"id": 6, "slug": "one"}], [{"id": 7, "slug": "two"}]]
        entries = [{"actor_id": i, "actor_type": "Team"} for i in (6, 7)]
        with patch.object(
            m, "api", side_effect=[pages, ValueError("HTTP 404"), {"state": "active"}]
        ):
            self.assertEqual(m.active_team("user", entries), "two")
        for code in ("HTTP 401", "HTTP 403", "HTTP 500"):
            with (
                patch.object(m, "api", side_effect=[pages, ValueError(code)]),
                self.assertRaisesRegex(ValueError, code),
            ):
                m.active_team("user", entries)

    def test_check_report_on_nonzero_exit(self):
        for code, state in ((1, "FAILURE"), (8, "PENDING")):
            stdout = m.json.dumps([{"name": "build", "state": state}])
            result = CompletedProcess([], code, stdout=stdout, stderr="")
            with (
                patch.object(m.subprocess, "run", return_value=result),
                self.assertRaisesRegex(ValueError, "build " + state),
            ):
                m.validate_checks(
                    {"build"}, m.json.loads(m.run("gh", check_report=True))
                )

    def test_unsafe_remote(self):
        with self.assertRaises(ValueError):
            m.repository("somewhere/else")
        with patch.object(m, "run", return_value="git@github.com:" + REPO + ".git"):
            self.assertEqual(m.repository(None), REPO)

    def invoke(self, args, after=None, before=None):
        info = {
            "full_name": REPO,
            "default_branch": "main",
            "archived": False,
            "disabled": False,
        }
        with (
            patch("sys.argv", ["seize-merge", "1", "-R", REPO] + args),
            patch.object(m, "get_pr", side_effect=[before or pull(), after or pull()]),
            patch.object(m, "policy", return_value=("team", "squash", set())),
            patch.object(
                m,
                "api",
                side_effect=[
                    {"login": "user"},
                    info,
                    {"behind_by": 0, "ahead_by": 1},
                    {"merged": True, "sha": HEAD},
                ],
            ) as api,
            patch("builtins.print"),
        ):
            m.main()
            return api.call_args_list

    def test_preflight_is_read_only(self):
        self.assertTrue(all("PUT" not in call.args for call in self.invoke([])))

    def test_unstable_with_no_required_checks(self):
        with self.assertRaisesRegex(ValueError, "failing CI"):
            self.invoke(
                ["--merge", HEAD], before={**pull(), "mergeStateStatus": "UNSTABLE"}
            )

    def test_merge_pins_reviewed_head(self):
        self.assertEqual(
            self.invoke(["--merge", HEAD])[-1].args,
            (
                "repos/" + REPO + "/pulls/1/merge",
                "--method",
                "PUT",
                "-f",
                "sha=" + HEAD,
                "-f",
                "merge_method=squash",
            ),
        )

    def test_base_changed(self):
        with self.assertRaises(ValueError):
            self.invoke(
                ["--merge", HEAD], {**pull(), "baseRef": {"target": {"oid": HEAD}}}
            )

    def check_policy(
        self,
        *,
        approval=0,
        overlap=False,
        bypass="never",
        linear=False,
        hidden=False,
        admin=True,
        permission="pull_requests_only",
        no_checks=False,
    ):
        options = {
            "required_approving_review_count": approval,
            "required_reviewers": [],
            "require_code_owner_review": False,
            "require_last_push_approval": False,
            "allowed_merge_methods": ["merge", "squash"],
        }
        policy = {
            "update": {},
            "pull_request": options,
            "deletion": {},
            "non_fast_forward": {},
            "required_status_checks": {
                "required_status_checks": [{"context": "build"}]
            },
        }
        if linear:
            policy["required_linear_history"] = {}
        if no_checks:
            del policy["required_status_checks"]
        rules = [
            {
                "type": kind,
                "parameters": params,
                "ruleset_id": 1 if kind == "update" else 2,
                "ruleset_source_type": "Repository",
                "ruleset_source": REPO,
            }
            for kind, params in policy.items()
        ]
        if overlap:
            rules.append(rules[0])
        access = {
            "enforcement": "active",
            "current_user_can_bypass": permission,
            "rules": [{"type": "update"}],
            "bypass_actors": [
                {
                    "actor_type": "RepositoryRole",
                    "actor_id": 5,
                    "bypass_mode": "pull_request",
                }
            ],
        }
        quality = {
            "enforcement": "active",
            "current_user_can_bypass": bypass,
            "bypass_actors": [],
        }
        info = {
            "permissions": {"push": True, "admin": admin},
            "allow_merge_commit": True,
            "allow_squash_merge": True,
        }
        if hidden:
            del access["bypass_actors"], quality["bypass_actors"]
        with patch.object(m, "api", side_effect=[rules, access, quality]):
            return m.policy(REPO, "user", info)

    def test_policy_separates_access_from_quality(self):
        self.assertEqual(self.check_policy(), ("admin", "merge", {"build"}))
        self.assertEqual(self.check_policy(linear=True), ("admin", "squash", {"build"}))
        self.assertEqual(self.check_policy(no_checks=True), ("admin", "merge", set()))

    def test_hidden_lists_require_explicit_effective_permissions(self):
        via, method, checks = self.check_policy(hidden=True, admin=False)
        self.assertIn("actor list hidden", via)
        self.assertEqual((method, checks), ("merge", {"build"}))
        for change in (
            {"permission": "never"},
            {"permission": "always"},
            {"permission": None},
            {"bypass": "pull_requests_only"},
            {"bypass": None},
            {"admin": True},
        ):
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.check_policy(**{"hidden": True, "admin": False, **change})

    def test_refuse_policy_drift(self):
        for change in [{"approval": 1}, {"overlap": True}, {"bypass": "always"}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.check_policy(**change)
