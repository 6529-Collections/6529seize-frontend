import type { CatalogueWork } from "@/lib/museum/catalogue/types";

/**
 * The date a caption adds after the title: the work's date, unless the
 * title already ends with it ("Ad Campaign, 1975", "Untitled (1975)"), so no
 * caption repeats its year. Null when there is nothing to add.
 */
export function captionDate(
  work: Pick<CatalogueWork, "title" | "date">
): string | null {
  const date = work.date?.trim() ?? "";
  if (date === "") return null;
  const title = work.title.trimEnd().replace(/\)$/u, "");
  if (!title.endsWith(date)) return date;
  const before = title.slice(0, title.length - date.length);
  // The year stands as its own word in the title, not inside a number.
  return before === "" || /[\s,(]$/u.test(before) ? null : date;
}
