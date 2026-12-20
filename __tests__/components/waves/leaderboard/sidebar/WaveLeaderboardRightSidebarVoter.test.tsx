import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { render, screen } from "@testing-library/react";
import { WaveLeaderboardRightSidebarVoter } from "@/components/waves/leaderboard/sidebar/WaveLeaderboardRightSidebarVoter";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ImageScale } from "@/helpers/image.helpers";
import {
  CDN_AVATAR_URL,
  getRequestedImageSrc,
  scaledAvatarPath,
} from "@/__tests__/utils/avatarSrc";

const baseVoter = {
  voter: { handle: "alice", pfp: "" },
  positive_votes_summed: 2,
  negative_votes_summed: 0,
  absolute_votes_summed: 2,
};

describe("WaveLeaderboardRightSidebarVoter", () => {
  it("formats both vote directions, rank and total for the route language", () => {
    render(
      <RouteLanguageContext.Provider value="pt-BR">
        <WaveLeaderboardRightSidebarVoter
          voter={{
            voter: {
              ...baseVoter.voter,
              id: "alice-id",
              primary_address: "0x123",
            },
            positive_votes_summed: 12_345,
            negative_votes_summed: 6_789,
            absolute_votes_summed: 19_134,
          }}
          position={2_345}
          creditType={ApiWaveCreditType.Rep}
        />
      </RouteLanguageContext.Provider>
    );

    expect(screen.getByText("2.345")).toBeInTheDocument();
    expect(screen.getByText("+12.345")).toHaveClass("tw-text-green");
    expect(screen.getByText("-6.789")).toHaveClass("tw-text-red");
    expect(screen.getByText("19.134")).toBeInTheDocument();
  });

  it("shows positive indicator when positive votes exist", () => {
    render(
      <WaveLeaderboardRightSidebarVoter
        voter={baseVoter as any}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );
    expect(screen.getByText("+2")).toHaveClass("tw-text-green");
    expect(screen.getByText("+2").closest("a")).toBeNull();
    expect(screen.queryByText("-1")).not.toBeInTheDocument();
  });

  it("requests the 200x200 derivative of a CDN profile picture", () => {
    const voter = {
      ...baseVoter,
      voter: { handle: "alice", pfp: CDN_AVATAR_URL },
    };
    const { container } = render(
      <WaveLeaderboardRightSidebarVoter
        voter={voter as any}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );
    expect(getRequestedImageSrc(container.querySelector("img"))).toContain(
      scaledAvatarPath(ImageScale.W_200_H_200)
    );
  });

  it("shows negative indicator when negative votes exist", () => {
    const voter = { ...baseVoter, negative_votes_summed: 1 };
    render(
      <WaveLeaderboardRightSidebarVoter
        voter={voter as any}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );
    expect(screen.getByText("-1")).toHaveClass("tw-text-red");
    expect(screen.getByText("-1").closest("a")).toBeNull();
  });

  it("uses the primary address when the voter has no handle", () => {
    const voter = {
      ...baseVoter,
      voter: {
        id: "profile-id",
        handle: null,
        primary_address: " 0xalice ",
        pfp: "",
      },
    };

    render(
      <WaveLeaderboardRightSidebarVoter
        voter={voter as any}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );

    expect(screen.getByRole("link", { name: "0xalice" })).toHaveAttribute(
      "href",
      "/0xalice"
    );
  });
});
