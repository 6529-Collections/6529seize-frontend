# NFT Media Source Fallbacks

## Overview

- Supported media surfaces auto-try backup URLs when the current image or video URL fails.
- Fallback order depends on renderer mode: thumbnail, default image, original image, default video, original video, or ReMeme-specific media.
- No sign-in or wallet connection is required.
- Fallback state is local to each rendered card/panel and resets on remount.

## Location in the Site

- `/the-memes` list cards
- `/the-memes/{id}` artwork on `Live`, `Your Cards`, and `Collectors`
- `/the-memes/{id}` artwork on `The Art`
- `/the-memes/{id}` `Live` reference grids (`Meme Lab` and `ReMemes`)
- `/meme-lab` list cards
- `/meme-lab/collection/{collection}` list cards
- `/meme-lab/{id}` artwork on `Live` and `Your Cards`
- `/meme-lab/{id}` artwork on `The Art`
- `/meme-lab/{id}` `Live` The Memes references grid
- `/rememes` list cards
- `/rememes/{contract}/{id}` artwork on `Live`
- `/rememes/{contract}/{id}` `References` The Memes grid cards
- `/6529-gradient` list cards
- `/6529-gradient/{id}` detail artwork
- `/` home `Latest Drop` artwork when the home panel is in `Now Minting` mode
- `/the-memes/mint` artwork panel
- `/the-memes/{id}` and `/meme-lab/{id}` historical Timeline previews

## Entry Points

- Open any supported route above.
- On tabbed card routes, switch with `focus=live`, `focus=your-cards`, `focus=collectors`, or `focus=the-art` where available.
- On `/`, this behavior runs only when `Latest Drop` (`Now Minting`) is shown. If `Next Drop` is shown, a different media renderer is used.

## User Journey

1. Open a supported media surface.
2. The renderer picks the surface-specific primary source order for that route and media type.
3. If the current source is blank, fails to load, or errors during playback, the renderer advances to the next candidate for that surface.
4. If the source is already on an approved Arweave gateway, the renderer can retry the same asset on the remaining approved gateways before giving up.
5. If every candidate fails, the surface stays broken until the route is reloaded or the component remounts.

## Ethereum metadata

If a Meme Card has a `web3://` address, open **The Art** and select **JSON Metadata**. On a Gradient with that address, select **View** under **Metadata**. The address identifies the Ethereum source. The panel shows the JSON that 6529 indexed. You can read it without a wallet or browser extension.

The website, desktop and mobile apps use indexed images and videos when available. The shared NFT viewer can read Ethereum mainnet media directly when it receives a contract reference. It can follow a `web3://` call, a JSON data URI or an `onchain:` key such as `onchain:image/jpeg`. For a direct read, the viewer sends the public contract address and call data to PublicNode and, if a standard token URI call fails, to Blast API. It never asks for a signature.

Select **Load interactive artwork** to start self-contained HTML. The untrusted content banner stays above the sandbox. The artwork can run its own scripts. It cannot access the parent page or its storage. Files that depend on external scripts, network requests or embedded frames can appear incomplete. For a missing marketplace preview, select **Open preview image** to request a passive image. The preview never runs interactive content.

Direct reads have a 30-second timeout, a maximum of 20 calls and a limit of 8 MiB per file. Providers can impose lower limits. If a read fails or a format is unsupported, the viewer keeps the poster when one is available. A contract reference alone does not create a download link.

## Fallback Order

### Historical Timeline previews

- Each image, video, or interactive HTML preview starts with its recorded historical media URL.
- Timeline videos start paused. Use the Play control to watch added, removed, or before/after video previews. The main artwork keeps its own playback settings.
- Historical animations use the format recorded for that side of the change. A removed video stays a video even if today's card has no animation, and the before and after previews can use different formats. Current artwork continues to use the current card's media and format.
- When a historical Arweave animation's format is missing or unrecognized, the preview checks that file's content type through supported HTTPS gateways. An `Open` link remains available while checking or if the format cannot be identified. The preview uses only historical data. Header checks stop after roughly eight seconds. Other sources without a recorded format keep the `Open` link without an automatic header request.
- `Open` links support HTTP and HTTPS. Native Arweave references open through a matching HTTPS gateway. Malformed or unsupported media URLs show preview unavailable text instead of a link.
- For recognized Arweave references, a failed preview can try the 6529 media resolver and approved gateways for the same transaction and file path. Each candidate is tried at most once. Changing the historical preview resets that list.
- HTML previews can advance if the frame reports an error or has not loaded after roughly eight seconds. The browser can report a successful load even when another site returns an error page.
- If all candidates fail, the preview keeps its existing unavailable behavior. It never substitutes the card's current artwork or another historical version.
- Sources without a recognized Arweave reference have no inferred archive fallback. An unavailable HTTPS or IPFS file needs a verified matching archive before it can use an Arweave fallback.

### Standard NFT image surfaces (`NFTImageRenderer`)

- Thumbnail mode (`showThumbnail=true`, list/grid cards): `thumbnail -> scaled (if present) -> image -> metadata.image`.
- Default image mode (`showThumbnail=false`, `showOriginal=false`): `scaled (if present) -> image -> metadata.image`.
- Original image mode (`showOriginal=true`, used on `The Art`): `image -> metadata.image`.

### Standard NFT video surfaces (`NFTVideoRenderer`)

- Default video mode (`showOriginal=false`): `compressed_animation (if present) -> animation -> metadata.animation -> metadata.animation_url`.
- Original video mode (`showOriginal=true`, used on `The Art`): `animation -> metadata.animation -> metadata.animation_url`.

### Dedicated HTML and GLB animation surfaces (`NFTHTMLRenderer`, `NFTModel`)

- HTML animation format uses: `metadata.animation -> metadata.animation_url`.
- Other dedicated animation formats (including GLB) use: `animation -> metadata.animation -> metadata.animation_url`.
- Blank or whitespace-only animation values are skipped before rendering.

### ReMeme image surfaces (`RememeImage`)

- Height `300`: `s3_image_thumbnail (if present) -> s3_image_scaled (if present) -> s3_image_original (if present) -> image (cf-ipfs gateway) -> image (ipfs.io form) -> metadata.image (cf-ipfs gateway, if present) -> metadata.image (ipfs.io form, if present) -> OpenSea collection image`.
- Height `650`: same order without `s3_image_thumbnail`.
- If the ReMeme `image` is a `data:` URL, S3 fallbacks still run, but IPFS/OpenSea URL fallbacks are skipped.

### ReMeme video surfaces (`RememeImage`)

- Video mode is used when the renderer is in animation mode with MP4 metadata, or when `image` ends with `.mp4`.
- If `image` ends with `.mp4`, fallback order is: `image (ipfs.io form) -> image (cf-ipfs gateway) -> metadata.animation (ipfs.io form, if present) -> metadata.animation (cf-ipfs gateway, if present)`.
- If video mode comes from MP4 metadata but `image` is not `.mp4`, fallback order is: `metadata.animation (ipfs.io form, if present) -> metadata.animation (cf-ipfs gateway, if present)`.

### Arweave gateway retries

- When the current image/video URL is already on a supported Arweave gateway, retry preserves the same asset path/query and rotates across `arweave.net`, `ardrive.net`, `gateway.arweave.net`, and `gateway.ar.io`, skipping duplicate/current hosts.
- Dedicated HTML animation iframes use the same approved-gateway rotation when an Arweave HTML URL errors or does not load after roughly `8` seconds.
- Dedicated GLB/model surfaces use the same approved-gateway rotation when the current Arweave-backed model source errors.
- Unsupported Arweave hosts outside the approved gateway list are not retried automatically.

## Loading Behavior

- NFT and ReMeme videos show an available artwork image as a poster before playback starts, on desktop and mobile. If autoplay is blocked, the poster remains behind the play button. Reduced-motion preferences still prevent automatic playback.
- Standard NFT posters prefer the thumbnail in thumbnail mode, the scaled image in default mode, and the original image in original mode. Empty values and known video/model/HTML URLs are skipped. Original, metadata, scaled, then thumbnail images provide remaining candidates.
- ReMeme posters use the image-source order for the current card height above, skipping empty values and known non-image URLs. Detail views can use a thumbnail as a last resort if the larger image candidates are missing.
- Once playback starts, the video replaces the poster. Pausing afterward keeps the current video frame. Posters do not change autoplay or playback controls.
- Posters use an existing image URL. If that image fails to load, the video area can stay empty until the first frame appears. Poster image load failures do not trigger the video-source fallback chain.
- Standard NFT image renderer uses lazy loading only for thumbnail/`300`-height surfaces. Larger surfaces are eager with high fetch priority.
- ReMeme grids load images lazily. The `650` detail view loads the main image eagerly.
- Standard NFT videos preload metadata on constrained connections.
- ReMeme video renderer does not set a specific preload mode.

## Common Scenarios

- List and grid cards fall back from thumbnail/scaled URLs to the next available image source when the first candidate fails.
- Detail views on `The Art` prefer original image or animation sources instead of thumbnail/scaled variants.
- Home `Latest Drop` HTML and dedicated GLB surfaces can retry approved Arweave-backed assets across the supported gateway rotation.
- ReMeme cards can fall back across S3, IPFS, metadata, and collection-image sources depending on the renderer mode.

## Edge Cases

- Blank or whitespace-only animation values are skipped before dedicated HTML or model renderers try to load them.
- Approved Arweave gateway retries run only when the current media URL is already on a supported gateway host.
- Unsupported Arweave hosts outside the approved retry set are not rotated automatically.
- Successful fallback is not guaranteed when the remaining source decodes to a corrupt or unsupported asset.

## Failure and Recovery

- If all candidates fail, the surface stays broken/unplayable.
- There is no per-media retry button on these renderers.
- Reloading the route or re-opening the page starts the fallback order again.

## Limitations / Notes

- Source order is fixed and not user-configurable.
- Switching URLs cannot repair a damaged file.
- HTML and GLB animation formats use dedicated iframe/model renderers and do not run this image/video fallback chain.
- Metadata fallback works only when the metadata field exists and has a usable non-blank URL.

## Related Pages

- [Media Index](../README.md)
- [Media NFT Index](README.md)
- [NFT Balance Indicators](feature-balance-indicators.md)
- [The Memes Card Tabs and Focus Links](../memes/feature-card-tabs-and-focus-links.md)
- [Meme Lab Card Route Tabs and Navigation](../collections/feature-meme-lab-card-route-tabs-and-navigation.md)
- [6529 Gradient List Sorting and Loading](../rendering/feature-6529-gradient-list-sorting-and-loading.md)
- [Now Minting Countdown](../memes/feature-now-minting-countdown.md)
- [Media Routes and Minting Troubleshooting](../troubleshooting-media-routes-and-minting.md)
- [Docs Home](../../README.md)
