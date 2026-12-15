# Interactive HTML Media Rendering

## Overview

- Interactive `text/html` media uses two renderer families:
  - Sandboxed renderer on shared drop/card surfaces and in Memes submission
    preview.
  - NFT animation renderer on home `Latest Drop` artwork and on NFT pages
    whose animation is HTML (for example Memes cards).
- Shared card surfaces that already have preview artwork can show that static
  preview image instead of mounting the live HTML iframe immediately.
- Some touch-device home and Memes quick-vote surfaces require `Tap to load`
  before HTML starts.

## Location in the Site

- Shared drop/card media surfaces that use common media renderers (including
  home card panels, wave/drop card views, and the Memes quick-vote dialog).
- `Submit Work to The Memes` modal (`/waves/{waveId}`), Artwork step,
  `Interactive HTML` tab preview.
- Home `Latest Drop` artwork (`/`) when the NFT animation format is HTML.
- The details of a Memes submission (single-drop view), where the
  `Source address` section shows the address the artist submitted.

## Entry Points

- Open a drop/card whose media MIME type is `text/html`.
- On `/`, open `Next Drop`, `Coming up`, or `Latest Drop` when media is HTML.
- In The Memes submission flow:
  - choose `Interactive HTML`
  - choose `IPFS` or `Arweave`
  - enter a root CID/transaction ID (or paste an approved gateway URL), then
    wait for validation.

## User Journey

1. HTML media is detected for the current surface.
2. Shared renderer path:
   - `ipfs://` values are normalized to `https://ipfs.io/ipfs/...`.
   - URL is canonicalized and checked against allowed HTTPS host/path rules.
3. If the shared surface already has preview artwork and does not require
   interaction, it renders that static preview image instead of mounting the
   live iframe.
4. Otherwise, if accepted, the surface renders:
   - host banner (`Untrusted interactive content` + the source host as plain
     text; the host is not a link, and on 6529.io the artwork plays only
     inside its sandboxed frame)
   - in the Memes submission preview, a banner `Full screen` button that
     expands the sandboxed frame itself (hidden in the native app and where
     the browser cannot show an element full screen); drop media keep their
     own `Full screen` media action instead
   - iframe with `sandbox="allow-scripts"` only, `allow="fullscreen"` (the
     single permission-policy feature it grants, so the frame can be shown
     full screen),
     `referrerPolicy="no-referrer"`, and `credentialless`.
5. Shared renderer iframes mount only after the surface enters the viewport.
   Until the frame finishes loading, a `Loading interactive media` status
   appears over it.
6. Touch-gated home and Memes quick-vote contexts require `Tap to load`; when
   preview artwork exists, that image stays visible behind the gate until
   activation.
7. Submission preview:
   - accepts only root CID/transaction IDs (no subpaths, query strings, or
     fragments)
   - normalizes approved gateway URLs back to the root CID/transaction ID
     before validation
   - validates gateway responses with `HEAD`, then `GET` fallback on `405`,
     `403`, or `501`
   - keeps `Continue` blocked until status is `valid`.
8. Home `Latest Drop` HTML and other NFT animation HTML use the NFT animation
   iframe path (no host banner/canonicalization gate). That iframe is
   sandboxed: the artwork runs and can start downloads and open links in a new
   tab (each needs a click or tap), but it has no same-origin access to
   6529.io and cannot navigate the page. NextGen `Live` mode uses a stricter
   scripts-only sandbox. If an approved Arweave HTML URL errors or
   does not finish loading, the renderer retries the same asset across the
   remaining approved gateways before giving up. Touch devices can still
   require `Tap to load`.

9. Memes submission details: when the artwork is interactive HTML
   (`text/html` or `application/xhtml+xml`) and its stored address is an
   Arweave or IPFS address, the details section shows a `Source address`
   section. A short line explains that this is where the artwork file is
   stored, to copy into an Arweave or IPFS tool. Below it is the address
   as stored (`ar://`, `ipfs://` or https gateway form), for example `ar://<transaction-id>`,
   `ipfs://<cid>/index.html`, or `https://arweave.net/<transaction-id>`. The
   address is plain, selectable text that wraps on narrow screens, not a
   link: selecting or copying it doesn’t open it. The `Copy` button (at least 44 px tall on touch screens) copies the
   full address, and a status message reports the result:
   - `Source address copied` with a check icon when the copy is confirmed.
   - `Couldn’t confirm the copy. Select the address to copy it.` when the
     browser blocks copying and falls back to its own copy prompt, which can
     be dismissed without copying.
   - `Couldn’t copy the source address` when copying fails.

   The message clears 2 seconds after the last copy. The sandbox banner over
   the artwork still shows only the host it loads from.

## Common Scenarios

- The Memes #445, **Red Light, Green Light** by Meebits x DocLove, uses a
  compatibility viewer for its published interactive artwork. Its ETH/USD
  price and 24-hour change come from Coinbase and refresh about once a minute.
  The animated background and controls load without waiting for the price feed.
  If prices are unavailable, the viewer says so, retains its current colors,
  and retries automatically. The card's `Details` tab still links to the
  original Arweave artwork and metadata.
  Pause stops the cube, background, and lighting motion. The viewer also
  respects reduced-motion preferences.
- Shared wave/drop cards without a preview-image override render the host
  banner plus a borderless sandboxed iframe. The banner keeps its uppercase
  untrusted-content label at 11px and shows the source host as plain text;
  the host is never linked.
- Gallery, leaderboard, and other card surfaces that already have preview
  artwork can show a static preview image for HTML media instead of a live
  iframe.
- Touch devices on home `Next Drop`, `Coming up`, and `Latest Drop` show
  `Tap to load` for HTML media.
- Submission preview shows:
  - `Validating preview...` while checks run
  - sandboxed preview when valid
  - inline error guidance when invalid.
- A valid interactive submission preview fills the available area below its
  host banner and resizes with the preview panel. The artwork controls how its
  content fits inside that area.
- Editing or clearing the submission hash resets preview state and triggers a
  fresh validation cycle.
- Home `Latest Drop` HTML on an approved Arweave URL can recover automatically
  by retrying the same asset on the remaining approved gateways.

## Edge Cases

- Canonicalization rejects non-HTTPS URLs, credentialed URLs, unsupported ports,
  query/fragment values, unapproved hosts, and invalid provider path formats.
- Allowed hosts include `ipfs.io`/`www.ipfs.io` plus approved Arweave gateways
  such as `arweave.net`, `ardrive.net`, `gateway.arweave.net`, and
  `gateway.ar.io`; valid `*.arweave.net` transaction subdomains also remain
  accepted.
- Submission validation only accepts root CID/transaction IDs (no subpaths).
- Submission validation rejects redirects that resolve to unapproved hosts.
- Submission validation fails unless gateway `content-type` resolves to
  `text/html` or `application/xhtml+xml`.
- If a touch-gated HTML surface also has preview artwork, that image remains
  visible until `Tap to load` activates the iframe.
- Shared renderer drops invalid canonical URLs without an inline card-level
  error.
- The `Source address` section appears only for recognised Arweave and IPFS
  addresses (`ar://`, `ipfs://`, or an https Arweave/IPFS gateway URL). Other
  stored values, other schemes, and non-HTML artwork show no section.
- `Latest Drop` NFT animation path does not use the same canonicalization and
  host-banner flow as shared sandboxed renderers.

## Failure and Recovery

- If canonicalization fails, no iframe is rendered on that surface.
- If gateway validation fails in submission flow, preview stays in an invalid
  state with an inline reason.
- If gateway requests fail, users see an `Unable to reach/verify` style error;
  editing the hash and retrying re-runs validation.
- Each visitor can run up to 30 submission validations a minute. Past that,
  the preview shows `Unable to verify media URL. Try again later.` until the
  minute is over.
- If `Latest Drop` HTML animation fails on an approved Arweave gateway, the
  renderer automatically tries the remaining approved gateways; after those
  retries are exhausted, reload `/` to retry rendering.

## Limitations / Notes

- Interactive iframe handling applies only to `text/html` media.
- Some shared card surfaces intentionally prefer a static preview image over
  live HTML when preview artwork is available.
- The shared sandboxed renderer's sandbox is `allow-scripts` only: it does not
  grant same-origin, popup, top-level navigation, or other sandbox
  capabilities. Its one permission-policy feature is `fullscreen`, the single
  intentional exception, which lets the frame be expanded in place.
- NFT animation iframes (Memes cards and other NFT HTML) allow scripts,
  downloads, and new-tab links (the new tab opens as a normal page, outside the
  sandbox). They do not allow same-origin access, top-level navigation, forms,
  or modals. NextGen `Live` frames allow scripts only. Per-artwork exceptions
  are documented in code: The Memes #445 compatibility viewer allows scripts
  and downloads, and The Memes #507 additionally allows same-origin access
  because it cannot start without `localStorage`.
- Submission interactive mode currently keeps media type fixed to
  `text/html`.
- Home `Latest Drop` HTML uses a different renderer path and does not show
  `Untrusted interactive content` host banners.
- That home retry path applies only when the resolved HTML URL is already on an
  approved Arweave gateway.

## Related Pages

- [Media Rendering Index](README.md)
- [NFT Media Source Fallbacks](../nft/feature-media-source-fallbacks.md)
- [Now Minting Countdown](../memes/feature-now-minting-countdown.md)
- [Memes Submission Workflows](../../waves/memes/feature-memes-submission.md)
- [Media Routes and Minting Troubleshooting](../troubleshooting-media-routes-and-minting.md)
