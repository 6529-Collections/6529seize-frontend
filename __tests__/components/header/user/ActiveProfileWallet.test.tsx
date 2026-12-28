import { render, screen } from "@testing-library/react";
import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import ActiveProfileWallet from "@/components/header/user/connected/ActiveProfileWallet";
import HeaderUserConnectedAccounts from "@/components/header/user/connected/HeaderUserConnectedAccounts";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";

jest.mock("@/components/auth/useConnectedWallet", () => ({
  useConnectedWallet: jest.fn(),
}));
const HOT = "0xbf6c000000000000000000000000000000002be0";
const SAFE = "0xDD19000000000000000000000000000000c0c045";
const mockProfile = {
  handle: "maxand98",
  primary_wallet: HOT,
  wallets: [],
} as unknown as ApiIdentity;
jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: () => ({ profile: mockProfile, isLoading: false }),
}));

const MISMATCH = "This wallet isn't one of the active profile's wallets.";
const connect = (wallet?: `0x${string}`, isPending = false) =>
  jest.mocked(useConnectedWallet).mockReturnValue({ wallet, isPending });

it("shows a matching wallet without a warning, whatever its letter case", () => {
  connect("0xBF6C000000000000000000000000000000002BE0");
  render(<ActiveProfileWallet profile={mockProfile} />);
  expect(screen.getByText("Connected wallet:")).toHaveTextContent(
    /^Connected wallet: 0xBF6C/
  );
  expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument();
});

it("warns when the connected wallet belongs to another profile", () => {
  connect(SAFE);
  render(<ActiveProfileWallet profile={mockProfile} />);
  expect(screen.getByText("Connected wallet:")).toHaveTextContent(
    /^Connected wallet: 0xDD19/
  );
  expect(screen.getByText(MISMATCH)).toBeInTheDocument();
});

it("says when no wallet is connected", () => {
  connect();
  render(<ActiveProfileWallet profile={mockProfile} />);
  expect(screen.getByText("No wallet connected")).toBeInTheDocument();
});

it("doesn't warn while the profile is unknown", () => {
  connect(SAFE);
  render(<ActiveProfileWallet profile={null} />);
  expect(screen.queryByText(MISMATCH)).not.toBeInTheDocument();
});

it("shows nothing while the connection is being restored", () => {
  connect(undefined, true);
  const { container } = render(<ActiveProfileWallet profile={mockProfile} />);
  expect(container).toBeEmptyDOMElement();
});

it("shows the wallet once in the profile menu, by the active profile", () => {
  connect(SAFE);
  render(
    <HeaderUserConnectedAccounts
      accounts={[
        { address: HOT, isActive: true, isConnected: false },
        { address: SAFE, isActive: false, isConnected: true },
      ]}
      onSelectAccount={jest.fn()}
      canAddAccount={false}
      onAddAccount={jest.fn()}
      onSignOutAll={jest.fn()}
      actionsDisabled={false}
    />
  );
  const wallet = screen.getByText("Connected wallet:");
  expect(wallet).toHaveTextContent(/^Connected wallet: 0xDD19/);
  expect(wallet.querySelector("bdi")).toHaveAttribute("dir", "ltr");
  const [active, other] = screen.getAllByRole("button", { name: /Switch to/ });
  expect(active).toHaveAccessibleDescription(
    /Connected wallet: 0xDD19.*isn't one of the active profile's wallets/
  );
  expect(other).not.toHaveAccessibleDescription();
  expect(active!.compareDocumentPosition(wallet)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  );
  expect(other!.compareDocumentPosition(wallet)).toBe(
    Node.DOCUMENT_POSITION_PRECEDING
  );
  expect(screen.getByText(MISMATCH)).toBeInTheDocument();
});
