import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ImageScale } from "@/helpers/image.helpers";
import {
  CDN_AVATAR_URL,
  getRequestedImageSrc,
  scaledAvatarPath,
} from "@/__tests__/utils/avatarSrc";
import {
  ParticipationDropVoteDetailsLogRow,
  ParticipationDropVoteDetailsVoterRow,
} from "@/components/waves/drops/participation/ratings/ParticipationDropVoteDetailsRows";

jest.mock("@/components/utils/tooltip/UserProfileTooltipWrapper", () => ({
  __esModule: true,
  default: ({ children }: { readonly children: ReactNode }) => <>{children}</>,
}));

const identity = {
  id: "v1",
  handle: "alice",
  primary_address: "0x123",
} as any;

describe("ParticipationDropVoteDetailsRows", () => {
  it("shows the exact signed amounts in both the voter list and vote log", () => {
    render(
      <RouteLanguageContext.Provider value="de-DE">
        <ParticipationDropVoteDetailsVoterRow
          voter={{ voter: identity, vote: -6_789 }}
          creditType={ApiWaveCreditType.Tdh}
        />
        <ParticipationDropVoteDetailsLogRow
          log={{
            id: "l1",
            voter: identity,
            old_vote: -12_345,
            new_vote: 9_876,
            created_at: 1_000_000,
          }}
          creditType={ApiWaveCreditType.Tdh}
        />
      </RouteLanguageContext.Provider>
    );

    expect(screen.getByText("-6.789 TDH")).toBeInTheDocument();
    expect(screen.getByText("-12.345")).toBeInTheDocument();
    expect(screen.getByText("+9.876 TDH")).toBeInTheDocument();
  });

  it("requests the AUTOx50 derivative for voter avatars", () => {
    render(
      <ParticipationDropVoteDetailsVoterRow
        voter={{ voter: { ...identity, pfp: CDN_AVATAR_URL }, vote: 1 } as any}
        creditType={ApiWaveCreditType.Tdh}
      />
    );
    expect(
      getRequestedImageSrc(screen.getByAltText("alice's avatar"))
    ).toContain(scaledAvatarPath(ImageScale.W_AUTO_H_50));
  });

  it("shows signed positive and negative voter amounts", () => {
    const { rerender } = render(
      <ParticipationDropVoteDetailsVoterRow
        voter={{ voter: identity, vote: 100 } as any}
        creditType={ApiWaveCreditType.Tdh}
      />
    );

    expect(screen.getByText("+100 TDH")).toBeInTheDocument();

    rerender(
      <ParticipationDropVoteDetailsVoterRow
        voter={{ voter: identity, vote: -25 } as any}
        creditType={ApiWaveCreditType.Tdh}
      />
    );

    expect(screen.getByText("-25 TDH")).toBeInTheDocument();
  });

  it("shows vote log changes with old and new values", () => {
    render(
      <ParticipationDropVoteDetailsLogRow
        log={{
          id: "l1",
          voter: identity,
          old_vote: -25,
          new_vote: 10,
          created_at: 1_000_000,
        }}
        creditType={ApiWaveCreditType.Tdh}
      />
    );

    expect(screen.getByRole("link", { name: "alice" })).toHaveAttribute(
      "href",
      "/alice"
    );
    expect(screen.getByText("changed")).toBeInTheDocument();
    expect(screen.getByText("-25")).toBeInTheDocument();
    expect(screen.getByText("->")).toBeInTheDocument();
    expect(screen.getByText("+10 TDH")).toBeInTheDocument();
  });

  it("shows first-time votes as voted", () => {
    render(
      <ParticipationDropVoteDetailsLogRow
        log={{
          id: "l1",
          voter: identity,
          old_vote: 0,
          new_vote: 10,
          created_at: 1_000_000,
        }}
        creditType={ApiWaveCreditType.Tdh}
      />
    );

    expect(screen.getByRole("link", { name: "alice" })).toHaveAttribute(
      "href",
      "/alice"
    );
    expect(screen.getByText("voted")).toBeInTheDocument();
    expect(screen.getByText("+10 TDH")).toBeInTheDocument();
  });
});
