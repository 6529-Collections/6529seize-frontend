# Wave Winners Tab

## What This Covers

This page covers when `Winners` appears, how winners render in main thread and
right sidebar, and what users see for loading and empty states.

## Where Users See It

- Rank-wave thread routes: `/waves/{waveId}`
- Rank-wave direct-message routes: `/messages/{waveId}`
- Main thread tab row on desktop and mobile
- Right-sidebar `Winners` tab on rank waves

## Availability Rules

- `Winners` appears only after the first result time passes.
- If first result time is missing or still in the future, `Winners` is
  hidden.
- Before voting ends, `Leaderboard` and `Winners` can both be visible.
- After voting ends, `Leaderboard` is removed; `Winners` can remain.
- Tab choice is UI state and is not encoded in URL tab parameters.

## Open and Use Winners

1. Open a rank wave and switch to `Winners`.
2. Review winner cards/rows in the current surface (main thread or sidebar).
3. Select a winner to open that drop in the current thread context.
   On standard and Memes winner cards, press Tab until the card has focus,
   then Enter or Space to open the winning drop. Profile links open separately.
4. Close the drop and continue from `Winners`.

## Main Thread Behavior

Winner pages load by win time, newest first, with older winners available through
**Load more**. Available cards stay visible while remaining entries load or retry.
Cards appear with each winner page; background score refreshes keep loaded
artwork visible. Opening a winner loads its full drop.

### Single-result waves

- Podium shows first, second, and third place when available.
- First place is raised in the center, with second place on the left and third
  place on the right. Names, nomination details, vote totals, credit labels,
  voter counts, and outcomes wrap within cards that grow to fit their content.
- Select a podium card outside its controls, or focus its winner button and
  press Enter or Space, to open the winning drop. Keyboard focus is visible.
- Profile links, voter details, and `Outcome` keep their own actions without
  opening the winning drop. Hover, keyboard-focus, or tap `Outcome` to read the
  awards; press Escape or tap outside it to close the tooltip.
- Winner rows render below the podium.
- If no winners exist, empty state shows:
  - `No Winners to Display`
  - `This wave ended without any submissions`
- Podium can render fewer than three winners. Unfilled places use placeholders
  with the same card shape and stagger as the available winners.

### Multi-result waves

- Winners render in result-time groups.
- Groups are ordered newest result first.
- Result groups with zero winners are hidden.
- If no result has winners, empty state shows:
  - `No Winners Yet`
  - `No winners have been announced for this wave yet. Check back later!`

## Right Sidebar Behavior

- `Winners` appears in sidebar tabs only after first result time passes.
- Loading state shows compact skeleton placeholders.
- If no result points are returned, sidebar empty state shows `No Winners Yet`.
- Single-result waves render compact winners from the first result.
- Multi-result waves show a result selector with date/time and winner
  counts.
- The selector defaults to the first returned result point.
- If the selected result has zero winners, the list area is empty with no
  extra message.
- Single-result waves can show the same empty list behavior when the first
  result exists but has zero winners.

## Common Scenarios

- Memes waves show media-rich winner cards with traits and vote context. Their
  background, default border, and neutral hover highlight match the leaderboard
  list cards.
- On larger screens, the first two artwork traits appear below the artwork.
  Use **Show all** to see any other traits. The proposal frame is part of the
  artwork and does not appear as a trait.
- On phones, The Memes Main Stage shows each result date above full-width
  winner cards. Artwork comes first, followed by the title, any mint date,
  the description, and the author. Vote totals, your vote, and the voter
  details control wrap within the card when space is tight. Wider screens
  show the timeline line and dots.
- In The Memes Main Stage wave, mapped winners show a `The Memes #N` link that
  opens the Meme card minted from that submission. The same link appears when
  the winning drop is open directly, where the minted outcome and compact Meme
  link use their own row below the drop metadata. The frontend uses only the
  explicit mapping returned in the V2 submission context; it never infers a
  Meme ID from winner order. The link is omitted when no mapping is known.
- Mapped Main Stage winner cards also show the Meme card's scheduled `Mint date`
  in the viewer's local timezone and locale. This is separate from the result
  date shown above the winner group. The mint date is omitted when no explicit
  Meme card mapping is known.
- A mapped Meme card page also shows a `Main Stage Submission` action beside
  `Distribution Plan` in the market overview panel to the right of the artwork.
  It opens the winning drop in The Memes Main Stage. Older cards without an
  explicit mapping do not show the action.
- Non-memes waves show compact winner rows with rank, vote totals, voter
  counts, and outcome summaries.
- Winner rank labels use ordinal place formatting (`1st`, `2nd`, `3rd`,
  `4th`, and so on).
- Winner rows can show your vote value when you voted on that drop.
- Vote totals, voter avatars and controls, and your vote summary wrap onto
  additional lines when they do not fit within a winner or approved-drop card.
- If the voter list at the result time was not saved, the winner shows
  `Voters unavailable` instead of a zero voter count. Select it for an
  explanation, then select `Vote log` to inspect any recorded changes. The
  final score remains visible; current allocations do not reconstruct the
  historical voter list.
- On touch devices, winner-card actions use the touch action sheet instead of
  desktop hover/open controls.

## Loading, Failure, and Recovery

- While results load, winners surfaces show loading placeholders.
- The main-thread podium loading state keeps the three-place layout and rank
  stagger.
- There is no dedicated winners error panel.
- If result data is unavailable, winners can resolve to empty-state messaging.
- Refresh the current wave route and retry.
- If one winner drop fails to open, close that overlay and open another winner.

## Related Pages

- [Wave Leaderboards Index](README.md)
- [Wave Content Tabs](../chat/feature-content-tabs.md)
- [Wave Leaderboard Results Timeline](feature-decision-timeline.md)
- [Wave Outcome Lists](../feature-outcome-lists.md)
- [Wave Right Sidebar Tabs](../sidebars/feature-right-sidebar-tabs.md)
- [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md)
- [Docs Home](../../README.md)
