# Profile xTDH Tab

## Overview

The `xTDH` tab at `/{user}/xtdh` has two views:

- `Granted`: grants created by the viewed profile.
- `Received`: collections, tokens, and contributors sending xTDH to the viewed profile.

xTDH is ending. New grants have stopped, and on Thursday 17 December 2026,
6529.io removes every xTDH balance and publishes one file with every
identity's final xTDH. Proxy TDH on the 6529 chain replaces xTDH. A notice
at the top of the tab says this and that a grantor can still stop or revoke a
grant they made. The profile tab label is `xTDH`, without a `Beta` badge.

With a signed-in identity, the notice on every xTDH page also says
`Download your xTDH record before then.` and shows `Download my xTDH record`.
See [xTDH Record Download](#xtdh-record-download).

This page owns shared tab-shell behavior. View-specific behavior is owned by:

- [Profile xTDH Granted View](feature-xtdh-granted-view.md)
- [Profile xTDH Received View](feature-xtdh-received-view.md)

Profile tab visibility and profile-route fallback rules are owned by:
[Profile Routes and Tab Visibility](../navigation/feature-tabs.md).

## Location in the Site

- Route: `/{user}/xtdh`
- Parent route: `/{user}`

## Query Parameters

- `tab=<value>` controls both top-level view selection and granted-status deep links.
- `tab=received` opens `Received`.
- `tab=pending|revoked|failed` opens `Granted` and selects that status tab.
- `tab=active|granted` opens `Granted` and selects `Active`.
- Unknown `tab` values fall back to `Granted` `Active`.
- If `tab` is missing, the route redirects to `tab=granted` before opening the
  xTDH content. The profile tab and Active status selector use this URL directly.

View-specific query keys:

- [Profile xTDH Granted View](feature-xtdh-granted-view.md)
- [Profile xTDH Received View](feature-xtdh-received-view.md)

## Entry Points

- Open `/{user}/xtdh` directly.
- Switch to `xTDH` from another profile tab.
- Click the `xTDH` value in the profile header stats row.
- Open a shared `/{user}/xtdh?...` link.

## Shared Header Behavior

- The stats header shows `Generating`, `Inbound`, `Outbound`, `Net`, and `Granted rate`.
- Below medium widths, the stats form one compact summary card with Net first and
  Generating, Inbound, and Outbound in rows. Desktop retains its summary layout.
- Granted and Received use text buttons without a background. Below medium
  widths, the buttons use compact text; desktop uses larger text.
- First load shows skeleton cards.
- Fetch failure shows inline error text and `Retry`.
- `Outbound` is a plain stat in every mode; it has no action.

## Access and Owner Mode

- Anyone who can view the profile can open this tab.
- Owner mode is enabled only when a connected profile is present, no active profile proxy is set, and the connected profile matches the viewed profile by consolidation key or lowercased handle.
- Outside owner mode, the tab is read-only.

Owner-only actions:

- stop or revoke grants in `Pending` or `Granted` status. A grant whose end
  date has passed offers only `Revoke`.

New grants have stopped, so the tab has no `Grant` button or grant form.

## xTDH Record Download

- The ending notice shows the line and button only with a signed-in identity,
  on the identity xTDH tab, `/xtdh` and `/network/xtdh`. The record is always
  the signed-in identity's own, whichever identity the page shows.
- The browser builds a CSV from the public xTDH reads: the identity's stats,
  every page of its grants (all statuses), its collections, and every page of
  the tokens it holds in each collection. Where 6529.io lists fewer grants or
  tokens than it counts, the browser reads the list again in other orders.
  For tokens it checks both counts: tokens with xTDH and tokens with an xTDH
  rate. The collection list has no count, so a list longer than one page is
  read in the other orders too, and the note in row 2 adds "6529.io gives no
  count of the collections, so some may be missing from the `<count>` listed
  here."
  The same note names any rows still missing.
- The web saves `xtdh-record-<identity>-<YYYY-MM-DD>.csv`. The native app
  opens the share sheet with the same file. Closing the share sheet shows
  no error. The file starts with a UTF-8 byte order mark, so Excel on
  Windows reads names outside ASCII right.
- While it builds, the button reads `Preparing your record…`. On failure a
  toast says `Couldn't make your xTDH record. Try again.` and nothing saves.
- File layout:
  - Row 1: `xTDH record`, the handle (or primary address), the primary
    address, and `made <UTC time>`, such as `made 2026-12-11T14:05:09Z`.
  - Row 2: a `note`. Each grant's status, dates, rate and token count are
    as of the time in row 1. Every other figure is from the last daily xTDH run,
    which counts up to 00:00 UTC. Numbers are rounded to 6 decimals. The
    same note names any rows still missing. Past Excel's limit of 32,767
    characters in a cell, the lines naming missing rows go on in the next
    cells of row 2.
  - Row 3: the columns: `section`, `item`, `collection`, `contract`,
    `token`, `grant_id`, `status`, `tokens_in_grant`, `rate_per_day`, `xtdh`,
    `created_utc`, `start_utc`, `end_utc`.
  - `total` rows: `balance`, `generated`, `given`, `received`, each with a
    rate per day and an xTDH amount.
  - `given` rows: one per grant the identity made, with its dates. A grant
    that never started has an empty `start_utc`; an open-ended one has
    `no end`.
  - `received` rows: one per token the identity held at the last daily run
    with xTDH on it or coming to it. They carry no grantor and no date.
- Cells follow the app's CSV rule. Text that starts with `=`, `+`, `-`,
  `@`, a tab or a carriage return gets a leading `'`, so a spreadsheet reads
  it as text. Plain numbers such as `-5` are left as they are. A cell with a
  comma, quote or line break is quoted.

## User Journey

1. Open `/{user}/xtdh`.
2. Review the shared stats header.
3. Choose `Granted` or `Received`.
4. Continue with the view page:
   [Profile xTDH Granted View](feature-xtdh-granted-view.md) or
   [Profile xTDH Received View](feature-xtdh-received-view.md).

## Failure and Recovery

- If profile route resolution fails before tab render, shared not-found behavior applies:
  [Route Error and Not-Found Screens](../../shared/feature-route-error-and-not-found.md).
- Granted-list and received-list failures are documented on their owner pages.

## Limitations / Notes

- Localization is partial: stats, the ending notice and owner action names use
  message keys, with missing translations falling back to `en-US`. Remaining
  filter/status labels, confirmations and received controls retain English
  copy. Profile UI maintainers own migrating these remaining strings and their
  accessible names together in a later localization pass.

## Related Pages

- [Profiles Index](../README.md)
- [Profiles Tabs Index](README.md)
- [Profile xTDH Granted View](feature-xtdh-granted-view.md)
- [Profile xTDH Received View](feature-xtdh-received-view.md)
- [Profile Routes and Tab Visibility](../navigation/feature-tabs.md)
- [Profile Header Summary](../navigation/feature-header-summary.md)
- [Profile Navigation Flow](../navigation/flow-navigation.md)
- [xTDH Network Overview](../../network/feature-xtdh-network-overview.md)
- [xTDH Rules and Distribution Formula](../../network/feature-xtdh-formulas.md)
- [Profile Troubleshooting](../troubleshooting/troubleshooting-routes-and-tabs.md)
