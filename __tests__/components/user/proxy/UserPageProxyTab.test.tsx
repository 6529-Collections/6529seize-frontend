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
jest.mock(
  "@/components/user/proxy/UserPageProxy",
  () => (props: { hideWhenEmpty: boolean }) => (
    <div
      data-testid="older-proxies"
      data-hide-when-empty={String(props.hideWhenEmpty)}
    >
      older proxies
    </div>
  )
);

const PROFILE = {
  id: "1",
  handle: "alice",
  normalised_handle: "alice",
  consolidation_key: "0xa1-0xa2",
  primary_wallet: "0x00000000000000000000000000000000000000a1",
} as any;

const signedInAs = (
  connectedProfile: { handle: string; consolidation_key: string } | null
) => (useAuth as jest.Mock).mockReturnValue({ connectedProfile });

const withGateway = (url: string | null) =>
  (getChainGatewayUrl as jest.Mock).mockReturnValue(url);

describe("the Proxy tab", () => {
  it("shows proxy TDH first, then your older proxies, on your own identity", () => {
    withGateway("https://gateway.example");
    signedInAs({ handle: "alice", consolidation_key: "0xa1-0xa2" });
    render(<UserPageProxyTab profile={PROFILE} />);
    const tdh = screen.getByTestId("proxy-tdh");
    const older = screen.getByTestId("older-proxies");
    expect(
      tdh.compareDocumentPosition(older) & Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy();
    // Proxy TDH fills the tab, so an empty older section can hide.
    expect(older).toHaveAttribute("data-hide-when-empty", "true");
  });

  it("counts an identity with the same consolidation key as your own", () => {
    withGateway("https://gateway.example");
    signedInAs({ handle: "alice_alt", consolidation_key: "0xa1-0xa2" });
    render(<UserPageProxyTab profile={PROFILE} />);
    expect(screen.getByTestId("older-proxies")).toBeInTheDocument();
  });

  it("shows a visitor only proxy TDH", () => {
    withGateway("https://gateway.example");
    signedInAs({ handle: "bob", consolidation_key: "0xb1" });
    render(<UserPageProxyTab profile={PROFILE} />);
    expect(screen.getByTestId("proxy-tdh")).toBeInTheDocument();
    expect(screen.queryByTestId("older-proxies")).toBeNull();
  });

  it("shows a signed-out visitor only proxy TDH", () => {
    withGateway("https://gateway.example");
    signedInAs(null);
    render(<UserPageProxyTab profile={PROFILE} />);
    expect(screen.getByTestId("proxy-tdh")).toBeInTheDocument();
    expect(screen.queryByTestId("older-proxies")).toBeNull();
  });

  it("shows only your older proxies where the build has no gateway", () => {
    withGateway(null);
    signedInAs({ handle: "alice", consolidation_key: "0xa1-0xa2" });
    render(<UserPageProxyTab profile={PROFILE} />);
    expect(screen.queryByTestId("proxy-tdh")).toBeNull();
    // Nothing sits above it, so it must never hide and leave the tab blank.
    expect(screen.getByTestId("older-proxies")).toHaveAttribute(
      "data-hide-when-empty",
      "false"
    );
  });
});
