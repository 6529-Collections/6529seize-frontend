import { isDesktopApp } from "@/helpers/desktop-shell";
import { watchHomeIndicators } from "@/components/home/watchHomeIndicators";
import { useNowMintingStatus } from "@/hooks/useNowMintingStatus";
import { HeroHeader } from "@/components/home/hero";
import { LatestDropSection } from "@/components/home/now-minting";
import type { ReactNode } from "react";
import HomePageContent from "@/components/home/HomePageContent";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import { hydrateRoot } from "react-dom/client";
import { act, render, screen, waitFor } from "@testing-library/react";
import { renderToString } from "react-dom/server";

jest.mock("@/helpers/desktop-shell", () => ({
  isDesktopApp: jest.fn(() => false),
}));

jest.mock("@/components/home/watchHomeIndicators", () => ({
  watchHomeIndicators: jest.fn(),
}));

jest.mock("@/hooks/useNowMintingStatus", () => ({
  useNowMintingStatus: jest.fn(() => ({
    nft: undefined,
    isStatusLoading: false,
  })),
}));

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));

jest.mock("@/components/home/useHomepageTracking", () => ({
  useHomepageTracking: () => ({
    rootRef: { current: null },
    onClickCapture: jest.fn(),
  }),
}));

jest.mock("@/components/home/hero", () => ({
  HeroHeader: jest.fn(({ children }: { children: ReactNode }) => (
    <div>Hero{children}</div>
  )),
}));

jest.mock("@/components/home/newcomer/HomeNewcomerIntro", () => ({
  __esModule: true,
  default: () => <div>Newcomer intro</div>,
}));

jest.mock("@/components/home/now-minting", () => ({
  LatestDropSection: jest.fn(() => <div>Latest drop</div>),
}));

jest.mock("@/components/home/HomePageTextSection", () => ({
  __esModule: true,
  default: () => <div>Home page text</div>,
}));

jest.mock("@/components/home/next-mint-leading/NextMintLeadingSection", () => ({
  NextMintLeadingSection: () => <div>Next mint</div>,
}));

jest.mock("@/components/home/newcomer/HomeHowToStart", () => ({
  __esModule: true,
  default: () => <div>How to start</div>,
}));

const mockExploreWavesSection = jest.fn(() => <div>Explore waves</div>);

jest.mock("@/components/home/explore-waves/ExploreWavesSection", () => ({
  ExploreWavesSection: () => mockExploreWavesSection(),
}));

const useSeizeConnectContextMock = jest.mocked(useSeizeConnectContext);

describe("HomePageContent", () => {
  it.each([
    ["while authentication initializes", "initializing", false, "pending"],
    ["while a wallet connects", "connecting", false, "pending"],
    ["for an authenticated member", "connected", true, null],
    ["for a logged-out visitor", "disconnected", false, "ready"],
    ["after a connection error", "error", false, "ready"],
  ] as const)(
    "sets the newcomer actions and steps %s",
    async (_description, connectionState, hasValidWalletAuth, expected) => {
      useSeizeConnectContextMock.mockReturnValue({
        connectionState,
        hasValidWalletAuth,
      } as ReturnType<typeof useSeizeConnectContext>);

      render(<HomePageContent initialDrop={null} />);

      for (const text of ["Newcomer intro", "How to start"]) {
        const content = screen.queryByText(text);
        if (expected === null) {
          expect(content).not.toBeInTheDocument();
        } else {
          // memberStartup hides "pending" content from stored sessions.
          expect(content?.parentElement).toHaveAttribute(
            "data-newcomer-content",
            expected
          );
        }
      }
      // Latest drop follows the hero directly for visitors and members alike.
      expect(screen.getByText("Latest drop").previousElementSibling).toBe(
        screen.getByText("Hero")
      );
      expect(await screen.findByText("Explore waves")).toBeInTheDocument();
      expect(screen.queryByText("Boosted drops")).not.toBeInTheDocument();
      expect(screen.getByText("Latest drop")).toBeInTheDocument();
    }
  );
});

it("fetches mint status once for Latest Drop without coupling the static hero", async () => {
  jest.clearAllMocks();
  useSeizeConnectContextMock.mockReturnValue({
    connectionState: "disconnected",
    hasValidWalletAuth: false,
  } as ReturnType<typeof useSeizeConnectContext>);
  render(<HomePageContent initialDrop={null} />);
  await screen.findByText("Explore waves");
  expect(useNowMintingStatus).toHaveBeenCalledTimes(1);
  const status = jest.mocked(useNowMintingStatus).mock.results[0]?.value;
  expect(jest.mocked(HeroHeader).mock.calls[0]?.[0]).not.toHaveProperty(
    "mintStatus"
  );
  expect(jest.mocked(LatestDropSection).mock.calls[0]?.[0].mintStatus).toBe(
    status
  );
});

it("keeps the rest of Home visible if Explore waves throws", async () => {
  useSeizeConnectContextMock.mockReturnValue({
    connectionState: "disconnected",
    hasValidWalletAuth: false,
  } as ReturnType<typeof useSeizeConnectContext>);
  const error = new Error("Explore waves failed");
  const onCaughtError = jest.fn();

  await mockExploreWavesSection.withImplementation(
    () => {
      throw error;
    },
    async () => {
      render(<HomePageContent initialDrop={null} />, { onCaughtError });

      await waitFor(() =>
        expect(onCaughtError).toHaveBeenCalledWith(error, expect.anything())
      );
      expect(screen.getByText("Hero")).toBeInTheDocument();
      expect(screen.getByText("Latest drop")).toBeInTheDocument();
      expect(screen.getByText("How to start")).toBeInTheDocument();
      expect(screen.queryByText("Explore waves")).not.toBeInTheDocument();
    }
  );
});

it.each([true, false])(
  "owns the Home indicator watcher only in Desktop (desktop=%s)",
  (desktop) => {
    const stop = jest.fn();
    const watch = jest.mocked(watchHomeIndicators);
    watch.mockClear();
    watch.mockReturnValue(stop);
    jest.mocked(isDesktopApp).mockReturnValue(desktop);
    useSeizeConnectContextMock.mockReturnValue({
      connectionState: "disconnected",
      hasValidWalletAuth: false,
    } as ReturnType<typeof useSeizeConnectContext>);
    try {
      const { container, unmount } = render(
        <HomePageContent initialDrop={null} />
      );
      expect(watch).toHaveBeenCalledTimes(desktop ? 1 : 0);
      if (desktop) {
        expect(watch).toHaveBeenCalledWith(container.firstElementChild);
      }
      expect(stop).not.toHaveBeenCalled();
      unmount();
      expect(stop).toHaveBeenCalledTimes(desktop ? 1 : 0);
    } finally {
      jest.mocked(isDesktopApp).mockReturnValue(false);
      watch.mockReset();
    }
  }
);

it("puts the newcomer actions and steps in the server HTML", () => {
  useSeizeConnectContextMock.mockReturnValue({
    connectionState: "initializing",
    hasValidWalletAuth: false,
  } as ReturnType<typeof useSeizeConnectContext>);

  const html = renderToString(<HomePageContent initialDrop={null} />);

  expect(html).toContain("Newcomer intro");
  expect(html).toContain("How to start");
});

it("hydrates the original visitor HTML when a saved session is already valid", async () => {
  const setSession = (valid: boolean) =>
    useSeizeConnectContextMock.mockReturnValue({
      connectionState: valid ? "connected" : "initializing",
      hasValidWalletAuth: valid,
    } as ReturnType<typeof useSeizeConnectContext>);
  setSession(false);
  const container = document.createElement("div");
  const element = <HomePageContent initialDrop={null} />;
  container.innerHTML = renderToString(element);
  expect(container.textContent).toContain("Newcomer intro");
  setSession(true);
  const onRecoverableError = jest.fn();
  const root = await act(async () =>
    hydrateRoot(container, element, { onRecoverableError })
  );
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(container.textContent).not.toContain("Newcomer intro");
  expect(container.textContent).not.toContain("How to start");
  await act(async () => root.unmount());
});
