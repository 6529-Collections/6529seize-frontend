import type { CatalogueWork } from "@/lib/museum/catalogue/types";

/** True when `title` ends with `text` as words of its own, not inside a number. */
function endsWithWords(title: string, text: string): boolean {
  if (!title.endsWith(text)) return false;
  const before = title.slice(0, title.length - text.length);
  return before === "" || /[\s,(]$/u.test(before);
}

/**
 * The date a caption adds after the title: the work's date, unless the
 * title already ends with it ("Ad Campaign, 1975", "Untitled (1975)") or
 * with its year ("Truro, Massachusetts, 1976" for "12 July 1976"), so no
 * caption repeats its year. Null when there is nothing to add.
 */
export function captionDate(
  work: Pick<CatalogueWork, "title" | "date">
): string | null {
  const date = work.date?.trim() ?? "";
  if (date === "") return null;
  const title = work.title.trimEnd().replace(/\)$/u, "");
  if (endsWithWords(title, date)) return null;
  const year = /\b(\d{4})$/u.exec(date)?.[1];
  return year !== undefined && endsWithWords(title, year) ? null : date;
}
