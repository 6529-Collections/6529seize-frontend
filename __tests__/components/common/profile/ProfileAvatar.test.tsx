import { render, screen } from "@testing-library/react";
import ProfileAvatar from "@/components/common/profile/ProfileAvatar";
import { EXAMPLE_PICTURE_CID } from "@/__tests__/utils/avatarSrc";

const CID = EXAMPLE_PICTURE_CID;
const TX_ID = "OI6-rpJ2C3Ab4HiZRWt5A1SumhjnYigmSPBPX0ICBj8";

describe("ProfileAvatar", () => {
  it.each([
    [`ipfs://${CID}`, `https://media.6529.io/ipfs/${CID}`],
    [CID, `https://media.6529.io/ipfs/${CID}`],
    [`ar://${TX_ID}`, `https://media.6529.io/arweave/${TX_ID}`],
  ])("loads %s through the media resolver", (pfpUrl, expected) => {
    render(<ProfileAvatar pfpUrl={pfpUrl} alt="alice" />);
    expect(screen.getByAltText("alice")).toHaveAttribute("src", expected);
  });

  it("keeps an https picture", () => {
    const pfpUrl = "https://example.com/avatar.png";
    render(<ProfileAvatar pfpUrl={pfpUrl} alt="alice" />);
    expect(screen.getByAltText("alice")).toHaveAttribute("src", pfpUrl);
  });
});
