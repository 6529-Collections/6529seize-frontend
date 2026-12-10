# 6529 Approvals

Parent: [Network Index](README.md)

## Overview

`/network/approvals` explains how a Safe, a wallet that several people control
together, signs on the 6529 Network. The Safe approves one action on Ethereum
by calling the 6529 Approvals contract, and the 6529 Network accepts that
approval as the Safe's signature.

The page is static. It states what exists on 10 December 2026: the contract is
on Sepolia for testing, it is not on Ethereum mainnet, and the 6529 Network
does not read approvals yet. A Safe therefore cannot sign on the 6529 Network
this way today, which agrees with the Safe statements on
[Safe Collecting](../delegation/feature-safe-collecting.md) and in the
[validator guide](../validator-download-page.md).

## Location in the Site

- Route: `/network/approvals`
- Page heading: `6529 Approvals`
- Browser title: `6529 Approvals`
- About contents and sidebar: `6529 Approvals`, in the `Network & Reputation`
  group after `Wallet Consolidation`
- Listed in the sitemap

## Entry Points

- Open `/network/approvals` directly.
- Select `6529 Approvals` in the `Network & Reputation` group of the About
  contents menu or of the sidebar.

## Reading the Page

1. Read the heading and the one-line summary:
   `How a Safe signs on the 6529 Network.`
2. Follow the four-step flow under the summary: the owners agree, the Safe
   records its approval on Ethereum, the 6529 Network reads the record, and the
   action happens. The line under the flow says that steps 3 and 4 are not live
   yet.
3. Read the sections below the flow in order, or stop after `Where it stands`.
4. To ask a question or comment, follow the link to the Ministry of
   Validation wave in `Questions and feedback`.

## Page Sections

1. Flow: an ordered list named `How an approval travels`, with a number, an
   icon, a title and one sentence for each step. The steps stack on a narrow
   column and sit in one row on a wide one. Steps 3 and 4 have a dashed
   outline, and the line under the flow says in words that they are not live.
2. `Why it is needed`: a Safe has no key of its own, so it cannot sign the way
   a single wallet does. Any other wallet that is a contract works the same
   way.
3. `What a Safe can do with it`: name a delegate (marked not available yet),
   sign one action of its own, name validator keys, and vote on a network
   proposal. A closing sentence covers a Safe that was consolidated with other
   wallets on 6529.io when identities moved to the 6529 Network, on
   30 November 2026.
4. `What the contract can and cannot do`: it only writes down approvals, only
   a Safe can approve for itself, an approval covers one action on one 6529
   network, and nobody controls the contract. The last line says that a record
   cannot be erased or changed, so check an approval before the Safe signs it.
5. `Where it stands`: the status on 10 December 2026, with a link to the
   contract on Sepolia. The last line reads `The source is not public yet.`
6. `Questions and feedback`: one sentence with a link to the Ministry of
   Validation wave.
7. `Technical facts`: the size of the contract and what it records about its
   caller. A table captioned `The contract on Sepolia` follows, with the
   network, the address, the code hash, the deployment date and block, the
   compiler and the license. A last line says that this is the second version.

## Common Scenarios

- A Safe owner wants to know whether the Safe can act on the 6529 Network:
  the flow and `Where it stands` answer that it cannot yet, and say what is
  built.
- A reader wants the contract's address and code hash: both are in the
  `Technical facts` table, in full.
- A reader has a question or a comment: `Questions and feedback` links to the
  Ministry of Validation wave.
- A reader looks for the source: `Where it stands` says that it is not public
  yet. The page shows no link to it.

## Edge Cases

- On a 375px screen the address and the code hash wrap inside the table. The
  page does not scroll sideways.
- The link to the Sepolia explorer opens in a new tab, and says so to a
  screen reader. The link to the Ministry of Validation wave stays in the app.
- With styles off, the flow is a numbered list and the contract facts are a
  table with a caption, a header row and a header cell in each row.

## Failure and Recovery

- The page loads no data, so it has no loading, empty or error state.
- The Sepolia explorer is an outside site. When it is unavailable, the page
  still shows the contract's address and code hash.

## Limitations / Notes

- The status line, the dates, the address, the code hash and the block number
  are fixed text and values. Update the page when the contract moves to another
  network or the 6529 Network starts to read approvals.
- The page shows no link to the source while `APPROVALS_REPO_URL` in
  `app/network/approvals/approvalsRepo.ts` is `null`. Set it to the repository
  URL to show the source link in `Where it stands` and the `Help review it`
  section in place of `Questions and feedback`.
- The copy is in `en-US`. Other locales read the same copy; see the
  [fallback record](../../workstreams/i18n-fallbacks/approvals-page.md).
- The page does not connect a wallet and sends no transaction.

## Related Pages

- [Safe Collecting](../delegation/feature-safe-collecting.md)
- [Wallet Consolidation](feature-tdh-consolidation.md)
- [Identities Move to the 6529 Network](../profiles/feature-identity-move-to-6529-network.md)
- [Validator download page](../validator-download-page.md)

## Source

- Route: `app/network/approvals/`
- Source link switch: `app/network/approvals/approvalsRepo.ts`
- Copy: `i18n/messages/approvals.en-US.json`
- About entry: `components/about/about.routes.ts`
