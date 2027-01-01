# Craft Claims List and Detail

## Overview

Drop Forge craft routes are used to prepare claim assets and metadata before a claim can be launched on-chain.

The craft surface combines:

- a paginated claim queue at `/drop-forge/craft`
- a claim-detail editor at `/drop-forge/craft/{id}`
- a direct `Go to Drop` shortcut when the claim is already attached to a wave drop
- media upload and replacement controls
- source URL cards with copy/open actions for image and animation assets
- traits and core-info editing
- Arweave publishing
- asynchronous `Launch` and metadata-only `Update Claim` controls
- craft-focused status pills that stay on publish state until you move into the launch workflow
- distribution-photo review

## Location in the Site

- Queue route: `/drop-forge/craft`
- Detail route: `/drop-forge/craft/{id}`
- Landing-card entry: `/drop-forge` -> `Craft Claims`
- Header search page result: `Craft Claims` when the current wallet can access that section

## Entry Points

- Open `/drop-forge/craft` directly.
- Open `Craft Claims` from the Drop Forge landing page.
- Select a craft claim row to open `/drop-forge/craft/{id}`.
- Open a claim-detail URL directly when you know the claim ID.

## User Journey

1. Open `/drop-forge/craft`.
2. The queue loads claim cards in pages of five.
3. Review each card:
   - claim number
   - name
   - media-type pill
   - primary status pill
   - `*image missing` warning when only animation media exists
4. Select a row to open `/drop-forge/craft/{id}`.
5. On the claim-detail page, review and edit these sections:
   - page header shortcuts (`Back to Craft list`, optional `Go to Drop`)
   - `Image`
   - `Animation`
   - `Core Information`
   - `Metadata`
   - `Arweave`
   - `Distribution`
6. Save claim changes section by section.
7. When the claim is in a publishable state and no draft edits are pending, use `Publish to Arweave`.
8. After publish starts, watch the status pill until it returns to `Published` and published Arweave links are available.
9. After finalizing the EMMA distribution and enabling Automatic launch, click `Launch`. Either EMMA preparation mode can produce the finalized distribution. Launch queues initialization immediately using the fixed mint calendar. If automation is blocked, Craft shows the reason and the next retry when scheduled. A Launch admin can still initialize from the Launch detail page. A temporary failure with an automatic retry shows `Retry scheduled`.
10. After saving and republishing later metadata changes, click `Update Claim`. The update preserves active mint settings and completed allocations. Unsaved edits, pending/manual work or blocked execution disable conflicting requests.

## Common Scenarios

- Queue browsing:
  - Use pagination when more than five claims exist.
  - Open the newest or relevant claim directly from its row.
  - The `Auto Launch` badge appears below the primary status for claims with a saved automation plan.
- Drop navigation:
  - When the claim already maps to a wave drop, use `Go to Drop` from the page header to open that drop directly.
- Image editing:
  - Replace the claim image with a file upload.
  - Preview the pending image before saving.
  - Use the `Image URL` or `Current image URL` card to copy the current source or open it in a new tab when the URL is valid.
- Animation editing:
  - Upload a video file.
  - Replace animation with an IPFS or Arweave URL.
  - Remove an existing animation and save that change.
  - Use `Upload from device`, `Paste link`, and `Cancel` while choosing a new animation source.
  - Use the `Animation URL` or `Current animation URL` card to copy/open the current source when available.
- Metadata editing:
  - Update artwork title, description, external URL, and traits.
  - Save or revert pending metadata edits.
- Arweave publishing:
  - Publish image, animation, and metadata after saving draft changes.
  - Copy or open the resulting Arweave links once they exist.
  - Select `Check files` to read the published files again. If any media file exceeds 5 MB, the browser waits for you to start the check. The button never publishes a file or asks for a signature.
  - An Arweave block number confirms that the transaction reached a block. Check `Downloaded` separately. The gateway can know about a transaction before it serves the file.
  - Compare the metadata with the card and the media with their SHA-256 digests. `Not checked` means the browser has yet to run the check. `Pending` means Arweave reports that the transaction awaits a block. `Unavailable` means the browser lacks enough information to report a result.
- Claim controls:
  - `Launch` queues initialization after publication and distribution finalization when **Automatic launch** is on.
  - `Update Claim` appears after you publish new metadata for an initialized claim. It retains mint settings and completed allocations.
- Distribution review:
  - Inspect distribution photos and grouped phase summaries while preparing the claim for launch.

## Edge Cases

- If any craft-queue claim has `media_uploading=true`, the queue auto-refreshes every 10 seconds until uploads settle.
- Image and animation preview sections can show pending local files before the claim has been saved.
- While a local upload is pending, the source card keeps showing the current saved URL and notes that the new URL is only available after save.
- Animation links are restricted to supported IPFS or Arweave URLs for GLB/HTML style media.
- Source cards still show plain text for empty or invalid URLs, but the open action only appears when the URL passes the source link checks.
- `Publish to Arweave` stays disabled while any pending draft change has not been saved yet.
- After metadata is published, craft continues to show the claim as `Published`; launch-only statuses such as missing initialization info appear only on launch routes.
- A claim can show `Claim not found`, `Loading…`, or another inline error state before the editor renders.
- Distribution can be empty and show `No Distribution photos found`.

## Failure and Recovery

- Queue load failure shows an inline error message and keeps the user on the craft route.
- Claim-detail load failure shows an inline error message under the page title.
- If media upload or patching fails, the page shows the returned error and keeps the unsaved state so the user can retry or adjust the input.
- If publish fails, the page shows an inline Arweave error. Save or revert any remaining pending changes before retrying a temporary failure. Invalid or oversized media must be corrected first; retrying the same file cannot fix it.
- A winning submission cannot become a new craft claim until its media can be inspected successfully. Computed binary-media details need a positive file size within 250 MB (250,000,000 bytes) and a valid SHA-256 digest; images and videos need positive dimensions, and videos also need positive duration and codecs. Inspection failure does not create a claim with zero or empty placeholders.
- GLB files are checked server-side for a valid binary container during media inspection and again before animation publication. Renaming another file to `.glb` is not sufficient. This check does not guarantee scene rendering or availability of externally referenced resources.
- If access is denied, the route falls back to the shared Drop Forge permission screen and eventual home redirect.

## Limitations / Notes

- Craft access is limited to distribution-admin wallets.
- Arweave publishing is a separate step after editing; saving metadata alone does not publish the claim.
- `Launch` and `Update Claim` become available against published metadata and track asynchronous backend execution.
- Media-detail checks do not require all editable draft fields to be complete. HTML animation details remain format-only, and GLB does not require video dimensions, duration, or codecs.
- The craft editor is section-based. Different sections can have independent dirty state and save actions.
- Published links are informational. Craft `Launch` queues initialization; the Launch route retains coordinated manual operations and the execution timeline.

## Related Pages

- [Drop Forge Index](README.md)
- [Drop Forge Hub and Section Navigation](feature-drop-forge-hub-and-navigation.md)
- [Launch Claims List and Detail](feature-launch-claims-list-and-detail.md)
- [Drop Forge Craft-to-Launch Flow](flow-drop-forge-craft-to-launch.md)
- [Drop Forge Access and Claim Operations](troubleshooting-drop-forge-access-and-claims.md)
- [Docs Home](../README.md)

## Managed collaborator credits

Claims from new artwork submissions carry the initial artist roster saved at next-mint selection. Claims Builder includes only accepted collaborators; unanswered invitations do not block claim creation or publication.

Admins can edit Artist, SEIZE Artist Profile, Collab, title, description and media in Craft, as they do for other claim traits. The existing comma-separated artist and profile format is preserved. Arweave publication uses the saved claim values with normal metadata and media validation. It does not check invitations or compare the claim with the initial collaborator roster.

An admin can add an artist who did not accept an invitation. This changes the final mint metadata only: it does not accept the invitation or add the submission to that profile's accepted-collaboration lists.
