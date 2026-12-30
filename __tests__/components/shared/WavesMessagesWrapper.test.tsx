import WavesMessagesWrapper from "@/components/shared/WavesMessagesWrapper";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import React from "react";

let mockBreakpoint = "LG";
let mockWaveId: string | null = null;
let mockIsRightSidebarOpen = false;
let mockEffectiveDropId: string | undefined;
let mockSearchParams = new URLSearchParams();
let mockIsEncryptedRoute = false;
let mockPathname = "/waves";
// The shared wave selection; undefined renders outside a MyStream provider.
let mockSelectedWaveId: string | null | undefined;

const mockChildMounted = jest.fn();
const mockCloseRightSidebar = jest.fn();
const mockRouterReplace = jest.fn();
const mockUseQuery = jest.fn();
const mockRequestMainWavesList = jest.fn();

const mockMinWidths: Record<string, number> = { XL: 1400, LG: 1024, S: 0 };
jest.mock("@/hooks/useMinWidth", () => ({
  useMinWidth: (width: number) => (mockMinWidths[mockBreakpoint] ?? 0) >= width,
}));

jest.mock("framer-motion", () => {
  const React = require("react");
  const MotionDiv = React.forwardRef(
    (
      {
        children,
        layout: _layout,
        layoutDependency: _layoutDependency,
        transition: _transition,
        ...props
      }: any,
      ref: React.ForwardedRef<HTMLDivElement>
    ) => (
      <div ref={ref} {...props}>
        {children}
      </div>
    )
  );

  return {
    domAnimation: {},
    AnimatePresence: ({ children }: { readonly children: React.ReactNode }) => (
      <>{children}</>
    ),
    LazyMotion: ({ children }: { children: React.ReactNode }) => (
      <>{children}</>
    ),
    m: { div: MotionDiv },
    useReducedMotion: () => false,
  };
});

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ replace: mockRouterReplace }),
  useSearchParams: () => mockSearchParams,
}));

jest.mock("@/helpers/navigation.helpers", () => ({
  ...jest.requireActual("@/helpers/navigation.helpers"),
  getActiveWaveIdFromUrl: () => mockWaveId,
  isEncryptedMessagesPathname: () => mockIsEncryptedRoute,
}));

jest.mock("@tanstack/react-query", () => ({
  keepPreviousData: (value: unknown) => value,
  useQuery: (options: unknown) => mockUseQuery(options),
}));

jest.mock("@/hooks/useSidebarState", () => ({
  useSidebarState: () => ({
    closeRightSidebar: mockCloseRightSidebar,
    isRightSidebarOpen: mockIsRightSidebarOpen,
  }),
}));

jest.mock("@/hooks/useCreateModalState", () => ({
  __esModule: true,
  default: () => ({
    close: jest.fn(),
    isWaveModalOpen: mockSearchParams.get("create") === "wave",
  }),
}));

jest.mock("@/hooks/useClosingDropId", () => ({
  useClosingDropId: (dropId?: string) => ({
    beginClosingDrop: jest.fn(),
    effectiveDropId: mockEffectiveDropId ?? dropId,
  }),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ connectedProfile: null }),
}));

jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ contentContainerStyle: {} }),
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActionsOptional: () => ({
    requestMainWavesList: mockRequestMainWavesList,
  }),
  useMyStreamOptional: () =>
    mockSelectedWaveId === undefined
      ? null
      : { activeWave: { id: mockSelectedWaveId } },
}));

jest.mock("@/contexts/wave/WaveChatScrollContext", () => ({
  WaveChatScrollProvider: ({
    children,
  }: {
    readonly children: React.ReactNode;
  }) => <>{children}</>,
}));

jest.mock("@/components/brain/left-sidebar/web/WebLeftSidebar", () => ({
  __esModule: true,
  default: ({
    isCollapsed,
    showProfileFeedShortcut,
  }: {
    readonly isCollapsed: boolean;
    readonly showProfileFeedShortcut?: boolean;
  }) => (
    <div
      data-testid="left-sidebar"
      data-collapsed={isCollapsed ? "true" : "false"}
      data-profile-feed-shortcut={showProfileFeedShortcut ? "true" : "false"}
    />
  ),
}));

jest.mock("@/components/brain/right-sidebar/BrainRightSidebar", () => ({
  __esModule: true,
  SidebarTab: { ABOUT: "ABOUT" },
  default: ({
    isOpen,
    variant,
    waveId,
  }: {
    readonly isOpen: boolean;
    readonly variant: string;
    readonly waveId: string | null | undefined;
  }) => (
    <div
      data-testid="right-sidebar"
      data-open={isOpen ? "true" : "false"}
      data-variant={variant}
      data-wave-id={waveId}
    />
  ),
}));

jest.mock("@/components/brain/BrainDesktopDrop", () => ({
  __esModule: true,
  default: () => <div data-testid="drop-overlay" />,
}));

jest.mock("@/components/waves/create-wave/LazyCreateWaveModal", () => ({
  __esModule: true,
  default: () => <div data-testid="create-wave-modal" />,
}));

function MainContentProbe() {
  mockChildMounted();
  return <div data-testid="main-content">Main content</div>;
}

function renderWrapper({ defaultPath = "/waves" } = {}) {
  return render(
    <WavesMessagesWrapper defaultPath={defaultPath}>
      <MainContentProbe />
    </WavesMessagesWrapper>
  );
}

describe("WavesMessagesWrapper", () => {
  beforeEach(() => {
    mockBreakpoint = "LG";
    mockPathname = "/waves";
    mockWaveId = null;
    mockIsRightSidebarOpen = false;
    mockEffectiveDropId = undefined;
    mockSearchParams = new URLSearchParams();
    mockIsEncryptedRoute = false;
    mockSelectedWaveId = undefined;
    jest.clearAllMocks();
    mockUseQuery.mockReturnValue({ data: undefined, error: null });
  });

  it("renders no-wave main content on desktop", () => {
    mockBreakpoint = "LG";
    mockWaveId = null;

    renderWrapper();

    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(mockChildMounted).toHaveBeenCalledTimes(1);
  });

  it("does not mount no-wave main content on small screens", () => {
    mockBreakpoint = "S";
    mockWaveId = null;

    renderWrapper();

    expect(screen.queryByTestId("main-content")).not.toBeInTheDocument();
    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-profile-feed-shortcut",
      "true"
    );
    expect(mockChildMounted).not.toHaveBeenCalled();
  });

  it.each(["S", "LG"])(
    "keeps one Messages inbox mounted under Create Wave and drop links (%s)",
    (breakpoint) => {
      mockBreakpoint = breakpoint;
      mockPathname = "/messages";
      const inbox = () => (
        <WavesMessagesWrapper defaultPath="/messages" showLeftSidebar={false}>
          <MainContentProbe />
        </WavesMessagesWrapper>
      );
      mockSearchParams.set("create", "wave");
      const { rerender } = render(inbox());
      const list = screen.getByTestId("main-content");
      expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
      expect(screen.getByTestId("create-wave-modal")).toBeInTheDocument();

      mockSearchParams = new URLSearchParams("drop=drop-1");
      mockUseQuery.mockReturnValue({ data: { id: "drop-1" }, error: null });
      rerender(inbox());
      expect(screen.queryByTestId("create-wave-modal")).not.toBeInTheDocument();
      expect(screen.getByTestId("drop-overlay")).toBeInTheDocument();
      expect(list.parentElement).toHaveAttribute("inert");

      mockSearchParams.delete("drop");
      rerender(inbox());
      expect(screen.queryByTestId("drop-overlay")).not.toBeInTheDocument();
      expect(screen.getByTestId("main-content")).toBe(list);
      expect(list.parentElement).not.toHaveAttribute("inert");
      expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    }
  );

  it("mounts encrypted chat routes as main content on small screens", () => {
    mockBreakpoint = "S";
    mockWaveId = null;
    mockIsEncryptedRoute = true;

    renderWrapper({ defaultPath: "/messages" });

    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(mockChildMounted).toHaveBeenCalledTimes(1);
  });

  it("shows the new-message page as main content on small screens", () => {
    mockBreakpoint = "S";
    mockPathname = "/messages/new";
    renderWrapper({ defaultPath: "/messages" });

    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
  });

  it("renders the direct profile feed query on small screens", () => {
    mockBreakpoint = "S";
    mockSearchParams = new URLSearchParams("view=profile-feed");

    renderWrapper();

    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(mockChildMounted).toHaveBeenCalledTimes(1);
  });

  it("keeps the profile feed shortcut scoped to the Waves section", () => {
    mockBreakpoint = "S";

    renderWrapper({ defaultPath: "/messages" });

    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-profile-feed-shortcut",
      "false"
    );
  });

  it("renders selected wave main content on small screens", () => {
    mockBreakpoint = "S";
    mockWaveId = "wave-1";

    renderWrapper();

    expect(screen.getByTestId("main-content")).toBeInTheDocument();
    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(mockChildMounted).toHaveBeenCalledTimes(1);
  });

  it("coordinates the inline panel with the collapsed left rail", () => {
    mockBreakpoint = "LG";
    mockWaveId = "wave-1";
    mockIsRightSidebarOpen = true;

    renderWrapper();

    expect(screen.getByTestId("left-sidebar")).toHaveAttribute(
      "data-collapsed",
      "true"
    );
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-open",
      "true"
    );
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-variant",
      "inline"
    );
  });

  it("uses the overlay presentation without collapsing a mobile left rail", () => {
    mockBreakpoint = "S";
    mockWaveId = "wave-1";
    mockIsRightSidebarOpen = true;

    renderWrapper();

    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-open",
      "true"
    );
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-variant",
      "overlay"
    );
  });

  it("keeps one sidebar controller while crossing the layout breakpoint", () => {
    mockBreakpoint = "LG";
    mockWaveId = "wave-1";
    mockIsRightSidebarOpen = true;
    const { rerender } = renderWrapper();
    const controller = screen.getByTestId("right-sidebar");

    mockBreakpoint = "S";
    rerender(
      <WavesMessagesWrapper>
        <MainContentProbe />
      </WavesMessagesWrapper>
    );

    expect(screen.getByTestId("right-sidebar")).toBe(controller);
    expect(controller).toHaveAttribute("data-variant", "overlay");
    expect(controller).toHaveAttribute("data-open", "true");
  });

  it("auto-closes the sidebar when the active wave is deselected", async () => {
    mockIsRightSidebarOpen = true;

    renderWrapper();

    await waitFor(() => {
      expect(mockCloseRightSidebar).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-open",
      "false"
    );
  });

  it.each(["S", "LG"])(
    "covers the wave immediately while fetching a deep-linked drop (%s)",
    (breakpoint) => {
      mockBreakpoint = breakpoint;
      mockWaveId = "wave-1";
      mockEffectiveDropId = "drop-1";
      mockIsRightSidebarOpen = true;
      const { rerender } = renderWrapper();
      expect(
        screen.getByRole("status", { name: "Loading…" })
      ).toBeInTheDocument();
      expect(screen.getByTestId("main-content").parentElement).toHaveAttribute(
        "inert"
      );
      expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
        "data-open",
        "false"
      );
      // keepPreviousData may still contain a different drop; it must not flash.
      mockUseQuery.mockReturnValue({
        data: { id: "previous-drop" },
        error: null,
      });
      rerender(
        <WavesMessagesWrapper>
          <MainContentProbe />
        </WavesMessagesWrapper>
      );
      expect(screen.getByTestId("single-drop-loading")).toBeInTheDocument();
      expect(screen.queryByTestId("drop-overlay")).not.toBeInTheDocument();
      mockUseQuery.mockReturnValue({ data: { id: "drop-1" }, error: null });
      rerender(
        <WavesMessagesWrapper>
          <MainContentProbe />
        </WavesMessagesWrapper>
      );
      expect(screen.getByTestId("drop-overlay")).toBeInTheDocument();
      expect(
        screen.queryByTestId("single-drop-loading")
      ).not.toBeInTheDocument();
    }
  );

  it("keeps failed drop loads in the detail surface with retry and close actions", () => {
    mockWaveId = "wave-1";
    mockEffectiveDropId = "drop-1";
    mockSearchParams.set("drop", "drop-1");
    window.history.replaceState(null, "", "/waves?drop=drop-1&tab=chat");
    const retry = jest.fn();
    mockUseQuery.mockReturnValue({
      data: undefined,
      error: new Error("Unavailable"),
      refetch: retry,
    });
    const { rerender } = renderWrapper();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This content could not be loaded."
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
    mockUseQuery.mockReturnValue({
      data: undefined,
      error: new Error("Unavailable"),
      refetch: retry,
      isFetching: true,
    });
    rerender(
      <WavesMessagesWrapper>
        <MainContentProbe />
      </WavesMessagesWrapper>
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading…" })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(window.location.pathname + window.location.search).toBe(
      "/waves?tab=chat"
    );
    expect(mockRouterReplace).not.toHaveBeenCalled();
  });

  it("suppresses the sidebar while a drop overlay is open", () => {
    mockWaveId = "wave-1";
    mockIsRightSidebarOpen = true;
    mockEffectiveDropId = "drop-1";
    mockUseQuery.mockReturnValue({ data: { id: "drop-1" }, error: null });

    renderWrapper();

    const dropOverlay = screen.getByTestId("drop-overlay");
    expect(dropOverlay).toBeInTheDocument();
    expect(screen.getByTestId("main-content")).not.toContainElement(
      dropOverlay
    );
    expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
      "data-open",
      "false"
    );
  });

  it("requests the main Waves list on Waves pages even when the sidebar is hidden", () => {
    mockBreakpoint = "S";
    mockWaveId = "wave-1";

    renderWrapper();

    expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    expect(mockRequestMainWavesList).toHaveBeenCalledTimes(1);
  });

  it("does not request the main Waves list on Messages pages", () => {
    renderWrapper({ defaultPath: "/messages" });

    expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();
    expect(mockRequestMainWavesList).not.toHaveBeenCalled();
  });

  it("keeps the open sidebar controller mounted when switching waves", () => {
    mockWaveId = "wave-1";
    mockIsRightSidebarOpen = true;
    const { rerender } = renderWrapper();
    const controller = screen.getByTestId("right-sidebar");

    mockWaveId = "wave-2";
    rerender(
      <WavesMessagesWrapper>
        <MainContentProbe />
      </WavesMessagesWrapper>
    );

    expect(screen.getByTestId("right-sidebar")).toBe(controller);
    expect(controller).toHaveAttribute("data-open", "true");
    expect(controller).toHaveAttribute("data-wave-id", "wave-2");
  });

  describe("with a shared wave selection", () => {
    const rerenderWrapper = (
      rerender: ReturnType<typeof render>["rerender"],
      defaultPath = "/waves"
    ) =>
      rerender(
        <WavesMessagesWrapper defaultPath={defaultPath}>
          <MainContentProbe />
        </WavesMessagesWrapper>
      );

    it("opens the selected wave in the same render on small screens", () => {
      mockBreakpoint = "S";
      mockWaveId = null;
      mockSelectedWaveId = null;
      const { rerender } = renderWrapper();
      expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();
      expect(screen.queryByTestId("main-content")).not.toBeInTheDocument();

      // The selection changes with the history entry; the route still reads
      // the list until the router commits its own update.
      mockSelectedWaveId = "wave-1";
      rerenderWrapper(rerender);

      expect(screen.getByTestId("main-content")).toBeInTheDocument();
      expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
      expect(screen.getByTestId("right-sidebar")).toHaveAttribute(
        "data-wave-id",
        "wave-1"
      );
    });

    it("returns to the list in the same render as the selection clears", () => {
      mockBreakpoint = "S";
      mockWaveId = "wave-1";
      mockSelectedWaveId = "wave-1";
      const { rerender } = renderWrapper();
      expect(screen.getByTestId("main-content")).toBeInTheDocument();

      mockSelectedWaveId = null;
      rerenderWrapper(rerender);

      expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();
      expect(screen.queryByTestId("main-content")).not.toBeInTheDocument();
    });

    it("keeps the selected wave once the route agrees", () => {
      mockBreakpoint = "S";
      mockWaveId = "wave-1";
      mockSelectedWaveId = "wave-1";

      renderWrapper();

      expect(screen.getByTestId("main-content")).toBeInTheDocument();
      expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    });

    it("keeps Messages pages on the routed conversation", () => {
      mockBreakpoint = "S";
      mockWaveId = null;
      mockSelectedWaveId = "dm-1";
      const { rerender } = renderWrapper({ defaultPath: "/messages" });
      expect(screen.getByTestId("left-sidebar")).toBeInTheDocument();
      expect(screen.queryByTestId("main-content")).not.toBeInTheDocument();

      mockWaveId = "dm-1";
      mockSelectedWaveId = null;
      rerenderWrapper(rerender, "/messages");

      expect(screen.getByTestId("main-content")).toBeInTheDocument();
      expect(screen.queryByTestId("left-sidebar")).not.toBeInTheDocument();
    });
  });
});
