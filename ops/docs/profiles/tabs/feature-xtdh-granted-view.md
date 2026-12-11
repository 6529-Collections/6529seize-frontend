# Profile xTDH Granted View

## Overview

The `Granted` view under `/{user}/xtdh` is where a profile reviews grants it has
issued.

This view includes:

- granted-list filtering by status,
- grant token-disclosure panels,
- owner-only grant actions (`Stop` and `Revoke`).

New grants have stopped, and xTDH ends on 14 December 2026. The
`Create New Grant` flow is gone; owners can still stop or revoke existing
grants.

Shared tab routing and owner-mode rules are documented in:
[Profile xTDH Tab](feature-xtdh-tab.md).

## Location in the Site

- Route: `/{user}/xtdh`
- View selector: `tab=granted` or any granted-status deep-link value

## Query Parameters

- `tab=<value>`
  - `active|granted` selects `Active`.
  - `pending` selects `Pending`.
  - `revoked` selects `Revoked`.
  - `failed` selects `Failed`.
- `sub=all|ended|active|not_started`
  - used only when granted status tab is `Active`.
  - ignored for `Pending`, `Revoked`, and `Failed`.
- `sort=created_at|valid_from|valid_to|tdh_rate`
- `dir=asc|desc`

## Entry Points

- Open `/{user}/xtdh?tab=granted` directly.
- Open `/{user}/xtdh?tab=<active|pending|revoked|failed>` deep links.
- Switch to `Granted` from `Received`.

## User Journey

1. Open the `Granted` view.
2. Choose status tab: `Active`, `Pending`, `Revoked`, or `Failed`.
3. If in `Active`, optionally choose sub-filter:
   `All`, `Ended`, `Active`, or `Not Started`.
4. Review grant rows and open token disclosures when needed.
5. If owner mode is enabled, stop or revoke eligible grants.

## Granted List Behavior

- Grants are separate cards. Status badges use sentence case and retain their
  status colors and symbols.
- Status tabs are compact, horizontally scrollable pills on all screen sizes:
  - `Active`, `Pending`, `Revoked`, `Failed`.
  - `Pending` shows a live count badge while pending grants exist.
- `Active` sub-filter appears only on `Active`.
- `Load More` paginates grant rows.
- Granted rows can show derived badges from validity dates:
  `Active`, `Scheduled`, or `Ended`.
- Grants with an end time show `Last grant`: the final daily xTDH run that can
  add xTDH for the grant. xTDH accrues in whole UTC days at the 00:00 UTC run,
  so this is 00:00 UTC on the UTC date of the grant's end (for example
  `Dec 5, 2025, 00:00 UTC`). It is shown in UTC, so every viewer sees the same
  run.

Collection thumbnails show an `NFT` placeholder when artwork is missing or
cannot load. The collection name and grant details remain available.

Grant token panel:

- `all tokens` grants show a static message.
- specific-token grants show a `Show/Hide` disclosure panel.
- disclosure first load shows spinner, then token grid.
- first-load fetch failure shows inline `Retry`.
- token cards prefer thumbnails and can use supplied original artwork from
  supported image hosts when thumbnails are absent. When the indexed record has
  no artwork, the grid can recover artwork and a placeholder name such as `#1`
  from the token's original Arweave or IPFS metadata. Available cards remain
  visible while this loads. If recovery is unavailable, the token ID remains.
- if thumbnail metadata or the image cannot load, its tile shows `Load Error`.
  Image failures retain the available token name, ID, and xTDH. If metadata
  fails, the name falls back to `Token #<ID>`. Close and reopen the disclosure
  to retry a failed image.

## Grant Actions

Grant actions are shown only when both are true:

- owner mode is enabled,
- row status is `Pending` or `Granted`.

Below medium widths, open the bare three-dot `Grant actions` button on an eligible
grant to choose `Stop Grant` or `Revoke Grant` in a bottom sheet. Desktop keeps
the individual buttons and tooltips. Both paths open the same confirmations.

Actions:

- `Stop Grant`
  - confirmation modal confirms immediate stop,
  - sets grant `valid_to` to now,
  - not offered on a grant whose end date has passed, since now is not
    earlier than that end.
- `Revoke Grant`
  - confirmation modal confirms rewind behavior,
  - sets grant `valid_to` to grant start (treated as never existing); a
    grant with no start (a `Pending` grant) gets its `created_at`,
  - keeps that date 1 ms below the grant's own `valid_to` when it would not
    be earlier, since grant creation once took end dates already past.

The API accepts only an end date earlier than the grant's current end, so an
owner can stop or revoke a grant but not lengthen it.

## Failure and Recovery

- Granted list:
  - initial load shows skeleton rows,
  - initial fetch failure shows blocking error panel with `Retry`.
- Grant token disclosure:
  - first-load failure shows `Retry`.
  - later pagination failures do not replace already loaded rows.
    retry by reaching list end again.
- `Stop`/`Revoke` failures surface as error toasts; retry from the same action.

## Limitations / Notes

- Granted `sort` and `dir` are URL-driven; there is no visible granted sort
  control in the UI.
- Pending badge refresh is polling-driven and not instant across all clients.

## Related Pages

- [Profiles Tabs Index](README.md)
- [Profile xTDH Tab](feature-xtdh-tab.md)
- [Profile xTDH Received View](feature-xtdh-received-view.md)
- [Profile Header Summary](../navigation/feature-header-summary.md)
- [Profile Troubleshooting](../troubleshooting/troubleshooting-routes-and-tabs.md)
