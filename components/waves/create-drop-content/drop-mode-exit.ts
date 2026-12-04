import { ChatRestriction } from "@/hooks/useDropPriviledges";
import { DropMode } from "../dropComposer.types";

/**
 * How the composer's drop-mode toggle may be left: the label for closing a
 * fixed drop mode, whether the toggle can go back to chat, and whether slow
 * mode is what blocks chat.
 */
export function getDropModeExitProps(
  fixedDropMode: DropMode,
  chatRestriction: ChatRestriction | null,
  hasExitFixedDropMode: boolean
): {
  readonly dropModeToggleExitLabel: string | null;
  readonly canExitDropMode: boolean;
  readonly isChatBlockedBySlowMode: boolean;
} {
  const exitsFixedDropMode =
    fixedDropMode === DropMode.PARTICIPATION && hasExitFixedDropMode;
  return {
    dropModeToggleExitLabel: exitsFixedDropMode ? "Close create drop" : null,
    canExitDropMode:
      (fixedDropMode === DropMode.BOTH &&
        (chatRestriction === null ||
          chatRestriction === ChatRestriction.SLOW_MODE)) ||
      exitsFixedDropMode,
    isChatBlockedBySlowMode: chatRestriction === ChatRestriction.SLOW_MODE,
  };
}
