# Wave Drop Touch Menu (Long-Press and Touch Action Button)

## Overview

Use the touch drop menu to run drop actions without leaving the thread.
If the keyboard is open, the actions sheet slides into its resting position
while the keyboard closes. Reaction search still stays above the keyboard.

## Location in the Site

- Public or group waves: `/waves/{waveId}`
- Direct messages: `/messages/{waveId}`
- Single-drop overlay in the current thread route: `?drop={dropId}`
- Touch leaderboard list cards that expose the compact slide-up action sheet

## Entry Points

- Open a wave, direct-message thread, or single-drop overlay in the compact
  mobile/tablet layout on a touch surface.
- Press and hold an eligible drop, or use `Open drop actions` when that button
  is the touch entry surface.
- In the native mobile app on a touchscreen, tap a Memes leaderboard List or
  artwork Grid card to open the drop, or press and hold to open the compact
  slide-up sheet. Tapping the List username opens the author's profile instead.

## Open the menu with a keyboard

On a touch layout, press Tab to reach `Open drop actions`. On eligible chat
messages, submission cards and winner cards without a visible menu button,
`Drop actions` appears when you tab to it. Press Enter or Space to open the
same sheet as a long press.

The chat action sheet shows the message timestamp in your display time zone.
On grouped messages, focusing `Drop actions` also reveals the timestamp.

## Menu Entry Rules

- Touch drops in compact mobile/tablet layouts: press and hold for about
  `500ms`.
- Compact touch layouts use the touch sheet even when the browser also reports
  hover support.
- Chat drops in compact mobile/tablet layouts can also expose `Open drop
actions` in the drop header.
- Posts shown in a Curation tab expose `Open drop actions` so removal does not
  depend on discovering a long-press gesture.
- Desktop-width layouts with hover support use desktop drop action controls
  instead of the touch sheet, even when web hardware reports a touchscreen.
- The native mobile app keeps the touch action button and touch sheet at every
  viewport width, including wide iPad layouts, even if its embedded browser
  reports hover support.
- Desktop-width touch surfaces without hover support keep the touch sheet so
  drop actions remain reachable.
- Hybrid touchscreen desktops/laptops use desktop drop action controls when
  their browser reports hover support.
- If a chat drop is in edit mode, touch-menu entry is blocked for that drop.
  Press and hold inside the editor to position the cursor, select text, or paste
  without closing the editor or losing unsaved changes. This also applies to
  direct messages and the active part of a storm drop.

## Swipe to Reply

On touch layouts, drag a chat message from right to left. The message follows
your finger and the reply indicator changes appearance when the reply is ready.
Release past that point to open the existing reply composer. Reverse below the
threshold before releasing, or cancel the touch, to leave the composer unchanged.
Vertical scrolling does not start a reply.

A short left drag on a grouped message reveals its timestamp without starting a
reply. Long-press keeps its action sheet and does not turn into a reply or
navigation swipe if the same finger then moves.
Releasing the hold does not select an action in the sheet; tap the action you
want after the sheet opens.

Reply requires a connected profile and the wave's reply permissions. Open replies
remain available when starting a new chat message is restricted. Temporary or
failed messages cannot be replied to. Links, media controls, sliders, editors and
selected text keep their own touch behavior. `Reply` in the action sheet remains
available in the long-press menu.

## What the Menu Can Show

- quick react buttons
- `Add Reaction` / `Update Reaction`
- `Reply`
- `Boost` / `Remove Boost`
- `Set as pinned drop`
- `Open drop` (non-chat drops only)
- `Copy link`
- `Mark as unread`
- vote controls (when voting is available)
- `Edit Message` / `Delete` (when allowed)
- `Add to {Curation name}` for an immediate add when there is one clear target
- `Manage Curations` for adding or removing the post from named Curations the
  current account can manage, or creating another Curation
- `Remove from {Curation name}` when the post is shown in the active Curation
  tab

## Availability Rules

- Reply, reaction changes, Edit, Delete, Boost, pinning, reply placement,
  voting/rating, curation changes, Mark as unread, and author-controlled link
  previews require an authenticated session for your own profile. Their action
  controls are hidden or non-interactive while signed out, using a proxy role,
  or loading a profile. Existing wave permissions and timing rules still apply.
- Reaction counts remain readable. Private bookmarks keep the signed-in owner's
  collection while proxying. Report/Hide retains its own authentication flow.
- `Open drop` is hidden for chat drops.
- `Mark as unread` is hidden on your own drops and when no profile is
  connected.
- `Set as pinned drop` requires an authenticated own-profile wave-admin session.
- `Edit Message` requires authenticated own-profile author context.
- `Delete` requires an authenticated session for your own profile. It is hidden
  while signed out, using a proxy role, or loading a profile, on desktop and
  touch. Authors, wave admins with admin deletion enabled, and permitted
  open-reply moderators keep their existing deletion permissions. If the
  session becomes unavailable during confirmation, deletion does not start.
- `Edit Message` is hidden for participatory drops.
- Temporary drops (`temp-*`) show a reduced menu:
  - `Reply` and `Copy link` are disabled.
  - reaction and vote controls are disabled or hidden.
  - `Boost`, `Set as pinned drop`, `Edit Message`, and `Delete` are hidden.

## User Journey

1. Open a touch-supported drop surface.
2. In the touchscreen native app, tap a Memes leaderboard List or artwork Grid
   card when you only need to open the drop, or press and hold when you need the
   complete action sheet. The List username opens the author's profile instead.
3. On other drop surfaces, enter the menu from long-press or the touch action
   button, depending on the current layout.
4. Review the actions available for that drop and your current session state.
5. Select an action.
6. The menu closes or hands off to the selected action flow in the current
   thread.

## Common Scenarios

- Touch drops on compact mobile/tablet layouts open the menu after a
  press-and-hold.
- Chat drops on compact mobile/tablet layouts can use `Open drop actions`
  instead of long-press.
- The native mobile app keeps `Open drop actions` available on wide tablet
  layouts, including when the embedded browser reports hover support.
- Winner and participation drops support touch long-press in compact
  mobile/tablet layouts and on touch-only desktop-width surfaces without hover.
- On touchscreen native-app Memes leaderboard List and artwork Grid cards,
  tapping the title, media, description, or free card space opens the
  submission. Explicit vote, rating, and other action buttons stay independent.
- In native-app List view, tapping the username opens the author's profile;
  tapping the avatar or author badges opens the submission. In Grid view,
  tapping the username still opens the submission.
- On these native-app cards, releasing a long press does not also open the drop.
  Dismissing the sheet lets the next normal tap open it.
- Swiping to scroll, cancelling a touch, or touching a native-app card to stop
  ongoing scrolling does not open it. Once scrolling settles, a normal tap opens
  it.
- Browser views, including mobile browsers, keep their author profile links and
  media behavior; they do not use the native-app whole-card touch rule.
- Leaderboard list cards keep vertical scrolling responsive until the hold
  completes, then show the compact action sheet.
- Wave admins can use the same touch sheet to change the wave's pinned
  description drop.

## Edge Cases

- Moving about `10px` or more while holding cancels long-press.
- If the hold becomes a scroll gesture, the menu does not open.
- Leaderboard list cards keep native touch scrolling active while waiting for a
  hold, so vertical swipes continue scrolling the thread instead of freezing it.
- Some menu rows stay hidden when ownership, wallet, or voting requirements are
  not met.
- `Manage Curations` can open a second sheet. Its add/remove buttons remain
  explicit, its create action is separated below the list, and destructive
  profile-card removal uses a separate confirmation.

## Failure and Recovery

- If the menu does not open, hold a little longer.
- If the hold is treated as scroll, release and retry when the feed is stable.
- If a selected action fails, action-level error feedback stays in the thread
  and you can retry from the menu.

## Limitations / Notes

- Menu composition differs by drop type and current user/session state.
- Touchscreen laptops and desktops are treated as desktop interaction surfaces
  at desktop-width viewports when hover controls are available. Touch-only
  desktop-width surfaces keep the touch sheet fallback.
- Native mobile-app surfaces are treated as touch interaction surfaces at all
  viewport widths.
- Link preview visibility actions are not in this menu. Use preview-card
  controls to hide previews, and use the desktop `More` menu to restore them
  after they are hidden.

## Related Pages

- [Wave Drop Open and Copy Links](feature-open-and-copy-links.md)
- [Wave Drop Set as Pinned Drop](feature-set-pinned-drop.md)
- [Wave Drop Reactions and Rating Actions](feature-reactions-and-ratings.md)
- [Wave Drop Mark as Unread](feature-mark-as-unread.md)
- [Wave Drop Boosting](feature-drop-boosting.md)
- [Wave Drop Curation Actions](feature-drop-curation.md)
- [Wave Drop Actions Index](README.md)
- [Docs Home](../../README.md)
