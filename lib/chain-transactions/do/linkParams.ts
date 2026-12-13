import type { DoEntry, DoParams } from "./entry";

/**
 * The values a link gives a /transactions/do screen ("?wave=…"): only
 * those its entry declares (`query`), each checked by the entry's own
 * test before anything is read. A value the test refuses stops the screen,
 * and the form never starts from it; a value the entry doesn't declare is
 * left alone.
 */

/** The link's values, or the name of the first one refused. */
export type LinkParams =
  | { readonly params: DoParams }
  | { readonly refused: string };

/** What reading a link's values needs: URLSearchParams, or Next's copy. */
export interface SearchLike {
  get(name: string): string | null;
}

export function linkParams(
  entry: DoEntry,
  search: SearchLike | null
): LinkParams {
  const params: Record<string, string> = {};
  for (const [name, test] of Object.entries(entry.query ?? {})) {
    const value = search?.get(name) ?? null;
    if (value === null) {
      continue;
    }
    if (!test(value)) {
      return { refused: name };
    }
    params[name] = value;
  }
  return { params };
}
