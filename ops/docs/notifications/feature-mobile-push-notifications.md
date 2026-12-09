# Mobile Push Notifications

Parent: [Notifications Index](README.md)

## Overview

In the native app, push notifications are device-scoped. Connected users can
choose which notification types arrive on this device, then tap a delivered
push to open the matching app route.

## Location in the Site

- App sidebar account footer: `Push Notifications` (connected account only).
- Native app push registration and push-tap handling.
- Settings API: `push-notifications/settings/{deviceId}`.
- Registration API: `push-notifications/register`.

## Entry Points

- Open the app sidebar, then select `Push Notifications`.
- Receive a push notification and tap it.
- Switch the connected profile while the app is active (push setup reruns for
  that profile).

## Feature Details

- Setup and registration:
  - Push setup runs only in Capacitor runtime and only while app state is
    active.
  - Existing push listeners are removed before each setup pass.
  - Setup requests push permission first; denied permission stops registration.
  - iOS registration waits briefly, then retries delegate-style failures
    automatically.
  - Successful registration sends stable `device_id`, platform, push token, and
    the connected `profile_id` when available.
  - Device ID is read from secure storage and reused when the stored value is
    present and non-empty.
  - If secure storage returns an empty value, the key is missing, or known
    keychain/keystore decrypt-style read errors occur, a new `device_id` is
    generated and persisted, then registration continues.
  - Concurrent setup calls share a single in-flight `device_id` resolution to
    avoid duplicate parallel secure-storage reads/writes.
  - Registration uses up to three attempts for transient failures (including
    `429`, `408`, `5xx`, and network-failure patterns).
  - Retry delay uses `Retry-After` headers or retry-hint text when available;
    otherwise delay uses bounded exponential backoff with jitter.
  - If registration completes for only some connected profiles, returning to
    the active app or reconnecting retries the registration pass. Successful
    profiles keep their registrations; old-target cleanup waits for all profiles.
    An expired saved session still requires reconnecting that profile.
  - Duplicate registration callbacks with the same
    (`device_id`, token, profile, login session) fingerprint are skipped when already
    completed in-session or already handled by an in-flight attempt.
- Settings modal:
  - On open, settings load for this device ID.
  - When iOS notifications are off, the sheet offers `Open Notification Settings`
    on supported builds and manual steps on older builds. The app checks permission
    again on return and retries push registration if the user enabled notifications.
  - On iOS at `staging.6529.io`, the sheet shows the App Store storefront country
    code or reports that the storefront is unavailable.
  - `404` settings response defaults all toggles to enabled.
  - Toggles include follows, mentions, REP/NIC updates, quoted/replied drops,
    votes/reactions/boosts, wave invites, and subscription coverage.
  - Footer states: `No Changes`, `Save Changes`, `Saving...`.
  - Successful save shows `Notification settings updated` and closes the modal.
  - Save failure shows `Failed to save notification settings` and keeps the
    modal open.
  - Load failure shows `Failed to load notification settings`; the modal can be
    closed and reopened to retry.
- Push tap routing:
  - Tap handling accepts only payloads that include
    `notification_id`, `redirect`, `target_profile_id`, and
    `target_profile_handle`.
  - Device-push redirect types are `profile`, `waves`, and `e2ee`.
  - `profile` redirects can include `subroute` (`rep`, `identity`, or
    `subscriptions`);
    unknown subroutes fall back to profile root.
  - `waves` redirects use `wave_id` with optional `drop_id`.
  - Before navigating, the app resolves the target profile to a currently
    connected account (by profile ID, role alias, or profile handle) and
    switches to the matched account/profile when needed.
  - Invalid payload shape, missing target profile metadata, target profiles not
    found in connected accounts, or profile-switch settlement failures all
    result in ignored taps (no navigation).
  - Missing usable redirect data does not navigate.
- Subscription coverage push:
  - Running-low and action-required transitions can send a push when the
    device's `Subscription Coverage` setting is enabled.
  - Early plan-a-top-up coverage remains available in the in-app notifications
    feed without sending the higher-interruption mobile push.
  - Tapping a coverage push opens the matching profile's Subscriptions tab
    after the normal connected-profile resolution.
- Delivered-notification cleanup on iOS and Android:
  - Reading notifications for one connected profile preserves another profile's
    delivered notifications, including when both profiles follow the same wave.
  - After feed, grouped, or wave reads, the app removes matching delivered entries
    only when their individual server records confirm they are read. New unread
    entries stay in the tray. Wave cleanup waits for the read request to succeed.
  - Navigation unread refreshes and returning to the active app can reconcile
    delivered entries for the active profile. Switching profiles cannot redirect
    an older cleanup operation to the new profile.
  - Missing or failed unread/read-state requests never mean zero. Entries with
    missing profile metadata, unknown older Android tags, or unavailable records
    are preserved; users can dismiss them manually.
- Badges:
  - iOS badge updates are asynchronous and server-driven across all profiles
    registered to the device. UserA=1 and UserB=1 changes from 2 to 1 after
    UserA reads, then to 0 after the final read. Single-profile 1 to 0 works too.
    The count respects push preferences and visibility filters, so it can differ
    from the unfiltered in-app feed total.
  - Reading from the website or desktop can update the phone's iOS badge when
    the correction push is delivered and badge permission is enabled.
  - Launching or returning to the iOS app requests a fresh backend badge update
    after all connected profiles finish push registration. It does not mark
    anything read and needs no native app update. The count still arrives by push.
  - Duplicate refresh requests in flight are combined. Failed requests preserve
    notification state; a later activation can retry. Refresh waits for current
    registration credentials and pending logout reconciliation.
  - Tray cleanup does not calculate or overwrite the iOS badge. Delivery delays,
    offline devices, or failed refreshes can leave the badge temporarily stale.
  - Android dots/counts depend on the launcher and remaining notifications;
    there is no guaranteed numeric unread badge.

### Encrypted-message pushes

Message pushes use title **New encrypted message** and body **Open 6529 Mobile
to view** in production or **Open 6529 Staging to view** on staging. They disclose
no sender, chat name or message text. Invitations say **You were added to an
encrypted chat**. Push throttling is separate from in-app notification creation.

An `e2ee` push opens `/messages/encrypted` for the target connected profile. The
app refreshes the encrypted chat list, where the recipient can choose a chat.
Without encryption setup the route offers setup. Enabling a new device does not transfer earlier
history from another device. See [Encrypted messages](../encrypted-messages.md).

### Signing out on a phone

- Signing out UserA removes UserA's push registration and identifiable delivered
  entries on this phone. UserB and other phones stay connected. If another wallet
  on this phone still connects the same profile, that profile keeps its push registration.
- `Sign out all` requests removal of every profile's push registration for this
  installation, including profiles missing from the phone's saved account list,
  and clears its delivered notifications. It does not sign out other devices.
  Notification preferences are retained for reconnecting profiles.
- iOS receives an asynchronous badge correction for the profiles still registered
  to this phone, including zero after the last profile leaves. Android keeps the
  remaining profiles' tray entries; launcher dot/count behavior varies.
- Offline logout stores cleanup securely before removing local credentials. The
  app retries on activation or reconnect and before registering a fresh login.
  Until the server accepts cleanup, pushes can still arrive. Keep the app available
  to reconnect; deleting app data can discard pending cleanup.

## Failure and Recovery

- If push permission is not granted, registration is skipped.
- If logout cannot save cleanup securely, local account credentials are retained
  so the action can be retried. A pending network cleanup has no separate status UI.
- A phone upgrade or restored backup uses a fresh push registration identity bound
  to the native device. The app carries profile notification preferences forward.
  The same profile can stay connected to multiple phones.
- Older cleanup requests keep their original credentials and revision numbers.
  A failure belonging to an old phone no longer blocks registration on the current
  phone. Failed logout for the current installation still blocks its registration.
- Migration removes old registrations only when they match this phone's current
  native push token. Other tokens and phones remain registered. Conflicting old
  records may still need support review, but cannot indefinitely prevent new-phone
  registration. A device ID alone never authorizes deleting all old profiles.
- If sign-out happened before the phone first registered for push and its saved
  session proof is missing or expired, connecting a fresh account session lets the
  app retry the pending cleanup. The fresh login stays connected. Registration
  resumes only after cleanup succeeds; unavailable or rejected proof keeps the
  original cleanup pending.
- An unreadable installation credential or unavailable native device identity
  stops setup without replacing credentials or discarding pending cleanup.
- If secure-storage read/write fails with an unrecoverable error, that setup
  pass stops before registration; the error is captured to Sentry and a later
  setup pass can retry.
- If registration hits transient failures (`429`, `408`, `5xx`, or network
  errors), it retries automatically up to three attempts in the same setup
  pass.
- If rate-limit responses continue after retries, that setup pass stops push
  registration without a blocking app-state change; a later setup pass can
  retry.
- If settings load/save fails, toast feedback is shown; reopen the modal and
  retry.
- If push payload target profile metadata does not resolve to a connected
  account, tap is ignored.
- If account/profile switching for a push target does not settle in time, tap
  is ignored.
- If redirect data is missing or unsupported, tapping the push does not
  navigate.
- Non-transient setup/registration errors are captured to Sentry; rate-limit
  outcomes are tracked as breadcrumbs. The rest of app usage stays available.

## Limitations / Notes

- Native-app behavior only; browser runtime does not run push registration.
- Background cross-device reads update iOS badges; selective tray cleanup runs
  when the app executes reconciliation for that profile. This does not promise
  immediate background tray synchronization on either platform.
- Device push tap redirects support `profile`, `waves`, and `e2ee` payload
  types.
- Push receive/tap issues do not surface a global blocking banner.
- Registration retries run in the background; there is no per-attempt retry
  status UI in the settings modal.

## Related Pages

- [Notifications Feed](feature-notifications-feed.md)
- [Notifications Feed Browsing Flow](flow-notifications-feed-browsing.md)
- [Notifications Feed Troubleshooting](troubleshooting-notifications-feed.md)
- [Navigation Sidebar](../navigation/feature-sidebar-navigation.md)
- [Wallet and Account Controls](../navigation/feature-wallet-account-controls.md)
- [Docs Home](../README.md)

Connected profiles are registered with their own saved authentication without switching the visible account. Old token-scoped cleanup starts only after all currently connected profiles register successfully. If a saved session has expired, reconnect that profile; its old delivery target is preserved in the meantime. During migration, old and new targets can briefly coexist.

After old-target cleanup succeeds, the app requests a fresh badge correction for the replacement installation. Push delivery and badge presentation still depend on the operating system.
