# Wave Content Tabs

## Overview

Wave pages can expose a tab strip that switches the main content panel between
wave sections such as `Chat`, `Leaderboard`, `Sales`, `Winners`, and other
wave-dependent views. Named curations also appear here: each opens a selected
collection of posts from the wave. The selected decision shares this row with Chat and renders directly below
it. Published decisions use the same row whether selected by default or an
explicit link. On wider layouts, the order is **Chat**, decision views, **Settings**, then
**Decisions** when available, then named curations. **Settings** is the last
decision tab. **Votes** contains **My Votes**, **All votes**, and **Activity**,
all tied to the selected decision. See [Decisions](../competitions/feature-competitions.md)
for default selection and switching.

**About** and wave **Configuration** are available in the information panel.
Select the wave name to open About in the desktop right sidebar or a mobile
panel. Closing the mobile panel or using Back restores the underlying view.

In the `My Votes` tab, non-image drops use a preview image from drop metadata when available, so rows render quickly and stay stable in list form.
Each wave remembers its last selected valid tab in this browser or app. Ordinary
wave navigation restores that choice, including after a reload or reopening the
app. Main Stage can remember Leaderboard while Maybes Bar independently remembers
Chat. A wave with no valid remembered choice opens Chat. Background decision
loading does not change a deliberate selection.
The wave list stays in place when switching waves. The remembered section opens
directly; pending data uses that section's loading state without opening Chat or
Decisions first.
After switching from Leaderboard back to Chat, selecting another wave opens that
wave's conversation and its own draft. Returning to the wave list closes the
previous conversation.
When a wave needs to load, its name and picture from the wave list appear
immediately above a quiet loading state. A shared link whose name is not yet
available shows `Loading wave…`. Recently opened waves use available content
without a forced loading screen. If loading fails, the wave identity stays visible
and **Try again** retries the request; decision views keep their own recovery
controls.

On an initial Chat visit, the header, tab area and composer space use one quiet
loading frame until chat is ready. Temporary text-only posts and large post-card
shimmers do not appear between those stages in browsers with JavaScript enabled.
The waves list stays pending while the account restores, rather than reporting
an empty collection. Public post text and links remain available in the server
HTML; browsers with JavaScript disabled retain the readable public preview.
Images can continue loading inside their own media frames after chat appears.

Explicit tab, decision, curation and message links retain their destinations.
Browser Back/Forward and native app Back restore the section from that visit
when it is still available, ahead of the wave's latest remembered choice.

Open wave views use medium-weight interface text and proportional numbers.
Buttons, author handles, and level badges retain their original font weights. Leaderboard
cards in both list and grid views and Winners cards keep visible borders.
Settings blocks and Decisions cards use subtle borders, including Settings
title dividers. FAQ items keep a subtle border when opened or closed; opening
an item changes its background without adding a blue side line.

## Unread Chat Messages

- On desktop and mobile web, `Chat` shows a quiet dark unread-message badge
  inline with its label, capped at `99+`, using the same style as the Decisions
  count. Muted waves omit it.
- New messages remain unread while you use Leaderboard, Decisions, Settings,
  curations, or another section, including after returning to the browser tab.
- While a non-chat section is selected, incoming chat messages do not add a
  new-message count to the browser tab title.
- Selecting Chat in a visible browser tab clears the live new-message count
  and uses the conversation's normal read acknowledgement. If Chat is selected
  in a background browser tab, new messages still appear in the browser title
  until you return to it.

## Location in the Site

- Public or group waves: `/waves/{waveId}`
- Direct messages with an active wave: `/messages/{waveId}`
- On desktop and mobile web, tabs appear below the wave header and above the
  main content panel.
- In the native app, curations appear alongside the main wave navigation tabs.
- A soft edge fade marks tabs that are off-screen. Scroll horizontally to reveal
  them; the fade disappears at that end of the row. The `Create` action stays
  outside the scrolling area.

## Entry Points

- Open a wave from waves lists, profile wave links, or a shared wave URL.
- Open a direct message thread with a selected wave.
- Select a tab from the wave tab strip.
- The tab-row `Create` menu offers `New curation` and `New subwave` according
  to your permissions. It opens a bottom sheet in the app and on mobile web,
  or a menu on desktop. Clicking Create on desktop opens the menu without
  highlighting an action; keyboard opening and arrow keys highlight options
  for selection. Each action has a short description. Subwave creation
  is available only on eligible root waves outside direct messages.
- In `Decisions`, the separate `+ Decision` action sits beside the
  collection filter pills and opens setup directly when you have creation
  permission. It is absent from other wave tabs.

`+ Create` and `+ Decision` are borderless text actions with a dark hover
surface. The selected tab retains its underline above a subtle row divider.
A divider separates the wave identity and header actions from the main tab row.

## User Journey

1. Open a wave.
2. A simple Chat wave without curations or other available sections can open
   directly in chat without a web tab strip. Admins still have the tab-row
   create actions.
3. If multiple sections are available, the tab strip appears and selects the
   active tab:
   - An ordinary wave visit restores its last selected valid tab. A first visit,
     or a visit without a valid saved choice, opens `Chat`, including Memes and
     completed decision waves on web and in the native app.
   - Loading or refreshing the default decision does not change deliberate
     Chat selections. A remembered decision view keeps its section selected
     while its identity and availability are checked.
   - Explicit tab and decision links open their requested section. Native
     app Back restores the section from that visit when it is still available.
4. Select a tab to switch sections. The tab row stays visually steady while
   the destination opens, and screen readers announce loading when needed.
   Fast switches do not require a loading screen or a minimum waiting time.
5. The main content panel updates. Decision views retain their decision
   ID and selected tab in the URL so reload and Back/Forward restore the view.
   When switching to a decision route, its controls appear after navigation
   completes, so a newly opened sort sheet or form stays in that view.
   Switching between Leaderboard and Chat for the selected decision reuses
   the open wave. Previously loaded Chat messages appear immediately while new
   messages refresh in the background. The primary text draft is kept when
   switching tabs or using Back/Forward. A first Chat load still waits for its
   messages; repeated tab choices reuse that request. A section can still show
   its own loading state when its data is not available yet.
   App tabs and their content use the same availability rules. An unavailable
   legacy decision section opens `Leaderboard`, or `Submissions` after
   voting has ended, and selects that visible tab.
6. When open polls still need the signed-in user's answer and the user can
   respond, the `Polls` tab shows an unread-style count badge.
7. In `Votes` → `My Votes`, each voted drop entry can show a preview thumbnail and
   an inline media format badge when that drop includes media metadata.
   For non-image media, that thumbnail comes from a `preview_image` metadata value
   when present, and media interactions stay disabled in the row.
8. If the active tab is no longer valid when entering a new wave, the active tab
   resets to Chat.
9. Eligible admins can open `Create` and select `New subwave`. The new
   subwave starts with the parent wave's admin group, which can still be changed
   in the `Groups` step before submission.
10. Select a named curation tab to show its posts. Select another curation to
    switch collections, or a regular wave tab such as `Chat` to leave the
    curation view. The same navigation is available to viewers and admins.

## Common Scenarios

- Switch between `Chat` and `Leaderboard` while a wave is active.
- Open `Winners` once the first result has passed.
- In memes waves, move between `Leaderboard`, `Votes`, `FAQ`, and other
  available tabs.
- In curation waves, move between `Chat`, `Leaderboard`, `Sales`, `Winners`,
  and `Votes` as those tabs become available.
- In the `My Votes` tab, users can quickly scan entries by format: image,
  video, or interactive media is indicated with a small badge at the title row.
- In `My Votes`, non-image drops show a static preview thumbnail in the row when
  `preview_image` metadata is valid.
- Select Leaderboard in Main Stage, open Maybes Bar and select Chat, then return
  to Main Stage through the wave list: Leaderboard reopens. Returning to Maybes
  Bar reopens Chat. Explicit section links retain their own destinations.
- In the native app, open an author profile from Leaderboard and use Back to
  return to Leaderboard. Repeated profile visits preserve the same behavior.
- A link targeting a specific chat message still opens Chat, even when it also
  names another section.
- Polls can allow every reader to respond or limit responses to people who can
  chat. Readers who cannot respond still see poll results, but vote controls are
  hidden.
- Eligible readers can use `View results` on an open unanswered poll to inspect
  counts and percentages before voting, then return to `Vote` while the poll is
  still open.
- Phones show all available sections when there are five or fewer, with `Chat`
  first and no `More` button. Tabs stay compact and left-aligned, whether there
  is one section or several. The blue underline matches the selected label's
  width. Long rows scroll horizontally rather than stretching or wrapping labels;
  the active tab scrolls into view. In a phone browser, tap the left or right
  arrow to reach sections outside the visible row without swiping. When using
  a keyboard, the focused tab stays in view as the row changes width.
  For larger waves, the row shows `Chat` and up to
  three other everyday sections, including Leaderboard, Winners, Votes, Polls,
  Sales and named curations as available. Reference and setup sections such as
  FAQ, Settings and Decisions stay in `More`. Everyday sections that do not fit
  appear first in that sheet, before reference and setup sections.
  When a section in the sheet is active, its name and available count appear
  in the active More slot. Visible web curation tabs retain their management
  controls. Eligible creation actions are in `More wave actions` in the header.
- On wider layouts, swipe or scroll horizontally through overflowing tabs.
  The edge cue follows the scroll position, and the active tab scrolls into
  view when it is hidden.
- On phones, filters and sub-tabs scroll with Leaderboard, Winners and Votes
  content while the top bar and main tab row stay in place.
- A shared wave URL with a valid `?curation={curationId}` opens that curation
  directly.

## Edge Cases

- Chat waves with curations show their curation tabs. A single curation remains
  a named tab; waves with none have no curation tabs.
- `Leaderboard` can disappear after voting has ended for a wave.
- Each wave's remembered choice survives background loading, reloads and app
  restarts in the same browser or app. Clearing local browser/app data removes it.
- A remembered decision view is scoped to the decision where it was
  selected. If another decision has become the default, an ordinary wave
  visit falls back to Chat. Explicit links to the earlier decision still
  retain their destination.
- `Winners` is shown only after the first result has passed.
- `Sales` appears in curation waves only.
- `Votes` appears when a decision is available; its personal view requires a connected profile. `FAQ` appears in memes waves only.
- Tabs expose selected-state semantics and link to the active content panel for
  assistive technologies.
- Mobile tab-scroll controls have direction-specific accessible names, remain
  keyboard operable, and avoid smooth motion when reduced motion is requested.
- Memes wave tabs start with `Chat`, then `Leaderboard` (or `Submissions` after
  voting ends), `Winners` when available, and `Votes`.
  Other available sections follow these tabs.
- Configured decision outcomes appear in Settings. Curation waves use `Sales` for their dedicated
  results-slot instead.
- In `My Votes`, non-image rows suppress inline media interaction even when the row
  includes video, audio, or HTML media.
- If `preview_image` is missing or invalid, the row still shows the drop by using
  its standard media source and keeping interaction disabled.
- `New subwave` is unavailable in direct messages, inside an existing subwave,
  while using a profile proxy, when the parent has no reusable admin group, or
  when the signed-in profile is not eligible to administer the parent.

## Failure and Recovery

- On a phone, if the first attempt to load the Wave settings fails temporarily,
  select **Retry** beside **Wave sections**. Keep the Wave open while the
  sections load. If you leave focus on **Retry**, it moves back to the active
  section when the button disappears.
- If a selected tab becomes unavailable because wave state or permissions change,
  the wave falls back to Chat. A completed legacy Leaderboard uses Submissions.
- If a previously stored tab is no longer available for that wave, the UI falls
  back to the wave default.
- If a saved or active `Sales` tab is revisited in a non-curation context, the
  UI falls back to that wave's first available tab.
- If an unavailable tab is requested, tab state falls back to that wave’s first
  available tab: Chat for a wave, or Leaderboard/Submissions for decision detail.
- If a wave becomes chat-only with no curations or other available sections,
  the web tab strip can be hidden and the chat panel remains available.
- If a linked curation was deleted or does not belong to this wave, the wave returns
  to its regular view once the available curations load successfully. The stale
  `curation` parameter is removed without changing other URL parameters.
- Loading or a failed curation request does not discard a linked curation.
- If a `My Votes` row has no preview media available, users still get row metadata
  (title, author, and vote score) and can open the drop.
- If metadata parsing for `preview_image` fails, `My Votes` entries continue to render
  with the row’s media source and remain navigable to the drop detail.
- If the inherited admin group cannot be loaded for display, submission still
  keeps its known group ID; the Groups step may temporarily label it as
  `Selected group`.

## Limitations / Notes

- Tab preferences are local to this browser or app and do not sync between
  devices. Named curation selection is encoded in the wave URL as
  `?curation={curationId}`.
- Available tabs depend on wave type, curation settings, voting state, and
  first-result status.
- The app and web layouts present the tab row differently, but eligible root
  wave admins receive the same curation and subwave create actions.

## Related Pages

- [Wave Chat Index](README.md)
- [Waves Index](../README.md)
- [Wave Leaderboard Drop States](../leaderboard/feature-drop-states.md)
- [Wave Right Sidebar Tabs](../sidebars/feature-right-sidebar-tabs.md)
- [Wave Leaderboard Results Timeline](../leaderboard/feature-decision-timeline.md)
- [Wave Sales Tab](../leaderboard/feature-sales-tab.md)
- [Wave Winners Tab](../leaderboard/feature-winners-tab.md)
- [Wave Chat Scroll Behavior](feature-scroll-behavior.md)
- [Wave My Votes Tab](../leaderboard/feature-my-votes-tab.md)
- [Docs Home](../../README.md)
