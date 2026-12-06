import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import type { Config } from "wagmi";
import ChainIdentityWallets from "@/components/chain-identity/ChainIdentityWallets";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { draftOperation } from "@/lib/chain-identity/operation";
import { chainRelay } from "@/lib/chain-identity/relay";
import {
  IDENTITY_WALLET,
  JOIN_EXPIRES_AT,
  JOIN_PRINCIPAL,
  joinDraft,
  JOINING_WALLET,
} from "../../lib/chain-identity/joinFixture";

const mockRequestAuth = jest.fn(async () => ({ success: true }));
// Rule version 6: an identity pays for the changes signed for it.
jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => 6,
}));
jest.mock("@/components/auth/authContext", () => ({
  useAuth: () => ({ requestAuth: mockRequestAuth }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { draft: jest.fn(), getWalletMembership: jest.fn() },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
}));
jest.mock("@/lib/chain-identity/relay", () => ({
  ...jest.requireActual("@/lib/chain-identity/relay"),
  chainRelay: { hold: jest.fn(async () => ({})), get: jest.fn() },
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: async () => "0x5151" }),
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const DAY = 86_400_000;
const SECOND = "0x00000000000000000000000000000000000000dd";

const identity = (wallets: string[]): ChainIdentity =>
  ({
    principalId: JOIN_PRINCIPAL,
    handle: "tester_one",
    wallets,
    profile: null,
  }) as unknown as ChainIdentity;

function renderWallets(wallets: string[], rejoinWaitMs: number | null = DAY) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(
    <ChainIdentityWallets
      wallet={IDENTITY_WALLET}
      config={{} as Config}
      identity={identity(wallets)}
      rejoinWaitMs={rejoinWaitMs}
      onChanged={jest.fn()}
    />,
    { wrapper: Wrapper }
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  (draftOperation as jest.Mock).mockResolvedValue({
    txId: "0x01",
    fee: { maxFee: "1000000000000" },
  });
});

it("offers leaving only on this wallet's own row, and says removing the others comes later", () => {
  renderWallets([IDENTITY_WALLET, SECOND]);
  const [own, other] = screen.getAllByRole("listitem");
  expect(own).toHaveTextContent(IDENTITY_WALLET);
  expect(
    within(own!).getByRole("button", { name: "Leave this identity" })
  ).toBeInTheDocument();
  expect(other).toHaveTextContent(SECOND);
  expect(within(other!).queryByRole("button")).not.toBeInTheDocument();
  expect(
    within(own!).getByRole("button", { name: "Leave this identity" })
  ).toHaveAccessibleDescription(
    "For now a wallet can leave only by signing for itself. Removing your identity's other wallets comes later."
  );
  expect(screen.getByText(/^Both wallets sign\./)).toHaveTextContent(
    /Add only a wallet you control: it can sign for your identity, and for now no other wallet can remove it\.$/
  );
});

it("finds this wallet's row wherever it is and however its letters are cased", () => {
  renderWallets([
    SECOND,
    IDENTITY_WALLET.replace(/[a-f]/g, (letter) => letter.toUpperCase()),
  ]);
  const [other, own] = screen.getAllByRole("listitem");
  expect(within(other!).queryByRole("button")).not.toBeInTheDocument();
  expect(
    within(own!).getByRole("button", { name: "Leave this identity" })
  ).toBeInTheDocument();
});

it("offers no leaving to an identity's last wallet", () => {
  renderWallets([IDENTITY_WALLET]);
  expect(
    screen.queryByRole("button", { name: "Leave this identity" })
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/comes later/)).not.toBeInTheDocument();
});

it("removes only this wallet, and says before signing when it can join again, from the chain's wait", async () => {
  jest.useFakeTimers({
    now: Date.UTC(2026, 10, 25, 12, 0),
    doNotFake: ["queueMicrotask"],
  });
  try {
    renderWallets([IDENTITY_WALLET, SECOND]);
    expect(
      screen.queryByText(/^Once this wallet leaves,/)
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Leave this identity" })
    );
    expect(
      await screen.findByText(
        "Once this wallet leaves, it no longer signs for your identity, and it can't join another identity or create one until Nov 26, 2026, 12:00 PM. It can rejoin yours at any time. Its NFTs stop counting toward your identity's TDH; if the REP or NIC you have given then adds up to more than your TDH, the 6529 Network scales your ratings down. Afterwards, manage your identity from one of its other wallets. This browser's key, if it is on, keeps signing for your identity until you turn it off."
      )
    ).toBeInTheDocument();
    expect(draftOperation).toHaveBeenCalledWith(
      expect.objectContaining({
        opType: "IDENTITY_REMOVE",
        body: { wallet: IDENTITY_WALLET.toLowerCase() },
      }),
      "IdentityRemove"
    );
    expect(
      screen.getByText(
        "Fee: at most 0.000001 $fake6529, from your identity's balance."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Leave this identity" })
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByText(/^Once this wallet leaves,/)
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Leave this identity" })
    ).toBeEnabled();
  } finally {
    jest.useRealTimers();
  }
});

it("says what leaving does, and claims no wait the chain didn't give", async () => {
  renderWallets([IDENTITY_WALLET, SECOND], null);
  fireEvent.click(screen.getByRole("button", { name: "Leave this identity" }));
  expect(
    await screen.findByText(
      "Once this wallet leaves, it no longer signs for your identity. It can rejoin yours at any time. Its NFTs stop counting toward your identity's TDH; if the REP or NIC you have given then adds up to more than your TDH, the 6529 Network scales your ratings down. Afterwards, manage your identity from one of its other wallets. This browser's key, if it is on, keeps signing for your identity until you turn it off."
    )
  ).toBeInTheDocument();
});

it("checks the new wallet on the chain before anything is signed", async () => {
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: `0x${"0c".repeat(32)}`,
  });
  renderWallets([IDENTITY_WALLET]);
  fireEvent.change(screen.getByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  expect(
    await screen.findByText(
      "That wallet belongs to another identity. It has to leave that identity first."
    )
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add wallet" })).toBeDisabled();
});

it("says why Add wallet is off until an address is typed", () => {
  renderWallets([IDENTITY_WALLET]);
  const add = screen.getByRole("button", { name: "Add wallet" });
  expect(add).toBeDisabled();
  expect(add).toHaveAccessibleDescription("Enter a wallet address.");
  expect(screen.getByLabelText("Wallet address")).toHaveAccessibleDescription(
    "Enter a wallet address."
  );
});

it('shows a spinner beside "Checking the wallet." while it reads the new wallet', () => {
  gateway["getWalletMembership"]!.mockImplementation(
    () => new Promise(() => undefined)
  );
  renderWallets([IDENTITY_WALLET]);
  fireEvent.change(screen.getByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  const hint = screen.getByText("Checking the wallet.").closest("p");
  expect(hint).toHaveAttribute("aria-live", "polite");
  expect(hint?.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});

it("says 6529.io is taking the first signature while it holds a join, not that it waits for the 6529 Network", async () => {
  const draft = joinDraft();
  gateway["draft"]!.mockResolvedValue(draft);
  (draftOperation as jest.Mock).mockImplementation(
    jest.requireActual("@/lib/chain-identity/operation").draftOperation
  );
  // Once only: clearAllMocks keeps implementations, and the next test
  // needs the hold to finish.
  (chainRelay.hold as jest.Mock).mockImplementationOnce(
    () => new Promise(() => undefined)
  );
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: null,
  });
  renderWallets([IDENTITY_WALLET]);
  fireEvent.change(screen.getByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  expect(await screen.findByText("That wallet can join.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  const holding = await screen.findByText(
    "Giving your signature to 6529.io to hold for the new wallet."
  );
  expect(holding.closest("p")?.querySelector("svg")).toHaveAttribute(
    "aria-hidden",
    "true"
  );
  expect(screen.queryByText(/make your change final/)).not.toBeInTheDocument();
});

it("signs a join first and leaves it with 6529.io's relay for the new wallet", async () => {
  const draft = joinDraft();
  gateway["draft"]!.mockResolvedValue(draft);
  (draftOperation as jest.Mock).mockImplementation(
    jest.requireActual("@/lib/chain-identity/operation").draftOperation
  );
  (chainRelay.get as jest.Mock).mockResolvedValue({
    tx_id: draft.txId,
    status: "PENDING",
    last_error: null,
    signers: [
      { role: 0, key_type: 1, signer: IDENTITY_WALLET, signed: true },
      { role: 4, key_type: 1, signer: JOINING_WALLET, signed: false },
    ],
  });
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: null,
  });
  renderWallets([IDENTITY_WALLET]);
  fireEvent.change(screen.getByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  expect(await screen.findByText("That wallet can join.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );

  await waitFor(() =>
    expect(chainRelay.hold).toHaveBeenCalledWith(draft, [
      { role: 0, key_type: 1, sig: "0x5151" },
    ])
  );
  expect(mockRequestAuth).toHaveBeenCalled();
  expect(
    await screen.findByText("Signed. Now the new wallet signs.")
  ).toBeInTheDocument();
  expect(
    await screen.findByText(/^Waiting for 0x000000…0000bb to sign, until/)
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "The join for 0x000000…0000bb is still listed above. Withdraw it, or take it off the list once it has ended, to add another wallet."
    )
  ).toBeInTheDocument();
  expect(
    JSON.parse(localStorage.getItem("6529-chain-started-joins") ?? "[]")
  ).toEqual([
    {
      txId: draft.txId,
      principalId: JOIN_PRINCIPAL,
      identityWallet: IDENTITY_WALLET,
      joiningWallet: JOINING_WALLET,
      expiresAtMs: JOIN_EXPIRES_AT,
    },
  ]);
});

it("lets a wallet that left this identity rejoin at once, and holds one that left another", async () => {
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: { leftMs: Date.now() - 1_000, from: JOIN_PRINCIPAL },
  });
  const view = renderWallets([IDENTITY_WALLET]);
  fireEvent.change(screen.getByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  expect(await screen.findByText("That wallet can join.")).toBeInTheDocument();
  view.unmount();

  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: { leftMs: Date.now() - 1_000, from: `0x${"0c".repeat(32)}` },
  });
  renderWallets([IDENTITY_WALLET]);
  fireEvent.change(screen.getByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  expect(
    await screen.findByText(
      /^That wallet left another identity on .+\. It can join yours after .+\.$/
    )
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add wallet" })).toBeDisabled();
});

it("keeps the wallet being added fixed while the fee is shown", async () => {
  gateway["draft"]!.mockResolvedValue(joinDraft());
  (draftOperation as jest.Mock).mockImplementation(
    jest.requireActual("@/lib/chain-identity/operation").draftOperation
  );
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: null,
  });
  renderWallets([IDENTITY_WALLET]);
  const input = screen.getByLabelText("Wallet address");
  fireEvent.change(input, { target: { value: JOINING_WALLET } });
  await screen.findByText("That wallet can join.");
  fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
  expect(
    await screen.findByText(
      "You sign first, with this wallet. Then 0x000000…0000bb signs."
    )
  ).toBeInTheDocument();
  expect(input).toBeDisabled();
});
