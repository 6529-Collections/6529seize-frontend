/** @jest-environment node */
import { getDropModeExitProps } from "@/components/waves/create-drop-content/drop-mode-exit";
import { DropMode } from "@/components/waves/dropComposer.types";
import { ChatRestriction } from "@/hooks/useDropPriviledges";

describe("getDropModeExitProps", () => {
  it("labels and allows closing a fixed drop mode that has an exit", () => {
    expect(getDropModeExitProps(DropMode.PARTICIPATION, null, true)).toEqual({
      dropModeToggleExitLabel: "Close create drop",
      canExitDropMode: true,
      isChatBlockedBySlowMode: false,
    });
  });

  it("keeps a fixed drop mode without an exit", () => {
    expect(getDropModeExitProps(DropMode.PARTICIPATION, null, false)).toEqual({
      dropModeToggleExitLabel: null,
      canExitDropMode: false,
      isChatBlockedBySlowMode: false,
    });
  });

  it("lets a wave with both modes go back to chat unless chat is restricted", () => {
    expect(getDropModeExitProps(DropMode.BOTH, null, false)).toMatchObject({
      dropModeToggleExitLabel: null,
      canExitDropMode: true,
    });
    expect(
      getDropModeExitProps(DropMode.BOTH, ChatRestriction.NO_PERMISSION, true)
    ).toMatchObject({ canExitDropMode: false });
  });

  it("treats slow mode as chat that is only paused", () => {
    expect(
      getDropModeExitProps(DropMode.BOTH, ChatRestriction.SLOW_MODE, false)
    ).toEqual({
      dropModeToggleExitLabel: null,
      canExitDropMode: true,
      isChatBlockedBySlowMode: true,
    });
  });

  it("never offers an exit from chat-only mode", () => {
    expect(getDropModeExitProps(DropMode.CHAT, null, true)).toEqual({
      dropModeToggleExitLabel: null,
      canExitDropMode: false,
      isChatBlockedBySlowMode: false,
    });
  });
});
