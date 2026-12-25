# Additional information for The Memes

## Overview

Use `Additional Information` to choose who receives the payment and airdrops,
add supporting media, and tell collectors about yourself and your artwork.

After you submit the artwork, open its drop to review these details.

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

1. Review or edit `Airdrop Distribution`.
2. Review or edit `Payment`, optionally enabling `Designated Payee`.
3. Add optional `Allowlist Configuration` batches.
4. Add optional media and required text under `Supplemental Media & Commentary`.
5. Continue to `Preview` and submit.
6. Open the drop and check `Technical details` and your artist commentary.

## Common Scenarios

- Look for the `*` beside fields such as `Payment Address`, `Contract Address`,
  `Preview`, `About the Artist` and `Artwork Commentary`.
- Allocate exactly `20` airdrops before you preview or submit the artwork.
- **Add Address** moves focus to the new address field and fills in the
  remaining count. Removing a row moves focus to the next address or, at
  the end of the list, to the previous address. You must keep at least one row.
- Enter a wallet address or ENS name for payments and airdrops. Check the
  full checksummed address beside `Address used: 0x...` before you continue.
  If you paste `name - 0x...`, the form ignores the pasted address and looks
  up the ENS name again. Any other label leaves the field without an address.
- Enabling `Designated Payee` relabels the address input to
  `Designated Payee Address *`.
- You can add or remove allowlist batches.
- Each batch needs a valid `0x` contract address. You can leave `Token IDs` blank.
- Token IDs support values like `1`, `1,2,3`, and `10-20`.
- `About the Artist` and `Artwork Commentary` are required.
- `About the Artist` auto-loads profile bio when available.
- `Supporting Media` accepts up to `4` images or videos.
- `Preview` upload is required for `Video`, `HTML`, and `GLB` submissions
  (`image/*`, including GIF).
- `Promo Video` upload is optional and appears for `HTML` and `GLB` submissions.
- Once a stored value reaches `4500` of `5000` characters, a counter appears.
  Look for it under `Airdrop Distribution`, `Payment`,
  `Allowlist Configuration`, `Supporting Media`, `About the Artist`, and
  `Artwork Commentary`.

## Validation and Gating

- Finish uploads and pass the checks below to use `Preview` and `Submit Artwork`.
- Airdrop checks:
  - each count must be a non-negative integer
  - total must equal `20`
  - any `count > 0` row must have a valid strict address
  - any valid address row must have `count > 0`
  - fix invalid addresses and ENS names that fail to resolve
- Payment checks:
  - payment address is required
  - payment address must resolve to a strict `0x` address
- Allowlist checks:
  - each batch contract must be a strict `0x` address
  - token ID text must match a supported list or range format
- Required text checks:
  - `About the Artist` and `Artwork Commentary` must contain text beyond spaces,
    tabs, or blank lines
  - the form removes spaces, non-breaking spaces, tabs and blank lines at
    either end before you sign and submit. It keeps spaces and paragraph
    breaks within the text
- Metadata size checks:
  - each stored metadata value must stay at or below `5000` characters
  - text counters and limits use the value after removing leading and trailing
    whitespace
  - `About the Artist` and `Artwork Commentary` show inline over-limit errors
  - any over-limit metadata value blocks `Preview` and `Submit Artwork`
- Media checks:
  - upload a `Preview` image for `Video`, `HTML` and `GLB` submissions

## Edge Cases

- If you select `Designated Payee`, the form marks `Designated Payee Name`
  with an asterisk and shows an error if you leave it blank. The blank name
  alone does not prevent you from choosing `Preview` or `Submit Artwork`.
  You still need a valid `Designated Payee Address`.
- Invalid token ranges like reversed ranges (`20-10`) block progress.
- If profile bio is unavailable, `About the Artist` starts empty.

## Single-Drop Rendering

- `Technical details` renders only when parsed metadata contains at least one of:
  - payment address
  - valid airdrop entries (`count > 0`)
  - allowlist batches with contract address
- `Technical details` includes copy actions for payment, airdrop and allowlist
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

- If `Preview` and `Submit Artwork` are unavailable, check the airdrop total,
  addresses, token IDs, artist bio, commentary and preview image. Wait for
  any uploads to finish.
- If a counter exceeds `5000`, shorten the text or remove extra airdrop,
  allowlist or media data until the count reaches `5000` or less.
- Remove any failed uploads and try uploading the files again.
- If signing or submission fails, the form stays open so you can try again.
- If an over-limit payload still reaches submission, the app shows an error
  toast naming the offending metadata sections and does not continue.
- If stored `additional_media` JSON is malformed, the drop does not show the
  preview image, promo video or supporting media.
- `About the Artist` and `Artwork Commentary` can still render because they are
  stored as separate metadata keys.

## Limitations / Notes

- You can edit the payment and airdrop values the form fills in for you.
- Only payment and airdrop fields look up ENS names. Enter a contract
  address for each allowlist batch.
- For `Airdrop Distribution`, `Payment`, `Allowlist Configuration`, and
  `Supporting Media`, the counter reflects that section's stored metadata value
  rather than a single visible text field.

## Related Pages

- [Memes Submission Workflow](feature-memes-submission.md)
- [Memes Preview and Submit States](feature-memes-preview-and-submit-states.md)
- [Wave Drop Content Display](../drop-actions/feature-content-display.md)
