# NFT media source fallbacks

When an image or video fails, 6529 tries the next available source for that artwork. Each viewer tracks its own attempts. You can browse without signing in or connecting a wallet.

## Where the viewer runs

- [The Memes](../memes/feature-card-tabs-and-focus-links.md) and [Meme Lab](../collections/feature-meme-lab-card-route-tabs-and-navigation.md) use thumbnails in grids. On a card, **The Art** requests the original. **Live**, **Your Cards** and **Collectors** use display copies where available.
- The [Gradient list](../rendering/feature-6529-gradient-list-sorting-and-loading.md), Gradient details, the ReMemes list, **Live** and **References** use the same fallback rules for their respective media types.
- The [Now Minting](../memes/feature-now-minting-countdown.md) panel on the home page and The Memes mint page use the NFT viewer. **Next Drop** uses a separate player.
- The Timeline on Meme Card and Meme Lab pages preserves the media recorded at the time of each change.

## Ethereum metadata

If a Meme Card has a `web3://` address, open **The Art** and select **JSON Metadata**. On a Gradient with that address, select **View** under **Metadata**. The address identifies the Ethereum source. The panel shows the JSON that 6529 indexed. You can read it without a wallet or browser extension.

The website, desktop and mobile apps use indexed images and videos when available. The shared NFT viewer can read Ethereum mainnet media directly when it receives a contract reference. It can follow a `web3://` call, a JSON data URI or an `onchain:` key such as `onchain:image/jpeg`. For a direct read, the viewer sends the public contract address and call data to PublicNode and, if a standard token URI call fails, to Blast API. It never asks for a signature.

Select **Load interactive artwork** to start self-contained HTML. The untrusted content banner stays above the sandbox. The artwork can run its own scripts. It cannot access the parent page or its storage. Files that depend on external scripts, network requests or embedded frames can appear incomplete. For a missing marketplace preview, select **Open preview image** to request a passive image. The preview never runs interactive content.

Direct reads have a 30-second timeout, a maximum of 20 calls and a limit of 8 MiB per file. Providers can impose lower limits. If a read fails or a format is unsupported, the viewer keeps the poster when one is available. A contract reference alone does not create a download link.

## Fallback order

### Historical Timeline previews

- Each image, video, or interactive HTML preview starts with its recorded historical media URL.
- Timeline videos start paused. Use the Play control to watch added, removed, or video previews from before and after a change. The main artwork keeps its own playback settings.
- Historical animations use the format recorded for that side of the change. A removed video stays a video even if today's card has no animation, and the before and after previews can use different formats. Current artwork continues to use the current card's media and format.
- When a historical Arweave animation's format is missing or unrecognized, the preview checks that file's content type through supported HTTPS gateways. An `Open` link remains available while checking or if the format cannot be identified. The preview uses only historical data. Header checks stop after roughly eight seconds. Other sources without a recorded format keep the `Open` link without an automatic header request.
- `Open` links support HTTP and HTTPS. Native Arweave references open through a matching HTTPS gateway. Malformed or unsupported media URLs show preview unavailable text instead of a link.
- For recognized Arweave references, a failed preview can try the 6529 media resolver and approved gateways for the same transaction and file path. Each candidate is tried at most once. Changing the historical preview resets that list.
- HTML previews can advance if the frame reports an error or has not loaded after roughly eight seconds. The browser can report a successful load even when another site returns an error page.
- If all candidates fail, the preview keeps its existing unavailable behavior. It never substitutes the card's current artwork or another historical version.
- Sources without a recognized Arweave reference have no inferred archive fallback. An unavailable HTTPS or IPFS file needs a verified matching archive before it can use an Arweave fallback.

### Standard NFT image surfaces (`NFTImageRenderer`)

- Thumbnail mode (`showThumbnail=true`, lists and grids): `thumbnail -> scaled (if present) -> image -> metadata.image`.
- Default image mode (`showThumbnail=false`, `showOriginal=false`): `scaled (if present) -> image -> thumbnail -> metadata.image`.
- Original image mode on **The Art** starts with `image`. If the original URL is missing, the viewer can use `scaled`, then `thumbnail`, then `metadata.image`.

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
- If the ReMeme `image` is a `data:` URL, S3 fallbacks still run, but IPFS and OpenSea fallbacks are skipped.

### ReMeme video surfaces (`RememeImage`)

- Video mode is used when the renderer is in animation mode with MP4 metadata, or when `image` ends with `.mp4`.
- If `image` ends with `.mp4`, fallback order is: `image (ipfs.io form) -> image (cf-ipfs gateway) -> metadata.animation (ipfs.io form, if present) -> metadata.animation (cf-ipfs gateway, if present)`.
- If video mode comes from MP4 metadata but `image` is not `.mp4`, fallback order is: `metadata.animation (ipfs.io form, if present) -> metadata.animation (cf-ipfs gateway, if present)`.

### Arweave gateway retries

- For an approved Arweave source, the viewer preserves the path and query. It tries `arweave.net`, `ardrive.net`, `gateway.arweave.net`, and `gateway.ar.io`, skipping duplicates and the current host.
- Dedicated HTML animation iframes use the same approved-gateway rotation when an Arweave HTML URL errors or does not load after roughly eight seconds.
- GLB viewers use the same approved-gateway rotation when the current Arweave-backed model source errors.
- Unsupported Arweave hosts outside the approved gateway list are not retried automatically.

## Loading behavior

- NFT and ReMeme videos show an available artwork image as a poster before playback starts, on desktop and mobile. If autoplay is blocked, the poster remains behind the play button. Reduced-motion preferences still prevent automatic playback.
- Standard NFT posters prefer the thumbnail in thumbnail mode, the scaled image in default mode, and the original image in original mode. Empty values and known video, model and HTML URLs are skipped. Original, metadata, scaled, then thumbnail images provide remaining candidates.
- ReMeme posters use the image-source order for the current card height above, skipping empty values and known non-image URLs. Detail views can use a thumbnail as a last resort if the larger image candidates are missing.
- Once playback starts, the video replaces the poster. Pausing afterward keeps the current video frame. Posters do not change autoplay or playback controls.
- Posters use an existing image URL. If that image fails to load, the video area can stay empty until the first frame appears. Poster image load failures do not trigger the video-source fallback chain.
- Standard NFT image renderer uses lazy loading only for thumbnails and cards with a height of `300`. Larger surfaces are eager with high fetch priority.
- ReMeme grids load images lazily. The `650` detail view loads the main image eagerly.
- Standard NFT videos preload metadata on constrained connections.
- ReMeme video renderer does not set a specific preload mode.

## If the artwork still fails

Reload the page to start the sequence again. A different gateway can help with an outage. It cannot repair a damaged file or add browser support for a missing codec. See [media troubleshooting](../troubleshooting-media-routes-and-minting.md) for the next checks.
