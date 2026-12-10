import UserPageProxyTab from "@/components/user/proxy/UserPageProxyTab";
import { useAuth } from "@/components/auth/authContext";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import { render, screen } from "@testing-library/react";

jest.mock("@/components/auth/authContext", () => ({ useAuth: jest.fn() }));
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: jest.fn(),
}));
jest.mock("@/components/user/proxy-tdh/UserPageProxyTdh", () => () => (
  <div data-testid="proxy-tdh">proxy TDH</div>
));
jest.mock("@/components/user/proxy/UserPageProxy", () => () => (
  <div data-testid="older-list">older list</div>
));

const PROFILE = {
  id: "1",
  handle: "alice",
  normalised_handle: "alice",
  primary_wallet: "0x00000000000000000000000000000000000000a1",
} as any;

const signedInAs = (handle: string | null) =>
  (useAuth as jest.Mock).mockReturnValue({
    connectedProfile:
      handle === null
        ? null
        : { id: handle, handle, normalised_handle: handle, wallets: [] },
  });

describe("the Proxy tab", () => {
  it("shows proxy TDH first, then your older proxies, on your own identity", () => {
    (getChainGatewayUrl as jest.Mock).mockReturnValue(
      "https://gateway.example"
    );
    signedInAs("alice");
    render(<UserPageProxyTab profile={PROFILE} />);
    const tdh = screen.getByTestId("proxy-tdh");
    const older = screen.getByTestId("older-proxies");
    expect(
      tdh.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    expect(
      screen.getByRole("heading", { name: "Older proxies" })
    ).toBeInTheDocument();
    expect(screen.getByTestId("older-list")).toBeInTheDocument();
  });

  it("shows a visitor only proxy TDH", () => {
    (getChainGatewayUrl as jest.Mock).mockReturnValue(
      "https://gateway.example"
    );
    signedInAs("bob");
    render(<UserPageProxyTab profile={PROFILE} />);
    expect(screen.getByTestId("proxy-tdh")).toBeInTheDocument();
    expect(screen.queryByTestId("older-proxies")).toBeNull();
  });

  it("shows only your older proxies where the build has no gateway", () => {
    (getChainGatewayUrl as jest.Mock).mockReturnValue(null);
    signedInAs("alice");
    render(<UserPageProxyTab profile={PROFILE} />);
    expect(screen.queryByTestId("proxy-tdh")).toBeNull();
    expect(screen.getByTestId("older-list")).toBeInTheDocument();
  });
});
