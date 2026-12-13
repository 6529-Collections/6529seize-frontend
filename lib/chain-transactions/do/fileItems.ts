import type { FileHow, FileTyped } from "./kinds";

/**
 * A file a file field reads (entry.ts `file`): read in the browser, never
 * uploaded, at most 1 MB of UTF-8 text, and turned into the items the
 * field offers by the entry's own `read`.
 */

/** The file's items, or why it can't be read, as the field holds them. */
export function readFileItems(
  _file: Blob,
  _read: FileHow["read"]
): Promise<FileTyped> {
  return Promise.resolve({
    name: "",
    problem: { words: "transactions.doScreen.cantFill" },
    picked: [],
  });
}
