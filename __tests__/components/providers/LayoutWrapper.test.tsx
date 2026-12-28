import { fireEvent, render, screen } from "@testing-library/react";
import { useEffect } from "react";
import LayoutWrapper from "@/components/providers/LayoutWrapper";
import useDeviceInfo from "@/hooks/useDeviceInfo";
import useIsMobileScreen from "@/hooks/isMobileScreen";

let mockPathname = "/";
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

jest.mock("@/components/layout/WebLayout", () => ({
  __esModule: true,
  default: ({
    children,
    isSmall,
  }: {
    children: React.ReactNode;
    isSmall?: boolean;
  }) => (
    <div data-testid={isSmall ? "small-screen-layout" : "web-layout"}>
      {children}
    </div>
  ),
}));

jest.mock("@/components/layout/SmallScreenLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="small-screen-layout">{children}</div>
  ),
}));

jest.mock("@/components/layout/MobileLayout", () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="mobile-layout">{children}</div>
  ),
}));

jest.mock("@/components/footer/FooterWrapper", () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock("@/contexts/RefreshContext", () => ({
  useGlobalRefresh: () => ({ refreshKey: 0 }),
}));

jest.mock("@/utils/monitoring/mobileLaunchTiming", () => ({
  markMobileLaunchStep: jest.fn(),
  scheduleMobileLaunchFlush: jest.fn(),
}));

jest.mock("@/hooks/useDeviceInfo");
jest.mock("@/hooks/isMobileScreen");

const useDeviceInfoMock = useDeviceInfo as jest.Mock;
const useIsMobileScreenMock = useIsMobileScreen as jest.Mock;

function setDeviceInfo({
  isApp = false,
  hasTouchScreen = false,
  isMobileDevice = false,
} = {}) {
  useDeviceInfoMock.mockReturnValue({
    isApp,
    hasTouchScreen,
    isMobileDevice,
    isAppleMobile: false,
  });
}

function setViewportWidth(width: number) {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: width,
  });
  useIsMobileScreenMock.mockReturnValue(width <= 750);
}

function renderLayout() {
  return render(
    <LayoutWrapper>
      <div data-testid="content" />
    </LayoutWrapper>
  );
}

describe("LayoutWrapper layout selection", () => {
  afterEach(() => {
    mockPathname = "/";
    jest.clearAllMocks();
  });

  it("uses WebLayout on a wide desktop without touch", () => {
    setDeviceInfo();
    setViewportWidth(1440);
    renderLayout();
    expect(screen.getByTestId("web-layout")).toBeInTheDocument();
  });

  it("keeps WebLayout on hybrid touch laptops in narrow windows (Surface regression)", () => {
    // Touch-first detection reports false for hybrids and the UA is not
    // mobile, so even a snapped/narrow window must stay on the web layout.
    setDeviceInfo({ hasTouchScreen: false, isMobileDevice: false });
    setViewportWidth(950);
    renderLayout();
    expect(screen.getByTestId("web-layout")).toBeInTheDocument();
    expect(screen.queryByTestId("small-screen-layout")).not.toBeInTheDocument();
  });

  it("uses small-screen chrome for touch-first devices at narrow widths", () => {
    setDeviceInfo({ hasTouchScreen: true });
    setViewportWidth(390);
    renderLayout();
    expect(screen.getByTestId("small-screen-layout")).toBeInTheDocument();
  });

  it("uses small-screen chrome for touch-first tablets between the small and tablet breakpoints", () => {
    // 900px: wider than the small-screen cutoff (750) but inside the tablet
    // viewport (<1024) — exercises the isTouchTabletViewport OR-branch.
    setDeviceInfo({ hasTouchScreen: true });
    setViewportWidth(900);
    renderLayout();
    expect(screen.getByTestId("small-screen-layout")).toBeInTheDocument();
  });

  it("keeps small-screen chrome for phone user agents even with a mouse attached", () => {
    // A mouse gives the phone a fine pointer, so touch-first detection turns
    // false — the mobile UA must still pin the phone to the small layout.
    setDeviceInfo({ hasTouchScreen: false, isMobileDevice: true });
    setViewportWidth(390);
    renderLayout();
    expect(screen.getByTestId("small-screen-layout")).toBeInTheDocument();
    expect(screen.queryByTestId("web-layout")).not.toBeInTheDocument();
  });

  it("uses WebLayout for mobile user agents on wide viewports", () => {
    setDeviceInfo({ isMobileDevice: true });
    setViewportWidth(1440);
    renderLayout();
    expect(screen.getByTestId("web-layout")).toBeInTheDocument();
  });

  it("preserves page state and active work across touch viewport and capability changes", () => {
    const mounted = jest.fn();
    const cleanup = jest.fn();
    const transfer = new AbortController();
    function Editor() {
      useEffect(() => {
        mounted();
        return () => {
          cleanup();
          transfer.abort();
        };
      }, []);
      return <input aria-label="Pending answer" defaultValue="" />;
    }
    setDeviceInfo({ hasTouchScreen: true });
    setViewportWidth(900);
    const { rerender } = render(
      <LayoutWrapper>
        <Editor />
      </LayoutWrapper>
    );
    const input = screen.getByRole("textbox", { name: "Pending answer" });
    fireEvent.change(input, { target: { value: "Still writing" } });
    for (const [width, hasTouchScreen] of [
      [1100, true],
      [390, true],
      [390, false],
      [900, true],
    ] as const) {
      setViewportWidth(width);
      setDeviceInfo({ hasTouchScreen });
      rerender(
        <LayoutWrapper>
          <Editor />
        </LayoutWrapper>
      );
      expect(screen.getByRole("textbox", { name: "Pending answer" })).toBe(
        input
      );
      expect(input).toHaveValue("Still writing");
      expect(transfer.signal.aborted).toBe(false);
      expect(cleanup).not.toHaveBeenCalled();
    }
    expect(mounted).toHaveBeenCalledTimes(1);
  });

  it("opens Discover only in MobileLayout inside the native app", async () => {
    mockPathname = "/discover";
    setDeviceInfo({ isApp: true, hasTouchScreen: true, isMobileDevice: true });
    setViewportWidth(390);
    const { container } = renderLayout();
    // The native layout loads on demand; the startup placeholder stays up
    // until it arrives, so the web chrome underneath is never revealed.
    expect(
      container.querySelector('[data-native-startup="pending"]')
    ).not.toBeNull();
    // The hidden web tree keeps its hydration shape while waiting. Small-screen
    // chrome would register its header and clear the native one on unmount.
    expect(screen.getByTestId("web-layout")).toBeInTheDocument();
    expect(screen.queryByTestId("small-screen-layout")).not.toBeInTheDocument();
    expect(screen.queryByTestId("content")).not.toBeInTheDocument();
    expect(await screen.findByTestId("mobile-layout")).toContainElement(
      screen.getByTestId("content")
    );
    expect(
      container.querySelector('[data-native-startup="ready"]')
    ).not.toBeNull();
    expect(screen.queryByTestId("small-screen-layout")).not.toBeInTheDocument();
  });
});
