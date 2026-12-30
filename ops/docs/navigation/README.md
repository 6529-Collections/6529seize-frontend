# Navigation

Navigation docs explain how users switch routes and use shell controls on web
and mobile app layouts.

## Overview

- Web shell navigation: desktop left rail plus overlay behavior on small-screen
  or narrow web viewports.
- App shell navigation: header controls, bottom tabs, and app sidebar menu.
- Shared controls: search modal, context-aware back, wallet/account actions,
  and internal links.
- Mobile-specific behavior: pull-to-refresh, keyboard-aware bottom-nav
  visibility, and `/open-mobile` app handoff.

## Route Coverage

- Web/sidebar primary section switching: `NFTs` (`/the-memes`), `Museum`
  (`/museum/network`), `Waves` (`/waves`), `DMs` (`/messages`), `Join 6529`
  (`/join-6529`), and `About` (`/about`), plus gated `Drop Forge`
  (`/drop-forge`) when the connected wallet can access it. Home remains
  available through the 6529 logo link to `/`.
- App bottom section switching: `/discover`, `/waves`, `/messages`, `/`,
  `/network`, `/the-memes`, and `/notifications`.
- Secondary jumps: `Discover Waves` (`/discover`), `/network/*`,
  `/nft-activity`, `/meme-calendar`,
  collection routes, tools routes, and about routes including `6529 Apps`
  (`/about/6529-apps`) grouped under `About 6529`,
  `Collections & Minting`, `Network & Reputation`, `Safe Collecting`,
  `Data & Developer Tools`, and `Legal`.

## Features

### Route Switching Surfaces

- [Web Sidebar Navigation](feature-sidebar-navigation.md): web route switching
  from the desktop rail and overlay sidebar modes on narrow web layouts.
- [Mobile Bottom Navigation](feature-mobile-bottom-navigation.md): app primary
  tabs for `Discovery`, `Waves`, `Messages`, `Home`, `Network`,
  `Collections`, and `Notifications`.
- [App Sidebar Menu](feature-app-sidebar-menu.md): app drawer with sidebar
  primary concepts, a connected profile-avatar shortcut, gated `Drop Forge`
  access when available, a direct `Museum` row below `NFTs`, grouped secondary
  links under `NFTs`, `Waves`, and `About`, and footer account actions.

### Shared Shell Controls

- [App Header Context](feature-app-header-context.md): app-header title
  precedence, left-control switching, and contextual action-row behavior.
- [Header Search Modal](feature-header-search-modal.md): modal search for pages,
  profiles, NFTs, waves, and in-wave messages.
- [Back Button Behavior](feature-back-button.md): create-route, wave/drop, and
  history-aware back behavior.
- [Wallet and Account Controls](feature-wallet-account-controls.md):
  connect, disconnect, share, and proxy/account actions.
- [Page Sharing and Device Connection](feature-share-modal.md): page sharing
  across desktop web, mobile web, and the native app, plus authenticated device
  connection.
- [Internal Link Navigation](feature-internal-link-navigation.md): internal
  route links, hash anchors, and drop-content link behavior.
- [Join 6529 Journey](feature-join-6529-journey.md): state-aware setup and
  acquisition guide at `/join-6529`.
- [6529 Apps Page](feature-6529-apps-page.md): official 6529 Mobile and 6529
  Desktop downloads at `/about/6529-apps`.

### Mobile-Specific Behavior

- [Mobile Pull-to-Refresh Behavior](feature-mobile-pull-to-refresh.md):
  app-shell header swipe refresh at top-of-page with in-place data/state refresh.
- [Mobile Keyboard and Bottom Navigation Layout](feature-android-keyboard-layout.md):
  keyboard-driven bottom-nav visibility and spacing adjustments.
- [Mobile App Landing Page](feature-mobile-app-landing.md): `/open-mobile`
  deep-link handoff with store fallback and return-to-web action.

## Flows

- [Navigation Entry and Switching Flow](flow-navigation-entry-and-switching.md)
  covers route changes, [display language](flow-navigation-entry-and-switching.md#choose-a-display-language)
  and [skipping navigation with a keyboard](flow-navigation-entry-and-switching.md#skip-navigation-with-a-keyboard).

## Troubleshooting

- [Navigation and Shell Controls Troubleshooting](troubleshooting-navigation-and-shell-controls.md)

## Stubs

- None.

## Related Areas

- [Docs Home](../README.md)
- [Profiles Index](../profiles/README.md)
- [Profile Navigation Flow](../profiles/navigation/flow-navigation.md)
- [Profile Troubleshooting](../profiles/troubleshooting/troubleshooting-routes-and-tabs.md)
- [Waves Index](../waves/README.md)
- [Notifications Index](../notifications/README.md)
- [Shared Index](../shared/README.md)
