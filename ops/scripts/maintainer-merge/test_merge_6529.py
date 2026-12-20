import unittest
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
        "baseRef": {"target": {"oid": BASE}},
        "isInMergeQueue": False,
        "mergeable": "MERGEABLE",
        "mergeStateStatus": "BLOCKED",
        "reviewDecision": None,
        "latestReviews": {"nodes": [], "pageInfo": {"hasNextPage": False}},
        "reviewThreads": {"nodes": [], "pageInfo": {"hasNextPage": False}},
    }


class MergeTest(unittest.TestCase):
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
            m, "api", side_effect=[[{"id": 6, "slug": "team"}], {"state": "active"}]
        ):
            self.assertEqual(m.authority(REPO, "user", permissions, group), "team")
        with (
            patch.object(m, "api", return_value=[{"id": 7, "slug": "team"}]),
            self.assertRaises(ValueError),
        ):
            m.authority(REPO, "user", permissions, group)
        group["rules"].append({"type": "required_status_checks"})
        with self.assertRaises(ValueError):
            m.authority(REPO, "user", permissions, group)

    def test_unsafe_remote(self):
        with self.assertRaises(ValueError):
            m.repository("somewhere/else")
        with patch.object(m, "run", return_value="git@github.com:" + REPO + ".git"):
            self.assertEqual(m.repository(None), REPO)

    def invoke(self, args, after=None):
        info = {
            "full_name": REPO,
            "default_branch": "main",
            "archived": False,
            "disabled": False,
        }
        with (
            patch("sys.argv", ["seize-merge", "1", "-R", REPO] + args),
            patch.object(m, "get_pr", side_effect=[pull(), after or pull()]),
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

    def check_policy(self, *, approval=0, overlap=False, bypass="never", linear=False):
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
            "current_user_can_bypass": "pull_requests_only",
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
            "permissions": {"push": True, "admin": True},
            "allow_merge_commit": True,
            "allow_squash_merge": True,
        }
        with patch.object(m, "api", side_effect=[rules, access, quality]):
            return m.policy(REPO, "user", info)

    def test_policy_separates_access_from_quality(self):
        self.assertEqual(self.check_policy(), ("admin", "merge", {"build"}))
        self.assertEqual(self.check_policy(linear=True), ("admin", "squash", {"build"}))

    def test_refuse_policy_drift(self):
        for change in [{"approval": 1}, {"overlap": True}, {"bypass": "always"}]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.check_policy(**change)
