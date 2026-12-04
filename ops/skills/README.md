# Skills

## Overview

This folder stores repo-local Codex skills and agent guidance.

## Repo-Local Skills

- [6529 Agent Login](6529-agent-login/SKILL.md): manages local
  browser-agent test wallet logins without committing wallet secrets.
- [6529 Autonomous Manager](6529-autonomous-manager/SKILL.md): owns scoped
  6529 frontend workstreams from instruction to validated closeout.
- [API Docs](api-docs/SKILL.md): keeps the self-hosted API docs site
  (`standalone/api-docs/`, which replaces the old guide in `app/tools/api/`)
  in step with `openapi.yaml`, and edits its guides and endpoint pages.
- [Commit Docs Updater](commit-docs-updater/SKILL.md):
  maintains user-facing Markdown documentation under `ops/docs/`.
- [Deploy 6529](deploy-6529/SKILL.md): carries approved frontend or
  coordinated frontend/backend releases through merge, staging, production,
  E2E validation, and deployment coordination.
- [Design UI/UX](design-ui-ux/SKILL.md): guides frontend UI changes against
  repo-specific design, Tailwind-first migration, responsive layout,
  interaction-state, media, and visual evidence standards.
- [FE Polish Judge](fe-polish-judge/SKILL.md): runs an independent judge loop
  that scores a frontend surface against the 6529 polish rubric and drives
  repairs to the 8.5 bar.
- [I18n Localization](i18n-localization/SKILL.md): guides progressive
  frontend message extraction, locale formatting, and fallback review.
- [Post 6529](post-6529/SKILL.md): publishes, verifies, edits, and deletes
  agent-authored 6529.io wave drops via the punk6529bot helper.
- [React Doctor](react-doctor/SKILL.md): provides React-focused review and
  troubleshooting guidance.
- [Sonar Guardrails](sonar-guardrails/SKILL.md): captures Sonar-oriented
  quality guardrails.
- [Test Mobile Devices](test-mobile-devices/SKILL.md): guides native iOS
  Simulator and real iPhone QA evidence for frontend changes, with Android
  reserved for a future workflow.
- [WCAG 2.2 AA](wcag-22-aa/SKILL.md): guides frontend accessibility audits,
  remediations, and PR review against WCAG 2.2 AA.
- [Write Skills](write-skills/SKILL.md): helps create, improve, or review
  Codex/OpenAI Agent Skills and `SKILL.md` files.
- [Write PRs](write-prs/SKILL.md): helps create PR descriptions, iterate with
  review bots, and prepare PRs for requested merge or deployment gates.

## Related Areas

- [Operations Overview](../README.md)
- [Developer Setup: pnpm and Socket Firewall](../docs/developer/pnpm-and-socket-firewall.md)
- [Documentation Index](../docs/README.md)
