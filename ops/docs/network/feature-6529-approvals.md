# 6529 Approvals

Parent: [Network Index](README.md)

## Overview

`/network/approvals` explains the way planned for a Safe, a wallet run by a
contract on Ethereum, to sign on the 6529 Network. In that plan the Safe
approves one action on Ethereum by calling the 6529 Approvals contract, and
the 6529 Network takes that approval as the Safe's signature.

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
   `How a Safe will sign on the 6529 Network.`
2. Follow the four-step flow under the summary: the owners agree, the Safe
   records its approval on Ethereum, the 6529 Network reads the record, and the
   action happens. Steps 3 and 4 carry the label `Not live yet`, and the line
   under the flow says the same. That line also says that steps 1 and 2 work
   only on Sepolia, an Ethereum test network, for now.
3. Read the sections below the flow in order, or stop after `Where it stands`.
4. To review the contract, follow the links in `Help review it` to the study
   guide, the reviewing guide and the Sepolia testing guide on GitHub.
5. To report what you find, post in the Ministry of Validation wave or open
   an issue on GitHub. Report a vulnerability privately, by the route in the
   security policy.

## Page Sections

1. Flow: an ordered list named `How an approval travels`, with a number, an
   icon, a title and one sentence for each step. The steps stack on a narrow
   column and sit in one row on a wide one. Steps 3 and 4 have a dashed
   outline and the label `Not live yet` under the title. The label is visible
   text, so a screen reader reads it in order. The line under the flow says
   again that steps 3 and 4 are not live.
2. `Why it is needed`: a Safe has no key of its own, so it cannot sign the way
   a wallet with a key does. 6529 Approvals is the way planned for it, and for
   any other wallet that is a contract.
3. `What a Safe can do with it`: four things, once the 6529 Network reads
   approvals. They are to name a delegate, sign one action of its own, name
   validator keys, and vote on a network proposal. Naming a delegate also
   waits for delegate rules, which the 6529 Network does not run yet. A
   closing sentence covers a Safe that was consolidated with other wallets on
   6529.io when identities moved to the 6529 Network, on 30 November 2026.
4. `What the contract can and cannot do`: six limits, in this order.
   1. It only writes down approvals.
   2. Only a Safe can approve for itself.
   3. Whoever can make the Safe act can approve anything for it, and an
      approval does not expire on its own.
   4. An approval covers one action on one 6529 network, the main network or
      a test network.
   5. Nobody controls the contract.
   6. A record cannot be erased or changed, so check an approval before the
      Safe signs it.
5. `Where it stands`: the status on 10 December 2026, with a link to the
   contract on Sepolia. One line gives the reviews: reviewers who wrote none
   of the code reviewed the first version six times and this version once,
   and there has been no external audit. The last line reads
   `The code, the tests and the reviews are public.` and links to the
   [source for Sepolia v2](https://github.com/6529-Collections/6529-approvals/tree/39f0cddef103be7d30fa92982cfefbcb76d502d1)
   with `Read them on GitHub`.
6. `Help review it`: one sentence on why to review before Ethereum mainnet,
   then three links to files of the repository: `Read the study guide`
   (`STUDY.md`), `Review the code` (`REVIEWING.md`) and `Test it on Sepolia`
   (`TESTING.md`). Under `Where to send what you find`, one sentence links to
   the Ministry of Validation wave, to the repository's issues and to its
   security policy (`SECURITY.md`).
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
- A reader has a question or a comment: `Where to send what you find` links
  to the Ministry of Validation wave and to the repository's issues.
- To inspect the code deployed on Sepolia, follow the GitHub link in
  `Where it stands`. For the current guides, go to `Help review it`.
- A reader has found a vulnerability: `Where to send what you find` links to
  the security policy, which says how to report it.

## Edge Cases

- On a 375px screen the address and the code hash wrap inside the table. The
  page does not scroll sideways.
- The links to the Sepolia explorer and to GitHub open in a new tab, and say
  so to a screen reader. The link to the Ministry of Validation wave stays in
  the app.
- With styles off, the flow is a numbered list, and steps 3 and 4 still read
  `Not live yet`. The contract facts are a table with a caption, a header row
  and a header cell in each row.

## Failure and Recovery

- The page loads no data, so it has no loading, empty or error state.
- The Sepolia explorer and GitHub are outside sites. When one is unavailable,
  the page still shows the contract's address and code hash.

## Limitations / Notes

- The status line, the dates, the address, the code hash and the block number
  are fixed text and values. Update the page when the contract moves to another
  network or the 6529 Network starts to read approvals.
- `APPROVALS_REPO_URL` in `app/network/approvals/approvalsRepo.ts` holds the
  address of the public repository,
  `https://github.com/6529-Collections/6529-approvals`. Set to `null`,
  the page shows no link to the source: `Where it stands` ends with
  `The source is not public yet.`, and `Questions and feedback`, one sentence
  with a link to the Ministry of Validation wave, takes the place of
  `Help review it`.
- To reproduce the code deployed on Sepolia for v2, use the source linked in the
  [deployment guide](https://github.com/6529-Collections/6529-approvals/blob/main/docs/deployments.md).
  The Apache 2.0 build on `main` has a different code hash and address.
  The page links to `STUDY.md`, `REVIEWING.md`, `TESTING.md` and `SECURITY.md`
  on `main`. The repository lists the review of version 2 in `docs/security/reviews.md`.
- `__tests__/app/network/approvals.test.tsx` pins the repository URL and the
  Sepolia source commit. If either changes, update the test, the links above and
  `ops/help/help-index.json` in the same commit. Regenerate the public help index.
- The GitHub links use the same destinations in every language.
- The page does not connect a wallet and sends no transaction.

## Related Pages

- [Safe Collecting](../delegation/feature-safe-collecting.md)
- [Wallet Consolidation](feature-tdh-consolidation.md)
- [Identities Move to the 6529 Network](../profiles/feature-identity-move-to-6529-network.md)
- [Validator download page](../validator-download-page.md)

## Source

- Route: `app/network/approvals/`
- Source link switch: `app/network/approvals/approvalsRepo.ts`
- Sepolia source commit: `app/network/approvals/ApprovalsContent.tsx`
- Copy: `i18n/messages/approvals.en-US.json`
- About entry: `components/about/about.routes.ts`
