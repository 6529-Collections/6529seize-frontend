import { selectPluralCategory } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import "@/i18n/namespaces/competitions";
import { getMessageLocale, t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";

/**
 * The words of an entry's edit on the 6529 Network, for the author and for
 * the voters whose votes it reset. They follow the chain spec's own
 * sentences ("What the app shows"), in plain words: an edit resets every
 * vote on the entry, and the voters can use that credit again at once.
 */

// Intl.PluralRules takes a number. For large whole counts, our locales use
// the last digits (Russian) or multiples of one million (French, Spanish,
// Portuguese). Keep those digits and distinguish large counts from 0 and 1.
// Only the plural category uses this sample. Display the original bigint.
function pluralSample(value: number | bigint): number {
  if (typeof value === "number") return value;
  return Number(value < 1_000_000n ? value : 1_000_000n + (value % 1_000_000n));
}

function editCount(
  locale: SupportedLocale,
  family: "prompt" | "votesReset" | "filesKept",
  value: number | bigint
): string {
  const category = selectPluralCategory(locale, pluralSample(value));
  const form =
    category === "one" || category === "few" || category === "many"
      ? category
      : "other";
  const key = `chainIdentity.waves.entryEdit.${family}.${form}` as const;
  // When a dictionary is still loading, English uses singular only for 1.
  const fallback = value === 1 || value === 1n ? "one" : "other";
  const count = new Intl.NumberFormat(
    locale,
    family === "filesKept" ? { useGrouping: false } : {}
  ).format(value);
  return getMessageLocale(locale, key) === "en-US"
    ? t("en-US", `chainIdentity.waves.entryEdit.${family}.${fallback}`, {
        count,
      })
    : t(locale, key, { count });
}

/** What the author reads before editing, with the minutes the window has left. */
export function editPrompt(locale: SupportedLocale, minutes: number): string {
  return editCount(locale, "prompt", minutes);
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
  return editCount(locale, "votesReset", votes);
}

/** A media file's kind in plain words, from its type. */
const mediaKind = (mimeType: string): "image" | "video" | "audio" | "file" => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  return "file";
};

export function entryEditWords(locale: SupportedLocale) {
  return {
    action: t(locale, "common.edit"),
    title: t(locale, "chainIdentity.waves.entryEdit.title"),
    textField: t(locale, "competitions.metadata.STRING"),
    save: t(locale, "chainIdentity.waves.entryEdit.save"),
    closed: t(locale, "chainIdentity.waves.entryEdit.closed"),
    mediaKept: t(locale, "chainIdentity.waves.entryEdit.mediaKept"),
    mediaReplacing: t(locale, "chainIdentity.waves.entryEdit.mediaReplacing"),
    mediaLink: (mimeType: string) =>
      t(
        locale,
        `chainIdentity.waves.entryEdit.mediaLink.${mediaKind(mimeType)}`
      ),
    filesKept: (files: number) => editCount(locale, "filesKept", files),
    replaceMedia: t(locale, "chainIdentity.waves.entryEdit.replaceMedia"),
    keepMedia: t(locale, "chainIdentity.waves.entryEdit.keepMedia"),
    unavailable: t(locale, "chainIdentity.waves.entryEdit.unavailable"),
    behind: t(locale, "chainIdentity.waves.entryEdit.behind"),
    unread: t(locale, "chainIdentity.waves.entryEdit.unread"),
    networkUnread: t(locale, "chainIdentity.waves.entryEdit.networkUnread"),
    tooLong: t(locale, "chainIdentity.waves.entryEdit.tooLong"),
    notInGroup: t(locale, "chainIdentity.waves.entryEdit.notInGroup"),
    fromEntry: t(locale, "chainIdentity.waves.entryEdit.fromEntry"),
    edited: t(locale, "chainIdentity.waves.entryEdit.edited"),
    editedNote: t(locale, "chainIdentity.waves.entryEdit.editedNote"),
  } as const;
}
