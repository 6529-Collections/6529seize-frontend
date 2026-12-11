# Validator Badge

## Overview

The validator badge is a purple hexagon with a white check. It appears beside an
identity when one of the identity's wallets is a 6529 Network validator today.
Hover over it, tap it or move keyboard focus to it to see when the identity
first became a validator, for example `Validator since: November 13, 2026`.

The badge shows information only. Its tooltip is all it shows; it opens no
page or panel.

## Location in the Site

The badge belongs to the same author badge group as the artist badge, so it
appears wherever the artist badge can appear:

- Profile headers on `/{user}` routes that reuse the shared profile header.
- Wave and direct-message drop headers on `/waves/{waveId}` and
  `/messages/{waveId}`, and single-drop overlays opened with `drop={dropId}`.
- Desktop profile hover cards.
- Meme participation, leaderboard and winner rows, and wave decision
  leaderboard and winner rows.
- Encrypted message authors and encrypted-message notifications.
- The artist line on mint pages.

## Entry Points

- Find the badge in the author badge group: after the artist badge and before
  the profile-wave badge.
- On a profile page, the metadata row also shows `Validator since <date>` after
  `Profile enabled: <Month Year>`, separated by the same dot.

<!-- writing: allow banned: User Journey is a section the docs template in ops/skills/commit-docs-updater requires -->

## User Journey

1. Open a profile, a wave drop or another surface from the list above.
2. If the identity is a validator today, the hexagon badge appears in its
   badge group.
3. Hover over the badge, tap it, or press Tab until it has focus. The tooltip
   shows `Validator since: <date>`. Press Escape, move away or tap elsewhere to
   close it.
4. Open the identity's profile to see `Validator since <date>` in the header,
   on any device.

## Common Scenarios

- The date is the first UTC day on which any wallet consolidated into the
  identity was on the validator roster. It is printed as a UTC calendar day, so
  every viewer sees the same date whatever their time zone.
- A validator that pauses and returns keeps its first date.
- Screen readers announce the badge by the same text as the tooltip,
  `Validator since: <date>`. The badge is in the keyboard tab order so that
  keyboard users can open the tooltip. It is an image, not a button.
- The pointer can move from the badge onto the tooltip without closing it.

## Edge Cases

- An identity that is not a validator today shows no badge and no header line.
- An identity that stops validating keeps the badge until the 6529 Network
  removes its wallet from the roster, up to 7 days after the wallet's last
  vote.
- Anonymous competition authors show no badges, the validator badge included.
- The tooltip uses the browser's language for the date format, for example
  `13 November 2026` in British English. The words stay in English until they
  are translated.

## Failure and Recovery

- If the validator data cannot be read, identities show no validator badge and
  no header line. Other badges and drops load as usual.

## Limitations / Notes

- 6529 reads the validator roster from the 6529 Network once an hour. A new
  validator gets the badge once the network fixes the roster for its first day.
- For wallets that were already validating when 6529 started reading the
  roster, the date is the day the network authorized the wallet. The wallets
  authorized when the network started show 13 November 2026.

## Related Pages

- [Wave Drop Actions Index](README.md)
- [Wave Creator Badge](feature-wave-creator-badge.md)
- [Wave Drop Artist Preview Modal](feature-artist-preview-modal.md)
- [Profile Header Summary](../../profiles/navigation/feature-header-summary.md)
- [Docs Home](../../README.md)
