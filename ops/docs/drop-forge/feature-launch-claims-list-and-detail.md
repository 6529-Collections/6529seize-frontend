# Launch claims list and detail

## Overview

Drop Forge launch routes are used to initialize or update on-chain mint claims
after craft metadata is ready.

The launch surface combines:

- a paginated launch-claims queue at `/drop-forge/launch`
- an operations page at `/drop-forge/launch/{id}`
- a direct `Go to Craft` shortcut back to the paired craft claim
- on-chain claim visibility and status
- a temporary on-chain loading state before live claim status resolves
- auto-selected phase setup and updates
- artist/team/subscription/research airdrop actions
- action-completion tracking for configured claims admins, creator owner, and
  approved on-chain admins

## Location in the Site

- Queue route: `/drop-forge/launch`
- Detail route: `/drop-forge/launch/{id}`
- Landing-card entry: `/drop-forge` -> `Launch Claims`
- Header search page result: `Launch Claims` when the current wallet can access
  that section

## Entry Points

- Open `/drop-forge/launch` directly.
- Open `Launch Claims` from the Drop Forge landing page.
- Select a launch claim row to open `/drop-forge/launch/{id}`.
- Follow the craft-to-launch prompt from a published craft claim.

## Launch a claim

1. Open `/drop-forge/launch`.
2. The queue loads claim cards in pages of five.
3. Review each card:
   - claim number
   - season
   - edition size
   - name
   - primary status
   - `Auto Launch` below the primary status when there is a saved automation plan
4. Select a row to open `/drop-forge/launch/{id}`.
5. On the claim-detail page, review:
   - page header shortcuts (`Back to Launch list`, `Go to Craft`)
   - timeline row and primary status (`Checking Onchain`, `Pending Initialization`, `Live`, and related states)
   - media preview
   - details
   - traits
   - Arweave links
   - on-chain claim state
   - `Automatic launch progress` below the on-chain claim when a plan exists.
     The panel starts collapsed each time you visit or refresh the page.
     While automation is armed or running, the pill shows Phase 0 setup
     progress or, once setup is complete, the mint opening time until mint
     opens. Paused and blocked launches show their current status, and pending
     manual work takes priority. The header shows a retry time while a future
     retry is scheduled. Expand the panel to see blockers, automation
     controls, and phase statuses.

     Phase 0 setup starts collapsed and shows how many steps are complete.
     Expand any phase to see its checklist and transaction links.

     If Drop Forge is waiting for a manual transaction you already sent,
     choose **I sent the transaction**, paste its hash, and select **Record
     transaction**. Use **Clear wallet hold** if you closed or rejected the
     wallet prompt before sending.

     If Drop Forge captured the hash and recording failed, choose **Retry
     recording**. Use **Use a different transaction hash** if the captured
     hash needs correction. If the original is already recorded, check its
     status in the panel. If an airdrop needs category review, open its
     **Review transaction** entry and record the same hash with the correct
     airdrop category.

6. If metadata has not been published yet, follow the inline `Craft #{id}` link
   and finish the craft workflow first.
7. If metadata is published, the detail page can briefly show `Checking
Onchain` while live claim state loads, then auto-selects a launch tab:
   - `Phase 0 - Initialize Claim` before initialization
   - the first scheduled phase whose end time has not passed after
     initialization
   - `Airdrop to Research` after all scheduled phases have ended
8. Use the tab grid to switch between:
   - `Phase 0 - Initialize Claim`
   - `Phase 1`
   - `Phase 2`
   - `Public Phase`
   - `Airdrop to Research`
9. For the selected launch phase, review remaining editions, price, merkle-root
   data, and phase window fields, then run the initialize/update action.
10. Run phase-specific airdrops when those sections are populated.

For claims with a saved automation plan, each manual phase transaction shows
its own status and transaction link. For claims that use the manual flow
without a saved plan, follow progress in the transaction dialog.
`Submitted` means the wallet returned a hash. Once Ethereum includes the
transaction, the row shows its confirmation count, for example
`On-chain · 4 of 6 confirmations`. Initialization and airdrops normally
require six confirmations. `On-chain · verifying` appears when the count is
unavailable or the final checks are running. A manually initialized claim
shows `Initialized manually` once Drop Forge verifies its transaction. The
row also shows the transaction link and any
verification error. A verified manual Research airdrop shows
`Waiting for finalized supply` until Drop Forge can verify the indexed
total at or after the receipt block. Pausing automation leaves this
verification active.

The manual phase controls sit below the automation panel and remain available to
authorized operators when automation is blocked, subject to the existing
transaction safety checks. In the panel, `Retry now` requests another attempt at
the blocked group after the wallet issue is corrected and while the execution
window permits. `Pause automation` pauses future automated work.
`Resume automation` lets the schedule continue.

## Reports to the Drop Forge Ops wave

Drop Forge posts one setup summary per completed phase, with the transaction
links and actual airdrop counts. It reports blockers separately. If a phase
stalls after some transactions are verified, the wave can also show the
verified work so far.

At 17:15 the following day, the dedicated operations wave receives one readonly
post-mint preview. Normal previews are untagged; verification warnings alert once
without recalculating. Research and optional Pay Artist become eligible at 18:00
and perform fresh finalized RPC/database accounting checks. Both counts, comparison
block, indexing progress and retry eligibility appear in the action timeline.
Disagreement keeps work outstanding with 1/5/15-minute retry backoff. A successful
receipt still needs verified delivery and indexed finality before completion.
Existing mint-announcement waves receive none of these reports.

## Default phase schedule

The default windows use `Europe/Athens` wall time, including daylight saving:
Phase 0 17:40–18:20, Phase 1 18:30–18:50, Phase 2 19:00–19:20, and
public 19:20–17:00 the next day. Initialization and Phase 0 allocations precede
17:40. Phase 1 subscriber allocations belong in 18:21–18:30; Phase 2 and public
subscriber allocations belong in 18:51–19:00. The existing Phase 2 tab groups
those two subscription lists. On-chain windows are editable; use the configured
windows when operating a claim. Craft Launch uses these defaults for the automated
plan; Launch exposes progress and transaction recovery controls.

## Common Scenarios

- Queue browsing:
  - Use pagination when more than five launch claims exist.
  - Open a specific claim by ID from the queue or direct URL.
- Craft handoff:
  - Use `Go to Craft` from launch detail whenever you need to inspect or edit
    the paired craft claim.
- Metadata-only on-chain update:
  - When the on-chain claim still points at older metadata, the page shows a
    metadata-update block with `On-Chain Metadata`, `Updated Metadata`, and an
    `Update On-Chain` action.
- On-chain status loading:
  - After published metadata is available, launch cards and the claim timeline
    can show `Checking Onchain` with a loading indicator until the live claim
    record finishes loading.
  - Once loading finishes, the status resolves into initialization, live,
    update-needed, or diverged state.
- Phase initialization:
  - Start with `Phase 0 - Initialize Claim`.
  - After initialization, `Phase 1`, `Phase 2`, and `Public Phase` become
    available in phase selection.
- Phase auto-selection:
  - Before initialization, or when no phase schedules are available yet, the
    detail page opens on `Phase 0`.
  - After initialization, the page opens on the first scheduled phase whose end
    time has not passed yet.
  - After all scheduled phase windows have ended, the page opens on
    `Airdrop to Research`.
- Phase updates:
  - Adjust price and start/end windows for the selected phase.
  - Review merkle root and address/spot counts for allowlist phases.
- Airdrops:
  - For a claim with **Airdrop Policy: Network Museum**, Phase 0 shows a
    separate **Network Museum** action for one copy. After initialization,
    choose **Airdrop Network Museum x1**. The row shows the wallet saved during
    [EMMA preparation](../emma/feature-subscriptions-distribution-review.md).
    If the airdrop is verified and its completion still needs saving, choose
    **Save Network Museum completion**.
  - `Phase 0` can expose `Artist Airdrops` and `Team Airdrops` with separate
    address/total summaries.
  - Subscription airdrops can appear per phase with address-count and total
    airdrop summaries.
  - Selecting `Phase 2` can show both `Phase 2 Subscription Airdrops` and
    `Public Phase Subscription Airdrops`.
  - Launch-authorized wallets can get `Completed` toggles beside artist, team,
    subscription, and research airdrop sections when the backend exposes
    tracked action names.
  - Before opening the wallet, Launch reserves the recipients for that
    airdrop. This also applies with automation off. Another admin can send a
    different batch while yours is pending.
  - **Awaiting wallet** means a batch is reserved. Hash recovery stays hidden
    while your wallet is asking for approval. If the approval screen gets
    stuck, close the wallet prompt and check wallet history before reloading
    Launch to open the recovery controls. If you already sent it and
    the hash is missing, use **Register transaction** with the sending
    wallet. After a reload, Launch retries each locally saved hash. If one
    registration fails, that batch stays reserved and the others keep updating.
    If you entered the wrong hash, check the wallet history and register the
    correct one. The batch stays reserved while Launch verifies it.
  - If you closed the wallet without sending, dismiss any remaining wallet
    prompts and check the wallet history. Only the sending operator can choose
    **I didn’t submit** and **Confirm and release**, including after reopening
    Launch when the tab closed before the wallet responded. Drop Forge checks
    the wallet’s pending and confirmed transaction counts before releasing the
    batch. If the wallet reported a possible submission or you see a
    transaction in the wallet history, use **Register transaction** with its
    hash.
  - If you used Speed Up or Cancel, Launch tries to register the replacement.
    You can also open **Transaction recovery**, choose
    **Register a replacement transaction**, and paste the new
    hash. Launch checks that it replaced the original transaction. A speed-up
    must send the same airdrop. A cancellation must be verified on-chain before
    anyone retries. If verification fails, the batch stays reserved.
  - **Submitted** means the wallet returned a hash. Launch retries registration in
    the background while Ethereum providers catch up. The explorer link is
    available immediately. **On-chain · verifying** means a successful receipt
    is visible and Launch is still verifying the batch. **Transaction verified**
    means the batch is complete. If the receipt shows a revert, Launch shows
    **Transaction reverted**. Launch keeps **Submitted** after the first
    receipt timeout. After a second failed check, or if the Ethereum provider
    returns another error, it shows **Needs review** and keeps checking.
    Check your wallet history and use **Transaction recovery** if you have a
    replacement hash. The batch stays reserved until the outcome is verified.
  - You can retry after rejecting the wallet prompt, a known failure before
    submission (such as a network mismatch), or a verified revert. If the
    outcome is uncertain, recover the transaction hash first.
  - `Airdrop to Research` uses the target edition-size delta to compute the
    research quantity.
  - The research target field defaults to `310` unless the claim max is lower;
    when live on-chain `totalMax` exists, that value becomes the active cap.
  - Entering a target above the active claim max snaps the field back to that
    cap and shows a toast explaining the limit.
  - Automatic Research becomes eligible at `18:00 Europe/Athens` the following
    day, one hour after Public minting closes. Its target is
    `min(310, Craft edition size)`, and the quantity subtracts the fresh on-chain
    total minted, including paid mints and earlier/manual airdrops. Edition 305
    with 287 minted sends 18 tokens. Craft and the on-chain maximum must match;
    a discrepancy blocks execution and alerts the operations wave.
  - If the target is already filled, automation completes Research without a
    transaction. Confirmed manual Research receipts reduce any remaining top-up.
    Completion updates the Research toggle and action timeline; transaction
    links and failures are reported to the dedicated wave. The manual target
    input remains available for manual work; automation uses the fixed capped
    target above. Pay Artist can be opted into the same 18:00 group through Launch Automation; manual payment remains available and records transaction evidence.
- On-chain actions:
  - If the authorized wallet is not currently connected, selecting an on-chain
    action opens wallet connection and continues that action after connection.
    Closing the connection dialog cancels the pending action.
  - If transaction details change while wallet connection is open, the pending
    action is cancelled so the updated values can be reviewed before retrying.
  - Wallet confirmation, submitted, success, and error states appear in a
    transaction dialog using the active action name.
  - Artist, team, subscription and Research airdrop dialogs show the total
    copies and distinct recipient-wallet count for that transaction. Research
    reflects the selected target's calculated airdrop quantity. These counts
    stay fixed while the wallet confirms and the transaction completes.
  - Submitted and terminal states can include a `View Tx` explorer link.
  - In-progress states stay open; success and error states can be dismissed
    with the close control, backdrop, or Escape.
  - Long transaction errors remain readable in a keyboard-focusable,
    scrollable status panel.
- Arweave review:
  - `Image`, `Animation`, and `Metadata` link cards support copy/open actions
    for the published Arweave targets.

## Edge Cases

- Launch access is more permissive than craft access, so a user can reach
  launch pages without being able to edit the paired craft page.
- If metadata is not yet published, launch actions are replaced with the
  craft-first prompt instead of phase controls.
- `Pending Initialization — Missing Info` appears only after the launch route
  has finished checking live on-chain state; craft routes keep using
  `Published` for the same claim.
- `Go to Craft` can still lead to a craft permission fallback if the current
  wallet may launch claims but cannot edit craft claims.
- `Phase 1`, `Phase 2`, `Public Phase`, and `Airdrop to Research` stay disabled
  until the claim is initialized.
- Completion toggles appear for configured claims admins, creator owner, and
  approved on-chain admins, and only when the
  action-tracking API returns supported action names for that claim.
- Public phase does not show merkle-root fields.
- Media preview can render image-only, animation-only, both tabs, or a missing
  state when neither asset exists.
- Airdrop sections can be visible but disabled when counts are zero or a write
  is already pending.
- Research target input values are clamped to the active claim max, so the
  field cannot stay above the current edition-size ceiling.
- Airdrop buttons also stay disabled when the matching tracked action is marked
  complete.
- The detail page can show `Loading…`, `Claim not found`, root-loading errors,
  or phase-airdrop fetch errors inline.

## Failure and Recovery

- Queue or claim-detail fetch failures show inline errors and keep the user on
  the current launch route.
- If tracked-action toggles fail to load or update, the page stays usable; retry
  once launch authorization and API access are available again. On-chain-only
  permissions are checked fresh by the mainnet API; RPC failure returns 503
  rather than retaining stale access. Launch tracking uses the backend-configured chain, including Sepolia.
- If on-chain roots or phase-airdrop data fail to load, their error messages stay
  visible above the rest of the launch content.
- Failed write operations leave the claim open so the user can adjust values and
  retry the same action.
- If the research target edition size is too high, the page resets it to the
  active cap and shows a toast with the allowed maximum.
- If metadata is missing or unpublished, return to the craft route, publish to
  Arweave, then reopen the launch claim.
- If access is denied, the route falls back to the shared Drop Forge permission
  screen and eventual home redirect.

## Limitations / Notes

- Launch access is limited to claims-admin and Drop Forge admin wallets.
- Drop Forge admins include the active creator's owner and approved on-chain
  admins. This does not grant craft access or owner-only admin-management rights.
- The signing wallet pays gas for initialize/update/airdrop operations. Approving
  an admin does not redirect mint revenue: phase initialize/update retains the
  configured `MEMES_DEPLOYER` payment receiver, and metadata-only updates preserve
  the claim's current receiver. `Pay Artist` sends ETH directly from the signing
  wallet's own balance, in addition to gas; it does not withdraw mint revenue.
  The Payment Address field shows a direct wallet address in full and with
  its checksum. When you enter an ENS name, the verified wallet appears under
  **Resolves to**. If you paste `name - 0x...`, Drop Forge looks up the ENS
  name and uses only the result of that lookup. A label that does not resolve
  leaves the recipient empty.
- Launch uses the craft claim as its content source; unpublished craft metadata
  blocks launch initialization.
- Tracked completion toggles are launch workflow metadata; they do not
  replace on-chain claim or airdrop state.
- Claim cards and launch detail use the connected chain to choose mainnet or
  Sepolia minting configuration.
- Launch actions are operational tooling; they are not public mint surfaces.

### Localization fallback debt

- Route or component: Drop Forge launch actions and the shared
  `components/common/OnchainTransactionModal.tsx` status surface.
- Untranslated surface: transaction status, transaction-link, close-control,
  and backdrop accessible names.
- Current fallback behavior: all supported locales use the canonical `en-US`
  strings while the shared modal has no local message family.
- User impact: on-chain progress and recovery remain accessible and functional,
  but the modal copy is English-only.
- Owner or follow-up issue: frontend i18n backlog.
- Expected remediation path: add one shared on-chain transaction message family
  so Drop Forge and subscription consumers localize visible and accessible copy
  together, then verify wrapping and focus behavior in every supported locale.

## Related Pages

- [Drop Forge Index](README.md)
- [Drop Forge Hub and Section Navigation](feature-drop-forge-hub-and-navigation.md)
- [Craft Claims List and Detail](feature-craft-claims-list-and-detail.md)
- [Drop Forge Craft-to-Launch Flow](flow-drop-forge-craft-to-launch.md)
- [Drop Forge Access and Claim Operations](troubleshooting-drop-forge-access-and-claims.md)
- [Docs Home](../README.md)

## Coordinated automation

The page shows the durable automated action timeline and transaction links.
Manual writes acquire a backend lease before the wallet prompt. Their hashes
are registered for confirmed reconciliation; the worker credits completed
allocations and runs only the remainder. Automation also marks completed airdrop
groups in the existing controls. Pause/resume uses revision checks and cannot
cancel signed transactions. If the wallet outcome is unknown, check your
wallet and record the hash if it sent the transaction. Transactions sent
outside these controls require their evidence supplied separately.

## Recover a stuck automatic transaction

The transaction recovery panel shows the operational wallet, nonce, deadline,
original and replacement transaction links, and the exact action allocations.
Choose **Speed up transaction** while its execution window remains valid, or
**Cancel pending transaction**. Review the explanation and confirm the request.
You can also supply an existing replacement/cancellation hash for verification.

Recovery runs in the background. The wallet stays reserved until finalized chain
evidence proves which transaction won. A cancellation request can lose to the
original transaction; a late successful original is credited and never replayed.

A successful cancellation or reverted action leaves allocations outstanding.
**Retry outstanding action** is available within the original window. After all
minting closes, **Deliver outstanding allocations after minting** requests a
reviewed delivery. Neither operation credits recipients until execution is proven.
Unknown evidence or changed claim configuration keeps the operation blocked.
In staging, `@drops6529` posts signed reports to **Drop Forge Ops**. Open a
report's Signed Posts proof to verify the author. Failure reports tag
`@dropforgeops`.

## Automatic phase groups

The automatic timeline groups opening initialization, artist/team and Phase 0
airdrops together, then each phase update with its subscriber airdrops. Public
configuration, metadata updates and post-mint Research have separate groups.
Every action checks its own readiness: matching on-chain configuration and
confirmed manual deliveries show **Skipped — already completed on-chain**.
A failed funding, permission or initialization check shows the error on that
action and retries automatically while its execution window remains open.
An earlier failed or expired action does not stop later groups from checking
readiness. Outstanding deliveries remain visible and are never assumed complete.

New Auto Launch plans airdrop subscriptions in the same wallet order as manual
Launch. Phase 2 subscriptions are delivered first during the Phase 2 transition.
Public subscriptions use the cards left after Phase 2 confirms, in separate
transactions. **Partially fulfilled** shows how many requested cards went
unfilled. **Skipped · sold out** appears on phase configurations and subscriber
batches skipped after a confirmed sellout. The Completed toggles still track
full delivery for each subscription group.

Wave reports include successful transactions and their links, each failed attempt
and error, and detected-complete skips. Missed windows are reported once and
need operator reconciliation. An uncertain signed transaction still holds the
operational nonce until its winner is proved; explicit Pause still stops new
work. Research waits for outstanding fixed allocations to be reconciled.
Manual airdrop completion requires actual confirmed mint events matching the
recipient addresses and quantities; toggles or total supply alone are not proof.

For an accepted automated launch, manual phase controls display its saved UTC
windows. Calendar updates do not move an active launch. Before any saved launch
exists, defaults follow the bundled Athens calendar, including DST.
