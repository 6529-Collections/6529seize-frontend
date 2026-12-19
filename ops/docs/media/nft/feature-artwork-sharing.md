# Artwork sharing

## Overview

`Share artwork` opens a dialog for a Meme Card, 6529 Gradient or NextGen
token. Send a link, copy a caption or prepare a still image for a feed or
Story with the title and available artist credit.

## Where to find the artwork

- The Memes: `/the-memes/{id}`
- 6529 Gradient: `/6529-gradient/{id}`
- NextGen: `/nextgen/token/{token}`

## Open the dialog

Select `Share artwork` in the media controls. On Meme and Gradient pages,
these controls overlay the artwork. On NextGen pages, they sit in a strip
below it. The dialog works on desktop, mobile web and the native app.

To share the page from the sidebar or header, use
[Page Sharing and Device Connection](../../navigation/feature-share-modal.md).

## Language and screen readers

Artwork sharing uses the first supported browser language, defaulting to US
English. Supported languages are US and UK English, Spanish, Brazilian
Portuguese, Japanese, Simplified and Traditional Chinese, Korean, French,
German, Turkish and Russian. Only five `locale` values in the page URL
override your browser preference. They are `en-US`, `en-GB`, `fr-FR`, `es-ES`
and `de-DE`. Other page controls can use a different language. Titles, artist
names and collection names stay unchanged.

`Copy caption` and `Copy link` each show their own confirmation. Screen readers
can announce the copy result, image preparation and preview readiness.

## Share an artwork

1. Select the `Share artwork` icon in the artwork's media controls.
2. Review the image preview. It sits beside the controls on desktop and above
   them on mobile. Use the `Image format` menu to choose a layout:

   | Format                 | Image size  |
   | ---------------------- | ----------- |
   | `Feed · 4:5` (default) | 1080 × 1350 |
   | `Square · 1:1`         | 1080 × 1080 |
   | `Story · 9:16`         | 1080 × 1920 |
   | `Landscape · 1.91:1`   | 1200 × 630  |

3. Wait for the preview, then choose how to share or save the image.

   - If your browser supports file sharing, choose `Share image` or use the
     `Download image` link. Otherwise choose `Download image`.
   - If you see `Save or share image`, select it to open the system share
     sheet. On iOS choose `Save to Photos` when available to save the
     formatted PNG preview. iOS asks for Photos access the first time.
   - In the Android app with direct saving, choose `Share image` or
     `Download image`. Downloads go to the gallery. The result appears below
     the buttons in the dialog's language. If the app reports a storage
     permission error, allow access in the phone settings and try again.

4. Select `Copy caption` beside `Caption and link` to copy the artwork title,
   available artist credit, collection and URL. The caption starts collapsed.
   Select `Caption and link` to inspect the full text.
5. For a link post, use the `Share a link` section: choose `X`, `Facebook`, or
   `Farcaster`, or select the `Copy link` icon beside the artwork URL.
   `More apps` opens the system share sheet for the link when available.
6. Review and finish the post in the destination service, signing in or pasting
   your caption when needed. Close the artwork dialog with its close button or
   `Escape`.

## Common scenarios

- Instagram feed or Story: use `Copy caption`, choose a feed or Story
  format, then save or share the image. In Instagram, select the image if
  needed and paste the caption before publishing.
- X or Facebook link post: use the named link action. The destination controls
  its link preview; the prepared image is not attached by the link action.
- Image post on X, Facebook, or another service: download or share the prepared
  image and add the copied caption in that service.
- Another app: use `More apps` to share the artwork link through the system
  share sheet when available. Use `Share image`, `Download image` or
  `Save or share image` for the file itself.

## Image and link details

- Artwork-sharing links open the main artwork page on `6529.io`, without the
  current tab, filters, or profile-return context.
- Exports are PNG still images. Animated or interactive artwork uses its
  available static image; exports do not record animation or live interactions.
- The export preserves the full artwork and its proportions in every layout.
- Feed and Square allow two lines for the title. Story and Landscape allow
  three. Each layout allows two lines for the artist credit when available.
  The export shortens text that exceeds the available space. The copied
  caption keeps the full text.
- Changing formats prepares a new preview. You can copy the caption or share
  a link while you wait for the image actions to become available.

## Troubleshooting

- If image preparation fails, select `Try again`, change the format or keep
  using links and captions. When you activate `Try again` with the keyboard,
  focus moves to `Image format`.
- If `Copy caption` fails, the dialog expands the caption. When either copy
  action fails, the dialog selects the text for manual copying unless you
  moved focus. If you moved focus, select the text yourself.
- If browser image sharing fails or is unavailable, use `Download image` and
  upload the saved image in the destination app.
- If native image sharing fails, the dialog shows an error; try the image
  action again. If link sharing fails, copy the link or caption instead.
- Canceling a system share sheet does not publish anything or show an error.

## Before you post

- Your device and installed apps determine which destinations appear in the
  share sheet. If Instagram is missing, save the image and open Instagram
  separately. Some apps require you to paste the caption yourself.
- Opening a composer or share sheet does not publish anything. Transferring
  a file does not confirm publication. You publish the post in the destination
  app.
- To download the original media, use the artwork viewer's download controls.

## Related pages

- [Media NFT Index](README.md)
- [The Memes Card Tabs and Focus Links](../memes/feature-card-tabs-and-focus-links.md)
- [NextGen Token Media Rendering](../../nextgen/feature-token-media-rendering.md)
- [Page Sharing and Device Connection](../../navigation/feature-share-modal.md)
