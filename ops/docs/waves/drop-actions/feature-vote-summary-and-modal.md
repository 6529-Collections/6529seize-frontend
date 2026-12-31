# Wave Drop Vote Summary and Modal

## Overview

Select **Vote** to open the form for your first vote. Once you save a
vote, the button on a leaderboard or chat card shows your amount and unit,
such as **You: 13,202 TDH**. Select that button to change your vote.

When you open the submission, **Your votes: 13,202 TDH** appears under
the total. Select **Edit vote** to change it. Opening the form leaves
your vote unchanged.

The summary shows the current total and, when it differs, the projected
total. The wave sets the unit to `TDH`, `Rep` or `Card Set TDH`. Waves that
use `XTDH` or `TDH + XTDH` show `TDH`.

Participatory drops in rank waves can also show a separate current-vote
distribution with signed positive and negative highlights.

## Location in the Site

- Non-chat single-drop overlays in thread contexts:
  - `/waves/{waveId}`
  - `/messages/{waveId}`
  - focused drop overlay via `?drop={dropId}`
- Both default and memes single-drop panels reuse the same summary strip.
- Container variants:
  - A bottom sheet on compact screens in the browser and app, including
    compact landscape layouts.
  - A centered dialog in wider layouts. The chosen surface stays mounted until
    voting closes, so resizing does not discard the draft.

## Entry Points

- Open a non-chat drop in single-drop view.
- Review the summary strip.
- On a phone, scroll past the total on a Main Stage submission to find
  the same totals, saved amount and action at the bottom of the screen.

## Change your vote on a submission

1. Open a drop detail view.
2. Review the vote summary strip:
   - current total
   - projected total with tooltip when projection differs
   - credit label
   - your saved vote, if you have one
3. Select **Vote** or **Edit vote** to open **Vote for this artwork**. The form shows your
   saved amount or zero if you have no vote.
4. Use the compact `Slider` / `Numeric` tabs beside `Your vote` and set the
   amount. Where available, the chat-icon `Explain vote` control opens its
   reply field on a separate row.
5. Select the `Vote` button showing the signed amount and credit label.
6. Voting closes according to its submission flow; the same drop detail stays
   open. Decision votes close after confirmation. Other votes briefly show
   `Voted` and can finish saving after the surface closes.

### Read the Current Vote Distribution

1. Find the ribbon inside `Top voters`, beneath its header and `View voters`
   control. The ribbon stays visible whether the voter list is open or closed;
   it does not expand or toggle the list.
2. Review the ribbon beside `−` and `+` and the `Largest opposing vote` and
   `Largest supporting vote` labels below it. Opposing means negative and
   supporting means positive. Each available label identifies one voter and
   their signed current allocation on this drop. These labels are static
   summaries, not buttons or tooltip triggers. On narrow screens, one
   `Largest votes` label sits above a single row of signed highlights. Names
   shorten when space is limited; the amounts remain visible.
3. Hover a segment for its voter and exact signed amount. A striped segment
   shows the other voters' combined amount on that side. Tap or click anywhere
   on the ribbon, or keyboard-focus it, to see the complete breakdown, including
   very small segments. Press `Escape` or tap outside to dismiss the tooltip.
4. Select the `Top voters` header row, apart from its separate download control,
   to reveal the voter rows below the ribbon. Its `View voters` indicator changes
   to `Hide voters` while open.
   The graph and largest-vote summaries stay visible when the list is collapsed.
   Row ordering, absolute totals, and pagination are unchanged.
5. Use `Download All` in the header to download all voters as CSV.
   It stays visible when collapsed and uses an icon-only button on narrow
   screens. Downloading does not toggle the list.

The ribbon's negative and positive widths reflect the amounts on each side,
before they offset each other. Individual segments show the highlighted
voters (up to three per direction), with a striped `Others` segment when there
is a remainder. `Others` represents the remaining allocation amount on that
side, not a voter count. When voter profiles are only partly available, the
authoritative side total still renders and the unenriched amount is included in
`Others`.

These figures describe current allocations, not vote-edit history. In a wave
with time weighting, their raw net can differ from the calculated score and
projection in the existing `TDH Total` strip. That strip, its credit label,
ranking, and voting rules retain their usual meaning.

## Common Scenarios

- Eligible viewers vote directly from single-drop detail.
- Resetting your vote to zero removes the **Your votes** line and brings
  back **Vote**.
- When voting pauses, the reason appears beside the disabled button.
- When the 6529 Network has a status for your vote, hover over the amount
  or focus it with the keyboard to check whether the vote is final.
- When voting ends or the submission wins, you can still see the total and
  your nonzero vote under **Your votes**. You can no longer edit it.
- Default and Memes single-drop panels use the same bottom sheet as
  leaderboard cards on compact screens. In the iPhone app it follows the
  keyboard, including in compact landscape layouts.
- Voting forms share the same header, reply control, and signed-amount action.
  The action fills the dialog or sheet's available width, including on desktop,
  and uses green for a positive amount, red for a negative amount, and a neutral
  style for zero.
- In the iPhone app, voting sheets and compact submission galleries (artist,
  participant, and `My submissions`) follow the keyboard while the wave behind
  them keeps its position. Opening an optional reply uses the same motion curve.
  Dismissing the keyboard preserves the vote amount and reply draft.
- The ribbon and its largest positive and negative votes remain visible
  inside the `Top voters` section. Only the voter list beneath them expands;
  there is no second expandable breakdown.
- After you change or reset a vote, an open drop's distribution refreshes.
- While the drop is open, relevant real-time drop and vote updates also request
  a fresh distribution. Closely spaced updates are grouped, so the summary may
  take a moment to catch up.

## Edge Cases

- Chat drops do not render voting summary/vote controls in single-drop details.
- The buttons appear only when voting is open and your own profile is
  eligible. They stay hidden for proxy sessions and unsaved drops.
- If you have no credit, the button can still open the form with a range
  limited to zero.
- Projected value and tooltip render only when `rating` and `rating_prediction`
  differ.
- Desktop modal supports `Esc`, backdrop click, and close-button dismissal.
- Desktop modal restores focus to the previously focused element on close.
- In app mode, modal renders inline and does not mutate `document.body`
  overflow.
- Decision voting reuses an artwork's known decision and entry when
  available. The form still loads current vote credits and may briefly show
  `Loading decision…`; artworks without that context must first be identified.
- After a decision vote is confirmed, your vote and credits update and the
  voting modal closes immediately. Scores and rankings refresh in the background
  while existing content stays visible.
- Current-vote distribution is limited to participatory rank-wave drops. It is
  omitted for winners and for chat or approve waves, even where those views
  have other voting information.
- If only one direction has votes, only that direction has a largest-voter
  highlight and a sign beside the ribbon. No opposing voter or sign is shown
  for an empty side.
- The first distribution request shows a compact loading placeholder that keeps
  the `Top voters` section stable.
- Missing, invalid, or unavailable distribution data shows a compact recovery
  message with `Retry`. It does not mean all votes are zero or that no negative
  votes exist.

## Failure and Recovery

- Submit performs an auth check first; if auth is canceled or fails, voting
  stays open.
- A failed decision vote stays open for retry. Other drop votes stay open if
  saving fails before closure; a later background failure shows an error toast
  so the voter can reopen and re-enter the amount to retry.
- Closing voting only closes the voting surface; single-drop view stays open.
- A background refresh failure does not turn a confirmed decision vote into
  a failed save. Loaded artwork stays visible during temporary refresh failures;
  access-denied or deleted entries still show an error.
- If the optional distribution cannot be loaded, the drop and its normal
  voting controls remain usable. Select `Retry` to request current data again.
- A temporary connection failure can leave the last distribution visible in
  the same open panel. Changing accounts or losing access clears that view.
  If the browser pauses requests while offline, the panel hides the last
  distribution until it can check access again.

## Limitations / Notes

- This page owns single-drop vote summary strip and modal/sheet container
  behavior.
- Vote value-entry controls are documented in
  [Wave Drop Vote Slider](feature-vote-slider.md).
- Single-drop `Top voters` behavior is documented in
  [Wave Top Voters Lists](../leaderboard/feature-top-voters-lists.md).
- Summary strip does not show `Voting Starts In` or `Voting Ends In`
  countdown text.
- Distribution summaries do not change `Top voters` pagination, absolute
  totals, markers, or sorting. They do not change vote amounts, credit limits,
  eligibility, time weighting, or leaderboard ranking.
- Reopening the drop requests a fresh distribution. During voting in a
  Network rank decision, a completed block can update the visible distribution,
  voter list and vote log. A replacement block can change or remove those votes.
- When your vote in the latest completed block differs from your finalized
  vote, the open entry can show both amounts. Zero means you currently have
  no vote on that entry. The editor still uses the finalized amount. The
  comparison disappears when the values agree or the current vote is unavailable.

## Related Pages

- [Wave Drop Actions Index](README.md)
- [Waves Index](../README.md)
- [Wave Top Voters Lists](../leaderboard/feature-top-voters-lists.md)
- [Wave Drop Vote Slider](feature-vote-slider.md)
- [Wave Leaderboard Drop States](../leaderboard/feature-drop-states.md)
- [Wave Leaderboard Results Timeline](../leaderboard/feature-decision-timeline.md)
- [Docs Home](../../README.md)
