# NFT transfer

You can send one or more NFTs to one destination wallet. The connected wallet signs each transaction. If you need to connect, follow the wallet prompt to continue.

## Select cards from your profile

1. Open the [Collected tab](../../profiles/tabs/feature-collected-tab.md) at `/{user}/collected`. The filter row shows `Transfer` when the window is wider than 750 pixels, the connected wallet belongs to that profile and the current results include at least one native card.
2. Click `Transfer`. Cards now let you select them with the plus button. Network cards are unavailable for transfer.
3. Check the [balances](feature-balance-indicators.md). A card can show `Loading` while the site checks your balance. If it says `Not owned by your connected wallet`, check which of your wallets holds that card. You can transfer only the copies that the connected wallet owns.
4. Select at least one card to enable `Continue`. Expand the bottom panel to review the count, adjust ERC-1155 quantities or remove cards.
5. Click `Continue` to review the transfer. Clicking `Cancel` in the bottom panel or disconnecting the wallet clears your selection and exits transfer mode.

## Select one NFT from its page

On desktop, use the `Transfer` control on the NFT page. The control appears when the connected wallet owns the NFT. On The Memes and Meme Lab, choose how many copies to send.

| Collection | Where to find the control |
| --- | --- |
| The Memes | `Your Cards` on `/the-memes/{id}?focus=your-cards` |
| Meme Lab | `Your Cards` on `/meme-lab/{id}?focus=your-cards` |
| 6529 Gradient | `/6529-gradient/{id}` |
| [NextGen](../../nextgen/feature-token-media-rendering.md) | `About` on `/nextgen/token/{token}` or `/nextgen/token/{token}/{view}` |

## Choose the recipient

1. In `Review transfer and select recipient`, check the artwork, token ID and quantity for each NFT.
2. Search by handle, ENS name or wallet address. Results appear after three characters. Check the profile picture, handle, level and TDH. Use `Change` to search again.
3. Check the full destination address. If the profile has several wallets, choose the wallet to receive the NFTs. The `Transfer` button stays disabled until you or the site select a wallet.

When a profile has one wallet, the site can select it automatically. An exact address with a single matching result can also select the wallet. A `.eth` name can select a wallet only if the name resolves on Ethereum to a wallet of the single matching profile. Otherwise, the results show full addresses. A note explains whether the lookup failed, the name did not resolve or it resolved to another address.

## Sign and check the receipt

1. Click `Transfer`. Check the destination and quantities in your wallet before signing. Transfers are irreversible.
2. Follow the wallet prompts and keep the tab open. Each ERC-721 token needs its own transaction. The site groups ERC-1155 tokens by contract and origin when possible. You cannot close the dialog while a transaction is pending.
3. The receipt shows the recipient, the full destination address and the artwork quantities. You can copy the address. For ERC-1155 groups, `Originator` lists a separate address. `Contract` refers to the minting extension. `NFT contract` refers to the collection contract. Each group shows its own status. Use `View transaction` to open the explorer when a transaction hash and explorer are available.
4. Once all transactions finish, click `Done`. If any succeeded, the Collected tab clears the selection and exits transfer mode. If every transaction failed, you can retry with the same selection.

## If a transfer fails

- For `Client not ready. Please reconnect.` or `Wallet not ready. Please reconnect.`, reconnect the wallet.
- For `Wallet does not support writeContract.`, use a wallet that supports contract writes.
- For `Invalid destination wallet. Please choose another wallet.`, check the recipient and select the intended wallet again.
- If you see `Checks could not finish. Try again.`, check the wallet address, selected cards and quantities. A failed simulation, a rejected request or an on-chain failure shows `Error` with details for that transaction.
- If only some transactions succeeded, check the receipts and start a new transfer for the remaining items only.
