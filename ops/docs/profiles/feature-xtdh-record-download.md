# Your xTDH Record

## Overview

xTDH is being retired. On your own identity page, a notice says so and has a
`Download my xTDH record` button. The button saves a CSV file of your
identity's xTDH: its totals, the grants it made and the xTDH on each token it
holds.

## Location in the Site

- `/{user}` and its tabs, when `{user}` is your own identity. The notice sits
  above the tabs, under the
  [6529 Network notice](feature-identity-move-to-6529-network.md).

## When It Shows

All of these must hold:

- You are signed in, on your own identity page (by its handle or one of its
  wallets).
- You are not acting as another identity's proxy.
- Your identity's xTDH stats load from 6529.io and show some xTDH: a balance,
  or xTDH generated, given or received.

With no xTDH, or when the stats don't load, the page shows no notice. The
notice has no end date: it stays while 6529.io serves the xTDH stats.

## What the File Holds

- Name: `xtdh-record-{handle or wallet}-{YYYY-MM-DD}.csv`, in UTF-8 with a
  byte order mark, so Excel on Windows reads names outside ASCII correctly.
- Row 1: `xTDH record`, the handle (or the wallet when there is no handle), the
  primary address, and the UTC time the file was made.
- Row 2: a note. Each grant's status, dates, rate and token count are as of when
  the file was made. Every other figure is from 6529.io's last daily xTDH run.
  Numbers are rounded to 6 decimals. When 6529.io listed fewer rows than it
  counted, the note says which list is short.
- Row 3: the columns `section`, `item`, `collection`, `contract`, `token`,
  `grant_id`, `status`, `tokens_in_grant`, `rate_per_day`, `xtdh`,
  `created_utc`, `start_utc` and `end_utc`.
- `total` rows: `balance`, `generated`, `given` and `received`, each with its
  rate per day and xTDH.
- `given` rows: every grant the identity made, with its collection, contract,
  grant ID, status, tokens in the grant (`all` or a count), rate, xTDH granted,
  and created, start and end times. A grant with no end date shows `no end`.
- `received` rows: each token the identity holds that has xTDH or an xTDH
  rate, with its collection, contract, token ID, rate and xTDH.

Grants the identity received are not listed one by one. They count in the
`received` total and in each token's xTDH.

## Download

- On the web, the browser saves the file. In the 6529 app, the share sheet
  opens. Closing the share sheet shows no error.
- While the file is being made, the button reads `Preparing your record…`.
- If the file can't be made, a message says
  `Your xTDH record couldn't be made. Try again.`, and nothing is saved.
- The browser builds the file from 6529.io's public xTDH reads. 6529.io keeps
  no copy of the file.

## Related Pages

- [Profiles Index](README.md)
- [Identities Move to the 6529 Network](feature-identity-move-to-6529-network.md)
- [Profile Header Summary](navigation/feature-header-summary.md)
