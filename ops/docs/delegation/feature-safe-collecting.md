# Safe Collecting

Parent: [Delegation](README.md)

## Overview

`/safe-collecting` is **Safe Collecting**, the landing page for
6529's wallet safety system. It replaces the old contract-centred "Delegation
Center" landing with a collector-centred page that explains the whole system
and links to the tool for each step.

The promise: keep NFTs in a vault that never connects to anything, use 6529
from a hot wallet, and let consolidation, delegations, airdrops and
subscriptions keep working as if every wallet were one.

## Location in the Site

- Route: `/safe-collecting`
- `/delegation/delegation-center` permanently redirects here, preserving query
  parameters and section anchors such as `#safe-setup`.
- All tools and FAQ articles use `/safe-collecting/...`; old `/delegation/...`
  URLs permanently redirect to their corresponding new pages. The former
  `/about/nft-delegation` landing also redirects to this hub.
- Page heading and browser title: `Safe Collecting`
- Top tab in the delegation menu, the About contents and sidebar, the Tools
  index and the About NFT Delegation page all label it `Safe Collecting`.
- Forms that link back say `Back to Safe Collecting`.

## Sections

1. **Header**: the promise, a note that the page cannot move NFTs (before the
   identity move's switch-on it says the page is built on the open-source
   NFTDelegation contract; after it, that your delegations and consolidations
   live on the 6529 Network), a `Set up your wallets` button
   (jumps to `#safe-setup`) and a `Check a wallet` link. A diagram shows the
   social and transaction wallets above the vault ("mints for the vault",
   "manages the vault"), the vault ("never connects to anything", "airdrops
   land here") and an optional old wallet, all inside one collector.
2. **Your wallets, each with one job** (`#safe-roles`): the Three Address
   Protocol roles, each with a temperature dot and chip, and what it holds,
   what it connects to and what it does on 6529:
   - Vault: ice-cold; a SAFE or a hardware wallet; holds NFTs; never connects.
   - Transaction wallet: warm; a hardware wallet; buys, sells and trades; acts
     as the vault's Delegation Manager.
   - Social wallet: hot; any wallet app; holds no NFTs; signs in, votes, posts
     and pays for subscriptions.
   - Old wallet: optional; a burned or exposed address kept for its TDH.
3. **What it does for you** (`#safe-benefits`): NFTs stay cold; everything
   counts as one; a hot wallet you can lose; mint with the vault's
   eligibility; airdrops land in the vault; one profile, any wallet.
4. **Your setup** (`#safe-your-setup`): see below.
5. **Set it up** (`#safe-setup`): two tabs.
   - `Starting fresh` (recommended; three wallets is enough): create three
     wallets; from the vault, sign once (ENS name and Delegation Manager);
     combine the wallets with the guided setup (the manager signs for the
     vault); optionally delegate minting to the social wallet; check where
     airdrops land; optionally lock the vault.
   - `Already collecting`: combine the wallets you use (up to four, including
     old addresses); move your best NFTs to a vault; appoint a manager for the
     vault; review who can act for your wallets in the Wallet Checker.
     Every step links to the tool that does it. Long translated action labels
     wrap on narrow screens, including the main setup link and wallet-connect
     button, keeping the full action readable.
6. **Common tasks** (`#safe-tasks`): combine wallets, appoint a manager, let a
   wallet mint for another, choose where airdrops go, set the primary address,
   lock or unlock a wallet, remove a wallet or delegation, check any wallet.
   A `Worth knowing` box explains what a manager can do (anything in the
   vault's name; expiry does not limit it; revoking it does not undo what it
   registered), what expiry dates mean, and that every combined wallet can
   sign in as the profile.
7. **Learn more** (`#safe-learn`): the Three Address Protocol guide, the
   consolidation guide, Using a SAFE, and the FAQ.
8. **All tools** (`#safe-tools`): the original Delegations, Consolidations
   (with Guided Setup) and Delegation Management cards, and Manage by
   Collection.

Links with a hash (for example `#safe-setup`) scroll to and focus that
section's heading.

## Your Setup

- Disconnected: a prompt and a `Connect Wallet` button.
- Connected: the connected profile's consolidated wallets (or just the
  connected wallet), each with TDH, `Connected` and `Primary` badges, and
  facts read from `GET /api/delegations/{wallet}`:
  - `Managed by …` / `Manages …` (use case 998; expiry is ignored, as on
    chain)
  - `Can mint for …` (use cases 1 and 2, unexpired)
  - `Airdrops go to …` (use case 3, unexpired)
- A checklist: wallets combined; a wallet has a manager; a wallet can mint
  with another's eligibility. Missing items link to the right tool.
- Loading shows `Checking your wallets…`; a failed read shows an error with
  `Try Again`.

## On the 6529 Network

When identities live on the 6529 Network (the chain flows are on and the
identity move's switch-on has passed, `useChainIdentityActive()`), the page
switches to the network setup. Copy comes from the
`safe-collecting-network` namespace (`safeCollectingNetwork.*`):

- The lead, the vault's role and the figure say the vault connects once, to
  join your identity. The transaction wallet is "part of your identity", not
  the vault's manager. `Check a wallet` reads `Check a wallet's NFTDelegation
  records`.
- `Set it up`, Starting fresh: create three wallets (a hardware-wallet vault:
  a SAFE can't sign on the 6529 Network yet), create your identity from your
  social wallet, add your transaction wallet and vault at
  `/network/identity`, optionally register a minting delegation for your
  identity, and check where airdrops land. Already collecting: check your
  identity, move your best NFTs to a vault, add any missing wallet, and review
  your delegations. Delegation steps link to
  `/safe-collecting#chain-delegations` (the Delegations on the 6529 Network
  panel).
- `Common tasks`: add a wallet, let a wallet mint for you, choose where
  airdrops go, revoke a delegation, remove a wallet (it leaves by signing for
  itself; 6529.io doesn't remove an identity's other wallets), and check
  NFTDelegation records.
- `Worth knowing`: every identity wallet signs for it; never add a wallet whose
  key may be compromised (advice only: 6529 can't tell); a wallet leaves by
  signing for itself, and 6529.io doesn't remove an identity's other wallets, so
  keep every key safe; an identity delegation covers every wallet, the vault
  included; expired delegations count for nothing.
- `Your setup` lists the profile's wallets and one item pointing to the
  identity page (`Open your identity`), with no done state: the page is the
  source of truth for the identity's wallets. The per-wallet manager,
  minting and airdrop lines and the manager and minting checks come from
  NFTDelegation and are left out; a line points to Delegations on the 6529
  Network.
- `All tools`, and every NFTDelegation tool page in the Delegation Center
  (register forms, Delegation Manager, consolidation, guided builder, primary
  address, the collection pages and the Wallet Checker), show an
  `NFTDelegation contract tools` box: records made there no longer count for
  6529, NextGen mints still read its delegations, and anyone can keep using
  the contract. The tools keep working.

Without the chain flows the page is unchanged.

## Capacitor iOS

Subscription wording is omitted when NFT purchasing is hidden
(`useNftPurchasingVisibility`): the lead, the social wallet's role and the
airdrops benefit switch to versions without subscriptions.

## Localization

- Copy is message-backed in `i18n/messages/safeCollecting.en-US.json` and
  `i18n/messages/delegationTapGuide.en-US.json`, including the All tools cards,
  the menu labels and the page metadata.
- Safe Collecting and the TAP Guide have complete dictionaries for `en-US`,
  `en-GB`, `fr-FR`, `es-ES` and `de-DE`, including safety warnings and metadata.
- The collector guide, design explanation and signing-order simulator at
  `/network/tdh/consolidation` use the same five locales. Dynamic wallet limits,
  activation dates and simulator values still come from the existing settings
  and interpolation paths.
- Other delegation tools and legacy FAQ articles retain their existing locale
  coverage; these dictionaries do not translate all delegation forms.
- Guided consolidation instructions wrap full wallet addresses inside their
  cards on narrow screens, including a 375px viewport.

## Source

- `components/delegation/safe-collecting/`
- `components/delegation/DelegationCenter.tsx` (`embedded` mode for All tools)
- `components/delegation/DelegationCenterMenu.tsx`
- Product brief and verified contract facts: tracked in
  6529-Collections/6529seize-frontend#4214.
