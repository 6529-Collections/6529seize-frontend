# Home Header and Mission Block

## Overview

The top of `/` shows the home headline and state-aware context before discovery
sections:

- Brand label and headline
- Compact newcomer actions for logged-out visitors
- A network-health shortcut on home layouts
- A mission block below the latest-drop slot

## Location in the Site

- Route: `/`
- Health shortcut route: `/network/health`
- Health shortcut visibility:
  - Desktop/tablet: fixed heart icon near the top-right of home content
  - Mobile/app small-screen layouts: heart icon in the header actions when the current route is `/`

## Entry Points

- Open `/` directly.
- Use app Home navigation to return to `/`.

## User Journey

1. Open `/`.
2. The Montserrat hero shows a small `6529` label, the headline
   `A peer-to-peer protocol for network organizations`, and the subtitle
   `Decentralized, permissionless, and global. Anyone can fund, build, and coordinate network-scaled organizations or public goods.`
   The hero is a single left-aligned typography block without artwork or
   illustration. The headline scales with the available width and moves
   `peer-to-peer` to the next line whole instead of splitting it at a hyphen.
   The subtitle has a readable line length. No space is reserved for hero images.
3. Logged-out visitors see two actions beneath the subtitle, in this order:
   - `Connect wallet`, the primary action, opens the existing wallet connection flow.
   - `Start here`, the secondary action, opens `/join-6529`.
   - Mobile uses two equal-width buttons with 48px touch targets; larger layouts
     keep the actions together beneath the copy.
4. A heart shortcut is visible on `/`:
   - Larger layouts: fixed near the top-right of the hero area
   - Mobile/app small-screen layouts: in the top header actions
   - Accessible name: `Open network health dashboard`
   - Tooltip/title: `Network health`
5. The latest-drop slot follows the hero for every visitor and resolves
   independently.
6. Logged-out visitors see `How to start` after the latest-drop slot, with the
   introduction “Four steps into 6529.” The steps appear in this order:
   - `Connect wallet`: “Your wallet is your sign-in.” Opens the same wallet flow
     as the hero button.
   - `Create profile`: “Add a name, avatar, and bio.” Opens
     `/join-6529#join-step-profile` to continue the existing onboarding flow.
   - `Join a Wave`: “Chat, post, and vote.” Opens `/waves`.
   - `Collect or create`: “Hold Meme Cards to earn voting weight, or submit your
     own art.” The heading is plain text. Within the unchanged sentence,
     `Hold Meme Cards` links to `/the-memes` and `submit your own art` links to
     `/about/apply`, which explains eligibility and the nomination path for new
     artists. There are no separate buttons below the description.
   - The first three step headings are actions, with an arrow beside each title.
     The community link keeps its `Browse Waves` hover title.
   - `Read the full guide` opens `/join-6529`.
   - Desktop shows four numbered columns. Mobile shows a vertical timeline.
   - The collection/submission description is omitted during server rendering
     and in the iOS app. Those
     visitors see a browsing/community description without the two inline links.
7. The mission block shows `6529 is a network society` beside the Bitcoin and
   Ethereum sentence, with `human coordination itself,` emphasized. On mobile
   the paragraph follows the heading. The long-term goal appears beneath it
   in a quiet outlined label. The hero already contains the public-goods
   definition, so it is not repeated here.
8. Selecting the heart icon opens `/network/health`.

## Common Scenarios

- Desktop/tablet: health shortcut is visible near the top-right.
- Mobile/app small-screen: health shortcut is visible in the header action row.
- Logged-out or unauthenticated: the compact newcomer actions appear before
  the activity sections; How to start follows the latest-drop slot.
- Authenticated: the same typography-only hero remains visible; the newcomer
  actions and How to start are not shown. The latest-drop slot follows the
  hero with the same spacing as for logged-out visitors.
- Latest-drop data unavailable: mission block still renders below the slot.

## Edge Cases

- The desktop homepage health shortcut stays still, with a subtle colour change
  on hover and a visible keyboard-focus ring.
- Reduced-motion settings make button colour changes immediate.
- The newcomer actions and steps are in the page from the first paint, before
  wallet state resolves. A browser that holds a stored sign-in keeps them
  hidden while that sign-in is checked, so members never see them. If the
  sign-in has expired, they appear once the check finishes.
- The newcomer actions and steps stay in place while a visitor connects a
  wallet.
- If a wallet is present but authentication is not valid, the newcomer
  actions remain available so the visitor can continue through onboarding.
- The mission block has no interactive controls or outbound links.

## Failure and Recovery

- If the health shortcut is missing, verify:
  - You are on `/`
  - You are checking the correct placement for your layout (hero area on larger layouts, header action row on small/mobile layouts)
- If the shortcut is still unavailable, open `/network/health` directly.
- If copy appears stale, refresh `/` and retry.
- If `Connect wallet` cannot open the wallet chooser, the page shows an error
  and the action remains available to retry.

## Limitations / Notes

- Home activity remains public; the visitor actions provide onboarding entry
  points rather than gating the dashboard content.
- Core interactive actions for home continue in sections below (`Latest Drop`,
  `Coming up` and Waves).

## Related Pages

- [Home Index](README.md)
- [Home Landing and Section Navigation Flow](flow-home-landing-and-section-navigation.md)
- [Home Latest Drop and Coming Up](feature-home-latest-drop-and-coming-up.md)
- [Home Waves Discovery](feature-home-discovery-grids.md)
- [Home Route and Section Visibility Troubleshooting](troubleshooting-home-route-and-section-visibility.md)
- [Network Health Dashboard](../network/feature-health-dashboard.md)
- [Docs Home](../README.md)

## Localization

The hero, `How to start` section and mission statement, including link
labels, use your browser preference where translations exist. Missing text
falls back to US English.
