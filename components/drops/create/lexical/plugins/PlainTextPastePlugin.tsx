"use client";

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  COMMAND_PRIORITY_LOW,
  PASTE_COMMAND,
  $getSelection,
  $isRangeSelection,
} from "lexical";
import { useEffect } from "react";
import { insertRangeSelectionText } from "./insertRangeSelectionText";

const TEXT_MIME_TYPE = "text/plain";
const URI_LIST_MIME_TYPE = "text/uri-list";

const getClipboardText = (clipboardData: DataTransfer): string =>
  clipboardData.getData(TEXT_MIME_TYPE) ||
  clipboardData.getData(URI_LIST_MIME_TYPE);

export default function PlainTextPastePlugin({
  disabled = false,
}: {
  readonly disabled?: boolean | undefined;
}): null {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    return editor.registerCommand<ClipboardEvent>(
      PASTE_COMMAND,
      (event) => {
        if (disabled) {
          event.preventDefault();
          return true;
        }

        const clipboardData = event.clipboardData;
        if (!clipboardData) {
          return false;
        }

        if (clipboardData.files.length > 0) {
          return false;
        }

        const text = getClipboardText(clipboardData);
        if (!text.length) {
          return false;
        }

        event.preventDefault();

        editor.update(() => {
          const selection = $getSelection();
          if (!selection) {
            return;
          }

          if ($isRangeSelection(selection)) {
            insertRangeSelectionText(selection, text);
            return;
          }

          selection.insertRawText(text);
        });

        return true;
      },
      COMMAND_PRIORITY_LOW
    );
  }, [disabled, editor]);

  return null;
}
