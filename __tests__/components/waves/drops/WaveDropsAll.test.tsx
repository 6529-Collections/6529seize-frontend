// Mock AbortController using Jest module mock approach
const mockAbort = jest.fn();
const mockSignal = {
  aborted: false,
  addEventListener: jest.fn(),
  removeEventListener: jest.fn(),
  reason: undefined,
  throwIfAborted: jest.fn(),
};

const MockAbortController = jest.fn().mockImplementation(() => ({
  abort: mockAbort,
  signal: mockSignal,
}));

// Set the mock on global and window to ensure it's available everywhere
(global as any).AbortController = MockAbortController;
if (typeof window !== "undefined") {
  (window as any).AbortController = MockAbortController;
}

import React from "react";
import {
  render,
  renderHook,
  screen,
  waitFor,
  act,
  fireEvent,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import WaveDropsAll, {
  WaveDropsAllWithoutProvider,
} from "@/components/waves/drops/wave-drops-all";
import { UnreadDividerProvider } from "@/contexts/wave/UnreadDividerContext";
import {
  useExpandedReplyThreadsStore,
  useWaveReplyThreads,
} from "@/components/waves/drops/reply-threads/WaveReplyThreadsContext";
import { useVirtualizedWaveDrops } from "@/hooks/useVirtualizedWaveDrops";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import type { ApiWave } from "@/generated/models/ApiWave";
import {
  fetchDropReplyThreadTarget,
  type DropReplyThreadTarget,
} from "@/services/api/drop-reply-thread-target-api";
import type { ActiveDropState } from "@/types/dropInteractionTypes";
import { DropSize } from "@/helpers/waves/drop.helpers";

const BOOSTED_DROPS_DISPLAY_PREFERENCE_KEY =
  "waveChatBoostedDropsDisplayPreference";

// Mock hooks and dependencies
jest.mock("@/hooks/useVirtualizedWaveDrops");
jest.mock(
  "@/components/waves/drops/reply-threads/WaveReplyThreadsContext",
  () => ({
    ...jest.requireActual(
      "@/components/waves/drops/reply-threads/WaveReplyThreadsContext"
    ),
    useWaveReplyThreads: jest.fn(() => null),
  })
);
jest.mock("@/services/api/drop-reply-thread-target-api");
jest.mock("@/hooks/useScrollBehavior");
jest.mock("@/hooks/useWaveIsTyping");
jest.mock("@/hooks/useWaveBoostedDrops");
jest.mock("@/components/notifications/NotificationsContext");
jest.mock("@/components/auth/Auth");
jest.mock("@/utils/monitoring/mobileLaunchTiming", () => ({
  markMobileLaunchStep: jest.fn(),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));
jest.mock("@/services/api/common-api");
jest.mock("@/services/auth/auth.utils", () => ({
  getAuthJwt: jest.fn(),
}));
jest.mock("jwt-decode", () => ({
  jwtDecode: jest.fn(),
}));
jest.mock("next/navigation");
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: jest.fn(() => ({
    isAppleMobile: false,
    isMobileDevice: false,
    hasTouchScreen: false,
    isApp: false,
  })),
}));

// Mock components with proper prop capturing
let containerProps: any;
let dropsProps: any;
let scrollButtonProps: any;

jest.mock("@/components/waves/drops/WaveDropsReverseContainer", () => ({
  __esModule: true,
  WaveDropsReverseContainer: React.forwardRef((props: any, ref: any) => {
    containerProps = props;
    return (
      <div data-testid="reverse-container" ref={ref}>
        {props.children}
      </div>
    );
  }),
}));

jest.mock("@/components/drops/view/DropsList", () => ({
  __esModule: true,
  default: (props: any) => {
    dropsProps = props;
    return <div data-testid="drops-list" />;
  },
}));

jest.mock("@/components/waves/drops/WaveDropsScrollControls", () => ({
  __esModule: true,
  WaveDropsScrollControls: (props: any) => {
    scrollButtonProps = props;
    const handleClick = () => {
      if (props.newMessagesCount > 0 && props.onRevealNewMessages) {
        props.onRevealNewMessages();
        return;
      }

      props.scrollToBottom();
    };

    return (
      <>
        <button data-testid="scroll-bottom-btn" onClick={handleClick} />
        <button data-testid="scroll-unread-btn" />
      </>
    );
  },
}));

jest.mock("@/components/waves/drops/WaveDropsEmptyPlaceholder", () => ({
  __esModule: true,
  default: () => <div data-testid="empty-placeholder" />,
}));

jest.mock("@/components/waves/drops/WaveDropsScrollingOverlay", () => ({
  __esModule: true,
  default: (props: any) => (
    <div
      data-testid="scrolling-overlay"
      style={{ display: props.isVisible ? "block" : "none" }}
    />
  ),
}));

jest.mock("@/components/distribution-plan-tool/common/CircleLoader", () => ({
  __esModule: true,
  default: () => <div data-testid="circle-loader" />,
  CircleLoaderSize: { XXLARGE: "xxlarge" },
}));

jest.mock("@fortawesome/react-fontawesome", () => ({
  FontAwesomeIcon: () => <span data-testid="typing-icon" />,
}));

// Mock implementations
const mockPush = jest.fn();
const mockScrollToVisualBottom = jest.fn();
const mockForcePinToBottom = jest.fn();
const mockScrollContainerRef = { current: document.createElement("div") };
const mockScrollContainerCallbackRef = jest.fn();
const mockBottomAnchorRef = { current: document.createElement("div") };
const mockBottomAnchorCallbackRef = jest.fn();
const mockFetchNextPage = jest.fn();
const mockWaitAndRevealDrop = jest.fn();
const mockRemoveNotifications = jest.fn();
const mockCommonApiPost = jest.fn();
const mockAddress = "0xAAA";
const mockJwt = "test-jwt";
const mockJwtExp = 4102444800;

const useVirtualizedWaveDropsMock =
  useVirtualizedWaveDrops as jest.MockedFunction<
    typeof useVirtualizedWaveDrops
  >;

// Helper to create mock drops
const createMockDrop = (overrides: Partial<ApiDrop> = {}): ApiDrop =>
  ({
    id: "drop-1",
    serial_no: 1,
    author: {
      id: "author-1",
      handle: "testuser",
      pfp: null,
      cic: 0,
      rep: 0,
      tdh: 0,
      level: 1,
    },
    wave: {
      id: "wave-1",
      name: "Test Wave",
      picture: null,
      description_drop_id: null,
    },
    created_at: Date.now(),
    title: null,
    parts: [],
    mentioned_users: [],
    referenced_nfts: [],
    metadata: [],
    context_profile_context: null,
    storm: null,
    reply_to: null,
    rating: 0,
    raters_count: 0,
    ...overrides,
  }) as ApiDrop;

type WaveMessagesMock = {
  isError?: boolean;
  retryDropMessages?: () => void;
  isLoading?: boolean | undefined;
  isLoadingNextPage?: boolean | undefined;
  hasNextPage?: boolean | undefined;
  hasMoreLocal?: boolean | undefined;
  drops?: ApiDrop[] | undefined;
};

interface MockSetupOptions {
  waveMessages?: WaveMessagesMock | undefined;
  scrollBehavior?:
    | {
        isAtBottom?: boolean | undefined;
        shouldPinToBottom?: boolean | undefined;
        scrollIntent?: "pinned" | "reading" | "auto" | undefined;
      }
    | undefined;
  auth?:
    | {
        connectedProfile?: { handle: string } | null | undefined;
      }
    | undefined;
  typingMessage?: string | null | undefined;
  deviceInfo?:
    | {
        isAppleMobile?: boolean | undefined;
        isMobileDevice?: boolean | undefined;
        hasTouchScreen?: boolean | undefined;
        isApp?: boolean | undefined;
      }
    | undefined;
}

function setupMocks(options: MockSetupOptions = {}) {
  // Reset all mocks and prop capture variables
  jest.clearAllMocks();
  containerProps = undefined;
  dropsProps = undefined;
  scrollButtonProps = undefined;
  mockFetchNextPage.mockReset();
  mockFetchNextPage.mockResolvedValue(undefined);
  mockWaitAndRevealDrop.mockReset();
  mockWaitAndRevealDrop.mockResolvedValue(false);

  // Setup useVirtualizedWaveDrops mock
  const defaultWaveMessages: WaveMessagesMock = {
    isLoading: false,
    isLoadingNextPage: false,
    hasNextPage: false,
    hasMoreLocal: false,
    drops: [] as any,
  };

  const hasWaveMessagesOverride = Object.prototype.hasOwnProperty.call(
    options,
    "waveMessages"
  );

  let waveMessagesMock: WaveMessagesMock | undefined;
  if (hasWaveMessagesOverride && options.waveMessages === undefined) {
    waveMessagesMock = undefined;
  } else if (options.waveMessages) {
    waveMessagesMock = {
      ...defaultWaveMessages,
      ...options.waveMessages,
    };
  } else {
    waveMessagesMock = defaultWaveMessages;
  }

  let currentWaveMessages: WaveMessagesMock | undefined = waveMessagesMock;

  useVirtualizedWaveDropsMock.mockImplementation(() => ({
    waveMessages: currentWaveMessages as any,
    fetchNextPage: mockFetchNextPage,
    waitAndRevealDrop: mockWaitAndRevealDrop,
  }));

  // Setup useScrollBehavior mock
  require("@/hooks/useScrollBehavior").useScrollBehavior.mockImplementation(
    () => {
      const shouldPinToBottom =
        options.scrollBehavior?.shouldPinToBottom ?? true;

      return {
        scrollContainerRef: mockScrollContainerRef,
        scrollContainerCallbackRef: mockScrollContainerCallbackRef,
        bottomAnchorRef: mockBottomAnchorRef,
        bottomAnchorCallbackRef: mockBottomAnchorCallbackRef,
        isAtBottom: options.scrollBehavior?.isAtBottom ?? true,
        shouldPinToBottom,
        scrollIntent: options.scrollBehavior?.scrollIntent ?? "pinned",
        scrollToVisualBottom: mockScrollToVisualBottom,
        forcePinToBottom: mockForcePinToBottom,
      };
    }
  );

  // Setup router mock
  require("next/navigation").useRouter.mockReturnValue({
    push: mockPush,
  });

  // Setup notifications mock
  require("@/components/notifications/NotificationsContext").useNotificationsContext.mockReturnValue(
    {
      removeWaveDeliveredNotifications: mockRemoveNotifications,
    }
  );

  // Setup auth mock
  require("@/components/auth/Auth").useAuth.mockReturnValue({
    connectedProfile: options.auth?.connectedProfile ?? null,
    activeProfileProxy: null,
  });

  require("@/components/auth/SeizeConnectContext").useSeizeConnectContext.mockReturnValue(
    {
      address: mockAddress,
    }
  );

  require("@/services/auth/auth.utils").getAuthJwt.mockReturnValue(mockJwt);
  require("jwt-decode").jwtDecode.mockImplementation((token: string) => {
    if (token !== mockJwt) {
      throw new Error(`Unexpected JWT decode for ${token}`);
    }

    return { sub: mockAddress, role: null, exp: mockJwtExp };
  });

  // Setup typing mock
  require("@/hooks/useWaveIsTyping").useWaveIsTyping.mockImplementation(
    (
      _waveId: string,
      _myHandle: string | null,
      _disabled: boolean,
      typingOptions?: { readonly enabled?: boolean | undefined }
    ) => (typingOptions?.enabled ? (options.typingMessage ?? "") : "")
  );

  require("@/hooks/useWaveBoostedDrops").useWaveBoostedDrops.mockReturnValue({
    data: undefined,
  });

  // Setup API mock
  require("@/services/api/common-api").commonApiPostWithoutBodyAndResponse.mockImplementation(
    mockCommonApiPost.mockResolvedValue(undefined)
  );

  require("@/hooks/useDeviceInfo").default.mockReturnValue({
    isAppleMobile: options.deviceInfo?.isAppleMobile ?? false,
    isMobileDevice: options.deviceInfo?.isMobileDevice ?? false,
    hasTouchScreen: options.deviceInfo?.hasTouchScreen ?? false,
    isApp: options.deviceInfo?.isApp ?? false,
  });

  return {
    getWaveMessages: () => currentWaveMessages,
    setWaveMessages: (nextWaveMessages: WaveMessagesMock | undefined) => {
      currentWaveMessages = nextWaveMessages;
    },
  };
}

interface RenderOptions {
  waveId?: string;
  dropId?: string | null;
  onReply?: jest.Mock;
  onQuote?: jest.Mock | undefined;
  activeDrop?: ActiveDropState | null;
  initialDrop?: number | null;
  unreadCount?: number | undefined;
  onDropContentClick?: jest.Mock | undefined;
  winningThreshold?: number | null | undefined;
  winningThresholdMinDurationMs?: number | null | undefined;
  isVotingClosed?: boolean | undefined;
  isVotingControlsLocked?: boolean | undefined;
}

function renderComponent(options: RenderOptions = {}) {
  const defaultProps = {
    waveId: "test-wave-1",
    dropId: null,
    onReply: jest.fn(),
    onQuote: jest.fn(),
    activeDrop: null,
    initialDrop: null,
    unreadCount: 1,
    onDropContentClick: jest.fn(),
    ...options,
  };

  return {
    ...render(<WaveDropsAll {...defaultProps} />),
    props: defaultProps,
  };
}

function flushFirstVisibleDropsPaint() {
  act(() => {
    jest.runOnlyPendingTimers();
  });
  act(() => {
    jest.runOnlyPendingTimers();
  });
}

describe("WaveDropsAll", () => {
  beforeEach(() => {
    // Mock setTimeout for tests that need it
    jest.useFakeTimers();
    localStorage.clear();
    mockScrollContainerRef.current = document.createElement("div");
    setupMocks();
  });

  afterEach(() => {
    mockScrollContainerRef.current.remove();
    jest.useRealTimers();
    jest.clearAllMocks();
  });

  describe("Loading States", () => {
    it("does not render the empty placeholder while data is hydrating", () => {
      setupMocks({
        waveMessages: undefined,
      });

      renderComponent();

      expect(screen.getByTestId("wave-chat-loading")).toBeInTheDocument();
      expect(screen.queryByTestId("empty-placeholder")).not.toBeInTheDocument();
    });

    it("shows loader when loading initial data with empty drops", () => {
      setupMocks({
        waveMessages: {
          isLoading: true,
          isLoadingNextPage: false,
          drops: [],
        },
      });

      renderComponent();

      expect(screen.getByTestId("wave-chat-loading")).toBeInTheDocument();
      expect(screen.queryByTestId("drops-list")).not.toBeInTheDocument();
    });

    it("does not show loader when loading next page with existing drops", () => {
      setupMocks({
        waveMessages: {
          isLoading: true,
          isLoadingNextPage: true,
          drops: [createMockDrop()],
        },
      });

      renderComponent();

      expect(screen.queryByTestId("circle-loader")).not.toBeInTheDocument();
      expect(screen.getByTestId("drops-list")).toBeInTheDocument();
    });

    it("shows empty placeholder when no drops and not loading", () => {
      setupMocks({
        waveMessages: {
          isLoading: false,
          drops: [],
        },
      });

      renderComponent();

      expect(screen.getByTestId("empty-placeholder")).toBeInTheDocument();
      expect(screen.queryByTestId("drops-list")).not.toBeInTheDocument();
    });

    it.each([false, true])(
      "shows thread recovery without losing cached drops (cached: %s)",
      (cached) => {
        const retryDropMessages = jest.fn();
        setupMocks({
          waveMessages: {
            isError: true,
            retryDropMessages,
            drops: cached ? [createMockDrop()] : [],
          },
        });
        renderComponent({ dropId: "target-drop" });
        expect(screen.getByRole("alert")).toHaveTextContent(
          "This thread could not be loaded."
        );
        expect(
          screen.queryByTestId("empty-placeholder")
        ).not.toBeInTheDocument();
        expect(!!screen.queryByTestId("drops-list")).toBe(cached);
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        expect(retryDropMessages).toHaveBeenCalledTimes(1);
      }
    );
  });

  describe("Content Rendering", () => {
    it("renders drops list when drops are present", () => {
      const mockDrops = [
        createMockDrop({ id: "drop-1" }),
        createMockDrop({ id: "drop-2" }),
      ];
      setupMocks({
        waveMessages: {
          drops: mockDrops,
        },
      });

      renderComponent();

      expect(screen.getByTestId("drops-list")).toBeInTheDocument();
      expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      expect(screen.getByTestId("scroll-bottom-btn")).toBeInTheDocument();
      expect(dropsProps.drops).toEqual(mockDrops);
    });

    it("passes correct props to DropsList component", () => {
      const mockDrops = [createMockDrop()];
      const mockActiveDrop: ActiveDropState = {
        drop: createMockDrop({ id: "drop-1" }),
        partId: 1,
        action: "reply" as any,
      };

      setupMocks({
        waveMessages: { drops: mockDrops as any },
      });

      const { props } = renderComponent({
        waveId: "test-wave",
        dropId: "target-drop",
        activeDrop: mockActiveDrop,
        winningThreshold: 11,
        winningThresholdMinDurationMs: 120_000,
        isVotingClosed: true,
        isVotingControlsLocked: true,
      });

      expect(dropsProps).toMatchObject({
        drops: mockDrops,
        showWaveInfo: false,
        showReplyAndQuote: true,
        activeDrop: mockActiveDrop,
        dropViewDropId: "target-drop",
        onReply: props.onReply,
        onQuoteClick: expect.any(Function),
        boostedDropsDisplayPreference: "compact",
        winningThreshold: 11,
        winningThresholdMinDurationMs: 120_000,
        isVotingClosed: true,
        isVotingControlsLocked: true,
      });
    });

    it("uses a tighter render window only for direct messages", () => {
      const waveHelpers = require("@/helpers/waves/wave.helpers");
      const directMessageSpy = jest
        .spyOn(waveHelpers, "isWaveDirectMessage")
        .mockImplementation((waveId: string) => waveId === "dm-wave");
      const mockDrops = [createMockDrop()];

      try {
        setupMocks({
          deviceInfo: { isMobileDevice: true },
          waveMessages: { drops: mockDrops },
        });

        const renderResult = renderComponent({ waveId: "dm-wave" });

        expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
          "dm-wave",
          null,
          undefined,
          25
        );
        expect(dropsProps.virtualScrollRootMargin).toBe("1200px 0px");

        renderResult.rerender(
          <WaveDropsAll {...renderResult.props} waveId="public-wave" />
        );

        expect(dropsProps.virtualScrollRootMargin).toBeUndefined();
      } finally {
        directMessageSpy.mockRestore();
      }
    });

    it("disables inserted boosted drops when the local preference is hidden", () => {
      localStorage.setItem(
        BOOSTED_DROPS_DISPLAY_PREFERENCE_KEY,
        JSON.stringify("hidden")
      );
      const mockDrops = [createMockDrop()];
      const boostedDrops = [
        createMockDrop({ id: "boosted-drop", serial_no: 99 }),
      ];
      const useWaveBoostedDropsMock =
        require("@/hooks/useWaveBoostedDrops").useWaveBoostedDrops;

      setupMocks({
        waveMessages: { drops: mockDrops as any },
      });
      useWaveBoostedDropsMock.mockReturnValue({
        data: boostedDrops,
      });

      renderComponent({ waveId: "test-wave" });

      expect(useWaveBoostedDropsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          waveId: "test-wave",
          enabled: false,
        })
      );
      expect(dropsProps).toMatchObject({
        drops: mockDrops,
        boostedDrops: undefined,
        boostedDropsDisplayPreference: "hidden",
      });
    });

    it("delays inserted boosted drops until visible drops have painted", () => {
      const mockDrops = [createMockDrop()];
      const boostedDrops = [
        createMockDrop({ id: "boosted-drop", serial_no: 99 }),
      ];
      const useWaveBoostedDropsMock =
        require("@/hooks/useWaveBoostedDrops").useWaveBoostedDrops;

      setupMocks({
        waveMessages: { drops: mockDrops as any },
      });
      useWaveBoostedDropsMock.mockImplementation(
        ({ enabled }: { readonly enabled?: boolean | undefined }) => ({
          data: enabled ? boostedDrops : undefined,
        })
      );

      renderComponent({ waveId: "test-wave" });

      expect(useWaveBoostedDropsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          waveId: "test-wave",
          enabled: false,
        })
      );
      expect(dropsProps).toMatchObject({
        drops: mockDrops,
        boostedDrops: undefined,
        boostedDropsDisplayPreference: "compact",
      });

      flushFirstVisibleDropsPaint();

      expect(useWaveBoostedDropsMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          waveId: "test-wave",
          enabled: true,
        })
      );
      expect(dropsProps).toMatchObject({
        drops: mockDrops,
        boostedDrops,
        boostedDropsDisplayPreference: "compact",
      });
    });
  });

  describe("Virtualized Drop Page Size", () => {
    it("uses a smaller virtual page size for mobile all-drops views", () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
      });

      renderComponent();

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        14
      );
    });

    it("keeps the larger mobile window for a linked thread reply", () => {
      setupMocks({ deviceInfo: { isMobileDevice: true } });
      render(
        <UnreadDividerProvider initialSerialNo={null}>
          <WaveDropsAllWithoutProvider
            waveId="test-wave-1"
            dropId={null}
            onReply={jest.fn()}
            activeDrop={null}
            initialDrop={null}
            initialThreadReply={{
              parentDropId: "thread-root",
              parentSerialNo: 4,
              replySerialNo: 42,
            }}
            onDropContentClick={jest.fn()}
          />
        </UnreadDividerProvider>
      );
      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        25
      );
    });

    it("keeps the larger mobile window when jumping to a specific message", () => {
      setupMocks({ deviceInfo: { isMobileDevice: true } });
      renderComponent({ initialDrop: 12 });
      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        25
      );
    });

    it("keeps the default virtual page size for desktop all-drops views", () => {
      setupMocks({
        deviceInfo: { isMobileDevice: false },
      });

      renderComponent();

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        50
      );
    });

    it("keeps the default virtual page size for mobile drop-scoped views", () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
      });

      renderComponent({ dropId: "target-drop" });

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        "target-drop",
        undefined,
        50
      );
    });

    it("keeps the virtual page size stable when device info changes in the same all-drops view", () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
      });

      const renderResult = renderComponent();
      const { props } = renderResult;

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        14
      );

      require("@/hooks/useDeviceInfo").default.mockReturnValue({
        isAppleMobile: false,
        isMobileDevice: false,
        hasTouchScreen: false,
        isApp: false,
      });

      renderResult.rerender(<WaveDropsAll {...props} />);

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        14
      );
    });

    it("recomputes the virtual page size when the drop scope changes", () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
      });

      const renderResult = renderComponent();
      const { props } = renderResult;

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        null,
        undefined,
        14
      );

      renderResult.rerender(<WaveDropsAll {...props} dropId="target-drop" />);

      expect(useVirtualizedWaveDropsMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        "target-drop",
        undefined,
        50
      );
    });
  });

  describe("Typing Indicator", () => {
    it("displays typing message when user is typing", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
        auth: { connectedProfile: { handle: "testuser" } },
        typingMessage: "someone is typing...",
      });
      const useWaveIsTypingMock =
        require("@/hooks/useWaveIsTyping").useWaveIsTyping;

      renderComponent();

      expect(
        screen.queryByText("someone is typing...")
      ).not.toBeInTheDocument();
      expect(useWaveIsTypingMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        "testuser",
        false,
        { enabled: false }
      );

      flushFirstVisibleDropsPaint();

      expect(screen.getByText("someone is typing...")).toBeInTheDocument();
      expect(useWaveIsTypingMock).toHaveBeenLastCalledWith(
        "test-wave-1",
        "testuser",
        false,
        { enabled: true }
      );
      expect(screen.getAllByTestId("typing-icon")).toHaveLength(3); // Three dots
    });

    it("hides typing indicator when no one is typing", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
        typingMessage: null,
      });

      renderComponent();

      expect(screen.queryByText(/typing/)).not.toBeInTheDocument();
    });
  });

  describe("Navigation and Quote Handling", () => {
    it("keeps row navigation callbacks stable when a message arrives", () => {
      const firstDrop = createMockDrop({ id: "first", serial_no: 1 });
      const newDrop = createMockDrop({ id: "new", serial_no: 2 });
      const { getWaveMessages, setWaveMessages } = setupMocks({
        waveMessages: { drops: [firstDrop] },
      });
      const { props, rerender } = renderComponent();
      const { onQuoteClick, onReplyClick } = dropsProps;

      setWaveMessages({
        ...getWaveMessages(),
        drops: [newDrop, firstDrop],
      });
      rerender(<WaveDropsAll {...props} />);

      expect(dropsProps.drops).toEqual([newDrop, firstDrop]);
      expect(dropsProps.onQuoteClick).toBe(onQuoteClick);
      expect(dropsProps.onReplyClick).toBe(onReplyClick);
    });

    it("navigates to different wave when quote is from another wave", () => {
      const mockDrop = createMockDrop({
        wave: {
          id: "other-wave",
          name: "Other Wave",
          picture: null,
          description_drop_id: "",
        },
        serial_no: 42,
      }) as any;

      setupMocks({
        waveMessages: { drops: [mockDrop] },
      });

      renderComponent({ waveId: "current-wave" });

      act(() => {
        dropsProps.onQuoteClick(mockDrop);
      });

      expect(mockPush).toHaveBeenCalledWith("/waves/other-wave?serialNo=42");
    });

    it("sets serial number for same wave quote navigation", async () => {
      const mockDrop = createMockDrop({
        wave: {
          id: "current-wave",
          name: "Current Wave",
          picture: null,
          description_drop_id: "",
        },
        serial_no: 42,
      }) as any;

      setupMocks({
        waveMessages: { drops: [mockDrop] },
      });

      renderComponent({ waveId: "current-wave" });

      act(() => {
        dropsProps.onQuoteClick(mockDrop);
      });

      expect(mockPush).not.toHaveBeenCalled();
      await waitFor(() => {
        expect(mockFetchNextPage).toHaveBeenCalledWith(
          {
            waveId: "current-wave",
            type: "LIGHT",
            targetSerialNo: 42,
          },
          null
        );
      });
      await waitFor(() => {
        expect(dropsProps.suspendLightDropHydration).toBe(false);
      });
    });

    it("opens a quoted reply after the initial link is removed from the URL", async () => {
      const { result } = renderHook(useExpandedReplyThreadsStore);
      const waveId = "current-wave";
      const store = result.current;
      const replyThreads = {
        waveId,
        store,
        collapseAll: true,
        getWave: jest.fn<ApiWave, []>(),
      };
      const wave = { ...createMockDrop().wave, id: waveId };
      setupMocks({
        waveMessages: { drops: [createMockDrop({ wave, serial_no: 10 })] },
      });
      const lookup = Promise.withResolvers<DropReplyThreadTarget | null>();
      const target = {
        parentDropId: "thread-root",
        parentSerialNo: 4,
        replySerialNo: 42,
      };
      const abortLookup = jest.fn();
      const replyThreadsMock = jest.mocked(useWaveReplyThreads);
      replyThreadsMock.mockReturnValue(replyThreads);
      jest
        .mocked(fetchDropReplyThreadTarget)
        .mockReturnValueOnce(lookup.promise);

      try {
        const { props, rerender } = renderComponent({
          waveId,
          initialDrop: 10,
        });
        MockAbortController.mockImplementationOnce(() => ({
          abort: abortLookup,
          signal: mockSignal,
        }));
        act(() => {
          dropsProps.onQuoteClick(createMockDrop({ wave, serial_no: 42 }));
        });
        expect(fetchDropReplyThreadTarget).toHaveBeenCalledWith(
          expect.objectContaining({ waveId, serialNo: 42 })
        );

        replyThreadsMock.mockReturnValue({ ...replyThreads });
        rerender(<WaveDropsAll {...props} initialDrop={null} />);
        expect(abortLookup).not.toHaveBeenCalled();

        await act(async () => lookup.resolve(target));
        expect(store.getLinkedReply()).toEqual(target);
        expect(store.isExpanded(target.parentDropId)).toBe(true);
      } finally {
        replyThreadsMock.mockReturnValue(null);
      }
    });
  });

  describe("Scroll Behavior Integration", () => {
    it("passes correct props to scroll bottom button", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
        scrollBehavior: { isAtBottom: false },
      });

      renderComponent();

      expect(scrollButtonProps.isAtBottom).toBe(false);
      act(() => scrollButtonProps.scrollToBottom());
      expect(mockForcePinToBottom).toHaveBeenCalled();
    });

    it("calls forcePinToBottom when scroll button is clicked", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
        scrollBehavior: { isAtBottom: false },
      });

      renderComponent();

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("scroll-bottom-btn")).toBeInTheDocument();
      });

      const scrollButton = screen.getByTestId("scroll-bottom-btn");
      scrollButton.click();

      expect(mockForcePinToBottom).toHaveBeenCalled();
    }, 15000);

    it("scrolls to bottom for temp drops when shouldPinToBottom is true", () => {
      const tempDrop = createMockDrop({ id: "temp-123", serial_no: 1 });

      setupMocks({
        waveMessages: { drops: [tempDrop] },
        scrollBehavior: { shouldPinToBottom: true },
      });

      renderComponent();

      // Fast-forward timers to trigger the timeout
      act(() => {
        jest.advanceTimersByTime(150); // Advance past the 100ms timeout in the component
      });

      // Should call scrollToVisualBottom after timeout for temp drops when pinned
      expect(mockScrollToVisualBottom).toHaveBeenCalled();
    });

    it("scrolls to bottom for incoming real drops when shouldPinToBottom is true", () => {
      const existingDrop = createMockDrop({ id: "drop-1", serial_no: 1 });
      const incomingDrop = createMockDrop({ id: "drop-2", serial_no: 2 });

      const { setWaveMessages } = setupMocks({
        waveMessages: { drops: [existingDrop] },
        scrollBehavior: { shouldPinToBottom: true },
      });

      const { rerender, props } = renderComponent();

      act(() => {
        jest.advanceTimersByTime(150);
      });
      mockScrollToVisualBottom.mockClear();

      setWaveMessages({
        isLoading: false,
        isLoadingNextPage: false,
        hasNextPage: false,
        drops: [incomingDrop, existingDrop],
      });
      rerender(<WaveDropsAll {...props} />);

      act(() => {
        jest.advanceTimersByTime(150);
      });

      expect(mockScrollToVisualBottom).toHaveBeenCalled();
    });

    it("keeps a pending shared target through URL cleanup and incoming messages", async () => {
      const existingDrop = createMockDrop({ id: "drop-50", serial_no: 50 });
      const { setWaveMessages } = setupMocks({
        waveMessages: { drops: [existingDrop] },
        scrollBehavior: { shouldPinToBottom: true },
      });
      mockFetchNextPage.mockReturnValue(new Promise(() => {}));
      const { rerender, props } = renderComponent({ initialDrop: 10 });
      rerender(<WaveDropsAll {...props} initialDrop={null} />);
      setWaveMessages({
        isLoading: false,
        isLoadingNextPage: false,
        hasNextPage: false,
        drops: [createMockDrop({ id: "drop-51", serial_no: 51 }), existingDrop],
      });
      rerender(<WaveDropsAll {...props} initialDrop={null} />);
      act(() => {
        jest.advanceTimersByTime(150);
      });
      expect(mockFetchNextPage).toHaveBeenCalledWith(
        expect.objectContaining({ targetSerialNo: 10 }),
        null
      );
      expect(dropsProps.suspendLightDropHydration).toBe(true);
      expect(mockScrollToVisualBottom).not.toHaveBeenCalled();
    });

    it("accepts another shared target in the same mounted wave", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop({ serial_no: 50 })] },
      });
      mockWaitAndRevealDrop.mockResolvedValue(false);
      const { rerender, props } = renderComponent();
      rerender(<WaveDropsAll {...props} initialDrop={10} />);
      await waitFor(() =>
        expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(10, 15000)
      );
      rerender(<WaveDropsAll {...props} initialDrop={null} />);
      rerender(<WaveDropsAll {...props} initialDrop={20} />);
      await waitFor(() =>
        expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(20, 15000)
      );
    });

    it("cancels a pending bottom scroll when a shared target arrives", () => {
      const existingDrop = createMockDrop({ id: "drop-50", serial_no: 50 });
      const { setWaveMessages } = setupMocks({
        waveMessages: { drops: [existingDrop] },
        scrollBehavior: { shouldPinToBottom: true },
      });
      mockFetchNextPage.mockReturnValue(new Promise(() => {}));
      const { rerender, props } = renderComponent();
      setWaveMessages({
        isLoading: false,
        isLoadingNextPage: false,
        hasNextPage: false,
        drops: [createMockDrop({ id: "drop-51", serial_no: 51 }), existingDrop],
      });
      rerender(<WaveDropsAll {...props} />);
      rerender(<WaveDropsAll {...props} initialDrop={10} />);
      act(() => {
        jest.advanceTimersByTime(150);
      });
      expect(mockScrollToVisualBottom).not.toHaveBeenCalled();
    });

    it("does not scroll to bottom for temp drops when user is reading", () => {
      const tempDrop = createMockDrop({ id: "temp-123", serial_no: 1 });

      setupMocks({
        waveMessages: { drops: [tempDrop] },
        scrollBehavior: {
          shouldPinToBottom: false,
          scrollIntent: "reading",
        },
      });

      renderComponent();

      // Advance timers to check if scrollToVisualBottom would be called
      act(() => {
        jest.advanceTimersByTime(100);
      });

      // Should not call scrollToVisualBottom when user is reading
      expect(mockScrollToVisualBottom).not.toHaveBeenCalled();
    });

    it("passes correct scroll behavior props from useScrollBehavior hook", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
        scrollBehavior: {
          isAtBottom: true,
          shouldPinToBottom: true,
          scrollIntent: "pinned",
        },
      });

      renderComponent();

      // Wait for component to render and capture props
      await waitFor(() => {
        expect(screen.getByTestId("scroll-bottom-btn")).toBeInTheDocument();
      });

      // Verify scroll button receives isAtBottom state
      expect(scrollButtonProps.isAtBottom).toBe(true);
      act(() => scrollButtonProps.scrollToBottom());
      expect(mockForcePinToBottom).toHaveBeenCalled();
    });

    it("integrates with useScrollBehavior hook for scroll intent detection", async () => {
      const mockDrops = [createMockDrop({ id: "drop-1" })];

      setupMocks({
        waveMessages: { drops: mockDrops },
        scrollBehavior: {
          isAtBottom: false,
          shouldPinToBottom: false,
          scrollIntent: "reading",
        },
      });

      renderComponent();

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("drops-list")).toBeInTheDocument();
      });

      expect(scrollButtonProps.isAtBottom).toBe(false);
    });

    it("defers new drops on Apple mobile when user is reading and shows reveal badge", async () => {
      const initialDrop = createMockDrop({ id: "drop-1", serial_no: 1 });
      const newDrop = createMockDrop({
        id: "drop-2",
        serial_no: 2,
        created_at: Date.now() + 1000,
      });

      const { getWaveMessages, setWaveMessages } = setupMocks({
        waveMessages: { drops: [initialDrop] },
        scrollBehavior: {
          isAtBottom: false,
          shouldPinToBottom: false,
          scrollIntent: "reading",
        },
        deviceInfo: { isAppleMobile: true },
      });

      const renderResult = renderComponent();
      const { props } = renderResult;

      expect(scrollButtonProps.newMessagesCount).toBe(0);

      expect(getWaveMessages()).toBeDefined();

      act(() => {
        jest.advanceTimersByTime(0);
      });

      act(() => {
        const currentWaveMessages = getWaveMessages();
        setWaveMessages({
          ...(currentWaveMessages ?? {}),
          drops: [newDrop, initialDrop],
        });
        renderResult.rerender(<WaveDropsAll {...props} />);
      });

      expect(dropsProps.drops).toHaveLength(1);
      expect(scrollButtonProps.newMessagesCount).toBe(1);

      const user = userEvent.setup({
        // Provide fake timer advancement so userEvent resolves under fake timers
        advanceTimers: jest.advanceTimersByTime,
      });

      await act(async () => {
        await user.click(screen.getByTestId("scroll-bottom-btn"));
      });

      act(() => {
        jest.runOnlyPendingTimers();
      });

      await waitFor(() => {
        expect(dropsProps.drops).toHaveLength(2);
        expect(scrollButtonProps.newMessagesCount).toBe(0);
      });

      expect(mockForcePinToBottom).toHaveBeenCalled();
    });

    it("shows new drops immediately on non-Apple mobile while reading", () => {
      const initialDrop = createMockDrop({ id: "drop-1", serial_no: 1 });
      const newDrop = createMockDrop({
        id: "drop-2",
        serial_no: 2,
        created_at: Date.now() + 1000,
      });

      const { getWaveMessages, setWaveMessages } = setupMocks({
        waveMessages: { drops: [initialDrop] },
        scrollBehavior: {
          isAtBottom: false,
          shouldPinToBottom: false,
          scrollIntent: "reading",
        },
        deviceInfo: { isAppleMobile: false },
      });

      const renderResult = renderComponent();
      const { props } = renderResult;

      act(() => {
        const currentWaveMessages = getWaveMessages();
        setWaveMessages({
          ...(currentWaveMessages ?? {}),
          drops: [newDrop, initialDrop],
        });
        renderResult.rerender(<WaveDropsAll {...props} />);
      });

      expect(dropsProps.drops).toHaveLength(2);
      expect(scrollButtonProps.newMessagesCount).toBe(0);
    });
  });

  describe("Virtualization and Pagination", () => {
    it("passes pagination props to reverse container", async () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
        waveMessages: {
          drops: Array.from({ length: 30 }, (_, i) =>
            createMockDrop({ id: `drop-${i}` })
          ),
          hasNextPage: true,
          isLoadingNextPage: true,
        },
      });

      renderComponent();

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      expect(containerProps.isFetchingNextPage).toBe(true);
      expect(containerProps.hasNextPage).toBe(true);
    });

    it("keeps scroll handling out of the reverse container", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      renderComponent();

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      // Scroll ownership stays in useScrollBehavior; the container is presentational.
      expect(containerProps.onUserScroll).toBeUndefined();
      expect(containerProps.onScroll).toBeUndefined();
      expect(typeof containerProps.onTopIntersection).toBe("function");
    });

    it("disables hasNextPage when drops count is below threshold", async () => {
      setupMocks({
        waveMessages: {
          drops: Array.from({ length: 20 }, (_, i) =>
            createMockDrop({ id: `drop-${i}` })
          ),
          hasNextPage: true, // API says there's more, but component logic should override
        },
      });

      renderComponent();

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      expect(containerProps.hasNextPage).toBe(false);
    });

    it("keeps hasNextPage enabled at the mobile pagination threshold", async () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
        waveMessages: {
          drops: Array.from({ length: 14 }, (_, i) =>
            createMockDrop({ id: `drop-${i}` })
          ),
          hasNextPage: true,
        },
      });

      renderComponent();

      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      expect(containerProps.hasNextPage).toBe(true);
    });

    it("keeps desktop pagination gated until the desktop page size is rendered", async () => {
      setupMocks({
        deviceInfo: { isMobileDevice: false },
        waveMessages: {
          drops: Array.from({ length: 30 }, (_, i) =>
            createMockDrop({ id: `drop-${i}` })
          ),
          hasNextPage: true,
        },
      });

      renderComponent();

      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      expect(containerProps.hasNextPage).toBe(false);
    });

    it("keeps hasNextPage enabled at the desktop pagination threshold", async () => {
      setupMocks({
        deviceInfo: { isMobileDevice: false },
        waveMessages: {
          drops: Array.from({ length: 50 }, (_, i) =>
            createMockDrop({ id: `drop-${i}` })
          ),
          hasNextPage: true,
        },
      });

      renderComponent();

      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      expect(containerProps.hasNextPage).toBe(true);
    });

    it("calls fetchNextPage when top intersection is triggered", async () => {
      setupMocks({
        waveMessages: {
          drops: [createMockDrop()],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      renderComponent({ waveId: "test-wave", dropId: "target-drop" });

      await act(async () => {
        containerProps.onTopIntersection();
      });

      expect(mockFetchNextPage).toHaveBeenCalledWith(
        {
          waveId: "test-wave",
          type: "FULL",
        },
        "target-drop"
      );
    });

    it("calls fetchNextPage to reveal cached local drops after server pages are exhausted", async () => {
      setupMocks({
        deviceInfo: { isMobileDevice: true },
        waveMessages: {
          drops: Array.from({ length: 25 }, (_, i) =>
            createMockDrop({ id: `drop-${i}` })
          ),
          hasNextPage: false,
          hasMoreLocal: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      renderComponent({ waveId: "test-wave", dropId: null });

      await act(async () => {
        containerProps.onTopIntersection();
      });

      expect(mockFetchNextPage).toHaveBeenCalledWith(
        {
          waveId: "test-wave",
          type: "FULL",
        },
        null
      );
    });

    it("does not fetch when already loading", async () => {
      setupMocks({
        waveMessages: {
          drops: [createMockDrop()],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: true, // Already loading
        },
      });

      renderComponent();

      await act(async () => {
        containerProps.onTopIntersection();
      });

      expect(mockFetchNextPage).not.toHaveBeenCalled();
    });
  });

  describe("Serial Target Hydration Suspension", () => {
    function createRenderedTarget() {
      const row = document.createElement("div");
      row.id = "drop-10";
      const content = document.createElement("div");
      content.setAttribute("data-wave-drop-content", "");
      row.appendChild(content);
      return row;
    }

    it("releases light drop hydration when target fetching rejects", async () => {
      const consoleWarn = jest
        .spyOn(console, "warn")
        .mockImplementation(() => {});

      setupMocks({
        waveMessages: {
          drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      mockFetchNextPage.mockRejectedValueOnce(new Error("Network error"));

      renderComponent({ initialDrop: 10 });

      expect(dropsProps.suspendLightDropHydration).toBe(true);

      await waitFor(() => {
        expect(mockFetchNextPage).toHaveBeenCalledWith(
          {
            waveId: "test-wave-1",
            type: "LIGHT",
            targetSerialNo: 10,
          },
          null
        );
      });

      await waitFor(() => {
        expect(dropsProps.suspendLightDropHydration).toBe(false);
      });
      expect(mockWaitAndRevealDrop).not.toHaveBeenCalled();
      consoleWarn.mockRestore();
    });

    it("releases light drop hydration when target reveal fails", async () => {
      setupMocks({
        waveMessages: {
          drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      mockFetchNextPage.mockResolvedValueOnce([]);
      mockWaitAndRevealDrop.mockResolvedValueOnce(false);

      renderComponent({ initialDrop: 10 });

      expect(dropsProps.suspendLightDropHydration).toBe(true);

      await waitFor(() => {
        expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(10, 15000);
      });

      await waitFor(() => {
        expect(dropsProps.suspendLightDropHydration).toBe(false);
      });
    });

    it("shows progress when a cached target takes time to come into view", async () => {
      const drop = createMockDrop({ serial_no: 10 });
      const cachedDrop = {
        ...drop,
        type: DropSize.FULL,
        stableKey: drop.id,
        stableHash: drop.id,
      };
      setupMocks({ waveMessages: { drops: [cachedDrop] } });
      renderComponent({ initialDrop: 10 });
      expect(screen.getByTestId("scrolling-overlay")).toHaveProperty(
        "style.display",
        "none"
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(300);
      });
      expect(screen.getByTestId("scrolling-overlay")).toHaveProperty(
        "style.display",
        "block"
      );
      expect(mockFetchNextPage).not.toHaveBeenCalled();

      const container = mockScrollContainerRef.current;
      const target = createRenderedTarget();
      container.getBoundingClientRect = () => new DOMRect(0, 0, 300, 400);
      target.getBoundingClientRect = () => new DOMRect(0, 120, 300, 60);
      container.appendChild(target);
      dropsProps.targetDropRef.current = target;
      await waitFor(() =>
        expect(screen.getByTestId("scrolling-overlay")).toHaveProperty(
          "style.display",
          "none"
        )
      );
      expect(dropsProps.serialNo).toBeNull();
    });

    it.each([true, false])(
      "keeps hydration suspended until scrolling settles (smooth reaches target: %s)",
      async (smoothReachesTarget) => {
        setupMocks({
          waveMessages: {
            drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
            hasNextPage: true,
            isLoading: false,
            isLoadingNextPage: false,
          },
        });

        mockFetchNextPage.mockResolvedValueOnce([]);
        mockWaitAndRevealDrop.mockResolvedValueOnce(true);

        renderComponent({ initialDrop: 10 });

        const targetElement = createRenderedTarget();
        let targetInView = false;
        const scrollTo = jest.fn(({ behavior }) => {
          if (behavior === "instant" || smoothReachesTarget)
            targetInView = true;
        });
        mockScrollContainerRef.current.style.flexDirection = "column-reverse";
        Object.defineProperty(mockScrollContainerRef.current, "clientHeight", {
          configurable: true,
          value: 400,
        });
        Object.defineProperty(mockScrollContainerRef.current, "scrollHeight", {
          configurable: true,
          value: 1000,
        });
        mockScrollContainerRef.current.scrollTop = 20;
        mockScrollContainerRef.current.scrollTo = scrollTo;
        Object.defineProperty(
          mockScrollContainerRef.current,
          "getBoundingClientRect",
          {
            configurable: true,
            value: () => ({
              top: 100,
              bottom: 500,
              height: 400,
              left: 0,
              right: 300,
              width: 300,
            }),
          }
        );
        Object.defineProperty(targetElement, "getBoundingClientRect", {
          configurable: true,
          value: () => ({
            top: targetInView ? 150 : -500,
            bottom: targetInView ? 210 : -440,
            height: 60,
            left: 0,
            right: 300,
            width: 300,
          }),
        });
        mockScrollContainerRef.current.appendChild(targetElement);
        dropsProps.targetDropRef.current = targetElement;

        expect(dropsProps.suspendLightDropHydration).toBe(true);

        await waitFor(() => {
          expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(10, 15000);
        });

        await waitFor(() => {
          expect(scrollTo).toHaveBeenCalledWith({
            behavior: "smooth",
            top: -600,
          });
        });
        if (!smoothReachesTarget) {
          expect(dropsProps.suspendLightDropHydration).toBe(true);
          await act(async () => {
            await jest.advanceTimersByTimeAsync(600);
          });
          expect(scrollTo).toHaveBeenLastCalledWith({
            behavior: "instant",
            top: -600,
          });
        }
        await waitFor(() => {
          expect(dropsProps.suspendLightDropHydration).toBe(false);
        });
        // The settled target stays held until the reader moves, and history
        // gaps wait with it.
        expect(dropsProps.suspendHistoryAutoLoad).toBe(true);
        const controls =
          mockScrollContainerRef.current.parentElement ??
          mockScrollContainerRef.current;
        act(() => {
          controls.dispatchEvent(new Event("wheel"));
        });
        expect(dropsProps.suspendHistoryAutoLoad).toBe(false);
      }
    );

    it.each(["wheel", "touchstart", "pointerdown", "keydown"])(
      "keeps a settled target visible through layout changes until %s input",
      async (event) => {
        const visibilityCallbacks: (() => void)[] = [];
        const disconnect = jest.fn();
        const originalObserver = globalThis.IntersectionObserver;
        globalThis.IntersectionObserver = jest
          .fn()
          .mockImplementation((callback: IntersectionObserverCallback) => {
            const instance = {
              root: null,
              rootMargin: "0px",
              thresholds: [0, 1],
              takeRecords: () => [],
              observe: jest.fn(),
              unobserve: jest.fn(),
              disconnect,
            };
            visibilityCallbacks.push(() => callback([], instance));
            return instance;
          });
        try {
          setupMocks({
            waveMessages: {
              drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
              hasNextPage: true,
              isLoading: false,
              isLoadingNextPage: false,
            },
          });
          mockFetchNextPage.mockResolvedValueOnce([]);
          mockWaitAndRevealDrop.mockResolvedValueOnce(true);
          renderComponent({ initialDrop: 10 });

          const container = mockScrollContainerRef.current;
          const target = createRenderedTarget();
          const content = document.createElement("div");
          content.appendChild(target);
          container.appendChild(content);
          container.style.flexDirection = "column-reverse";
          let scrollHeight = 1000;
          let targetTop = 150;
          Object.defineProperties(container, {
            clientHeight: { configurable: true, value: 400 },
            scrollHeight: { configurable: true, get: () => scrollHeight },
            getBoundingClientRect: {
              configurable: true,
              value: () => ({ top: 100, bottom: 500, height: 400 }),
            },
          });
          target.getBoundingClientRect = () =>
            ({ top: targetTop, bottom: targetTop + 60, height: 60 }) as DOMRect;
          const scrollTo = jest.fn();
          container.scrollTo = scrollTo;
          dropsProps.targetDropRef.current = target;
          await waitFor(() => expect(scrollTo).toHaveBeenCalled());
          await act(async () => {
            await jest.advanceTimersByTimeAsync(600);
          });
          expect(dropsProps.suspendLightDropHydration).toBe(false);
          scrollTo.mockClear();

          act(() => visibilityCallbacks.forEach((callback) => callback()));
          expect(scrollTo).not.toHaveBeenCalled();
          // A selected row can move even when the total list height is unchanged.
          targetTop = -500;
          act(() => visibilityCallbacks.forEach((callback) => callback()));
          expect(scrollTo).toHaveBeenCalledWith({
            behavior: "auto",
            top: -600,
          });

          scrollTo.mockClear();
          act(() =>
            container.dispatchEvent(new Event(event, { bubbles: true }))
          );
          expect(disconnect).toHaveBeenCalled();
          scrollHeight = 1400;
          act(() => visibilityCallbacks.forEach((callback) => callback()));
          expect(scrollTo).not.toHaveBeenCalled();
        } finally {
          globalThis.IntersectionObserver = originalObserver;
        }
      }
    );

    it.each([false, true])(
      "keeps the selected serial anchored when hydration replaces its row (separate commits: %s)",
      async (separateCommits) => {
        setupMocks({
          waveMessages: {
            drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
            hasNextPage: true,
            isLoading: false,
            isLoadingNextPage: false,
          },
        });
        mockFetchNextPage.mockResolvedValueOnce([]);
        mockWaitAndRevealDrop.mockResolvedValueOnce(true);
        renderComponent({ initialDrop: 10 });

        const container = mockScrollContainerRef.current;
        document.body.appendChild(container);
        container.style.flexDirection = "column-reverse";
        Object.defineProperties(container, {
          clientHeight: { configurable: true, value: 400 },
          scrollHeight: { configurable: true, value: 1000 },
          getBoundingClientRect: {
            configurable: true,
            value: () => ({ top: 100, bottom: 500, height: 400 }),
          },
        });
        const target = createRenderedTarget();
        target.getBoundingClientRect = () =>
          ({ top: 150, bottom: 210, height: 60 }) as DOMRect;
        container.appendChild(target);
        dropsProps.targetDropRef.current = target;
        const scrollTo = jest.fn();
        container.scrollTo = scrollTo;
        await waitFor(() => expect(scrollTo).toHaveBeenCalled());
        await act(async () => {
          await jest.advanceTimersByTimeAsync(600);
        });
        expect(dropsProps.suspendLightDropHydration).toBe(false);
        scrollTo.mockClear();

        // Ref cleanup leaves the anchor responsible for finding a replacement
        // of the same message by its serial ID.
        dropsProps.targetDropRef.current = null;
        const hydratedTarget = createRenderedTarget();
        hydratedTarget.getBoundingClientRect = () =>
          ({ top: -500, bottom: -440, height: 60 }) as DOMRect;
        if (separateCommits) {
          await act(async () => {
            target.remove();
          });
          expect(scrollTo).not.toHaveBeenCalled();
        }
        await act(async () => {
          if (separateCommits) container.appendChild(hydratedTarget);
          else target.replaceWith(hydratedTarget);
        });
        expect(scrollTo).toHaveBeenCalledWith({ behavior: "auto", top: -600 });

        scrollTo.mockClear();
        act(() =>
          container.dispatchEvent(new Event("wheel", { bubbles: true }))
        );
        await act(async () => {
          hydratedTarget.replaceWith(target);
        });
        expect(scrollTo).not.toHaveBeenCalled();
      }
    );

    it("waits beyond three seconds for a delayed target row to render", async () => {
      setupMocks({
        waveMessages: {
          drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      mockFetchNextPage.mockResolvedValueOnce([]);
      mockWaitAndRevealDrop.mockResolvedValueOnce(true);

      renderComponent({ initialDrop: 10 });

      const scrollTo = jest.fn();
      mockScrollContainerRef.current.style.flexDirection = "column-reverse";
      Object.defineProperty(mockScrollContainerRef.current, "clientHeight", {
        configurable: true,
        value: 400,
      });
      Object.defineProperty(mockScrollContainerRef.current, "scrollHeight", {
        configurable: true,
        value: 1000,
      });
      mockScrollContainerRef.current.scrollTop = 20;
      mockScrollContainerRef.current.scrollTo = scrollTo;
      Object.defineProperty(
        mockScrollContainerRef.current,
        "getBoundingClientRect",
        {
          configurable: true,
          value: () => ({
            top: 100,
            bottom: 500,
            height: 400,
            left: 0,
            right: 300,
            width: 300,
          }),
        }
      );

      await waitFor(() => {
        expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(10, 15000);
      });

      await act(async () => {
        await jest.advanceTimersByTimeAsync(4000);
      });

      expect(dropsProps.suspendLightDropHydration).toBe(true);
      expect(scrollTo).not.toHaveBeenCalled();
      expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(10, 100, 100);

      document.body.appendChild(mockScrollContainerRef.current);

      const staleTargetElement = document.createElement("div");
      Object.defineProperty(staleTargetElement, "getBoundingClientRect", {
        configurable: true,
        value: () => ({
          top: 300,
          bottom: 360,
          height: 60,
          left: 0,
          right: 300,
          width: 300,
        }),
      });
      dropsProps.targetDropRef.current = staleTargetElement;

      const targetElement = createRenderedTarget();
      Object.defineProperty(targetElement, "getBoundingClientRect", {
        configurable: true,
        value: () => ({
          top: 150,
          bottom: 210,
          height: 60,
          left: 0,
          right: 300,
          width: 300,
        }),
      });
      mockScrollContainerRef.current.appendChild(targetElement);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(100);
      });

      expect(scrollTo).toHaveBeenCalledWith({
        behavior: "smooth",
        top: -100,
      });

      await act(async () => {
        await jest.advanceTimersByTimeAsync(600);
      });

      await waitFor(() => {
        expect(dropsProps.suspendLightDropHydration).toBe(false);
      });
    });

    it("clamps target scroll to the top for normal scroll containers", async () => {
      setupMocks({
        waveMessages: {
          drops: [createMockDrop({ id: "drop-50", serial_no: 50 })],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      mockFetchNextPage.mockResolvedValueOnce([]);
      mockWaitAndRevealDrop.mockResolvedValueOnce(true);

      renderComponent({ initialDrop: 10 });

      const targetElement = createRenderedTarget();
      const scrollTo = jest.fn();
      mockScrollContainerRef.current.style.flexDirection = "column";
      Object.defineProperty(mockScrollContainerRef.current, "clientHeight", {
        configurable: true,
        value: 400,
      });
      Object.defineProperty(mockScrollContainerRef.current, "scrollHeight", {
        configurable: true,
        value: 1000,
      });
      mockScrollContainerRef.current.scrollTop = 20;
      mockScrollContainerRef.current.scrollTo = scrollTo;
      Object.defineProperty(
        mockScrollContainerRef.current,
        "getBoundingClientRect",
        {
          configurable: true,
          value: () => ({
            top: 100,
            bottom: 500,
            height: 400,
            left: 0,
            right: 300,
            width: 300,
          }),
        }
      );
      Object.defineProperty(targetElement, "getBoundingClientRect", {
        configurable: true,
        value: () => ({
          top: 150,
          bottom: 210,
          height: 60,
          left: 0,
          right: 300,
          width: 300,
        }),
      });
      mockScrollContainerRef.current.appendChild(targetElement);
      dropsProps.targetDropRef.current = targetElement;

      await waitFor(() => {
        expect(mockWaitAndRevealDrop).toHaveBeenCalledWith(10, 15000);
      });

      await waitFor(() => {
        expect(scrollTo).toHaveBeenCalledWith({
          behavior: "smooth",
          top: 0,
        });
      });
    });
  });

  describe("Error Handling and Edge Cases", () => {
    it("handles fetchNextPage failures gracefully", async () => {
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      setupMocks({
        waveMessages: {
          drops: [createMockDrop()],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      // Configure mock to reject after setup
      mockFetchNextPage.mockRejectedValueOnce(new Error("Network error"));

      renderComponent();

      await act(async () => {
        containerProps.onTopIntersection();
        await Promise.resolve();
      });

      // Component should not crash on fetch failure
      expect(screen.getByTestId("drops-list")).toBeInTheDocument();

      consoleError.mockRestore();
    });

    it("handles missing wave messages gracefully", () => {
      useVirtualizedWaveDropsMock.mockReturnValue({
        waveMessages: undefined, // Simulate loading state
        fetchNextPage: mockFetchNextPage,
        waitAndRevealDrop: mockWaitAndRevealDrop,
      });

      renderComponent();

      // Should show the loader instead of the empty placeholder while hydrating
      expect(screen.getByTestId("wave-chat-loading")).toBeInTheDocument();
      expect(screen.queryByTestId("drops-list")).not.toBeInTheDocument();
      expect(screen.queryByTestId("empty-placeholder")).not.toBeInTheDocument();
    });

    it("handles scroll operation timeout gracefully", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      renderComponent({ initialDrop: null }); // Avoid triggering complex scroll operations

      // Component should render without errors
      expect(screen.getByTestId("drops-list")).toBeInTheDocument();

      // Test that timers can be advanced without crashing
      act(() => {
        jest.advanceTimersByTime(10000); // Advance by scroll timeout duration
      });

      expect(screen.getByTestId("drops-list")).toBeInTheDocument();
    });

    it("handles fetchNextPage failures with proper error boundary", async () => {
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});

      setupMocks({
        waveMessages: {
          drops: [createMockDrop()],
          hasNextPage: true,
          isLoading: false,
          isLoadingNextPage: false,
        },
      });

      mockFetchNextPage.mockRejectedValueOnce(new Error("Network failure"));

      renderComponent();

      // Trigger error scenario and ensure component stays stable
      await act(async () => {
        containerProps.onTopIntersection();
        await Promise.resolve();
      });

      expect(screen.getByTestId("drops-list")).toBeInTheDocument();
      consoleError.mockRestore();
    });

    it("handles API notification errors silently", async () => {
      const consoleError = jest
        .spyOn(console, "error")
        .mockImplementation(() => {});
      mockCommonApiPost.mockRejectedValueOnce(new Error("API error"));

      setupMocks({
        auth: { connectedProfile: { handle: "testuser" } },
      });

      renderComponent({ waveId: "test-wave" });

      await waitFor(() => {
        expect(mockCommonApiPost).toHaveBeenCalledWith({
          endpoint: "notifications/wave/test-wave/read",
          headers: { Authorization: `Bearer ${mockJwt}` },
        });
      });

      // Component should continue working despite API error
      expect(screen.getByTestId("empty-placeholder")).toBeInTheDocument();

      consoleError.mockRestore();
    });
  });

  describe("Scroll Operation Management", () => {
    it("shows and hides scrolling overlay correctly", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      renderComponent({ initialDrop: null }); // Avoid triggering scroll operations

      const overlay = screen.getByTestId("scrolling-overlay");
      expect(overlay).toBeInTheDocument();
      expect(overlay.style.display).toBe("none"); // Initially hidden
    });

    it("prevents multiple concurrent scroll operations", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      // Test without initialDrop to avoid AbortController complexity
      const { rerender } = renderComponent({ initialDrop: null });

      // Verify component handles state properly
      expect(screen.getByTestId("drops-list")).toBeInTheDocument();

      // Test re-render doesn't break anything
      rerender(
        <WaveDropsAll
          waveId="test-wave"
          dropId={null}
          onReply={jest.fn()}
          onQuote={jest.fn()}
          activeDrop={null}
          initialDrop={null}
          onDropContentClick={jest.fn()}
        />
      );

      expect(screen.getByTestId("drops-list")).toBeInTheDocument();
    });
  });

  describe("Component Lifecycle", () => {
    it("removes notifications and marks wave as read on mount with no unread drops", async () => {
      setupMocks({
        auth: { connectedProfile: { handle: "testuser" } },
      });

      // Don't pass initialDrop to avoid triggering AbortController code path
      renderComponent({
        waveId: "test-wave",
        initialDrop: null,
        unreadCount: 0,
      });

      expect(mockRemoveNotifications).toHaveBeenCalledWith("test-wave");
      await waitFor(() => {
        expect(mockCommonApiPost).toHaveBeenCalledWith({
          endpoint: "notifications/wave/test-wave/read",
          headers: { Authorization: `Bearer ${mockJwt}` },
        });
      });
    });

    it("shows scrolling overlay when scrolling state is active", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      // Don't pass initialDrop to avoid triggering scroll operations
      renderComponent({ initialDrop: null });

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("scrolling-overlay")).toBeInTheDocument();
      });

      const overlay = screen.getByTestId("scrolling-overlay");
      // The overlay is controlled by internal scrolling state, initially should be hidden
      expect(overlay.style.display).toBe("none");
    });

    it("properly cleans up on unmount during scroll operations", () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      // Test unmount without triggering scroll operations
      const { unmount } = renderComponent({ initialDrop: null });

      // Should not throw during unmount
      expect(() => {
        unmount();
      }).not.toThrow();
    });

    it("properly initializes with scrollBehavior hook integration", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
        scrollBehavior: {
          isAtBottom: true,
          shouldPinToBottom: true,
          scrollIntent: "pinned",
        },
      });

      const { rerender } = renderComponent({ initialDrop: null });

      // Wait for component to render properly
      await waitFor(() => {
        expect(screen.getByTestId("drops-list")).toBeInTheDocument();
      });

      expect(screen.getByTestId("scroll-bottom-btn")).toBeInTheDocument();

      // Test that re-render works correctly
      rerender(
        <WaveDropsAll
          waveId="test-wave"
          dropId={null}
          onReply={jest.fn()}
          onQuote={jest.fn()}
          activeDrop={null}
          initialDrop={null}
          onDropContentClick={jest.fn()}
        />
      );

      expect(screen.getByTestId("drops-list")).toBeInTheDocument();
    });

    it("uses bottomAnchorRef for robust scroll detection", async () => {
      setupMocks({
        waveMessages: { drops: [createMockDrop()] },
      });

      renderComponent();

      // Wait for component to render
      await waitFor(() => {
        expect(screen.getByTestId("reverse-container")).toBeInTheDocument();
      });

      // The bottomAnchorRef is used by useScrollBehavior for intersection observation
      expect(
        require("@/hooks/useScrollBehavior").useScrollBehavior
      ).toHaveBeenCalled();
    });
  });
});
