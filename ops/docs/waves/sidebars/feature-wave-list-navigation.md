# Wave List Navigation

## Overview

Wave and DM rows in the left list control which thread is open.

- Click the body of an inactive row to open that thread.
- On iPhone and phone web, opening a Wave or direct message from its list slides
  the complete conversation, including its header, in from the right at full size.
  The list stays visible underneath. Back slides the conversation out to the right.
  Reduced Motion and browsers without snapshot support navigate directly.
  Navigation stays interactive during the transition.
- Click the body of the active row to clear selection and return to section
  home.
- Opening a parent wave also expands its subwaves. Select the chevron before
  the wave picture to expand or collapse the list without leaving the open wave.
- In the phone app, section headings, filters, and rows without subwave chevrons
  align with the header avatar. Row metadata and list-search targets share the
  header's right inset. Touch scrolling uses the phone's native scrollbar.
  On touch screens, the visible pin button has a 44px tap area before the score.
  A filled pin means pinned; a muted outline means unpinned.
  [Swipe right to pin or unpin](feature-pinned-wave-controls.md). Tap the wave
  name to open it.
- On expanded rows, pin/unpin sits in the trailing metadata cluster
  before the wave score, keeping the score at the far right.
  In the native app, Active Votes scores share that same right edge.
- In `Worth Checking Out`, each avatar and its overlaid score shield form one
  wave navigation link. Hovering or focusing the combined link shows score
  details without creating a competing click target.
- `Worth Checking Out` is an overlapping discovery view: every recommended
  wave also appears in the `All` list at its recent-activity position. The
  `Joined` list normally includes only waves the user has joined, so
  discovery-only recommendations stay out of that bottom list.
- A wave opened from a direct link is temporarily added to the sidebar route
  context when it is outside the loaded list, including in `Joined`. This does
  not pin or join the wave.
- Successfully leaving the open wave removes it from `Joined` without closing
  its content. It stays removed while switching collections in the current
  page session; joining again restores it. A parent stays visible if you still
  belong to one of its subwaves. A failed leave keeps the joined row.
- When the direct link targets a subwave, its visible root parent is surfaced,
  its subwaves are loaded, the parent opens, and the active child row is
  highlighted.
- Navigating to a wave scrolls its active row into the nearest visible position.
- Incoming messages update badges and recent-activity ordering without moving
  the Waves list's scroll position, including messages in the open wave.
  Opening another wave reveals its row once after the list finishes loading;
  later messages do not scroll to it again.
- On desktop pointer devices, the Waves list uses a slim iron scrollbar for
  dragging and track clicks. Touch devices keep their native scrolling behavior.
- `All`, `Pinned`, and `Joined` are equally wide collections in a dark segmented
  group that fills the row beside search, with a subtle border and a
  filled selected option. Tabs are 30px tall in a 36px group on desktop; touch
  devices use 34px tabs in a 40px group with a larger 44px tap area. Labels use
  compact, normal-weight type. The search icon on the
  right is transparent at rest and gains a dark background on hover. Switch directly without
  scrolling through pinned waves.
  Each collection remembers its scroll position; selecting another wave enables
  active-row reveal again. Signed-out visitors see an `All Waves` label on the
  left and the same search icon on the right, without personal collection controls.
- The `Waves` heading is plain text. Header actions sit at the far right:
  feed, then create on desktop and mobile web. The native app keeps its heading,
  the `Create wave` plus button, `Search 6529` and `More` in the top bar.
  `More` opens a sheet containing `Profile Waves Feed` and `Share page`.
  `Share page` opens the existing native share sheet.
- Select the feed icon to open Profile Waves Feed. On desktop, it clears the
  selected wave; on mobile web, it opens `/waves?view=profile-feed`.
  In the native app, select `More` then `Profile Waves Feed` to open that feed.
  The feed's `Waves` link returns to the list.
- The feed tooltip reads `Profile Waves Feed`. Its header shortcut uses the same
  transparent resting surface, rounded corners and dark hover surface on desktop
  and smaller screens. Touch devices keep a larger target. Create uses a solid white
  button with a plus icon and visible `Create wave` label in the expanded sidebar;
  the collapsed rail keeps only the plus icon. Both have
  visible keyboard focus and larger touch targets. The feed content header has a
  `Discover Waves` link with a compass to `/discover`; the sidebar keeps the two section-specific `View all` links.
  The collapsed rail retains its icon-only feed link on a dark tile without
  a border. On desktop, the selected feed icon stays blue. Both layouts keep
  visible blue keyboard focus. Wave names, Create wave, and Profile Waves Feed
  use the shared tooltip styling.
- Browser back/forward keeps the active row and URL in sync.
- `All` includes pinned, joined, unjoined, and quiet accessible waves. Subwaves
  are reached by expanding their parent. It loads in stable batches so new
  activity cannot skip a wave between pages. Scroll near the bottom or select
  `Load more waves` to continue. Failed loads keep existing rows and offer
  `Retry`. Expired lists refresh automatically; newly created or newly accessible
  waves appear on refresh. Access permissions are checked for every batch.
- `Pinned` uses the profile's saved order. Drag the wave row, or press and hold
  the wave name on a touch screen, then drag it up or down. With a keyboard,
  focus the wave, press Space, use the arrow keys, and press Space again to save.
  A wave's subwaves move with it.
- Joined waves load in batches without skipping a wave when new activity moves
  it higher in the list. The order uses recent wave activity, including joined,
  unmuted subwaves. Muting a wave removes its own activity from the ordering.
- In `Joined`, pinned waves appear when their batch loads in activity order.
  Older pins do not appear ahead of unloaded joined waves. Use `Pinned` to see
  saved pins without loading more of `Joined`.
- More joined waves load near the bottom. `Load more joined waves` is also
  available below the loaded rows. If loading fails, the existing rows stay
  available and `Retry` resumes loading. An expired list refreshes automatically
  without mixing its old and new batches. Newly joined waves appear on refresh.
- In the native app, swipe right across ordinary wave or direct-message content
  to return to its list. See [Touch Navigation in the Native App](../../navigation/flow-navigation-entry-and-switching.md#touch-navigation-in-the-native-app).
- Profile Waves Feed also supports a right swipe to Waves in the native app.
  Opening a feed post enters its chat; swiping right or tapping Back then
  returns to the feed at the same reading position. A fresh opening from the
  Waves More menu starts at the top.

## Discovery and wave search

The discovery sections have independent heights. Expanding and collapsing uses
a short reveal and rotating chevron.
Reduced-motion preferences disable these transitions. Utility icons brighten
on hover and show a dark hover surface; their resting header surface is transparent.

- `Worth Checking Out` appears first, followed by `Active Votes`, as independently
  collapsible sections above the wave collections. Both default to expanded
  once browser preferences load; saved closed sections stay closed from the
  first render when reopening or refreshing the page.
- Active Votes has a scrollable window three compact rows tall, with named
  TDH votes and their voting end or next result. Scroll to browse the list;
  more pages load near the bottom, with a `Load more` button as a fallback.
  A thin scrollbar and bottom fade indicate more content below. The count stays
  visible when collapsed. The description and view-all link stay outside the list.
- Each expanded section shows its short explanation together with loaded content, available to
  signed-in and signed-out visitors. Active Votes says “Community decisions
  powered by TDH.” Worth Checking Out says “Highly rated waves you don’t follow.”
  The same wording appears for signed-out visitors. On devices without hover,
  these explanations stay available to screen readers without adding visible
  paragraphs above the previews. The section dividers remain visible.
- While content first loads, each expanded section shows quiet placeholders shaped
  like its avatars or three vote rows. Descriptions, loading sentences and empty
  messages stay hidden; screen readers receive a loading announcement. Titles,
  collapse controls and `View all` links remain available.
- Empty Worth Checking Out shows only `No recommendations right now.` after a
  successful request. Empty Active Votes shows only `No active TDH votes right now.` in a compact area.
  Loading and request failures are separate states; failed pages can be retried
  without discarding previously loaded votes or their description. Recommendations
  also offer `Try again` after a failed request. Both view-all links remain available.
- Each heading toggles only its own section. The chevron beside the title points down when open
  and right when closed. Both collapse preferences persist locally in this browser
  across visits, including signed-out visits, and are shared across profiles on
  the same browser/device. The old shared tab preference is no longer used.
- Announcements keeps its megaphone, timestamp, unread state and score shield in a compact row.
  A row-sized placeholder reserves space while Announcements is first loading.
- Expanded wave rows and Active Votes show a shield beside the muted score
  number. Select the score for details without opening the wave. Keyboard focus
  remains visible, and hover brightens the score.
- Worth Checking Out shows up to six spaced previews, with fewer on narrow screens,
  with score shields overlapping the bottom-right corner of each avatar.
  When no input device supports hover, a small wave name appears below each
  avatar, limited to one line with an ellipsis for longer names. The name is
  part of the same link, so tapping it opens the wave directly. Devices with
  hover keep the avatar-only strip and existing name and score details on hover
  or keyboard focus.
  The section keeps its own compact height independently of the vote list.
- Create wave uses a solid white button in both desktop sidebar modes, including
  signed-out visits. The expanded panel shows a plus icon and `Create wave` label;
  the collapsed rail shows the plus icon only. Its accessible name and hover
  tooltip read `Create wave`. The mobile Waves list keeps its visible label.
  Desktop sidebar buttons keep a compact visible surface on touch screens,
  with a larger invisible tap area.
- In the native app, the Waves directory has one heading in the top bar, with
  Create wave, Search 6529 and a vertical More icon beside it. Search stays
  directly visible; More contains Profile Waves Feed and, when page sharing is
  enabled, Share page.
  Find a wave stays beside the collection controls. Subwave chevrons appear
  before parent wave pictures. Pin stays available on eligible rows.
- Each heading has a separate `View all` link aligned to the right, available
  even when collapsed. Active Votes opens `/discover?view=active-votes`;
  Worth Checking Out opens `/discover?view=recommendations&sort=QUALITY`.
  Selecting the link navigates without toggling the section.
- Select the search icon beside the collection controls to reveal and focus
  `Find a wave…`. Search replaces the controls while open. Close it with the
  close button or Escape to return to the selected collection.
  On touch devices, the focused field scrolls into view when the keyboard opens.
  In the native app, the Waves list also resizes above the keyboard so the input
  and results stay reachable; dismissing the keyboard restores the list height.
  While search is open, sidebar scores stay visible but their details cards
  are temporarily unavailable, including when the search field is empty.
  Closing search restores score hover, focus, and selection. Recommendation
  links remain available while searching.
  `Find a wave…` searches all accessible non-DM waves, independently of the
  selected collection. Type at least three characters. Results show name,
  creator, and joined/pinned status, with `Load more` for additional matches.
- Search replaces the lower list and keeps the query while opening a result.
  Signed-out and auth-loading views omit the redundant `All Waves` heading below
  the search input; personal collection tabs appear when available.
  A small spinner replaces the search icon while results are loading; one close
  button resets the query and hides search. Closing restores the collection
  and its scroll position. Queries are kept separately for each viewer only
  while the page is running. Refresh starts with an empty search and restores
  the last selected All / Pinned / Joined collection. The list area below the tabs shows a small centered spinner only while the
  selected collection has no rows and is loading. Existing rows refresh silently;
  an empty message appears only after loading finishes. Wallet restoration keeps
  an empty list pending even before an address is available. Once wallet and
  profile loading settle, a genuinely empty guest or connected list can show
  its empty message.
- Wave search ignores spaces, dashes, apostrophes, and letter case, and ranks
  the closest name matches first. See
  [Wave name matching](../../navigation/feature-header-search-modal.md#wave-name-matching)
  for examples and ordering. Unread state, pin controls and subwaves remain on
  normal collection rows; the DM list retains its existing behavior.

## Location in the Site

- Web left sidebar on:
  - `/waves` and `/waves/{waveId}`
  - `/messages` and `/messages/{waveId}`
- Mobile/app Waves and Messages list views that reuse the same row behavior.

## Entry Points

- Open the `Waves` or `Messages` shell with the left list visible.
- From the Profile Waves Feed content header, open `Discover Waves` for the
  `/discover` route.
- On mobile web, select the feed icon to scan recent
  posts across public Profile Waves.
- Select an inactive wave or DM row from the list by clicking the row body.
- In the native app, swipe right across ordinary wave or direct-message content
  to return to its list.
- Use browser back/forward after navigating between rows.

## User Journey

1. Open a waves or messages shell with the row list visible.
2. Select an inactive row body to open that thread.
3. The app updates the active highlight and URL together.
4. Select the active row body again to clear selection and return to section
   home.
5. In the native app, swiping right across wave or direct-message content also
   clears the active conversation and restores its corresponding list.
6. Use browser back/forward to revisit row selections while keeping the list
   and URL in sync.

## Common Scenarios

- Inactive, unmuted rows with unread posts use soft light-grey, medium-weight
  names and fully visible avatars. Both existing unread counts and newly
  received posts use this treatment, matching the unread badges. The selected
  wave keeps a white name and highlighted background. Read and muted rows
  retain their quieter appearance. Row scores use regular-weight text.
  Keyboard focus shows a blue inset ring on wave links in both the expanded
  list and the collapsed rail.

- The current wave also highlights in Active Votes when it appears there,
  including when the same wave is highlighted in the collection list below.
- Wave rows open `/waves/{waveId}`.
- Direct-message rows open `/messages/{waveId}`.
- `Worth Checking Out` avatars and their overlaid score shields open the wave
  on the first activation; hovering or focusing either visual shows score
  details.
- Active-row re-click returns to `/waves` or `/messages`.
- Native-app right swipe across conversation content returns from
  `/waves/{waveId}` to `/waves`, or `/messages/{waveId}` to `/messages`.
  A chat opened from Profile Waves Feed returns to that feed instead, restoring
  the reading position. The feed's right swipe returns to `/waves`.
- Inside the `/waves` or `/messages` shell, row changes update URL/history in
  place and keep row highlight aligned.
- Opening `/waves/{waveId}` directly keeps that wave visible and highlighted
  even when it is not followed, pinned, or present in the current overview
  page.
- Opening a subwave directly shows its root parent while children load, then
  expands the parent and reveals the selected subwave row.
- On signed-out desktop web `/waves`, clearing the active row returns to
  `/waves` and leaves the shell visible with a `Select a Wave` placeholder plus
  a connect-wallet CTA in the thread pane.
- Outside those shells, row click performs normal route navigation into the
  selected thread.

## Edge Cases

- Direct-message navigation uses `/messages/{waveId}`; legacy query links are redirected.
- If first unread is known, row navigation can add `divider={serialNo}`.
- Row pin/unpin and subwave expand/collapse buttons do not trigger row
  navigation.
- Long wave names truncate before the trailing score and visible pin controls;
  idle desktop rows do not reserve the hidden pin width.
- Non-touch devices can prefetch an inactive row on hover.
- Touch devices do not use hover prefetch.
- `Worth Checking Out` keeps the avatar and overlaid score in one keyboard and
  touch target, so the score cannot intercept wave navigation. The link's
  accessible name includes the score; hover or keyboard focus exposes the score
  details card, while touch activation opens the wave.
- Swipe-back navigation is disabled on web, list routes, create overlays, and
  focused drop views. In a native wave channel, a rightward start within 32px
  of the left edge takes Back priority on every tab, even over controls and
  horizontally scrolling rows. Away from that zone, sliders, editors, media
  controls and horizontally scrollable content keep their normal touch
  behavior. Direct messages and browser navigation retain their existing
  edge behavior.
- Browser-default behavior is kept for modified clicks such as Cmd/Ctrl-click,
  Shift/Alt-click, middle-click, and right-click/context menu.
- The mobile Profile Waves Feed link is a normal browser link, so opening it,
  entering a Wave from a post, and using Back preserve browser history.
- Route-context rows keep their server-returned pin and join state. Their
  temporary visibility does not change account preferences.
- A private or inaccessible parent is never synthesized: only parent metadata
  included in the resolved active-wave response can be surfaced.

## Failure and Recovery

- In Profile Waves Feed, placeholder cards appear while the first posts load.
  Screen readers can announce the loading status. If a request for the first
  posts stalls for 20 seconds and no feed is cached, the feed offers `Retry`.
  `No profile posts yet` means the feed loaded and has no posts to show.
- If you see `Couldn’t load profile posts`, select `Retry` to load the feed
  again. Keyboard focus returns to `Latest From Profile Waves`. While a
  request is in progress, you can’t start another retry.
- If the selected thread no longer resolves, the app returns to section home
  (`/waves` or `/messages`).
- While direct-linked subwave children are loading, the parent row remains the
  visible fallback. When the active child arrives, the same sidebar moves the
  reveal target to that child.
- Recovery removes stale `wave` query values when present.
- After recovery, users can select another row immediately.

## Limitations / Notes

- This page owns row selection/navigation only.
- The visible app-header `Back` control remains available as the non-gesture
  way to return to the Waves list.
- Row metadata (`Last drop`, badges, tooltips) is owned by the row-metadata
  page.
- Pin and mute controls are owned by their sidebar control pages.
- In the browser, the Waves list loads the first time a Waves page opens in a
  session. Other pages, such as `/about` or `/messages`, do not load or refresh
  it before then; after that it keeps refreshing for the rest of the session.
- Returning to the tab or reconnecting refreshes only list data that is out of
  date, rather than reloading every list each time.
- The desktop quick direct messages panel loads conversations only while it
  is open. Its launcher badge keeps showing the unread count without them.

## Related Pages

- [Wave Sidebars Index](README.md)
- [Waves Index](../README.md)
- [Brain Wave Row Metadata and Last Drop Indicator](feature-brain-list-last-drop-indicator.md)
- [Pinned Wave Controls](feature-pinned-wave-controls.md)
- [Wave Notification Controls and Mute Behavior](feature-wave-notification-controls.md)
- [Wave Right Sidebar Tabs](feature-right-sidebar-tabs.md)
- [Sidebar Navigation](../../navigation/feature-sidebar-navigation.md)
