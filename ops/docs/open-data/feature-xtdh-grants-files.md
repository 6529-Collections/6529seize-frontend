# xTDH Grants Files

Parent: [Open Data Index](README.md)

## Overview

xTDH ends on 14 December 2026. From 11 to 14 December, the backend's daily
dump publishes a CSV of every xTDH grant, one file a day, on the media host.
6529.io gives those files fixed links:

- `/open-data/xtdh-grants.csv` always leads to the newest file.
- `/open-data/xtdh-grants/2026-12-11.csv` to
  `/open-data/xtdh-grants/2026-12-14.csv` lead to one day's file each.

Each link answers with a temporary redirect (307) to
`https://d3lqz0a4bldqgf.cloudfront.net/db-dumps/production/xtdh-grants-<day>.csv`.
The answers are never cached, so the fixed link moves on each day.

`proxy.ts` answers these paths before the redirect map and the staging
access gate, so they add no app route. Any other path costs one exact compare
and one prefix compare.

## Location in the Site

- The `xTDH grants` card, first on `/open-data`. Its title links to the
  fixed link, and the four day links sit below it. Like the other Open Data
  file links, they open in a new tab.
- The links also work when opened directly.

## Timing

The dump runs at 01:00 UTC, so a day's file is linked from 01:30 UTC.

- The fixed link leads to today's file from 01:30 UTC, and to the previous
  day's file before that. From 14 December 01:30 UTC on, it always leads to
  the 14 December file.
- A day's link works from 01:30 UTC that day, and from then on.

## Not Found Answers

Each is a 404 with one line of plain text:

- The fixed link before 11 December 2026, 01:30 UTC: the first file comes
  out on 11 December, after 01:30 UTC.
- A day's link before 01:30 UTC that day: that day's file comes out that day,
  after 01:30 UTC.
- Any other file name under `/open-data/xtdh-grants/`: the files cover 11 to
  14 December 2026.

## Limitations

- The links always lead to the production files, on staging too, and the
  staging access gate doesn't apply to them.
- A redirect doesn't check that the file exists. If a day's file is missing
  or late, from 01:30 UTC that day its day link leads to the media host's
  error answer until the file is there. The fixed link does the same until
  the file is there or, before 14 December, the next day's file is linked.
- If the 14 December file is never written, no later day takes over. The
  fixed link then stays broken until a code change, such as removing
  14 December from the list of days.

## Related Pages

- [Open Data Hub](feature-open-data-hub.md)
- Code: `lib/open-data/xtdhGrantsFile.ts` (the days and paths),
  `lib/open-data/xtdhGrantsResponse.ts` (the answers) and `proxy.ts`
- [CloudFront page cache](../developer/cloudfront-page-cache.md)
