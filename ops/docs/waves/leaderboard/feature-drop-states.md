# Wave Leaderboard Drop States

## Overview

Wave leaderboard surfaces switch between loading, populated, and empty states.
State output depends on wave type, view mode, and current filter context.

This page covers:

- full `Leaderboard` tab states (list, grid, and memes gallery)
- compact right-sidebar `Leaderboard` states for rank waves

## Location in the Site

- Wave thread routes: `/waves/{waveId}` and `/messages/{waveId}`.
- Full `Leaderboard` tab in the main thread content area.
- Right-sidebar `Leaderboard` tab on rank waves while voting is still active.

## Entry Points

- Open a rank wave and select `Leaderboard`.
- Open the right sidebar and select `Leaderboard`.
- Switch view mode (`List`, `Grid`, or memes gallery view).
- Open a new wave, or apply filters that return no matching drops.

## User Journey

1. Open leaderboard content.
2. On Main Stage, selecting Leaderboard from Chat selects it immediately and
   shows a loading placeholder while the decision opens. The first-page loading
   state remains available while leaderboard data is pending.
3. If drops are returned, entries render and pagination continues. If the first
   load fails after retries, full views show **Couldn’t load submissions** and **Retry**.
4. If no drops are returned, the view resolves to a wave-specific empty state.

## Common Scenarios

- On a standard `Leaderboard` list card, press Tab until the card has focus,
  then Enter or Space to open the drop. Screen readers announce `Open`
  followed by the drop title or number when available. Profile links and
  voting controls work independently. On proposal cards, use `Read full`.
- On phones, a Main Stage submission shows the title, artist and submission details,
  vote totals, then the description below the artwork. Use **Read more** to
  expand descriptions longer than five lines or **Show less** to collapse them.
- Select **Vote** to open the form. After you vote, the button shows your
  full amount and unit, such as **You: 13,202 TDH**. Select the amount
  to edit it. Resetting to zero brings back **Vote**.
- When you open a submission, **Your votes** appears below the total.
  Select **Edit vote** to change your vote.
- When voting closes, you can still see your saved amount by the totals.
  The vote button disappears.
- On a phone, scroll past the vote totals on a Main Stage submission to
  see the same totals, saved amount and action at the bottom of the screen.
  Scroll back to the inline card to hide the bottom bar.
- Completed submission cards retain their score and voter summary. Select the
  voter count to inspect voters or the vote log; voting remains closed.
- Main Stage gallery cards show the full artwork title and vote totals. The
  projected total moves to its own line when needed, and card footers align
  within each row.
- Cards appear with each decision leaderboard page. Background score
  refreshes keep loaded artwork visible; opening a card loads its full drop.
- List first load shows `Loading drops...`.
- Grid first load shows skeleton cards.
- Non-Memes `Grid view` and `Content only` cards show artwork previews for
  supported NFT marketplace links when the drop has no uploaded media.
  `Content only` hides the text summary for those previews. Unsupported links
  remain readable as text; unavailable NFT previews show the marketplace
  fallback card.
- Memes gallery first load shows `Loading drops...` while first media results
  are pending.
- Standard list empty state shows `No drops to show`.
- Curation list empty state shows `No curated drops yet`.
- Memes list empty state shows `No artwork submissions yet`.
- Grid and gallery empty state shows `No drops to show`.
- If the compact sidebar leaderboard shows `Outcome`, tab to the button to
  see the rewards for that rank without opening the drop. Escape closes the
  details and keeps focus on the button. Press Enter or Space to reopen them.
  You can also hover over the button or tap it. Tap again to close the details.
- Sidebar compact leaderboard shows `No drops have been made yet in this wave`
  after loading completes with zero rows.
- List and sidebar pagination auto-loads on scroll and shows a thin loading bar.
- Grid and gallery pagination uses `Load more drops` and `Loading more...`.
- Live decision updates refresh scores and ranks while keeping the visible
  artwork in place in full list, grid, and Memes gallery views.
- During touch or momentum scrolling, scores keep updating and card reordering
  waits until scrolling settles. Loaded pages stay available.

## Edge Cases

- Gallery can be empty even when list rows exist if none of those drops include
  media.
- Sort, curation-group, and curation price filters can produce valid empty
  states.
- Curation empty state can show restriction guidance (including the Level 10
  helper link) instead of drop-entry actions.
- Empty-state drop actions can be hidden or disabled when the viewer is not
  eligible to submit.
- After voting ends, `Leaderboard` is removed from available tabs.

## Failure and Recovery

- If the first successful response contains no drops, the UI resolves to empty
  messaging instead of keeping a loading spinner.
- If first-page requests fail repeatedly, full list, grid and gallery views show
  **Couldn’t load submissions** and **Retry**. A failed request does not mean
  that the decision has no entries.
- If refreshing fails after entries have loaded, full views retain those entries
  and show **Couldn’t refresh submissions** with **Retry**.
- The compact sidebar has separate failure presentation.
- If pagination fails, already rendered entries remain visible and users can
  retry with scroll/load-more actions.
- When an update removes the artwork you were viewing, the view keeps a
  surviving visible neighbour in place when one is available.
- Reloading the thread restarts loading and attempts a fresh fetch.

## Limitations / Notes

- Empty-state copy and actions vary by wave type and entry eligibility.
- Loading/empty decisions are made from leaderboard response readiness, then
  per-view filtering (for example gallery media filtering) is applied.
- Full leaderboard and sidebar use the same leaderboard data source, but active
  sort/filter context can differ by surface.
- Detailed drop-entry gating ownership lives in
  `feature-drop-entry-and-eligibility.md`.

## Related Pages

- [Wave Leaderboards Index](README.md)
- [Waves Index](../README.md)
- [Wave Leaderboard Drop Entry and Eligibility](feature-drop-entry-and-eligibility.md)
- [Wave Content Tabs](../chat/feature-content-tabs.md)
- [Wave Leaderboard Results Timeline](feature-decision-timeline.md)
- [Wave Leaderboard Sort and Price Filters](feature-sort-and-group-filters.md)
- [Pagination Controls](../../shared/feature-pagination-controls.md)
- [Wave Drop Vote Slider](../drop-actions/feature-vote-slider.md)
- [Docs Home](../../README.md)
