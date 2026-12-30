# Wave Link Share and Copy

## Overview

Wave details expose an action that either shares or copies the active wave
link, depending on device capabilities.

Users can:

- Share a wave link through native share sheets when available.
- Copy the wave link when share is unavailable or fails.
- See temporary success feedback (`Link shared` or `Link copied`).

## Location in the Site

- App header when an active wave is open on:
  - `/waves/{waveId}`
  - `/messages/{waveId}`
- Web on the same routes:
  - Right-sidebar `About`, beside Add/Edit REP when eligible
  - `More wave actions` in compact thread headers below 768px

## Availability Rules

- The action is shown only when there is an active non-DM wave.
- Direct-message waves do not show this action.
- Initial mode is:
  - `share` when native share is supported (`navigator.share` on web or
    Capacitor share in native app)
  - `copy` when native share is unavailable

## Entry Points

1. Open a non-DM wave thread.
2. On desktop/tablet web, select the `Show right sidebar` icon, then `About`, and use the labeled
   share/copy button beside the REP action. Sharing is available even when
   signed out or acting as a proxy.
3. On compact web, open `More wave actions` for sharing. In the native app
   header, the action appears directly when it is the only overflow action;
   otherwise it appears inside the overflow menu with the arrow-style share icon.

## User Journey

1. Open `/waves/{waveId}` or `/messages/{waveId}` for a non-DM wave.
2. Use the wave-link action button:
   - `Share wave` in share mode
   - `Copy wave link` in copy mode
3. On share success, the control shows `Link shared` briefly, then resets.
4. On copy success, the control shows `Link copied` briefly, then resets.
5. If share fails with a non-cancel error, the UI falls back to copy for the
   current wave URL.
6. After navigating to a different wave URL, mode and feedback are recomputed
   for that new wave.

## Edge Cases

- Share-cancel (`AbortError`) does not trigger copy fallback.
- If share is unsupported, the action starts in copy mode.
- This control does not change tabs, route, or sidebar open/closed state.
- The native app's global `Share page` header button is hidden while a wave is
  active, so the header does not duplicate this wave-specific share/copy
  action.

## Failure and Recovery

- If share fails, retrying uses copy mode for the same wave URL.
- If expected share mode is missing, verify:
  - route has an active non-DM wave
  - platform/browser supports native share
- If feedback text appears stale, wait for the short timeout or switch waves.
- A 6529 Desktop build that bundles an older copy of the site copies a wave
  link that starts with `http://localhost`. Replace `http://localhost` and the
  port number after it with `https://6529.io` before you send the link.

## Limitations / Notes

- Feedback labels are temporary UI state and reset automatically.
- Native app and 6529 Desktop share/copy use canonical `BASE_ENDPOINT` URLs.
  6529 Desktop loads its pages from `http://localhost`, an address that opens
  only on the same computer.
- Web share/copy uses the current web origin for generated wave URLs.

## Related Pages

- [Wave Header Index](README.md)
- [Wave Header Controls](feature-wave-header-controls.md)
- [Chat and Gallery View Toggle](feature-chat-gallery-toggle.md)
- [Wave Content Tabs](../chat/feature-content-tabs.md)
- [Wave Troubleshooting](../troubleshooting-wave-navigation-and-posting.md)
- [Docs Home](../../README.md)
