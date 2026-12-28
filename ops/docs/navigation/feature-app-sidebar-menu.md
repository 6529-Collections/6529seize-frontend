# App Sidebar Menu

## Overview

In app layout, the top-left menu/avatar button opens a left drawer for
primary navigation concepts, grouped secondary routes, and account actions.
Use [Language](flow-navigation-entry-and-switching.md#choose-a-display-language)
above the account controls to change the display language.
Connected account surfaces in this drawer can show unread notification
indicators (dot/count badges) to help account switching.
The standalone `Museum` row appears immediately after `NFTs`, keeping the
art destinations together while leaving `Waves` adjacent to `DMs`.
When the connected wallet can access Drop Forge, the drawer lists it as a
standalone row after `About`.

The slot between `DMs` and `About` shows `Join 6529`
link to `/join-6529` for signed-out visitors and wallets without a profile.
Signed-in members with a profile see `Validator`, linking to `/validator`, in
that same slot. While wallet or profile restoration is unresolved, the slot
reserves its space without showing either action. The same rule applies to the
collapsed and expanded web sidebar, mobile web menu, native app drawer, and
page search. Public navigation never adds a Validator link.

After that slot, `6529 AI` links to `/ai`, 6529 AI's download page, for
everyone, signed in or not. It sits beside the validator because both are
6529 software that people run on their own computers, and it is public
because the `/ai` pages are. It uses the same styling as the other rows, is
active on every `/ai` page, and is under `Pages` in page search.

Where the build has the Transactions page, `Transactions` follows `6529 AI`
and links to `/transactions`. It is active on every `/transactions` page.

## Location in the Site

- App routes rendered with `AppLayout`, when header left control is menu/avatar
  (not `Back`).
- Primary rows/groups: `NFTs`, `Museum`, `Waves`, `DMs`, `Join 6529` (or `Validator` for members),
  `6529 AI`, and `About`.
- Gated primary row: `Drop Forge`, after `About`, only when the connected
  wallet can access it.
- Drawer header: connected profile avatar shortcut to
  `/{normalized-handle}` with `/{walletAddress}` fallback.
- Footer actions: `Scan QR Code` (Capacitor + scanner support), then either
  `Connect` (disconnected) or connected actions (`Push Notifications`,
  `Disconnect Wallet`, optional `Switch to {nextChain}`,
  `Disconnect & Logout`).

## Entry Points

- Open an app-layout route where the top-left control is menu/avatar.
- Tap the menu/avatar button once to open the drawer. With multiple connected
  profiles, double-tap within 400 ms to switch to the next profile.
- Choose a direct row, the connected avatar shortcut, or a grouped route.
- Close with close button, backdrop tap, right-to-left swipe, or route
  selection.

## User Journey

1. Open the menu/avatar button from the app header.
2. Drawer opens from the left over the current route.
3. Header shows:
   - connected: profile card (profile-avatar shortcut, handle/wallet label,
     level, stats, and unread count badge when present)
   - disconnected: `6529` logo linking to `/`
4. Drawer body shows direct rows plus grouped sections:
   - `NFTs`
   - `Museum`
   - `Waves`
   - `DMs`
   - `Join 6529` for newcomers, or `Validator` for signed-in members
   - `6529 AI`
   - `About`
5. Tap the connected profile avatar to open your own profile route
   (`/{normalized-handle}` with `/{walletAddress}` fallback), tap `Museum` for
   `/museum/network`, tap `DMs` for `/messages`, or use the membership row:
   `Join 6529` opens `/join-6529` for newcomers; `Validator` opens `/validator`
   for signed-in members with a profile. Use `Drop Forge` when present, or expand
   grouped sections for nested routes. About opens to group headings first,
   then each group expands to its links.
6. Drawer closes and route navigation runs.
7. Use footer actions for QR scan, connect/session actions, push settings, and
   optional chain switching.

## Common Scenarios

- Open `NFTs`:
  `/the-memes`, `/6529-gradient`, `/nextgen`, `/meme-lab`, `/rememes`,
  `/stream`, `/nft-activity`, `/meme-calendar`.
- `NFTs > 6529 Stream` appears after `ReMemes` on every host. It opens
  `/stream`, the 6529 Stream auctions on the Sepolia test network. Where
  Stream is off, `/stream` shows a short notice that it is being rebuilt.
- Open `Waves`:
  `/waves` and `Discover Waves` at `/discover`.
- Open `Museum`:
  `/museum/network`.
- Open the membership row:
  `Join 6529` opens `/join-6529` for newcomers; `Validator` opens `/validator`
  for signed-in members with a profile.
- Open `About > Network & Reputation`:
  `/network`, `/network/activity`, `/network/tdh`,
  `/network/proxy-tdh` (`Proxy TDH`),
  `/network/wave-score`, `/rep/categories`, `/network/health`,
  `/network/definitions`, `/network/levels`, `/network/health/network-tdh`,
  `/network/nerd`, `/network/tdh/historic-boosts`,
  `/network/tdh/consolidation` (`Wallet Consolidation`), and `/network/approvals`.
- Open `Drop Forge`:
  use the standalone row after `About` when the current wallet can access the
  landing route.
- About groups these pages under `Safe Collecting`; `Primary Address`
  is last, after `App Wallets` when supported. `GDRC` is the last item in
  `Collections & Minting`.
- Open About tool routes:
  `/safe-collecting`, `/safe-collecting/tap-guide`,
  `/safe-collecting/faq`, `/safe-collecting/consolidation-use-cases`,
  `/safe-collecting/wallet-checker`, `/tools/subscriptions-report`,
  `/meme-accounting`, `/meme-gas`, `/tools/api`, `/emma`,
  `/tools/block-finder`, `/tools/time-zones` (`World Time Zones`),
  `/open-data`, `/open-data/rememes` (`ReMemes Data`),
  and `/open-data/team` (`Team Data`).
- Open about routes:
  `/about/the-memes`, `/about/subscriptions`, `/about/meme-lab`,
  `/about/gradients`, `/about/gdrc1`,
  `/about/primary-address`, `/about/faq`, `/about/apply`, `/about/contact-us`,
  `/about/data-decentralization`, `/about/ens`, `/about/license`.
- Open connected profile shortcut:
  tap the drawer-header avatar; it resolves `/{normalized-handle}` first, then
  `/{walletAddress}` fallback.
- Use `Scan QR Code` for `https://6529.io/*` links and `mobile6529://` deep
  links (`navigate/*` and `share-connection` scopes).
- Open `Push Notifications`, review per-device toggles, then save changes.
- Tap `Disconnect & Logout` (or `Logout` when the wallet is disconnected).
  The drawer closes automatically. If encrypted messages are saved on this
  device, the sign-out dialog lets you keep or remove them, or cancel.
- Review `Network: {currentChain}` and use `Switch to {nextChain}` when the
  current wallet exposes more than one supported chain.
- Use unread count badges in connected account avatars to pick the account with
  pending notification activity.

## Edge Cases

- Menu/avatar is replaced by `Back` on create routes, active-wave contexts, and
  profile routes with valid in-app history.
- Connected profile shortcut is avatar-only; handle/wallet text and level badge
  do not navigate.
- Profile access stays in account/header surfaces, not the product menu rows.
- `Discover Waves` stays available inside `Waves` even while disconnected.
- `Drop Forge` appears as a standalone row after `About` only when the
  connected wallet can access the landing route.
- Profile avatar shortcut is unavailable when disconnected because the header
  shows the `6529` home link instead.
- `NFTs`, `Waves`, and `About` are collapsible; `Museum` is a direct row. About
  group headers are nested disclosure controls, not links.
- `App Wallets` appears inside `About > Safe Collecting` only when
  app-wallet support is available.
- `Scan QR Code` appears only when running in Capacitor with scanner support.
- `Push Notifications` appears only when connected and opens an in-app modal.
- Network switch controls appear only when the wallet is connected and more
  than one supported chain is available.
- Connected profile/account unread badges are capped at `99+`.
- Invalid or unsupported QR content shows `Invalid QR code`.
- Push settings save is disabled until at least one toggle changes.

## Failure and Recovery

- If drawer state looks stuck, close with backdrop/icon/swipe and reopen.
- If route change does not apply, reopen the drawer and select the route again.
- Selecting another connected profile closes the drawer after the switch. If
  the switch fails, the drawer remains open and shows error feedback.
- Selecting the account `+` closes the drawer before the wallet connection
  flow appears; while that flow is open, the control is disabled with busy
  feedback. If the flow cannot open, the drawer remains open and shows error
  feedback.
- If profile access is missing, connect wallet first or use the header avatar
  once a connected profile is available.
- If `Drop Forge` is missing, verify the connected wallet can access the
  landing route and wait for permission checks to finish.
- If QR scan fails or shows `Invalid QR code`, rescan, update app build if
  needed, or navigate manually.
- If chain switching is missing, verify the wallet is connected and that more
  than one supported chain is configured for the current session.
- If push settings fail to load/save, close and reopen `Push Notifications`, then
  retry save.
- Opening the target wave/DM thread should clear that wave's unread state and
  refresh unread badges after read sync. If badges still look stale, switch to
  the target account and open `/notifications`, then reopen the drawer.

## Limitations / Notes

- App-sidebar behavior is app-layout only.
- `Museum` is available from the app drawer rather than as a bottom-navigation
  tab; profile/account actions stay in account surfaces.
- Search stays in the header search control, not in this drawer.
- Session/proxy details are owned by
  [Wallet and Account Controls](feature-wallet-account-controls.md).
- Web shell route groups are owned by
  [Web Sidebar Navigation](feature-sidebar-navigation.md).

## Related Pages

- [Navigation Index](README.md)
- [App Header Context](feature-app-header-context.md)
- [Mobile Bottom Navigation](feature-mobile-bottom-navigation.md)
- [Wallet and Account Controls](feature-wallet-account-controls.md)
- [Navigation Entry and Switching Flow](flow-navigation-entry-and-switching.md)
- [Navigation and Shell Controls Troubleshooting](troubleshooting-navigation-and-shell-controls.md)

## Private bookmarks

The signed-in account actions include **Bookmarks** when the owner has accessible
saved messages. It opens `/bookmarks`. See [Private Bookmarks](../waves/chat/feature-private-bookmarks.md).
