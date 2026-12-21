# Wave Drop Image Viewer and Scaling

Parent: [Wave Drop Actions Index](README.md)

## Overview

Drop attachments and markdown images render inline in wave and DM threads.
Clicking or tapping an image opens a modal viewer with zoom and quick actions.
Attachment images use larger scaling in single-drop views than in thread cards.
The viewer opens an optimized preview. For GIFs, the **HD** icon in the popup's
top-right toolbar offers **View original**. Selecting it loads the original in
the same viewer and highlights HD. The optimized image stays visible with a
small loader until the original is ready; **View optimized** switches back or
cancels a pending switch. Moving to another image resets this choice. Thread images have no HD control or GIF badge. In the Memes submission artwork
view, the HD control is always visible for both still images and GIFs, including
on touch devices. The initial artwork and popup share the selected quality.
Uploaded GIF artwork in the single-submission view tries animated previews
first. If those previews fail, the original animation loads automatically on
desktop, touch devices, and the native app. The artwork loading indicator is
shared across all platforms.
HD highlights when the original is selected. Choose
**View optimized** to return to the preview or cancel the original load.

## Location in the Site

- Public or group waves: `/waves/{waveId}`
- Direct messages: `/messages/{waveId}`
- Single-drop overlay in the same route context via `?drop={dropId}`
- Image attachments and markdown-embedded images in drop bodies

## Entry Points

- Open a wave or DM thread with image media in a drop.
- Click or tap an attachment image or markdown image in drop content.
- Open a single-drop overlay from `Open drop` action or a `?drop=` URL.

## User Journey

1. Open a thread and find a drop that contains image media.
2. The image renders inline with a loading placeholder. GIF attachments and
   embedded GIF links show a left-aligned pulsing placeholder, capped at 16rem
   wide and tall and constrained to the available space, while their preview loads. It
   disappears when the preview is ready; failed previews use the existing
   retry or unavailable state. Reduced-motion settings disable the pulse. The placeholder uses a fallback size, not the GIF’s actual dimensions.
   GIF artwork in submission, leaderboard, participation, and winner cards instead
   shows a subtle backdrop filling the reserved media frame with a centered spinner.
   In the single-submission view on every platform, this same indicator stays
   visible while an original loads until the animation is ready, without a separate
   “Loading original GIF” stage. An available fallback preview stays behind it.
   Reduced-motion settings disable the spin; HD remains available during loading.
   These frames are reserved viewing space, not the GIF's measured dimensions.
   Cards request GIF previews when they come into view.
3. Click or tap the image to open the modal viewer.
4. Zoom the image and use modal controls:
   - `Open in new tab` opens the source URL in a new tab; in the native app it
     is `Open in browser`.
   - `Download media` saves the source image; in the native app it is
     `Save or share media` and opens the share sheet. On supported iOS builds,
     that sheet offers `Save to Photos` for compatible images and videos.
     Android app versions
     that can save to the phone keep `Download media`, which saves the image
     to the phone's gallery (videos too; other files to Downloads), and add
     `Share media`, which opens the share sheet.
   - `HD` switches GIFs between original and optimized versions inside the popup.
     In the Memes submission artwork view, it also supports still images and is
     available before opening the popup. HD is the leftmost action in both
     toolbars, before fullscreen, open-original, and download.
   - `Full screen` enters browser fullscreen when supported and not in native app.
   - Use `Zoom in` or `Zoom out`. `Reset zoom` restores the original view.
     While the image is enlarged, use the four pan arrows to move around it.
     With a keyboard, press Tab to reach a button, then Enter or Space.
   - `Close` exits the modal.
5. Close with the close button, backdrop click, or `Escape`.
   Opening, navigating and closing the viewer keeps the background Wave header,
   message input and conversation scroll position in place, including in the
   iPhone app after dismissing the keyboard.

## Common Scenarios

- Thread attachment images request `AUTOx450` scaled URLs.
- Single-drop attachment views request `AUTOx1080` scaled URLs.
- The Memes submission artwork view and its popup use responsive, quality-100
  previews generated directly from uploaded first-party still artwork. The browser
  selects a suitable resolution for its display density; GIFs keep their animated
  CDN previews. If the high-quality preview request fails, existing scaled previews are
  tried. Feeds, DMs, and supplemental images keep their existing scaling.
- Submission descriptions preserve authored line breaks, blank lines, and spaces.
  They remain plain text rather than Markdown.
- Markdown image embeds use the same modal controls but keep `AUTOx450` scaling,
  including inside single-drop views.
- Touch devices show a static loading placeholder for attachment images.
- Non-touch devices show an animated pulse placeholder for attachment images.
- Decision-style artwork panels center image content in the frame.

## Edge Cases

- Fullscreen control is hidden in native app sessions and when browser fullscreen
  APIs are unavailable.
- `Open in new tab` (`Open in browser` in the native app) and `Download media`
  (`Save or share media` in the native app) stay available even when
  fullscreen is hidden.
- Scaled URL rewriting applies to supported hosted raster image URLs
  (`gif`, `webp`, `jpg`, `jpeg`, `png`, `avif` under supported media prefixes).
  External HTTPS images use the site's guarded image-preview service, which
  accepts JPEG, PNG, GIF, and WebP sources; SVG images show
  `Preview unavailable`. Ordinary GIFs remain animated when processing limits
  allow; legacy and external over-budget previews may be stills. Original-file
  actions retain the source.
- Fullscreen is requested on the current rendered image element, which can differ
  between attachment and markdown rendering paths.

## Failure and Recovery

- If a larger preview fails, the viewer tries the smaller `AUTOx450` preview.
  The submission artwork optimizer reads the source on the server to
  generate its responsive preview. Next may pass through source bytes for
  animations in other raster formats or when it cannot re-encode a valid image.
- If no supported preview is available, the image frame stays in place and shows
  `Preview unavailable`. First-party thread images retry about every eleven
  seconds for about a minute, then offer `Retry`; the viewer offers `Retry preview`.
  A submitted message and its text stay visible while its image processes.
  Once processing completes, a delayed update does not return that image to
  the processing placeholder.
- `Open in browser` / `Open in new tab` and `Download media` deliberately access
  the original. In the native app, the download control is labelled
  `Save or share media`: it goes directly to a temporary native file and the
  share sheet, without loading the file into the image viewer. In Android app
  versions that can save to the phone, `Download media` takes the same route
  to the phone's gallery or Downloads and a short message says where the file
  went.
- `Open in browser` / `Open in new tab` appears only for `https:` media (and
  IPFS/Arweave media through the 6529 media resolver). The new tab opens
  without a link back to the page or a referrer.
- A file the app cannot show appears as an `Unknown file` card. It can be
  opened (after a second press, `Open anyway — may be unsafe`) only when it
  is `https:` or IPFS/Arweave media through the 6529 media resolver; any
  other link is shown as text with nothing to open.
- `Download media` and attachment downloads save a file under a type and
  extension the app decides. A document, data, archive or media extension
  (for example `.docx`, `.zip`, `.csv`, `.heic`) is kept; the file is saved
  as that media type only when its content confirms the format, otherwise as
  a plain download that is never opened in the browser. A file with no or an
  unknown extension takes the format its content shows. Files whose last
  extension can run or render active content (for example `.html`, `.svg`,
  `.exe`, `invoice.pdf.exe`), content that is an HTML, SVG or XML document
  under a non-text name, and files with no recognisable format are saved as
  `.bin`. File names drop path separators, control characters and reserved
  names.
- GIF previews use a versioned animation-preserving resize path. The worker can
  reduce preview resolution to retain every frame within its output budget.
  For GIFs uploaded to 6529 drops, cards, threads, thumbnails, and the
  **Preview Image** section try the original animation when the resized copies
  fail. If the original also fails, an available still preview lets you see
  the artwork. The original may take longer to load.
  In views with an HD control, **View optimized** switches back to its preview
  and prevents another automatic switch for that image.
- If loading the original fails, the viewer restores its preview, announces the
  failure, and lets you try again. The HD button shows a warning icon and its
  tooltip explains the failure. Selecting it retries and restores the HD icon;
  no playback controls or messages cover the artwork.
  An automatic submission GIF load is attempted once per artwork view. A failure
  does not repeatedly reload the original when the popup is opened.
- If a fullscreen request is denied or interrupted, the modal stays open and
  the other image actions continue to work.
- If fullscreen is unavailable, users can still open the source in a new tab.
- If media is slow to load, card layout stays stable behind placeholder UI.

## Limitations / Notes

- This viewer behavior is for image media. Other media types use their own
  players.
- Larger detail-scale behavior applies to attachment media in single-drop/detail
  contexts, not every image render path.
- Browser/page zoom behavior is documented separately.

## Related Pages

- [Wave Drop Actions Index](README.md)
- [Wave Drop Content Display](feature-content-display.md)
- [Wave Drop Open and Copy Links](feature-open-and-copy-links.md)
- [Browser Zoom and Pinch Scaling](../../shared/feature-browser-zoom-and-pinch-scaling.md)
