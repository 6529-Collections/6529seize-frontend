# Open Data

Open Data docs cover dataset download routes under `/open-data/*`.

## Overview

- Hub route: `/open-data`.
- Dataset routes:
  `/open-data/network-metrics`, `/open-data/meme-subscriptions`,
  `/open-data/6529bot`, `/open-data/rememes`, `/open-data/team`, and
  `/open-data/royalties`.
- xTDH grants file links: `/open-data/xtdh-grants.csv` and
  `/open-data/xtdh-grants/{day}.csv`, for 11 to 14 December 2026. They
  redirect to the daily CSV files once they are out, answer a plain 404
  otherwise, and aren't pages.
- Entry paths:
  - Web sidebar (desktop and mobile web): `About -> Data & Developer Tools -> Open Data`
  - Native app menu: `About -> Data & Developer Tools -> Open Data`
  - Direct URL: `/open-data`
  - About-page links from `/about/minting` and `/about/data-decentralization`
- Web sidebar also includes direct links to each dataset route under
  `About -> Data & Developer Tools`.
- Native app menu also includes direct links to dataset routes under
  `About -> Data & Developer Tools`.
- The iOS app hides the `Meme Subscriptions` hub card and navigation entry.
- Direct fallback: `/open-data/meme-subscriptions` still opens when the hub card
  is hidden.
- Route behavior families:
  - API + pagination + loading/error banners: Network Metrics, Rememes, Royalties.
  - API + pagination without inline loading/error banners: Meme Subscriptions
    (heading-only while first request is loading or fails).
  - Server-fetched aggregate dashboard: 6529bot Usage.
  - Static links table: Team.

## Features

- [Open Data Hub](feature-open-data-hub.md)
- [xTDH Grants Files](feature-xtdh-grants-files.md)
- [Consolidated Network Metrics Downloads](feature-network-metrics-downloads.md)
- [6529bot Usage](feature-6529bot-usage.md)
- [Meme Subscriptions](feature-meme-subscriptions.md)
- [Rememes Downloads](feature-rememes-uploads.md)
- [Team Downloads](feature-team-downloads.md)
- [Royalties Downloads](feature-royalties-uploads.md)

## Flows

- [Open Data Hub to Dataset Routes](flow-open-data-hub-to-download-routes.md)

## Troubleshooting

- [Open Data Routes and Download States](troubleshooting-open-data-routes-and-downloads.md)

## Stubs

- None.

## Related Areas

- [Docs Home](../README.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [Network Index](../network/README.md)
- [6529bot Admin](../api-tool/feature-6529bot-admin.md)
