/**
 * Copy for the signing prompts in a wave that takes no unsigned write. It
 * stays out of the shared message catalog, which every page loads: only the
 * prompts use it, and they load when a write needs one. en-US only, like the
 * rest of the signed-posts copy while it is staged.
 */
export const SIGNING_REQUIRED_COPY = {
  failed:
    "Nothing has been sent yet. This browser couldn't finish signing it. Try again, or cancel.",
  rejected:
    "Nothing has been sent yet. 6529.io didn't accept this browser's signature. Try again, or cancel.",
} as const;
