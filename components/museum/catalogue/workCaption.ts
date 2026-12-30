import { formatList } from "@/i18n/format";
import type { MessageLocale } from "@/i18n/locales";

/** A supplied caption stays intact. Catalogue captions join the original
 * names in the reader's language, keeping the recorded title and date. */
export type ArtworkCaption =
  | string
  | Readonly<{
      artists: readonly string[];
      title: string;
      date: string | null;
    }>;

export function formatWorkCaption(
  caption: ArtworkCaption,
  locale: MessageLocale
): string {
  if (typeof caption === "string") return caption;
  return [formatList(locale, caption.artists), caption.title, caption.date]
    .filter((part): part is string => part !== null && part !== "")
    .join(", ");
}
