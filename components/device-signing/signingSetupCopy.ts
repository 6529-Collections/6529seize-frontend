/**
 * Copy for signing in again where posts must be signed by this device. It
 * stays out of the shared message catalog, which every page loads: only the
 * sign-in prompt (loaded when a write needs it) and the composer use it.
 * en-US only, like the rest of the signed-posts copy while it is staged.
 */
export const SIGNING_SETUP_COPY = {
  title: "Sign in again on this device",
  body: "Posts in this wave are signed by your device. Sign in again once with your wallet to set it up. Nothing has been sent yet.",
  bodyShort:
    "Sign in again once on this device to do this here. Nothing has been sent yet.",
  action: "Sign in again",
  notNow: "Not now",
  declinedPost: "To post in this wave, sign in again once on this device.",
  declinedOther:
    "To edit, delete or react in this wave, sign in again once on this device.",
  notice: "Sign in again once on this device to post here",
  unsupportedTitle: "Your browser can't sign posts yet",
  unsupportedBody: "Update it to post in this wave.",
  unsupportedNotice:
    "Your browser can't sign posts yet. Update it to post in this wave.",
  unsupportedClose: "OK",
} as const;
