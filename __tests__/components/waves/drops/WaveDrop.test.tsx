import React from "react";
import userEvent from "@testing-library/user-event";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import {
  EditingDropProvider,
  useEditingDrop,
} from "@/contexts/EditingDropContext";
import WaveDrop from "@/components/waves/drops/WaveDrop";
import useIsMobileDevice from "@/hooks/isMobileDevice";
import useHasTouchInput from "@/hooks/useHasTouchInput";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { ApiDropGroupMention } from "@/generated/models/ApiDropGroupMention";
import { DropLocation } from "@/components/waves/drops/drop.types";
import { DropClientDeliveryState } from "@/helpers/waves/drop.helpers";
import { AuthContext } from "@/components/auth/Auth";
import type { AuthContextType } from "@/components/auth/authTypes";

const mockBoostAnimation = jest.fn();
jest.mock(
  "@/components/waves/drops/DropBoostAnimation",
  () => (props: unknown) => {
    mockBoostAnimation(props);
    return <div data-testid="boost-animation" />;
  }
);

const mockWaveDropActions = jest.fn();
const mockWaveDropContent = jest.fn();
const mockWaveDropHeader = jest.fn();
const mockMutate = jest.fn();
let mockEditMentionedGroups: ApiDropGroupMention[] = [];
// Placement only: this browser's own check is covered in
// dropSignatureVerdicts.test.tsx, so every seal here reads as verified.
const mockUseDropSealStates = jest.fn(
  (drops: readonly unknown[], _active: boolean) => drops.map(() => "verified")
);
jest.mock("@/components/waves/drops/signature/dropSignatureVerdicts", () => ({
  useDropSealStates: (drops: readonly unknown[], active: boolean) =>
    mockUseDropSealStates(drops, active),
  readSealState: () => "verified",
}));

jest.mock("@/components/waves/drops/WaveDropActions", () => (props: any) => {
  mockWaveDropActions(props);
  return <div data-testid="actions" />;
});
jest.mock("@/components/waves/drops/WaveDropReply", () => () => (
  <div data-testid="reply" />
));
jest.mock("@/components/waves/drops/WaveDropContent", () => {
  return function MockWaveDropContent(props: any) {
    mockWaveDropContent(props);
    return (
      <div>
        <button
          type="button"
          data-testid="content"
          onClick={() => {
            props.onDropContentClick?.(props.drop);
            props.onLinkCardActionsActiveChange?.("https://example.com", true);
          }}
        />
        <button
          type="button"
          data-testid="save-edit"
          onClick={() =>
            props.onSave?.("edited", [], mockEditMentionedGroups, [])
          }
        />
      </div>
    );
  };
});
jest.mock("@/components/waves/drops/WaveDropHeader", () => (props: any) => {
  mockWaveDropHeader(props);
  return <div data-testid="header" />;
});
jest.mock("@/components/waves/drops/WaveDropAuthorPfp", () => () => (
  <div data-testid="pfp" />
));
jest.mock("@/components/waves/drops/WaveDropMetadata", () => () => (
  <div data-testid="meta" />
));
jest.mock("@/components/waves/drops/WaveDropRatings", () => () => (
  <div data-testid="ratings" />
));
jest.mock("@/components/waves/drops/WaveDropReactions", () => () => (
  <div data-testid="reactions" />
));
let mobileMenuProps: any;
jest.mock("@/components/waves/drops/WaveDropMobileMenu", () => (props: any) => {
  mobileMenuProps = props;
  return <div data-testid="mobile" data-open={String(props.isOpen)} />;
});

let mockIsMdViewport: boolean | null = null;
jest.mock("@/hooks/useIsMdViewportOrUnknown", () => ({
  __esModule: true,
  default: () => mockIsMdViewport,
}));
jest.mock("@/hooks/isMobileDevice");
jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => true,
}));
jest.mock("@/hooks/useHasTouchInput", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));
jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: jest.fn(() => false),
}));

jest.mock("next/navigation", () => ({
  useRouter: jest.fn(() => ({ push: jest.fn() })),
  usePathname: () => "/",
  useSearchParams: () => ({ get: () => null, toString: () => "" }),
}));

jest.mock("@/hooks/drops/useDropUpdateMutation", () => ({
  useDropUpdateMutation: jest.fn(() => ({
    mutate: mockMutate,
    isSaving: false,
  })),
}));

const isMobileMock = useIsMobileDevice as jest.Mock;
const hasTouchInputMock = useHasTouchInput as jest.Mock;
const isTouchDeviceMock = useIsTouchDevice as jest.Mock;

const getLastMockProps = (mock: jest.Mock) => {
  const lastCall = mock.mock.calls.at(-1);
  return lastCall?.[0];
};

type MediaQueryChangeListener = () => void;

const HOVER_INPUT_MEDIA_QUERIES = new Set([
  "(any-hover: hover)",
  "(hover: hover)",
]);

const setHoverSupport = (initialHasHover: boolean) => {
  let hasHover = initialHasHover;
  const listeners = new Set<MediaQueryChangeListener>();

  Object.defineProperty(globalThis, "matchMedia", {
    writable: true,
    value: jest.fn((query: string) => ({
      get matches() {
        return hasHover && HOVER_INPUT_MEDIA_QUERIES.has(query);
      },
      media: query,
      onchange: null,
      addListener: jest.fn((listener: MediaQueryChangeListener) => {
        listeners.add(listener);
      }),
      removeListener: jest.fn((listener: MediaQueryChangeListener) => {
        listeners.delete(listener);
      }),
      addEventListener: jest.fn(
        (eventName: string, listener: MediaQueryChangeListener) => {
          if (eventName === "change") {
            listeners.add(listener);
          }
        }
      ),
      removeEventListener: jest.fn(
        (eventName: string, listener: MediaQueryChangeListener) => {
          if (eventName === "change") {
            listeners.delete(listener);
          }
        }
      ),
      dispatchEvent: jest.fn(),
    })),
  });

  return {
    setHasHover(nextHasHover: boolean) {
      hasHover = nextHasHover;
      listeners.forEach((listener) => listener());
    },
  };
};

/** Sets the jsdom viewport width and notifies resize subscribers. */
const setViewportWidth = (width: number) => {
  Object.defineProperty(globalThis.window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  globalThis.window.dispatchEvent(new Event("resize"));
};

const renderWithEditingDropProvider = (component: React.ReactElement) => {
  return render(
    <AuthContext.Provider
      value={
        {
          connectedProfile: { id: "profile-1", handle: "alice" },
          isAuthenticated: true,
          isDirectProfileSession: true,
          fetchingProfile: false,
          activeProfileProxy: null,
        } as AuthContextType
      }
    >
      <EditingDropProvider>{component}</EditingDropProvider>
    </AuthContext.Provider>
  );
};

const drop: any = {
  id: "1",
  serial_no: 1,
  drop_type: "Chat",
  rank: null,
  wave: { id: "w1" },
  reply_to: null,
  author: { handle: "alice" },
  created_at: 0,
  updated_at: null,
  title: null,
  parts: [
    {
      part_id: 1,
      content: "c",
      media: [],
      quoted_drop: null,
      replies_count: 0,
      quotes_count: 0,
    },
  ],
  parts_count: 1,
  referenced_nfts: [],
  mentioned_users: [],
  mentioned_groups: [],
  metadata: [],
  rating: 0,
  realtime_rating: 0,
  rating_prediction: 0,
  top_raters: [],
  raters_count: 0,
  context_profile_context: null,
  subscribed_actions: [],
  is_signed: false,
  type: "FULL",
  stableKey: "",
  stableHash: "",
};

describe("WaveDrop", () => {
  beforeEach(() => {
    mockBoostAnimation.mockClear();
    mockWaveDropActions.mockClear();
    mockWaveDropContent.mockClear();
    mockWaveDropHeader.mockClear();
    mockMutate.mockClear();
    mockEditMentionedGroups = [];
    mockIsMdViewport = null;
    mobileMenuProps = undefined;
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(false);
    isTouchDeviceMock.mockReturnValue(false);
    setHoverSupport(false);
    setViewportWidth(1440);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it.each([false, true])(
    "mounts the mobile animation only on demand (boosted=%s)",
    async (boosted) => {
      jest.useFakeTimers();
      isMobileMock.mockReturnValue(true);
      hasTouchInputMock.mockReturnValue(true);
      isTouchDeviceMock.mockReturnValue(true);
      setHoverSupport(false);
      setViewportWidth(390);
      renderWithEditingDropProvider(
        <WaveDrop
          drop={{
            ...drop,
            context_profile_context: {
              ...drop.context_profile_context,
              boosted,
            },
          }}
          previousDrop={null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
        />
      );
      expect(mockBoostAnimation).not.toHaveBeenCalled();
      fireEvent.touchStart(screen.getByTestId("content"), {
        touches: [{ clientX: 0, clientY: 0 }],
      });
      act(() => {
        jest.advanceTimersByTime(1300);
      });
      await waitFor(() => expect(mobileMenuProps?.isOpen).toBe(true));
      act(() => mobileMenuProps.onBoostAnimation());
      const props = getLastMockProps(mockBoostAnimation);
      expect(props.animation.type).toBe(boosted ? "unboost" : "boost");
      act(() => props.onComplete());
      expect(screen.queryByTestId("boost-animation")).toBeNull();
      act(() => mobileMenuProps.onBoostAnimation());
      expect(screen.getByTestId("boost-animation")).toBeInTheDocument();
    }
  );

  it.each(["own", "guest", "proxy"])(
    "uses the same session guard for Reply, swipe and Edit (%s)",
    (session) => {
      const onReply = jest.fn();
      let auth = {
        connectedProfile: { id: "profile-1", handle: "alice" },
        isAuthenticated: session !== "guest",
        isDirectProfileSession: session !== "proxy",
        activeProfileProxy: null,
        fetchingProfile: false,
      } as AuthContextType;
      const content = () => (
        <AuthContext.Provider value={auth}>
          <WaveDrop
            drop={drop}
            previousDrop={null}
            nextDrop={null}
            showWaveInfo={false}
            activeDrop={null}
            showReplyAndQuote
            location={DropLocation.WAVE}
            dropViewDropId={null}
            onReply={onReply}
            onReplyClick={jest.fn()}
            onQuoteClick={jest.fn()}
          />
        </AuthContext.Provider>
      );
      setHoverSupport(true);
      const view = render(
        <EditingDropProvider>{content()}</EditingDropProvider>
      );
      act(() => getLastMockProps(mockWaveDropActions).onReply());
      expect(onReply).toHaveBeenCalledTimes(session === "own" ? 1 : 0);

      isMobileMock.mockReturnValue(true);
      hasTouchInputMock.mockReturnValue(true);
      isTouchDeviceMock.mockReturnValue(true);
      setHoverSupport(false);
      act(() => setViewportWidth(390));
      view.rerender(<EditingDropProvider>{content()}</EditingDropProvider>);
      const row = screen.getByTestId("content").closest("[data-wave-drop-id]");
      if (session === "own")
        expect(row).toHaveAttribute("data-reply-enabled", "true");
      else expect(row).not.toHaveAttribute("data-reply-enabled");
      act(() => getLastMockProps(mockWaveDropActions).onEdit());
      expect(getLastMockProps(mockWaveDropContent).isEditing).toBe(
        session === "own"
      );
      if (session === "own") {
        auth = { ...auth, fetchingProfile: true };
        view.rerender(<EditingDropProvider>{content()}</EditingDropProvider>);
        expect(getLastMockProps(mockWaveDropContent).isEditing).toBe(true);
        fireEvent.click(screen.getByTestId("save-edit"));
        expect(mockMutate).not.toHaveBeenCalled();
        auth = { ...auth, fetchingProfile: false };
        view.rerender(<EditingDropProvider>{content()}</EditingDropProvider>);
        expect(getLastMockProps(mockWaveDropContent).isEditing).toBe(true);
      }
      if (session !== "own") {
        fireEvent.click(screen.getByTestId("save-edit"));
        expect(mockMutate).not.toHaveBeenCalled();
      }
    }
  );

  it.each([
    { isMobile: false, canRemove: false },
    { isMobile: false, canRemove: true },
    { isMobile: true, canRemove: false },
    { isMobile: true, canRemove: true },
  ])(
    "gates curation menu entry with permission on mobile=$isMobile, canRemove=$canRemove",
    ({ isMobile, canRemove }) => {
      isMobileMock.mockReturnValue(isMobile);
      setViewportWidth(isMobile ? 390 : 1440);
      setHoverSupport(!isMobile);

      renderWithEditingDropProvider(
        <WaveDrop
          drop={drop}
          previousDrop={null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote={false}
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
          showStandaloneActionsButton
          standaloneQuickRemoveCuration={
            canRemove ? { id: "curation-1", name: "Marketplace" } : null
          }
        />
      );

      const headerProps = getLastMockProps(mockWaveDropHeader);
      expect(headerProps.showActionsButton).toBe(isMobile && canRemove);
      expect(Boolean(headerProps.desktopActions)).toBe(!isMobile && canRemove);
      expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    }
  );

  it.each([
    { isMdViewport: true, headers: 1 },
    { isMdViewport: false, headers: 1 },
    // Unknown (server render, hydration): both slots mount and CSS hides one.
    { isMdViewport: null, headers: 2 },
  ])(
    "mounts $headers author header(s) when the md viewport is $isMdViewport",
    ({ isMdViewport, headers }) => {
      mockIsMdViewport = isMdViewport;
      renderWithEditingDropProvider(
        <WaveDrop
          drop={drop}
          previousDrop={null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote={false}
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
        />
      );
      expect(screen.getAllByTestId("header")).toHaveLength(headers);
    }
  );

  it.each([true, false])(
    "keeps the inline author header when the md viewport is %s",
    (isMdViewport) => {
      mockIsMdViewport = isMdViewport;
      renderWithEditingDropProvider(
        <WaveDrop
          drop={drop}
          previousDrop={null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote={false}
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
          inlineAuthorOnDesktop
        />
      );
      expect(screen.getAllByTestId("header")).toHaveLength(1);
    }
  );

  it("shows actions on desktop", () => {
    setHoverSupport(true);

    const { getByTestId } = renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );
    expect(getByTestId("actions")).toBeInTheDocument();
  });

  it("renders a moderation-rejected optimistic drop as a local failed delivery", () => {
    setHoverSupport(true);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={{
          ...drop,
          clientDeliveryState: DropClientDeliveryState.MODERATION_REJECTED,
        }}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={DropLocation.WAVE}
        dropViewDropId={null}
        onReply={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(
      screen.getByTestId("moderation-rejected-delivery-status")
    ).toHaveTextContent("Not sent · Blocked by safety check");
    expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    expect(screen.queryByTestId("reactions")).not.toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: false })
    );

    const content = screen.getByTestId("content");
    const dropRoot = content.closest("[data-wave-drop-id]");
    expect(dropRoot).toHaveClass("tw-bg-red-500/5");
    expect(dropRoot).not.toHaveClass("desktop-hover:hover:tw-bg-iron-800/50");
    expect(content.closest(".tw-opacity-75")).not.toBeNull();
    expect(screen.getByTestId("pfp").closest(".tw-opacity-75")).toBeNull();
  });

  it("keeps hybrid touchscreen laptops on desktop drop interactions", () => {
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(false);
    setHoverSupport(true);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.getByTestId("actions")).toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropHeader)).toEqual(
      expect.objectContaining({ showActionsButton: false })
    );
    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: false })
    );
  });

  it("keeps touch sheet entry for touch-only detection on a wide viewport without hover", async () => {
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(1440);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropHeader)).toEqual(
      expect.objectContaining({ showActionsButton: true })
    );
    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: true })
    );

    act(() => {
      getLastMockProps(mockWaveDropHeader).onOpenActions({
        stopPropagation: jest.fn(),
      });
    });

    await waitFor(() => expect(mobileMenuProps?.isOpen).toBe(true));
  });

  it("keeps hybrid touchscreen laptops on desktop interactions even in compact layouts", () => {
    // Regression: a Windows touch laptop in a snapped/narrow window must NOT
    // switch to the touch sheet — it still has hover input.
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(false);
    setHoverSupport(true);
    setViewportWidth(800);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.getByTestId("actions")).toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropHeader)).toEqual(
      expect.objectContaining({ showActionsButton: false })
    );
    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: false })
    );
  });

  it("clears an open touch sheet when hover input appears at desktop width", async () => {
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(800);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    act(() => {
      getLastMockProps(mockWaveDropHeader).onOpenActions({
        stopPropagation: jest.fn(),
      });
    });

    await waitFor(() => expect(mobileMenuProps?.isOpen).toBe(true));

    act(() => {
      // e.g. iPad gaining a trackpad: hover appears and the viewport widens.
      setHoverSupport(true);
      setViewportWidth(1440);
    });

    await waitFor(() => expect(mobileMenuProps?.isOpen).toBe(false));

    act(() => {
      setViewportWidth(800);
    });

    expect(mobileMenuProps.isOpen).toBe(false);
  });

  it.each([true, false])(
    "opens touch-only actions by keyboard on a phone (grouped: %s)",
    async (grouped) => {
      const user = userEvent.setup();
      isMobileMock.mockReturnValue(true);
      mockIsMdViewport = false;
      setViewportWidth(390);
      const previous = {
        ...drop,
        id: "previous",
        stableHash: "previous",
        created_at: 1_700_000_000_000,
      };
      renderWithEditingDropProvider(
        <WaveDrop
          drop={{ ...drop, created_at: 1_700_000_040_000 }}
          previousDrop={grouped ? previous : null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
        />
      );
      const button = screen.getByRole("button", { name: "Drop actions" });
      expect(button.parentElement).toHaveClass(
        "tw-opacity-0",
        "focus-within:tw-opacity-100"
      );
      await user.tab();
      expect(button).toHaveFocus();
      if (grouped) {
        expect(button.parentElement?.querySelector("time")).toBeInTheDocument();
      }
      await user.keyboard("{Enter}");
      await waitFor(() => expect(mobileMenuProps?.isOpen).toBe(true));
    }
  );

  it("keeps mobile drop interactions for true mobile devices", () => {
    isMobileMock.mockReturnValue(true);
    hasTouchInputMock.mockReturnValue(false);
    isTouchDeviceMock.mockReturnValue(false);
    setViewportWidth(390);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropHeader)).toEqual(
      expect.objectContaining({ showActionsButton: true })
    );
  });

  it("keeps touch entry for touch-only compact layouts", () => {
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(800);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropHeader)).toEqual(
      expect.objectContaining({ showActionsButton: true })
    );
    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: true })
    );
  });

  it("keeps touch entry for touch devices with fine pointer and no hover", () => {
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(false);
    setHoverSupport(false);
    setViewportWidth(800);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.queryByTestId("actions")).not.toBeInTheDocument();
    expect(getLastMockProps(mockWaveDropHeader)).toEqual(
      expect.objectContaining({ showActionsButton: true })
    );
    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: true })
    );
  });

  it("suppresses the synthetic click after an extended touch long press opens the sheet", () => {
    jest.useFakeTimers();
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(800);
    const onDropContentClick = jest.fn();

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
        onDropContentClick={onDropContentClick}
      />
    );

    fireEvent.touchStart(screen.getByTestId("content"), {
      touches: [{ clientX: 0, clientY: 0 }],
    });
    act(() => {
      jest.advanceTimersByTime(1300);
    });
    fireEvent.touchEnd(screen.getByTestId("content"));
    fireEvent.click(screen.getByTestId("content"));

    expect(mobileMenuProps.isOpen).toBe(true);
    expect(onDropContentClick).not.toHaveBeenCalled();
  });

  it("cancels pending row holds and ignores child long presses while editing", () => {
    jest.useFakeTimers();
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(800);
    function StartEditing() {
      const { setEditingDropId } = useEditingDrop();
      return (
        <button onClick={() => setEditingDropId(drop.id)}>Start editing</button>
      );
    }
    renderWithEditingDropProvider(
      <>
        <StartEditing />
        <WaveDrop
          drop={drop}
          previousDrop={null}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote={true}
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
        />
      </>
    );
    fireEvent.touchStart(screen.getByTestId("content"), {
      touches: [{ clientX: 0, clientY: 0 }],
    });
    fireEvent.click(screen.getByRole("button", { name: "Start editing" }));
    act(() => jest.advanceTimersByTime(1000));
    expect(getLastMockProps(mockWaveDropContent).isEditing).toBe(true);
    act(() => getLastMockProps(mockWaveDropContent).onLongPress());
    expect(getLastMockProps(mockWaveDropContent).isEditing).toBe(true);
    expect(screen.queryByTestId("mobile")).not.toBeInTheDocument();
  });

  it("keeps normal short clicks on touch layouts", () => {
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(800);
    const onDropContentClick = jest.fn();

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
        onDropContentClick={onDropContentClick}
      />
    );

    fireEvent.touchStart(screen.getByTestId("content"), {
      touches: [{ clientX: 0, clientY: 0 }],
    });
    fireEvent.touchEnd(screen.getByTestId("content"));
    fireEvent.click(screen.getByTestId("content"));

    expect(onDropContentClick).toHaveBeenCalledTimes(1);
    expect(onDropContentClick).toHaveBeenCalledWith(drop);
  });

  it("renders one swipe timestamp affordance for grouped messages without an author row", () => {
    const previousGroupedDrop = {
      ...drop,
      id: "previous-grouped",
      created_at: 1_700_000_000_000,
      stableHash: "previous-grouped",
    };
    const groupedDrop = {
      ...drop,
      id: "current-grouped",
      created_at: 1_700_000_040_000,
      stableHash: "current-grouped",
    };

    renderWithEditingDropProvider(
      <WaveDrop
        drop={groupedDrop}
        previousDrop={previousGroupedDrop}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={DropLocation.WAVE}
        dropViewDropId={null}
        onReply={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(screen.queryByTestId("header")).not.toBeInTheDocument();
    // Desktop (no touch sheet): the timestamp reveals on hover, never via the
    // pointer swipe that would hijack drag-to-select.
    expect(
      screen.queryByTestId("grouped-drop-swipe-timestamp")
    ).not.toBeInTheDocument();
    const timestamp = screen.getByTestId("grouped-drop-hover-timestamp");
    expect(timestamp).toBeInTheDocument();
    expect(timestamp).toHaveClass("tw-w-[9.25rem]");
    expect(timestamp).toHaveClass("desktop-hover:group-hover:tw-opacity-100");
    expect(timestamp.querySelector("p")).toHaveClass("tw-whitespace-nowrap");
  });

  it("shows the labelled author signed seal beside a grouped message's timestamp", () => {
    const previousGroupedDrop = {
      ...drop,
      id: "previous-grouped",
      created_at: 1_700_000_000_000,
      stableHash: "previous-grouped",
    };
    const renderGrouped = (isAuthorSigned: boolean) =>
      renderWithEditingDropProvider(
        <WaveDrop
          drop={{
            ...drop,
            id: "current-grouped",
            created_at: 1_700_000_040_000,
            stableHash: "current-grouped",
            is_author_signed: isAuthorSigned,
          }}
          previousDrop={previousGroupedDrop}
          nextDrop={null}
          showWaveInfo={false}
          activeDrop={null}
          showReplyAndQuote={true}
          location={DropLocation.WAVE}
          dropViewDropId={null}
          onReply={jest.fn()}
          onReplyClick={jest.fn()}
          onQuoteClick={jest.fn()}
        />
      );

    const { unmount } = renderGrouped(true);
    expect(
      within(screen.getByTestId("grouped-drop-hover-timestamp")).getByRole(
        "img",
        { name: "Signed by its author" }
      )
    ).toBeInTheDocument();
    // The row's own drop is what this browser checks for that seal.
    expect(mockUseDropSealStates).toHaveBeenCalledWith(
      [expect.objectContaining({ id: "current-grouped" })],
      true
    );
    unmount();

    renderGrouped(false);
    expect(
      within(screen.getByTestId("grouped-drop-hover-timestamp")).queryByRole(
        "img",
        { name: "Signed by its author" }
      )
    ).not.toBeInTheDocument();
  });

  it("does not hijack mouse drags for the timestamp swipe on desktop", () => {
    const previousGroupedDrop = {
      ...drop,
      id: "previous-grouped",
      created_at: 1_700_000_000_000,
      stableHash: "previous-grouped",
    };
    const groupedDrop = {
      ...drop,
      id: "current-grouped",
      created_at: 1_700_000_040_000,
      stableHash: "current-grouped",
    };

    renderWithEditingDropProvider(
      <WaveDrop
        drop={groupedDrop}
        previousDrop={previousGroupedDrop}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={DropLocation.WAVE}
        dropViewDropId={null}
        onReply={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    const swipeable = screen.getByTestId("grouped-drop-swipeable-content");
    const dropRoot = swipeable.parentElement!;

    // A leftward mouse drag (the shape of a text-selection gesture).
    fireEvent.pointerDown(dropRoot, {
      pointerId: 1,
      pointerType: "mouse",
      button: 0,
      clientX: 220,
      clientY: 40,
    });
    fireEvent.pointerMove(dropRoot, {
      pointerId: 1,
      pointerType: "mouse",
      clientX: 48,
      clientY: 44,
    });

    expect(swipeable.style.transform).toBe("");
    fireEvent.pointerUp(dropRoot, { pointerId: 1, pointerType: "mouse" });
  });

  it("reveals a grouped message timestamp on left swipe without opening long press actions", () => {
    jest.useFakeTimers();
    isMobileMock.mockReturnValue(true);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(true);
    setHoverSupport(false);
    setViewportWidth(390);
    const onDropContentClick = jest.fn();
    const previousGroupedDrop = {
      ...drop,
      id: "previous-grouped",
      created_at: 1_700_000_000_000,
      stableHash: "previous-grouped",
    };
    const groupedDrop = {
      ...drop,
      id: "current-grouped",
      created_at: 1_700_000_040_000,
      stableHash: "current-grouped",
    };

    renderWithEditingDropProvider(
      <WaveDrop
        drop={groupedDrop}
        previousDrop={previousGroupedDrop}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={DropLocation.WAVE}
        dropViewDropId={null}
        onReply={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
        onDropContentClick={onDropContentClick}
      />
    );

    expect(getLastMockProps(mockWaveDropContent)).toEqual(
      expect.objectContaining({ hasTouch: true })
    );

    const content = screen.getByTestId("content");
    const dropRoot = screen.getByTestId(
      "grouped-drop-swipeable-content"
    ).parentElement!;
    act(() => {
      fireEvent.touchStart(dropRoot, {
        changedTouches: [{ identifier: 1, clientX: 220, clientY: 40 }],
        targetTouches: [{ identifier: 1, clientX: 220, clientY: 40 }],
        touches: [{ identifier: 1, clientX: 220, clientY: 40 }],
      });
      fireEvent.touchMove(dropRoot, {
        changedTouches: [{ identifier: 1, clientX: 48, clientY: 44 }],
        targetTouches: [{ identifier: 1, clientX: 48, clientY: 44 }],
        touches: [{ identifier: 1, clientX: 48, clientY: 44 }],
      });
    });

    act(() => {
      jest.advanceTimersByTime(20);
    });
    expect(dropRoot.style.getPropertyValue("--message-swipe-transform")).toBe(
      "translate3d(-148px, 0, 0)"
    );
    expect(
      dropRoot.style.getPropertyValue("--message-swipe-time-opacity")
    ).toBe("1");
    expect(
      screen.getByTestId("grouped-drop-swipe-timestamp")
    ).toBeInTheDocument();

    act(() => {
      jest.advanceTimersByTime(600);
    });
    expect(mobileMenuProps).toBeUndefined();

    fireEvent.touchEnd(dropRoot);
    fireEvent.click(content, { detail: 1 });

    expect(onDropContentClick).not.toHaveBeenCalled();
  });

  it("hides actions on mobile", () => {
    isMobileMock.mockReturnValue(true);
    const { queryByTestId } = renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );
    expect(queryByTestId("actions")).not.toBeInTheDocument();
  });

  it("suppresses row actions while link card actions are active", () => {
    isMobileMock.mockReturnValue(false);
    setHoverSupport(true);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    fireEvent.click(screen.getByTestId("content"));

    expect(getLastMockProps(mockWaveDropActions)).toEqual(
      expect.objectContaining({ suppressed: true })
    );
  });

  it("reveals desktop actions from mouse pointer events without CSS :hover", () => {
    // Capability-lying browsers never activate :hover although mouse pointer
    // events flow — the row's pointerenter must force the action bar visible.
    isMobileMock.mockReturnValue(false);
    hasTouchInputMock.mockReturnValue(true);
    isTouchDeviceMock.mockReturnValue(false);
    setHoverSupport(true);
    setViewportWidth(1440);

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={DropLocation.WAVE}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    expect(getLastMockProps(mockWaveDropActions)).toEqual(
      expect.objectContaining({ forceVisible: false })
    );

    const dropRoot = screen
      .getByTestId("content")
      .closest("[data-wave-drop-id]")!;
    // React synthesizes onPointerEnter/Leave from pointerover/pointerout.
    fireEvent.pointerOver(dropRoot, { pointerType: "mouse" });
    expect(getLastMockProps(mockWaveDropActions)).toEqual(
      expect.objectContaining({ forceVisible: true })
    );

    fireEvent.pointerOut(dropRoot, {
      pointerType: "mouse",
      relatedTarget: document.body,
    });
    expect(getLastMockProps(mockWaveDropActions)).toEqual(
      expect.objectContaining({ forceVisible: false })
    );

    // Touch enter must not force the desktop reveal. jsdom drops pointerType
    // from event init, so define it explicitly on a hand-built event.
    const touchOver = new Event("pointerover", { bubbles: true });
    Object.defineProperty(touchOver, "pointerType", { value: "touch" });
    dropRoot.dispatchEvent(touchOver);
    expect(getLastMockProps(mockWaveDropActions)).toEqual(
      expect.objectContaining({ forceVisible: false })
    );
  });

  it("omits group mention metadata from edit update requests", () => {
    isMobileMock.mockReturnValue(false);
    mockEditMentionedGroups = [ApiDropGroupMention.All];
    const stormDrop = {
      ...drop,
      mentioned_groups: [ApiDropGroupMention.All],
      parts: [
        { ...drop.parts[0], content: "edited part" },
        { ...drop.parts[0], part_id: 2, content: "hello @all" },
      ],
    };

    renderWithEditingDropProvider(
      <WaveDrop
        drop={stormDrop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={true}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onQuote={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
      />
    );

    fireEvent.click(screen.getByTestId("save-edit"));

    const request = mockMutate.mock.calls[0][0].request;
    expect(request).not.toHaveProperty("mentioned_groups");
  });

  it("passes embed guard props to content", () => {
    isMobileMock.mockReturnValue(false);
    const guardProps = {
      embedPath: ["parent-drop"],
      quotePath: ["w1:1"],
      embedDepth: 2,
      maxEmbedDepth: 4,
    };

    renderWithEditingDropProvider(
      <WaveDrop
        drop={drop}
        previousDrop={null}
        nextDrop={null}
        showWaveInfo={false}
        activeDrop={null}
        showReplyAndQuote={false}
        location={0 as any}
        dropViewDropId={null}
        onReply={jest.fn()}
        onReplyClick={jest.fn()}
        onQuoteClick={jest.fn()}
        {...guardProps}
      />
    );

    expect(mockWaveDropContent).toHaveBeenLastCalledWith(
      expect.objectContaining(guardProps)
    );
  });
});
