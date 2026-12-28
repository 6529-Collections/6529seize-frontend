# Brain Wave Row Metadata and Last Drop Indicator

## Overview

This is the canonical owner for Waves and Messages list-row metadata.

- row name labels and tooltip rules
- `Last drop` visibility, timestamp source, and refresh behavior
- live unread/new-drop behavior that updates row badges and divider jumps
- unread activity indicators on parent rows with subwaves

Legacy tooltip-only links should resolve here.

## Location in the Site

- Web left sidebar rows on `/waves`, `/waves/{waveId}`, `/messages`, and
  `/messages/{waveId}`.
- Mobile/app Waves and Messages list rows that reuse the same `Last drop`
  source but do not use hover tooltips.
- Collapsed web rows hide `Last drop` and show name via tooltip.

## Name Label and Tooltip Behavior

- Web collapsed rows are avatar-first and always expose the row name by hover
  tooltip on non-touch devices.
- Web expanded rows keep names inline and show a tooltip only when the name is
  truncated.
- Truncation is re-measured when row width or viewport size changes.
- Name tooltips render above the sidebar, so they stay fully readable beside
  subwave rows and at the sidebar's right edge.
- Direct-message rows follow the same web tooltip rules as wave rows.
- Direct-message names that include wallet IDs are shown with shortened address
  formatting.
- Touch/mobile list rows do not expose hover tooltips.

On touch devices, users read names inline in the expanded list.

## `Last drop` Visibility and Source

`Last drop` appears only when all conditions are true:

- you can access Waves/Messages content
- the row layout shows metadata (web collapsed rows hide it)
- the row has a known latest-drop timestamp

If no timestamp is known, the line stays hidden.

Timestamp source and precedence:

1. Start with list overview `metrics.latest_drop_timestamp`.
2. Live websocket drops for unmuted rows can move the timestamp forward.
3. When both sources exist, the newer value wins.

For Announcements with collapsed replies, the time shows the latest top-level
announcement. Replies do not move it forward. It refreshes when a new
announcement arrives or a post is deleted, and is checked periodically. While
the initial timestamp is loading, or when there are no top-level announcements,
the line stays hidden.

## Live Refresh, Unread, and Mute Behavior

- The relative-time label refreshes every 60 seconds, and immediately when the
  timestamp changes.
- Selecting a row resets its live websocket new-drop counter.
- Active-row unread display clears after a short delay (about 1 second).
- Clearing unread/new-drop counters does not clear `Last drop`.
- Collapsed replies do not increase the wave unread badge. Inline replies keep
  the wave's normal unread behavior.
- Your own new drops can update `Last drop` without increasing unread.
- If a row is active and the tab is visible, `Last drop` updates while unread
  stays stable.
- If a row is active and the tab is hidden, unread can increase until the tab
  is visible again.
- Boosting or editing an older message does not add an unread message or move
  the first unread marker when the update includes the server request time.
- Poll-response websocket updates refresh poll data but do not update row
  unread/new-drop badges.
- Returning to a visible tab resets the active row's live new-drop counter and
  keeps `Last drop`.
- Muted rows ignore live websocket timestamp/unread updates, but later list
  refreshes can still update `Last drop`.

### Parent Subwave Unread Count

- A small blue dot beside the collapsed chevron signals unread subwaves. Hover
  over the chevron to see the total.
- The total counts unread drops across visible subwaves that you follow and
  have not muted. Subwaves you have not joined or followed do not count.
- The total excludes your own drops and drops from muted profiles.
- Muting the parent hides the aggregate. Muting an individual subwave removes
  that subwave's unread contribution.
- The initial value comes from the wave list. Once subwave rows are loaded,
  newer unread activity in followed, unmuted rows can increase the total.
- Expanded subwave rows list unmuted subwaves first, newest activity first,
  followed by muted subwaves in the same activity order.

## Sorting and Section Behavior

1. Non-muted rows sort above muted rows.
2. Within each mute group, rows sort by newest timestamp.
3. `Pinned`, `Joined`, and `All` collections each preserve this ordering.
4. Direct-message rows still show `Last drop`, but row pin controls stay hidden.

## Recovery and Edge Cases

- If a live drop arrives for a wave missing from this list, the list refetches.
- Refetch is skipped when that wave already exists in the opposite list.
- Unknown-wave live-drop refetch is throttled (about every 3 seconds).
- If websocket delivery pauses, current labels remain until live updates or a
  list refresh.
- Reconnect/refetch can refresh stale timestamps.
- A followed subwave with no established read state has no historical unread
  baseline, so its older drops are not added to the parent badge.
- If no timestamp is returned after refresh, `Last drop` remains hidden.
- Resizing can change truncation and tooltip eligibility in expanded rows.
- Active-row highlight and unread badges do not block web hover tooltips.

## Related Pages

- [Sidebars Index](README.md)
- [Waves Index](../README.md)
- [Wave Avatar Fallbacks](../../shared/feature-wave-avatar-fallbacks.md)
- [Wave List Navigation Behavior](feature-wave-list-navigation.md)
- [Wave Notification Controls and Mute Behavior](feature-wave-notification-controls.md)
- [Pinned Wave Controls](feature-pinned-wave-controls.md)
- [Brain Wave List Name Tooltips](feature-brain-list-name-tooltips.md)
