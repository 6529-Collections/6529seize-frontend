"use client";

import { type RefObject, useEffect } from "react";

export function useRestoreDropEditFocus(
  dropRef: RefObject<HTMLElement | null>,
  saveError: Error | null
) {
  // A fast rejection can skip the pending render. Restore focus on the
  // actual failure, but leave it alone if the user moved to another control.
  useEffect(() => {
    if (!saveError) return;
    const edit =
      dropRef.current?.querySelector<HTMLElement>("[data-editor-mode]");
    const textbox = edit?.querySelector<HTMLElement>('[role="textbox"]');
    if (!edit || !textbox) return;

    const restoreFocus = () => {
      if (
        // WebKit can focus the containing scroller when Save is clicked.
        document.activeElement?.contains(edit) ||
        edit.contains(document.activeElement)
      ) {
        textbox.focus();
      }
    };
    if (textbox.isContentEditable) {
      restoreFocus();
      return;
    }

    // Lexical restores contentEditable in a separate render after a save.
    const observer = new MutationObserver(() => {
      if (!textbox.isContentEditable) return;
      observer.disconnect();
      restoreFocus();
    });
    observer.observe(textbox, { attributeFilter: ["contenteditable"] });
    return () => observer.disconnect();
  }, [dropRef, saveError]);
}
