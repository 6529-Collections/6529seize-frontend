# Find Waves on the homepage

The [homepage](README.md) shows up to six active Waves under
`Tired of bot replies?`, below [Coming up](feature-home-latest-drop-and-coming-up.md).
[Discover](../waves/discovery/feature-discover-cards.md) shows up to 20 results.

## Open a Wave

- `View all` opens `/waves`.
- Each card has one keyboard-accessible link to `/waves/{waveId}` or, for a
  direct message, `/messages/{waveId}`. See
  [Wave navigation and posting](../waves/troubleshooting-wave-navigation-and-posting.md)
  if you have trouble opening a Wave.
- The [Waves](../waves/README.md) section has the controls for boosting
  drops and managing your boost preferences.

## What the cards show

- When The Memes - Main Stage appears first, its card shows the latest winning
  artwork with the Wave logo in the corner. The information button opens a
  preview with the title and artist. The rest of the card opens the Wave.
- The card reuses the winner data that `Coming up` loads. If the artwork is
  missing or fails to load, the card shows the usual Wave cover. Main Stage
  shows its usual cover in every other position.
- The cards use the [Discover layout](../waves/discovery/feature-discover-cards.md).
  Below 640px, the first card has a large cover, up to two lines of
  description and an `Open wave` button. The other Waves appear in compact
  rows with one line of description. Select `Scores` to show or hide Score,
  Hot and REP. When a row has less than 11rem of space (176px at the default
  text size), the thumbnail moves above the text and the arrow disappears.
  This layout uses a fixed background without sampling images.
- At 640px and above, the grid fits one to three cards per row. Each card
  has a dark fade over the image, space for two lines of description and
  visible scores. The browser samples the tint from the loaded cover. If it
  cannot read the image, the background stays dark gray.
- Each card uses the Wave description and shows recent activity and the full
  drop count. The grid and compact rows mark activity in the last 10 minutes
  in green. When a Wave has a REP total, the card shows it in full.
- Section headings are 28px on mobile and 38px from `768px`. `View all` is an
  underlined text action below the subtitle on mobile and beside it on desktop.
- On desktop, hovering lifts the card and zooms its cover. If you turn on
  reduced motion, the cards stay still. Keyboard focus remains visible.

## If the section is missing

- Loading placeholders match the layout at each screen width.
- If a Wave has no description, you can still open its card.
- The homepage hides the section if the request fails or
  returns no Waves. If the section [doesn’t appear](troubleshooting-home-route-and-section-visibility.md),
  refresh `/` to retry or open `/waves` directly.
