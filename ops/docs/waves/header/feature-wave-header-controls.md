# Wave Header Controls

## Overview

Wave header controls let users manage the active wave from `About` without
leaving the thread. Waves the viewer has not joined also show a `Join` call to
action in the conversation header.

Users can:

- Add or edit Wave REP when eligible
- Share or copy a non-DM wave link
- Join from the conversation header when not yet a member
- Follow or unfollow (`Join` / `Joined`) from `About`
- Choose a notification level, mute, or unmute from the bell menu
- Open wave description from the info button
- Open Members from the `Joined` count on phones; desktop keeps its follower view
- Pin or unpin the wave
- Open the wave name link
- Rename the wave and update the picture (when edit-eligible on non-DM waves)
- Open author options such as profile-wave actions and `Delete`

## Location in the Site

- Right-sidebar `About` tab on:
  - `/waves/{waveId}`
  - `/messages/{waveId}`
- Mobile `About` view for an active wave.

The official Announcements wave uses the same blue outlined megaphone tile in
the wave list, active thread header, right-sidebar `About`, and mobile `About`.
These surfaces show the tile even when Announcements has a saved wave picture.

In non-DM `About` headers, available Score, Quality, Hot, and Wave REP statistics
use up to two compact columns, with labels and values aligned across each row.
The underlined Score label opens score details.

## Entry Points

1. Open an active wave, select the `Show right sidebar` icon in the desktop/tablet
   header or `Wave details` in `More wave actions` on phones, then select `About`.
2. Use the top-right control row (`Join` / `Joined`, notification controls).
3. Use header controls near the wave title, avatar, and metadata.
4. Open the owner options menu (`⋮`) when available.

On phones, select the wave name to open `About` as a full-screen
view sliding in from the right. Use the top-left Back chevron, swipe right,
press Escape, or use the device's Back action to return to the thread with its
selected section and scroll position preserved. Vertical gestures scroll the
information content. A short or cancelled horizontal swipe keeps the view open.
The header shows `About` and the wave name. It has no Close control or drag
handle. Back inside an editor returns to its parent information view.

## Private peer chat in Desktop test builds

On a Desktop test build with this wave enabled, sign in as yourself. Open
`More wave actions` and choose `Open private peer chat (test)`. The test
chat is separate from the wave. Its messages never become wave posts or
submissions. Use test data only.

Start all devices with the same relay hosting setting. When hosting is on,
packages and welcome codes include private network addresses and public
device pins. Share them only with people you trust.

1. Choose one founder and one or two guests. Each guest selects
   `Join as guest` and sends the code under `Your package` to the founder
   over a separate channel.
2. The founder selects `Start as founder`, pastes each package and selects
   `Create conversation`. Send the `Welcome code` to each guest along with
   their guest number and the total number of devices.
3. Each guest pastes the code and selects `Open invitation`. Everyone
   compares the full fingerprint, roles and device count over a separate
   trusted channel before selecting `Confirm pairing`. Stop if any details
   differ.

With hosting on, Desktop adds the other devices as relay contacts after
confirmation. This device runs a relay for them while the test session is
active. If hosting is off or unavailable, open `Device and relay contacts`,
share your public pin with a trusted operator, paste up to five contact
cards and select `Save contacts`. Use relays on the same device or a
reachable private IPv4 network. Public addresses, hostnames and IPv6
addresses are unavailable.

With contacts saved, Desktop checks for new messages and retries queued
messages while the chat is open and visible. Select `Sync now` to check
immediately. If Desktop cannot confirm a send, select `Refresh` and check
the history before trying again.

Joining or leaving the wave does not change which paired devices can
read the test chat. Relays can observe connection details and timing
even though the devices encrypt messages.

This action is unavailable on 6529.io, in ordinary Desktop builds, in proxy
sessions and in [direct messages and group chats](../../encrypted-messages.md).

## Conversation Header

At desktop and tablet widths (768px and above), the conversation header groups
its avatar, parent-wave link, name, and a short one-line description preview into a compact
identity block. The small shield and number beside the name show Wave Score
when available. Hover, click, or use the keyboard to open its details card and
`Learn more` link. No score space is left for waves without a score or for DMs.

When the description preview is hidden, a subwave's parent link and name form
a compact stack centred beside the avatar. The parent link and the wave name
remain separate actions. The loading header reserves the same title lines so
the name stays in place when the wave finishes loading.

When the center column becomes narrow, including when a sidebar is open, the
name and score stay together on one line. The description teaser remains visible
until the center header is narrower than 640px; below that width, the name and
score are centered beside the avatar. Select the wave name to read the full
description in `About`. The action row
stays on one line: `Join` and Add/Edit REP keep their labels, while submission
actions use compact icons. `More wave actions` stays visible on desktop and tablet,
with the eligible gallery/chat action and the existing time-display choices inside.
An active temporary time override keeps its zone indicator and undo control
visible beside the main actions. Columns of 640–767px keep the description teaser
with compact submission icons; wider columns restore the submission labels.

On phones, the conversation has one top bar with Back, the wave avatar and
available score tucked beneath the avatar, the wave name, `Join` when available, and
`More wave actions`. The wave name uses up to two lines, with an ellipsis only
when it exceeds the second line. Tapping the avatar or name opens details. The
header score has no phone popover; tap Score in details statistics for its
breakdown and Learn more. The site menu and global search are on the Waves list.
`More wave actions` stays open while the channel finishes loading its details.
The sheet groups actions with thin dividers:

1. Wave details, Search messages, and the existing sharing action.
2. The available submission or `How to Submit` control, `Show times in UTC for now`,
   and other existing view controls. The UTC action shows a checkmark when UTC is active;
   selecting it again restores the saved time setting.
3. `New subwave`, for eligible administrators.

Creation keeps its existing permission checks and save flows. `+ Curation` at the
end of the phone wave tab row opens the Create curation sheet directly for eligible
administrators. New curation and New decision are not in More wave actions.
New subwave is not repeated in the subwave bar. New decision stays in the Decisions
view beside its filter chips as `+ Decision`. Both create actions use the shared
text-action style at 13px on phones and align to the same right edge. Direct
messages keep their own header and do not show Wave Score.

On desktop and tablets the top-right controls start with `Join` when the viewer has not joined the
wave, then Add REP for eligible viewers, followed by the
create/submit action when available, search, `More wave actions`,
and the right-sidebar toggle. Gallery/chat eligibility and the original action
icons are preserved inside More. Add REP is also available in the right sidebar's
`About` section, alongside the full trust information and sharing. Existing
contributors see `Edit REP`.
On compact web, REP stays in `About` and sharing remains in `More wave actions`.
The desktop and tablet Add/Edit REP control has a subtle border and transparent
surface, keeping it quieter than the white `Join` action.
Add/Edit REP and the About panel's share or copy button use matching compact
proportions, with larger touch areas around their visible surfaces.
The More, message search, and right-sidebar controls use
the same hover-label styling as Profile Waves Feed.

Unavailable submission actions show a lock icon at every width. Hover, focus,
or select the lock to read the full restriction reason. The Memes `How to Submit`
helper keeps its label when space allows and opens nomination guidance. On
phones, choose `How to Submit` in `More wave actions`. The actions sheet closes
before a bottom sheet opens with an X close control. Both Main Stage nomination
guidance and other submission restrictions use this pattern, retaining their
eligibility details and actions.
On desktop and tablets, the Main Stage submit/help control sits before message
search. A narrow center column uses a compact lock with the original
accessible name. Other restricted controls keep their bordered surfaces.
Add/Edit REP sits beside `Join` when both controls are shown.

On supported phone wave channels, `More wave actions` also contains the
`Boosted drops` display options: `Expanded`, `Compact`, and `Hidden`. The app
and mobile web use the same device-local preference and mark the selected mode.

### Join Call to Action

- `Join` is a white primary button with a plus icon. It is the first top-right
  control on desktop, tablet, and compact web, and it leads the native app
  header's right-hand actions.
- Selecting `Join` checks the session, joins the wave, and shows a short
  `Joined` confirmation in the same place. Screen readers hear
  `You joined {wave}.` The confirmation then returns the header to its member
  controls. If you joined with the keyboard, focus stays on the confirmation
  until you move it.
- Joined waves do not show the header button. Leave, notification, and mute
  controls stay in `About`, where `Joined` leaves the wave.
- Signed-out visitors see `Join`; it opens the wallet connect flow. After
  signing in, select `Join` again so the wave is joined with the profile you
  chose.
- The header button is not shown for direct messages, proxy sessions, or a
  connected wallet whose profile has not loaded.
- Subwaves have their own `Join`; joining a subwave does not join its parent.
- The header and `About` buttons use the same join request and update the
  wave list immediately, including the `Joined` collection.
- Leaving removes the open wave from `Joined` while keeping its content open.
  A parent remains if you still belong to one of its subwaves. Failed requests
  keep the joined row; joining again restores a wave you left.

### Public peer chat

Open [6529 Suggestion Box](https://6529.io/waves/1853ebd4-d620-42b8-b091-854afd37ed8d).
Use a browser window at least 768 pixels wide or a compatible 6529 Desktop
build. The iOS and Android apps and narrower browser windows hide peer chat.

If you are signed out, wait for **Sign in for P2P** in the Wave header,
then sign in with your own profile. If you already use your own profile,
look for **P2P**. If you use a proxy, switch back to your own profile first.

Open **P2P**, select **Join on this device**, and approve the wallet request.
Each profile can join on one web device and one compatible Desktop device.
A device grant lasts up to 24 hours. It does not change your Joined list.
The public test has room for 128 devices. Its closing time applies even if
your device grant lasts longer.

- **Verification pending** means the app is checking access. If it shows
  **Disconnected**, select **Check again** when available. If the app asks
  you to sign in again, do that before reopening peer chat.
- P2P disconnects when the chat goes into the background. When you return,
  select **Check again** to verify access. Wait for **Connected** before
  sending.
- If the panel says this device’s previous P2P connection is no longer
  active, you can clear the old permission with **Leave**. Wait for
  confirmation, then select **Check again**. Select **Join on this device**
  if it appears and you want to rejoin.
- Wait for **Connected** before sending. Each message is public, and your
  device signs it. Other participants can see your wallet address.
- Send text only, up to 2,048 UTF-8 bytes per message. Some characters use
  more than one byte.
- The relay holds recent messages temporarily. A connection or membership
  change can clear history. If delivery is uncertain, check the chat before
  sending again. The app does not resend messages automatically.
- Closing the panel disconnects you. Select **Leave** to withdraw this
  device from peer chat. If your session ends, check whether you need to join
  again.
  Leaving and moderating the main Wave chat cannot recall copies that peers
  have already received.

## Permission Rules

- Anyone viewing the header can open description and followers, and share a non-DM wave.
- Add/Edit REP requires a connected non-author, non-proxy profile. DMs do not offer REP.
- `About` `Join` / `Joined`, notification settings, and pin require a connected
  non-proxy profile.
- The conversation-header `Join` follows the rules in Join Call to Action:
  signed-out visitors can use it to start signing in.
- Rename and picture edit require a non-DM wave plus `canEditWave` eligibility:
  author or admin-eligible, connected, and non-proxy.
- Owner options menu is only shown when the connected handle matches the wave
  author.

## User Journey

1. Open a wave you have not joined and select `Join` in the conversation
   header, or open `About` in an active wave.
2. In `About`, select `Join` to follow (or `Joined` to unfollow).
3. Open the bell menu to choose `All messages`, `Mentions and @all`, or
   `Mentions only` after joining.
4. Use `Mute` / `Unmute` in the same menu before or after joining.
5. Use the info button to open the wave description panel.
6. Close description with outside click, `Escape`, or the info button.
7. Select `Joined` count to toggle between about content and followers.
8. Use `Back` in followers to return to `About`.
9. Use pin to keep the wave in pinned lists (up to 20 total).
10. In the desktop right sidebar, edit-eligible users can select the wave name
    or the hover pencil in `About` to open `Rename wave`. Other viewers see a
    plain heading. In the mobile information sheet or tablet overlay, the
    rename editor opens inside the same panel.
11. Renaming the wave leaves decision titles and rules unchanged.
    If edit-eligible on a non-DM wave, select the name or its pencil in About to
    rename; use the picture pencil to update the image. `Rename wave` keeps its
    name field and Save action in the same information view. `Back` returns to
    `About` and discards an unsaved name. `Save` returns to `About` after the
    name is saved. Picture editing also uses the same panel. `Back` discards a
    selected image and returns to About; uploading and saving retain the existing
    image validation and update flow. Tablet overlays also offer `Close` to
    dismiss the whole panel.
12. If author, open `⋮` for profile-wave actions and `Delete`. In the mobile
    sheet or tablet overlay, `Wave options` opens inside the same panel. The
    phone view stays full-screen. Use `Back` to return to `About`, then `Back`
    again to return to the thread. Tablet overlays also offer `Close` to dismiss
    the whole panel.
13. For `Delete`, confirm in modal. Success redirects to `/waves`.

## Common Scenarios

- Follow a wave, then tune notification mode.
- Open followers, then use `Back` or `Joined` again to return to `About`.
- Pin active waves for faster return.
- Rename a wave without leaving the thread (`Save` stays disabled until the name changes).
- On phones, rename and picture editing stay in the full-screen information
  view. Back or a rightward swipe returns to `About`.
- Standalone mobile Wave REP editors use Close or a downward header swipe to
  dismiss; their desktop dialogs also offer Cancel.
- On direct-message waves, the name link stays available but rename/picture
  pencils stay hidden.
- Open the canonical wave route from the header name link.
- Delete an author-owned wave from the same panel.

## Edge Cases

- Signed-out users and proxy sessions do not get `About` follow, notification,
  pin, edit, or owner controls. Signed-out visitors still see the header `Join`,
  which starts signing in instead of joining.
- Leaving from `About` brings the header `Join` back.
- Before joining, the bell menu offers only Mute/Unmute.
- When muted, the bell becomes a bell-slash in the same place. Joined waves keep
  their saved level checked but disabled, with `Unmute` available.
- Direct-message waves never show rename or picture-edit pencils, even when the
  connected user would otherwise pass `canEditWave`.
- Pin attempts beyond 20 are blocked and show an error toast.
- Controls show loading states and disable repeat clicks while requests are running.
- Pencil edit controls are visible on touch-only layouts and become visible on
  hover or keyboard focus when using a mouse or keyboard.

## Failure and Recovery

- If signature auth is canceled, follow, rename, picture update, and delete do not apply.
- If follow/unfollow fails, the prior follow state remains and an error toast is shown.
- If notification mode toggle fails, the prior notification mode remains.
- If mute/unmute fails, the prior mute state remains and an error toast is shown.
- If pin/unpin fails, keep the current pin state and retry from the same button.
- If rename or picture update fails, keep the modal open, fix auth/session issues,
  and retry.
- If delete modal is canceled or closed, nothing is deleted. When opened from
  the information sheet, cancellation returns to `Wave options`.

## Limitations / Notes

- Detailed notification and mute behavior is owned by
  [Wave Notification Controls and Mute Behavior](../sidebars/feature-wave-notification-controls.md).
- Active thread-header title/subtitle preview + popover behavior is owned by
  [Wave Description Preview Popover](feature-wave-description-preview-popover.md).
- Detailed pin limits and cross-surface pin behavior is owned by
  [Pinned Wave Controls](../sidebars/feature-pinned-wave-controls.md).
- Direct-message route behavior is owned by
  [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md).
- Shared avatar picture/collage fallback rules are owned by
  [Wave Avatar Fallbacks](../../shared/feature-wave-avatar-fallbacks.md).
- Wave header controls vary by role and active session state.

## Related Pages

- [Wave Header Index](README.md)
- [Wave Description Preview Popover](feature-wave-description-preview-popover.md)
- [Update Wave Picture](feature-wave-picture-edit.md)
- [Chat and Gallery View Toggle](feature-chat-gallery-toggle.md)
- [Wave Avatar Fallbacks](../../shared/feature-wave-avatar-fallbacks.md)
- [Wave Notification Controls and Mute Behavior](../sidebars/feature-wave-notification-controls.md)
- [Pinned Wave Controls](../sidebars/feature-pinned-wave-controls.md)
- [Wave Right Sidebar Tabs](../sidebars/feature-right-sidebar-tabs.md)
- [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md)
- [Docs Home](../../README.md)
