import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import React from "react";
import { render, screen } from "@testing-library/react";
import { SingleWaveDropVoter } from "@/components/waves/drop/SingleWaveDropVoter";
import type { ApiDropVoter } from "@/generated/models/ApiDropVoter";
import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { ImageScale } from "@/helpers/image.helpers";
import {
  CDN_AVATAR_URL,
  getRequestedImageSrc,
  scaledAvatarPath,
} from "@/__tests__/utils/avatarSrc";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));

describe("SingleWaveDropVoter", () => {
  const baseVoter = {
    voter: { handle: "0x1111111111111111111111111111111111111111", pfp: null },
    positive_votes_summed: 2,
    negative_votes_summed: 1,
    absolute_votes_summed: 3,
  } as any;

  it("keeps localized accessible vote signs and the exact absolute total", () => {
    render(
      <RouteLanguageContext.Provider value="de-DE">
        <SingleWaveDropVoter
          voter={{
            ...baseVoter,
            positive_votes_summed: 12_345,
            negative_votes_summed: 6_789,
            absolute_votes_summed: 19_134,
          }}
          position={1}
          creditType={ApiWaveCreditType.Rep}
        />
      </RouteLanguageContext.Provider>
    );

    expect(
      screen.getByRole("img", { name: /\+12\.345 Rep/ })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", { name: /-6\.789 Rep/ })
    ).toBeInTheDocument();
    expect(screen.getByText("19.134")).toBeInTheDocument();
  });

  it("requests the AUTOx50 derivative of a CDN profile picture", () => {
    const { container } = render(
      <SingleWaveDropVoter
        voter={{
          ...baseVoter,
          voter: { ...baseVoter.voter, pfp: CDN_AVATAR_URL },
        }}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );
    expect(getRequestedImageSrc(container.querySelector("img"))).toContain(
      scaledAvatarPath(ImageScale.W_AUTO_H_50)
    );
  });

  it("renders voter information and totals", () => {
    render(
      <SingleWaveDropVoter
        voter={baseVoter}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );
    expect(screen.getByText("1")).toBeInTheDocument();
    expect(screen.getByText(baseVoter.voter.handle)).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: `${baseVoter.voter.handle}: +2 Rep`,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByRole("img", {
        name: `${baseVoter.voter.handle}: -1 Rep`,
      })
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        (_content, element) => element?.textContent === "3 Rep Total"
      ).length
    ).toBeGreaterThan(0);
    const handleSpan = screen.getByText(baseVoter.voter.handle)
      .parentElement as HTMLElement;
    expect(handleSpan.className).toContain("tw-inline-block");
    expect(handleSpan.className).toContain("tw-truncate");
  });
});

test.each([9, -9])(
  "renders a signed native Decision allocation of %s",
  (vote) => {
    const voter: ApiDropVoter = {
      vote,
      voter: {
        id: "native-voter",
        chain_id: null,
        handle: "native-voter",
        primary_address: "0x1111111111111111111111111111111111111111",
        level: 0,
        classification: ApiProfileClassification.Pseudonym,
        badges: { artist_of_main_stage_submissions: 0, artist_of_memes: 0 },
      },
    };
    render(
      <SingleWaveDropVoter
        voter={voter}
        position={1}
        creditType={ApiWaveCreditType.Rep}
      />
    );
    expect(
      screen.getByRole("img", {
        name: `native-voter: ${vote > 0 ? "+" : "-"}9 Rep`,
      })
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(
        (_, element) => element?.textContent === "9 Rep Total"
      ).length
    ).toBeGreaterThan(0);
  }
);

test("uses the wallet address when a native voter has no handle", () => {
  const address = "0x1111111111111111111111111111111111111111";
  const voter: ApiDropVoter = {
    vote: 9,
    voter: {
      id: "native-id",
      chain_id: null,
      primary_address: address,
      level: 0,
      classification: ApiProfileClassification.Pseudonym,
      badges: { artist_of_main_stage_submissions: 0, artist_of_memes: 0 },
    },
  };
  render(
    <SingleWaveDropVoter
      voter={voter}
      position={1}
      creditType={ApiWaveCreditType.Rep}
    />
  );
  expect(screen.getByRole("link", { name: address })).toHaveAttribute(
    "href",
    `/${address}`
  );
});
