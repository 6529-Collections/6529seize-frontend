import type { DoField, DoPickItem, DoSay } from "./entry";

/**
 * A file field's items (entry.ts `DoField` "file"): the file a person
 * chooses is read in the browser, never uploaded, and its text turned
 * into items the way a pick offers them.
 */

/** The largest file a file field reads: 1 MB. */
export const DO_FILE_MAX_BYTES = 1024 * 1024;

/** A file's items, or the words the screen shows instead of any. */
type FileItems =
  | { readonly items: readonly DoPickItem[] }
  | { readonly refused: DoSay };

type FileField = Extract<DoField, { readonly kind: "file" }>;

const UNREAD: FileItems = { refused: { words: "transactions.doFile.unread" } };

/**
 * The items `file` gives `field`. A file over DO_FILE_MAX_BYTES isn't read
 * at all. Its bytes must be UTF-8 (a byte-order mark is dropped), `read`
 * must take its text, and each item must have a key of its own: a file
 * that lists one twice gives none. Anything else gives words and nothing
 * to pick, so nothing from it can be signed.
 */
export async function fileItems(
  field: Pick<FileField, "read">,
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
  const keys = new Set(items.map((item) => item.key));
  return keys.size === items.length
    ? { items }
    : { refused: { words: "transactions.doFile.twice" } };
}
