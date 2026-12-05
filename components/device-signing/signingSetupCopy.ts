/**
 * Copy for turning on signed posts where posts must be signed by this
 * device. It stays out of the shared message catalog, which every page loads:
 * only the setup prompt (loaded when a write needs it) and the composer use it.
 * en-US only, like the rest of the signed-posts copy while it is staged.
 */
export const SIGNING_SETUP_COPY = {
  title: "Turn on signed posts on this device",
  body: "Posts in this wave are signed by your device. Your wallet signs once to turn this on. Nothing has been sent yet.",
  bodyShort:
    "Turn on signed posts on this device to do this here. Nothing has been sent yet.",
  action: "Turn on",
  notNow: "Not now",
  declinedPost: "To post in this wave, turn on signed posts on this device.",
  declinedOther:
    "To edit, delete or react in this wave, turn on signed posts on this device.",
  notice: "Turn on signed posts on this device to post here",
  unsupportedTitle: "Your browser can't sign posts yet",
  unsupportedBody: "Update it to post in this wave.",
  unsupportedNotice:
    "Your browser can't sign posts yet. Update it to post in this wave.",
  unsupportedClose: "OK",
} as const;
