# Wave Discover Cards

## Overview

On `/discover`, open the first tab to browse up to 20 Waves in the selected order.
You can open any card or row to visit that Wave.

- Below 640px, the first result has a large cover and
  an `Open wave` action. Each remaining Wave has a thumbnail and a one-line description preview.
  In those rows, the time appears in green when the latest drop is less than
  10 minutes old.
- When The Memes - Main Stage appears first, the card can also show the latest
  winning artwork alongside the Wave emblem. Tap the information icon to see
  the artwork, title and artist. The card reserves space while the artwork
  loads. If the artwork is unavailable, the card shows the original Wave cover.
  The description always comes from the Wave.
- Tap `Scores` beside the heading to show or hide the available metrics on all
  results. Drop counts and Wave REP totals appear in full.
- From 640px, the grid uses rounded
  cards with a dark tint behind the text. Scores appear on each card.

## Location in the Site

- Discovery route: `/discover`
- Non-DM card destination: `/waves/{waveId}`
- Direct-message card destination: `/messages/{waveId}`
- Home comparison surface: `/`

## Entry Points

- Open `/discover`.
- Open `Discovery` from web/app shell navigation.

## User Journey

1. Open `/discover`.
2. While loading, the route renders discovery skeleton cards.
3. When the list loads, check the Wave names, previews and activity.
4. Select a wave entry.
5. The app opens `/waves/{waveId}` for non-DM waves or
   `/messages/{waveId}` for DM waves.

## Common Scenarios

- Open a discovery card to jump directly into wave chat context.
- Open a DM-targeting card to jump into `/messages/{waveId}`.
- Review the compact preview row when a wave description drop has usable text
  or media content.
- `Score` is the visibility
  score, `Hot` is the hotness score, and `REP` is Wave REP. Visibility and hotness
  are scores out of 100. REP shows the signed total when available. Grid cards
  abbreviate that total. If the total is missing, REP shows the score out of 100. Screen-reader labels
  distinguish the raw total from the score.
- The first card and wider grid cards show up to two lines of description.
  Grid cards keep space for the preview when it is absent. Drop count and
  relative activity time sit beneath the name, with scores below the preview.
- Below 640px, loading placeholders match the large first card and the rows
  below it. On wider screens, the placeholders form a grid.
- Artwork retains its color. Desktop hover gently lifts the card and zooms the
  cover; reduced motion disables the animation. The dark tint is sampled once
  per loaded image URL and cached, with an Iron fallback if sampling is unavailable.
- Below 640px, tap the sliders button to pick a sort or score threshold in the
  same sheet. On wider screens, the controls share a row. If the row scrolls,
  dark edges and arrows show where to find more controls.
- Use `/discover` as the larger browse surface when home six-card discovery is
  not enough.

## Edge Cases

- Discovery cards share the same metadata, preview, and route mapping as the homepage
  `Tired of bot replies?` section cards.
- Preview content comes from the wave description drop rather than the latest
  chat message.
- Description previews show plain text without markdown formatting markers.
  Media previews remain available, and preview links are not separately clickable.
  Bare URL text stays intact, including underscores, and formatting around an
  inline image does not leave stray markers beside its thumbnail.
- If a wave description drop is empty, whitespace-only, or media-free, the card
  still opens the target wave route without rendering the compact preview row.
- Auth/profile requirements still apply after entering `/waves` or `/messages`
  content from a card.
- DM waves use canonical thread routes (`/messages/{waveId}`).

## Failure and Recovery

- If discovery cards never appear, refresh `/discover` to rerun the query.
- If a wave entry route fails, retry from `/waves` or `/messages` root routes.
- If the dedicated discovery page is empty, compare against home discovery on
  `/` to confirm whether the data source is empty or filtered.

## Limitations / Notes

- `/discover` intentionally omits the home subtitle and footer link.
- Home still caps its `Most active waves` section to six cards.

### Language support

Wave discovery headings, sorting controls, filters, loading announcements and
empty results use your browser language where available. Missing translations
use US English. Wave names and descriptions remain unchanged.

## Related Pages

- [Wave Discovery Index](README.md)
- [Waves Index](../README.md)
- [Wave Participation Flow](../flow-wave-participation.md)
- [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md)
- [Wave Create Modal Entry Points](../create/feature-modal-entry-points.md)
- [Home Boosted Drops and Most Active Waves](../../home/feature-home-discovery-grids.md)
- [Sidebar Navigation](../../navigation/feature-sidebar-navigation.md)
