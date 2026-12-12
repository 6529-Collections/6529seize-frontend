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
`https://d3lqz0a4bldqgf.cloudfront.net/db-dumps/production/xtdh-grants-<day>.csv`
once that file is out, and with a plain 404 otherwise. The answers are never
cached, so the fixed link moves on each day.

`proxy.ts` answers these paths before the redirect map and the staging
access gate, so they add no app route. Any other path costs one exact compare
and one prefix compare.

## Location in the Site

- The `xTDH grants` card, first on `/open-data`. Its title links to the
  fixed link, and the four day links sit below it. Like the other Open Data
  file links, they open in a new tab.
- The links also work when opened directly.

## Timing

The dump runs at 01:00 UTC, and it writes a day's file only once that day's
xTDH update is done. So a file can be late, or missing for its day.

- From 01:30 UTC on a day, its file is checked with one uncached `HEAD`
  request to the media host, with a 2 second timeout. Only a 2xx answer
  counts as out, and a redirect isn't followed. The media host answers a
  missing file with 403, and that, any other answer, a failure or a timeout
  all count as not out.
- The fixed link checks the days from the newest one linked back to
  11 December, at most four checks, and leads to the newest file that is
  out. From 14 December 01:30 UTC on, the newest day linked is 14 December.
  Its checks share a 3 second limit. When that runs out, the days not yet
  checked count as not out.
- A day's link leads to its file from 01:30 UTC that day, once the file is
  out.

## Not Found Answers

Each is a 404 with one line of plain text:

- The fixed link when no file is out, as before 11 December 2026, 01:30 UTC.
  The note says that no file is out yet. One comes out each day from 11 to
  14 December, after the xTDH update.
- A day's link before 01:30 UTC that day: that day's file comes out that day,
  after the xTDH update.
- A day's link on its own day, while the file isn't out: it comes out after
  that day's xTDH update.
- A day's link on a later day, when the file was never written: there is no
  file for that day, and the fixed link leads to the newest file.
- Any other file name under `/open-data/xtdh-grants/`: the files cover 11 to
  14 December 2026.

## Limitations

- The links always lead to the production files, on staging too, and the
  staging access gate doesn't apply to them.
- From 01:30 UTC on, each answer waits for the media host. When the host
  doesn't answer, a day's link waits up to 2 seconds and the fixed link up
  to 3 seconds.
- If the media host is slow to answer, a link can wrongly say a file isn't
  out. Each visit checks again, so opening the link again gives the right
  answer once the host answers in time.

## Related Pages

- [Open Data Hub](feature-open-data-hub.md)
- Code: `lib/open-data/xtdhGrantsFile.ts` (the days and paths),
  `lib/open-data/xtdhGrantsResponse.ts` (the answers) and `proxy.ts`
- [CloudFront page cache](../developer/cloudfront-page-cache.md)
