# Validator Badge

## Overview

The validator badge is a purple hexagon with a white check. It appears beside an
identity when one of the identity's wallets is a 6529 Network validator today.
Hover over it, tap it or move keyboard focus to it to see the earliest validator
record 6529 has for that identity, for example
`Validator on record since November 13, 2026`.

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
- On a profile page, the metadata row also shows
  `Validator on record since <date>`. It follows `On 6529.io since` and
  `On the chain since` when those dates are available.

<!-- writing: allow banned: User Journey is a section the docs template in ops/skills/commit-docs-updater requires -->

## User Journey

1. Open a profile, a wave drop or another surface from the list above.
2. If the identity is a validator today, the hexagon badge appears in its
   badge group.
3. Hover over the badge, tap it, or press Tab until it has focus. The tooltip
   shows `Validator on record since <date>`. Press Escape, move away or tap
   elsewhere to close it.
4. Open the identity's profile to see `Validator on record since <date>` in the
   header on any device.

## Common Scenarios

- The date is the earliest validator record 6529 has for the identity or
  its linked wallets. Everyone sees the same UTC day.
- A key can be registered before the first vote. If the validator replaced a
  key before 6529 began tracking it, the date can also be later than the
  first vote.
- A validator that pauses and returns keeps its first date.
- Screen readers announce the badge by the same text as the tooltip,
  `Validator on record since <date>`. The badge is in the keyboard tab
  order so keyboard users can open the tooltip.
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

## Related Pages

- [Wave Drop Actions Index](README.md)
- [Wave Creator Badge](feature-wave-creator-badge.md)
- [Wave Drop Artist Preview Modal](feature-artist-preview-modal.md)
- [Profile Header Summary](../../profiles/navigation/feature-header-summary.md)
- [Docs Home](../../README.md)
