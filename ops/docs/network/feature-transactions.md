# Transactions

Parent: [Network Index](README.md)

## Overview

`/transactions` lists every transaction the 6529 Network runs, grouped, one line each. You can send, claim and ask for $fake6529 here. Other rows link to a form or to the page where you make the change. If a row has no button, its label tells you where to go or whether the transaction is available.

The page is behind the build switch `NEXT_PUBLIC_FEATURE_TRANSACTIONS_PAGE`. Without it, every `/transactions` route is not found and the menus don't show it.

## Location in the Site

- Routes: `/transactions`, `/transactions/send`, `/transactions/claim`, `/transactions/ask`, `/transactions/do/{slug}` and `/transactions/{txId}`.
- Menu: `Transactions`, after `6529 AI`, where the build has the page.

## The Page

- The lines are built from the network's own list (`GET /v1/ops`), read live: a line shows only while the network runs its transaction, and every transaction the list names gets a line. One the page has no line for gets a plain one under `Other transactions`, by its name or its code, marked "Not on 6529.io yet". Claim shows only where the network holds transfers now.
- Groups: Money, Identity, Waves, votes and ratings, Proxy TDH, Validators, Wallet safety and shared wallets, NFTs, tokens and the market, and 6529 AI.
- One line above the groups says what the 6529 validator app is, with a link to `/validator`. Each "In the 6529 validator app" mark links there too.
- When transfers wait for the signed-in wallet, a strip at the top says how many and links to Claim.
- `Transactions sent from this browser` lists the last transactions this browser signed, each linking to its record.
- The page signs nothing itself.

## Review a change

When a row opens a form at `/transactions/do/{slug}`, fill in the required fields. If the page cannot look up an item you picked, select **Try again**. Check the wallet and fee before you select **Continue**. This opens the review. Your wallet has yet to sign.

Check the values in the review. If the change needs a typed confirmation, enter the text shown. Select **Sign and send** to ask your wallet to sign. If a network update changes what you would sign, the page returns to the form so you can review the new values.

If your wallet reports that the Ledger signature did not match the requested address, stop. Check that your wallet app and Ledger show the same address. This message is different from declining a request.

## Send

- From: one of the identity's wallets that holds $fake6529, with its balance. One line says how many of its wallets hold none and so aren't listed. The wallet connected to sign must be the one picked; otherwise one line says which wallet to connect.
- To: a wallet address or a handle. A handle goes to the identity's primary wallet, and the line says why when it has several. An address must be 0x and 40 characters with a correct checksum, not the zero address and not the sending wallet. An identity or shared wallet ID is never a recipient.
- An address that has never signed on the network: the transfer waits for it to claim it, and comes back after the network's waiting period, with the date. Under the network's least held amount it arrives at once. An address with as many transfers waiting as the network holds is refused. Where the network runs Claim but the gateway can't say whether the address has used it, Sign waits.
- Amount: the amount plus the fee at its most must fit in the wallet. The screen shows what the wallet holds and the most it can send, and the fee as "about" and "at most". Over the balance, the red line says what the wallet holds instead. A sponsorship that covers the wallet's transfers pays the fee once a draft shows it does.
- If fees rise before you sign, check the new fee limit and the total under **You pay**. The limit covers only the fee. If the page cannot read the new fee, wait for a fresh quote before signing.
- While Sign is grey and no other line says why, one line under it says what it still needs: To, Amount, or the network's answer.
- Wallet rules, as the network judges them: a wallet whose own key alone meets its MONEY rule sends any amount. One whose key alone meets only its EVERYDAY rule sends up to what is left of its daily limit, and nothing while it is locked. Above that, for a wallet that needs another signer, or for a shared wallet, one line says to use the 6529 validator app.
- A transaction this browser sent from the same wallet that no block holds yet holds Sign until it is in one: the next would take the same number.
- An address outside the identity's wallets is shown in full and asked about ("Is this the right address?") before the wallet opens.
- At Sign, the screen drafts the transfer again, checks the whole draft against what was entered and against the network the site is built for (`NEXT_PUBLIC_CHAIN_NETWORK_ID`), and the wallet signs the page's own copy.
- While the wallet's prompt is up, a card lists the lines to find in it: `amount` raw, with its plain reading; the end of `recipient`; `feeMode` and the end of `sponsorRef` when a sponsorship pays; and, once the draft is back, `maxFee` raw with its plain reading. The card reads these from the message the wallet is given.

## Claim

- Lists the transfers waiting for the signed-in wallet: amount, sender (by handle where known) and the date each goes back. The soonest to go back are chosen first, up to 16 a claim.
- The fee comes out of what is claimed. Transfers too small to cover it are refused before signing.
- The same card lists each `pendingIds` entry's end with its transfer, in the order the wallet shows them, and the draft's `maxFee`.
- Nothing waiting is one sentence.

## Burn a token or an NFT

Open `Transactions` and find `NFTs, tokens and the market`. Choose `Burn a token` or `Burn an NFT`. The selected wallet must hold the units you want to burn.

- Tokens must have no decimal places. Pick a token and enter a whole amount.
- For NFTs, choose the work and class, then enter how many units to burn. You cannot burn individually numbered NFTs here. Cancel a listing before burning any units it covers.
- Review the full token ID or the work ID and class, the quantity and the fee. A burn permanently destroys the selected units. Confirm that you understand this before signing.

## Find the $fake6529 faucet

With your wallet selected, choose **Find the $fake6529 faucet** on `/transactions`. You can also open **Wallets** on your own identity page. Choose **Get $fake6529** to request funds for fees. Check the wallet before signing the free message. If the wallets in the app and browser differ, connect the wallet you use on the site first.

## Ask for $fake6529

- An amount and a note of up to 80 characters. The wallet approves the request with one signature: no fee, nothing sent. It is open for 24 hours.
- The result is a link and a QR code, with the note read back from the link. The link opens Send filled in and locked. Send says when the request ended, or when it wasn't signed by the wallet it names.

## Wallet safety and shared wallets

On `/transactions`, open `Wallet safety and shared wallets`. Each action appears only when the network lists it.

- Choose `Lock a wallet` to lock or unlock a wallet with signing rules. A wallet without rules cannot be locked.
- Use `Signing rules and daily limit` to choose who signs and set a spending limit. Check the member addresses and when the change takes effect. You can also start a recovery or stop a waiting change if the rules allow it.
- When you create a shared wallet here, every member must approve each payment and each change to its rules. Use the 6529 validator app to propose a payment or approve a proposal.
- Once the shared wallet’s rules allow a proposal to go ahead, any identity’s wallet can carry it out.
- Give another wallet permission to act for your identity, accept a permission from its link or end one. Check the wallet and the actions it can sign before you continue.

## The Record

`/transactions/{txId}` follows a transaction to final: signed, in a block, final, or dropped, expired, failed or replaced, one sentence each.

- First, what the 6529 Network says, the same in any browser: the kind, the state, the block, the fee paid, the failure words and the transaction id. Opened in a browser that didn't sign it, the record reads whole from this part, and one line says the amount and recipient show in the browser that signed it.
- If the node cannot find the transaction, the page checks every five seconds for one minute. If the node saw the ID earlier, the page then checks every 15 seconds while you keep it open. Otherwise, check the ID or refresh later.
- If the node cannot answer, the page hides unconfirmed block details while it retries. A pending transaction is waiting for a block.
- Then, in the browser that signed it, `What you signed in this browser`: the wallet that signed, the recipient, the amount, the fee limit or the sponsorship, from the draft the wallet signed. A claim's record says which wallet the money arrived in. Handles are read from the network by wallet.

## Related

- [Proxy TDH](feature-proxy-tdh.md)
