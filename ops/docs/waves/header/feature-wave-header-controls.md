# Wave header controls

Use the header to join a Wave, search its messages or open **About** without
leaving the conversation. The **Joined** button in **About** lets you leave.
The **Joined** count opens the member list.

## Open Wave details

On a computer or tablet, select **Show right sidebar**, then **About**.
If the sidebar is already open, select [**About**](../sidebars/feature-right-sidebar-tabs.md)
directly. On a phone, tap the Wave name or picture, or open **More wave
actions** and choose **Wave details**.

- To see who joined, select the **Joined** count. On a phone this opens
  **Members**. On a computer it opens the follower list. Select **Back** or
  the count again to return to **About**.
- To read the description, use the information button. Press **Escape**,
  click outside the description or select the information button again to
  close it.
- To share a Wave, use the share or copy button in **About**. On a phone,
  you can also share from **More wave actions**. Direct messages have no
  Wave sharing button.
- To return to the conversation on a phone, tap **Back**, swipe right,
  press **Escape** or use the device’s back action. The conversation keeps
  your place. A short swipe leaves **About** open. Swipe vertically to
  scroll. If you are editing, **Back** returns to **About** first.

The `Joined` count and follower list include followers who can currently access
the wave. Followers who lose access are hidden and return if they qualify again;
their subscription is preserved. Subwave followers must also retain access to
the parent wave. Losing posting or voting permission alone does not hide a
follower who can still read the wave. The count shows a dash while loading or
when unavailable. It updates when the follower list loads and after joining
or leaving the wave.

The official Announcements Wave uses a blue megaphone in the Wave list,
header and **About**, even if it has a saved picture. Other Waves can show
[a picture or a collage](../../shared/feature-wave-avatar-fallbacks.md).

## Join or leave a Wave

Select **Join** in the conversation header. If you are signed out, connect
your wallet, then select **Join** again with the profile you want to use.
You can also join from **About** with your own profile.

After you join, the header briefly shows **Joined**. If you used the
keyboard, the confirmation stays until you move focus. Your screen reader
announces the name of the Wave you joined.

**Join** disappears from the conversation header once you belong to the
Wave. The header also hides it in direct messages, when you use a proxy
or while the connected wallet’s profile is loading.

To leave, select **Joined** in **About**. The Wave disappears from your
**Joined** list and stays open so you can keep reading. Select **Join** to
return. Each subwave has its own membership. Joining a subwave leaves the
parent’s membership unchanged. The parent stays in your list while you
belong to one of its subwaves.

If you cancel the session check or the request fails, your membership stays
as it was. Wait for the button to become available before trying again.

## Change notifications or pin a Wave

Use your own profile to open the bell menu in **About**. Before joining,
you can **Mute** or **Unmute**. After joining, choose **All messages**,
**Mentions and @all** or **Mentions only**.

A slash across the bell means the Wave is muted. Your saved level stays
checked. Select **Unmute** to change it. If the request fails, your previous
[notification settings](../sidebars/feature-wave-notification-controls.md)
stay in effect.

Select the pin in **About** to add or remove the Wave from your
[**Pinned** list](../sidebars/feature-pinned-wave-controls.md).
You can pin 100 ordinary Waves. At the limit, unpin another Wave first.
Subwaves and official Waves have no pin button in **About**. If a request
fails, try the same button again.

## Check the score or give REP

**About** shows **Score**, **Quality**, **Hot** and **Wave REP** when
available. Select the underlined **Score** to see its breakdown and
**Learn more**. On a computer or tablet, you can also open the score
beside the Wave name with the mouse or keyboard. On a phone the score
appears below the picture. Open **About** for the breakdown.

If you are signed in with your own profile and someone else created the
Wave, select **Add REP** or **Edit REP** in **About**. On a computer or
tablet you can also use the button in the conversation header. Direct
messages have no Wave score or REP controls.

## Find search, display and submission controls

On a computer or tablet, use the search button in the header. Open
**More wave actions** to change the time display or
[switch between chat and gallery](feature-chat-gallery-toggle.md) where
available. A temporary time setting shows the time zone and an undo control.

The center column can shrink when you open a sidebar. Below 768 pixels
wide, submission buttons can show icons while **Join** and **Add REP** or
**Edit REP** keep their labels. Below 640 pixels, the
[description preview](feature-wave-description-preview-popover.md)
disappears. You can still open **About** to read it. In a subwave, the
parent link and the subwave name open separately.

On a phone, open **More wave actions** to search messages, share the Wave,
check submission options or change the display. The Wave name can take two
lines. Find the site menu and global search on the Waves list.

- **Show times in UTC for now** has a checkmark when active. Select it
  again to restore your saved setting.
- Where **Boosted drops** is available, choose **Expanded**, **Compact**
  or **Hidden**. Your choice applies on that device.
- If you can create a subwave, choose **New subwave**. To create a curation,
  use **+ Curation** at the end of the Wave tabs. To create a decision, go
  to **Decisions** and select **+ Decision** beside the filters.

A lock on a submission action means you cannot submit. Hover over the lock,
focus it with the keyboard or select it to read the reason. For Main Stage
nominations, select **How to Submit**. On a phone, choose the action in
**More wave actions** and close the instructions with **X**.

## Public peer chat

Peer chat is a separate public text conversation in
[6529 Suggestion Box](https://6529.io/waves/1853ebd4-d620-42b8-b091-854afd37ed8d).
Use a browser window at least 768 pixels wide or a compatible 6529 Desktop
build. The iOS and Android apps and narrower browser windows hide peer chat.

1. If you are signed out, wait for **Sign in for P2P** in the header and
   sign in with your own profile. If you use a proxy, switch back to your
   own profile.
2. Once signed in, open **P2P**. **Verification pending** means the app
   is checking access. No wallet approval is needed for this check.
3. If **Join on this device** appears, select it. Review any approval
   request in your wallet. Wait for **Connected** before sending.

Your device signs each message. Other participants can see your wallet
address and keep copies. Leaving or moderating the main Wave chat cannot
recall those copies. Each message can contain up to 2,048 bytes of UTF-8
text. Some characters take more than one byte.

Each profile can join on one web device and one compatible Desktop device.
The test has room for 128 devices. Permission lasts up to 24 hours and ends
when the test closes. Closing the panel disconnects you. Select **Leave**
to withdraw this device from peer chat. Your **Joined** list stays the same.

### If verification or delivery stops

- P2P disconnects when the chat goes into the background. When you return,
  select **Check again** to verify access. Wait for **Connected** before
  sending.
- If the panel shows **Disconnected**, select **Check again** when
  available. If the app asks you to sign in again, do that before reopening
  **P2P**. If you see **Join on this device**, review the terms before
  joining again.
- If the panel says this device’s previous P2P connection is no longer
  active, you can clear the old permission with **Leave**. Wait for
  confirmation, then select **Check again**. Select **Join on this device**
  if it appears and you want to rejoin.
- If the app cannot verify access with your sign-in, close the panel.
  On the web, follow the steps below to sign in again with your own profile.
- If the verification time doesn’t match your device’s clock, check your
  date and time settings, then select **Check again**.
- If delivery is uncertain, check the chat before sending again. The app
  does not resend automatically. The relay keeps recent messages temporarily.
  A connection or membership change can clear the history.

### Sign in again on the web

**Check again** checks your current sign-in without asking you to sign a
message. **Disconnect Wallet** can leave you signed in to 6529, even after
you reconnect the wallet.

1. Open your account menu. If you see **Upgrade Authentication**, select
   it and follow the prompts to confirm your own wallet.
2. If that option is missing, use a browser profile where you are signed
   out of 6529 and can use your wallet. In **6529 Suggestion Box**, select
   **Sign in for P2P** and connect the wallet for your own profile.
3. If **Sign in to 6529** appears, select **Sign message**. Check the site
   and wallet address in your wallet before signing.
4. Reopen **P2P**. Joining a device is a separate step. If you already
   joined on another web device, use that device or leave there first.

Save unsent drafts before using [**Logout**](../../navigation/feature-wallet-account-controls.md).
It removes local drafts. If this browser offers to remove encrypted
messages, review that choice before you continue.

## Rename a Wave or change its picture

Sign in with your own profile as the author or an administrator. Direct
messages have no editing pencils. If the Wave has moved to the 6529 Network,
the network also checks your permission to sign a name change.

In **About**, select the name or its pencil to open **Rename wave**.
**Save** becomes available when the name changes. Saving returns you to
**About**. The decision titles and rules stay the same. To
[change the picture](feature-wave-picture-edit.md), select the pencil on
the picture.

On a touchscreen the pencils are visible. With a mouse or keyboard, hover
over the name or picture or move focus to it. **Back** discards unsaved
changes. On a tablet, **Close** dismisses the whole panel. If a change
fails, check that you are still signed in and try again in the editor.

## Open the author’s options

If you created the Wave, use your own profile and select **⋮** in **About**
for profile Wave actions and **Delete** when available. On a phone, **Back**
returns from **Wave options** to **About**. Tap it again to return to the
conversation.

Select **Delete** and confirm to delete the Wave. Canceling or closing the
confirmation leaves the Wave in place. After deletion, the app returns to
the Waves list, or to Messages for a direct message.
