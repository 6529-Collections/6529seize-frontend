# NFT Transfer

## Overview

- Transfer lets an owner send NFTs to one destination wallet.
- Two entry paths:
  - batch transfer from `/{user}/collected` (desktop),
  - single-token transfer blocks on supported detail routes.
- Both paths use the same recipient picker and on-chain status modal.

## Location in the Site

- `/{user}/collected` (batch transfer mode)
- `/the-memes/{id}` when `focus=your-cards`
- `/meme-lab/{id}` when `focus=your-cards`
- `/6529-gradient/{id}`
- `/nextgen/token/{token}` and `/nextgen/token/{token}/{view}` (`About` view only)

## Entry Points

- On `/{user}/collected`, click `Transfer` in the filter row.
- On supported detail pages, use the local `Transfer` block.
- If disconnected, transfer opens wallet connect first, then continues into transfer mode/modal after connection.

## Availability Rules

- Batch transfer on `/{user}/collected` shows only when all are true:
  - viewport is not mobile (`window.innerWidth > 750`),
  - connected wallet matches at least one wallet on the viewed profile,
  - current collected native-card result has at least one card.
- Batch transfer selection is for native collected cards. Network cards are not selectable.
- Single-token transfer blocks show only for owner context:
  - The Memes and Meme Lab: `Your Cards` tab with owned balance.
  - 6529 Gradient: connected wallet equals token owner.
  - NextGen token: connected wallet equals token owner, and current token view is `About`.
- Single-token transfer blocks are hidden on mobile devices.

## User Journey

### Batch Transfer (`/{user}/collected`)

1. Click `Transfer` to enter transfer mode.
2. Card tiles switch from link navigation to selection behavior.
  - Selectable cards show a plus control.
  - Non-transferable cards show `Not owned by your connected wallet`.
  - While transferable balances are loading, card overlays can show `Loading`.
3. For ERC-1155 cards, set quantity up to connected-wallet transferable balance.
4. Use the sticky bottom panel to:
  - review selected count,
  - expand item list for per-item quantity edits and removal,
  - click `Continue` to open modal review,
  - click `Cancel` to clear selections and exit transfer mode.
5. In `Review transfer`, check each artwork, token ID and quantity.
   - Search by handle, ENS or wallet address. Search starts at three characters.
   - Check the profile picture, handle, level and TDH. Select a profile and check the full destination address. Use `Change` to search again.
   - An exact wallet address with one matching result can select the profile and wallet automatically.
   - A `.eth` name can select a wallet automatically only if it resolves on Ethereum to a wallet of the single matching profile. Otherwise, check the full addresses in the results. A note explains if the lookup failed, the name did not resolve or it resolved to another address.
   - A profile with one wallet can select that wallet automatically. If the profile has several wallets, select the destination. `Transfer` stays disabled until a wallet is selected.
6. Click `Transfer`. Check the destination and quantities in your wallet before signing. Transfers are irreversible.
7. Keep the dialog open during signing and confirmation. You cannot close it while a transaction is pending.
   - The receipt shows the recipient, destination wallet and artwork quantities. You can copy the full destination address. The extension or token contract identifies the origin of an ERC-1155 group.
   - For multiple transactions, each group shows its own status and any error details. `View transaction` opens the explorer when a transaction hash and explorer are available.
8. After all transactions finish, click `Done`.
   - At least one success: selected items are cleared and collected transfer mode exits.
   - If every transaction fails, you can retry with the same selection.

### Single-Token Transfer (Detail Pages)

1. Open a supported token detail page and use the local `Transfer` block.
2. For ERC-1155 tokens (The Memes, Meme Lab), adjust quantity before submission.
3. Submit through the same recipient and transaction-status modal flow.

## Common Scenarios

- Move mixed NFTs from one collected profile view to one destination wallet.
- Send partial ERC-1155 quantities from The Memes or Meme Lab detail pages.
- Start transfer while disconnected, connect wallet, then continue without re-opening flow.
- Enter an exact wallet, or a `.eth` name that resolves to the one match, and auto-fill the recipient.
- Retry a fully failed batch without rebuilding selections.

## Edge Cases

- In transfer mode, profile-owned quantity and connected-wallet transferable quantity can differ.
- Some cards can be selectable while others stay blocked in the same view.
- If connected wallet disconnects during collected transfer mode, transfer mode and selections are cleared.
- `Continue` is unavailable until at least one item is selected.
- Recipient search with fewer than 3 characters shows a typing prompt instead of results.

## Failure and Recovery

- Missing client or wallet readiness returns:
  - `Client not ready. Please reconnect.`
  - `Wallet not ready. Please reconnect.`
  - `Wallet does not support writeContract.`
- Missing or invalid destination wallet returns `Invalid destination wallet. Please choose another wallet.`
- Simulation failures, user rejection, or on-chain failures mark rows as `Error` with row-level details.
- For partial success, close the modal and start a new transfer for remaining items.

## Limitations / Notes

- Transfers are signed by the connected wallet only.
- One submission targets one destination wallet.
- ERC-721 transfers submit one transaction per token.
- ERC-1155 transfers batch by contract and origin group where possible.
- Transfers are irreversible once submitted on-chain.

## Related Pages

- [Media NFT Index](README.md)
- [Collected Tab and Transfer Controls](../../profiles/tabs/feature-collected-tab.md)
- [Profiles Index](../../profiles/README.md)
- [Media Index](../README.md)
- [NFT Balance Indicators](feature-balance-indicators.md)
- [NextGen Token View](../../nextgen/feature-token-media-rendering.md)
