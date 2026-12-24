# Wave Drop Composer Media Uploads

## Overview

Add media with the upload button, by dragging files onto a chat, or by dragging
or pasting them into the text editor. Unsupported files are reported immediately
by name, with the supported formats. Existing text and valid files stay in the
draft.

## Location in the Site

- Wave thread composer and replies: `/waves/{waveId}`
- Direct-message composer and replies: `/messages/{waveId}`
- Create-wave `Description` step: `/waves/create`, including modal flows

## Entry Points

- Choose `Upload a file` or `Upload media` in the composer.
- Drag files onto the chat to add them to the file tray.
- Focus the text editor, then drag or paste images to insert them inline.
  Other supported files go to the file tray.

## User Journey

1. Add files to an available composer.
2. Check any rejection message. It names every unsupported file and lists the
   formats below. Supported files from the same batch can still be added.
3. Wait for image preparation to finish. An inline image shows a compact
   preview with an uploading indicator. Its frame keeps the same size when
   uploading finishes. Every image selected for the tray uploads and passes
   processing before it can be posted; the composer shows its progress.
4. Add or edit the message. Sending and continuing a Storm wait for pending
   image preparation to finish.
5. Send the drop, then select its image to open the image viewer.

## Supported Formats and Limits

- Images: PNG, JPG/JPEG, GIF, WebP, and **AVIF still images**.
- Video: MP4, MOV (including `.qt`), and AVI.
- Audio: MP3 (including `.mpeg` audio), WAV, AAC, and OGG.
- 3D: GLB.
- Attachments: PDF and CSV.
- Files must be non-empty. Images are limited to **256 MiB**; other media is
  limited to **500 MiB**.
- PDF files: up to **25 MiB** and **100 pages**. CSV files: up to **50 MiB**.
  These size limits use MiB (1,048,576 bytes); some upload controls label them MB.
- The file tray allows **eight files across the whole drop**, including its
  Storm parts. Excess files are skipped; existing selections are kept.
- AVIF images must contain a single still image, with at most **64 million
  pixels** and no side longer than **16,383 pixels**.

## Photo Privacy

- Images posted in chat, replies, and direct messages are published without
  identifying metadata: location, camera details and serial numbers, owner and
  artist names, capture date and time, embedded thumbnails, and XMP and IPTC
  data. Every chat upload also gets a neutral public file name.
- Decision entries are the exception. Media attached to a decision entry keeps
  the artist's original file, including its embedded details and file name.
  Check those details before submitting if you do not want them public. Images
  pasted into an entry's text are treated like chat images.

## Common Scenarios

- **Saved an AVIF from a website:** upload the `.avif` file normally. It is
  converted to WebP so that supported browsers and older apps can display it.
  Conversion applies orientation and removes embedded metadata.
- **Adding several files:** a rejected file does not cancel valid files in the
  batch. Duplicate selections and files beyond the count limit are skipped.
- **Pasting a caption and image:** the text is preserved even if the image is
  rejected or its upload fails.
- **Writing around screenshots:** inline images stay where you insert them,
  between your text. Compact previews leave space for nearby text, including
  portrait screenshots. While writing, the composer keeps the cursor in view;
  you can still scroll to read another part of the draft.
- **Removing an inline image:** choose its `Remove image` X, or select the image
  and press Backspace or Delete. Undo restores the image in its original place.
- **Posting to a wave that requires images:** a prepared AVIF counts as an image.
  The wave's other participation requirements still apply.

## Edge Cases

- Uppercase `.AVIF` and AVIF files with an empty or generic browser MIME type
  are accepted. Renaming another file to `.avif`, or an AVIF to `.jpg`, does not
  convert it and is rejected.
- Animated AVIF is unsupported. Export a still image or use GIF for animation.
- HEIC/HEIF, SVG, BMP, TIFF, and JPEG XL are unsupported image uploads.
- A slow upload or processing step keeps the image pending. Text remains
  editable. A file part whose upload link request or transfer stalls is
  retried, and the upload fails with an error if those retries also fail. A
  stalled start or completion request is not retried: the upload fails after
  that one timeout. Each inline image upload also has a three-minute overall
  limit. Reaching it fails the upload, even if a retry or the completion request
  is still pending. Leaving the composer cancels pending file preparation.

## Failure and Recovery

- **Unsupported file:** choose a listed format or export the file into one.
  Retrying the unchanged unsupported file will not help.
- **Invalid, empty, oversized, or corrupt image:** the message names the file.
  Choose a complete file within its limits; export a smaller image if needed.
  Image dimensions and animation frames also affect processing limits, even
  when the compressed file is small. If the image is too large to process,
  reduce its dimensions or frame count and select it again. Image validation
  happens when the file is added; a failed image is not posted with the message.
- **Upload or processing failure:** a failed inline placeholder or pending tray
  image is removed. Other text and files remain. Retry a valid file when the
  connection or service recovers.
- **Upload limit reached:** each profile can upload up to 500 files or 20 GiB
  of media and attachments in any 24 hours. The message says the limit is
  reached; nothing is retried automatically. Try again later; your text and
  other files stay in the composer.
- **Media too large at completion:** media over 500 MiB is refused when its
  upload finishes, with the size limit in the message. Choose a smaller file.
- **No upload control:** sign in with a profile and check that the wave allows
  you to post. Uploading media does not override wave access rules.

## Limitations / Notes

The format list applies to drop media. Profile pictures, wave pictures, meme
submissions, distribution photos, and Profile CMS have their own upload rules.
Inline images show an uploading indicator rather than a per-image progress bar.
Compact sizing applies only while composing; posted images keep their normal
display. Drafts containing inline images are not saved when you leave the composer.

## Related Pages

- [Wave Composer Index](README.md)
- [Waves Index](../README.md)
- [Wave Creation Description Step](../create/feature-description-step.md)
- [Wave Drop Composer Enter-Key Behavior](feature-enter-key-behavior.md)
- [Wave Drop Composer Metadata Submissions](feature-metadata-submissions.md)
- [Image Viewer and Scaling](../drop-actions/feature-image-viewer-and-scaling.md)
- [Docs Home](../../README.md)
