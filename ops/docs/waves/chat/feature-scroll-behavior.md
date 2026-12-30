# Wave Chat Scroll Behavior

## Overview

Wave chat keeps you on the newest drops while you stay at bottom.
If you scroll up, it keeps your place and stops forced jumps.
The message list fades gently at its top edge beneath the header.

When you scroll up in a Wave and open an author's profile from their name,
use Back to return to the same drop. Chat loads older messages again if needed.
If you opened the profile from the bottom of the chat, you return to the latest
messages.

On Apple mobile only, new drops from other people can stay pending until you
return to bottom. Your own outgoing drops remain in the chat while sending and
after they are saved, including text-only drops and drops with images.
An image drop keeps its place in the conversation when image processing finishes.

## Location in the Site

- `/waves/{waveId}`
- `/messages/{waveId}`
- Thread message list and floating bottom-right controls.

## Entry Points

- Open a wave or direct-message thread.
- Scroll up to read earlier drops.
- Reach the top of loaded history.
- Use the bottom control.

## User Journey

1. Open a wave or direct-message thread.
2. Public waves can show server-rendered post text in the chat layout while the interactive thread initializes. Text and drop links remain readable without JavaScript. This content stays until the thread has rendered, including through wallet/profile restoration; it does not switch to a discovery-card skeleton. Returning to a previously opened wave or reloading its chat keeps the preview until that chat is ready again. Threads without a public preview show their loading state.
3. If no drops exist, the thread shows `Start the conversation`.
4. While pinned at visual bottom, incoming drops keep the view at latest.
5. Scroll up to read history; the thread stops pinning and keeps your place.
6. At top of loaded history, older pages load when available and a thin top loading bar appears.
7. On Apple mobile while unpinned, newly arrived drops from other people stay
   pending. Sending your own drop does not reveal those pending incoming drops.
8. The bottom control behavior changes by state:
   - Pending drops: button reveals pending drops and returns to latest.
   - No pending drops: button returns to latest when you are away from bottom.
9. If unread control is also visible, unread and bottom controls render as a stacked pair.
10. Long drops start with a shortened preview. `Show more` keeps the visible
    text in place and reveals the rest below it, including at the latest drop.

## Common Scenarios

- On non-Apple clients, incoming drops render immediately instead of queuing.
- While reading history on any client, a bottom arrow control returns to latest.
- Pending and unread count labels cap at `99+` when shown as standalone controls.
- When unread and bottom controls are stacked, both render as icon controls.
- If the thread scroll container finishes mounting after the first render, the
  top-of-history trigger rebinds to that container automatically before older
  pages load.
- Temporary outgoing drops can trigger short auto-scroll when users are pinned.
- When older-page loading toggles on/off, scroll controls stay attached to the
  same thread container, so jump-to-latest/unread controls do not reset.
- Use `Show less` at the end of the expanded text to return to the preview.
- A long drop remembers whether it is expanded while virtual scrolling
  temporarily replaces the card with a same-height placeholder.

## Edge Cases

- Older-page loading requires both `hasNextPage` and at least 25 loaded drops.
- Bottom control hides when you are at latest and no pending drops exist.
- Other layout changes can shift pin detection briefly; pin state recalculates as container size changes.
- On Apple mobile, pending count starts from the newest visible serial when you leave bottom and clears after re-pin.
- Rapid pagination state flips can briefly toggle the top loading bar, but do
  not replace the active scroll container.

## Returning to an Open Tab

- Returning to a wave refreshes its latest messages together, while keeping the existing conversation and unsent draft.
- If you were at bottom, the thread follows the latest messages. If you were reading older drops, it keeps your place; use the bottom control to return to latest.
- After a long absence, missed history between the cached conversation and the latest page is marked by `Load more messages`. It loads a page when you approach that boundary, or when you select the button. You can read current messages without waiting for the entire missing history. The same boundary appears after a jump to an old message; see [Wave Chat Serial Jump Navigation](feature-serial-jump-navigation.md).
- If a missed-history request fails, use `Could not load messages. Try again`. Already loaded messages remain available.

## Failure and Recovery

- If a drop's thread fails to load, an error and `Try again` replace the empty
  conversation prompt. Already loaded replies remain visible during a failure.

- If loading older pages fails, already loaded drops stay visible; scroll up again or refresh.
- If pending/new-message controls appear out of sync, return to bottom and retry.
- If scroll state feels stale after unrelated major layout changes, refresh the thread.

## Limitations / Notes

- Pending queue/reveal behavior is Apple-mobile-only.
- Bottom controls are navigation aids, not a full unread-history UI.
- Unread divider ownership and dismiss behavior are documented in
  [Wave Chat Unread Divider and Jump Controls](feature-unread-divider-and-controls.md).
- Keyboard and app-shell spacing behavior is documented in
  [Mobile Keyboard and Bottom Navigation Layout](../../navigation/feature-android-keyboard-layout.md).

## Direct Post Links Without JavaScript

A public `/waves/{waveId}?drop={dropId}` or `?serialNo={number}` link includes
that selected post in the initial page HTML, even when it is older than the
latest ten posts. The preview includes the author, publication date in UTC,
plain-text content, images, and links to other attached media. A storm includes
up to ten parts; longer storms offer guidance to connect and read the rest.
Private, direct-message, moderated, inaccessible, and wrong-wave posts do not
produce a public post preview. An unavailable selection does not substitute
unrelated latest posts. Links without a post selection retain the recent feed.

Browser loading states, the signed-out connect-wallet gate, and the interactive
post overlay apply to these links as described in the User Journey section.
Supported `locale` query values format the publication day for that locale;
preview labels currently fall back to English where translations are missing.

## Related Pages

- [Wave Chat Index](README.md)
- [Wave Chat Serial Jump Navigation](feature-serial-jump-navigation.md)
- [Wave Chat Unread Divider and Jump Controls](feature-unread-divider-and-controls.md)
- [Wave Chat Typing Indicator](feature-typing-indicator.md)
- [Wave Chat Composer Availability](feature-chat-composer-availability.md)
- [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md)
- [Mobile Keyboard and Bottom Navigation Layout](../../navigation/feature-android-keyboard-layout.md)
