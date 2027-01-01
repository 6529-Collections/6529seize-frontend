import { AIRDROPS_USE_CASE } from "@/components/delegation/delegation-constants";
import UserPageSubscriptionsAirdropAddress from "@/components/user/subscriptions/UserPageSubscriptionsAirdropAddress";
import { MEMES_CONTRACT } from "@/constants/constants";
import { deliveryProfile } from "@/lib/chain-identity/deliveryProfile";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

jest.mock("@/hooks/useIsTouchDevice");
let mockPhase = "none";
let mockEnabled = false;
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useIdentityMovePhase: () => mockPhase,
  useChainIdentityActive: () => mockPhase === "moved" && mockEnabled,
}));

describe("UserPageSubscriptionsAirdropAddress", () => {
  const airdrop = {
    airdrop_address: { address: "0x123", ens: "alice.eth" },
    tdh_wallet: { address: "", ens: "" },
  };

  beforeEach(() => {
    mockPhase = "none";
    mockEnabled = false;
    jest.mocked(useIsTouchDevice).mockReturnValue(false);
  });

  it("shows address and edit link when allowed", () => {
    render(<UserPageSubscriptionsAirdropAddress show_edit airdrop={airdrop} />);
    expect(screen.getByText("0x123")).toBeInTheDocument();
    expect(screen.getByText(/alice\.eth/)).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /Change delivery address/i });
    expect(link).toHaveAttribute(
      "href",
      `/safe-collecting/register-delegation?collection=${MEMES_CONTRACT}&use_case=${AIRDROPS_USE_CASE.use_case}`
    );
    expect(link.querySelector("svg")).toBeInTheDocument();
  });

  it("opens the network form for both setting and changing an address after the move", () => {
    mockPhase = "moved";
    mockEnabled = true;
    const href = `/safe-collecting?collection=${MEMES_CONTRACT}&use_case=3#chain-delegations`;
    const { rerender } = render(
      <UserPageSubscriptionsAirdropAddress show_edit />
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", href);
    rerender(
      <UserPageSubscriptionsAirdropAddress show_edit airdrop={airdrop} />
    );
    expect(screen.getByRole("link")).toHaveAttribute("href", href);
  });
  it("ties an owner edit to the profile without putting wallets or a destination in the link", () => {
    mockPhase = "moved";
    mockEnabled = true;
    const first = "0x" + "3".repeat(40);
    const second = "0x" + "4".repeat(40);
    const { rerender } = render(
      <UserPageSubscriptionsAirdropAddress
        profileKey={first + "-" + second}
        show_edit
        airdrop={airdrop}
      />
    );
    const href = () => screen.getByRole("link").getAttribute("href")!;
    const before = href();
    expect(before).toContain(
      `&delivery_for=${deliveryProfile(first + "-" + second)}#chain-delegations`
    );
    expect(before).not.toContain(first);
    expect(before).not.toContain(second);
    expect(before).not.toContain(airdrop.airdrop_address.address);
    rerender(
      <UserPageSubscriptionsAirdropAddress
        profileKey={second + "-" + first}
        show_edit
      />
    );
    expect(href()).toBe(before);
  });

  it.each(["moved", "frozen"])(
    "does not send collectors to Ethereum when network edits are unavailable during %s",
    (phase) => {
      mockPhase = phase;
      render(
        <UserPageSubscriptionsAirdropAddress show_edit airdrop={airdrop} />
      );
      expect(screen.queryByRole("link")).toBeNull();
    }
  );
  it("hides edit link when not allowed", () => {
    render(
      <UserPageSubscriptionsAirdropAddress
        show_edit={false}
        airdrop={airdrop}
      />
    );
    expect(
      screen.queryByRole("link", { name: /Change delivery address/i })
    ).toBeNull();
  });

  it("does not claim the address is empty after a failed request", () => {
    render(<UserPageSubscriptionsAirdropAddress show_edit error />);
    expect(screen.getByText("Unavailable")).toBeVisible();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("shortens the visitor address while keeping the full address accessible and in its tooltip", async () => {
    const address = "0x7d88f221e9ecef9eef118e0d0e8a47f81b37e0b6";
    render(
      <UserPageSubscriptionsAirdropAddress
        show_edit={false}
        layout="inline"
        airdrop={{ ...airdrop, airdrop_address: { address, ens: "alice.eth" } }}
      />
    );
    const addressButton = screen.getByRole("button", { name: address });
    expect(addressButton).toHaveTextContent("0x7d88...e0b6");
    fireEvent.focus(addressButton);
    expect(await screen.findByRole("tooltip")).toHaveTextContent(address);
  });

  it("keeps a tapped tooltip open through compatibility mouse events until an outside tap", async () => {
    jest.mocked(useIsTouchDevice).mockReturnValue(true);
    render(
      <UserPageSubscriptionsAirdropAddress
        show_edit={false}
        layout="inline"
        airdrop={airdrop}
      />
    );

    const address = screen.getByRole("button", { name: "0x123" });
    const heading = screen.getByRole("heading", { name: "Delivery address" });
    fireEvent.mouseOver(address);
    fireEvent.click(address);
    fireEvent.mouseOut(address, { relatedTarget: heading });

    await waitFor(() =>
      expect(screen.getByRole("tooltip")).toHaveClass("react-tooltip__show")
    );
    expect(screen.getByRole("tooltip")).toHaveTextContent("0x123");

    fireEvent.click(heading);
    await waitFor(() =>
      expect(screen.queryByRole("tooltip")).not.toBeInTheDocument()
    );
  });
});
