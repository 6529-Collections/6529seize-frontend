# API Tool

API Tool docs cover direct `/tools` and `/tools/*` utility routes, plus the
private `/tools/6529bot/admin` operator page.

## Overview

- `/tools`: direct secondary landing page for grouped tool navigation.
- `/tools/api`: the API docs site, with guides to the public 6529 API,
  including wallet sign-in at `/tools/api/authentication`, and an endpoint
  reference.
- `/tools/block-finder`: estimate the closest block for a timestamp, or find
  block numbers that include selected sequences across a configurable window
  (`1 minute` to `2 days`).
- `/tools/time-zones`: live world time-zone map with a UTC clock and a
  searchable, sortable table of every IANA time zone.
- `/tools/subscriptions-report`: read-only aggregate counts for active,
  upcoming, and redeemed The Memes subscriptions.
- `/tools/app-wallets*`: create, import, and manage app-local wallets when
  runtime app-wallet support is available (supported native app environments).
- `/tools/6529bot/admin`: private operator dashboard for central
  [6529-reviewbot](https://github.com/6529-Collections/6529-reviewbot) spend, budgets, alerts, and worker health.

## Read Order

1. Start with `Tools Index` for the grouped direct `/tools` landing page.
2. Read `API Docs` for the `/tools/api` documentation site, its guides and
   its endpoint reference.
3. Read `Block Finder` for timestamp lookup, include-sequence windows, and
   result detail actions.
4. Read `World Time Zones` for the live time-zone map, search, and table.
5. Read `Memes Subscriptions Report` for aggregate subscription reporting.
6. Read `App Wallets Management` for native app-wallet setup, recovery, and
   unsupported-state behavior.
7. Read `6529bot Admin` for the operator-only bot route and its auth boundary.

## Route Coverage

- `/tools`
- `/tools/api` and the docs pages under it
- `/tools/block-finder`
- `/tools/time-zones`
- `/tools/subscriptions-report`
- `/tools/app-wallets`
- `/tools/app-wallets/import-wallet`
- `/tools/app-wallets/{appWalletAddress}`
- `/tools/6529bot/admin`

## Localization Notes

- The API docs under `/tools/api` are a separate static site in English only.
  They do not use the app's message dictionaries or follow the app's locale.

## Navigation and Visibility

- Web sidebar paths:
  - `About -> Data & Developer Tools -> API`
  - `About -> Data & Developer Tools -> Block Finder`
  - `About -> Data & Developer Tools -> World Time Zones`
  - `About -> Data & Developer Tools -> Subscriptions Report`
  - `About -> Safe Collecting -> App Wallets` (only when app-wallet
    support is enabled)
- Native app sidebar paths:
  - `About -> Data & Developer Tools -> API`
  - `About -> Data & Developer Tools -> Block Finder`
  - `About -> Data & Developer Tools -> World Time Zones`
  - `About -> Data & Developer Tools -> Subscriptions Report`
  - `About -> Safe Collecting -> App Wallets` (only when app-wallet
    support is enabled)
- When app-wallet support is unavailable, direct `/tools/app-wallets*` routes
  still load but show an unsupported message panel instead of wallet controls.
- `6529bot Admin` is direct-route only. It is not listed in sidebar menus and
  fails closed unless deployment config, 6529 wallet auth, and the server-side
  operator allowlist all pass.
- The public `/tools` landing page does not list private operator or local-only
  routes.
- In the iOS app, `Subscriptions Report` is hidden in navigation and
  search.
- On native app, the About drawer uses the same `Subscriptions Report` label
  when visible.
- Direct route access still works when a menu row is hidden.

## Features

1. [Tools Index](feature-tools-index.md)
2. [API Docs](feature-api-docs.md)
3. [Block Finder](feature-block-finder.md)
4. [World Time Zones](feature-world-time-zones.md)
5. [Memes Subscriptions Report](feature-memes-subscriptions-report.md)
6. [App Wallets Management](feature-app-wallets.md)
7. [6529bot Admin](feature-6529bot-admin.md)

## Flows

- Route flows are documented inside each feature page.

## Troubleshooting

- Loading, empty, error, and retry behavior is documented inside each feature
  page.

## Stubs

- None.

## Related Areas

- [Docs Home](../README.md)
- [Web Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [App Sidebar Menu](../navigation/feature-app-sidebar-menu.md)
- [Profile Subscriptions Tab](../profiles/tabs/feature-subscriptions-tab.md)
- [Meme Subscriptions Open Data](../open-data/feature-meme-subscriptions.md)
- [6529bot Usage](../open-data/feature-6529bot-usage.md)
