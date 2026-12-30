import UserPageHeaderSubscriptionStatus from "@/components/user/user-page-header/UserPageHeaderSubscriptionStatus";
import { useSubscriptionCoverage } from "@/components/user/subscriptions/coverage/useSubscriptionCoverage";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ApiSubscriptionCoverageMode } from "@/generated/models/ApiSubscriptionCoverageMode";
import { ApiSubscriptionCoverageStatus } from "@/generated/models/ApiSubscriptionCoverageStatus";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { fireEvent, render, screen } from "@testing-library/react";

jest.mock("@/components/user/subscriptions/coverage/useSubscriptionCoverage");
jest.mock("@/hooks/useIsTouchDevice");
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useCookieConsent: () => ({ country: "US" }),
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: false }),
}));

const useSubscriptionCoverageMock =
  useSubscriptionCoverage as jest.MockedFunction<
    typeof useSubscriptionCoverage
  >;

describe("UserPageHeaderSubscriptionStatus", () => {
  beforeEach(() => {
    jest.mocked(useIsTouchDevice).mockReturnValue(false);
    useSubscriptionCoverageMock.mockReturnValue({
      data: {
        status: ApiSubscriptionCoverageStatus.RunningLow,
        mode: ApiSubscriptionCoverageMode.Automatic,
        balance_eth: "0.18",
        fully_funded_drops: 2,
        funded_through: {
          token_id: 560,
          mint_at: new Date("2026-10-12T15:40:00Z"),
        },
      },
      isLoading: false,
    } as ReturnType<typeof useSubscriptionCoverage>);
  });

  it("puts the owner runway and contextual action in the profile header", () => {
    render(
      <UserPageHeaderSubscriptionStatus
        profile={
          {
            consolidation_key: "profile-key",
            normalised_handle: "sesamenoodles",
          } as ApiIdentity
        }
      />
    );

    expect(screen.getByText("Subscriptions")).toBeInTheDocument();
    const status = screen.getByText(
      "Running low · through The Memes #560, Oct 12, 2026"
    );
    expect(status).toBeInTheDocument();
    expect(status).not.toHaveClass("tw-truncate");
    expect(screen.getByText("Subscriptions").closest("div")).toHaveClass(
      "!tw-border-white/10",
      "!tw-bg-iron-950",
      "tw-shadow-md",
      "tw-shadow-black/40"
    );
    expect(screen.getByRole("link", { name: "Top up" })).toHaveAttribute(
      "href",
      "/sesamenoodles/subscriptions#profile-subscriptions-top-up"
    );
    expect(screen.getByRole("link", { name: "Top up" })).toHaveClass(
      "tw-bg-primary-500"
    );
  });

  it("keeps the early warning top-up action visually secondary", () => {
    useSubscriptionCoverageMock.mockReturnValue({
      data: {
        status: ApiSubscriptionCoverageStatus.EarlyWarning,
        mode: ApiSubscriptionCoverageMode.Automatic,
        balance_eth: "0.30",
        fully_funded_drops: 4,
        funded_through: null,
      },
      isLoading: false,
    } as ReturnType<typeof useSubscriptionCoverage>);

    render(
      <UserPageHeaderSubscriptionStatus
        profile={
          {
            consolidation_key: "profile-key",
            normalised_handle: "sesamenoodles",
          } as ApiIdentity
        }
      />
    );

    expect(screen.getByRole("link", { name: "Top up" })).toHaveClass(
      "tw-text-iron-400"
    );
    expect(screen.getByRole("link", { name: "Top up" })).not.toHaveClass(
      "tw-bg-primary-500"
    );
  });

  function renderShortcut() {
    render(
      <UserPageHeaderSubscriptionStatus
        profile={
          {
            consolidation_key: "profile-key",
            normalised_handle: "sesamenoodles",
          } as ApiIdentity
        }
        layout="button"
      />
    );
  }

  function renderButton() {
    renderShortcut();
    return screen.getByRole("link", { name: /Subscriptions/ });
  }

  it("names the loading status without offering a link", () => {
    useSubscriptionCoverageMock.mockReturnValue({
      isLoading: true,
    } as ReturnType<typeof useSubscriptionCoverage>);
    renderShortcut();
    expect(screen.getByRole("status")).toHaveAccessibleName(
      "Loading subscription coverage"
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("keeps Top up visible and gives the full coverage on keyboard focus", async () => {
    const link = renderButton();
    expect(link).toHaveClass("!tw-bg-iron-950", "tw-min-h-9");
    expect(link).toHaveAccessibleName(
      "Subscriptions Running low\u00a0· Top up"
    );
    expect(link).toHaveAttribute(
      "href",
      "/sesamenoodles/subscriptions#profile-subscriptions-top-up"
    );
    expect(link).not.toHaveTextContent("through");
    fireEvent.focus(link);
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent(
      "Running low · through The Memes #560, Oct 12, 2026"
    );
    expect(link).toHaveAccessibleDescription(tooltip.textContent!);
  });

  it("keeps the icon and text inside one touch link without opening a tooltip", () => {
    jest.mocked(useIsTouchDevice).mockReturnValue(true);
    const link = renderButton();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(link.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(link).toHaveAccessibleName(
      "Subscriptions Running low\u00a0· Top up"
    );
    expect(link).not.toHaveAttribute("data-tooltip-id");
    expect(link).toHaveAccessibleDescription(
      "Running low · through The Memes #560, Oct 12, 2026"
    );
    expect(link).toHaveAttribute(
      "href",
      "/sesamenoodles/subscriptions#profile-subscriptions-top-up"
    );
  });

  it.each([
    [
      ApiSubscriptionCoverageStatus.Covered,
      "Subscriptions Covered",
      "overview",
      "tw-text-emerald-300",
    ],
    [
      ApiSubscriptionCoverageStatus.EarlyWarning,
      "Subscriptions Plan a top up",
      "top-up",
      "tw-text-amber-200",
    ],
    [
      ApiSubscriptionCoverageStatus.ActionRequired,
      "Subscriptions Action required\u00a0· Top up",
      "top-up",
      "tw-text-error",
    ],
    [
      ApiSubscriptionCoverageStatus.Unknown,
      "Subscriptions Coverage unavailable",
      "settings",
      "tw-text-iron-400",
    ],
    [
      "FUTURE_STATUS" as ApiSubscriptionCoverageStatus,
      "Subscriptions Coverage unavailable",
      "settings",
      "tw-text-iron-400",
    ],
    [
      ApiSubscriptionCoverageStatus.NoCurrentEligibility,
      "Subscriptions No current eligibility",
      "settings",
      "tw-text-iron-400",
    ],
    [
      ApiSubscriptionCoverageStatus.NotSetUp,
      "Subscriptions Set up",
      "settings",
      "tw-text-iron-400",
    ],
    [
      ApiSubscriptionCoverageStatus.NoUpcomingSelections,
      "Subscriptions Choose drops",
      "upcoming",
      "tw-text-iron-400",
    ],
  ] as const)(
    "keeps the correct destination for %s",
    (status, name, section, color) => {
      useSubscriptionCoverageMock.mockReturnValue({
        data: {
          status,
          fully_funded_drops:
            status === ApiSubscriptionCoverageStatus.ActionRequired ? 0 : 4,
          funded_through: null,
        },
        isLoading: false,
      } as ReturnType<typeof useSubscriptionCoverage>);
      const link = renderButton();
      expect(link).toHaveAccessibleName(name);
      expect(link).toHaveAttribute(
        "href",
        `/sesamenoodles/subscriptions#profile-subscriptions-${section}`
      );
      expect(link.querySelector("svg")).toHaveClass(color);
    }
  );

  it("shows Running low on the button while one drop is still funded", () => {
    useSubscriptionCoverageMock.mockReturnValue({
      data: {
        status: ApiSubscriptionCoverageStatus.ActionRequired,
        fully_funded_drops: 1,
        funded_through: null,
      },
      isLoading: false,
    } as ReturnType<typeof useSubscriptionCoverage>);
    const link = renderButton();
    expect(link).toHaveAccessibleName(
      "Subscriptions Running low\u00a0· Top up"
    );
    expect(link.querySelector("svg")).toHaveClass("tw-text-amber-200");
    expect(link).toHaveAttribute(
      "href",
      "/sesamenoodles/subscriptions#profile-subscriptions-top-up"
    );
  });

  it("keeps the link usable and explains unavailable coverage", async () => {
    useSubscriptionCoverageMock.mockReturnValue({
      data: undefined,
      isLoading: false,
    } as ReturnType<typeof useSubscriptionCoverage>);
    const link = renderButton();
    expect(link).toHaveAccessibleName("Subscriptions Coverage unavailable");
    expect(link).toHaveAttribute("href", "/sesamenoodles/subscriptions");
    fireEvent.focus(link);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(
      "Coverage unavailable"
    );
  });

  it("shows one funded drop as running low and the forecast end as a lower bound", () => {
    const profile = {
      consolidation_key: "profile-key",
      normalised_handle: "sesamenoodles",
    } as ApiIdentity;
    useSubscriptionCoverageMock.mockReturnValue({
      data: {
        status: ApiSubscriptionCoverageStatus.ActionRequired,
        mode: ApiSubscriptionCoverageMode.Manual,
        balance_eth: "0.06529",
        fully_funded_drops: 1,
        funded_through: {
          token_id: 575,
          mint_at: new Date("2026-11-16T15:40:00Z"),
        },
        next_unfunded: { token_id: 576 },
      },
      isLoading: false,
    } as ReturnType<typeof useSubscriptionCoverage>);
    const { unmount } = render(
      <UserPageHeaderSubscriptionStatus profile={profile} />
    );
    expect(
      screen.getByText("Running low · through The Memes #575, Nov 16, 2026")
    ).toBeInTheDocument();
    expect(screen.queryByText(/Action required/)).not.toBeInTheDocument();
    unmount();

    useSubscriptionCoverageMock.mockReturnValue({
      data: {
        status: ApiSubscriptionCoverageStatus.Covered,
        mode: ApiSubscriptionCoverageMode.Automatic,
        balance_eth: "2",
        fully_funded_drops: 24,
        funded_through: {
          token_id: 598,
          mint_at: new Date("2027-01-01T15:40:00Z"),
        },
        next_unfunded: null,
        forecast: { forecast_truncated: true, horizon_end_token_id: 598 },
      },
      isLoading: false,
    } as ReturnType<typeof useSubscriptionCoverage>);
    render(<UserPageHeaderSubscriptionStatus profile={profile} />);
    expect(
      screen.getByText("Covered · at least through The Memes #598, Jan 1, 2027")
    ).toBeInTheDocument();
  });
});
