# Web Sidebar Navigation

Parent: [Navigation Index](README.md)

## Overview

On web layouts, route switching is sidebar-first.

- Desktop: fixed left rail with collapse/expand toggle.
- Refresh restores the saved desktop width before the first paint, so an
  expanded sidebar does not animate open or push the page after loading. Page
  content renders immediately; sidebar contents appear once their saved state
  is restored. Narrow-screen overlays keep their existing closed default.
- Narrow desktop web: collapsed icon rail that can open as an overlay panel.
- Touch small-screen web: header menu button opens the same sidebar as overlay.
- When the sidebar covers the page, use `Tab` and `Shift+Tab` to cycle through
  its controls. Press `Escape` to close it and return to the page.
- While a collapsed-rail submenu flyout is open, the drawer expand handle is
  hidden. It returns when the flyout closes.
- In collapsed rail mode, flyout submenus keep the same subsection labels and
  nested route grouping shown in the expanded rail.
- In collapsed rail mode, a mouse hover opens `NFTs` and `About` after a short
  intent delay; tap or click remains available for touch and pointer users.
- Compact submenu icons have a small, vertically centered right chevron, 4px
  beside the icon. Icon and chevron share the same muted colour and turn white
  together on hover. Direct links have no submenu chevron.
- Collapsed flyouts enter with a short opacity and horizontal-position reveal;
  reduced-motion preferences show them immediately without animation.
- The 40px 6529 logo links to `/`; there is no labeled `Home` product row.
  Hover adds a subtle glow and a slight scale-up; reduced motion disables scaling.
- A single-chevron toggle stays inside the sidebar’s right edge, vertically
  centered in both states (20px wide in both states).
  Hover anywhere in the sidebar or give the toggle itself keyboard focus to
  reveal it; focus on other sidebar controls does not keep it visible after the
  pointer leaves. Touch layouts keep it visible. Expand and collapse use the same footprint.
- Primary menu concepts are ordered `NFTs`, `Museum`, `Waves`, `DMs`,
  `Join 6529` (or `Validator` for members), `6529 AI`, and `About` so art
  destinations stay together while Waves and DMs remain adjacent.
- `NFTs` and `About` are expandable groups; `Museum`, `Waves`, `DMs`, the
  `Join 6529` / `Validator` slot and `6529 AI` are direct rows.
- The `Museum` row opens `/museum/network` in one click.
- The `Waves` sidebar row opens `/waves` in one click. `Discover Waves`
  remains a secondary Waves experience link and searchable destination.
- When the connected wallet can access Drop Forge, the sidebar adds a
  standalone `Drop Forge` row after `About`.
- `DMs` keeps a main-nav unread dot; connected users get a lower
  `Notifications` row with its own unread dot.
- Connected account avatar in the sidebar account area can show an unread dot
  when another connected account has unread notifications.
- In the collapsed rail, the connected account avatar gets a visible hover
  highlight; the account menu still opens by click or keyboard activation.

The slot between `DMs` and `About` shows `Join 6529`
link to `/join-6529` for signed-out visitors and wallets without a profile.
The slot uses the same styling and hover behavior as the other navigation rows.
If the profile lookup fails, the slot stays reserved; use the account area’s
`Profile unavailable. Retry` control to recover.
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

- Web routes rendered with `WebLayout` or `SmallScreenLayout` (non-app).
- Home entry: 6529 logo link to `/`.
- Primary rows/groups: `NFTs`, `Museum`, `Waves`, `DMs`, `Join 6529` (or `Validator` for members),
  `6529 AI`, `About`.
- Gated primary row: `Drop Forge`, after `About`, only when the connected
  wallet can access it.
- Three separate sections keep controls stable: scrollable primary navigation,
  desktop utilities, and the bottom account area.
- Desktop utilities appear in the order `Update` (when available), `Search`,
  and `Share` (on supported routes). In the collapsed rail, absent controls
  free up space for primary navigation.
- On short windows the collapsed rail tightens the spacing around the icons
  as needed. The primary navigation scrolls when the rows still exceed the
  available height. The account stays at the bottom, with connected-only
  `Notifications` directly above it.
- Newly appearing sidebar controls and labels fade in with a subtle scale over
  125ms, including gated Drop Forge and WatchTower. Account pictures and fallback
  icons use a simple fade. Reduced motion shows controls immediately.
- Local and staging environment badges are present in the initial page render;
  production shows no environment badge. Desktop badges are centered over the
  6529 logo without moving it or the navigation. Staging shows `STG`; local
  shows `LCL` above the current browser port, or just `LCL` when no port is
  present. Other non-production hosts keep their environment labels. The logo
  remains a single Home link with environment and host information available to
  assistive technology. Phone and tablet headers keep their inline badge beside
  the logo, including the single-line `LCL:port` label locally.
- The account control has the same footprint while loading, signed out, or
  showing a profile. Only the account placeholder shimmers; Search and Share
  do not wait for wallet initialization.
- Primary navigation scrolls independently when expanded groups or gated Drop
  Forge and WatchTower items exceed the available height. Very short windows
  also allow the sections to scroll so every control remains reachable.

## Entry Points

- Desktop and narrow desktop web: use sidebar chevron toggle.
- Touch small-screen web: use header menu button.
- Select direct rows or expand groups for nested routes.
- Open `Museum` directly from the primary sidebar row.
- Open `Waves` directly from the primary sidebar row.
- Open `Join 6529` as a newcomer, or `Validator` as a signed-in member, from
  the same primary sidebar slot.
- Open `Discover Waves` from the Profile Waves Feed header or search.
- Open `Drop Forge` from the standalone row after `About` when the current
  wallet can access `/drop-forge`.
- Open `Search` from the desktop sidebar row.
- Select the rocket below Share in the middle utility section to update. The
  expanded sidebar labels it `Update`; the collapsed sidebar shows the rocket
  with an `Update` tooltip.
- Open connected `Notifications` immediately above the account control.
- Open `Share` from the desktop sidebar on a supported route.
- Open `Profile` or `Connect Device` from the connected user menu.
- Press `⌘K` or `Ctrl+K` when desktop sidebar navigation is mounted.

## User Journey

1. Open a web route.
2. Switch primary sections with direct rows.
3. Use `Search`, `Share`, and optional `Update` in the utility section. The
   separate bottom section contains `Notifications` (when connected) directly
   above the account control.
4. Open `NFTs` or `About` for nested routes; use the `Museum`, `Waves`, and
   `Join 6529` / `Validator` rows for direct navigation.
5. In collapsed mode, hover a group row with a mouse or activate it by tap,
   click, or keyboard to open an anchored flyout submenu. The flyout preserves
   subsection labels such as `Network & Reputation`, `Safe Collecting`, or
   `Data & Developer Tools`.
6. Select a destination and watch active state update.
7. In overlay mode, sidebar closes after route change.

## Common Scenarios

- Open `NFTs` routes:
  `/the-memes`, `/6529-gradient`, `/nextgen`, `/meme-lab`, `/rememes`,
  `/stream`, `/nft-activity`, `/meme-calendar`.
- `NFTs > 6529 Stream` appears after `ReMemes` and before `NFT Activity` on
  every host. It opens `/stream`, the 6529 Stream auctions on the Sepolia test
  network. Where Stream is off, `/stream` shows a short notice that it is being
  rebuilt, with a link to the 6529-works repository.
  From Stream, open `/stream/developers/tools` to find **Approved works
  waiting for a sale**. Open a work to check the terms. Anyone can start
  the sale once the art is ready. If part of the art is missing on chain,
  the artist can finish storing it at `/stream/developers/tools/create`
  with the same file and details.
  If the page loses track of a sale start, stay on that page. Check the
  transaction on Etherscan and choose **Try again** to check the work
  without sending another start. Once confirmed, choose **Publish the
  work's details** to finish.
  If the sale starts but publishing fails, stay on the same page and choose
  **Continue**. This retries publication without starting the sale again.
  If an eligible image is too large for **On chain**, choose **On IPFS**
  or select a smaller image.
  If the IPFS pin request times out, choose **Try again** on the same page
  with the same file. This reuses the upload. Leaving the page or changing
  files can require a new upload.
- Open `Waves` routes:
  use the primary `Waves` row for `/waves`; use `Discover Waves` in the Waves
  panel header or search for `/discover`.
- Open `Museum`:
  use the primary `Museum` row for `/museum/network`.
- Open the membership row:
  newcomers use `Join 6529` for the onboarding guide at `/join-6529`;
  signed-in members with a profile use `Validator` for `/validator`.
- Open `About > 6529 Explained` for the hub at `/explained`: the first row of
  the `About` menu, above `Overview` and the groups. The entry is defined once
  (`components/navigation/explainedNavEntry.ts`) so it can move to the main
  menu without changing.
- Open `About > Network & Reputation` routes:
  `/network`, `/network/activity`, `/network/tdh`,
  `/network/proxy-tdh` (`Proxy TDH`),
  `/network/wave-score`, `/rep/categories`, `/network/health`,
  `/network/definitions`, `/network/levels`, `/network/health/network-tdh`,
  `/network/nerd`, `/network/tdh/historic-boosts`,
  `/network/tdh/consolidation` (`Wallet Consolidation`), and `/network/approvals`.
- Open `About > About 6529 > 6529 Apps` for the combined 6529 Mobile and 6529
  Desktop download page at `/about/6529-apps`.
- Open `Drop Forge` from its standalone row after `About` when the current
  wallet has landing access.
- Open `About` tool routes:
  delegation pages under `Safe Collecting`, `/meme-accounting`,
  `/meme-gas`, optional `/tools/subscriptions-report`, optional
  `/tools/app-wallets`, `/tools/api`, `/emma`, `/tools/block-finder`,
  `/tools/time-zones`, `/open-data`, `/open-data/6529bot`, `/open-data/network-metrics`,
  optional `/open-data/meme-subscriptions`, `/open-data/rememes`
  (`ReMemes Data`), `/open-data/team` (`Team Data`), and
  `/open-data/royalties`.
- Use collapsed-rail flyouts for grouped destinations:
  `NFTs` keeps collection and NFT activity links, and `About` keeps subsection
  labels such as `Network & Reputation`, `Safe Collecting`, and
  `Data & Developer Tools` instead of flattening every route into one list.
  `Museum`, `Waves`, and the `Join 6529` / `Validator` slot remain direct rows
  in collapsed mode.
- Open `About` and `6529 Capital` routes from grouped links.
- Click the connected `Notifications` bell in the bottom account section to
  open `/notifications`. On desktop, hover for a preview without navigating;
  with the bell focused, press Arrow Down to enter the preview. The preview
  opens after 100ms and closes 200ms after leaving both bell and preview,
  unless keyboard focus remains inside the preview.
- Open `Share` for copy, QR, X, Farcaster, and supported system-share actions
  using the exact current URL.
- Select the connected avatar, then `Profile` (handle route first, wallet
  fallback) or `Connect Device`.

## Edge Cases

- `DMs` unread dots stay in the main nav; `Notifications` unread dots stay
  on the lower connected-only row.
- `Discover Waves` is a secondary Waves panel/search link and routes to
  `/discover`.
- Connected user avatar unread dot reflects unread notifications on other
  connected accounts (not the active one).
- Active grouped routes auto-expand their section on route load/change.
- In collapsed mode, selecting the same group toggles flyout open/closed.
- Mouse hover uses a short intent delay before opening and a close grace period
  so crossing from the group icon into the flyout does not dismiss it.
- Only one collapsed flyout is open at a time. Moving from one group to another
  replaces the open flyout.
- Collapsed flyouts keep subsection headers as labels; only the nested rows
  inside each subsection navigate.
- Flyouts close after the mouse leaves both the trigger and flyout, on outside
  click, with `Escape`, or when the rail exits collapsed mode. Keyboard opening
  moves focus into the links, and `Escape` restores focus to the group trigger.
- The collapsed-row tooltip stays hidden while its flyout is open.
- Flyouts reposition on sidebar scroll and window resize.
- `Notifications` appears when an account address is restored; a live wallet
  connection is not required.
- When a new version is available, desktop browsers show `Update` below `Share`
  in the middle utility section, or directly below `Search` on routes without
  Share, instead of a separate toast. Selecting it keeps the current route
  and shows a static rocket, `Updating to the latest version`, and three
  animated dots while the page reloads. Reduced-motion preferences keep the
  dots still. The rocket is prepared when an update becomes available and
  loaded eagerly during the reload. The screen clears together after the
  rocket and app shell are ready, or after 30 seconds if startup does not
  finish. An image-loading failure does not block the update.
- Mobile browsers retain the full update toast and use the same updating screen
  when it is tapped. This includes tablets using desktop browsing or a paired
  pointer. The native app keeps its
  [docked rocket](feature-mobile-bottom-navigation.md).
- `Drop Forge` appears as a standalone row after `About` only when the
  connected wallet can access the `/drop-forge` landing route.
- Connected user row opens the account menu immediately on a single activate.
- The web account dropdown stays horizontally anchored to the connected user
  row when the centered desktop layout adds wide-screen margins.
- The desktop-web sidebar `Share` row is hidden in Capacitor/native and
  mobile-device web contexts. Supported mobile pages expose Share from the
  header instead. The route rules are documented in
  [Page Sharing and Device Connection](feature-share-modal.md).
- `App Wallets` appears inside `About > Safe Collecting` only when
  app-wallet support is enabled.
- The iOS app omits `NFTs > Collect`, the About Minting and Subscription Minting
  entries, `Subscriptions Report`, and `Meme Subscriptions Data`. The two
  read-only reports remain available through their direct links.

## Failure and Recovery

- While identity data loads, account area shows placeholders.
- If profile handle is missing, `Profile` falls back to the wallet address.
- If overlay looks stuck, close with backdrop, `Escape`, or route change.
- If submenu state looks stale, toggle the group or rail again.
- If `Drop Forge` is missing, verify the connected wallet can access the landing
  route and wait for permission checks to finish.
- If the sidebar `Share` row looks missing, check the runtime and route-support
  list. Mobile web and the native app place page sharing in the header, while
  unsupported routes intentionally omit it.
- Opening the target wave/DM thread should clear that wave's unread state and
  refresh unread indicators after read sync. If indicators still look stale,
  open `/notifications` for the target account and retry after refresh.
- If a row is missing, verify auth/device/country/app-wallet gating.

## Limitations / Notes

- Search is modal-only; there is no `/search` route.
- Desktop web exposes `Search` as a sidebar row; touch small-screen web keeps
  search in the header instead of the overlay menu.
- Desktop-web sidebar search supports both `⌘K` and `Ctrl+K`.
- Sidebar rows change with auth, device context, country gate, and runtime
  feature gates.
- Native app primary switching is owned by
  [Mobile Bottom Navigation](feature-mobile-bottom-navigation.md).

## Related Pages

- [Navigation Index](README.md)
- [App Sidebar Menu](feature-app-sidebar-menu.md)
- [Navigation Entry and Switching Flow](flow-navigation-entry-and-switching.md)
- [Navigation and Shell Controls Troubleshooting](troubleshooting-navigation-and-shell-controls.md)
- [Header Search Modal](feature-header-search-modal.md)
- [Page Sharing and Device Connection](feature-share-modal.md)
- [6529 Apps Page](feature-6529-apps-page.md)
- [Wallet and Account Controls](feature-wallet-account-controls.md)
- [Network Index](../network/README.md)

## Private bookmarks

The account menu places **Bookmarks** below **Profile** and above **My artwork
documentation** when the owner has accessible saved messages. See
[Private Bookmarks](../waves/chat/feature-private-bookmarks.md).
