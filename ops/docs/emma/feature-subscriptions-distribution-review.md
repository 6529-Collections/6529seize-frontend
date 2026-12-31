# Review a distribution in EMMA

Use `Review` in `/emma/plans/{planId}` to export plan results. If your wallet is a subscriptions admin wallet, this step also lets you prepare and publish The Memes token distribution outputs.

## Where to find Review

- Route: `/emma/plans/{planId}?step=review`
- Step: `Review`
- Surfaces: review table, subscriptions footer (admin only), token confirmation modal

## Open the plan

1. Open `About -> Data & Developer Tools -> EMMA`.
2. Open a plan from `/emma/plans`.
3. Move to `Review` from the plan sidebar, or reopen a plan already on this step.

## Who can export and publish

- All plan users:
  - can export `JSON`, `CSV`, and `Manifold` for normal phase/component rows.
- Subscriptions admins:
  - get an extra `Public` phase row.
  - get blue **Download lists** icons on the phase and Public rows after choosing manual preparation or completing a background job.
  - get footer controls: `Change Token ID`, `Reset Subscriptions`, `Artist Airdrops`, `Team Airdrops` or `Network Museum`, `Distribution Photos`, the preparation controls, and `Publish to GitHub`.
- Admin users confirm the token ID before footer actions and subscription downloads unlock. EMMA remembers that choice in the same browser for the signed-in profile and plan.
- The first confirmation is required. EMMA prefills the first number in the plan name when available.
- **Change Token ID** starts with the current ID. Confirming replaces the saved choice. Closing the dialog keeps the current ID.

## Prepare the distribution

1. Inspect phase and component rows.
2. Export baseline results (`JSON` / `CSV` / `Manifold`) for normal rows. On narrow screens, use the **Exports** menu.
3. If you are a subscriptions admin and EMMA asks for a token ID, confirm it.
4. Check **Artist Airdrops**. Upload the artist list if needed. For Epoch 1, also check **Team Airdrops**. For the Network Museum policy, EMMA fills the Museum row when you first prepare the distribution.
5. Under **Prepare distribution**, choose a preparation mode for the confirmed token.
   - **Prepare manually** opens the phase controls. Use the blue download icon for Phase 0, Phase 1 and Phase 2 in order, then use it for Public. Click `Finalize Distribution`. You can still select **Process and Finalize** before the first manual write succeeds. A red × beside `Finalize Distribution` indicates that finalization is still needed. A green check shows it is complete.
   - **Process and Finalize** starts a background job. The preparation row shows the current step out of five, and refreshing restores progress. If EMMA couldn’t load processing status, use **Retry status check**. If authorization expires before input capture, click `Sign in to resume`. The blue **Download lists** icon appears in each phase and Public row once the job completes with matching phase inputs. The preparation row shows **Completed** with **Lists ready to download** as secondary text. The information button next to **Prepare distribution** explains both methods and the effects of resetting.
6. Once finalization completes, **Prepare distribution** shows subscription cards and wallets, and allowlist spots and wallets for each phase. The **Distribution Photos** row below it shows the photo count. Choose **Upload** to add the first photos or **View** to open an existing gallery.
7. Before publishing, check the token ID and each phase total against the lists you downloaded. For the Network Museum policy, verify that the airdrop CSV includes one Museum copy for the Safe. If any value differs, stop and reconcile the distribution.
8. In **Publish distribution**, click `Publish to GitHub` when it becomes enabled and follow its dialog.

## Check allocations and publish

- Subscription CSV downloads:
  - require admin wallet + confirmed token ID.
  - non-`Public` phase downloads: `airdrops`, `airdrops_unconsolidated`, `allowlists`.
  - `Public` phase downloads: `airdrops` only.
- `Reset Subscriptions` clears subscriber work for the confirmed token and restores both preparation choices. EMMA keeps artist and team allocations. It clears the Network Museum allocation so the next preparation can restore it. If a background step is still running, retry the reset once the step finishes.
- `Artist Airdrops` and `Team Airdrops`:
  - each row has icons for **View** (eye), **Upload**, and **Download CSV**. In the phone apps the download icon reads **Save or share** and opens the share panel. Android app versions that can save to the phone keep **Download CSV**, which saves the file to Downloads, and add **Share**.
  - the row shows wallet and token counts from the current distribution overview.
  - choose a CSV file to fill **CSV rows**, or paste rows directly. Edit the rows before uploading. The file picker accepts `.csv`, `text/csv`, and `text/plain` files up to 10 MB.
  - downloaded CSVs include an `address,count` header. File uploads accept that header or a headerless CSV. Paste only wallet-and-count data rows.
  - each line must contain exactly one valid Ethereum address and one positive integer count.
  - uploads replace the current artist/team airdrop list for the confirmed token.
  - open **CSV format** for an example. The upload dialog shows wallet and token totals after validation.
  - **View** shows the wallet and token totals and a table with full wallet addresses. Longer lists scroll beneath a fixed table header.
  - CSV download is disabled when the current phase count is zero.
- For **Airdrop Policy: Network Museum**, the **Network Museum** row replaces **Team Airdrops**. EMMA assigns one copy to the 6529 Network Museum Safe at `0x844fe526aEB99Af8A1C14064b9a3c326d4902607` when you first prepare the distribution, manually or in the background. Check that address before publishing or launching. The final distribution and airdrop CSV include this copy.
- If the address saved for the claim differs from the Safe above, stop and check the transaction history. Before launch, use **Reset Subscriptions** and prepare again only if no Museum transfer is reserved or recorded.
- EMMA blocks a reset while a Museum transfer is reserved or recorded. In [Launch](../drop-forge/feature-launch-claims-list-and-detail.md#common-scenarios), the sending operator can use **I didn’t submit** and **Confirm and release** after checking that the wallet sent nothing. If the wallet sent the transaction, use **Register transaction** with its hash. If the outcome is uncertain, keep the reservation.
- If a transfer went to a different address, stop. Give the Drop Forge admin the claim ID, transaction hash and recipient address for reconciliation. Do not send a second copy.
- If an Epoch 1 claim shows a Network Museum allocation, EMMA blocks Team airdrop uploads and publishing until the allocation mismatch is resolved.
- `Distribution Photos`:
  - accepts `jpeg`, `jpg`, `png`, `gif`, `webp`.
  - max `500MB` per file.
  - the row uses an **Upload** icon when empty and a **View** (eye) icon when photos exist. In the gallery, use **Add photos**, **Replace all**, or **Clear all**. The stacked icons on each thumbnail replace or remove that photo. **Save changes** applies the edited list, including an empty list. **Cancel** discards the edits.
  - newly added and replacement photos show a **New** label until saved.
  - selecting a thumbnail opens a larger preview with the full filename. The footer shows the file size for newly selected files and an external-link icon next to **Back to photos**.
- `Process and Finalize`:
  - requires a distribution plan, a confirmed token ID, and one phase each for 0, 1, and 2. Names like `Phase 1`, `Phase1`, `P 1`, `P1`, and `1` are equivalent, regardless of case. EMMA lists missing or duplicate phases beside the action. A phase can have zero wallets. EMMA adds Public automatically.
  - shows whether the job is running, finished, failed or waiting for you to sign in.
  - `Sign in to resume` renews the current admin's authorization for the same job. EMMA keeps the inputs and completed steps. Once inputs are saved, later processing and finalization continue without the login token.
  - snapshot inputs remain consistent across the operation. EMMA rejects conflicting uploads while the job runs. Reset clears the job between steps.
  - changed phase selections or distribution inputs require explicit reset and processing again. You can export the original plan at any time. Subscription downloads require a completed job with matching inputs.
  - if a saved active or completed job has different phase selections, processing stays disabled. Progress takes priority while the job runs. If a reset is still required after it stops, the panel shows reset guidance. A reset invalidates the old job and allows a new operation. To resume the existing job, restore the original phase selections and sign in.
- `Publish to GitHub`:
  - publishing requires a finalized distribution and at least one photo. **Airdrop Policy: Epoch 1** also requires at least one Artist or Team airdrop. **Airdrop Policy: Network Museum** requires the single fixed Network Museum copy.
  - if the button is disabled, check the **Publish distribution** row for missing requirements.
  - EMMA keeps the dialog open until publishing stops.
  - after publication, the dialog can show a message, the GitHub folder link and the files EMMA deleted or uploaded.
  - if publication fails, the dialog shows the error and a `Retry` button.

## Recover from an error

- Baseline export failures show toast errors such as `Unauthorized` or `Something went wrong, try again`.
- Check the download message for `Download failed: ...` or `Download successful`.
- Airdrop and photo viewers can show inline loading, empty, or error states without leaving `Review`.
- If the photo count fails to load, choose **Retry** in the **Distribution Photos** row.
- Reset, upload, process and publish failures show toast or inline errors.
- Correct the error before retrying. When you refresh the page, EMMA checks the current job before starting another. Downloading a completed list never repeats the write.
- CSV and image validation errors are shown before upload.
- If plan run fails, the warning bar shows `Distribution plan building failed` with `Run Analysis`. See [EMMA Distribution Plan Operations Flow](flow-emma-distribution-plan-operations.md).

## Access and export limits

- Subscriptions admin access is wallet-gated.
- Subscriptions actions always run against `The Memes` contract context.
- All counters and assets are tied to the confirmed token ID.
- For Epoch 1, EMMA tracks artist and team airdrops separately and combines them only for the GitHub publishing requirement.
- In the `Public` row, EMMA disables the `JSON`, `CSV` and `Manifold` buttons.

## Related pages

- [EMMA Index](README.md)
- [EMMA Access and Plan Management](feature-emma-access-and-plan-management.md)
- [Custom Snapshot Wallet Batching](feature-custom-snapshot-wallet-batching.md)
- [EMMA Distribution Plan Operations Flow](flow-emma-distribution-plan-operations.md)
- [EMMA Access and Plan Operations Troubleshooting](troubleshooting-emma-access-and-plan-operations.md)
- [Profile Subscriptions Tab](../profiles/tabs/feature-subscriptions-tab.md)
- [Memes Subscriptions Report](../api-tool/feature-memes-subscriptions-report.md)
- [Sidebar Navigation](../navigation/feature-sidebar-navigation.md)
- [Docs Home](../README.md)
