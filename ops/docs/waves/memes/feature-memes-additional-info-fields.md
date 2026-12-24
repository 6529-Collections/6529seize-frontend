# Memes Additional Information Fields

## Overview

The `Additional Information` step captures payout/distribution metadata and
creator context for a memes submission.

After submit, the same metadata is shown on the memes single-drop view.

If the connected profile has a primary wallet, the form pre-fills:

- `Payment Address`
- the initial `Airdrop Distribution` row (`20`)

## Location in the Site

- Memes wave route: `/waves/{waveId}`
  - submission modal `Additional Information` step
- Memes single-drop route: `/waves/{waveId}?drop={dropId}`
  - `Technical details` accordion
  - additional content sections (`Preview Image`, `Promo Video`,
    `Additional Media`, `About the Artist`, `Artwork Commentary`)

## Entry Points

- Start from memes submit controls:
  - desktop memes header action (`Submit Work to The Memes`; urgent states can
    show `Submit Meme`)
  - mobile leaderboard header action (`Drop`)
  - mobile chat floating submit button (`+`, top-right)
- Complete `Agreement` and `Artwork`, then open `Additional Information`.
- Open a submitted memes single-drop view to review rendered metadata sections.

## User Journey

Review the `Additional Action` summary first. Use `Back` to edit the checkbox
or plan in `Artwork`; see [Additional Action](feature-memes-submission.md#additional-action).

1. Review/edit `Airdrop Distribution`.
2. Review/edit `Payment`, optionally enabling `Designated Payee`.
3. Add optional `Allowlist Configuration` batches.
4. Add optional media and required text under `Supplemental Media & Commentary`.
5. Continue to `Preview` and submit.
6. Open the resulting drop to verify rendered technical/detail sections.

## Common Scenarios

- Required fields show visible `*` markers where applicable, including
  `Payment Address`, `Designated Payee Name`, `Contract Address`, `Preview`,
  `About the Artist`, and `Artwork Commentary`.
- Airdrop totals must equal `20` before `Preview`/`Submit Artwork` is enabled.
- **Add Address** moves focus to the new address field and fills in the
  remaining count. Removing a row moves focus to the next address or, at
  the end of the list, to the previous address. You must keep at least one row.
- Address inputs accept ENS input, but submission requires resolved strict `0x`
  addresses.
- Payment and airdrop address inputs show the address that will be used in
  full, checksummed (`Address used: 0x...`). In a pasted `name - 0x...`
  value, an ENS name is resolved again and the pasted address is ignored; any
  other label leaves the field without an address.
- Enabling `Designated Payee` relabels the address input to
  `Designated Payee Address *`.
- Allowlist batches can be added/removed.
- Every allowlist batch requires a strict `0x` contract address;
  `Token IDs` is optional.
- Token IDs support values like `1`, `1,2,3`, and `10-20`.
- `About the Artist` and `Artwork Commentary` are required.
- `About the Artist` auto-loads profile bio when available.
- `Supporting Media` accepts image/video uploads, up to `4` files.
- `Preview` upload is required for `Video`, `HTML`, and `GLB` submissions
  (`image/*`, including GIF).
- `Promo Video` upload is optional and appears for `HTML`/`GLB` submissions.
- Near-limit metadata counters appear once a stored value reaches
  `4500/5000` characters.
- Counters can surface for `Airdrop Distribution`, `Payment`,
  `Allowlist Configuration`, `Supporting Media`, `About the Artist`, and
  `Artwork Commentary`.

## Validation and Gating

- `Preview` and `Submit Artwork` stay disabled until all required checks pass.
- Airdrop checks:
  - each count must be a non-negative integer
  - total must equal `20`
  - any `count > 0` row must have a valid strict address
  - any valid address row must have `count > 0`
  - malformed/unresolved addresses block progress
- Payment checks:
  - payment address is required
  - payment address must resolve to a strict `0x` address
- Allowlist checks:
  - each batch contract must be a strict `0x` address
  - token ID text must match supported list/range formats
- Required text checks:
  - `About the Artist` and `Artwork Commentary` must contain text beyond spaces,
    tabs, or blank lines
  - leading and trailing whitespace is removed before signing and submitting;
    this includes non-breaking spaces, tabs, and blank lines; spaces and
    paragraph breaks within the text are preserved
- Metadata size checks:
  - each stored metadata value must stay at or below `5000` characters
  - text counters and limits use the value after removing leading and trailing
    whitespace
  - `About the Artist` and `Artwork Commentary` show inline over-limit errors
  - any over-limit metadata value blocks `Preview` and `Submit Artwork`
- Media checks:
  - required `Preview` upload must exist for `Video`/`HTML`/`GLB`

## Edge Cases

- `Designated Payee Name *` shows an inline required error when blank.
- Current submit gating does not block on an empty designated payee name.
- Invalid token ranges like reversed ranges (`20-10`) block progress.
- If profile bio is unavailable, `About the Artist` starts empty.

## Single-Drop Rendering

- `Technical details` renders only when parsed metadata contains at least one of:
  - payment address
  - valid airdrop entries (`count > 0`)
  - allowlist batches with contract address
- `Technical details` includes copy actions for payment/airdrop/allowlist
  addresses.
- `Preview Image`, `Promo Video`, `Additional Media`, `About the Artist`, and
  `Artwork Commentary` each render only when data exists.
- A marked additional action displays its saved plan in a separate
  `Additional Action` section. If no plan was provided, the section says so.
  This does not infer a plan from artist bio or commentary.
- While the saved plan loads, the section shows a loading message. If loading
  fails, use `Retry loading plan`. A failed request does not mean no plan exists.
- `Additional Media` shows at most `4` items.
- Supporting and promo videos show an available preview frame before playback.
  If a preview is not available yet, a video icon marks the playable area.
  `Additional Media` loads only the small preview image until you press Play;
  viewing the section does not download the original video.
- Click or tap `Preview Image` or an image in `Additional Media` to open the
  [image viewer](../drop-actions/feature-image-viewer-and-scaling.md), with zoom,
  download, open-original, and fullscreen controls where supported. Desktop
  hover and keyboard focus also reveal quick actions on the image.
- `Promo Video` and supporting videos keep inline playback and fullscreen
  controls, with download and open-original actions. Formats that cannot open
  directly in the browser, such as MOV, offer download instead.

## Failure and Recovery

- Missing required fields keep `Preview` and `Submit Artwork` disabled.
- If a metadata counter goes over limit, shorten the affected text or remove
  extra airdrop, allowlist, or media data until the section drops back under
  `5000`.
- Failed supplemental uploads can be removed and retried.
- Submission/signing/API errors keep modal state open so users can retry.
- If an over-limit payload still reaches submission, the app shows an error
  toast naming the offending metadata sections and does not continue.
- If stored `additional_media` JSON is malformed, preview/promo/media sections
  do not render.
- `About the Artist` and `Artwork Commentary` can still render because they are
  stored as separate metadata keys.

## Limitations / Notes

- Prefilled payment/airdrop values remain editable.
- ENS input is accepted in payment/airdrop fields, but unresolved ENS names are
  treated as invalid.
- Allowlist contract input does not perform ENS resolution.
- For `Airdrop Distribution`, `Payment`, `Allowlist Configuration`, and
  `Supporting Media`, the counter reflects that section's stored metadata value
  rather than a single visible text field.

## Related Pages

- [Memes Submission Workflow](feature-memes-submission.md)
- [Memes Preview and Submit States](feature-memes-preview-and-submit-states.md)
- [Wave Drop Content Display](../drop-actions/feature-content-display.md)
