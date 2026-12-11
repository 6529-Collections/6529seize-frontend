# Sign with your browser wallet in 6529 Desktop

Parent: [Desktop index](README.md)

## Overview

6529 Desktop cannot use browser extensions such as MetaMask or Rabby directly.
If you signed in with **Use a browser wallet**, 6529 Desktop sends the
signatures it needs to your web browser, where your browser wallet signs them,
and brings the answer back to the app. In 6529 Desktop 0.1.0-rc.4 and later,
the 6529 contract transactions listed under "Transactions sent from the
browser", including transfers of your 6529 NFTs, go the same way. No
transaction that approves tokens or makes a trade goes this way.

This works in 6529 Desktop builds that support it. In other builds the account
menu shows **Authorized only (wallet not connected)** and you connect a wallet
with **Scan with a phone wallet** instead.

## What is signed in the browser

- Decision votes and entries.
- Signed drops, accepting a wave's terms, quorum proposals and curation drops.
- Turning on signed messages for this computer.
- Letting this computer send and read [encrypted messages](../encrypted-messages.md).
- Submitting to The Memes and publishing a profile site.

## 6529 Network changes signed in the browser

In 6529 Desktop builds that support it, these 6529 Network signatures go to
your browser wallet too:

- Creating your identity, claiming or changing its handle, and saving your
  identity details.
- REP and NIC ratings of identities, and REP on waves.
- Giving this computer a session key (it then signs changes to your identity
  details, ratings, votes and poll answers without asking your wallet each
  time), and turning it off. The page shows the key; approve it only right after
  you chose **Give this browser a key** (or **Add votes to this browser**) in
  6529 Desktop.
- Votes, poll answers, and submitting or withdrawing entries on waves that
  moved to the 6529 Network.
- Settling a decision's result once it is due (counting its votes), in 6529
  Desktop 0.1.0-rc.6 and later, whenever the website asks your wallet to sign
  one. Your wallet sends the settle on its own behalf, not for your identity,
  and pays the fee from its own $fake6529.
- Moving $fake6529 from your wallet to your identity, in 6529 Desktop
  0.1.0-rc.6 and later (up to 10,000 $fake6529 at a time).
- Taking the signed-in wallet out of its identity (**Leave this identity**), in
  6529 Desktop 0.1.0-rc.6 and later. Only the wallet that leaves signs this; the
  page refuses a request that names any other wallet.
- Adding a wallet to your identity, in 6529 Desktop 0.1.0-rc.6 and later. This
  is the first of two signatures, and your identity's signed-in wallet makes it.
  The page shows the wallet you add in full, in groups of four characters. It
  says that once the wallet joins, it can sign for your identity as your other
  wallets can: change the identity, spend its $fake6529, and add or remove
  wallets, yours included, as the 6529 Network's rules allow. The page offers
  Sign only after you tick **I control this wallet, and I want it to sign for my
  identity.** The wallet you add then makes the second signature on 6529.io with
  its own browser wallet, as before. That second signature is not sent through
  6529 Desktop.
- Delegations on the 6529 Network (**Delegations on the 6529 Network** in the
  Delegation Center), in 6529 Desktop 0.1.0-rc.6 and later: registering one for
  your identity or for this wallet only, and revoking one. The page shows the
  delegate in full, the collection, the use case, every token or the token ID,
  and when the delegation ends. It adds a warning for a high-impact use case:
  all, minting, airdrops, voting and governance, manage access, mint to address,
  primary address, and delegation management. The page signs a new delegation
  only when all of these hold:
  - the collection is one of the Delegation Center's: any collection, The
    Memes, Meme Lab or 6529 Gradient;
  - the use case is one of the Delegation Center's;
  - the delegate is not this wallet;
  - the delegation never expires, or ends at a time that has not passed.

  A revoke can name any record your identity or this wallet holds, including
  imported ones. A delegation to this wallet itself, such as a primary address
  naming this wallet, shows **Continue in your browser**.

- The request for $fake6529 to pay network fees (the fee drip).

For a 6529 Network change, the browser page shows:

- what the change does;
- the identity it is for, or that it creates a new one; for a settle, that this
  wallet pays for it;
- the most network fee it allows, in $fake6529, the token that pays 6529
  Network fees and that 6529 hands out for free; you pay only what the change
  uses, with no tip;
- until when the signature can be used;
- every signed field.

Where 6529 Network data has them, the page also shows names for the IDs in the
request: your identity, the identity you rate, the wave, and the entry's 6529
Network number and its author. It marks these names as not part of what you
sign. For votes, ratings, poll answers and handle changes, it says whether you
can change them later. You can change votes, ratings and poll answers again.
After a handle change, your old handle is held for 30 days, and then anyone can
claim it.

A settle names the decision, which of its results it counts and the most
entries this one request counts; a large result takes more than one request.
Settling only counts the votes the 6529 Network already holds: you choose no
score, winner or position. Under the network fee the page says that signing
costs nothing by itself: the fee is charged when the 6529 Network includes the
request, and still charged if someone settled the same result first and the
network refuses it. The page signs a settle only on the nonce lane that its
decision id picks: nonce lane 1, 4, 5, 6 or 7. It refuses a settle on another
nonce lane, and one signed for an identity, for no decision, counting no entries
or above the fee cap. Then nothing is signed, and the page says to start the
settle again in 6529 Desktop. A settle signed by a session key, or any key
other than the wallet's, is refused too.

When you give this computer a session key, the page also shows which actions
the key can sign, until when, the fee budget it can spend, and the whole key
with **Copy key**. It says where to turn the key off sooner: your 6529 Network
identity in 6529 Desktop, **Turn off** under **Sign on this browser**. A session
key's fee budget must be in $fake6529.

After you sign, the page says what you signed and that 6529 Desktop now sends it
to the 6529 Network. When the page refuses a request, it says that nothing was
signed. When the refusal says to continue on the website, the page offers
**Continue on 6529.io**, which also tells 6529 Desktop the request is over.

Before it offers a 6529 Network change for signing, the page checks that the
network still charges fees in $fake6529. While it checks, Sign is not offered.
If the network charges another token or the check fails, the page says so and
offers nothing to sign. It then offers **Continue on 6529.io**, and after a failed
check also **Check again**. For a settle it offers no **Continue on 6529.io**, and
says to start the settle again in 6529 Desktop.

A move of $fake6529 to your identity shows the exact amount and that it comes
from this wallet's own $fake6529. It shows the identity it goes to in full, with
its handle where 6529 Network data has one, and says a transfer can't be taken
back. Before it offers to sign, the page checks in 6529 Network data that this
wallet belongs to that identity. While it checks, Sign is not offered. If the
wallet belongs to another identity or to none, or the check fails, the page says
so and offers nothing to sign. It then offers **Continue on 6529.io**, and after
a failed check also **Check again**. The page signs only a move of $fake6529 from the
wallet's own account to an identity, on nonce lane 0, with no memo. It refuses a
transfer of another token, to an address, from your identity's account, above
10,000 $fake6529, or on another nonce lane.

Other transfers, the added wallet's own signature, and wave, group or decision
settings are not sent this way: they show
**Continue in your browser**. A 6529 Desktop build that does not support 6529
Network signatures, or supports an older list of them, shows **Continue in your
browser** for all of them.

## Transactions sent from the browser

In 6529 Desktop builds that send transactions, these are sent to your browser
wallet:

- Delegations: register, update and revoke (also as a delegation manager),
  batches of up to five, and collection or use-case locks.
- Minting The Memes (also for another wallet) and NextGen.
- Topping up your Memes subscription balance (up to 10 ETH).
- Transferring your 6529 NFTs (The Memes, Meme Lab, 6529 Gradient, NextGen) from
  your collection: up to 50 different The Memes or Meme Lab tokens (and up to
  10,000 copies each) per collection at a time; 6529 Gradient and NextGen
  tokens go one transaction each. Plain ETH sends are not supported.
- 6529 Provenance publishing on the pinned Sepolia test registries: opening a
  release, publishing records into it (up to 20 records per transaction; 15 of
  any size always fit) and sealing it.

- Buying one listed item on the Collect market (The Memes, Meme Lab, 6529
  Gradient or NextGen, priced in ETH or WETH, up to 10 ETH per purchase).
- Cancelling one of your own Collect market listings or offers.
- Accepting a WETH offer for one of your 6529 NFTs (also an offer for any
  token of a collection, filled with yours), when the fees are at most 15% of
  the offer.

- The approvals the Collect market asks for first, for the OpenSea conduit only:
  a WETH amount (up to 10 WETH, never unlimited), one 6529 Gradient or NextGen
  token, or all your The Memes or Meme Lab tokens. The last shows a warning
  that it covers every token of that collection and needs an **I understand**
  box.

For a market trade sent this way, your browser wallet sets the network fee, so
the trade sheet shows the fee and the total as estimates. Once a market
transaction has been put to your wallet (in any tab of the browser page, before
or after a reload), or your wallet reported an error for it, the page offers
neither **Send** nor **Decline** for it again: finish it in your wallet, or
cancel it in 6529 Desktop.

A market transaction cancelled or timed out in 6529 Desktop counts as possibly
sent. If your wallet still sends it within 15 minutes while 6529 Desktop runs,
6529 Desktop reports it: an open trade picks it up, and for a trade that was
released the sheet shows the transaction and, for a day, does not offer that
trade again, nor a purchase of the same item by the same wallet from any
listing. While a reported transaction is not visible on the network yet, the
sheet waits and checks again every 15 seconds. **Clear Storage & Reload** on the
website's connection error screen keeps these records and the browser page's
record of what was put to your wallet.
Otherwise enter the transaction hash from your wallet's activity. Or, 20 minutes
after you asked, confirm that your wallet shows no open request and no pending
transaction for it and use **Check whether anything was sent**: when your
wallet's transaction count, mined and pending, is the same as when you asked,
the trade is released. This is a check of one public node's answer, not a
proof: a request still open in your wallet could send later.

Listing an item and making an offer on the Collect market are signatures, not
transactions: the browser page asks your wallet to sign the order (see "Market
listings and offers" below).

Buying several items at once and validator sessions are not sent to the
browser: those pages show **Continue in your browser** and open the same page on
the website, where your browser wallet signs directly. NextGen burn-to-mint, a transfer of more than 50
different The Memes or Meme Lab tokens of one collection, and a transfer to your
own signed-in address, show **Continue in your browser**
in place of their send button. In a 6529 Desktop build that does not send these
transactions, the mint, top-up, delegation, consolidation and transfer buttons
show "Update 6529 Desktop, or continue in your browser" instead. Any other
action that would send a transaction opens a **Transaction** dialog with the
same choice.

For a transaction, the browser page shows:

- What it does, the contract name with its full address (linked to
  Etherscan), the network (the Sepolia test network is highlighted), the number
  of cards or tokens, and the amount in ETH plus the network fee your wallet
  sets.
- Everything the transaction sends: every decoded value and the call data.
- A check that the transaction would go through now. If it would fail, Send is
  not offered. Use **Check again**, for example once a mint window opens. If the
  check cannot run, you can **Check again** or **Send anyway**.
- For a mint, whether the amount matches the current price; if it does not,
  Send is not offered.
- For a high-impact transaction (a delegation that lets another wallet act for
  you, acting as a delegation manager, minting for another wallet, a top-up
  over 1 ETH), what it changes and an **I understand** box you tick before
  **Send in wallet**.
- For an NFT transfer, the recipient's full address in groups of four
  characters, the 6529 profile it belongs to (from 6529 profile data, not part
  of the transaction), a warning when the address is a contract, and a box
  ("I checked that this is the right recipient. Transfers cannot be undone.")
  you tick before **Send in wallet**.
- For a purchase delivered to another address, a warning that this wallet pays
  and that address receives the item.
- For a purchase, the item, what you pay (in ETH, or in WETH taken from your
  wallet), the seller and what the seller receives, every fee in the price with
  its share and its recipient's full address, where the item is delivered (a
  delivery to another address gets the recipient box above), the listing's
  start and end (Send is not offered outside them), and an **I want to buy this
  for …** box you tick before **Send in wallet**. 6529 Desktop checks the
  purchase itself before the page opens: the collection, that every payment is
  in one currency (ETH or WETH), that the amount sent is exactly the price, and
  that nothing is added to the listing.
- For accepting an offer, what you receive (the offer minus every fee, each with
  its recipient), the offer amount, the buyer's full address, whether it is an
  offer for any token of a collection, when the offer is valid, and an **I want
  to sell … and receive …** box you tick before **Send in wallet**.
- For a cancel, which of your orders it ends (a listing of, or an offer for,
  which item, its price or amount and copies); it pays nothing but the network
  fee.
- For provenance publishing, the release and every record (subject, record
  type, schema, content hash, CID, the version it follows, with 0 marked as a
  new subject, and the effective time the publisher states), the release header
  when opening, or the expected record count when sealing; and a check that your
  wallet is a publisher or the owner of the registry. If it is neither, Send is
  not offered.

The request waits for five minutes. With less than 45 seconds left, Send is not
offered; start again from 6529 Desktop. After you send, the page shows the
transaction with a link to Etherscan and returns to 6529 Desktop, which checks
the transaction on chain before it reports success.

## Market listings and offers

The browser page signs a Collect market listing or offer only when it is
exactly the market's kind of order (Seaport 1.6 on Ethereum, through the
OpenSea conduit): yours, for one 6529 NFT (The Memes, Meme Lab, 6529 Gradient
or NextGen), with fixed prices in one currency, fees of at most 15% of the
price, live now (starting within 10 minutes) and for at most 30 days. An order
that would only start later is not signed. An offer is in WETH, up to 10 WETH. 6529 Desktop
checks the same before the page opens. The page shows:

- The item and copies, the price (a listing) or what you offer (an offer), and
  what the seller receives after fees.
- Every fee with its share of the price and its recipient's full address,
  named when the market knows the recipient and marked as unknown otherwise.
- When the order is valid, and the marketplace contract and conduit with their
  addresses.
- That signing costs no gas, and what it allows: until the order ends or you
  cancel it, anyone can buy at that price, or the owner can accept your offer.
- An **I want to list this for …** or **I want to offer … for this** box you
  tick before **Sign in wallet**. An order that has already ended is not
  offered for signing.

## Safe transactions for 6529 Provenance

A signer of the 6529 Provenance test Safe (Sepolia) can approve governance
actions on the two registries that Safe owns: registering canonicalizations,
record types and schemas (by hash and CID), granting or revoking publisher
keys, deleting record versions or subjects, freezing a registry, declaring a
successor, and transferring or accepting ownership. Several registrations can
go in one batch of 2 to 16 actions; deleting, freezing, declaring a successor
and ownership changes are only signed on their own.

The browser page shows the Safe with its threshold, the network, the Safe
transaction number (nonce, marked as queued when later than the Safe's next
one), and every action in order with its registry and decoded values. It checks
on chain that the Safe owns each registry (for accepting ownership: that the
Safe is the pending owner), that your wallet is one of the Safe's signers and
that the transaction number is not used; if any check fails or cannot run,
nothing is offered to sign (use **Check again**). High-impact actions show a
warning and an **I checked this action and want to approve it** box. Signing
costs no gas: the action happens when enough signers approve and someone
executes it. A 6529 Desktop build that does not sign Safe transactions shows
"Update 6529 Desktop, or continue in your browser".

## User Journey

1. In 6529 Desktop, start an action that needs a signature (for example, vote
   in a decision). A **Signature request** dialog opens with a request code such
   as `A1B-2C3`, and your browser opens a **Sign for 6529 Desktop** page.
2. In the browser, check that the page shows the same request code. The page
   shows what you are about to sign in plain words, and **Everything you sign**
   lists every signed field. For a drop or a decision the dialog and the page
   also show a **Content fingerprint** such as `2c26b46b…6266e7ae`; check that
   they match. When 6529 Desktop sends the content, the page shows it (the
   wave, the text, media, quoted drops, metadata and any wave terms; or your
   vote or entry) only after recomputing the fingerprint from it, with
   **Everything this signature commits to** and the message itself. When it
   does not, the page says the content is identified only by its fingerprint.
3. Connect the wallet of the account you are signed in with, and switch to the
   requested network if asked. Select **Sign in wallet** and approve in your
   wallet, or select **Decline**. If you close or refuse the prompt in your
   wallet, the page says nothing was signed or sent, and you can select **Sign
   in wallet** again or **Decline**. If your wallet reports an error, a red
   alert says it did not sign and nothing was sent.
4. The browser opens 6529 Desktop again with the answer, and the action
   continues in the app. You can close the browser tab.

A signature request and a transaction each wait for five minutes. Use
**Open the page again** in the dialog if
you closed the browser tab (up to three times), or **Cancel** to stop.

## Checks and costs

- The browser page shows only requests that this run of 6529 Desktop signed. It
  checks each request's signature against the key that this run of 6529 Desktop
  reports from its own local server. A link from anywhere else shows "did not get
  a valid request" and offers nothing to sign. The check does not tell a request
  you started from one that script in the app asked for, because 6529 Desktop
  signs every request it accepts: read what the page shows before you sign.
- The page refuses to ask your wallet to sign anything it cannot show in plain
  words, including any sign-in message. Sign in from 6529 Desktop instead.
- Content that does not match the fingerprint in the message is never shown:
  the page refuses the request.
- The **Signature request** dialog stays on top of any other window in the app
  (such as the Terms of Service), so you can always compare the code or cancel.
- 6529 never asks for your recovery phrase or password. Signing a message
  costs nothing; a transaction costs a network fee (gas), which your wallet
  shows before you confirm. A 6529 Network change can cost at most the network
  fee the page shows. Giving this computer a session key also lets the session
  key spend up to its fee budget (at most 100 $fake6529) until it ends or you
  turn it off.
- Switching to another profile or signing out cancels an open request.
  Signing out also stops offering browser signing to that profile until it
  signs in with a browser wallet again.

## Troubleshooting

- **The browser page says the request expired:** start the action again in
  6529 Desktop.
- **"This browser wallet is connected as …":** the page shows the connected
  account and the one 6529 Desktop asked to sign. Select that account in your
  wallet extension, or select **Disconnect wallet** and connect it.
- **"The browser page would not sign this request":** use **Continue in your
  browser**.
- **"6529 Desktop does not send this transaction to your browser wallet":** use
  **Continue in your browser** and finish on the website.
- **"Update 6529 Desktop, or continue in your browser":** this 6529 Desktop
  build does not send transactions. Update it, or finish on the website.
- **"Your wallet reports it sent the transaction … could not confirm it yet":**
  do not send it again. Open it with **View on Etherscan** and wait for it.
- **"The transaction … on chain is not the one 6529 Desktop asked for":** check
  the transaction on Etherscan and in your wallet.
- **"A transaction you approved after its request ended was sent":** it was
  sent even though the request had ended. Check it on Etherscan before you try
  again.
- **"The signature could not be checked against your account":** smart-contract
  wallets such as Safe cannot sign here. Use **Continue in your browser**.
- **"Another signature request is still open":** finish or cancel the open one
  first.

## Localization fallback debt

| Field                     | Current exception                                                                                                                                                         |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Route or component        | `/browser-connector` wallet requests (`BrowserWalletRequestPanel`), the in-app `DesktopWalletRequestDialog`, `ContinueInBrowserNotice` and `DesktopWalletTransactionGate` |
| Untranslated surface      | All `browserConnector.wallet.*` (including `.schema.*`, `.format.*`, `.refusal.*`), `browserConnector.network.*` and `desktopWalletRequest.*` copy                        |
| Current fallback behavior | The copy exists only in the `en-US` source dictionary; other locales fall back to `en-US`                                                                                 |
| User impact               | 6529 Desktop users with another locale see this signing flow in English; the signed messages themselves are not translated by design (they are signed byte for byte)      |
| Owner or follow-up        | Frontend localization maintainers; add `en-GB`, `fr-FR`, `es-ES` and `de-DE` entries in the progressive i18n workstream when the new 6529 Desktop is released             |

## Related Areas

- [Get started](flow-getting-started.md)
- [Wallets, IPFS, updates, and logs](feature-wallets-ipfs-and-about.md)
- [Encrypted messages](../encrypted-messages.md)
