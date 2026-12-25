# Notifications Feed

Parent: [Notifications Index](README.md)

## Overview

`/notifications` is the My Stream activity feed for the connected profile.
It resolves auth/profile prerequisites first, then shows a reverse-scroll list
with a multi-select cause filter, grouped reactions, and inline drop previews.

## Location in the Site

- Route: `/notifications`.
- Reached by clicking the desktop sidebar bell, choosing `View all notifications`
  in its preview, or using mobile/app notifications navigation.
- Opened directly from URL, including `/notifications?reload=true`.

## Entry Points

- On desktop, hover over the sidebar bell to preview notifications. Click the
  bell or choose `View all notifications` for the full feed. Mobile/app
  navigation opens the full feed directly.
- Open `/notifications` directly.
- Open `/notifications?reload=true` to force one refetch/read pass.

Select the gear beside **Notifications** in the desktop inbox or full feed
to open the **Notifications** tab in [Preferences](feature-profile-preferences.md).
In the mobile app, the gear is to the left of the feed filter.

## Desktop Inbox

Hovering the desktop sidebar bell opens a floating inbox after 100ms while
the current page stays in place. The inbox stays open while moving between
the bell and panel, and closes 200ms after leaving both unless keyboard focus
remains inside the panel. With the bell focused, Arrow Down opens and focuses
the inbox; Tab reaches its actions. Clicking the bell opens `/notifications`
directly, including while the preview is open. Compact rows show the actor, activity, a short drop
preview when available, a timestamp, and an `Unread` indicator. The newest
notifications appear first; `Load more` retrieves older rows.
Reaction previews show the actual native or custom emoji. Reactions to the same
drop share one row with up to six distinct reaction emojis, up to five distinct
reactor avatars, and one drop preview, including reactions loaded through
`Load more`. Each reactor appears once; fewer than five reactors show only that
many avatars. Additional reaction types show a `+N more` count. Unavailable emojis show
their text code instead. Mentions and wave tags
in previews appear as `@handle` and `#wave`, without storage brackets.

Regular and encrypted message previews render Markdown formatting, including
bold, italic, strikethrough, lists, and code, within two compact lines. Drop titles
keep their original plain-text formatting, and separate message parts retain
their Markdown block boundaries. A wave drop preview can show one inline image
uploaded to 6529 as a thumbnail beside the text. Links, external images, and
images in encrypted previews appear as text labels. Selecting the row opens
the related message. Encrypted previews are available from this device's local
history.
Known custom emoji shortcodes render as compact emoji images in regular and
encrypted previews, including encrypted rows on the full notifications page.
Native emoji shortcodes render as their Unicode emoji, which keep their normal
appearance. Unknown shortcodes remain readable
as text, and code spans keep shortcodes literal. Encrypted previews use the full
trusted emoji catalog without requesting individual emoji from the message.

Grouped reactions and returned voting credits use the wave picture as their
main image. A single reaction uses the person's profile picture. The bell is
the fallback when the relevant picture is unavailable.

Opening this inbox automatically marks notifications read for the active
profile after the inbox loads. Closing it does not change read state. Selecting
a row marks its unread notifications read if needed and opens its destination.
`Mark all as read` clears any new unread notifications and retries a failed
automatic read request. Read failures show an error; loading failures offer
`Try again`. The empty inbox shows `No notifications yet`.

Close the inbox with its close button, Escape, a click outside, or by moving
away from both bell and panel. Leaving the preview by keyboard also closes it.
Escape and the close button return focus to the bell. Changing accounts or routes closes
it. The inbox is also available when the desktop sidebar is collapsed.

The full `/notifications` page retains its automatic mark-read behavior and
provides filters, grouped reactions, and richer drop interactions.

## Before Rows Render

- Wallet session restoration or connection: a centered loading indicator
  remains visible while the site restores an existing wallet in a new tab or
  completes an active connect/reconnect attempt. The disconnected wallet prompt
  is shown only after that process finishes without valid auth.
- Wallet missing: `This content is only available to connected wallets.` with
  `Connect your wallet to continue.` and the wallet connect action.
- Wallet connected without a profile:
  `You need to set up a profile to continue.` with
  `Create a profile to access notifications.` and `Create profile`. The action
  opens the connected wallet's profile setup route.
- Profile loading: the same `Loading notifications` indicator used during route preparation and wallet restoration.
- Proxy profile active:
  `Notifications are not available while you are using a profile proxy.` with
  `Switch to primary profile`.
- Route preparation, wallet restoration, profile loading, and the initial feed fetch use one consistent `Loading notifications` indicator. There is no separate route shimmer before the feed loader.
- First-load failure: error copy with `Try again`.
- First-load timeout:
  `Loading notifications is taking longer than expected. Please try again.`
  with `Try again`.
- Empty state: `No notifications found` with `Explore Waves` and
  `Create a Wave`. The icon, message, and actions are centered in the available
  feed area, with compact actions stacked on narrow screens. The description's
  `following` link opens Waves, and `creating a Wave` opens wave creation.

## Feed Filters

Unread counts keep their cached values while the Capacitor app is backgrounded
or a mobile browser tab is hidden. Periodic count refreshes resume on return.
Browser realtime notification delivery remains connected while the tab is hidden.

- In the iOS app, subscription
  coverage alerts, the Subscriptions filter, and the device's Subscription
  Coverage settings entry are hidden. Social follow notifications remain
  available. This concerns the app feed and controls, not previously delivered
  system push notifications.

- The app header supplies the visible `Notifications` title. Desktop and mobile
  web show the title beside the filter; the app keeps that page heading
  available to screen readers without repeating it visually.
- The filter presentation follows the app layout boundary:
  - mobile-layout viewports open `Filter notifications` in a bottom sheet;
  - wider viewports keep the compact anchored dropdown.
- Both presentations support selecting multiple notification categories at
  once and apply changes immediately. The mobile sheet stays open while users
  combine categories and provides a visible close action.
- The trigger defaults to `All`; one selected category shows its name, and
  multiple selected categories show the selected count. Closing and reopening
  the filter preserves the current selection. `All` clears category filters
  and returns to the complete feed.
- Escape from a desktop filter option closes the menu and returns keyboard
  focus to the trigger.
- The mobile sheet traps focus, blocks background feed interaction and
  scrolling, supports Escape/backdrop/close-button dismissal, restores focus
  to the trigger, scrolls internally on short viewports, and includes bottom
  safe-area padding. Resizing across the layout boundary closes the active
  presentation instead of opening a second filter surface.
- Filter mapping:
  - `All`: all notification causes, including priority alerts, all-drops rows,
    and unknown causes.
  - `Mentions`: mention and quote (`quoted you`) rows.
  - `Replies`: reply notifications.
  - `Identity`: new followers and REP/NIC updates.
  - `Reactions`: voted, reacted, and boosted drop notifications, plus returned voting credits.
  - `Invites`: wave-created notifications, including standard waves the user
    can access and direct-message waves started with the user.
  - `Subscriptions`: coverage alerts as a profile moves into plan-a-top-up,
    running-low, or action-required state.

## Row and Action Behavior

- Decision result notifications show a trophy beside “Results are in for”
  and the linked decision name, followed by a timestamp. The row wraps long
  names on mobile and desktop. The name opens the relevant decision or entry.

- Returned voting credit notifications name the submission and decision and
  show the amount released when a submission wins, its author permanently
  deletes it, or its author edits it in the first 15 minutes after
  submitting (an edit resets the entry's votes). They apply to decisions with a
  shared (`WAVE`) credit budget.
  Credits are reusable immediately in the same decision; notifications can
  arrive shortly afterward. The amount is the current allocation when released,
  including the absolute value of negative votes, rather than a time-weighted
  winning score or the sum of historical votes.
- A winning submission title opens its decision entry. After author deletion,
  the saved title stays visible as text and the decision name remains linked.
  Removing an already-winning entry does not return credits or notify a second
  time.
- After an author's edit, the notification says the submission was edited and
  your vote was reset, and the title opens the edited entry so you can vote
  again. Each edit sends its own notification; the artist gets none for their
  own vote. In the desktop notification inbox the row reads, for example,
  `Artwork was edited, so your vote was reset: 1,500 voting credits returned`.
- Zero votes, admin deletion and system cleanup do not create returned-credit
  notifications. The notification always appears in the feed; its push
  follows the device's `Drops - Voted` push setting.

- Notifications are separated by spacing, and timestamps use secondary emphasis.
- Long profile names, wave names, rating categories, and fallback details wrap
  within the row. Keyboard focus visibly identifies profile and wave links and
  the `Show full drop` action.
- Drop-linked rows show inline drop context with reply/quote actions.
- Drop previews use the same solid dark card surface as My Stream and profile
  streams. Wave names appear below the author.
- Long drop previews can collapse and show `Show full drop`.
- Repeated `DROP_REACTED` notifications on one drop are grouped into one
  `New reactions` row with grouped avatars and reaction badges.
- Grouped reactions rows include batch follow action:
  `Follow All` or `Following All`.
- Header actions stay beside notification text when both remain readable and
  wrap below it when the available width is too narrow.
- Multi-actor reaction summaries keep their heading at the row edge while the
  batch action follows the same scan line as actor-notification actions.
- Priority alerts show `sent a priority alert 🚨` as:
  - header-only rows (no related drop), or
  - header plus first related drop preview.
- Standard wave-created rows say the creator made a wave the user can access
  and can include `Join wave` plus `Follow creator` controls.
- Direct-message wave-created rows say the creator started a DM with the user
  and expose `Open DM` instead of the wave join control.
- Subscription coverage rows show the severity, consecutive funded runway,
  funded-through or next-unfunded Meme context, an authoritative deadline when
  available, and an exact minimum top-up action when supplied.
- Coverage alerts are transition-based so routine balance recalculation does
  not repeatedly nag the user without a meaningful risk-state change.
- Unknown causes render a generic row (formatted cause/context) instead of
  failing feed render.

### Encrypted DMs

Encrypted-DM entries appear in both the desktop inbox and the full **All** feed.
Known senders use the usual avatar, clickable handle, level and applicable
badges. Older entries without sender details use a lock and **New encrypted
message**. A locally readable preview keeps a lock indicator; it is decrypted
on this device, never supplied as plaintext by the notification API.

Previewing requires the exact referenced message in this device's history.
Without encryption setup, the action is **Set up Encrypted DMs**. With setup but
without that local message, it is **Open encrypted chat**. A newly enrolled phone
cannot preview an earlier browser-only message until it has the required history;
older notifications without a message reference remain generic. The link can
show **Chat not found on this device** when the device never joined that chat.

These entries follow **Direct messages and wave activity** preferences and are
created independently of the phone-push cooldown. Missing historical entries are
not automatically backfilled. See [Encrypted messages](../encrypted-messages.md).

## Read, Paging, and Navigation

- Opening `/notifications` marks notifications read for the active authenticated
  profile.
- Rows still reported as unread show an `Unread` label and dot. A grouped
  reaction row is unread while any of its notifications is unread. The label
  disappears when refreshed notification data confirms they are read.
- When the active identity changes (for example after account/profile switch),
  the feed query does not reuse previous-profile rows as placeholder data.
- During switch-account handoff between already known connected accounts,
  notifications stay scoped to the stored active account until the new account
  settles, preventing transient rows from an interim provider account.
- Opening a grouped `New reactions` row drop marks that row's grouped
  notification IDs as read.
- Opening a drop context routes to the matching wave/DM thread with serial
  context.
- Opening a wave/DM thread marks notifications read for that wave only.
- After a successful wave/DM read request, notifications queries are
  invalidated so unread indicators can refresh for the active account without
  reopening `/notifications`.
- Older pages load from the top edge with `Loading older notifications...` and
  a top progress bar.
- `/notifications?reload=true` triggers one refetch/read pass, then removes the
  `reload` query parameter.

## Limits and Notes

- Notifications are unavailable while users are in profile-proxy mode.
- While the authenticated websocket is healthy, recipient-scoped invalidation
  events refresh the active notification feed and unread indicators without
  waiting for the previous 30-second poll. The event contains only the target
  profile ID; notification rows remain REST-authoritative.
- An open feed reloads only its newest page for these events and keeps the older
  pages you already scrolled through; if the newest page does not connect to the
  loaded rows, for example after many new notifications at once, every loaded
  page is reloaded.
- Connected secondary accounts subscribe with their own stored JWTs and refresh
  only when the backend acknowledges those profile subscriptions.
- REST polling remains as a 30-second active-profile / 15-second
  connected-account fallback while realtime coverage is disconnected or
  unconfirmed. Covered profiles use a five-minute REST reconciliation poll to
  recover from any missed event.
- `PRIORITY_ALERT` and `ALL_DROPS` rows stay under `All` (no dedicated filter).
- Cause filters only affect `/notifications` results.
- If auth expires, the page can trigger one re-auth request automatically after
  an unauthorized notifications error.

## Related Pages

- [Notifications Index](README.md)
- [Notifications Feed Browsing Flow](flow-notifications-feed-browsing.md)
- [Notifications Feed Troubleshooting](troubleshooting-notifications-feed.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [Wallet and Account Controls](../navigation/feature-wallet-account-controls.md)
- [Loading Status Indicators](../shared/feature-loading-status-indicators.md)
- [Wave Chat Scroll Behavior](../waves/chat/feature-scroll-behavior.md)
