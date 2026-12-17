# Profile Privacy and Notification Preferences

## Overview

Authenticated profiles use Preferences to control who may start new
direct-message conversations, which in-app notifications are created, blocked
profiles, and submitted report history.

## Location in the Site

Preferences is a dedicated page at `/preferences` with six tabs:
**Notifications**, **Messages** (`/preferences?tab=messages`), **Blocked
Profiles**, **Reports**, **Devices & security** (`/preferences?tab=security`;
the older `?tab=devices` still opens it), and **Time Zone**
(`/preferences?tab=time-zone`). Desktop uses the underlined tab row; narrow
layouts use a two-column grid without horizontal scrolling.

**Time Zone** chooses whether times show in local time, UTC or another zone. It
is saved on the device and works signed out; see
[Display Time Zone](../waves/header/feature-display-time-zone.md).

## Entry Points

Users can open Preferences from the app sidebar, the desktop profile menu, or
the **Preferences** action in their own profile header. The gear beside
**Messages** in the sidebar and **Choose who can message you** in an encrypted
message menu open the **Messages** tab. The profile-header
action sits in the far-right owner area on desktop. Touch-first and phone
layouts place an icon-only action beside **Edit profile**; smaller
fine-pointer layouts place the labeled action beside the identity.

Only the profile-header entry carries profile-return context. It shows **Back
to profile** on desktop and the standard app-header back arrow in the native
app. Sidebar, desktop profile-menu, and direct entries omit that return
control.

The profile-header action is hidden while an active profile proxy is in use.

## User Journey

1. Open your own profile and select **Preferences**.
2. Choose **Notifications**, **Messages**, **Blocked Profiles**, **Reports**,
   **Devices & security**, or **Time Zone**.
3. Review or change the available settings for the active profile. Select
   **Save** in **Notifications** or **Messages** to apply that tab’s edits.
4. When Preferences was opened from the profile header, return to the active
   profile with **Back to profile** on desktop or the standard back arrow in
   the mobile app header.

## Common Scenarios

### Direct Messages

Preferences are profile-scoped. When a wallet is authenticated but does not
yet have a profile, `/preferences` offers **Create profile** instead of asking
the user to connect again. The preference controls become available after the
profile is created.

`Who can start a direct message with me?` offers:

- `Everyone`
- `People I follow`
- `People who meet my criteria`
- `Nobody`

In the **Messages** tab, choose **People who meet my criteria** and open
**Set criteria** or **Edit criteria**. The editor uses the same criteria as
Wave access. You can set a level, TDH, REP (overall or in one category), NIC,
NFT ownership, or specific included and excluded profiles. It opens with
your saved criteria when available. Select **Done** to return to the form,
then **Save** to apply the changes.

**People I follow can always message me** is on by default and also admits
profiles you follow who fall outside your criteria. If saved criteria become
unavailable, only people you follow can start a conversation until you save
new criteria.

Profiles you block can never start a new conversation with you, whichever
option you choose, including people you follow.

The policy is checked for new conversations and when someone adds you to an
encrypted group. Participants can continue messaging in chats they already
share. Every recipient must allow the creator of a new group conversation.
If a recipient refuses admission, the creator sees that recipient's notice, such as "@alice only accepts new direct messages from people
they follow". A group is named in that notice only when it is public, and a
block is shown as the generic "doesn't accept new direct messages" notice.

### Notifications

Profiles can choose `All` or `Essential only`:

- `All` creates essential notices and notifications from enabled optional
  categories.
- `Essential only` keeps critical security, account-access, and account notices
  enabled while pausing optional notification creation. Direct messages still
  arrive; only their alerts are paused.

Optional categories cover direct messages and wave activity; mentions, replies,
and quotes; reactions, votes, and boosts; new followers; REP and NIC updates;
and subscription coverage.

When `Essential only` is selected, the optional category controls collapse out
of view. Their values are preserved and restored when the profile switches back
to `All`.

Encrypted DMs use the existing **Direct messages and wave activity** category,
without an additional setting. In-app encrypted notifications have no 60-second
cooldown; content-free phone pushes have their own throttle.

Device-level push settings remain separate. Push delivery can only happen after
an in-app notification is created, so a notification suppressed by these
profile preferences cannot trigger a push.

### Devices & security

The tab exists while signed posts or encrypted DMs are enabled, and shows an
amber dot while encrypted backup is off. It starts with the **Encrypted
backup** card, then **Devices**: this browser pinned, **Other devices**,
**Earlier setups of this browser** with **Clean up…**, and **Revoked or
expired in the last 30 days**, collapsed. Each device appears once with its
permissions as chips (signed posts, encrypted DMs), when it was set up, one
**Last active** time (the later use of either permission; **Active now** for
this browser) and the date it expires. Signing and encrypted DMs name a browser
the same way (for example "Brave on Windows"). Each active device shows
**Rename** and **Revoke** when available. **Rename** updates the name across
your devices. **Revoke** names the device and explains what stops before
you confirm. On this device it opens **Revoke this browser?**, which names it as the browser in use, says
that only messages included in your last backup can be restored, and offers
**Set up backup first** when backup is off. Proxies see a note instead. See
[Encrypted messages](../encrypted-messages.md#devices).

The setup action names whichever permissions this device is missing and opens
the shared consent dialog before a wallet request. It is omitted when both are
on. See [Signed Posts](../waves/drop-actions/feature-signed-messages.md) and
[Encrypted messages](../encrypted-messages.md#renewal-and-revocation).

### Blocks and Reports

**Blocked Profiles** manages personal blocks. **Reports** tracks reports
submitted by the current profile and their public outcomes without exposing
internal moderation or AI detail.

## Edge Cases

- An authenticated wallet without a profile sees **Create profile** before
  profile-scoped controls become available.
- Preference controls remain tied to the active profile when multiple accounts
  are connected.
- Existing direct-message conversations remain available after the admission
  policy changes.
- If the saved criteria group is deleted or hidden, new conversations fall back
  to **People I follow**. To replace the criteria, open **Edit criteria**, set
  the rules, select **Done**, then select **Save**.

## Failure and Recovery

If Preferences opens without profile-scoped controls, confirm that the intended
profile is active and authenticated. Create the profile first when prompted,
then reopen Preferences.

The return control appears only when Preferences was opened from the active
profile and always targets that profile. Direct, sidebar, and desktop
profile-menu entries omit it and rely on the standard shell navigation.

## Limitations / Notes

Profiles without stored preferences use `Everyone`, `All`, and all optional
categories enabled. **People I follow can always message me** defaults to on. This preserves existing behavior when the backend is
deployed before the frontend.

## Related Pages

- [Notifications](README.md)
- [Mobile Push Notifications](feature-mobile-push-notifications.md)
- [Direct Message Creation](../waves/create/feature-direct-message-creation.md)
- [Signed Messages](../waves/drop-actions/feature-signed-messages.md)
