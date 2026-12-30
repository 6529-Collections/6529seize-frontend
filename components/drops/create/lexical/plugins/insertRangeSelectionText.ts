import type { RangeSelection } from "lexical";

const NEWLINE_OR_TAB_REGEX = /(\r?\n|\t)/;

export function insertRangeSelectionText(
  selection: Pick<RangeSelection, "insertParagraph" | "insertText">,
  text: string
): void {
  for (const part of text.split(NEWLINE_OR_TAB_REGEX)) {
    if (part === "\n" || part === "\r\n") {
      selection.insertParagraph();
    } else if (part.length > 0) {
      selection.insertText(part);
    }
  }
}
