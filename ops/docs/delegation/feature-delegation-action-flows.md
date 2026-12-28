# Delegation Write Action Routes

## Overview

Write action routes under `/safe-collecting/*` register delegation state onchain.
Use this page for required inputs, query prefills, manager-launched variants,
and submit/recovery behavior.

## Location in the Site

- `/safe-collecting/register-delegation`
- `/safe-collecting/register-consolidation`
- `/safe-collecting/build-consolidation` (guided consolidation setup)
- `/safe-collecting/register-sub-delegation`
- `/safe-collecting/assign-primary-address`

## Entry Points

- From `/safe-collecting` action cards:
  - `Register Delegation` -> `/safe-collecting/register-delegation`
  - `Register Consolidation` -> `/safe-collecting/register-consolidation`
  - `Guided Setup` on the `Consolidations` card ->
    `/safe-collecting/build-consolidation`
  - `Register Delegation Manager` -> `/safe-collecting/register-sub-delegation`
- Open write routes directly by URL.
- Profile owners can select `Add another wallet` beside `Wallet Checker` in
  the profile’s `Wallet` section to open
  `/safe-collecting/build-consolidation`. This entry is hidden while a proxy
  profile is active and once the profile has 4 wallets.
- The normal `register-consolidation` form links to the guided setup.
- Open prefilled links such as
  `/safe-collecting/register-delegation?collection=<contract>&use_case=<id>`.
- From collection routes (`/safe-collecting/any-collection`, `/safe-collecting/the-memes`,
  `/safe-collecting/meme-lab`, `/safe-collecting/6529-gradient`), open incoming
  `Delegation Managers`, select one delegator, then launch manager actions.
- `assign-primary-address` has no Delegation Center action card. Open it by URL
  or from manager actions on supported collection routes.

## Route Requirements

Registration and primary-address pages show `Back to Safe Collecting` while
the wallet connection is restoring and when disconnected. The link returns to
`/safe-collecting` without requiring a wallet connection, including when a
profile is still signed in. Connected forms have a close button with the
standard tooltip, available on hover and keyboard focus.

- `register-delegation`
  - Required: `Collection`, `Use Case`, `Delegate Address`
  - Optional: `Expiry Date` (`Never` or `Select Date`). A selected date is a
    day in your own time zone, and the delegation expires at the end of that
    day (23:59:59 local). The form names your time zone and shows the exact
    expiry in local time and UTC before you sign.
  - Optional: `Tokens` (`All` or `Select Token ID`)
  - `Review before signing`, above `Register Delegation`, lists the exact
    values the wallet will be asked to sign: collection name and contract
    address, use case number and name, the full delegate address, expiry, and
    tokens. A Delegation Manager also sees the original delegator. Each value
    appears as soon as the form has it; a value that is still missing shows
    `Not set`. `Register Delegation` stays blocked until every required field
    is valid.
  - `Delegate Address` accepts a wallet address or an ENS name. An ENS name is
    resolved to its current address. A pasted `name - 0x...` value uses the
    ENS name's address, and a label that is not an ENS name is not accepted.
- `register-consolidation`
  - Required: `Collection`, `Consolidating With`
- `build-consolidation`
  - Required: 2 to 4 wallet addresses (`0x` followed by 40 hexadecimal
    characters); ENS names are not accepted
  - Each step is signed by its own wallet or by that wallet's Delegation
    Manager on `Any Collection`
- `register-sub-delegation`
  - Required: `Collection`, `Manager Address`
- `assign-primary-address`
  - Required: connected profile
  - Required: consolidation key with more than one wallet
  - Required: choose `Primary Address` from consolidation wallets
  - If profile is missing, route shows `Connect Wallet to continue`
  - If consolidation is missing, route shows
    `You must have a consolidation to assign a Primary Address`

## Input and Validation Rules

- Address fields on write forms accept `0x...` or `.eth`.
- If address resolution does not produce a valid `0x...` wallet, submit shows
  `Missing or invalid Address`.
- Write forms reject self-targeting and show
  `Invalid Address - cannot delegate to your own wallet`.
- With `Select Date`, the picker starts at the first date that ends at least
  1 hour from now. Submit rechecks the time and refuses an expiry less than
  1 hour away with `Choose a later expiry date. The delegation must stay
active for at least 1 hour after you submit.` The same rules apply to
  `Expiry Date` on the inline update form.
- `register-delegation` supports all listed use cases in the selector, but the
  UI note calls out current 6529.io support for `#1`, `#2`, and `#3`.
- `register-consolidation` shows an on-page note that TDH consolidation should
  use `Any Collection` or `The Memes`.
- The normal consolidation form explains that a consolidation holds up to 4
  wallets and that every pair of wallets registers a link in both directions,
  so every wallet signs and needs ETH for gas. The ownership link is public,
  existing profile data may be combined, and NFTs stay in their wallets. The
  block links to the guided setup.
- Opening the form leaves `Collection` unselected and `Consolidating With`
  empty. The instruction block is omitted from manager-launched forms, which
  use the delegation-manager signing path.

## Guided Consolidation Setup

`/safe-collecting/build-consolidation` (`Build a Consolidation`) plans the fewest
transactions for building or extending a consolidation: one transaction per
wallet, in a safe order.

- `Before you start` states that every consolidated wallet can sign in as the
  profile and act for it, that profiles merge permanently with the
  highest-CIC profile keeping its handle, that signing out of order
  temporarily splits the consolidation and can reduce TDH-wave votes, and that
  a wallet already in another consolidation leaves it. A tip suggests
  appointing a Delegation Manager on `Any Collection` first to keep a vault
  cold. It links to the TDH consolidation explainer, the consolidation FAQ
  article, and `Appoint a Delegation Manager`
  (`/safe-collecting/register-sub-delegation`).
- The connected wallet is prefilled, followed by the rest of its current
  consolidation from the 6529 API. Up to 4 rows are allowed. Invalid and
  duplicate addresses are flagged per row. Rows can be removed down to two.
- The route does not require a connected wallet to plan. The wallet list stays
  in place when the connected wallet changes, so each signer can connect in
  turn.
- If a listed wallet's current consolidation includes wallets that are not
  listed, the page names the wallets that will leave it.
- The page reads every direction on-chain. A direction counts when it is
  registered with use case `999` on `Any Collection` or `The Memes`.
- `Signing steps` lists one numbered step per wallet that still has links to
  register. Wallets already in the current consolidation sign first and
  joining wallets sign last; joining wallets with fewer links left sign
  earlier. A step with one link sends `registerDelegationAddress`; a step with
  several sends one `batchDelegations` transaction. Both use
  `Any Collection`, no expiry, and all tokens.
- Only the first step with links left to send is actionable, and only while
  its own wallet or a wallet that manages it is connected. Later steps show
  `Available once the earlier steps are confirmed.`; the next step asks the
  user to connect or switch to the named wallet or a wallet that manages it,
  or shows the fourth-slot hold. Confirmed steps stay numbered and show
  `Confirmed`.
- Manager signing: the page reads whether the connected wallet is the
  Delegation Manager (use case `998`) on `Any Collection` of each other
  listed wallet (`retrieveSubDelegationStatus`). The contract accepts a
  manager appointed for the registration's collection or for
  `Any Collection`, and the steps register on `Any Collection`, so a
  manager appointed only for `The Memes` cannot sign them. While the check
  loads, the next step shows
  `Checking whether the connected wallet manages <wallet>…`.
- A step the connected wallet manages is headed
  `Manager signs for <wallet>`, explains that the wallet stays cold while its
  manager signs its links, one transaction per link, and counts them as
  `<n> registrations, one transaction each`. Its button reads
  `Sign for <wallet> as its manager` and sends one
  `registerDelegationAddressUsingSubDelegation` (same collection, expiry,
  and tokens as the wallet's own registration) per selection. A step with
  several links shows `Link <n> of <total>`; once a link confirms, the same
  button sends the next one. 6529 records these links like the wallet's
  own, including their registration times, so the plan and its order do not
  change.
- A connected Safe never signs its own step, because its transaction hash
  only arrives after its co-signers approve; the page shows
  `Safes sign through a manager here. ...` above the wallet list and in that
  step, with links to `Appoint a Delegation Manager` and `Using a SAFE`
  (`/safe-collecting/faq/using-safe`).
- Groups of 2 or 3 wallets use the on-chain status only.
- A group of 4 counts only when one member has all three of its links
  registered in both directions from the activation cutoff shown for the current environment. For 4-wallet
  plans the page also reads each wallet's stored pairs
  (`/api/consolidations/{wallet}?show_incomplete=true`) for the time each
  direction was registered. Every direction between a joining wallet and
  another listed wallet must be registered from that date; an older
  registration is registered again in its signer's step, and a note explains
  that older links are registered again so they count for the fourth wallet.
  Joining wallets are those outside the current consolidation; with fewer than
  three current members listed, every wallet is joining.
- Until ten minutes after that cutoff, every step of a 4-wallet plan waits and
  shows `Available from <date>.` with that time. A note gives both times:
  four-wallet consolidations count only for links registered from the cutoff,
  and every step opens ten minutes later, a few minutes later, so no link can land
  before the start.
- Before the activation cutoff, a small note under the wallet counter gives
  the current environment's four-wallet signing opening time in UTC. You can
  prepare a plan in advance. The note disappears at the cutoff, including in
  an open tab; the step-level signing hold still lasts until the opening time.
- The page reads the maximum (4), ungated boundary (3) and cutoff from this environment’s settings. Both limits are fixed backend policy, not user-editable settings. Staging may open before production. Missing wallet limits pause guided signing and adding wallet rows until settings load or are retried. If limits are available but the cutoff is unavailable, two- and three-wallet plans continue while four-wallet signing waits.
- After a step confirms in the session, a link that 6529 has not recorded yet
  shows `Recording` and
  `Waiting for 6529 to record this link (usually about a minute).` instead of
  asking for another signature. The next step can proceed meanwhile.
- If a joining wallet already registered toward an existing member whose step
  registers back, a note warns that the consolidation may be split until the
  last step confirms.
- When a Delegation Manager signs for a joining wallet with several links, the
  step's note warns that the consolidation can be split until the last link
  confirms, which can reduce TDH-wave votes, and asks to send the links back to
  back.
- Transaction progress uses the shared transaction dialog
  (`Consolidation Step N`, or `Consolidation Step N, Link n of total` for a
  manager's link), and gas-estimation or network errors appear inside
  the affected step. On-chain status and stored registration times refresh
  every 15 seconds and after each confirmed transaction, together with the
  current consolidation.
- When every step is confirmed, the page notes that the consolidation updates
  within minutes and TDH fully updates at the next 00:00 UTC snapshot.

## Query Parameter Behavior

- `register-delegation` accepts:
  - `collection=<contract>` to preselect `Collection`. The contract must be one
    of the listed collections (any letter case). `collection=MEMES` selects
    The Memes.
  - `use_case=<id>` to preselect `Use Case`. The id must be one of the listed
    use cases, `1` to `17`.
  - Any other value is ignored: the field stays on `Select Collection` or
    `Select Use Case` and must be chosen before submitting.
- `assign-primary-address` accepts:
  - `address=<wallet>` to preselect `Primary Address` only when the wallet is
    inside the resolved consolidation key
  - If missing or not found in that key, no address is preselected

## Delegation Manager Variants

- Manager-launched actions are available from incoming `Delegation Managers`
  rows after selecting one original delegator.
- Forms launched this way show `Original Delegator` as fixed read-only input.
- On scoped collection routes (`the-memes`, `meme-lab`, `6529-gradient`),
  `Collection` is restricted to that route collection.
- `Assign Primary Address` manager action is shown only on
  `Any Collection` and `The Memes`.
- Manager `Revoke` opens a dedicated revoke form that requires `Collection`,
  `Revoke Address`, and `Use Case`.

## Feedback and Transaction States

- Action-specific submit buttons start with `Confirm in your wallet...`.
- After wallet approval, toast shows `Transaction submitted...` with a `view`
  explorer link.
- After confirmation, toast updates to `Transaction Successful!`.
- Missing or invalid form inputs show inline under `Errors`.
- Chain mismatch can surface as `Switch to Ethereum Mainnet` or
  `Switch to Sepolia Network`.

## Failure and Recovery

- If you switch accounts or disconnect on a registration or primary-address
  form, the transaction dialog closes. A transaction you already sent can
  still confirm. Check the original wallet’s activity before trying again.
- If submit does not proceed, fix every item under `Errors` and resubmit.
- If chain mismatch appears, switch wallet chain and submit again.
- If the wallet can submit but simulation fails due lock state, unlock the
  affected collection or use case from collection management and retry.
- If `assign-primary-address` is blocked by consolidation requirements,
  register consolidation first, then reopen the route.

## Limitations / Notes

- These routes submit onchain writes and need wallet confirmation.
- Final success state depends on transaction confirmation timing.
- Consolidation instructions and guided setup can follow your browser
  preferences. Some form labels and validation messages appear in English.
- Collection tables, lock controls, edit, and revoke flows are documented in
  [Delegation Collection Management](feature-delegation-collection-management.md).

## Related Pages

- [Delegation Index](README.md)
- [Delegation Center Layout and Section Navigation](feature-delegation-center-layout-and-section-navigation.md)
- [Delegation Collection Management](feature-delegation-collection-management.md)
- [Delegation Center to Onchain Actions](flow-delegation-center-to-onchain-actions.md)
- [Delegation Routes and Actions Troubleshooting](troubleshooting-delegation-routes-and-actions.md)
- [Wallet Checker](feature-wallet-checker.md)
