import type { SupportedLocale } from "@/i18n/locales";

/**
 * The words of an entry's edit on the 6529 Network, for the author and for
 * the voters whose votes it reset. They follow the chain spec's own
 * sentences ("What the app shows"), in plain words: an edit resets every
 * vote on the entry, and the voters can use that credit again at once.
 */

const count = (locale: SupportedLocale, value: number | bigint): string =>
  new Intl.NumberFormat(locale).format(value);

/** "9 minutes left", "1 minute left". */
function editTimeLeft(locale: SupportedLocale, minutes: number): string {
  return minutes === 1
    ? "1 minute left"
    : `${count(locale, minutes)} minutes left`;
}

/** What the author reads before editing, with the minutes the window has left. */
export function editPrompt(locale: SupportedLocale, minutes: number): string {
  return `Edit your entry? ${editTimeLeft(locale, minutes)}. Editing resets every vote on it, and the voters get their votes back.`;
}

/**
 * What a voter reads on an entry an edit replaced, with their own number
 * of votes on it; null with none. The credit is free from the edit's
 * block: the sentence never says a vote was released, which only a later
 * block does. The number is whole and exact, however large.
 */
export function editedVoterNote(
  locale: SupportedLocale,
  votes: bigint
): string | null {
  if (votes <= 0n) {
    return null;
  }
  return votes === 1n
    ? "This entry was edited, so your 1 vote on it was reset. You can use it again."
    : `This entry was edited, so your ${count(locale, votes)} votes on it were reset. You can use them again.`;
}

/** A media file's kind in plain words, from its type. */
const mediaKind = (mimeType: string): string => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  return "file";
};

export const EDIT_WORDS = {
  action: "Edit",
  title: "Edit your entry",
  textField: "Text",
  save: "Save edit",
  closed:
    "The 15 minutes to edit this entry are over, so it can't be edited any more.",
  mediaKept:
    "Your entry keeps its current media unless you replace it or add a new file below.",
  mediaReplacing:
    "Your current media will be removed. Add the new file below, or keep the current media.",
  mediaLink: (mimeType: string) => `Current ${mediaKind(mimeType)}`,
  filesKept: (files: number) =>
    files === 1 ? "1 attached file stays" : `${files} attached files stay`,
  replaceMedia: "Replace",
  keepMedia: "Keep current media",
  unavailable:
    "Editing entries isn't available right now. Nothing was signed. Try again later.",
  behind:
    "Your last edit isn't on this page yet, so you can't edit again until it shows here. Reload the page to check.",
  unread:
    "Your entry's latest version couldn't be read from the 6529 Network, so it can't be edited right now. Reload the page to try again.",
  networkUnread:
    "The 6529 Network couldn't be read just now. Nothing was signed. Try again.",
  tooLong:
    "Your entry's text is too long. Shorten it and save again. Nothing was signed.",
  notInGroup:
    "You aren't in the group that can enter this decision, so you can't edit this entry.",
  fromEntry:
    "To edit this entry, open it and use its Edit button. Nothing was uploaded or signed.",
  competitionReading: "Loading this competition…",
  competitionUnread:
    "This competition couldn't be loaded, so the edit can't open. Nothing was uploaded or signed. To try again, press Cancel, then Edit.",
  cancel: "Cancel",
  edited: "Edited",
  editedNote: "Its author changed it in the 15 minutes after entering it.",
} as const;
