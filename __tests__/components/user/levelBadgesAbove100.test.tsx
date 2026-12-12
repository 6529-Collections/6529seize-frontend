import { render, screen } from "@testing-library/react";
import { LevelBadge } from "@/app/api/og-metadata/_lib/profileBadges";
import ProfileLevel, {
  ProfileLevelSize,
} from "@/components/common/profile/ProfileLevel";
import HeaderSearchModalPfp from "@/components/header/header-search/HeaderSearchModalPfp";
import TransferModalPfp from "@/components/nft-transfer/TransferModalPfp";
import UserLevel from "@/components/user/utils/level/UserLevel";
import UserCICAndLevel, {
  UserCICAndLevelSize,
} from "@/components/user/utils/UserCICAndLevel";
import { CICType } from "@/entities/IProfile";

jest.mock("@/hooks/useResolvedIpfsUrl", () => ({
  useResolvedIpfsUrl: () => ({ data: null }),
}));

// Levels have no top. A level above 100 keeps the color of the highest band
// (80 and up) and shows every digit.
const TOP_COLOR = "#55B075";

describe("level badges above 100", () => {
  it("UserLevel uses the top color and the full level", () => {
    render(<UserLevel level={150} size="xxs" />);

    const badge = screen.getByRole("button", { name: "Level 150" });
    expect(badge).toHaveTextContent("Level 150");
    expect(badge).toHaveClass(`tw-text-[${TOP_COLOR}]`);
  });

  it("UserCICAndLevel uses the top color and the full level", () => {
    render(<UserCICAndLevel level={150} size={UserCICAndLevelSize.COMPACT} />);

    const level = screen.getByText("150");
    expect(level.parentElement).toHaveClass(`tw-text-[${TOP_COLOR}]`);
  });

  it("header search and transfer avatars use the top color", () => {
    render(
      <>
        <HeaderSearchModalPfp level={150} />
        <TransferModalPfp level={160} />
      </>
    );

    expect(screen.getByText("150")).toHaveClass(`tw-bg-[${TOP_COLOR}]`);
    expect(screen.getByText("160")).toHaveClass(`tw-bg-[${TOP_COLOR}]`);
  });

  it("the share image badge uses the top color", () => {
    // Share images render this element with Satori, not the DOM.
    const badge = LevelBadge({ level: 150, size: 38, fontSize: 15 });

    expect(badge.props.style.color).toBe(TOP_COLOR);
    expect(badge.props.children).toBe(150);
  });

  it.each([
    [ProfileLevelSize.SMALL, "tw-h-4", "tw-w-4", "tw-min-w-4", "tw-text-[9px]"],
    [
      ProfileLevelSize.MEDIUM,
      "tw-h-5",
      "tw-w-5",
      "tw-min-w-5",
      "tw-text-[0.625rem]",
    ],
    [
      ProfileLevelSize.LARGE,
      "tw-h-6",
      "tw-w-6",
      "tw-min-w-6",
      "tw-text-[0.75rem]",
    ],
    [
      ProfileLevelSize.XLARGE,
      "tw-h-8",
      "tw-w-8",
      "tw-min-w-8",
      "tw-text-[1rem]",
    ],
  ])(
    "the %s profile badge grows into a pill for three digits, same font",
    (size, height, circleWidth, pillMinWidth, text) => {
      render(
        <>
          <ProfileLevel level={99} cicType={CICType.UNKNOWN} size={size} />
          <ProfileLevel level={134} cicType={CICType.UNKNOWN} size={size} />
        </>
      );

      const circle = screen.getByText("99");
      expect(circle).toHaveClass(height, circleWidth, text, "tw-rounded-full");
      expect(circle).not.toHaveClass(pillMinWidth);

      const pill = screen.getByText("134");
      expect(pill).toHaveClass(height, pillMinWidth, text, "tw-rounded-full");
      expect(pill).not.toHaveClass(circleWidth);
    }
  );

  it("keeps a two-digit level in the circle", () => {
    render(
      <ProfileLevel
        level={10}
        cicType={CICType.UNKNOWN}
        size={ProfileLevelSize.SMALL}
      />
    );

    expect(screen.getByText("10")).toHaveClass("tw-w-4");
  });
});
