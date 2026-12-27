"use client";

import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import {
  $createParagraphNode,
  $getSelection,
  $insertNodes,
  $isNodeSelection,
  $isRangeSelection,
  COMMAND_PRIORITY_HIGH,
  KEY_ENTER_COMMAND,
} from "lexical";
import { useEffect, useRef } from "react";
import { $isListItemNode, $isListNode } from "@lexical/list";
import { $isHeadingNode } from "@lexical/rich-text";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import useCapacitor from "@/hooks/useCapacitor";

interface EnterKeyProps {
  readonly disabled: boolean;
  readonly handleSubmit: () => void;
  readonly canSubmitWithEnter: () => boolean;
}

export default function EnterKeyPlugin(props: EnterKeyProps) {
  const isMobile = useIsMobileDevice();
  const { isCapacitor } = useCapacitor();
  return (
    <EditorEnterKeyPlugin {...props} isMobileOrApp={isMobile || isCapacitor} />
  );
}

export function EditorEnterKeyPlugin({
  disabled,
  handleSubmit,
  canSubmitWithEnter,
  isMobileOrApp,
}: EnterKeyProps & { readonly isMobileOrApp: boolean }) {
  const disabledRef = useRef(disabled);
  const handleSubmitRef = useRef(handleSubmit);
  const canSubmitWithEnterRef = useRef(canSubmitWithEnter);

  useEffect(() => {
    disabledRef.current = disabled;
  }, [disabled]);

  useEffect(() => {
    handleSubmitRef.current = handleSubmit;
  }, [handleSubmit]);

  useEffect(() => {
    canSubmitWithEnterRef.current = canSubmitWithEnter;
  }, [canSubmitWithEnter]);

  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    const insertParagraph = ({ forceParagraph = false } = {}) => {
      editor.update(() => {
        const currentSelection = $getSelection();

        if ($isRangeSelection(currentSelection)) {
          currentSelection.insertParagraph();

          if (forceParagraph) {
            const updatedSelection = $getSelection();
            if ($isRangeSelection(updatedSelection)) {
              const topLevelElement = updatedSelection.anchor
                .getNode()
                .getTopLevelElementOrThrow();

              if ($isHeadingNode(topLevelElement)) {
                const paragraphNode = $createParagraphNode();
                paragraphNode.append(...topLevelElement.getChildren());
                topLevelElement.replace(paragraphNode);
                paragraphNode.selectStart();
              }
            }
          }

          return;
        }

        if ($isNodeSelection(currentSelection)) {
          const paragraphNode = $createParagraphNode();
          $insertNodes([paragraphNode]);
          paragraphNode.selectStart();
        }
      });
    };

    return editor.registerCommand(
      KEY_ENTER_COMMAND,
      (event) => {
        // Let the native IME confirm text without submitting or inserting a paragraph.
        if (editor.isComposing() || event?.isComposing) return true;
        if (disabledRef.current || !canSubmitWithEnterRef.current()) {
          // Let the mention plugin handle the Enter key
          return false; // Allows the mention plugin to process the Enter key
        }

        if (isMobileOrApp) {
          return true;
        }
        const selection = $getSelection();
        if ($isRangeSelection(selection)) {
          // Formatted text and links can be nested inside the list item.
          const anchor = selection.anchor.getNode();
          if (
            $isListItemNode(anchor) ||
            $isListNode(anchor.getTopLevelElement())
          ) {
            return false;
          }
          const parentNode = anchor.getParent() ?? anchor.getTopLevelElement();
          if ($isHeadingNode(parentNode) && event?.shiftKey) {
            event.preventDefault();
            insertParagraph({ forceParagraph: true });
            return true;
          }
        }

        if (event?.shiftKey) {
          event.preventDefault();
          insertParagraph();
          return true;
        } else {
          // Handle Enter (Submit)
          event?.preventDefault();
          handleSubmitRef.current(); // Your submit function
          return true; // Prevents the default behavior
        }
      },
      COMMAND_PRIORITY_HIGH
    );
  }, [editor, isMobileOrApp]);

  return null;
}
