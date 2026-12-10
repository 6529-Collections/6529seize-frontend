"use client";

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $getRoot, type EditorState } from "lexical";
import { useLayoutEffect, useRef } from "react";

/**
 * Reports the editor's state once, when it holds the content it started
 * with and before any input can reach it. The report runs once an update
 * has committed: marking the root dirty makes this one commit, since an
 * update that changes nothing never reports. The update runs before the
 * browser paints the editor, and commits right after this render, so no
 * typing, paste or drop can come first.
 */
export default function DraftReadyPlugin({
  onReady,
}: {
  readonly onReady: (editorState: EditorState) => void;
}): null {
  const [editor] = useLexicalComposerContext();
  const reported = useRef(false);

  useLayoutEffect(() => {
    if (reported.current) {
      return;
    }
    reported.current = true;
    editor.update(() => $getRoot().markDirty(), {
      tag: "history-merge",
      onUpdate: () => onReady(editor.getEditorState()),
    });
  }, [editor, onReady]);

  return null;
}
