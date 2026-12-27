import WavesLayout from "@/components/waves/layout/WavesLayout";
import { render, screen } from "@testing-library/react";
import React from "react";

let mockPathname = "/waves";
let mockSearchParams = new URLSearchParams();
let mockDesktopLoading = false;
jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => mockSearchParams,
}));

const mockUseAuthenticatedContent = jest.fn();
const mockUseDeviceInfo = jest.fn();
const mockMarkMobileLaunchStep = jest.fn();
const mockScheduleMobileLaunchFlush = jest.fn();

jest.mock("@/utils/monitoring/mobileLaunchTiming", () => ({
  markMobileLaunchStep: (...args: unknown[]) =>
    mockMarkMobileLaunchStep(...args),
  scheduleMobileLaunchFlush: (...args: unknown[]) =>
    mockScheduleMobileLaunchFlush(...args),
}));

jest.mock(
  "next/dynamic",
  () =>
    (
      loader: () => Promise<unknown>,
      options: { loading: () => React.ReactNode }
    ) => {
      const loaderSource = loader.toString();

      if (loaderSource.includes("WavesDesktop")) {
        return (props: { readonly children: React.ReactNode }) =>
          mockDesktopLoading
            ? options.loading()
            : React.createElement(
                require("@/components/waves/WavesDesktop").default,
                props
              );
      }

      throw new Error(
        `Unexpected dynamic import in WavesLayout test: ${loaderSource}`
      );
    }
);

jest.mock("../../../hooks/useAuthenticatedContent", () => ({
  useAuthenticatedContent: () => mockUseAuthenticatedContent(),
}));

jest.mock("../../../hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => mockUseDeviceInfo(),
}));

jest.mock("@/components/waves/WavesDesktop", () => ({
  __esModule: true,
  default: ({
    children,
    showLeftSidebar = true,
  }: {
    readonly children: React.ReactNode;
    readonly showLeftSidebar?: boolean;
  }) => (
    <div
      data-testid="waves-desktop"
      data-show-left-sidebar={String(showLeftSidebar)}
    >
      {children}
    </div>
  ),
}));

jest.mock("@/components/waves/WavesMobile", () => ({
  __esModule: true,
  default: ({ children }: { readonly children: React.ReactNode }) => (
    <div data-testid="waves-mobile">{children}</div>
  ),
}));

jest.mock("@/components/common/ConnectWallet", () => ({
  __esModule: true,
  default: () => <div data-testid="connect-wallet">Connect Wallet</div>,
}));

describe("WavesLayout", () => {
  beforeEach(() => {
    mockPathname = "/waves";
    mockSearchParams = new URLSearchParams();
    mockDesktopLoading = false;
    mockMarkMobileLaunchStep.mockClear();
    mockScheduleMobileLaunchFlush.mockClear();
    mockUseAuthenticatedContent.mockReturnValue({
      contentState: "not-authenticated",
    });
    mockUseDeviceInfo.mockReturnValue({ isApp: false, isMobileDevice: false });
  });

  it("renders WavesDesktop and children for logged-out web users", () => {
    render(
      <WavesLayout>
        <div data-testid="wave-content">Real wave content</div>
      </WavesLayout>
    );

    expect(screen.getByTestId("wave-content")).toBeInTheDocument();
    expect(screen.getByTestId("waves-desktop")).toHaveAttribute(
      "data-show-left-sidebar",
      "true"
    );
    expect(screen.queryByTestId("waves-mobile")).not.toBeInTheDocument();
    expect(mockMarkMobileLaunchStep).toHaveBeenCalledWith(
      "route_first_useful_content"
    );
    expect(mockScheduleMobileLaunchFlush).toHaveBeenCalledWith(
      "waves_content_visible",
      250
    );
  });

  it("tracks the visible bottom only in desktop wave threads", () => {
    const original = Object.getOwnPropertyDescriptor(window, "visualViewport");
    const viewport = Object.assign(new EventTarget(), {
      height: 600,
      offsetTop: 0,
    });
    Object.defineProperty(window, "visualViewport", {
      configurable: true,
      value: viewport,
    });
    try {
      const desktop = {
        isApp: false,
        isMobileDevice: false,
        isAppleMobile: false,
        hasTouchScreen: false,
      };
      mockUseDeviceInfo.mockReturnValue(desktop);
      const { container, rerender } = render(<WavesLayout>Chat</WavesLayout>);
      const shell = container.firstElementChild as HTMLElement;
      const height = () =>
        shell.style.getPropertyValue("--layout-viewport-height");
      expect(height()).toBe("");
      mockPathname = "/waves/wave-1";
      rerender(<WavesLayout>Chat</WavesLayout>);
      expect(height()).toBe("min(100svh, 600px)");
      viewport.offsetTop = 40;
      viewport.dispatchEvent(new Event("scroll"));
      expect(height()).toBe("min(100svh, 640px)");
      viewport.height = 550;
      viewport.dispatchEvent(new Event("resize"));
      expect(height()).toBe("min(100svh, 590px)");

      for (const device of [
        { isMobileDevice: true },
        { isApp: true },
        { hasTouchScreen: true },
        { isAppleMobile: true },
      ]) {
        mockUseDeviceInfo.mockReturnValue({ ...desktop, ...device });
        rerender(<WavesLayout>Chat</WavesLayout>);
        // A leaked desktop listener would write a new height after this resize.
        viewport.height += 10;
        viewport.dispatchEvent(new Event("resize"));
        expect(height()).toBe("");
      }
      mockUseDeviceInfo.mockReturnValue(desktop);
      rerender(<WavesLayout>Chat</WavesLayout>);
      expect(height()).toBe("min(100svh, 630px)");
      mockPathname = "/waves";
      rerender(<WavesLayout>Chat</WavesLayout>);
      viewport.offsetTop = 0;
      viewport.dispatchEvent(new Event("scroll"));
      expect(height()).toBe("");
    } finally {
      if (original) Object.defineProperty(window, "visualViewport", original);
      else Reflect.deleteProperty(window, "visualViewport");
    }
  });

  it("keeps the detail loader visible while the desktop shell module loads", () => {
    mockPathname = "/waves/wave-1";
    mockSearchParams = new URLSearchParams("drop=drop-1");
    mockDesktopLoading = true;
    render(<WavesLayout>Wave content</WavesLayout>);
    expect(
      screen.getByRole("status", { name: "Loading…" })
    ).toBeInTheDocument();
    expect(screen.queryByText("Wave content")).not.toBeInTheDocument();
    expect(
      screen.queryByTestId("stream-route-loading-shell")
    ).not.toBeInTheDocument();
  });

  it("retains the wave shell loader for ordinary navigation while its module loads", () => {
    mockDesktopLoading = true;
    render(<WavesLayout>Wave content</WavesLayout>);
    expect(
      screen.getByTestId("stream-route-loading-shell")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("single-drop-loading")).not.toBeInTheDocument();
  });

  it("renders WavesMobile and children for logged-out app users", () => {
    mockUseDeviceInfo.mockReturnValue({ isApp: true, isMobileDevice: true });

    render(
      <WavesLayout>
        <div data-testid="wave-content">Real wave content</div>
      </WavesLayout>
    );

    expect(screen.getByTestId("wave-content")).toBeInTheDocument();
    expect(screen.getByTestId("waves-mobile")).toBeInTheDocument();
    expect(screen.queryByTestId("waves-desktop")).not.toBeInTheDocument();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
  });

  it("shows a loading skeleton while keeping real content hidden during auth loading", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      contentState: "loading",
    });

    render(
      <WavesLayout>
        <div data-testid="wave-content">Real wave content</div>
      </WavesLayout>
    );

    expect(screen.getByTestId("waves-desktop")).toBeInTheDocument();
    expect(
      screen.getByRole("status", { name: "Loading waves" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("wave-content")).not.toBeInTheDocument();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
  });

  it("preserves route-owned server content through auth restoration instead of flashing discovery cards", () => {
    mockPathname = "/waves/wave-1";
    mockUseAuthenticatedContent.mockReturnValue({ contentState: "loading" });
    render(
      <WavesLayout>
        <div data-testid="server-wave-feed">Public wave posts</div>
      </WavesLayout>
    );
    expect(screen.getByTestId("server-wave-feed")).toBeInTheDocument();
    expect(
      screen.queryByRole("status", { name: "Loading waves" })
    ).not.toBeInTheDocument();
  });

  it("renders Waves content while layout measurement is settling", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      contentState: "measuring",
    });

    render(
      <WavesLayout>
        <div data-testid="wave-content">Real wave content</div>
      </WavesLayout>
    );

    expect(screen.getByTestId("waves-desktop")).toBeInTheDocument();
    expect(screen.getByTestId("wave-content")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
  });

  it("renders Waves content read-only when profile setup is needed", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      contentState: "needs-profile",
    });
    mockUseDeviceInfo.mockReturnValue({ isApp: true, isMobileDevice: true });

    render(
      <WavesLayout>
        <div data-testid="wave-content">Real wave content</div>
      </WavesLayout>
    );

    expect(screen.getByTestId("wave-content")).toBeInTheDocument();
    expect(screen.queryByTestId("waves-desktop")).not.toBeInTheDocument();
    expect(screen.getByTestId("waves-mobile")).toBeInTheDocument();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
  });

  it("shows unavailable message instead of Waves content when content is not available", () => {
    mockUseAuthenticatedContent.mockReturnValue({
      contentState: "not-available",
    });
    mockUseDeviceInfo.mockReturnValue({ isApp: true, isMobileDevice: true });

    render(
      <WavesLayout>
        <div data-testid="wave-content">Real wave content</div>
      </WavesLayout>
    );

    expect(
      screen.getByText("This content is not available.")
    ).toBeInTheDocument();
    expect(screen.queryByTestId("wave-content")).not.toBeInTheDocument();
    expect(screen.queryByTestId("waves-desktop")).not.toBeInTheDocument();
    expect(screen.queryByTestId("waves-mobile")).not.toBeInTheDocument();
    expect(screen.queryByTestId("connect-wallet")).not.toBeInTheDocument();
  });
});
