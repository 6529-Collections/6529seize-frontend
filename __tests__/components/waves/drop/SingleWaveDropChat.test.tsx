import { SingleWaveDropChat } from "@/components/waves/drop/SingleWaveDropChat";
import { REPLY_TARGET_UNAVAILABLE_TOAST_ID } from "@/components/waves/create-drop-content/reply-target-unavailable";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { WsMessageType, type WsDropDeleteMessage } from "@/helpers/Types";
import { act, fireEvent, render, screen } from "@testing-library/react";

jest.mock("@/hooks/useDeviceInfo", () => () => ({
  isMobileDevice: true,
  hasTouchScreen: true,
  isApp: true,
  isAppleMobile: false,
}));

// Mock useNativeKeyboard with configurable values
let mockKeyboardVisible = false;
let mockKeyboardPhase: "hidden" | "hiding" = "hidden";

jest.mock("@/hooks/useNativeKeyboard", () => ({
  useNativeKeyboard: () => ({
    isVisible: mockKeyboardVisible,
    keyboardHeight: mockKeyboardVisible ? 350 : 0,
    phase: mockKeyboardPhase,
  }),
}));

let capturedProps: any;
let capturedCreatorProps: any;
const mockSetToast = jest.fn();
const mockUseWebSocketMessage = jest.fn();
let mockDmUnreadConversation: { readonly unread_count: number } | null = null;
jest.mock("@/components/waves/drops/wave-drops-all", () => ({
  __esModule: true,
  default: (props: any) => {
    capturedProps = props;
    return <div data-testid="drops-all" />;
  },
}));

let mockLegacyDmClosed = false;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: (enabled = true) => enabled && mockLegacyDmClosed,
}));
jest.mock("@/components/e2ee/legacy/LegacyDmBanner", () => ({
  LegacyDmComposerGate: () => <div data-testid="legacy-dm-closed" />,
}));

jest.mock("@/components/waves/CreateDropWaveWrapper", () => ({
  CreateDropWaveWrapper: ({ children }: any) => (
    <div data-testid="wrapper">{children}</div>
  ),
  CreateDropWaveWrapperContext: { SINGLE_DROP: "SINGLE_DROP" },
}));

jest.mock("@/components/waves/PrivilegedDropCreator", () => ({
  __esModule: true,
  default: (props: any) => {
    capturedCreatorProps = props;
    return (
      <button
        data-testid="creator"
        type="button"
        onClick={props.onCancelReplyQuote}
        data-part={props.activeDrop?.partId}
        data-action={props.activeDrop?.action}
        data-mode={props.fixedDropMode}
      />
    );
  },
  DropMode: { BOTH: "BOTH", CHAT: "CHAT" },
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));

jest.mock("@/services/websocket/useWebSocketMessage", () => ({
  useWebSocketMessage: (...args: unknown[]) => mockUseWebSocketMessage(...args),
}));

jest.mock("@/services/dm-unread/DmUnreadStateProvider", () => ({
  useDmUnreadConversation: () => mockDmUnreadConversation,
}));

// Mock globalThis.matchMedia for useDeviceInfo hook
Object.defineProperty(globalThis, "matchMedia", {
  writable: true,
  value: jest.fn().mockImplementation(() => ({
    matches: false,
    media: "",
    onchange: null,
    addListener: jest.fn(),
    removeListener: jest.fn(),
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
    dispatchEvent: jest.fn(),
  })),
});

describe("SingleWaveDropChat", () => {
  const createDrop = (id = "d1"): ApiDrop => ({ id }) as ApiDrop;

  const createWave = (overrides: Record<string, unknown> = {}) => {
    const waveDefaults = {
      type: ApiWaveType.Rank,
      winning_threshold: null,
      authenticated_user_eligible_for_admin: false,
    };

    return {
      id: "w1",
      metrics: { muted: false, your_unread_drops_count: 0 },
      chat: { authenticated_user_eligible: true },
      voting: { authenticated_user_eligible: true },
      participation: { authenticated_user_eligible: true },
      ...overrides,
      wave: {
        ...waveDefaults,
        ...((overrides["wave"] as Record<string, unknown> | undefined) ?? {}),
      },
    } as any;
  };

  beforeEach(() => {
    mockLegacyDmClosed = false;
    mockKeyboardVisible = false;
    mockKeyboardPhase = "hidden";
    mockDmUnreadConversation = null;
    capturedProps = undefined;
    capturedCreatorProps = undefined;
    mockSetToast.mockClear();
    mockUseWebSocketMessage.mockReset();
    mockUseWebSocketMessage.mockReturnValue({ isConnected: true });
  });

  const getDropDeleteCallback = () => {
    const dropDeleteSubscription = mockUseWebSocketMessage.mock.calls.find(
      ([messageType]) => messageType === WsMessageType.DROP_DELETE
    );
    expect(dropDeleteSubscription).toBeDefined();
    return dropDeleteSubscription?.[1] as (
      messageData: WsDropDeleteMessage["data"]
    ) => void;
  };

  it("handles reply and reset actions", () => {
    const wave = createWave();
    const drop: any = { id: "d1" };
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    expect(capturedProps.waveId).toBe("w1");
    expect(capturedProps.dropId).toBe("d1");
    expect(capturedCreatorProps.fixedDropMode).toBe("CHAT");

    act(() => capturedProps.onReply({ drop, partId: 2 }));
    expect(document.querySelector('[data-part="2"]')).toBeInTheDocument();

    fireEvent.click(document.querySelector('[data-testid="creator"]')!);
    expect(document.querySelector('[data-part="1"]')).toBeInTheDocument();
  });

  it("shows a closed unencrypted DM's notice instead of its drops or composer", () => {
    mockLegacyDmClosed = true;
    capturedProps = undefined;

    render(
      <SingleWaveDropChat
        wave={createWave({
          chat: { scope: { group: { is_direct_message: true } } },
        })}
        drop={createDrop()}
      />
    );

    expect(screen.queryByTestId("drops-all")).toBeNull();
    expect(capturedProps).toBeUndefined();
    expect(screen.queryByTestId("creator")).toBeNull();
    expect(screen.getByTestId("legacy-dm-closed")).toBeInTheDocument();
  });

  it("keeps an ordinary wave's drops and composer when DMs are closed", () => {
    mockLegacyDmClosed = true;

    render(<SingleWaveDropChat wave={createWave()} drop={createDrop()} />);

    expect(screen.getByTestId("drops-all")).toBeInTheDocument();
    expect(screen.getByTestId("creator")).toBeInTheDocument();
    expect(screen.queryByTestId("legacy-dm-closed")).toBeNull();
  });

  it("uses the canonical DM unread count", () => {
    mockDmUnreadConversation = { unread_count: 4 };

    render(
      <SingleWaveDropChat
        wave={createWave({
          chat: { scope: { group: { is_direct_message: true } } },
        })}
        drop={createDrop()}
      />
    );

    expect(capturedProps.unreadCount).toBe(4);
  });

  it("does not fall back to the wave API unread count before DM snapshot hydration", () => {
    render(
      <SingleWaveDropChat
        wave={createWave({
          chat: { scope: { group: { is_direct_message: true } } },
          metrics: { muted: false, your_unread_drops_count: 7 },
        })}
        drop={createDrop()}
      />
    );

    expect(capturedProps.unreadCount).toBe(0);
  });

  it("preserves the wave API unread count for ordinary waves", () => {
    render(
      <SingleWaveDropChat
        wave={createWave({
          metrics: { muted: false, your_unread_drops_count: 8 },
        })}
        drop={createDrop()}
      />
    );

    expect(capturedProps.unreadCount).toBe(8);
  });

  it("clears the root reply when the root drop is deleted", () => {
    const wave = createWave();
    const drop: any = { id: "d1" };
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    expect(capturedCreatorProps.activeDrop?.drop.id).toBe("d1");

    act(() => {
      getDropDeleteCallback()({
        wave_id: wave.id,
        drop_id: "d1",
        drop_serial: 1,
      });
    });

    expect(capturedCreatorProps.activeDrop).toBeNull();
    expect(mockSetToast).toHaveBeenCalledWith(
      expect.objectContaining({
        type: "warning",
        toastId: REPLY_TARGET_UNAVAILABLE_TOAST_ID,
      })
    );

    fireEvent.click(document.querySelector('[data-testid="creator"]')!);
    expect(capturedCreatorProps.activeDrop).toBeNull();
  });

  it("keeps a nested reply active when only the root drop is deleted", () => {
    const wave = createWave();
    const drop: any = { id: "d1" };
    const nestedDrop: any = { id: "nested-drop" };
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    act(() => {
      capturedProps.onReply({ drop: nestedDrop, partId: 3 });
    });

    expect(capturedCreatorProps.activeDrop?.drop.id).toBe("nested-drop");

    act(() => {
      getDropDeleteCallback()({
        wave_id: wave.id,
        drop_id: "d1",
        drop_serial: 1,
      });
    });

    expect(capturedCreatorProps.activeDrop?.drop.id).toBe("nested-drop");
    expect(mockSetToast).not.toHaveBeenCalled();
  });

  it("falls back to the root reply when a nested reply target is unavailable", () => {
    const wave = createWave();
    const drop: any = { id: "d1" };
    const nestedDrop: any = { id: "nested-drop" };
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    act(() => {
      capturedProps.onReply({ drop: nestedDrop, partId: 3 });
    });

    expect(capturedCreatorProps.activeDrop?.drop.id).toBe("nested-drop");

    act(() => {
      capturedCreatorProps.onReplyTargetUnavailable();
    });

    expect(capturedCreatorProps.activeDrop?.drop.id).toBe("d1");
    expect(capturedCreatorProps.activeDrop?.partId).toBe(1);
  });

  it("applies safe-area-inset-bottom padding when keyboard is hidden", () => {
    mockKeyboardVisible = false;

    const wave = createWave();
    const drop: any = { id: "d1" };
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    const wrapper = document.querySelector(
      '[data-testid="wrapper"]'
    ) as HTMLElement;
    const container = wrapper?.parentElement as HTMLElement;

    expect(container.style.paddingBottom).toBe(
      "calc(env(safe-area-inset-bottom))"
    );
  });

  it("applies 0px padding when keyboard is visible", () => {
    mockKeyboardVisible = true;

    const wave = createWave();
    const drop: any = { id: "d1" };
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    const wrapper = document.querySelector(
      '[data-testid="wrapper"]'
    ) as HTMLElement;
    const container = wrapper?.parentElement as HTMLElement;

    expect(container.style.paddingBottom).toBe("0px");
  });

  it("restores safe-area padding while keyboard dismissal finishes", () => {
    mockKeyboardVisible = false;
    mockKeyboardPhase = "hiding";

    const wave = createWave();
    const drop = createDrop();
    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    const wrapper = document.querySelector(
      '[data-testid="wrapper"]'
    ) as HTMLElement;
    const container = wrapper?.parentElement as HTMLElement;

    expect(container.style.paddingBottom).toBe(
      "calc(env(safe-area-inset-bottom))"
    );
  });

  it("passes approve wave state to WaveDropsAll", () => {
    const wave = createWave({
      wave: {
        type: ApiWaveType.Approve,
        winning_threshold: 25,
        max_winners: 1,
        no_of_decisions_done: 1,
      },
    });
    const drop: any = { id: "d1" };
    render(
      <SingleWaveDropChat
        wave={wave}
        drop={drop}
        winningThreshold={25}
        winningThresholdMinDurationMs={120_000}
        isVotingClosed={false}
        isVotingControlsLocked={true}
      />
    );

    expect(capturedProps.winningThreshold).toBe(25);
    expect(capturedProps.winningThresholdMinDurationMs).toBe(120_000);
    expect(capturedProps.isVotingClosed).toBe(false);
    expect(capturedProps.isVotingControlsLocked).toBe(true);
    expect(capturedCreatorProps.fixedDropMode).toBe("CHAT");
  });

  it("keeps chat composer mode for unlocked waves", () => {
    const wave = createWave();
    const drop: any = { id: "d1" };

    render(<SingleWaveDropChat wave={wave} drop={drop} />);

    expect(capturedCreatorProps.fixedDropMode).toBe("CHAT");
  });

  it("locks the composer when voting is closed", () => {
    const wave = createWave();
    const drop: any = { id: "d1" };

    render(
      <SingleWaveDropChat
        wave={wave}
        drop={drop}
        isVotingClosed={true}
        isVotingControlsLocked={false}
      />
    );

    expect(capturedCreatorProps.fixedDropMode).toBe("CHAT");
  });
});
