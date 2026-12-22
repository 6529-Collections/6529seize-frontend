#!/usr/bin/env python3
"""Check one authorized 6529 pull request. Only --merge SHA requests a merge."""

import argparse
import json
import re
import subprocess
import sys

ORG = "6529-Collections"
QUERY = """
query($owner:String!, $repo:String!, $pr:Int!) {
  viewer { login }
  repository(owner:$owner,name:$repo) {
    pullRequest(number:$pr) {
      state isDraft headRefOid baseRefName
      baseRef {
        target { oid }
        branchProtectionRule { requiresStatusChecks requiredStatusCheckContexts }
      }
      mergeable mergeStateStatus reviewDecision isInMergeQueue
      latestReviews(first:100) { nodes { state } pageInfo { hasNextPage } }
      reviewThreads(first:100) { nodes { isResolved } pageInfo { hasNextPage } }
    }
  }
}
"""


def require(ok, message):
    if not ok:
        raise ValueError(message)


def run(*args, check_report=False):
    result = subprocess.run(
        args, check=False, capture_output=True, text=True, encoding="utf-8", timeout=90
    )
    if check_report and result.returncode in (1, 8) and result.stdout.strip():
        checks = json.loads(result.stdout)
        if any(c["state"] not in PASSING for c in checks):
            return result.stdout.strip()
    require(result.returncode == 0, result.stderr.strip() or f"{args[0]} failed")
    return result.stdout.strip()


def api(path, *args):
    return json.loads(run("gh", "api", "--hostname", "github.com", path, *args))


def repository(value):
    if not value:
        remote = run("git", "remote", "get-url", "origin")
        match = re.fullmatch(
            r"(?:https://github\.com/|git@github\.com:|ssh://git@github\.com/)([^/]+/[^/]+?)(?:\.git)?/?",
            remote,
        )
        require(match, "Supply -R 6529-Collections/REPOSITORY for this remote.")
        value = match[1]
    require(
        re.fullmatch(ORG + r"/[A-Za-z0-9][A-Za-z0-9_.-]*", value),
        "Expected a 6529-Collections repository.",
    )
    return value


def get_pr(repo, number, actor):
    data = api(
        "graphql",
        "-f",
        "query=" + QUERY,
        "-f",
        "owner=" + ORG,
        "-f",
        "repo=" + repo.split("/")[1],
        "-F",
        f"pr={number}",
    )["data"]
    require(data["viewer"]["login"] == actor, "GitHub identity changed.")
    return data["repository"]["pullRequest"]


def validate_pr(pr, expected=None):
    require(
        pr and pr["state"] == "OPEN" and not pr["isDraft"],
        "Expected an open, non-draft PR.",
    )
    require(
        pr["baseRefName"] == "main" and not pr["isInMergeQueue"],
        "Expected main with no merge queue.",
    )
    require(
        not expected or pr["headRefOid"] == expected,
        "Head changed. Review the new commit.",
    )
    require(
        pr["mergeable"] == "MERGEABLE"
        and pr["mergeStateStatus"] in {"CLEAN", "BLOCKED", "UNSTABLE", "HAS_HOOKS"},
        f"Check merge state {pr['mergeStateStatus']}.",
    )
    for key in ("reviewThreads", "latestReviews"):
        require(
            not pr[key]["pageInfo"]["hasNextPage"],
            f"More than 100 {key}. Inspect all pages separately.",
        )
    require(
        all(t["isResolved"] for t in pr["reviewThreads"]["nodes"]),
        "Resolve outstanding review threads.",
    )
    require(
        pr["reviewDecision"] in (None, "APPROVED")
        and all(
            r["state"] != "CHANGES_REQUESTED" for r in pr["latestReviews"]["nodes"]
        ),
        "Check outstanding reviews and any additional approval policy.",
    )
    return pr["baseRef"]["target"]["oid"], pr["headRefOid"]


def active_team(actor, actors):
    eligible = {a["actor_id"] for a in actors if a["actor_type"] == "Team"}
    if not eligible:
        return None
    pages = api(f"orgs/{ORG}/teams?per_page=100", "--paginate", "--slurp")
    for team in (team for page in pages for team in page if team["id"] in eligible):
        slug = team["slug"]
        try:
            relation = api(f"orgs/{ORG}/teams/{slug}/memberships/{actor}")
        except ValueError as error:
            if "HTTP 404" in str(error):
                continue
            raise
        if relation["state"] == "active":
            return slug
    return None


def hidden_actors(group, permissions):
    # GitHub omits the list for callers without ruleset write access. In that case
    # we can verify this actor's effective permission, not the whole roster.
    return "bypass_actors" not in group and permissions.get("admin") is False


def authority(repo, actor, permissions, access):
    require(
        access["current_user_can_bypass"] == "pull_requests_only"
        and access["rules"] == [{"type": "update"}],
        "Expected PR-only permission for the update rule alone.",
    )
    require(permissions["push"], "No push permission for this repository.")
    if hidden_actors(access, permissions):
        return "GitHub PR-only permission (actor list hidden)"
    actors = access.get("bypass_actors")
    require(
        actors and all(a["bypass_mode"] == "pull_request" for a in actors),
        "Check the merge actor list.",
    )
    for entry in actors:
        if entry["actor_type"] == "RepositoryRole":
            role = {2: "maintain", 5: "admin"}.get(entry["actor_id"])
            if role and permissions[role]:
                return role
    team = active_team(actor, actors)
    require(team, f"Could not verify the merge role or team in {repo}.")
    return team


def policy(repo, actor, info):
    prefix = f"repos/{repo}"
    rules = api(prefix + "/rules/branches/main?per_page=100")
    by_type = {r["type"]: r for r in rules}
    require(
        len(by_type) == len(rules) < 100
        and {"update", "pull_request", "deletion", "non_fast_forward"} <= set(by_type),
        "Missing or overlapping branch rules. Inspect the current policy.",
    )
    sets = {}
    for rule in rules:
        require(
            rule["ruleset_source_type"] == "Repository"
            and rule["ruleset_source"] == repo,
            "Inspect inherited rules before merging.",
        )
        key = rule["ruleset_id"]
        if key not in sets:
            sets[key] = api(f"{prefix}/rulesets/{key}")
        group = sets[key]
        require(group["enforcement"] == "active", "Branch rules changed.")
        if rule["type"] != "update":
            require(
                group["current_user_can_bypass"] == "never"
                and (
                    group.get("bypass_actors") == []
                    or hidden_actors(group, info["permissions"])
                ),
                "Quality rules must be independent of merge permission.",
            )
    access = sets[by_type["update"]["ruleset_id"]]
    via = authority(repo, actor, info["permissions"], access)
    pr = by_type["pull_request"]["parameters"]
    require(
        pr["required_approving_review_count"] == 0
        and not pr["required_reviewers"]
        and not pr["require_code_owner_review"]
        and not pr["require_last_push_approval"],
        "Approval policy changed. Check the effective rules.",
    )
    methods = [
        method
        for method in ("merge", "squash", "rebase")
        if method in pr["allowed_merge_methods"]
        and info[
            "allow_" + ("merge_commit" if method == "merge" else method + "_merge")
        ]
        and not (method == "merge" and "required_linear_history" in by_type)
    ]
    require(methods, "No compatible merge method.")
    expected = (
        by_type.get("required_status_checks", {})
        .get("parameters", {})
        .get("required_status_checks", [])
    )
    return via, methods[0], {item["context"] for item in expected}


PASSING = ("SUCCESS", "NEUTRAL", "SKIPPED")


def validate_checks(required, checks):
    missing = required - {c["name"] for c in checks}
    failed = [c["name"] + " " + c["state"] for c in checks if c["state"] not in PASSING]
    require(
        not missing and not failed,
        "Check required CI. " + ", ".join(sorted(missing) + failed),
    )


def classic_checks(pr):
    protection = pr["baseRef"]["branchProtectionRule"]
    if protection is None or protection["requiresStatusChecks"] is False:
        return set()
    contexts = protection["requiredStatusCheckContexts"]
    require(
        protection["requiresStatusChecks"] is True and isinstance(contexts, list),
        "Could not verify classic branch checks.",
    )
    return set(contexts)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("pr", type=int)
    parser.add_argument(
        "-R", "--repo", help="6529-Collections/REPOSITORY (defaults to origin)"
    )
    parser.add_argument(
        "--merge", metavar="SHA", help="Merge only the reviewed 40-character head SHA"
    )
    args = parser.parse_args()
    require(
        args.pr > 0
        and (args.merge is None or re.fullmatch("[0-9a-f]{40}", args.merge)),
        "Use a positive PR number and a full head SHA.",
    )
    repo = repository(args.repo)
    actor = api("user")["login"]
    prefix = "repos/" + repo
    info = api(prefix)
    require(
        info["full_name"] == repo
        and info["default_branch"] == "main"
        and not info["archived"]
        and not info["disabled"],
        "Check the repository and default branch.",
    )
    before = get_pr(repo, args.pr, actor)
    base, head = validate_pr(before, args.merge)
    via, method, required = policy(repo, actor, info)
    required |= classic_checks(before)
    comparison = api(f"{prefix}/compare/{base}...{head}?per_page=1")
    require(
        comparison["behind_by"] == 0 and comparison["ahead_by"] > 0,
        "Update the branch and recheck CI.",
    )
    if required:
        checks = json.loads(
            run(
                "gh",
                "pr",
                "checks",
                str(args.pr),
                "-R",
                "github.com/" + repo,
                "--required",
                "--json",
                "name,state",
                check_report=True,
            )
        )
        validate_checks(required, checks)
    else:
        require(
            before["mergeStateStatus"] != "UNSTABLE",
            "Check failing CI. This repository has no required status checks.",
        )
    print(
        f"{repo}#{args.pr} | {actor} via {via} | {method} | {len(required)} required checks | {head}",
        flush=True,
    )
    if args.merge is None:
        print("Preflight only. GitHub makes the final decision at merge time.")
        return
    after = get_pr(repo, args.pr, actor)
    require(
        validate_pr(after, head) == (base, head)
        and classic_checks(before) == classic_checks(after),
        "Base or classic checks changed. Refresh checks.",
    )
    # GitHub enforces the independent quality rules and atomically compares the head.
    result = api(
        f"{prefix}/pulls/{args.pr}/merge",
        "--method",
        "PUT",
        "-f",
        "sha=" + head,
        "-f",
        "merge_method=" + method,
    )
    require(
        result.get("merged") is True,
        result.get("message", "GitHub declined the merge."),
    )
    print("Merged", result["sha"])


if __name__ == "__main__":
    try:
        main()
    except (ValueError, TypeError, KeyError, OSError, subprocess.TimeoutExpired) as exc:
        sys.exit(f"Stopped. {exc}")
