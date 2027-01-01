# Shared Memes calendar

Edit the calendar here. The backend copies these TypeScript files into `src/memes-calendar`. Craft, subscription coverage and Help Bot calculate mint dates locally. The frontend calendar API uses the same functions.

## Time policy

From 1 January 2027 the Monday, Wednesday and Friday mint opens at 15:40 UTC. Phase 0 closes at 16:20. Phase 1 runs from 16:30 to 16:50, Phase 2 from 17:00 to 17:20 and Public from 17:30 to 15:40 the following day. The full window lasts 24 hours in every season. Each ten-minute gap leaves time for the next phase's update and subscription deliveries. Preview runs at 15:55 UTC and post-mint work becomes eligible at 16:40 UTC on the closing day.

Earlier schedules keep calendar version `2026-10-23.4`, including the Athens daylight saving transitions and the original Public opening immediately after Phase 2. The calendar preserves historical overrides.

The launch integration must save the version, timezone and exact UTC phase times when accepting a launch. A future calendar update must not move an accepted launch.

## How the calendar selects a mint

A mint is current from its opening instant up to, but excluding, its closing instant. A query for the next mint returns the first one that opens strictly after the query time. Subscription coverage counts only future mints.

The calendar schedules one mint per eligible UTC day. A skip takes precedence over an extra mint on the same day. Rescheduling onto a day with a mint removes the original date and leaves one mint on the destination date. A skip never extends the previous mint. When consecutive dates share a boundary, the new mint owns that instant. Check both the date’s mint number and its predecessor when looking for an active mint across midnight.

## Change the calendar

1. Edit the frontend source, including any skips, extra days or reschedules. Bump `MEMES_CALENDAR_VERSION` when behavior changes.
2. Run `./bin/6529 run calendar:refresh`, then `./bin/6529 run calendar:sync <backend-checkout>`. Sync removes only unchanged files that the previous destination manifest listed. It rejects local edits and paths outside the calendar directory.
3. Run `./bin/6529 run calendar:check` in each checkout. This checks local files against the SHA-256 manifest. Compare both manifests before opening the two pull requests.
4. Run the calendar tests in both repositories. Check the [backend rollout order](https://github.com/6529-Collections/6529seize-backend/blob/main/docs/shared-memes-calendar.md) before deployment.

## Compatibility checks

The tests cover midnight, exact phase boundaries, leap day, season and year changes, both daylight saving transitions and historical reschedules. The five-year sweep checks each regular mint and phase window from 2026 through 2030. Historical conversions rely on the runtime’s IANA time zone data.

Core copies the frontend into the renderer subtree, including `renderer/shared/memes-calendar`. Use relative imports. Core reserves `@/shared/*` for Electron files outside the renderer. Keep the calendar helper exports compatible. The import test checks both path mappings. Verify the actual renderer build when syncing Core.
