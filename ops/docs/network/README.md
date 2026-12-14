# Network

Network docs cover network scoring, leaderboards, health, TDH/xTDH
reference routes, and the 6529 Approvals page.

## Overview

- Main route family: `/network`, `/network/activity`, `/network/nerd/{focus?}`,
  `/network/health`, `/network/health/network-tdh`, `/network/tdh`,
  `/network/tdh/how-it-works`, `/network/tdh/specification`,
  `/network/tdh/formal`, `/network/tdh/implementations`,
  `/network/tdh/verification`, `/network/tdh/verification/{cycleDay}`,
  `/network/tdh/historic-boosts`, `/network/tdh/consolidation`,
  `/network/definitions`,
  `/network/levels`, and `/network/approvals`.
- Adjacent xTDH routes owned here: `/network/xtdh` (rules reference) and
  `/xtdh` (live allocations dashboard).
- Retired route: `/network/prenodes` redirects permanently to `/validator`.
  Prenodes were shut down; the 6529 validator replaces them.
- Group scope behavior: `/network` owns scope controls; `/network/activity`
  has no scope controls but can consume active group scope.
- Saved groups can be searched, created, and applied inline from `/network`
  `Filter`; there is no standalone Network Groups page.

## Features

### Leaderboards and Activity

- [Network Identities Leaderboard](feature-network-identities-leaderboard.md)
- [Network Nerd Leaderboard](feature-network-nerd-leaderboard.md)
- [Network Activity Feed](feature-network-activity-feed.md)

### Metrics and Reference

- [Health Dashboard](feature-health-dashboard.md)
- [Network Stats](feature-network-stats.md)
- [Network Definitions](feature-network-definitions.md)
- [Network Levels](feature-network-levels.md)

### TDH and xTDH

- [xTDH Network Overview](feature-xtdh-network-overview.md)
- [xTDH Rules and Distribution Formula](feature-xtdh-formulas.md)
- [Proxy TDH](feature-proxy-tdh.md)
- [TDH Boost Rules](feature-tdh-boost-rules.md)
- [How TDH Is Calculated](feature-tdh-how-it-works.md)
- [TDH v1.4 Specification](feature-tdh-specification.md)
- [TDH How Sure (Formal Model)](feature-tdh-formal-model.md)
- [TDH Zero-Knowledge Proofs](feature-tdh-proofs.md)
- [TDH Implementations and Vectors](feature-tdh-implementations.md)
- [TDH Verification Dashboard](feature-tdh-verification.md)
- [TDH Versions and Boosts](feature-tdh-historic-boosts.md)
- [TDH Glossary](feature-tdh-glossary.md)
- [Wallet Consolidation](feature-tdh-consolidation.md)

### Transactions

- [Transactions](feature-transactions.md)

### Contract Wallets

- [6529 Approvals](feature-6529-approvals.md)

## Flows

- [Network Group Scope Flow](flow-network-group-scope.md)

## Troubleshooting

- [Network Routes and Health Troubleshooting](troubleshooting-network-routes-and-health.md)

## Stubs

- None.

## Related Areas

- [Docs Home](../README.md)
- [Wave Creation Group Access and Permissions](../waves/create/feature-groups-step.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [Profiles Index](../profiles/README.md)
- [NFT Activity Feed](../realtime/feature-nft-activity-feed.md)
- [Authenticated Live Updates](../realtime/feature-authenticated-live-updates.md)
