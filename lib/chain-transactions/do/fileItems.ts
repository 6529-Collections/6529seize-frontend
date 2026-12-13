import "@/i18n/namespaces/transactions";

import type { DoField, DoPickItem, DoSay } from "./entry";
import { pickItemsProblems, takesFound } from "./pickRules";

/**
 * A file field's items (entry.ts `DoField` "file"): the file a person
 * chooses is read in the browser, never uploaded, and its text turned
 * into items the way a pick offers them.
 */

/** The largest file a file field reads: 1 MB, 1,048,576 bytes. */
export const DO_FILE_MAX_BYTES = 1024 * 1024;

/**
 * A file's items; or the words the screen shows instead of any, for what
 * is in the person's file; or, for items the entry's `read` made wrong,
 * its mistakes (pickRules.ts `pickItemsProblems`), which the screen
 * shows as the entry's, never the person's. Only items can be picked.
 */
type FileItems =
  | { readonly items: readonly DoPickItem[] }
  | { readonly refused: DoSay }
  | { readonly problems: readonly string[] };

type FileField = Extract<DoField, { readonly kind: "file" }>;

const UNREAD: FileItems = { refused: { words: "transactions.doFile.unread" } };

/**
 * The items `file` gives `field`. A file over DO_FILE_MAX_BYTES isn't read
 * at all. Its bytes must be UTF-8 (a byte-order mark is dropped), and
 * `read` must take its text, without throwing, and find something in it
 * to choose; a file that lists one item twice gives none. Each of those
 * gives words and nothing to pick, so nothing from it can be signed.
 * `top` says whether the field is at the body's top level, where a file
 * that picks one may carry what its items found (`DoPickItem.found`).
 */
export async function fileItems(
  field: Pick<FileField, "read" | "many" | "fills"> & { readonly top: boolean },
  file: Blob
): Promise<FileItems> {
  if (file.size > DO_FILE_MAX_BYTES) {
    return {
      refused: { words: "transactions.doFile.tooBig", values: { max: "1 MB" } },
    };
  }
  let items: readonly DoPickItem[] | null;
  try {
    const bytes = await file.arrayBuffer();
    items = field.read(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return UNREAD;
  }
  if (items === null) {
    return UNREAD;
  }
  if (items.length === 0) {
    return { refused: { words: "transactions.doFile.empty" } };
  }
  if (new Set(items.map((item) => item.key)).size !== items.length) {
    return { refused: { words: "transactions.doFile.twice" } };
  }
  const problems = pickItemsProblems(
    items,
    field.many,
    field.fills ?? [],
    takesFound({ kind: "file", many: field.many }, field.top)
  );
  return problems.length === 0 ? { items } : { problems };
}
