# Home Waves Discovery

## Overview

After `Coming up` on `/`, the `Tired of bot replies?` section introduces Waves
and shows up to six active waves. The homepage no longer includes a Boosted
Drops section. Boosting and boosted-drop preferences inside Waves are unchanged.

## Location and Entry Points

- Open `/` and scroll below `Coming up`.
- `View all` opens `/waves`.
- Each card opens `/waves/{waveId}`, or `/messages/{waveId}` for a direct-message
  wave. Each card has one keyboard-accessible Wave link.

## Layout and Content

- When The Memes - Main Stage appears first, its card shows the latest winning
  artwork with the Wave logo in the corner. The information button opens a
  preview with the title and artist. The rest of the card opens the Wave.
- The card reuses the winner data that `Coming up` loads. If the artwork is
  missing or fails to load, the card shows the usual Wave cover. Main Stage
  keeps its usual cover in every other position.
- The cards use the [Discover layout](../waves/discovery/feature-discover-cards.md).
  Below 640px, the first card has a large cover, up to two lines of
  description and an `Open wave` button. The other Waves appear in compact
  rows with one line of description. Select `Scores` to show or hide Score,
  Hot and REP.
- At 640px and above, the grid fits one to three cards per row. Each card
  has a dark fade over the image, space for two lines of description and
  visible scores. The browser samples the tint from the loaded cover.
- Each card uses the Wave description and shows recent activity and the full
  drop count. The grid and compact rows mark activity in the last 10 minutes
  in green. REP totals appear in full when available.
- Section headings are 28px on mobile and 38px from `768px`. `View all` is an
  underlined text action below the subtitle on mobile and beside it on desktop.
- On desktop, hovering lifts the card and zooms its cover. Keyboard focus
  remains visible. Reduced motion disables the lift and zoom.
- The homepage footer keeps all social, legal, API, contact, and status links,
  with wrapping rows and bottom safe-area spacing.

## Loading, Empty, and Error States

- Loading placeholders match the layout at each screen width.
- Empty or failed requests hide the section. Refresh `/` to retry, or open
  `/waves` directly.
- A missing description keeps the card spacing and its wave navigation.

## Limitations

- Discovery data and ranking are unchanged by the homepage styling.
- The homepage shows up to six Waves. `/discover` shows up to 20 results.

## Related Pages

- [Home Index](README.md)
- [Home Latest Drop and Coming Up](feature-home-latest-drop-and-coming-up.md)
- [Home Route and Section Visibility Troubleshooting](troubleshooting-home-route-and-section-visibility.md)
- [Wave Discover Cards](../waves/discovery/feature-discover-cards.md)
- [Waves Index](../waves/README.md)
- [Wave Navigation and Posting](../waves/troubleshooting-wave-navigation-and-posting.md)
- [Docs Home](../README.md)
