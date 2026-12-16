import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { SeizeConnectContext } from "@/components/auth/seizeConnectContextValue";
import type { SeizeConnectContextType } from "@/components/auth/seizeConnectTypes";
import MyStreamWaveTabsHeader from "@/components/brain/my-stream/tabs/MyStreamWaveTabsHeader";
import { MyStreamWaveTab } from "@/types/waves.types";
import type { ReactNode } from "react";

let mockIsRightSidebarOpen = false;
const mockToggleRightSidebar = jest.fn();
let mockConnectedProfile: { handle: string; id?: string } | null = {
  handle: "alice",
};
let mockActiveProfileProxy: { created_by: { handle: string } } | null = null;
let mockPathname = "/waves/wave-1";
let mockAddress = "0x" + "A".repeat(40);
let mockDirect = true;
let mockAuthenticated = true;
let mockShowJoinCta = false;
let mockHeaderWidth = 1040;
const mockHeaderRef = jest.fn();

jest.mock("react-use", () => ({
  ...jest.requireActual("react-use"),
  useMeasure: () => [mockHeaderRef, { width: mockHeaderWidth }],
}));

const mockOpenWaveSearch = jest.fn();
const mockOpenWaveInformation = jest.fn();
jest.mock("@/contexts/WaveInformationContext", () => ({
  useWaveInformation: () => ({ open: mockOpenWaveInformation }),
}));
jest.mock("@/components/brain/my-stream/tabs/MyStreamWaveSearch", () => ({
  useOpenMyStreamWaveSearch: () => ({
    open: mockOpenWaveSearch,
    trigger: { current: null },
  }),
}));

jest.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
  useSearchParams: () => ({
    toString: () => "divider=1",
  }),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: mockConnectedProfile,
    isDirectProfileSession: mockDirect,
    isAuthenticated: mockAuthenticated,
    fetchingProfile: false,
    activeProfileProxy: mockActiveProfileProxy,
  }),
}));

jest.mock("@/contexts/wave/WaveChatScrollContext", () => ({
  useWaveChatScrollOptional: () => null,
}));

jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({ isApp: false }),
}));

jest.mock("@/hooks/useSidebarState", () => ({
  useSidebarState: () => ({
    isRightSidebarOpen: mockIsRightSidebarOpen,
    toggleRightSidebar: mockToggleRightSidebar,
  }),
}));

jest.mock("@/hooks/waves/useWaveShareCopyAction", () => ({
  useWaveShareCopyAction: () => ({
    mode: "copy",
    label: "Copy wave link",
    feedbackState: "idle",
    onClick: jest.fn(),
  }),
}));

jest.mock("@/components/waves/WavePicture", () => () => (
  <span data-testid="wave-picture" />
));

jest.mock(
  "@/components/waves/drops/search/WaveDropsSearchModal",
  () =>
    ({ isOpen, onSearchAll }: { isOpen: boolean; onSearchAll?: () => void }) =>
      isOpen ? (
        <div data-testid="wave-drops-search-modal">
          <button type="button" onClick={onSearchAll}>
            Search all 6529
          </button>
        </div>
      ) : null
);

jest.mock("@/components/header/header-search/HeaderSearchModal", () => () => (
  <div data-testid="header-search-modal" />
));

jest.mock("@/components/waves/header/WaveDescriptionPopover", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => (
    <span data-testid="wave-description-preview">{children}</span>
  ),
}));

jest.mock("@/components/waves/WaveTrustSignals", () => ({
  WaveTrustSignals: () => <span data-testid="wave-score">Score 71</span>,
}));

jest.mock("@/components/brain/my-stream/MyStreamActionTooltip", () => () => (
  <div data-testid="my-stream-action-tooltip" />
));

jest.mock("@/components/waves/header/rep/WaveRepButton", () => () => (
  <button type="button">Add REP</button>
));

jest.mock("@/components/waves/header/WaveJoinCta", () => ({
  __esModule: true,
  default: ({
    wave,
    tooltipId,
  }: {
    readonly wave: { readonly name: string };
    readonly tooltipId: string;
  }) =>
    mockShowJoinCta ? (
      <button
        type="button"
        aria-label={`Join ${wave.name}`}
        data-tooltip-id={tooltipId}
      >
        Join
      </button>
    ) : null,
}));

const wave = {
  id: "wave-1",
  name: "Follow The Repo",
  description: "Follow the merged PRs",
  picture: null,
  author: { handle: "repo-author" },
  contributors_overview: [],
  chat: { scope: { group: { is_direct_message: false } } },
  wave_score: { visibility_score: 71 },
  wave_rep: { total_rep: 10, authenticated_user_contribution: null },
} as any;

describe("MyStreamWaveTabsHeader", () => {
  beforeEach(() => {
    mockIsRightSidebarOpen = false;
    mockToggleRightSidebar.mockClear();
    mockOpenWaveSearch.mockClear();
    mockOpenWaveInformation.mockClear();
    mockConnectedProfile = { handle: "alice" };
    mockActiveProfileProxy = null;
    mockShowJoinCta = false;
    mockHeaderWidth = 1040;
  });

  it("opens search through the stable tabs owner", () => {
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Search messages in this wave" })
    );
    expect(mockOpenWaveSearch).toHaveBeenCalledTimes(1);
  });

  it("keeps the score in the identity and REP beside the header icon buttons", () => {
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );

    expect(screen.getByTestId("wave-score")).toBeInTheDocument();
    const repButton = screen.getByRole("button", { name: "Add REP" });
    const searchButton = screen.getByRole("button", {
      name: "Search messages in this wave",
    });
    expect(repButton.parentElement).toBe(searchButton.parentElement);
    expect(repButton.nextElementSibling).toBe(searchButton);
    expect(screen.queryByRole("button", { name: "Copy wave link" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Show right sidebar" }).textContent
    ).toBe("");
  });

  it("keeps score and actions reachable when the center panel is narrow", () => {
    mockHeaderWidth = 600;
    mockShowJoinCta = true;
    const renderActions = jest.fn(() => null);
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
        renderTrailingActions={renderActions}
      />
    );

    expect(renderActions).toHaveBeenCalledWith(
      expect.objectContaining({ isCompact: false, isCondensed: true })
    );
    expect(screen.getByTestId("wave-score")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "About Follow The Repo" })
    ).toHaveTextContent(wave.name);
    expect(
      screen.getByRole("button", { name: "Join Follow The Repo" })
    ).toBeInTheDocument();
    expect(screen.queryByTestId("wave-description-preview")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Time display: local time" })
    ).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "More wave actions" }));
    expect(screen.getByRole("radio", { name: /^Local time/ })).toBeChecked();
    expect(screen.getByRole("radio", { name: /^UTC/ })).toBeInTheDocument();
  });

  it("places submission and supplemental actions after REP", () => {
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
        renderLeadingActions={() => (
          <button type="button" aria-label="Submit drop">
            Drop
          </button>
        )}
        renderTrailingActions={() => (
          <button type="button" aria-label="Switch to gallery view">
            Gallery
          </button>
        )}
      />
    );

    const dropButton = screen.getByRole("button", { name: "Submit drop" });
    const repButton = screen.getByRole("button", { name: "Add REP" });
    const galleryButton = screen.getByRole("button", {
      name: "Switch to gallery view",
    });

    expect(repButton.parentElement?.firstElementChild).toBe(repButton);
    expect(repButton.nextElementSibling).toBe(dropButton);
    expect(dropButton.nextElementSibling).toBe(galleryButton);
  });

  it("leads the header actions with Join for a wave the viewer has not joined", () => {
    mockShowJoinCta = true;
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
        renderLeadingActions={() => (
          <button type="button" aria-label="Submit drop">
            Drop
          </button>
        )}
      />
    );

    const joinButton = screen.getByRole("button", {
      name: "Join Follow The Repo",
    });
    expect(joinButton.parentElement?.firstElementChild).toBe(joinButton);
    const repButton = screen.getByRole("button", { name: "Add REP" });
    expect(joinButton.nextElementSibling).toBe(repButton);
    expect(repButton.nextElementSibling).toBe(
      screen.getByRole("button", { name: "Submit drop" })
    );
    expect(joinButton).toHaveAttribute("data-tooltip-id", "header-actions");
  });

  it("keeps Join reachable and opens phone search and details from More", async () => {
    mockShowJoinCta = true;
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact
        showBackButton
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );

    const joinButton = screen.getByRole("button", {
      name: "Join Follow The Repo",
    });
    expect(joinButton.parentElement).toBe(
      screen.getByRole("button", { name: "More wave actions" }).parentElement
    );
    fireEvent.click(
      screen.getByRole("button", { name: "About Follow The Repo" })
    );
    expect(mockOpenWaveInformation).toHaveBeenCalledWith(wave.id);
    fireEvent.click(screen.getByRole("button", { name: "More wave actions" }));
    const sheet = within(
      screen.getByRole("dialog", { name: "More wave actions" })
    );
    expect(
      sheet.getByRole("button", { name: "Wave details" })
    ).toBeInTheDocument();
    fireEvent.click(sheet.getByRole("button", { name: "Search messages" }));
    await waitFor(() => expect(mockOpenWaveSearch).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "More wave actions" }));
    fireEvent.click(screen.getByRole("button", { name: "Wave details" }));
    await waitFor(() =>
      expect(mockOpenWaveInformation).toHaveBeenCalledTimes(2)
    );
    expect(mockOpenWaveInformation).toHaveBeenLastCalledWith(wave.id);
  });

  it.each(["logged out", "author", "proxy", "DM"])(
    "hides header REP for a %s session or wave",
    (state) => {
      if (state === "logged out") mockConnectedProfile = null;
      if (state === "author") mockConnectedProfile = { handle: "REPO-AUTHOR" };
      if (state === "proxy") {
        mockActiveProfileProxy = { created_by: { handle: "alice" } };
      }
      render(
        <MyStreamWaveTabsHeader
          wave={{
            ...wave,
            chat: { scope: { group: { is_direct_message: state === "DM" } } },
          }}
          activeContentTab={MyStreamWaveTab.CHAT}
          isCompact={false}
          showBackButton={false}
          headerActionsTooltipId="header-actions"
          headerClassName="tw-flex"
          actionsClassName="tw-flex"
        />
      );
      expect(screen.queryByRole("button", { name: "Add REP" })).toBeNull();
    }
  );

  it("shows a linked parent wave above a subwave title", () => {
    render(
      <MyStreamWaveTabsHeader
        wave={{
          ...wave,
          id: "child-wave",
          name: "CI-PRODUCTION",
          parent_wave: {
            id: "parent-wave",
            name: "Follow The Repo",
          },
        }}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );

    expect(
      screen.getByRole("navigation", { name: "Wave hierarchy" })
    ).toHaveTextContent(/Subwave of\s*Follow The Repo/);
    const parentLink = screen.getByRole("link", {
      name: "Subwave of Follow The Repo",
    });
    expect(parentLink).toHaveAttribute(
      "title",
      "Open parent wave: Follow The Repo"
    );
    expect(parentLink).toHaveAttribute("href", "/waves/parent-wave");
  });

  it("keeps the score visible in the compact mobile header without adding REP", () => {
    render(
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={true}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );

    expect(screen.getByTestId("wave-score")).toBeInTheDocument();
    expect(screen.queryByText("Add REP")).toBeNull();
  });

  it("exposes the right-sidebar toggle state and controlled panel", () => {
    const header = () => (
      <MyStreamWaveTabsHeader
        wave={wave}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );
    const { rerender } = render(header());

    const closedToggle = screen.getByRole("button", {
      name: "Show right sidebar",
    });
    expect(closedToggle).toHaveAttribute("aria-expanded", "false");
    expect(closedToggle).toHaveAttribute("aria-pressed", "false");
    expect(closedToggle).not.toHaveAttribute("aria-controls");
    fireEvent.click(closedToggle);
    expect(mockToggleRightSidebar).toHaveBeenCalledTimes(1);

    mockIsRightSidebarOpen = true;
    rerender(header());

    const openToggle = screen.getByRole("button", {
      name: "Hide right sidebar",
    });
    expect(openToggle).toHaveAttribute("aria-expanded", "true");
    expect(openToggle).toHaveAttribute("aria-pressed", "true");
    expect(openToggle).toHaveAttribute("aria-controls", "brain-right-sidebar");
  });

  it.each([
    [
      "an image",
      "![Seize](https://d3lqz0a4bldqgf.cloudfront.net/drops/author_x/y/image.png)",
    ],
    [
      "a 6529 drop link",
      "https://test.6529.io/waves/da16201a-f4d0-40cf-b888-9f3a4a86a894?serialNo=1518681",
    ],
  ])(
    "hides the description preview when the pinned drop is only %s",
    (_label, content) => {
      render(
        <MyStreamWaveTabsHeader
          wave={{
            ...wave,
            description_drop: { id: "drop-1", parts: [{ content }] },
          }}
          activeContentTab={MyStreamWaveTab.CHAT}
          isCompact={false}
          showBackButton={false}
          headerActionsTooltipId="header-actions"
          headerClassName="tw-flex"
          actionsClassName="tw-flex"
        />
      );

      expect(screen.queryByTestId("wave-description-preview")).toBeNull();
      expect(screen.queryByText(/https?:/)).toBeNull();
    }
  );

  it("shows the readable text of a pinned drop without its image URL", () => {
    render(
      <MyStreamWaveTabsHeader
        wave={{
          ...wave,
          description_drop: {
            id: "drop-1",
            parts: [
              {
                content:
                  "Validator costs ![Seize](https://d3lqz0a4bldqgf.cloudfront.net/drops/author_x/y/image.png)",
              },
            ],
          },
        }}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    );

    expect(screen.getByTestId("wave-description-preview")).toHaveTextContent(
      /^Validator costs$/
    );
  });
});

describe("Desktop private peer chat", () => {
  const pilotId = "d71772ea-4419-4477-8c64-3a79ebd5fc0a";
  const otherId = "d71772ea-4419-4477-8c64-3a79ebd5fc0b";
  const pilot = jest.fn();
  const actionName = "Open private peer chat (test)";
  const header = (id = pilotId, direct = false) => (
    <SeizeConnectContext.Provider
      value={
        {
          address: mockAddress,
          hasValidWalletAuth: mockAuthenticated,
          isSigningOutAll: false,
        } as SeizeConnectContextType
      }
    >
      <MyStreamWaveTabsHeader
        wave={{
          ...wave,
          id,
          chat: { scope: { group: { is_direct_message: direct } } },
        }}
        activeContentTab={MyStreamWaveTab.CHAT}
        isCompact={false}
        showBackButton={false}
        headerActionsTooltipId="header-actions"
        headerClassName="tw-flex"
        actionsClassName="tw-flex"
      />
    </SeizeConnectContext.Provider>
  );
  const openActions = () =>
    fireEvent.click(screen.getByRole("button", { name: "More wave actions" }));

  beforeEach(() => {
    mockPathname = `/waves/${pilotId}`;
    mockAddress = "0x" + "A".repeat(40);
    mockDirect = true;
    mockAuthenticated = true;
    mockConnectedProfile = { id: "alice", handle: "alice" };
    mockActiveProfileProxy = null;
    pilot.mockReset().mockResolvedValue({ ok: false });
    Object.defineProperty(window, "api", {
      configurable: true,
      value: {
        openExternal: jest.fn(),
        wavePilotWaves: [pilotId],
        wavePilot: pilot,
      },
    });
    Object.defineProperty(window, "nativeAuth", {
      configurable: true,
      value: { sessionLogin: jest.fn() },
    });
  });

  afterEach(() => {
    Reflect.deleteProperty(window, "api");
    Reflect.deleteProperty(window, "nativeAuth");
  });

  it.each([
    "web",
    "proxy",
    "wrong role",
    "signed out",
    "other wave",
    "messages route",
    "invalid wallet",
  ])("does not offer the action for %s", (scenario) => {
    if (scenario === "web") Reflect.deleteProperty(window, "nativeAuth");
    if (scenario === "proxy")
      mockActiveProfileProxy = { created_by: { handle: "bob" } };
    if (scenario === "wrong role") mockDirect = false;
    if (scenario === "signed out") mockAuthenticated = false;
    if (scenario === "invalid wallet") mockAddress = "bad";
    const id = scenario === "other wave" ? otherId : pilotId;
    mockPathname =
      scenario === "messages route" ? `/messages/${id}` : `/waves/${id}`;
    render(header(id));
    openActions();
    expect(screen.queryByText(actionName)).toBeNull();
    expect(pilot).not.toHaveBeenCalled();
  });

  it("never opens a pilot for a direct message", () => {
    render(header(pilotId, true));
    expect(
      screen.queryByRole("button", { name: "More wave actions" })
    ).toBeNull();
    expect(pilot).not.toHaveBeenCalled();
  });

  it("keeps the same session when only wallet address casing changes", async () => {
    const { rerender } = render(header());
    openActions();
    fireEvent.click(screen.getByRole("button", { name: actionName }));
    const dialog = await screen.findByRole("dialog", {
      name: "Private peer chat (test)",
    });
    mockAddress = mockAddress.toLowerCase();
    rerender(header());
    expect(dialog).toBeInTheDocument();
    expect(pilot).toHaveBeenCalledTimes(1);
    expect(pilot).toHaveBeenCalledWith(pilotId, mockAddress, { op: "status" });
  });

  it.each(["wallet", "wave", "profile", "proxy"])(
    "requires fresh consent after a %s change",
    async (change) => {
      const { rerender } = render(header());
      openActions();
      expect(pilot).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: actionName }));
      await waitFor(() =>
        expect(pilot).toHaveBeenCalledWith(pilotId, mockAddress.toLowerCase(), {
          op: "status",
        })
      );
      expect(
        await screen.findByRole("dialog", { name: "Private peer chat (test)" })
      ).toBeInTheDocument();
      const original = mockAddress;
      const originalProfile = mockConnectedProfile;
      if (change === "wallet") mockAddress = "0x" + "1".repeat(40);
      if (change === "profile")
        mockConnectedProfile = { id: "bob", handle: "bob" };
      if (change === "wave") mockPathname = `/waves/${otherId}`;
      if (change === "proxy")
        mockActiveProfileProxy = { created_by: { handle: "bob" } };
      rerender(header());
      expect(screen.queryByText("Private peer chat (test)")).toBeNull();
      mockAddress = original;
      mockConnectedProfile = originalProfile;
      mockPathname = `/waves/${pilotId}`;
      mockActiveProfileProxy = null;
      rerender(header());
      expect(screen.queryByText("Private peer chat (test)")).toBeNull();
      expect(pilot).toHaveBeenCalledTimes(1);
    }
  );
});
