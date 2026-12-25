# Wave drop composer media uploads

Add media to a drop with the upload button, drag files onto the chat, or
paste images into the editor. The composer names each unsupported file and
lists the formats it accepts. It keeps your text and the other valid files.

## Location in the site

- Wave posts and replies at `/waves/{waveId}`
- Direct messages and replies at `/messages/{waveId}`
- The [Description step](../create/feature-description-step.md) at
  `/waves/create` or in the Create Wave dialog

## Ways to add files

- Choose `Upload a file` or `Upload media` in the composer.
- Drag files onto the chat to add them to the file tray.
- Focus the text editor, then drag or paste images to insert them inline.
  Other supported files go to the file tray.

## Steps to post media

1. Add files to the composer. Check the names in any rejection message.
   You can post the supported files from the same batch.
2. Wait for image preparation to finish. The tray shows upload progress for
   each image. An inline image shows an upload indicator in a compact preview.
   The preview keeps its size after the upload finishes.
3. You can edit the message while the images upload. The composer waits for
   image processing to finish before you can send the drop or continue a Storm.
4. [Send the drop](feature-enter-key-behavior.md), then select its image to
   open the [image viewer](../drop-actions/feature-image-viewer-and-scaling.md).

## Supported formats and limits

Each file must contain data. Some upload controls say MB. The limits below
use MiB, where 1 MiB equals 1,048,576 bytes.

| File type   | Formats                                      | Maximum size per file |
| ----------- | -------------------------------------------- | --------------------- |
| Image       | PNG, JPG/JPEG, GIF, WebP, still AVIF         | 256 MiB               |
| Video       | MP4, MOV (including `.qt`), AVI              | 500 MiB               |
| Audio       | MP3 (including `.mpeg` audio), WAV, AAC, OGG | 500 MiB               |
| 3D model    | GLB                                          | 500 MiB               |
| Document    | PDF, up to 100 pages                         | 25 MiB                |
| Spreadsheet | CSV                                          | 50 MiB                |

The tray holds **eight files across the whole drop**, including its Storm
parts. The composer skips duplicates and extra files and keeps the files you
already selected.

An AVIF must contain one still image with at most **64 million pixels**.
Neither side can exceed **16,383 pixels**. The composer accepts uppercase
`.AVIF` and AVIF files even when the browser reports a generic or empty file
type. Export a still AVIF or use GIF for animation. Renaming a file does not
convert it. The composer rejects mislabeled AVIF files, HEIC/HEIF, SVG, BMP,
TIFF and JPEG XL.

A small compressed file can still take too much memory to process. When the
server re-encodes an animated GIF or WebP, it allows up to **512 MiB** of
estimated working memory. The calculation counts every frame and depends on
the dimensions and color depth. Larger frames leave room for fewer frames.

## Metadata removed from posted images

For chat, replies and direct messages, 6529 removes identifying details from
images before publishing them. These include location, camera details and
serial numbers, owner and artist names, capture date and time, embedded
thumbnails, and XMP and IPTC data. Chat uploads get a neutral public file name.

Media attached to a decision entry keeps the artist's original file,
including its embedded details and file name. Check those details before
submitting. For images pasted into an entry's text, the chat rules apply.

## Editing a draft

- **AVIF from a website.** Upload the `.avif` file as usual. The service
  applies the image orientation and converts it to WebP for display in
  browsers and older apps. A prepared AVIF counts toward a Wave's image
  requirement. Check the other [submission requirements](feature-metadata-submissions.md)
  before posting.
- **Screenshots and captions.** Inline images stay between the paragraphs
  where you insert them. Compact previews leave space for text, even around
  portrait screenshots. The composer keeps the cursor in view as you type.
  You can scroll to another part of the draft.
- **Removing an inline image.** Choose `Remove image` or select the image
  and press Backspace or Delete. Undo restores it in its original place.

## When an upload stalls

The composer waits up to 30 seconds for an upload to start or for a part's
upload link. If a part sends no new bytes for 60 seconds, the composer stops
that transfer. It retries a stalled part or link request up to three times.
A slow transfer can continue as long as it keeps sending more bytes.

The composer waits up to two minutes for the server to assemble the parts.
It does not automatically retry a timed-out start or completion request.
The server may still finish assembling a file after the composer stops waiting.

Each inline image has a **three-minute total limit**. It applies even during
a retry or while the server assembles the parts. Leaving the composer cancels
pending file preparation.

## Failure and recovery

- **Unsupported file.** Export the file in a supported format. The composer
  rejects the same file again if you retry it unchanged.
- **Invalid, empty, oversized or corrupt image.** Check the file named in
  the message. Select a complete file within the size limit. If processing
  fails, reduce the dimensions or frame count and select the image again.
- **Upload or processing failure.** The composer removes the failed inline
  placeholder or pending tray image. Your text, including a caption pasted
  with the image, and other files stay in the draft. Retry when your
  connection or the service recovers.
- **Upload limit reached.** The default limit per profile is 500 uploads or
  20 GiB of media and attachments in any rolling 24 hours, whichever comes
  first. The composer keeps your other files and text. Try again later.
- **Media too large at completion.** The server rejects direct media uploads
  over 500 MiB. Check the limit in the message and choose a smaller file.
- **No upload control.** Sign in with a profile and check that the Wave
  allows you to post. Uploading media does not change your access.

## Limitations

Profile pictures, Wave pictures, meme submissions, distribution photos and
Profile CMS have separate upload rules. Compact previews apply only while
you compose a drop. Posted images keep their normal display size.

The composer does not save drafts that contain inline images. Before you
leave, copy any text you want to keep.
