import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { render, screen } from "@testing-library/react";

import ParticipationIdentityProfileCard from "@/components/waves/drops/participation/ParticipationIdentityProfileCard";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({
    href,
    children,
    onClick,
    className,
    "aria-label": ariaLabel,
  }: any) => (
    <a
      href={href}
      onClick={onClick}
      className={className}
      aria-label={ariaLabel}
    >
      {children}
    </a>
  ),
}));

jest.mock("@/components/common/profile/ProfileAvatar", () => ({
  __esModule: true,
  ProfileBadgeSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
    LARGE: "LARGE",
  },
  default: () => <div data-testid="profile-avatar" />,
}));

jest.mock("@/components/utils/tooltip/UserProfileTooltipWrapper", () => ({
  __esModule: true,
  default: ({ children }: any) => (
    <div data-testid="tooltip-wrapper">{children}</div>
  ),
}));

jest.mock("@/components/waves/drops/DropAuthorBadges", () => ({
  DropAuthorBadges: () => <div data-testid="identity-badges" />,
}));

jest.mock("@/components/user/utils/UserCICAndLevel", () => ({
  __esModule: true,
  UserCICAndLevelSize: {
    SMALL: "SMALL",
    MEDIUM: "MEDIUM",
  },
  default: () => <div data-testid="level-chip" />,
}));

const buildProfile = (overrides: Record<string, unknown> = {}) => ({
  id: "profile-1",
  handle: "simo",
  pfp: null,
  banner1_color: "#111111",
  banner2_color: "#222222",
  cic: 120,
  rep: 200,
  tdh: 15969,
  tdh_rate: 21,
  xtdh: 264,
  xtdh_rate: 0,
  level: 12,
  primary_address: "0x3a867c9b39c940e9467f5b3b43fa0e5a2bd1e6e",
  subscribed_actions: [],
  archived: false,
  active_main_stage_submission_ids: ["a", "b"],
  winner_main_stage_drop_ids: ["winner-1"],
  artist_of_prevote_cards: [1],
  is_wave_creator: true,
  ...overrides,
});

describe("ParticipationIdentityProfileCard", () => {
  it("localizes floored stats and positive rates without changing the address", () => {
    const profile = {
      ...buildProfile(),
      chain_id: null,
      classification: ApiProfileClassification.Pseudonym,
      sub_classification: null,
      profile_wave_id: null,
      handle: null,
      primary_address: "0x123456",
      tdh: 15969.99,
      tdh_rate: 2345.99,
      cic: -1234.1,
      rep: 0,
    };
    render(
      <RouteLanguageContext.Provider value="de-DE">
        <ParticipationIdentityProfileCard profile={profile} />
      </RouteLanguageContext.Provider>
    );
    expect(screen.getByText("0x123456")).toBeInTheDocument();
    expect(screen.getByText("15.969")).toBeInTheDocument();
    expect(screen.getByText("+2.345")).toBeInTheDocument();
    expect(screen.getByText("-1.235")).toBeInTheDocument();
    expect(screen.getByText("0")).toBeInTheDocument();
  });

  it("removes the secondary address and keeps richer inline profile content", () => {
    render(
      <ParticipationIdentityProfileCard profile={buildProfile() as any} />
    );

    expect(
      screen.getByRole("link", { name: /view simo's profile/i })
    ).toHaveAttribute("href", "/simo");
    expect(
      screen.queryByText("0x3a867c9b39c940e9467f5b3b43fa0e5a2bd1e6e")
    ).not.toBeInTheDocument();
    expect(screen.getByText("+21")).toBeInTheDocument();
  });

  it("keeps the address as the primary label when there is no handle", () => {
    render(
      <ParticipationIdentityProfileCard
        profile={
          buildProfile({
            handle: null,
            primary_address: "0xabc123",
            active_main_stage_submission_ids: [],
            winner_main_stage_drop_ids: [],
            artist_of_prevote_cards: [],
          }) as any
        }
      />
    );

    expect(screen.getByText("0xabc123")).toBeInTheDocument();
    expect(screen.queryByText("Archived")).not.toBeInTheDocument();
  });

  it("renders the archived chip only when the profile is archived", () => {
    render(
      <ParticipationIdentityProfileCard
        profile={
          buildProfile({
            archived: true,
            active_main_stage_submission_ids: [],
            winner_main_stage_drop_ids: [],
            artist_of_prevote_cards: [],
          }) as any
        }
      />
    );

    expect(screen.queryByText("Archived")).not.toBeInTheDocument();
    expect(screen.queryByText("2 submissions")).not.toBeInTheDocument();
  });

  it("keeps TDH, NIC and Rep links without a retired xTDH link", () => {
    render(
      <ParticipationIdentityProfileCard profile={buildProfile() as any} />
    );

    const links = screen.getAllByRole("link");
    const getStatLink = (label: string) => {
      const link = links.find((candidate) => {
        const text = candidate.textContent ?? "";
        return label === "TDH"
          ? text.includes("TDH") && !text.includes("xTDH")
          : text.includes(label);
      });
      expect(link).toBeDefined();
      return link as HTMLAnchorElement;
    };

    expect(getStatLink("TDH")).toHaveAttribute("href", "/simo/collected");
    expect(screen.queryByRole("link", { name: /xTDH/ })).toBeNull();
    expect(getStatLink("NIC")).toHaveAttribute("href", "/simo");
    expect(getStatLink("Rep")).toHaveAttribute("href", "/simo");
  });
});
