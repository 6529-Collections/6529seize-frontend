import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import React from "react";
import BrainMobileTabs from "@/components/brain/mobile/BrainMobileTabs";
import type { ApiWaveCuration } from "@/generated/models/ApiWaveCuration";

enum BrainView {
  DEFAULT = "DEFAULT",
  ABOUT = "ABOUT",
  LEADERBOARD = "LEADERBOARD",
  SUBMISSIONS = "SUBMISSIONS",
  SALES = "SALES",
  WINNERS = "WINNERS",
  OUTCOME = "OUTCOME",
  MY_VOTES = "MY_VOTES",
  POLLS = "POLLS",
  FAQ = "FAQ",
  WAVES = "WAVES",
  MESSAGES = "MESSAGES",
  NOTIFICATIONS = "NOTIFICATIONS",
  CONFIGURATION = "CONFIGURATION",
}

const push = jest.fn();
const replace = jest.fn();
const consumeSubmissionRulesFocus = jest.fn();
let searchParams = new URLSearchParams();
let mockCurations: ApiWaveCuration[] = [];
let mockPathname = "/brain";

jest.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => searchParams,
  usePathname: () => mockPathname,
}));

jest.mock("react-use", () => ({
  createBreakpoint: () => () => "S",
}));

const registerRef = jest.fn();
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: false }),
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ registerRef }),
  useLayoutViewportLock: jest.fn(),
}));

jest.mock("@/hooks/useWave", () => ({
  useWave: jest.fn(),
}));

jest.mock("@/contexts/HeaderContext", () => ({
  useOptionalHeaderContext: () => ({ consumeSubmissionRulesFocus }),
}));

jest.mock("@/hooks/useUnreadIndicator", () => ({
  useUnreadIndicator: jest.fn(),
}));

jest.mock("@/hooks/useUnreadNotifications", () => ({
  useUnreadNotifications: jest.fn(),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/hooks/waves/useWaveCurationTabs", () => ({
  useWaveCurationTabs: () => ({ data: mockCurations }),
}));

const leaderboardMock = jest.fn();
jest.mock("@/components/brain/my-stream/MyStreamWaveTabsLeaderboard", () => ({
  __esModule: true,
  default: (props: any) => {
    leaderboardMock(props);
    return (
      <>
        <div data-testid="leaderboard" />
        {props.renderAfterLeaderboard}
      </>
    );
  },
  WaveLeaderboardTabOptions: ({ children }: any) =>
    children([
      {
        view: "leaderboard",
        label: "Leaderboard",
        active: false,
      },
    ]),
}));

(HTMLElement.prototype as any).scrollIntoView = jest.fn();

const { useWave } = require("@/hooks/useWave");
const { useUnreadIndicator } = require("@/hooks/useUnreadIndicator");
const { useUnreadNotifications } = require("@/hooks/useUnreadNotifications");
const { useAuth } = require("@/components/auth/Auth");

const createWave = () =>
  ({
    id: "1",
    name: "Parent wave",
    parent_wave: null,
    visibility: { scope: { group: null } },
    chat: { scope: { group: { is_direct_message: false } } },
    wave: {
      authenticated_user_eligible_for_admin: false,
      admin_group: {
        group: {
          id: "parent-admin-group",
          name: "Parent admins",
          is_hidden: false,
        },
      },
    },
  }) as any;

describe("BrainMobileTabs", () => {
  const onViewChange = jest.fn();
  beforeEach(() => {
    jest.clearAllMocks();
    consumeSubmissionRulesFocus.mockReturnValue(false);
    searchParams = new URLSearchParams();
    mockCurations = [];
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
      isApproveWave: false,
    });
    (useUnreadIndicator as jest.Mock).mockReturnValue({ hasUnread: false });
    (useUnreadNotifications as jest.Mock).mockReturnValue({
      haveUnreadNotifications: false,
    });
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: { handle: "alice" },
    });
  });

  it.each([true, false])(
    "shows familiar competition tabs on a native hub when a default exists (%s)",
    (hasDefaultCompetition) => {
      render(
        <BrainMobileTabs
          activeView={BrainView.DEFAULT}
          onViewChange={onViewChange}
          wave={createWave()}
          waveActive={true}
          showWavesTab={false}
          showStreamBack={false}
          isApp={true}
          hasDefaultCompetition={hasDefaultCompetition}
        />
      );
      for (const name of ["Votes"]) {
        const tab = screen.queryByRole("button", { name });
        if (hasDefaultCompetition) expect(tab).toBeInTheDocument();
        else expect(tab).not.toBeInTheDocument();
      }
    }
  );

  it("renders one Settings action and focuses it when submission rules open", () => {
    const onConfigurationButtonRef = jest.fn();
    const props = {
      onViewChange,
      onConfigurationButtonRef,
      wave: createWave(),
      waveActive: true,
      showWavesTab: false,
      showStreamBack: false,
      isApp: true,
      hasDefaultCompetition: true,
    };
    const { rerender } = render(
      <BrainMobileTabs {...props} activeView={BrainView.DEFAULT} />
    );
    const settings = screen.getByRole("button", {
      name: /^Settings$/,
    });
    expect(onConfigurationButtonRef).toHaveBeenLastCalledWith(settings);
    expect(
      screen.queryByRole("button", { name: /^Configuration$/ })
    ).not.toBeInTheDocument();
    expect(settings).not.toHaveFocus();

    consumeSubmissionRulesFocus.mockReturnValueOnce(true);
    rerender(
      <BrainMobileTabs {...props} activeView={BrainView.CONFIGURATION} />
    );
    expect(settings).toHaveAttribute("aria-current", "true");
    expect(settings).toHaveFocus();
    expect(consumeSubmissionRulesFocus).toHaveBeenCalledWith("1");
  });

  it("hides Create when the viewer has no eligible creation actions", () => {
    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        wave={createWave()}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={true}
      />
    );

    expect(
      screen.queryByRole("button", { name: "Open create menu" })
    ).not.toBeInTheDocument();
  });

  it("switches native curation tabs while preserving other URL state", async () => {
    const user = userEvent.setup();
    searchParams = new URLSearchParams("curation=curation-1&filter=active");
    mockCurations = [
      {
        id: "curation-1",
        name: "Curators' choice",
        wave_id: "1",
        group_id: "group-1",
        priority_order: 1,
        created_at: 1,
        updated_at: 1,
      },
      {
        id: "curation-2",
        name: "Community highlights",
        wave_id: "1",
        group_id: "group-1",
        priority_order: 2,
        created_at: 2,
        updated_at: 2,
      },
    ];

    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        wave={createWave()}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={true}
      />
    );

    expect(
      screen.getByRole("button", { name: "Curators' choice" })
    ).toHaveAttribute("aria-current", "true");
    await user.click(
      screen.getByRole("button", { name: "Community highlights" })
    );
    expect(onViewChange).toHaveBeenCalledWith(BrainView.DEFAULT);
    expect(replace).toHaveBeenCalledWith(
      "/brain?curation=curation-2&filter=active",
      { scroll: false }
    );
  });

  it("keeps an unresolved native curation reachable until availability is confirmed", async () => {
    const user = userEvent.setup();
    searchParams = new URLSearchParams("curation=missing&filter=active");

    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        wave={createWave()}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={true}
      />
    );

    expect(screen.getByRole("button", { name: "Curation" })).toHaveAttribute(
      "aria-current",
      "true"
    );
    await user.click(screen.getByRole("button", { name: "Chat" }));
    expect(replace).toHaveBeenCalledWith("/brain?filter=active", {
      scroll: false,
    });
  });

  it("renders back button and navigates to My Stream", async () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
      isApproveWave: false,
    });
    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={true}
        isApp={false}
      />
    );

    const button = screen.getByRole("button", { name: /my stream/i });
    expect(button).toBeInTheDocument();
    await userEvent.click(button);
    expect(push).toHaveBeenCalledWith("/waves");
    expect(onViewChange).toHaveBeenCalledWith(BrainView.DEFAULT);
  });

  it("keeps the back action visible while wave sections load", () => {
    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={true}
        isApp={false}
        wave={createWave()}
        waveNavigationReady={false}
      />
    );

    expect(
      screen.getByRole("status", { name: /loading wave sections/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /my stream/i })
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^chat$/i })).toBeNull();
  });

  it("keeps the mobile create menu outside the scrollable tabs", async () => {
    const wave = createWave();
    wave.wave.authenticated_user_eligible_for_admin = true;

    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={true}
        wave={wave}
      />
    );

    const createButton = screen.getByRole("button", {
      name: /open create menu/i,
    });
    const scrollableTabs = createButton
      .closest("nav")
      ?.querySelector(".tw-overflow-x-auto");

    expect(scrollableTabs).toBeInTheDocument();
    expect(scrollableTabs).not.toContainElement(createButton);
    expect(createButton).toHaveClass("tw-min-h-11");

    await userEvent.click(createButton);
    expect(
      screen.getByRole("button", { name: /^New curation/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /^New subwave/ })
    ).toBeInTheDocument();
  });

  it("shows unread indicators and handles message/notification clicks", async () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
      isApproveWave: false,
    });
    (useUnreadIndicator as jest.Mock).mockReturnValue({ hasUnread: true });
    (useUnreadNotifications as jest.Mock).mockReturnValue({
      haveUnreadNotifications: true,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.DEFAULT}
        onViewChange={onViewChange}
        waveActive={false}
        showWavesTab={true}
        showStreamBack={false}
        isApp={false}
      />
    );

    expect(screen.getByText("Waves")).toBeInTheDocument();
    const messages = screen.getByRole("button", { name: /messages/i });
    const notifications = screen.getByRole("button", {
      name: /notifications/i,
    });
    expect(messages.querySelector(".tw-bg-red")).toBeInTheDocument();
    expect(notifications.querySelector(".tw-bg-red")).toBeInTheDocument();

    await userEvent.click(messages);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.MESSAGES);
    await userEvent.click(notifications);
    expect(onViewChange).toHaveBeenCalledWith(BrainView.NOTIFICATIONS);
  });

  it("renders leaderboard and extra tabs for memes rank wave", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: true,
      isCurationWave: false,
      isRankWave: true,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(leaderboardMock).toHaveBeenCalledWith(
      expect.objectContaining({
        wave: expect.objectContaining({ id: "1" }),
        activeView: BrainView.ABOUT,
        onViewChange: expect.any(Function),
      })
    );
    expect(screen.getByText("Votes")).toBeInTheDocument();
    expect(screen.queryByText("Outcome")).not.toBeInTheDocument();
    expect(screen.getByText("FAQ")).toBeInTheDocument();
  });

  it("renders Polls in the active wave tabs when the wave has polls", () => {
    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
        hasPolls={true}
      />
    );

    expect(screen.queryByText("About")).not.toBeInTheDocument();

    expect(screen.getByRole("button", { name: /polls/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /chat/i })).toBeInTheDocument();
  });

  it("renders Votes for curation rank wave", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      isRankWave: true,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeInTheDocument();
    expect(screen.queryByText("Outcome")).toBeNull();
    expect(screen.queryByText("FAQ")).toBeNull();
  });

  it("renders Votes for authenticated normal rank wave", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: true,
      isApproveWave: false,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeInTheDocument();
    expect(screen.queryByText("Outcome")).not.toBeInTheDocument();
  });

  it("omits the retired Outcome tab regardless of rank visibility metadata", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: true,
      isApproveWave: false,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.queryByText("Outcome")).toBeNull();
    expect(screen.getByText("Votes")).toBeInTheDocument();
  });

  it("shows Votes for guests on normal rank waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: true,
      isApproveWave: false,
    });
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeVisible();
    expect(screen.queryByText("Outcome")).not.toBeInTheDocument();
  });

  it("shows Votes for guests on memes rank wave", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: true,
      isCurationWave: false,
      isRankWave: true,
    });
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeVisible();
    expect(screen.queryByText("Outcome")).not.toBeInTheDocument();
    expect(screen.getByText("FAQ")).toBeInTheDocument();
  });

  it("renders Sales for non-rank curation waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      isRankWave: false,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.queryByTestId("leaderboard")).toBeNull();
  });

  it("renders leaderboard tabs for approve waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
      isApproveWave: true,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.queryByText("Outcome")).not.toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeInTheDocument();
    expect(leaderboardMock).toHaveBeenCalledWith(
      expect.objectContaining({
        wave: expect.objectContaining({ id: "1" }),
        activeView: BrainView.ABOUT,
      })
    );
  });

  it("shows Votes for guests on normal approve waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: false,
      isRankWave: false,
      isApproveWave: true,
    });
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile: null,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeVisible();
    expect(screen.queryByText("Outcome")).not.toBeInTheDocument();
  });

  it("renders curation tabs without Outcome for approve curation waves", () => {
    (useWave as jest.Mock).mockReturnValue({
      isMemesWave: false,
      isCurationWave: true,
      isRankWave: false,
      isApproveWave: true,
    });

    render(
      <BrainMobileTabs
        activeView={BrainView.ABOUT}
        onViewChange={onViewChange}
        waveActive={true}
        showWavesTab={false}
        showStreamBack={false}
        isApp={false}
        wave={createWave()}
      />
    );

    expect(screen.getByTestId("leaderboard")).toBeInTheDocument();
    expect(screen.getByText("Sales")).toBeInTheDocument();
    expect(screen.getByText("Votes")).toBeInTheDocument();
    expect(screen.queryByText("Outcome")).toBeNull();
  });

  it("keeps the phone sections sheet open when shared competition tabs mount and resets on wave change", async () => {
    const originalMatchMedia = window.matchMedia;
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      configurable: true,
      value: jest.fn().mockImplementation((query: string) => ({
        matches: true,
        media: query,
        onchange: null,
        addListener: jest.fn(),
        removeListener: jest.fn(),
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
        dispatchEvent: jest.fn(),
      })),
    });

    try {
      mockPathname = "/waves/1";
      mockCurations = [
        { id: "c1", name: "Curation 1" },
        { id: "c2", name: "Curation 2" },
        { id: "c3", name: "Curation 3" },
        { id: "c4", name: "Curation 4" },
        { id: "c5", name: "Curation 5" },
      ];

      const wave1 = createWave();
      const { rerender } = render(
        <BrainMobileTabs
          activeView={BrainView.DEFAULT}
          onViewChange={onViewChange}
          waveActive={true}
          showWavesTab={false}
          showStreamBack={false}
          isApp={true}
          wave={wave1}
          hasDefaultCompetition={false}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: "More" }));
      await screen.findByRole("dialog", { name: "Wave sections" });

      rerender(
        <BrainMobileTabs
          activeView={BrainView.DEFAULT}
          onViewChange={onViewChange}
          waveActive={true}
          showWavesTab={false}
          showStreamBack={false}
          isApp={true}
          wave={wave1}
          hasDefaultCompetition={true}
        />
      );

      expect(
        await screen.findByRole("dialog", { name: "Wave sections" })
      ).toBeInTheDocument();

      rerender(
        <BrainMobileTabs
          activeView={BrainView.DEFAULT}
          onViewChange={onViewChange}
          waveActive={true}
          showWavesTab={false}
          showStreamBack={false}
          isApp={true}
          wave={{ ...wave1, id: "2" }}
          hasDefaultCompetition={true}
        />
      );

      expect(
        screen.queryByRole("dialog", { name: "Wave sections" })
      ).toBeNull();
    } finally {
      mockPathname = "/brain";
      Object.defineProperty(window, "matchMedia", {
        writable: true,
        configurable: true,
        value: originalMatchMedia,
      });
    }
  });
});
