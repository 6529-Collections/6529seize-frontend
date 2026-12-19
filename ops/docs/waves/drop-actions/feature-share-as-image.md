# Share posts as an image

Use `Share as image` to save up to 20 posts from a Wave or direct message as
one PNG. You can return to the conversation from the preview, adjust the
selection and keep the first post you chose.

Your device creates the PNG. The preview can fetch pictures over the
network. Creating the image does not send the finished PNG to 6529.
If you share it, the app you choose receives the file.

## Choose the posts

Open the conversation at `/waves/{waveId}` or `/messages/{waveId}`. If you have
a single post open in an overlay, close it first.

1. On a touch screen, [press and hold the first post](feature-touch-drop-menu.md)
   and choose `Share as image`. On desktop, open the post's `More actions`
   menu and choose `Share as image`. If you're signed out on desktop, use the
   image button beside `Copy link`.
2. Select the last post. The image includes the loaded posts between the two.
   To share only the first post, select it again.
3. If the selection bar reports missing posts, scroll through the range to
   load them. If you select more than 20 posts, choose a closer last post to
   enable `Next`.
4. Select `Next` to preview the image. To stop before the preview, select
   `Cancel` or press `Escape`.

In the preview, choose `Back to choosing posts` or press Back in the Android
app to return with your selection intact. Choose `Close` to clear the selection.

## Check the preview

The PNG is 1080 pixels wide. The preview scales it to fit your screen. Each
post shows the author's picture, handle and level, the text, custom emoji
and the first image. Videos and files get a `Video or file not shown` label.
You can turn off `Wave name and date` and `Reactions` separately.

Readers can see reaction counts if you include them. They cannot tell which
reactions are yours. The image leaves out your unread line, badges, profile
button, message box, drafts and phone status bar.

Under `Times`, choose how readers see when each post appeared.

- `UTC` is the default, regardless of your [display time zone](../header/feature-display-time-zone.md).
- `Time since first post` shows elapsed time, such as `+0 min` and `+2 min`.
- `Hide times` removes post times. The date stays if you keep the header.
- `Another time zone` lets you choose a zone. If you pick your device's zone,
  the preview warns that readers can work out your local time zone.

## Save or share the image

For direct messages and Waves visible only to a group, the dialog reminds
you to check the audience before sharing. The file name omits the conversation
name and uses `6529-posts-{date}.png`. Check the preview carefully. The image
can still show the conversation name and the authors.

Public Wave files use the Wave name when available.
The date in the file name is the first post's UTC date.

- In a browser, choose `Download image`. Some browsers also offer
  `Copy image` for the clipboard and `Share…` for the system share sheet.
- In the app, choose `Save or share` to open the system share sheet. If you see
  separate buttons, use `Download image` to save to your device or `Share…` to
  choose another app. On Android, `Download image` saves to the gallery.
- `Copy text` copies the posts with the same times as the preview. To copy
  only part of a post, [select the text in the conversation](feature-selection-copy.md).

## If an image is missing

A warning tells you how many pictures the browser couldn't read. Dark
placeholders mark those pictures in the PNG.

If you see `Couldn't make the image. Nothing was shared. Try again.`, repeat
the action from the preview. You can still use `Copy text` to share the words.
