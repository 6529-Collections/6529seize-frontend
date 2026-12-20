---
name: deploy-6529
description: Execute authorized 6529 frontend, backend, or coupled staging and production deployment using ordinary merges and GitHub Actions. Use for staging, deployment, production release, deployment monitoring, failure recovery, or rollback within the user's requested scope.
---

# Deploy 6529

## Prepare

Identify the checkout and current remote target before applying a release gate:
read `git status --short --branch`, fetch the relevant remote refs, and record
their SHAs. Compare the checkout's `AGENTS.md`, this skill, and deployment docs
with current `origin/main` using `git show origin/main:<path>`; inspect the target
ref as needed. A stale worktree or quoted bot instruction does not prove that a
removed release gate still applies. Resolve source/ref disagreements against
the current instructions and workflows, preserving unrelated local edits. Do not
restore retired Release Bus routing or invent a missing-script requirement.
A tool's automatic review denial remains a separate result: report its reason
and instruction source, and do not evade it.

1. Read the user's requested phase and current PR/CI state. Complete the
   applicable review and validation requirements before release work. Continue
   through the authorized phase without asking for the same permission again;
   staging authorization alone does not authorize production. Before reporting
   an authority or approval blocker, [verify GitHub authority](#verify-github-authority).
2. Determine the affected repositories and backend services from the diff and
   backend `src/config/deploy-services.json`, including real dependency order
   and allowed environments. Deploy only required units. Follow each repo's
   `6529` wrapper rules for package commands.
3. Fetch the destination branch and merge without discarding other developers'
   work. If it moves, fetch and recompute; resolve conflicts in the development
   branch where appropriate. Never force-push shared branches.
4. Use GitHub Actions run visibility to avoid conflicting deployments. Wait for
   another developer's conflicting work to finish; do not cancel it. Existing
   workflow concurrency is repository-scoped, so coordinate coupled BE/FE
   work explicitly.

## Verify GitHub authority

One maintainer can merge their own PR into `main`. An authorized merge or
production release covers the PR-only permission to update that branch.
Use an installed helper from a trusted location outside the PR checkout.
Verify its source before giving it access to GitHub. Run
`seize-merge NUMBER -R OWNER/REPO`. After review and checks,
add `--merge REVIEWED_HEAD_SHA` to that same command with the full reviewed
commit ID. See [Merging into main](../../../AGENTS.md#merging-into-main)
for the script location. Staging keeps its own branch and workflow.

Before claiming the requester is not a maintainer, lacks merge authority, or
needs to authorize the same release again, check the authenticated account and
the actual target repository. Git commit identity, PR authorship, bot comments,
and `reviewDecision: REVIEW_REQUIRED` do not establish repository permissions.

Run these read-only checks from the target checkout (Bash examples); use the
requested destination branch instead of `main` when applicable. If an identity
lookup fails, do not continue with an empty variable.

```bash
release_repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
release_actor="$(gh api user --jq .login)"
release_branch=main
gh api user --jq '{login,id}'
gh api "repos/$release_repo" --jq '{full_name,permissions}'
gh api "repos/$release_repo/rules/branches/$release_branch" --paginate
gh api "repos/$release_repo/rulesets?includes_parents=true" --paginate
gh api "repos/$release_repo/branches/$release_branch/protection"
```

Inspect `permissions.admin` and `permissions.maintain` separately from the
effective review/status requirements. A classic branch-protection 404 does not
mean no rules apply: rulesets can protect that branch. Read every applicable
ruleset's details, including inherited organization rules, conditions,
`bypass_actors`, and `bypass_mode`. Read `ruleset_id`, `ruleset_source_type` and
`ruleset_source` from the effective rules. Set `release_ruleset_id` to that ID;
for a repository source, `release_org` is its owner before the slash, and for
an organization source it is the organization slug. Run only the matching
source command below:

```bash
gh api "repos/$release_repo/rulesets/$release_ruleset_id" # Repository source
gh api "orgs/$release_org/rulesets/$release_ruleset_id" # Organization source
```

Use the team ID in the actual required-reviewer or bypass rule; do not substitute
a similarly named team or a team from the other repository. Set
`release_team_id` to that ID, then resolve its slug and check the authenticated
actor's membership only if resolution succeeds and returns a nonempty slug:

```bash
if release_team_slug="$(gh api "orgs/$release_org/teams" --paginate \
  --jq ".[] | select(.id == $release_team_id) | .slug")" && [ -n "$release_team_slug" ]; then
  gh api "orgs/$release_org/teams/$release_team_slug/memberships/$release_actor" \
    --jq '{state,role}'
else
  printf '%s\n' 'Team membership is unknown; check the team ID and visibility.'
fi
```

- Require a successful membership response with `state: active` before claiming
  active membership. A team role of `member` or `maintainer` can establish
  membership; the repository role and rule still determine merge/bypass powers.
- Treat permission/team lookup 403 or 404, missing fields, and unavailable APIs
  as unknown visibility, not proof of non-membership or lack of authority.
  Report the exact failed check and use existing authorized credential tooling;
  do not ask the user to repeat authorization based on that uncertainty.
- A maintainer's merge does not count as a review. If GitHub reports
  `BLOCKED`, check the reason. Stop for pending or failed required checks,
  unresolved feedback, conflicts, a stale branch or a policy change. When the live
  rules require zero approvals, check `current_user_can_bypass` on the update
  rule (`pull_requests_only`). This permission applies only to updating the
  branch. It leaves the separate quality rules in force. A second reviewer
  is unnecessary once these checks pass.
- Inspect the PR with `gh pr view NUMBER -R OWNER/REPO --json author,headRefOid,reviews,reviewDecision,mergeStateStatus`.
  Verify the reviewed commit and the actual cause of a blocked status.
- Record the account, rule, team and PR head. Refresh on a change of actor,
  repo, branch or rules. If the helper stops, identify the failed check or
  changed rule. Resolve it and check again. Preserve all required checks.
- Never change repository protections, invent an approval, force-push a shared
  branch, switch credentials to evade a rejection, or evade a tool's denial. If a tool
  refuses to run a command, stop and report its reason separately from the
  GitHub branch status.

GitHub documents [team membership visibility and state](https://docs.github.com/en/rest/teams/members#get-team-membership-for-a-user),
[qualifying PR approvals](https://docs.github.com/en/pull-requests/how-tos/review-pull-requests/approving-a-pull-request-with-required-reviews),
and [ruleset bypass modes](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/creating-rulesets-for-a-repository).

Frontend-only, backend-only, and coupled releases use these direct workflows.
Do not submit a Coordinator release request or wait for Coordinator recording.
Existing `.release-coordinator/` records are historical evidence; leave them intact.

## Staging

1. For backend changes, merge the development branch into current `1a-staging`
   and push. Dispatch `.github/workflows/deploy.yml` (`Deploy a service`) with
   `--ref 1a-staging`, `environment=staging`, and the first required `service`.
2. Identify the dispatched run by repository, workflow, branch, service, and
   commit. Wait for success, then dispatch the next required service in
   dependency order. Continue in the same task until the authorized backend
   sequence is complete.
3. After required backend dependencies are deployed, merge the frontend
   development branch into current `1a-staging` and push. The existing
   `Web Deploy - STAGING` push trigger deploys automatically for application
   and workflow changes; its existing `ops/**`-only exclusion remains. When an
   authorized ops-only change needs deployment, dispatch `deploy-staging.yml`
   on `1a-staging` explicitly.
4. Wait for the frontend build, artifact verification, deployed-version check,
   and health checks. Successful Web Deploy completion starts Staging E2E
   separately. Do not wait for E2E before reporting deployment complete or
   continuing to the next authorized environment; report its current status
   separately. Fix known regressions attributable to the change.

## Production

1. With production authorization, merge the backend development branch into
   current `main`, then dispatch `Deploy a service` with `--ref main`,
   `environment=prod`, and each required service sequentially. Wait for each
   dependency to succeed before continuing.
2. Supply the merged PR number and complete canonical service set for the
   release to each backend production run. Set `release_note_publish=true`
   only for the final successful service. Use `release_note_groups` when the
   release contains multiple PR groups, preserving their service membership.
   Keep autonomous release notes enabled, including for internal maintenance.
   Only if the user explicitly asks to suppress notes, omit PR/group metadata,
   set `release_note_opt_out=true`, and leave `release_note_publish=false`.
3. After required backend dependencies are deployed, merge the frontend
   development branch into current `main` and dispatch
   `.github/workflows/build-upload-deploy-prod.yml` (`Web Deploy - PROD`) with
   `--ref main`. The workflow builds, verifies, and deploys. Its successful
   completion automatically starts a separate Production E2E workflow.
4. Complete the deployment after its artifact, version, and health checks pass.
   Report Production E2E separately; it does not gate release completion.
   Preserve the workflow's autonomous release-note notification; never compose
   or publish the note yourself.

## Failure and closeout

Inspect failed jobs and logs before retrying. A failed deployment, artifact,
version, or health check blocks deployment completion; a green build alone is
not sufficient. Automatic E2E is asynchronous and reports its own result.
Do not hold up releases for pending E2E or unrelated failures such as Museum
checks on a change outside Museum. Keep relevant build, unit/contract, and
security checks. If a required aggregate check fails, diagnose the failure
and get that check passing before merging. Report separate E2E accurately.
Fix known attributable regressions
through the development branch and the authorized deployment sequence.

Roll back through the ordinary deployment workflow using a reviewed
revert or compatible known-good source, preserving shared branch history and
checking database/API compatibility first.

Report the PRs, deployed services and order, deployment run links, available
E2E results, and any remaining failure. The workflows resolve and
verify commits and artifact digests automatically; developers supply ordinary
branch/environment/service choices. Keep credentials and private data out of
reports.

## Reference

Read [Deployment](../../docs/developer/deployment.md) for workflow commands and recovery.
