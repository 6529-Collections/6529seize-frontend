# Your Identity on the 6529 Network

## Overview

From the switch-on, identities, handles, profiles, wallets, REP (peer-given
reputation), NIC (Network Identity Check) and delegations change on the
6529 Network. The switch-on is when the 6529 Network starts taking these
changes, a day or more after 6529.io stops taking them. Open your own
identity page and connect one of its wallets. Each change follows four steps:

1. The site asks 6529's chain gateway for a draft of the transaction.
2. The site checks the draft.
3. The wallet, or this browser's key, signs it.
4. The site sends it.

Fees are paid in $fake6529.

Only builds with `NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY` set to `true` and
`NEXT_PUBLIC_CHAIN_GATEWAY_URL` set to the gateway's https origin have the
page. Once the switch-on has passed (`NEXT_PUBLIC_IDENTITY_FREEZE_AT` plus 24
hours, or `NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT` when later), the page takes
changes, and profile pages use the network for REP and NIC and link here. Before
that, the page says when changes open.

## Location in the Site

- **Identity** (`/{handle}`). Choose **Edit your details**, **Change your
  handle** or **Claim a handle**. The header lets you change your handle
  from any tab. Look beside the buttons for **REP left to give** and
  **NIC left to give**. On phones, look below **Signs with**. Select the
  info button beside the NIC amount to see how Total Days Held (TDH)
  limits both ratings.
- **Wallets** (`/{handle}/wallets`). Check balances, get $fake6529 for fees,
  add a wallet, review join requests or leave the identity.
  **Wallet Checker** appears beside the tab heading when a wallet is available.
  If your connected wallet belongs to a consolidation on this profile,
  **Safe Collecting** appears beside **Wallet Checker**. In the app, use
  **Back** in the header to return from either page.
  Under **Each wallet**, open a row to copy the full address or its ENS name.
  On narrow layouts, open the row to reach its explorer links.
- **Control** (`/{handle}/control`). Check whether the identity has merged.
  On your own profile, check signing rules and devices, manage the key under
  **Sign on this browser** and open the Delegation Center under **Delegations**.
  If you see `SIGNER_THRESHOLD`, the wallets that signed did not meet the
  signing rules. Check which wallets your identity requires in **Control**
  before trying again.
  **Groups** and your identity's **Recovery contacts** appear last, marked
  **Coming**. Visitors see only the merge status and **Groups**.
- **Validators** (`/{handle}/validators`). See the validators this identity
  runs, their awards and the daily records the network can show.
- **History** (`/{handle}/history`). See transactions for the identity and
  its linked wallets above the Activity Log. Select **Show older transactions**
  to read the next page. Choose **Record** to open a transaction. If you
  don’t see **Record**, this version of the site cannot show the full record.
- **Create or join** (`/network/identity`). Connect a wallet that has
  no identity yet. If the connected wallet belongs to the same
  identity on 6529.io and the 6529 Network and you have a handle, the site
  opens your identity page instead. Links to specific sections open their
  tabs. If the site cannot confirm a match, you stay on `/network/identity`.
  If a read fails, choose **Try again**.
- Other visitors can see your public identity details. Only you see the
  tools for changing them.
- The Delegation Center landing page (`/safe-collecting`) shows
  `Delegations on the 6529 Network`.

## Before the site profile appears

A new identity can appear on the Network before 6529.io has a profile for it.
Open the identity by its Network ID, handle or wallet. When the Network can
verify it, the read-only view shows the ID, public scores and creation block.
**Transactions on the 6529 Network** opens its history by Network ID.
If a handle already has a site profile but no linked Network history, use the
Network ID directly. A profile and an unverified ID are never combined.

Creation and scores can change until the Network confirms their blocks.
If a block is replaced, the view checks again and removes outdated records.
When a site profile appears with the same Network ID, the page refreshes
automatically. If verification fails, choose **Refresh identity** to try again.
The read-only view has no Activity Log, editing or wallet controls, even for
the owner.

## What You Can Do

| Section                     | What happens                                                                                                                                               | Who pays the fee                        |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| Create your identity        | The wallet becomes the first wallet of a new identity, with an optional handle                                                                             | The wallet                              |
| $fake6529 for fees          | 6529 sends some $fake6529 once per wallet and identity; the wallet signs a message, which costs nothing                                                    | No one                                  |
| Move to identity            | Appears only on older network rules that let wallets send $fake6529 to an identity                                                                         | The wallet                              |
| Handle                      | Claims a free handle in place of the current one                                                                                                           | See the fee rules below                 |
| Profile                     | Saves classification, About, website, statements, picture and banner as a new profile document                                                             | See the fee rules below                 |
| REP and NIC                 | Shows the REP and the NIC left to give: your TDH less what you have given in each. REP and NIC are given on profile pages                                  | No fee to look                          |
| Wallets                     | This wallet leaves (unless it is the last), or adds a wallet: it signs first, and 6529.io holds that signature until the new wallet signs in and signs too | See the fee rules below                 |
| Requests to add this wallet | Shown to a wallet with no identity, signed in to 6529.io, that an identity's wallet asked to add: review, sign or decline                                  | See the fee rules below                 |
| Sign on this browser        | The wallet signs once to give this browser a key for 30 days that signs REP, NIC and profile changes without a wallet prompt                               | Within the budget shown                 |
| Delegations                 | Registers and revokes delegations with the Delegation Center's collections and use cases, for the identity or one wallet                                   | The identity, or the wallet for its own |

From rule version 7, a change for an identity uses its remaining balance
if that covers the full fee. Otherwise the signing wallet pays. When you use
a browser key, the identity's first wallet covers any fee the identity's
balance cannot cover in full.

Before you sign a transaction, the page shows the most it can cost.
The page tracks the change until the 6529 Network makes it final.
With **Save details**, the editor can close sooner, when a block includes
your update. Signing the profile document and signing in to 6529.io cost
nothing.

### Sharing profile details

On your Identity tab, choose **Edit your details**, **Change your handle**
or **Claim a handle**. The editor opens in a centered dialog on larger
screens and slides up from the bottom on smaller screens.

Select **Close** or press **Escape** to return to the Identity tab.
Reopen the editor to see your draft, local image previews and the status
of any upload or signature in progress. Switching wallets or
leaving the Identity tab clears both drafts. If you switch wallets before
confirming a handle change, enter the handle again and review the fee.

In **Edit your details**, choose a **Classification** or select **Not set**
to clear it. To add a statement, choose a **Statement type**, enter the
account or link and select **Add to draft**. In the centered editor, both
menus open as dropdowns. In the bottom sheet, each menu replaces the form
until you choose an option or select **Back** to keep your current choice.

The identity picture has its own preview. For the banner, choose **Gradient**
and set both colors to see the gradient. Choosing either color removes the
banner image. Where uploads are available, select **Image** and click the
banner area or use **Choose File**. The image fills the banner area.
Switching tabs keeps the draft and any image you chose. **Discard preview**
restores the previous image or the empty space.

Check both previews and remove any unwanted statements.
The editor preserves other fields, including site builder records. You can
replace a document only if the editor can verify it. Editing your ordinary
site profile stays separate.

If the signing wallet lacks `$fake6529`, the editor can show `Get $fake6529`. Check the wallet and sign the free message to request funds for that wallet.
A request does not guarantee funds. Once a block includes the transfer,
choose **Save details** again and review the fee. A block can still change
before it becomes final.

Before you upload an image or pin your profile document to IPFS, sign in
to 6529.io with the wallet listed under **Signs with** on your Identity tab.
If you’re acting as a proxy, switch back to your own profile first.

Where uploads are available, choose a PNG, JPEG, WebP or GIF up to 1 MiB.
The local preview is a still WebP. **Upload picture to IPFS** or **Upload
banner to IPFS** sends that preview for screening and public storage.
The banner image replaces both colors. Held uploads wait for review.
Uploading alone does not change the network profile. Wait 10 seconds
between uploads. If storage is temporarily unavailable, choose **Save
details** again in the same editor. An unchanged document can reuse the
signature for that upload. A network transaction is never retried by the
editor automatically.

**Save details** signs and stores the full public document, including
contact statements. You can also choose to pin it to IPFS when available.
Once you review the fee and confirm, a second signature updates the
network pointer. A permitted browser key can sign these actions.
Stored copies can remain public if you cancel or replace the document.

If you change your website, enter a full HTTP or HTTPS address without a
username or password. If the editor cannot verify a new picture or banner,
choose another file or remove the image. **Save details** stays unavailable
until you correct or clear the affected field. An unchanged field does not
block other edits.

After you select **Save details** on the Identity tab, the editor stays
open while you review the fee and sign. When a block includes your
update, the editor closes and you see
“Profile updated.” The message tells you if the block still awaits
confirmation. If saving fails, the editor shows the error and keeps
your draft.

A holder-signed document supplies the About, website, picture and banner in
the profile header. Imported snapshots only fill gaps in site details. A
blocked image is hidden. If the document cannot be read or verified, the
page uses site details. The Identity tab shows the signed classification
and statements separately from site statements. These are claims by the
holder. Signing does not verify control of another account.

The profile site builder saves its site's place in the same profile document
of the signed-in profile's identity. It changes only the site's two fields
and keeps every other field. It signs with this browser's key when there is
one, without a wallet prompt, and otherwise asks a wallet of that identity
to sign twice. When the fee is above what the key signs on its own, the
builder sends no change. It says the fee: save with the
wallet instead. Each save costs a $fake6529 fee,
as a profile save on this page does, but the site builder doesn't show the
fee before the wallet asks. If someone saved the profile in the meantime,
the network refuses the save and still takes its fee; the builder then tries
once more on the newer document. It never saves over a profile document it
can't read.

## Check validator activity

Open **Validators** to see the code, share and first day for each validator
the identity runs. A running validator can be off the daily list. The
dated list shows which keys the network included for this identity. A place
on the list alone cannot tell you whether a validator signed.

**Awards** shows the last settled amount, how much is still vesting and
the dates the network last credited and settled each key. Settlement can
cover several days. Amounts use the network currency and round down to two
decimal places.

In **Days signed and missed**, select a validator to see its dates in UTC.
The network counts a signature for any result on a recorded award day.
An abstention counts as missed. A day off the list counts toward neither
total. This record covers up to 41 days and identifies gaps. Some gateways
cannot show the daily list or signing records. A missing day never counts
as missed. If a read fails, choose **Try again** when available.

## Read the History tab

The History tab lists network transactions from newest to oldest. Each
successful rating shows the value set at that time. For example, changing
40,000 REP to 50,000 REP leaves two transactions. The current rating is
50,000 REP. On the Identity tab, use **REP**, then **Received** or
**Given**, for current ratings.

**In a block** means the network applied the transaction. You can see the
effect on REP and NIC without reloading. **Failed in this block** means the
network refused the change. Either result can change if the network replaces
the block. **Final** means the network has confirmed the result.

The page checks every two seconds. When the block changes, the page reads the
totals and details again. If a read fails, you may see the previous figures
until the next successful read. Totals from the last final block exclude
newer ratings.
If the list warns about missing transactions or received
ratings, the network has only part of the history. If the network cannot
answer, choose **Try again** if the button appears. After a successful
keyboard retry, focus moves to the summary above the transactions unless
you moved focus elsewhere.

The separate Activity Log stays available below. Its filters apply only to
that log. On a narrow screen, look below **All**, **REP** and **NIC** for
the direction filters **All**, **Incoming** and **Outgoing**.

## Rules to Know

- A handle is 3 to 15 characters: a to z, 0 to 9 and \_.
- Your TDH is the most REP you can give across everyone, and the most NIC.
  You can always lower a rating. The REP and NIC forms on profile pages show
  what is left, read from the 6529 Network.
- The page lets a wallet leave its identity only by signing for itself. The
  page can't remove an identity's other wallets, so add only a wallet you
  control. A wallet that left can rejoin its identity at any time, but waits
  before it can join a different identity or create one. The wait is the 6529
  Network's rule; when the 6529 Network gives it, the page shows its end date
  before you sign, and when you check a wallet to add.
- The 6529 Network caps how many wallets an identity holds.
- Sometimes an added wallet waits a number of days before it joins. The page
  then says so before you sign, and gives the number of days and the earliest
  day it joins, after 00:00 UTC. It gives the reason too: how many long-standing
  wallets your identity has. The wallet list marks each of them Long-standing.
- The Waiting changes list shows your identity's changes that wait, each with
  the day it applies, after 00:00 UTC. Any long-standing wallet of your
  identity can cancel one there until 23:59 UTC the day before. The fee rules above
  apply when you cancel. In 6529 Desktop 0.1.0-rc.6 and later, a browser
  wallet signs the cancel on its browser page. A change that couldn't apply
  on its day is listed under Changes that didn't apply, with the reason.
- When a join waits, the join's line under Add a wallet, in the browser that
  started it, says the day it applies, after 00:00 UTC, or that the wallet
  wasn't added. Before the new wallet signs, the request to add it gives the
  earliest day. After it signs, the request shows the day, or that the
  wallet wasn't added, only while the page it signed on stays open. If the
  new wallet joins or creates another identity before then, the join doesn't
  apply.
- The browser's key is kept in this browser's IndexedDB, and the browser won't
  let it be copied out. Code on this site, in this browser, can still sign
  with it while it is on. Turn it off on the **Control** tab to end it on the
  6529 Network.
- The browser's key signs a change on its own only when its fee is at most
  20 times what the change costs at the 6529 Network's lowest fees. This
  site sets that limit, and nothing the gateway sends raises it past a fixed
  amount. Above it, the page says the fee and your wallet signs the change
  instead: a toast for REP and NIC, a line by the fee for a profile save.
- An added wallet has 23 hours to sign. 6529.io holds the first signature
  until then. From one browser, a wallet starts one join at a time.
- An identity's chain id, `0x` and 64 hex digits, also opens its profile:
  `/{chainId}` redirects to `/{handle}` and `/{chainId}/brain` to
  `/{handle}/brain`, on every profile tab, and keeps the query parameters. A
  parameter given more than once arrives once, its values joined by commas.
  An identity without a handle stays at `/{chainId}`.

## Troubleshooting

- `Not enough $fake6529 to pay the fee.` From rule version 7, keep
  $fake6529 in the wallet that pays the fee. If an older app still shows
  **Move to identity**, do not use it. The network refuses the move and
  can still charge a fee.
- If your wallet reports that the Ledger signature did not match the
  requested address, stop and check that your wallet app and Ledger show
  the same address.
- `Switch your wallet app to … and try again.`: the wallet app is on another
  account than the one that must sign.
- `Your wallet is on …, which isn't one of …'s wallets.`: REP, NIC, votes,
  poll answers, wave REP and entries are signed for the identity you are
  signed in as, so the wallet must be on one of that identity's wallets.
  The **Wallets** tab checks this before you leave, add a wallet or cancel
  a waiting change. Switch the
  wallet to one of them and try again. Nothing was signed.
- `A proxy can't act on the 6529 Network.`: switch back to your own identity
  to give REP or NIC, vote or enter there, or to leave, add a wallet, cancel
  a waiting change or sign a request to add this wallet.
- `The 6529 Network is still importing identities.`: the import runs after
  the switch-on; try again once it is done.
- `That is more than your TDH lets you give.`: lower another rating first, or
  give less.
- `This wallet is too new to start a change.`: add the wallet from one of
  your identity's long-standing wallets. When none of your identity's
  wallets is long-standing yet, the page says so in place of this message,
  and no wallet can start a change until one is. A wallet that is too new
  can't cancel a waiting change either.
- A request to add a wallet doesn't show: sign in to 6529.io with the wallet
  being added, then open `/network/identity`.
- `Your imported profile isn't in 6529's document store yet`: the profile
  can't be changed until the store has the imported document; try again
  later.
- `Your current profile on the 6529 Network can't be read`: save the profile
  once on this page, then publish the site again.

## Related Pages

- [Identities Move to the 6529 Network](feature-identity-move-to-6529-network.md)
- [Profiles Index](README.md)
- [Delegation Index](../delegation/README.md)
