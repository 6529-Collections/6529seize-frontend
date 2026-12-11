# Transactions

Parent: [Network Index](README.md)

## Overview

`/transactions` lists every transaction the 6529 Network runs, grouped, one
line each. A wallet signs each one. Three have their own screens here:
Send, Claim and Request money. Each one opens a screen of its own, links to
the page on 6529.io that makes the change, or says where it is done instead
("In the 6529 validator app", "Coming", or "On each identity's page"), with
no button.

The page is behind the build switch `NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE`.
Without it, every `/transactions` route is not found and the menus don't show
it.

## Location in the Site

- Routes: `/transactions`, `/transactions/send`, `/transactions/claim`,
  `/transactions/ask` and `/transactions/{txId}`.
- Menu: `Transactions`, after `6529 AI`, where the build has the page.

## The Page

- A line shows only while the 6529 Network runs its transaction (`GET
  /v1/ops`). Claim shows only where the network holds transfers now.
- Groups: Money, Identity, Votes and ratings, Proxy TDH, Validators, Wallet
  safety and shared wallets, NFTs and the market, and 6529 AI.
- When transfers wait for the signed-in wallet, a strip at the top says how
  many and links to Claim.
- `Transactions sent from this browser` lists the last transactions this
  browser signed, each linking to its record.
- The page signs nothing itself.

## Send

- From: one of the identity's wallets that holds $fake6529, with its balance.
  The wallet connected to sign must be the one picked; otherwise one line says
  which wallet to connect.
- To: a wallet address or a handle. A handle goes to the identity's primary
  wallet, and the line says why when it has several. An address must be 0x
  and 40 characters with a correct checksum, not the zero address and not the
  sending wallet. An identity or shared wallet ID is never a recipient.
- An address that has never signed on the network: the transfer waits for it
  to claim it, and comes back after the network's waiting period, with the
  date. Under the network's least held amount it arrives at once. An address
  with as many transfers waiting as the network holds is refused.
- Amount: the amount plus the fee at its most must fit in the wallet. The
  screen shows what the wallet holds and the most it can send, and the fee as
  "about" and "at most". A sponsorship that covers the wallet's transfers pays
  the fee once a draft shows it does.
- Wallet rules: a locked wallet can't send. Above a daily limit, or for a
  shared wallet, one line says to use the 6529 validator app or 6529 Desktop.
- An address outside the identity's wallets is shown in full and asked about
  ("Is this the right address?") before the wallet opens.
- At Sign, the screen drafts the transfer again, checks the whole draft
  against what was entered, and the wallet signs the page's own copy.

## Claim

- Lists the transfers waiting for the signed-in wallet: amount, sender (by
  handle where known) and the date each goes back. The soonest to go back are
  chosen first, up to 16 a claim.
- The fee comes out of what is claimed. Transfers too small to cover it are
  refused before signing.
- Nothing waiting is one sentence.

## Request Money

- An amount and a note of up to 80 characters. The wallet approves the
  request with one signature: no fee, nothing sent. It is open for 24 hours.
- The result is a link and a QR code. The link opens Send filled in and
  locked. Send says when the request ended, or when it wasn't signed by the
  wallet it names.

## The Record

`/transactions/{txId}` follows a transaction to final: signed, in a block,
final, or dropped, expired, failed or replaced, one sentence each.

- First, what the 6529 Network says, the same in any browser: the kind, the
  state, the block, the fee paid, the failure words and the transaction id.
  Opened in a browser that didn't sign it, the record reads whole from this
  part, and one line says the amount and recipient show in the browser that
  signed it. An id the network has no transaction for says so.
- Then, in the browser that signed it, `What you signed in this browser`:
  the wallet that signed, the recipient, the amount, the fee limit or the
  sponsorship, from the draft the wallet signed. A claim's record says which
  wallet the money arrived in. Handles are read from the network by wallet.

## Related

- [Proxy TDH](feature-proxy-tdh.md)
