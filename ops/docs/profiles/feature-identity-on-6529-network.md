# Your identity on the 6529 Network

Open your profile and connect one of its wallets to change your handle, profile details, wallets or delegations. You can also give REP (peer-given reputation) and NIC (Network Identity Check) on profile pages.

The [switch-on](feature-identity-move-to-6529-network.md) is when the 6529 Network starts accepting these changes, at least 24 hours after 6529.io stops accepting them. Until then, the Identity page shows when changes open. Afterward, [profile pages](README.md) link to the Identity tab and read REP and NIC from the network.

For each change, 6529.io requests a draft transaction from the network gateway and checks it. Your wallet or an authorized key in this browser signs the transaction. The site sends it to the network, which charges fees in $fake6529.

## Where to find each tool

- **Identity** (`/{handle}`). Choose **Edit your details**, **Change your handle** or **Claim a handle**. The header lets you change your handle from any tab. **REP left to give** and **NIC left to give** show how much you have left out of your Total Days Held (TDH). Look beside or below the buttons. On phones, look below **Signs with**. Giving REP reduces only your available REP. Giving NIC reduces only your available NIC. The total appears alongside the amount left only if they differ. Select the info button after both amounts to check the limit. If the site can't read your TDH or ratings yet, you'll see **Not known yet**.
- **Wallets** (`/{handle}/wallets`). Check balances, get $fake6529 for fees, add a wallet, review join requests or leave the identity. **Wallet Checker** appears beside the tab heading when a wallet is available. If your connected wallet belongs to a consolidation on this profile, **Safe Collecting** appears beside **Wallet Checker**. In the app, use **Back** in the header to return from either page. Under **Each wallet**, open a row to copy the full address or its ENS name. On narrow layouts, open the row to reach its explorer links.
- **Control** (`/{handle}/control`). Check whether the identity has merged. On your own profile, check signing rules and devices, manage the key under **Sign on this browser** and open the [Delegation Center](../delegation/README.md) under **Delegations**. If you see `SIGNER_THRESHOLD`, the wallets that signed did not meet the signing rules. Check which wallets your identity requires in **Control** before trying again. **Groups** and your identity's **Recovery contacts** appear last, marked **Coming**. Visitors see only the merge status and **Groups**.
- **Validators** (`/{handle}/validators`). See the validators this identity runs, their awards and the daily records the network can show.
- **History** (`/{handle}/history`). See transactions for the identity and its linked wallets above the Activity Log. Select **Show older transactions** to read the next page. Choose **Record** to open a transaction. If you don’t see **Record**, this version of the site cannot show the full record.
- **Create or join** (`/network/identity`). Connect a wallet that has no identity yet. If the connected wallet belongs to the same identity on 6529.io and the 6529 Network and you have a handle, the site opens your identity page instead. Links to specific sections open their tabs. If the site cannot confirm a match, you stay on `/network/identity`. If a read fails, choose **Try again**.
- Open your own profile to edit it. Other visitors can see your public identity details.
- Find **Delegations on the 6529 Network** in the Delegation Center (`/safe-collecting`).

## Before the site profile appears

A new identity can appear on the Network before 6529.io has a profile for it. Open the identity by its Network ID, handle or wallet. When the Network can verify it, the read-only view shows the ID, public scores and creation block. **Transactions on the 6529 Network** opens its history by Network ID. If a handle already has a site profile but no linked Network history, use the Network ID directly. The site keeps an unverified ID separate from your profile.

Creation and scores can change until the Network confirms their blocks. If a block is replaced, the view checks again and removes outdated records. When a site profile appears with the same Network ID, the page refreshes automatically. If verification fails, choose **Refresh identity** to try again. The read-only view has no Activity Log, editing or wallet controls, even for the owner.

## Changes and fees

| Change | What you do | Who pays the fee |
| --- | --- | --- |
| Create your identity | Make this wallet the first wallet of a new identity. Choose a handle later if you want one. | The wallet |
| $fake6529 for fees | Sign a free message to request $fake6529. Each wallet and each identity can receive funds once. Check your wallet balance after the next block. | No one |
| Move to identity (before Rule 7 only) | Keep $fake6529 in the paying wallet under current rules. An outdated app can still offer this transfer and charge a fee even though the Network refuses it. | The wallet |
| Handle | Replace your current handle with an available one. | See the fee rules below |
| Profile | Save your classification, About, website, statements, picture and banner in a new profile document. | See the fee rules below |
| REP and NIC | Check how much REP and NIC you can still give. Give each rating on a profile page. | No fee to check |
| Wallets | Leave with the connected wallet unless it’s the last one. To add a wallet, sign first. 6529.io holds your signature until the new wallet signs in and signs the request. | See the fee rules below |
| Requests to add this wallet | Sign in to 6529.io with the invited wallet. If it has no identity, you can review the request and sign or decline it. | See the fee rules below |
| Sign on this browser | Sign once with your wallet to give this browser a key for 30 days. The key can sign REP, NIC and profile changes without a wallet prompt. | Within the budget shown |
| Delegations | Register or revoke a delegation for your identity or a wallet. Choose the collection and use case in the Delegation Center. | The identity, or the wallet for its own |

From rule version 7, a change for an identity uses its remaining balance if that covers the full fee. Otherwise the signing wallet pays. When you use a browser key, the identity's first wallet covers any fee the identity's balance cannot cover in full.

Before you sign a transaction, the page shows the most it can cost. The page tracks the change until the 6529 Network makes it final. With **Save details**, the editor can close sooner, when a block includes your update. Signing the profile document and signing in to 6529.io cost nothing.

### Edit your public profile details

On your Identity tab, choose **Edit your details**, **Change your handle** or **Claim a handle**. The editor opens in a centered dialog on larger screens and slides up from the bottom on smaller screens.

Select **Close** or press **Escape** to return to the Identity tab. Reopen the editor to see your draft, local image previews and the status of any upload or signature in progress. Switching wallets or leaving the Identity tab clears both drafts. If you switch wallets before confirming a handle change, enter the handle again and review the fee.

In **Edit your details**, choose a **Classification** or select **Not set** to clear it. To add a statement, choose a **Statement type**, enter the account or link and select **Add to draft**. In the centered editor, both menus open as dropdowns. In the bottom sheet, each menu replaces the form until you choose an option or select **Back** to keep your current choice.

The identity picture has its own preview. For the banner, choose **Gradient** and set both colors to see the gradient. Choosing either color removes the banner image. Where uploads are available, select **Image** and click the banner area or use **Choose File**. The image fills the banner area. Switching between **Image** and **Gradient** keeps the draft and the image you chose. **Discard preview** restores the previous image or the empty space.

Check both previews and remove any unwanted statements. The editor keeps the other fields, including site builder records. It can replace a document only if it can verify the current version. You edit your 6529.io site profile separately.

If the signing wallet lacks $fake6529, choose **Get $fake6529** when the editor offers it. Check the wallet address, then sign the free request. If you see **Too many requests right now**, check the wallet balance before requesting again. When a block includes the transfer, choose **Save details** again and check the fee. The Network can still replace that block.

Before you upload an image or pin your profile document to IPFS, sign in to 6529.io with the wallet listed under **Signs with** on your Identity tab. If you’re acting as a proxy, switch back to your own profile first.

Where uploads are available, choose a PNG, JPEG, WebP or GIF up to 1 MiB. The local preview is a still WebP. **Upload picture to IPFS** or **Upload banner to IPFS** sends that preview for screening and public storage. The banner image replaces both colors. Held uploads wait for review. Uploading alone does not change the network profile. Wait 10 seconds between uploads. If storage is temporarily unavailable, choose **Save details** again in the same editor. An unchanged document can reuse the signature for that upload. The editor never retries a Network transaction automatically.

**Save details** uses two signatures. The first signs the full public document, including contact statements. The site stores that document. You can also pin it to IPFS when available. After you review the fee and confirm, the second signature updates the network record that points to the document. A browser key with permission can sign both steps. Stored copies can remain public even if you cancel the update or replace the document.

If you change your website, enter a full HTTP or HTTPS address without a username or password. If the editor cannot verify a new picture or banner, choose another file or remove the image. **Save details** stays unavailable until you correct or clear the affected field. An unchanged field does not block other edits.

After you select **Save details** on the Identity tab, the editor stays open while you review the fee and sign. When a block includes your update, the editor closes and you see “Profile updated.” The message tells you if the block still awaits confirmation. If saving fails, the editor shows the error and keeps your draft.

A holder-signed document supplies the About, website, picture and banner in the profile header. Imported snapshots only fill gaps in site details. A blocked image is hidden. If the document cannot be read or verified, the page uses site details. The Identity tab keeps signed statements separate from site statements. If the holder has no signed statements, the tab shows the signed classification only when it differs from the profile header. Signing does not verify control of another account.

### Saving from the site builder

The site builder updates two fields in the same profile document for the identity you signed in with. It keeps the other fields. If the builder cannot read the document, it stops before saving.

The builder uses this browser’s key when available. If the fee exceeds the key’s limit, the builder shows the fee and stops. Save with your wallet instead.

Without a browser key, a wallet on the identity signs twice. Each save costs $fake6529. The builder does not show the fee before the wallet asks you to sign.

If someone else saved a newer profile, the network refuses your update and still charges the fee. The builder tries once more with the newer document.

## Check validator activity

Open **Validators** to see the code, share and first day for each validator the identity runs. A running validator can be off the daily list. The dated list shows which keys the network included for this identity. A place on the list alone cannot tell you whether a validator signed.

**Awards** shows the last settled amount, how much is still vesting and the dates the network last credited and settled each key. Settlement can cover several days. Amounts use the network currency and round down to two decimal places.

In **Days signed and missed**, select a validator to see its dates in UTC. The network counts a signature for any result on a recorded award day. An abstention counts as missed. A day off the list counts toward neither total. This record covers up to 41 days and identifies gaps. Some gateways cannot show the daily list or signing records. A missing day never counts as missed. If a read fails, choose **Try again** when available.

## Read the History tab

The History tab lists network transactions from newest to oldest. The first circle shows the sender. If the transaction names another account, the second circle shows that account. Select a handle to open that profile.

Each successful rating shows the value set at that time. For example, changing 40,000 REP to 50,000 REP leaves two transactions. The current rating is 50,000 REP. On the Identity tab, use **REP**, then **Received** or **Given**, for current ratings.

**In a block** means the network applied the transaction. You can see the effect on REP and NIC without reloading. **Failed in this block** means the network refused the change. Either result can change if the network replaces the block. **Final** means the network has confirmed the result.

The page checks every two seconds. When the block changes, the page reads the totals and details again. If a read fails, you may see the previous figures until the next successful read. Totals from the last final block exclude newer ratings. If the list warns about missing transactions or received ratings, the network has only part of the history. If the network cannot answer, choose **Try again** if the button appears. After a successful keyboard retry, focus moves to the summary above the transactions unless you moved focus elsewhere.

You can still read the Activity Log below the transactions if the network cannot answer. Its filters apply only to that log. The direction filters **All**, **Incoming** and **Outgoing** sit beside **All**, **REP** and **NIC** when they fit and below them on narrow screens.

If a REP or NIC rating is still pending, check History before trying again. The same browser keeps checking after a reload when local storage is available. While it waits for a block, it holds off another change to the same rating. You can still give NIC alongside REP or use a different REP category.

## Network rules

- You can create an identity and chat in open Waves without a custom handle or TDH. If the wallet balance is zero, choose **Get $fake6529** before **Create identity**. Allow time for your profile to appear on 6529.io. If the Network shows your identity, do not create another one.
- Under Rule 20, a regular handle needs 1,000 TDH. A wallet’s TDH counts after 30 days in your identity. Wallets imported with the identity count immediately. Names use 3 to 15 letters, digits or underscores. The form tells you when short names are unavailable. If the eligibility check fails, choose **Try again** before signing.
- Under Rule 21, you can claim a **T-** name at any level. Use 8 to 13 letters, digits or underscores after the prefix. A regular handle needs Level 6 (1,000 combined REP and TDH on the Network). Wallets count immediately. Wait seven days after each claim before changing names, even if you switch between the two kinds of name. Both claims cost $fake6529. The Handle form shows which rules apply now.
- Keep the **T-** prefix when you open a profile, send funds or mention someone. For example, **T-riverboat** and **riverboat** can belong to different people. If a pasted name is too long, the form keeps the full name so you can correct it before signing.
- If the Network can’t confirm your Level for a regular handle, choose **Try again** before signing. Under Rule 21, the form checks a **T-** name separately. You can claim it if the Network confirms you’re eligible for that name.
- Your TDH is the most REP you can give across everyone, and the most NIC. You can always lower a rating. The REP and NIC forms on profile pages show what is left, read from the 6529 Network.
- Only the wallet leaving an identity can sign to leave. Add only wallets you control. A wallet can rejoin its previous identity immediately. Before creating or joining a different identity, check the date the Network returns for that wallet. The page shows it before you sign or when you check a wallet to add.
- An identity can hold up to 16 wallets.
- If the identity has no signing rules, a join takes effect immediately when more than half of its long-standing wallets sign. With half or fewer, the join waits. Before you sign a delayed join, the page shows how many long-standing wallets you have, the wait in days and the earliest day the wallet can join after 00:00 UTC. Look for **Long-standing** in the wallet list.
- The Waiting changes list shows your identity's changes that wait, each with the day it applies, after 00:00 UTC. Any long-standing wallet of your identity can cancel one there until 23:59 UTC the day before. The fee rules above apply when you cancel. On current Desktop builds, sign with your browser wallet on the browser page. A change that couldn't apply on its day is listed under Changes that didn't apply, with the reason.
- When a join waits, the join's line under Add a wallet, in the browser that started it, says the day it applies, after 00:00 UTC, or that the wallet wasn't added. Before the new wallet signs, the request to add it gives the earliest day. After it signs, the request shows the day, or that the wallet wasn't added, only while the page it signed on stays open. If the new wallet joins or creates another identity before then, the join doesn't apply.
- The browser's key is kept in this browser's IndexedDB, and the browser won't let it be copied out. Code on this site, in this browser, can still sign with it while it is on. Turn it off on the **Control** tab to end it on the 6529 Network.
- The site limits what the browser key can sign without you. It caps the fee at 20 times the cost at the lowest Network rates, counting up to 2,048 bytes and the work limit for that operation. Above the cap, check the fee and sign with your wallet. Look for a notification for REP or NIC, or a message beside the fee when saving a profile.
- An added wallet has 23 hours to sign. 6529.io holds the first signature until then. From one browser, a wallet starts one join at a time.
- You can open a profile by Network ID (`0x` followed by 64 hex digits). For an identity with a handle, `/{chainId}` redirects to `/{handle}` and `/{chainId}/brain` to `/{handle}/brain`. The redirect preserves the tab and query parameters. It joins repeated values with commas. Without a handle, the profile stays at `/{chainId}`.

## Which builds show the Identity page

The page appears when the build sets `NEXT_PUBLIC_FEATURE_CHAIN_IDENTITY` to `true` and `NEXT_PUBLIC_CHAIN_GATEWAY_URL` to the gateway’s HTTPS origin. The switch-on falls 24 hours after `NEXT_PUBLIC_IDENTITY_FREEZE_AT`, or at `NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT` if that time comes later.

## Troubleshooting

- `Not enough $fake6529 to pay the fee.` From rule version 7, keep $fake6529 in the wallet that pays the fee. If an older app still shows **Move to identity**, do not use it. The network refuses the move and can still charge a fee.
- If your wallet reports that the Ledger signature did not match the requested address, stop and check that your wallet app and Ledger show the same address.
- `Switch your wallet app to … and try again.`: the wallet app is on another account than the one that must sign.
- `Your wallet is on …, which isn't one of …'s wallets.`: REP, NIC, votes, poll answers, wave REP and entries are signed for the identity you are signed in as, so the wallet must be on one of that identity's wallets. The **Wallets** tab checks this before you leave, add a wallet or cancel a waiting change. Switch the wallet to one of them and try again. Nothing was signed.
- `A proxy can't act on the 6529 Network.`: switch back to your own identity to give REP or NIC, vote or enter there, or to leave, add a wallet, cancel a waiting change or sign a request to add this wallet.
- `The 6529 Network is still importing identities.`: the import runs after the switch-on; try again once it is done.
- `That is more than your TDH lets you give.`: lower another rating first, or give less.
- `This wallet is too new to start a change.`: add the wallet from one of your identity's long-standing wallets. When none of your identity's wallets is long-standing yet, the page says so in place of this message, and no wallet can start a change until one is. A wallet that is too new can't cancel a waiting change either.
- A request to add a wallet doesn't show: sign in to 6529.io with the wallet being added, then open `/network/identity`.
- `Your imported profile isn't in 6529's document store yet` means the editor is waiting for the imported document. Reopen the editor after the import finishes. You do not need a second identity.
- `Your current profile on the 6529 Network can't be read`: save the profile once at `/network/identity`, then publish the site again.
