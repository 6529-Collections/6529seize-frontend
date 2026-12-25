import { fireEvent, render, screen } from "@testing-library/react";
import CommunityCurations from "@/components/community-curations/CommunityCurations";
import { PhoneNavigationScreenContext } from "@/contexts/PhoneNavigationScreenContext";
import { ReadonlyURLSearchParams } from "next/navigation";

const mockUseCommunityCurationsDrops = jest.fn();
const mockCommitWaveNavigationContent = jest.fn();
let mockIsApp = false;
let mockRestoreScrollOffset = () => true;
const mockGetPosition = jest.fn(() => 240);
jest.mock("@/contexts/ScrollPositionContext", () => ({
  useScrollPositionContext: () => ({ getPosition: mockGetPosition }),
}));

jest.mock("@/helpers/waves/wave-navigation-transition", () => ({
  commitWaveNavigationContent: (...args: unknown[]) =>
    mockCommitWaveNavigationContent(...args),
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: mockIsApp }),
}));

jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ waveViewStyle: { height: "600px" } }),
}));

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));

jest.mock("@/hooks/useCommunityCurationsDrops", () => ({
  useCommunityCurationsDrops: () => mockUseCommunityCurationsDrops(),
}));

jest.mock("@/components/token-list/hooks/usePersistentScrollOffset", () => ({
  usePersistentScrollOffset: () => 240,
}));

jest.mock("@/components/community-curations/CommunityCurationsMasonry", () => ({
  __esModule: true,
  default: ({
    restoreScrollOffset,
  }: {
    restoreScrollOffset: () => boolean;
  }) => {
    mockRestoreScrollOffset = restoreScrollOffset;
    return <div data-testid="profile-feed-masonry" />;
  },
}));

const loadingState = {
  allDrops: [],
  drops: [],
  fetchNextPage: jest.fn(),
  hasNextPage: false,
  isError: false,
  isFetching: false,
  isFetchingNextPage: false,
  isLoading: true,
  refetch: jest.fn(),
};

describe("CommunityCurations", () => {
  const scrollTo = jest.fn();

  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, "scrollTo", {
      configurable: true,
      value: scrollTo,
    });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockIsApp = false;
    mockGetPosition.mockReturnValue(240);
    mockUseCommunityCurationsDrops.mockReturnValue(loadingState);
  });

  it("offers discovery from the feed header even while loading", () => {
    render(<CommunityCurations />);
    expect(
      screen.getByRole("link", { name: "Discover Waves" })
    ).toHaveAttribute("href", "/discover");
  });

  it("announces loading and empty results in the same status", () => {
    const { rerender } = render(<CommunityCurations />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading…");
    expect(status).toHaveAttribute("aria-atomic", "true");

    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      isLoading: false,
    });
    rerender(<CommunityCurations />);
    expect(status).toHaveTextContent("No profile posts yet");
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
  });

  it("retries the failed feed without losing focus or announcing every post", () => {
    const error = { ...loadingState, isLoading: false, isError: true };
    mockUseCommunityCurationsDrops.mockReturnValue(error);
    const { rerender } = render(<CommunityCurations />);
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Couldn’t load profile posts");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(status).not.toContainElement(retry);
    retry.focus();
    fireEvent.click(retry);
    expect(loadingState.refetch).toHaveBeenCalledTimes(1);
    expect(loadingState.refetch).toHaveBeenCalledWith({ cancelRefetch: false });

    mockUseCommunityCurationsDrops.mockReturnValue(loadingState);
    rerender(<CommunityCurations />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
    expect(status).toHaveTextContent("Loading…");
    expect(retry).not.toBeInTheDocument();

    const drop = { stableKey: "drop-1" };
    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      allDrops: [drop],
      drops: [drop],
      isLoading: false,
    });
    rerender(<CommunityCurations />);
    expect(status).toBeEmptyDOMElement();
    expect(screen.getByTestId("profile-feed-masonry")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();
  });

  it("announces a retry and a repeated failure with cached posts", () => {
    const drops = [{ stableKey: "cached-drop" }];
    const error = {
      ...loadingState,
      allDrops: drops,
      drops,
      isLoading: false,
      isError: true,
    };
    mockUseCommunityCurationsDrops.mockReturnValue(error);
    const { rerender } = render(<CommunityCurations />);
    const status = screen.getByRole("status");
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(status).toHaveTextContent("Couldn’t load profile posts");
    retry.focus();
    fireEvent.click(retry);

    mockUseCommunityCurationsDrops.mockReturnValue({
      ...error,
      isFetching: true,
    });
    rerender(<CommunityCurations />);
    expect(status).toHaveTextContent(/^Loading…$/);
    expect(retry).toBeDisabled();
    expect(screen.getByRole("heading", { level: 1 })).toHaveFocus();

    mockUseCommunityCurationsDrops.mockReturnValue(error);
    rerender(<CommunityCurations />);
    expect(screen.getByRole("status")).toBe(status);
    expect(status).toHaveTextContent("Couldn’t load profile posts");
    expect(status).not.toHaveTextContent("Loading…");
    expect(retry).toBeEnabled();
    expect(loadingState.refetch).toHaveBeenCalledTimes(1);
  });

  it("does not interrupt a refetch in progress", () => {
    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      isLoading: false,
      isError: true,
      isFetching: true,
    });
    render(<CommunityCurations />);
    const retry = screen.getByRole("button", { name: "Retry" });
    expect(retry).toBeDisabled();
    fireEvent.click(retry);
    expect(loadingState.refetch).not.toHaveBeenCalled();
  });

  it("restores the saved offset after asynchronous feed content renders", () => {
    const { rerender } = render(<CommunityCurations />);

    expect(scrollTo).not.toHaveBeenCalled();

    const drop = { stableKey: "drop-1" };
    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      allDrops: [drop],
      drops: [drop],
      isLoading: false,
    });
    rerender(<CommunityCurations />);

    expect(screen.getByTestId("profile-feed-masonry")).toBeInTheDocument();
    expect(scrollTo).toHaveBeenCalledWith({ top: 240 });
  });

  it("keeps a native feed return destination on Discover Waves", () => {
    mockIsApp = true;
    render(<CommunityCurations />);
    const href = screen
      .getByRole("link", { name: "Discover Waves" })
      .getAttribute("href");
    const destination = new URL(href!, "http://localhost");
    expect(destination.pathname).toBe("/discover");
    expect(destination.searchParams.get("returnTo")).toBe(
      "/waves?view=profile-feed"
    );
  });

  it("retries a clamped saved offset as later Feed rows grow, then stops", () => {
    let availableTop = 100;
    scrollTo.mockImplementation(function (
      this: HTMLElement,
      { top }: ScrollToOptions
    ) {
      this.scrollTop = Math.min(top ?? 0, availableTop);
    });
    const drop = { stableKey: "drop-1" };
    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      allDrops: [drop],
      drops: [drop],
      isLoading: false,
    });
    const { container } = render(<CommunityCurations />);
    expect(mockRestoreScrollOffset()).toBe(false);
    availableTop = 500;
    expect(mockRestoreScrollOffset()).toBe(true);
    const scroll = container.querySelector("section")!;
    expect(scroll.scrollTop).toBe(240);
    scroll.scrollTop = 200;
    expect(mockRestoreScrollOffset()).toBe(true);
    expect(scroll.scrollTop).toBe(200);
    scrollTo.mockReset();
  });

  it.each(["pointerDown", "wheel", "keyDown"] as const)(
    "gives a pending Feed restore to the reader on %s",
    (input) => {
      const drop = { stableKey: "drop-1" };
      mockUseCommunityCurationsDrops.mockReturnValue({
        ...loadingState,
        allDrops: [drop],
        drops: [drop],
        isLoading: false,
      });
      const { container } = render(<CommunityCurations />);
      const scroll = container.querySelector("section")!;
      expect(mockRestoreScrollOffset()).toBe(false);
      fireEvent[input](scroll);
      scrollTo.mockClear();
      expect(mockRestoreScrollOffset()).toBe(true);
      expect(scrollTo).not.toHaveBeenCalled();
    }
  );

  it("releases a pagination-only Feed without waiting for absent cards", () => {
    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      isLoading: false,
      hasNextPage: true,
      isFetchingNextPage: true,
    });
    render(<CommunityCurations />);
    expect(screen.getByTestId("profile-feed-masonry")).toBeInTheDocument();
    expect(mockCommitWaveNavigationContent).toHaveBeenCalledWith("feed");
  });

  it("applies a fresh Feed entry reset to the same retained scrollport", () => {
    const screen = {
      pathname: "/waves",
      searchParams: new ReadonlyURLSearchParams("view=profile-feed"),
    };
    const view = (active: boolean) => (
      <PhoneNavigationScreenContext.Provider value={{ ...screen, active }}>
        <CommunityCurations />
      </PhoneNavigationScreenContext.Provider>
    );
    const { container, rerender } = render(view(true));
    const feed = container.querySelector("section");
    rerender(view(false));
    scrollTo.mockClear();
    mockGetPosition.mockReturnValue(0);
    rerender(view(true));
    expect(container.querySelector("section")).toBe(feed);
    expect(scrollTo).toHaveBeenCalledWith({ top: 0 });
    const drop = { stableKey: "drop-after-fresh-entry" };
    mockUseCommunityCurationsDrops.mockReturnValue({
      ...loadingState,
      allDrops: [drop],
      drops: [drop],
      isLoading: false,
    });
    scrollTo.mockClear();
    rerender(view(true));
    expect(mockRestoreScrollOffset()).toBe(true);
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
