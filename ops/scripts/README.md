# Scripts

Operational scripts live here. Use this folder for repository-maintenance,
documentation automation, agent workflows, workstream helpers, and other
scripts that support operating the repo rather than building or running the app.

Keep application build, package-management, generated-code, and runtime scripts
under top-level `scripts/` when `package.json`, Next.js, CI, or the `6529`
wrapper expects that location.

## Current Scripts

- `maintainer-merge/merge_6529.py` checks a 6529 pull request against the
  live rules on `main`. Use a trusted copy with Python 3.10 or later, Git and
  an authenticated GitHub CLI. Run `python merge_6529.py NUMBER -R OWNER/REPO`
  for a read-only check. To merge, add `--merge REVIEWED_HEAD_SHA`. GitHub
  compares the full head SHA and enforces the separate quality rules.
  Check review feedback and any additional repo checks before merging.
  Test the helper from its folder with `python -m unittest`.

- `docs-area-remediator-local/`: local validators and remediation helpers for
  `ops/docs`.
- `deploy-staging-artifact.sh`: validates and activates the exact staging
  artifact delivered by the canonical staging workflow.
- `deploy-hub-shadow.cjs`: validates exact frontend PR manifests, partitions
  adjacent target cohorts, and publishes clearly labelled, non-deploying shadow
  status phases for the Deploy Hub pilot.
- `purge-page-edge-cache.sh`: purges the CloudFront page distribution after a
  deployment answers and waits for completion. See
  [Page edge cache](../docs/developer/cloudfront-page-cache.md).
- `sync-cloudfront-origin-facing.mjs`: refreshes the CloudFront origin-facing
  address ranges the client rate limiter skips; `--check` reports drift.
- `sync-telemetry-schema.cjs`: compares `ops/telemetry/telemetry-collector.v1.schema.json`
  with the backend's collector schema through the GitHub API (`GH_TOKEN`);
  `--print` prints the backend copy to redirect over the vendored one, and
  `--ref` picks a backend branch or commit. See
  [First-party telemetry](../docs/developer/first-party-telemetry.md).
- `mobile-lab/`: phone-emulated load measurements of the live site with the
  mobile plan's stage 0 budgets; run by the `Mobile lab` workflow after web
  deploys. See its README.
- `native-surface-evidence.cjs`: executable native-surface evidence
  classifier. It reports whether current Capacitor/Electron coverage is only
  browser simulation or whether package prerequisites are present.
- `testing-strategy.cjs`: frontend testing strategy risk-floor classifier,
  app PR CI planner, changed-file secret scanner, pull-request workflow
  security checker, validation manifest checker, and mutation endpoint registry
  checker.
- `verify-production-artifact.cjs`: validates the closed production artifact
  archive and extracted filesystem shape before deployment.
- `publish-shared-static-assets.cjs`: publishes a verified build's
  `_next/static` files to the shared production asset prefix, create-only, and
  fails if an existing name holds different bytes.
- `resolve-sentry-cli.cjs`: prints the path of the `sentry-cli` binary
  installed with `@sentry/nextjs`; the production build hands it to the deploy.
- `sentry-release.sh`: records a deployed commit as a Sentry release
  (create, set commits, finalize), best effort.
- `run-docs-area-remediator-loop.sh`: iterative docs remediation loop.
- `process-docs-commit-queue.sh`: docs update queue helper for commit-based
  remediation workflows.
