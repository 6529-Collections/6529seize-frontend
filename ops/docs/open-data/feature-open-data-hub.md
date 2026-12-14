# Open Data Hub

Parent: [Open Data Index](README.md)

## Overview

`/open-data` is the Open Data hub route.
It shows dataset cards. File tables and download links are handled on
dataset routes, apart from the `xTDH grants` card, which links to its files
directly.

## Location in the Site

- Route: `/open-data`
- Web sidebar path: `About -> Data & Developer Tools -> Open Data`
- Native app menu path: `About -> Data & Developer Tools -> Open Data`

## Entry Points

- Open `About -> Data & Developer Tools -> Open Data` from the web sidebar.
- Open `About -> Data & Developer Tools -> Open Data` from the native app menu.
- Open `/open-data` directly.
- Open the `/open-data` links from `/about/minting` and
  `/about/data-decentralization`.

## Cards and Route Outcomes

1. Open `/open-data`.
2. Pick a dataset card:
   - xTDH grants (links to its files; see
     [xTDH Grants Files](feature-xtdh-grants-files.md))
   - Network Metrics
   - 6529bot Usage
   - Meme Subscriptions (conditional visibility)
   - Rememes
   - Team
   - Royalties
3. The selected card opens its dataset route under `/open-data/*`. The
   `xTDH grants` links redirect to a CSV file instead.

Web sidebar navigation also includes direct links to each dataset route.
Native app menu navigation links only to `/open-data`.

## Visibility Rules

- The iOS app hides the `Meme Subscriptions` card.
- The dataset is available directly at `/open-data/meme-subscriptions`.

## States on the Hub

- The hub does not request dataset APIs.
- The `6529bot Usage` card opens a server-fetched aggregate dashboard.
- The hub does not show dataset loading, empty, or error banners.
- Download-state behavior is handled on each dataset route.

## Limitations

- The hub has no search, filtering, or sorting controls.
- Cards are route links only, apart from the `xTDH grants` card's file
  links.

## Related Route Behavior

- [xTDH Grants Files](feature-xtdh-grants-files.md)
- [Consolidated Network Metrics Downloads](feature-network-metrics-downloads.md)
- [Meme Subscriptions](feature-meme-subscriptions.md)
- [Rememes Downloads](feature-rememes-uploads.md)
- [Team Downloads](feature-team-downloads.md)
- [Royalties Downloads](feature-royalties-uploads.md)

## Related Pages

- [Open Data Hub to Dataset Routes](flow-open-data-hub-to-download-routes.md)
- [Open Data Routes and Download States](troubleshooting-open-data-routes-and-downloads.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
