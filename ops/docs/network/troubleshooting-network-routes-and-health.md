# Network Routes and Health Troubleshooting

## Overview

Use this page when a Network route is empty, unexpectedly scoped, or missing
metrics.

## Location in the Site

- Primary route family: `/network/*`
- Leaderboards and feeds: `/network`, `/network/nerd/{focus?}`,
  `/network/activity`
- Metrics and references: `/network/health`, `/network/health/network-tdh`,
  `/network/tdh`, `/network/tdh/historic-boosts`, `/network/definitions`,
  `/network/levels`
- Retired Prenodes link: `/network/prenodes` redirects to `/validator`
- Retired xTDH links: `/xtdh` and `/network/xtdh` redirect to `/network/tdh`

## Entry Points

- Sidebar: `Network -> Identities`, `Network -> Activity`, `Network -> TDH`
- Sidebar metrics subsection: `Network -> Metrics -> Health`,
  `Network -> Metrics -> Definitions`, `Network -> Metrics -> Levels`,
  `Network -> Metrics -> Network Stats`
- `/network` header button: `Nerd view` opens `/network/nerd/*`

## Fast Recovery Flow

1. Reopen the failing route from sidebar navigation.
2. If the issue is on `/network` or `/network/activity`, clear or change active
   group scope on `/network`.
3. Refresh the failing route.
4. If the route is still empty or header-only, the upstream API did not
   answer. Retry later.

## Route Checks

- `/network` shows wrong rows/sort/page:
  this route normalizes invalid `page`, `sort-by`, and `sort-direction` values.
  If results still look wrong, clear active group scope.
- `/network/activity` looks unexpectedly scoped:
  this route can inherit active group scope from `/network` state.
- `/network/activity` opens a Not Found page:
  initial server-side activity fetch failed. Reopen from `Network -> Activity`
  and refresh.
- `/network/health` shows `Failed to load metrics. Please try again later.`:
  refresh the route. There is no inline retry button on this page.
- `/network/health/network-tdh` shows only heading content:
  TDH history data is empty or unavailable. Refresh or retry later.
- A saved `/network/prenodes` link opens `/validator`:
  this is expected. Prenodes were shut down; the 6529 validator replaces them.
- A saved `/xtdh` or `/network/xtdh` link opens `/network/tdh`:
  this is expected. The xTDH allocations dashboard and the xTDH Overview page
  were removed.

## Edge Cases

- `/network/nerd/{focus?}` reads only the first focus segment.
- Unknown focus values fall back to `Cards Collected`.
- Extra segments after `/network/nerd/{focus}` are ignored.
- `group` in URL initializes Network scope on first route mount only.
  Later URL-only edits do not re-apply scope unless you reload or change scope
  in the UI.
- `/network/levels`, `/network/definitions`, and `/network/tdh` are
  reference pages, not live health dashboards.

## Limitations / Notes

- Live API-dependent routes include `/network`, `/network/activity`,
  `/network/health`, and `/network/health/network-tdh`.
- Most Network routes recover by refresh or reopen.

## Related Pages

- [Network Index](README.md)
- [Network Identities Leaderboard](feature-network-identities-leaderboard.md)
- [Network Activity Feed](feature-network-activity-feed.md)
- [Health Dashboard](feature-health-dashboard.md)
- [Network Stats](feature-network-stats.md)
