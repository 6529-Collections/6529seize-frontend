import { render, screen } from "@testing-library/react";
import { AuthContext } from "@/components/auth/Auth";
import { useConnectedWallet } from "@/components/auth/useConnectedWallet";
import ChainSigningWallet from "@/components/chain-identity/ChainSigningWallet";

jest.mock("@/components/auth/useConnectedWallet", () => ({
  useConnectedWallet: jest.fn(),
}));

const HOT = "0xbf6c000000000000000000000000000000002be0";
const SAFE = "0xdd19000000000000000000000000000000c0c045";
const connectedProfile = {
  handle: "maxand98",
  primary_wallet: HOT,
  wallets: [],
};

function setup({
  wallet,
  isPending = false,
  auth = {},
}: {
  readonly wallet?: `0x${string}`;
  readonly isPending?: boolean;
  readonly auth?: object;
}) {
  jest.mocked(useConnectedWallet).mockReturnValue({ wallet, isPending });
  render(
    <AuthContext.Provider
      value={
        {
          connectedProfile,
          fetchingProfile: false,
          activeProfileProxy: null,
          ...auth,
        } as unknown as React.ContextType<typeof AuthContext>
      }
    >
      <ChainSigningWallet />
    </AuthContext.Provider>
  );
}

it("names the connected wallet and doesn't warn when it can sign", () => {
  setup({ wallet: HOT });
  expect(screen.getByText("Connected wallet:")).toHaveTextContent(
    /^Connected wallet: 0xbf6c/i
  );
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});

it("warns when the wallet belongs to another profile", () => {
  setup({ wallet: SAFE });
  expect(screen.getByText("Connected wallet:")).toHaveTextContent(
    /^Connected wallet: 0xdd19/i
  );
  expect(
    screen.getByText("Connected wallet:").querySelector("bdi")
  ).toHaveAttribute("dir", "ltr");
  expect(
    screen.getByRole("status").querySelector("bdi[dir=auto]")
  ).toHaveTextContent("maxand98");
  expect(screen.getByRole("status")).toHaveTextContent(
    /isn't one of maxand98's wallets/
  );
});

it("warns when no wallet is connected", () => {
  setup({});
  expect(screen.queryByText(/^Connected wallet/)).not.toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(/Connect your wallet/);
});

it.each([
  ["the connection is restored", { isPending: true }],
  [
    "the profile loads",
    { wallet: SAFE, auth: { fetchingProfile: true, connectedProfile: null } },
  ],
] as const)("doesn't warn while %s", (_name, options) => {
  setup(options);
  expect(screen.getByRole("status")).toBeEmptyDOMElement();
});
