import { ApiProfileClassification } from "@/generated/models/ApiProfileClassification";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { BannerContent } from "@/components/user/identity-page/useIdentityContent";
import UserPageHeaderBanner from "@/components/user/user-page-header/banner/UserPageHeaderBanner";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

jest.mock("@/components/utils/icons/PencilIcon", () => () => (
  <span data-testid="pencil" />
));
jest.mock(
  "@/components/utils/animation/CommonAnimationWrapper",
  () =>
    ({ children }: any) => <div>{children}</div>
);
jest.mock(
  "@/components/utils/animation/CommonAnimationOpacity",
  () =>
    ({ children, onClicked }: any) => (
      <button data-testid="opacity" type="button" onClick={onClicked}>
        {children}
      </button>
    )
);

jest.mock(
  "@/components/user/user-page-header/banner/UserPageHeaderEditBanner",
  () => (props: any) => (
    <button data-testid="edit" type="button" onClick={props.onClose} />
  )
);

describe("UserPageHeaderBanner", () => {
  const baseProfile: ApiIdentity = {
    chain_id: null,
    tdh_rate: 0,
    xtdh: 0,
    xtdh_rate: 0,
    active_main_stage_submission_ids: [],
    winner_main_stage_drop_ids: [],
    artist_of_prevote_cards: [],
    profile_wave_id: null,
    is_wave_creator: false,
    id: "1",
    handle: "alice",
    normalised_handle: null,
    pfp: null,
    cic: 0,
    rep: 0,
    level: 0,
    tdh: 0,
    consolidation_key: "",
    display: "alice",
    primary_wallet: "0xabc",
    banner1: null,
    banner2: null,
    classification: ApiProfileClassification.Pseudonym,
    sub_classification: null,
  };

  it("opens and closes edit modal when button clicked", async () => {
    render(
      <UserPageHeaderBanner
        profile={baseProfile}
        defaultBanner1="#000"
        defaultBanner2="#fff"
        canEdit={true}
        profileLabel="alice"
      />
    );

    const editButton = screen.getByRole("button", {
      name: "Edit alice's profile banner",
    });
    expect(editButton).toHaveClass("tw-hidden", "sm:tw-block");
    expect(editButton.firstElementChild).toHaveClass(
      "tw-opacity-0",
      "desktop-hover:group-hover:tw-opacity-100",
      "touch-only:tw-opacity-100",
      "touch-only:tw-bg-transparent"
    );
    expect(editButton.querySelector('[aria-hidden="true"]')).toHaveClass(
      "touch-only:tw-size-9",
      "touch-only:tw-bg-iron-950"
    );

    await userEvent.click(editButton);
    expect(screen.getByTestId("edit")).toBeInTheDocument();

    await userEvent.click(screen.getByTestId("edit"));
    expect(screen.queryByTestId("edit")).toBeNull();
  });

  it("hides edit button when cannot edit", () => {
    render(
      <UserPageHeaderBanner
        profile={baseProfile}
        defaultBanner1="#000"
        defaultBanner2="#fff"
        canEdit={false}
        profileLabel="alice"
      />
    );

    expect(screen.queryByRole("button")).toBeNull();
  });

  it("keeps mobile artwork full strength without a bottom fade", () => {
    const { container } = render(
      <UserPageHeaderBanner
        profile={{
          ...baseProfile,
          banner1: "https://example.com/banner.jpg",
        }}
        defaultBanner1="#000"
        defaultBanner2="#fff"
        canEdit={false}
        profileLabel="alice"
      />
    );

    const imageLayer = container.querySelector<HTMLElement>("img");
    expect(imageLayer).toHaveClass("md:tw-opacity-80");
    expect(imageLayer).not.toHaveClass("tw-mix-blend-lighten");
    expect(imageLayer).not.toHaveClass("tw-opacity-80");

    expect(
      container.querySelector<HTMLElement>('div[class~="tw-ring-white/5"]')
    ).toHaveClass("md:tw-hidden");
    expect(
      container.querySelector<HTMLElement>('div[class~="tw-bg-gradient-to-t"]')
    ).toBeNull();
    expect(
      container.querySelector<HTMLElement>('div[class~="tw-bg-gradient-to-b"]')
    ).toHaveClass("tw-hidden", "md:tw-block");
  });

  it("keeps the gradient fallback full strength without a bottom fade", () => {
    const { container } = render(
      <UserPageHeaderBanner
        profile={baseProfile}
        defaultBanner1="#000"
        defaultBanner2="#fff"
        canEdit={false}
        profileLabel="alice"
      />
    );

    const gradientLayer = container.querySelector<HTMLElement>(
      'div[style*="linear-gradient"]'
    );
    expect(gradientLayer).toHaveAttribute(
      "style",
      "background: linear-gradient(45deg, #000 0%, #fff 100%);"
    );
    expect(gradientLayer).not.toHaveClass("tw-mix-blend-lighten");
    expect(gradientLayer).not.toHaveClass("tw-opacity-60");
    expect(
      container.querySelector<HTMLElement>('div[class~="tw-ring-white/5"]')
    ).toHaveClass("md:tw-hidden");
    expect(
      container.querySelector<HTMLElement>('div[class~="tw-bg-gradient-to-t"]')
    ).toBeNull();
    expect(
      container.querySelector<HTMLElement>('div[class~="tw-bg-gradient-to-b"]')
    ).toHaveClass("tw-hidden", "md:tw-block");
  });
  it("uses a fresh GIF derivative and falls back to the legacy preview on failure", () => {
    const banner =
      "https://d3lqz0a4bldqgf.cloudfront.net/drops/author/banner.gif";
    const { container } = render(
      <UserPageHeaderBanner
        profile={{ ...baseProfile, banner1: banner }}
        defaultBanner1="#000"
        defaultBanner2="#fff"
        canEdit={false}
        profileLabel="alice"
      />
    );
    const image = container.querySelector("img")!;
    expect(image).toHaveAttribute(
      "src",
      banner.replace("banner.gif", "AUTOx800_gifv2/banner.gif")
    );
    fireEvent.error(image);
    expect(image).toHaveAttribute(
      "src",
      banner.replace("banner.gif", "AUTOx800/banner.gif")
    );
  });

  describe("with the identity's profile document", () => {
    const withImage = {
      ...baseProfile,
      banner1: "https://example.com/banner.jpg",
    };
    const banner = (profile: ApiIdentity, content: BannerContent | null) =>
      render(
        <UserPageHeaderBanner
          profile={profile}
          defaultBanner1="#000"
          defaultBanner2="#fff"
          canEdit={false}
          profileLabel="alice"
          content={content}
        />
      );

    it("draws the document's colours over 6529.io's", () => {
      const { container } = banner(
        { ...baseProfile, banner1: "#111111", banner2: "#222222" },
        { colors: ["#1f3a8a", "#0f766e"], image: null }
      );
      expect(
        container.querySelector('div[style*="linear-gradient"]')
      ).toHaveAttribute(
        "style",
        "background: linear-gradient(45deg, #1f3a8a 0%, #0f766e 100%);"
      );
    });

    it("draws the document's image, not 6529.io's", () => {
      const { container } = banner(withImage, {
        colors: null,
        image: { kind: "shown", src: "blob:banner" },
      });
      const images = container.querySelectorAll("img");
      expect(images).toHaveLength(1);
      expect(images[0]).toHaveAttribute("src", "blob:banner");
    });

    it("says a blocked banner isn't shown, and shows no image", () => {
      const { container } = banner(withImage, {
        colors: ["#1f3a8a", "#0f766e"],
        image: { kind: "blocked" },
      });
      expect(container.querySelector("img")).toBeNull();
      expect(screen.getByText("This banner isn't shown.")).toBeVisible();
    });

    it("keeps 6529.io's image where the document gives no banner", () => {
      const { container } = banner(withImage, null);
      expect(container.querySelector("img")).toHaveAttribute(
        "src",
        expect.stringContaining("banner.jpg")
      );
    });
  });
});
