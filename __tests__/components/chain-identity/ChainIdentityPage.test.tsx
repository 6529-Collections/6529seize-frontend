import {
  QueryClient,
  QueryClientProvider,
  focusManager,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Hex } from "viem";
import ChainIdentityPage from "@/components/chain-identity/ChainIdentityPage";
import { chainIdentityByWalletQuery } from "@/components/chain-identity/useChainIdentityData";
import { ChainGatewayError, chainGateway } from "@/lib/chain-identity/gateway";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";
import {
  SIGNED_IN,
  signedInAs,
  STALE,
  STALE_PRIMARY,
} from "../../lib/chain-identity/signedInFixture";

const WALLET = "0x00000000000000000000000000000000000000aa";
const ASSET = `0x${"0b".repeat(32)}`;
const PRINCIPAL = `0x${"0a".repeat(32)}`;
let mockAddress: string | undefined = WALLET;

jest.mock("wagmi", () => ({
  ...jest.requireActual("wagmi"),
  useAccount: () => ({ address: mockAddress }),
}));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
// The shared react-use mock never fires a debounce; the handle section waits
// on one before it asks the chain, so this suite runs it after each render.
jest.mock("react-use", () => {
  const { useEffect } = jest.requireActual("react");
  return {
    ...jest.requireActual("../../../__mocks__/react-use.js"),
    useDebounce(fn: () => void, _ms: number, deps: readonly unknown[]) {
      useEffect(fn, deps);
    },
  };
});
let mockActive = true;
jest.mock("@/hooks/useIdentityMovePhase", () => ({
  useChainIdentityActive: () => mockActive,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ seizeConnect: jest.fn() }),
}));
// What 6529.io shows as signed in; the wallet's account is mockAddress.
let mockAuth: Record<string, unknown> = {};
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuth,
}));
jest.mock("wagmi/actions", () => ({
  ...jest.requireActual("wagmi/actions"),
  getAccount: () => ({ address: mockAddress }),
}));
jest.mock("@/lib/chain-identity/signerCheck", () => {
  const actual = jest.requireActual("@/lib/chain-identity/signerCheck");
  return { checkChainSigner: jest.fn(actual.checkChainSigner) };
});
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentityByWallet: jest.fn(),
    getOps: jest.fn(),
    getStatus: jest.fn(),
    getState: jest.fn(),
    getHandle: jest.fn(),
    getDoc: jest.fn(),
    getWalletMembership: jest.fn(async () => ({ principalId: null })),
    // A chain from before the identity control rule: no policy in force,
    // and the wallets' standing decides nothing.
    getIdentityControl: jest.fn(async () =>
      jest
        .requireActual("../../lib/chain-identity/controlFixture")
        .controlRead({
          controlRule: false,
          decides: false,
          policyInForce: false,
        })
    ),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(async () => ({ status: "final" })),
}));
// The follower and its moves, driven by the tests.
type MockListener = (record: Record<string, unknown>) => void;
const mockListeners: MockListener[] = [];
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  writeOutcome: jest.fn(() => new Promise(() => undefined)),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: (listener: MockListener) => {
    mockListeners.push(listener);
    return () => {
      const at = mockListeners.indexOf(listener);
      if (at >= 0) {
        mockListeners.splice(at, 1);
      }
    };
  },
}));
jest.mock("@/lib/chain-identity/signers", () => ({
  walletSigner: () => ({ keyType: 1, sign: async () => "0x5151" }),
  sessionSigner: jest.fn(),
}));
jest.mock("@/lib/chain-identity/sessionKey", () => ({
  ...jest.requireActual("@/lib/chain-identity/sessionKey"),
  canHoldSessionKey: async () => true,
  sessionKeyStore: {
    read: async () => null,
    write: jest.fn(),
    remove: jest.fn(),
  },
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const draft = {
  txId: "0x01",
  unsigned: "0x02",
  fee: { maxFee: "1000000000000" },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAddress = WALLET;
  mockActive = true;
  // Signed in to 6529.io as the identity with this wallet.
  mockAuth = signedInAs(SIGNED_IN);
  gateway["getOps"]!.mockResolvedValue({
    ruleVersion: 6,
    currencyAsset: ASSET,
  });
  // Rule version 6: identities hold money and pay for their own changes.
  gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 6 });
  gateway["getState"]!.mockResolvedValue({
    valueFields: { amount: "2000000000000000000" },
  });
  (draftOperation as jest.Mock).mockResolvedValue(draft);
  gateway["getHandle"]!.mockImplementation(async (handle: string) => ({
    handle,
    valid: true,
    available: true,
    status: "free",
    principalId: null,
  }));
});

it("says changes open at the switch-on, and reads nothing, before it", () => {
  mockActive = false;
  render(<ChainIdentityPage />);
  expect(
    screen.getByText(
      "Changes on the 6529 Network open here once identities have moved there."
    )
  ).toBeInTheDocument();
  expect(gateway["getIdentityByWallet"]).not.toHaveBeenCalled();
  expect(gateway["getOps"]).not.toHaveBeenCalled();
});

describe("while the 6529 chain doesn't answer", () => {
  it("says it couldn't reach the chain once the last try failed, and Try again reads again", async () => {
    gateway["getIdentityByWallet"]!.mockRejectedValueOnce(
      new Error("gateway down")
    ).mockResolvedValue(null);
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "Couldn't reach the 6529 Network, so you can't change your identity here right now."
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: "Create your identity" })
    ).toBeInTheDocument();
  });

  it("says the chain is slow to answer once a try failed, and Try again reads again at once", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: 3, retryDelay: 0 } },
    });
    gateway["getIdentityByWallet"]!.mockRejectedValueOnce(
      new Error("gateway down")
    )
      // The next try doesn't answer: Try again doesn't wait for it.
      .mockReturnValueOnce(new Promise(() => undefined))
      .mockResolvedValue(null);
    render(
      <QueryClientProvider client={client}>
        <ChainIdentityPage />
      </QueryClientProvider>
    );
    expect(
      await screen.findByText(
        "The 6529 Network is slow to answer. Still trying…"
      )
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("heading", { name: "Create your identity" })
    ).toBeInTheDocument();
    client.clear();
  });

  it("opens on the read /network/identity's decision found failed, with Try again, and tries no more", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: 3, retryDelay: 0 } },
    });
    gateway["getIdentityByWallet"]!.mockRejectedValue(
      new Error("gateway down")
    );
    // The decision's read of the same wallet, which failed after its tries.
    await client.prefetchQuery({
      ...chainIdentityByWalletQuery(WALLET as Hex),
      retry: false,
    });
    expect(gateway["getIdentityByWallet"]).toHaveBeenCalledTimes(1);
    render(
      <QueryClientProvider client={client}>
        <ChainIdentityPage />
      </QueryClientProvider>
    );
    // A missing line fails as a count, not as a throw.
    expect(
      screen.queryAllByText(
        "Couldn't reach the 6529 Network, so you can't change your identity here right now."
      )
    ).toHaveLength(1);
    expect(
      screen.getByRole("button", { name: "Try again" })
    ).toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(gateway["getIdentityByWallet"]).toHaveBeenCalledTimes(1);
    client.clear();
  });
});

it("asks for a wallet first", () => {
  mockAddress = undefined;
  render(<ChainIdentityPage />);
  expect(
    screen.getByText(
      "Connect a wallet to see its identity on the 6529 Network."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Connect wallet" })
  ).toBeInTheDocument();
});

it("creates an identity after showing the fee, paid by the wallet", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  render(<ChainIdentityPage />);
  await screen.findByRole("heading", { name: "Create your identity" });
  // The wallet balance in cards: two decimals.
  expect(await screen.findByText("2.00 $fake6529")).toBeInTheDocument();

  fireEvent.change(screen.getByLabelText("Handle (optional)"), {
    target: { value: "Tester_Two" },
  });
  // The handle is checked on the chain before the button opens.
  expect(await screen.findByText("Available.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create identity" }));

  expect(
    await screen.findByText(
      "Fee: at most 0.000001 $fake6529, from this wallet's balance."
    )
  ).toBeInTheDocument();
  expect(draftOperation).toHaveBeenCalledWith(
    expect.objectContaining({
      opType: "IDENTITY_CREATE",
      principal: null,
      signer: WALLET,
      body: { legacyId: null, handle: "tester_two", profileDocCid: "0x" },
    }),
    "IdentityCreate"
  );
  expect(submitAndAwait).not.toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
  await waitFor(() =>
    expect(submitAndAwait).toHaveBeenCalledWith(
      draft,
      [{ role: 0, keyType: 1, sig: "0x5151" }],
      undefined,
      "included"
    )
  );
  expect(await screen.findByText("Done.")).toBeInTheDocument();
});

it("keeps saying where a create stands after the identity appears and its section goes", async () => {
  // No identity, until a block holds the create: read at the head, the
  // identity is there from then.
  let created = false;
  gateway["getIdentityByWallet"]!.mockImplementation(async () =>
    created
      ? {
          principalId: PRINCIPAL,
          handle: "tester_two",
          wallets: [WALLET],
          level: { level: 1, tdh: "0" },
        }
      : null
  );
  (submitAndAwait as jest.Mock).mockImplementationOnce(async () => {
    created = true;
    return { status: "in_block", final: false, height: 5 };
  });
  render(<ChainIdentityPage />);
  await screen.findByRole("heading", { name: "Create your identity" });
  fireEvent.change(screen.getByLabelText("Handle (optional)"), {
    target: { value: "Tester_Two" },
  });
  expect(await screen.findByText("Available.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create identity" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  // The create section goes once the identity reads; the page says it is
  // done and final in a few minutes, once.
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "Create your identity" })
    ).not.toBeInTheDocument()
  );
  expect(
    await screen.findAllByText("Done. Final in a few minutes.")
  ).toHaveLength(1);
});

it("offers no second create while the first may still go in, and offers it again once its time passed", async () => {
  let created = false;
  gateway["getIdentityByWallet"]!.mockImplementation(async () =>
    created
      ? {
          principalId: PRINCIPAL,
          handle: "tester_two",
          wallets: [WALLET],
          level: { level: 1, tdh: "0" },
        }
      : null
  );
  (submitAndAwait as jest.Mock).mockImplementationOnce(async () => {
    created = true;
    return { status: "in_block", final: false, height: 5 };
  });
  render(<ChainIdentityPage />);
  await screen.findByRole("heading", { name: "Create your identity" });
  fireEvent.change(screen.getByLabelText("Handle (optional)"), {
    target: { value: "Tester_Two" },
  });
  expect(await screen.findByText("Available.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Create identity" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "Create your identity" })
    ).not.toBeInTheDocument()
  );
  // The block that held the create isn't kept: the identity reads without
  // it again, but the create may still go into a later block.
  created = false;
  const record = (phase: string) => ({
    txId: draft.txId,
    primaryType: "IdentityCreate",
    expiresAt: 0,
    height: 5,
    block: null,
    phase,
    resultName: null,
    scope: null,
    amount: null,
    wallet: null,
    seenAt: 0,
    misses: 0,
    lapses: 0,
  });
  await waitFor(() => expect(mockListeners.length).toBeGreaterThan(0));
  act(() => {
    for (const listener of [...mockListeners]) {
      listener(record("waiting"));
    }
  });
  expect(await screen.findByText("Waiting for a block.")).toBeInTheDocument();
  // The page reads the identity again on the move, without it now.
  await waitFor(() =>
    expect(
      (gateway["getIdentityByWallet"] as jest.Mock).mock.calls.length
    ).toBeGreaterThanOrEqual(3)
  );
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  expect(
    screen.queryByRole("heading", { name: "Create your identity" })
  ).not.toBeInTheDocument();
  // Nor the join requests; the page says when they come back.
  expect(
    screen.queryByText(
      "Asked to add this wallet to an identity? Sign in to 6529.io with it to see the request."
    )
  ).not.toBeInTheDocument();
  expect(
    screen.getByText("You can create or join once this is final.")
  ).toBeInTheDocument();
  // Its time to go into a block passed: create is offered again.
  act(() => {
    for (const listener of [...mockListeners]) {
      listener(record("lapsed"));
    }
  });
  expect(
    await screen.findByRole("heading", { name: "Create your identity" })
  ).toBeInTheDocument();
});

it("offers no create or join request while a leave may still go in, and says why", async () => {
  const OTHER_WALLET = "0x00000000000000000000000000000000000000bb";
  // Two wallets, until a block holds the leave: read at the head, this
  // wallet has no identity from then.
  let left = false;
  gateway["getIdentityByWallet"]!.mockImplementation(async () =>
    left
      ? null
      : {
          principalId: PRINCIPAL,
          handle: "tester_one",
          wallets: [WALLET, OTHER_WALLET],
          profile: null,
        }
  );
  (submitAndAwait as jest.Mock).mockImplementationOnce(async () => {
    left = true;
    return { status: "in_block", final: false, height: 5 };
  });
  render(<ChainIdentityPage />);
  fireEvent.click(
    await screen.findByRole("button", { name: "Leave this identity" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  // The wallets section goes once the identity reads without this wallet;
  // the page says where the leave stands, once.
  await waitFor(() =>
    expect(
      screen.queryByRole("heading", { name: "Wallets" })
    ).not.toBeInTheDocument()
  );
  expect(
    await screen.findAllByText("Done. Final in a few minutes.")
  ).toHaveLength(1);
  // Neither create nor the join requests while the leave may still go in.
  expect(
    screen.queryByRole("heading", { name: "Create your identity" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText(
      "Asked to add this wallet to an identity? Sign in to 6529.io with it to see the request."
    )
  ).not.toBeInTheDocument();
  expect(
    screen.getByText("You can create or join once this is final.")
  ).toBeInTheDocument();
});

it("refuses a handle the chain doesn't take before drafting anything", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  render(<ChainIdentityPage />);
  const input = await screen.findByLabelText("Handle (optional)");
  fireEvent.change(input, { target: { value: "no-dashes" } });
  expect(
    screen.getByText(
      "That isn't a valid handle. Use 3 to 15 characters: a to z, 0 to 9 and _."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Create identity" })
  ).toBeDisabled();
});

it("shows an identity's sections and its handle", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue({
    principalId: PRINCIPAL,
    handle: "tester_one",
    wallets: [WALLET],
    profile: null,
  });
  render(<ChainIdentityPage />);
  expect(await screen.findByText("tester_one")).toBeInTheDocument();
  for (const heading of [
    "REP and NIC",
    "Handle",
    "Your details",
    "Wallets",
    "Sign on this browser",
    "Delegations",
  ]) {
    expect(screen.getByRole("heading", { name: heading })).toBeInTheDocument();
  }
  expect(
    screen.queryByRole("button", { name: "Leave this identity" })
  ).not.toBeInTheDocument();
});

it("shows the REP and NIC left to give: the TDH less what was given", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue({
    principalId: PRINCIPAL,
    handle: "tester_one",
    wallets: [WALLET],
    profile: null,
    level: { level: 12, tdh: "5000", tdhDay: 25 },
  });
  gateway["getState"]!.mockImplementation(async (key: string) => {
    // RaterBudget[principal, matter]: 1,200 REP and no NIC given.
    if (key === `0x0703${PRINCIPAL.slice(2)}01`) {
      return { valueFields: { spent: "1200", count: 4 } };
    }
    if (key.startsWith("0x0703")) {
      return { value: null, valueFields: null };
    }
    return { valueFields: { amount: "2000000000000000000" } };
  });
  render(<ChainIdentityPage />);
  expect(
    await screen.findByText(
      "Your TDH, 5,000, is the most REP you can give across everyone, and the most NIC. To give REP or NIC, open the person's identity page."
    )
  ).toBeInTheDocument();
  expect(await screen.findByText("3,800 of 5,000")).toBeInTheDocument();
  expect(screen.getByText("5,000 of 5,000")).toBeInTheDocument();
});

it("says what to do first when the identity has no $fake6529", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue({
    principalId: PRINCIPAL,
    handle: null,
    wallets: [WALLET],
    profile: null,
  });
  gateway["getState"]!.mockImplementation(async (key: string) =>
    key.startsWith("0x090101")
      ? { value: null, valueFields: null }
      : { valueFields: { amount: "2000000000000000000" } }
  );
  render(<ChainIdentityPage />);
  expect(
    await screen.findByText(
      "Your identity has no $fake6529 yet, so it can't pay for changes. Get $fake6529 for this wallet, then move it to your identity."
    )
  ).toBeInTheDocument();
});

it("won't create an identity with a handle the chain says is taken", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  gateway["getHandle"]!.mockResolvedValue({
    handle: "tester_one",
    valid: true,
    available: false,
    status: "claimed",
    principalId: `0x${"0c".repeat(32)}`,
  });
  render(<ChainIdentityPage />);
  fireEvent.change(await screen.findByLabelText("Handle (optional)"), {
    target: { value: "tester_one" },
  });
  expect(await screen.findByText("Taken.")).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Create identity" })
  ).toBeDisabled();
});

it("holds the move's own fee back when moving all of a wallet's $fake6529", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue({
    principalId: PRINCIPAL,
    handle: "tester_one",
    wallets: [WALLET],
    profile: null,
  });
  render(<ChainIdentityPage />);
  fireEvent.click(await screen.findByRole("button", { name: "All" }));
  expect(screen.getByLabelText("Amount to move")).toHaveValue("2");
  fireEvent.click(screen.getByRole("button", { name: "Move to identity" }));
  expect(
    await screen.findByText(
      "This moves 1.999999 $fake6529. The rest of this wallet's balance pays the move's fee."
    )
  ).toBeInTheDocument();
  const amounts = (draftOperation as jest.Mock).mock.calls.map(
    ([request]) => (request as { body: { amount: string } }).body.amount
  );
  expect(amounts).toEqual(["2000000000000000000", "1999999000000000000"]);
});

describe("who pays, by the chain's rule version", () => {
  const OLD_EMPTY =
    "Your identity has no $fake6529 yet, so it can't pay for changes. Get $fake6529 for this wallet, then move it to your identity.";
  const NEW_EMPTY =
    "This wallet has no $fake6529 yet, so it can't pay for your changes. Get $fake6529 for it.";
  const OLD_IDENTITY_HINT = "Fees for your identity's changes come from here.";
  const NEW_IDENTITY_HINT =
    "$fake6529 left on your identity. It pays for a change only if it covers the whole fee.";
  const NEW_WALLET_HINT =
    "Pays for the changes this wallet signs when what is left on your identity doesn't cover the fee.";

  beforeEach(() => {
    gateway["getIdentityByWallet"]!.mockResolvedValue({
      principalId: PRINCIPAL,
      handle: "tester_one",
      wallets: [WALLET],
      profile: null,
    });
  });

  // Nothing on the identity, and nothing on the wallet either.
  const bothEmpty = () =>
    gateway["getState"]!.mockResolvedValue({ value: null, valueFields: null });

  it("offers the move to the identity, with today's copy, before the switch", async () => {
    render(<ChainIdentityPage />);
    expect(
      await screen.findByRole("button", { name: "Move to identity" })
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your identity pays the fees for its own changes. Move $fake6529 from this wallet to your identity. The fee for the move comes from this wallet."
      )
    ).toBeInTheDocument();
    expect(screen.getByText(OLD_IDENTITY_HINT)).toBeInTheDocument();
  });

  it("shows today's empty notice before the switch", async () => {
    bothEmpty();
    render(<ChainIdentityPage />);
    expect(await screen.findByText(OLD_EMPTY)).toBeInTheDocument();
    expect(screen.queryByText(NEW_EMPTY)).not.toBeInTheDocument();
  });

  it("hides the move and says the wallet pays once identities hold no money", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 7 });
    bothEmpty();
    render(<ChainIdentityPage />);
    expect(await screen.findByText(NEW_EMPTY)).toBeInTheDocument();
    expect(screen.getByText(NEW_IDENTITY_HINT)).toBeInTheDocument();
    expect(screen.getByText(NEW_WALLET_HINT)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Move to identity" })
    ).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Amount to move")).not.toBeInTheDocument();
    expect(screen.queryByText(OLD_EMPTY)).not.toBeInTheDocument();
    expect(screen.queryByText(OLD_IDENTITY_HINT)).not.toBeInTheDocument();
  });

  it("hides the move when the rule version can't be read", async () => {
    gateway["getStatus"]!.mockRejectedValue(new Error("status unavailable"));
    bothEmpty();
    render(<ChainIdentityPage />);
    expect(await screen.findByText("tester_one")).toBeInTheDocument();
    await waitFor(() => expect(gateway["getStatus"]).toHaveBeenCalled());
    expect(
      screen.queryByRole("button", { name: "Move to identity" })
    ).not.toBeInTheDocument();
    // Neither notice claims who pays while that is unknown.
    expect(screen.queryByText(OLD_EMPTY)).not.toBeInTheDocument();
    expect(screen.queryByText(NEW_EMPTY)).not.toBeInTheDocument();
    expect(screen.queryByText(OLD_IDENTITY_HINT)).not.toBeInTheDocument();
    expect(screen.queryByText(NEW_IDENTITY_HINT)).not.toBeInTheDocument();
  });

  it("hides the move when a later status read fails", async () => {
    render(<ChainIdentityPage />);
    expect(
      await screen.findByRole("button", { name: "Move to identity" })
    ).toBeInTheDocument();
    gateway["getStatus"]!.mockRejectedValue(new Error("status unavailable"));
    // Coming back to the tab reads the status again.
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Move to identity" })
      ).not.toBeInTheDocument()
    );
    expect(screen.queryByText(OLD_IDENTITY_HINT)).not.toBeInTheDocument();
    act(() => focusManager.setFocused(undefined));
  });

  it("tells a wallet with no identity what its balance pays for", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 7 });
    gateway["getIdentityByWallet"]!.mockResolvedValue(null);
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "Fees for creating an identity and for wallet-only delegations come from here."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(NEW_WALLET_HINT)).not.toBeInTheDocument();
  });

  it("hides the move when the status names no rule version", async () => {
    gateway["getStatus"]!.mockResolvedValue({});
    render(<ChainIdentityPage />);
    expect(await screen.findByText("tester_one")).toBeInTheDocument();
    await waitFor(() => expect(gateway["getStatus"]).toHaveBeenCalled());
    expect(
      screen.queryByRole("button", { name: "Move to identity" })
    ).not.toBeInTheDocument();
  });
});

describe("create, then claim a handle, from rule version 8", () => {
  const LATER =
    "You don’t need TDH or a custom handle to create your identity. Once your identity appears on 6529.io, you can chat in open Waves using your wallet-based ID.";
  const SHORT = "Short handles open later. Use 5 to 15 characters for now.";
  const NOT_YET = "This name is free, but you can’t claim it right now.";
  const OPEN = {
    eligible: true,
    seasonedTdh: "3000",
    minTdh: "1000",
    nextClaimAt: null,
    shortNamesOpen: false,
    reason: null,
  };
  const withIdentity = (handleClaim: unknown, handle: string | null = null) =>
    gateway["getIdentityByWallet"]!.mockResolvedValue({
      principalId: PRINCIPAL,
      handle,
      wallets: [WALLET],
      profile: null,
      handleClaim,
    });
  const answer = (fields: Record<string, unknown>) =>
    gateway["getHandle"]!.mockImplementation(async (handle: string) => ({
      handle,
      valid: true,
      available: true,
      status: "free",
      principalId: null,
      ...fields,
    }));
  const type = async (value: string) =>
    fireEvent.change(await screen.findByLabelText("New handle"), {
      target: { value },
    });
  const claimButton = () =>
    screen.getByRole("button", { name: "Claim handle" });
  // An identity that has a handle changes it.
  const changeButton = () =>
    screen.getByRole("button", { name: "Change handle" });

  beforeEach(() => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 8 });
  });

  it.each([19, 20])(
    "keeps setup open without TDH under rule %i",
    async (ruleVersion) => {
      gateway["getStatus"]!.mockResolvedValue({ ruleVersion });
      gateway["getIdentityByWallet"]!.mockResolvedValue(null);
      gateway["getState"]!.mockResolvedValue({ valueFields: { amount: "0" } });
      render(<ChainIdentityPage />);
      expect(
        await screen.findByText(/Today you need 1,000 TDH/)
      ).toBeInTheDocument();
      expect(
        screen.getByText(/Everyone will be able to claim/)
      ).toBeInTheDocument();
      expect(
        await screen.findByRole("link", { name: /Get free/ })
      ).toHaveAttribute("href", "#chain-identity-fees");
      expect(
        screen.getByRole("button", { name: "Create identity" })
      ).toBeDisabled();
      expect(draftOperation).not.toHaveBeenCalled();
    }
  );

  it("never treats availability alone as eligibility on Rule 20 and retries the check", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 20 });
    withIdentity({ ...OPEN, eligible: false, reason: "tdh", seasonedTdh: "0" });
    render(<ChainIdentityPage />);
    await type("riverboat");
    expect(await screen.findByText(/We couldn’t confirm/)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
    expect(screen.getByText(/wallet-based ID/)).toBeInTheDocument();
    answer({ claimable: true, handleClaim: OPEN });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(claimButton()).toBeEnabled());
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("keeps T- claims closed until activation and avoids a fee when TDH is unknown", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 20 });
    withIdentity(OPEN);
    answer({
      claimable: true,
      handleClaim: { ...OPEN, seasonedTdh: null, reason: "tdh_unchecked" },
    });
    render(<ChainIdentityPage />);
    await type("T-riverboat");
    expect(screen.getByLabelText("New handle")).toHaveAttribute(
      "aria-invalid",
      "true"
    );
    await type("riverboat");
    expect(await screen.findByText(/We couldn’t confirm/)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
  });

  const levelClaim = {
    ...OPEN,
    seasonedTdh: null,
    minTdh: null,
    minLevel: 6,
    level: 6,
    testEligible: true,
  };
  const uncheckedLevel = {
    ...levelClaim,
    level: null,
    reason: "level_unchecked",
  };

  it.each([
    [20, "abcdefghijklmno", OPEN],
    [21, "abcdefghijklmno", levelClaim],
    [21, "T-abcdefghijklm", { ...levelClaim, minLevel: 0 }],
  ] as const)(
    "rejects a longer paste after approving %s %s",
    async (ruleVersion, valid, claim) => {
      gateway["getStatus"]!.mockResolvedValue({ ruleVersion });
      withIdentity(claim);
      answer({ claimable: true, handleClaim: claim });
      render(<ChainIdentityPage />);
      await type(valid);
      await waitFor(() => expect(claimButton()).toBeEnabled());
      const input = screen.getByLabelText("New handle");
      expect(input).not.toHaveAttribute("maxlength");
      await type(valid + "z");
      expect(input).toHaveValue(valid + "z");
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(claimButton()).toBeDisabled();
      fireEvent.click(claimButton());
      expect(draftOperation).not.toHaveBeenCalled();
    }
  );

  it.each([
    { response: "a Rule 20 approval", claim: OPEN },
    { response: "an unchecked Level", claim: uncheckedLevel },
  ])("rechecks $response before a regular Rule 21 claim", async ({ claim }) => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 21 });
    withIdentity(levelClaim);
    answer({ claimable: true, handleClaim: claim });
    render(<ChainIdentityPage />);
    await type("riverboat");
    expect(await screen.findByText(/We couldn’t confirm/)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
    expect(screen.queryByText("Available.")).not.toBeInTheDocument();
    fireEvent.click(claimButton());
    expect(draftOperation).not.toHaveBeenCalled();

    answer({ claimable: true, handleClaim: levelClaim });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(claimButton()).toBeEnabled());
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    expect(draftOperation).not.toHaveBeenCalled();
    fireEvent.click(claimButton());
    await waitFor(() =>
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { handle: "riverboat", expectedCurrent: "" },
        }),
        "HandleClaim"
      )
    );
  });

  it.each([null, "6", -1, 1.5, 65536])(
    "keeps a Rule 21 approval with invalid minLevel %p from enabling a claim",
    async (minLevel) => {
      gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 21 });
      withIdentity(levelClaim);
      answer({ claimable: true, handleClaim: { ...levelClaim, minLevel } });
      render(<ChainIdentityPage />);
      await type("riverboat");
      expect(
        await screen.findByText(/We couldn’t confirm/)
      ).toBeInTheDocument();
      expect(claimButton()).toBeDisabled();
      expect(draftOperation).not.toHaveBeenCalled();
    }
  );

  it("requires the decision for the exact name on Rule 21", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 21 });
    withIdentity(levelClaim);
    answer({ claimable: true });
    render(<ChainIdentityPage />);
    await type("riverboat");
    expect(await screen.findByText(/We couldn’t confirm/)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("allows a checked T- claim when the regular Level is unknown", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 21 });
    withIdentity(uncheckedLevel);
    answer({
      claimable: true,
      handleClaim: { ...levelClaim, minLevel: 0, level: null },
    });
    render(<ChainIdentityPage />);
    await type("T-riverboat");
    await waitFor(() => expect(claimButton()).toBeEnabled());
    expect(screen.getByText("Available.")).toBeInTheDocument();
  });

  it("keeps the shared rename wait for a T- name on Rule 21", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 21 });
    const wait = {
      ...levelClaim,
      eligible: false,
      testEligible: false,
      reason: "wait",
      nextClaimAt: Date.UTC(2027, 0, 11),
    };
    withIdentity(wait, "tester_one");
    answer({ claimable: false, handleClaim: { ...wait, minLevel: 0 } });
    render(<ChainIdentityPage />);
    await type("T-riverboat");
    expect(await screen.findByText(NOT_YET)).toBeInTheDocument();
    expect(changeButton()).toBeDisabled();
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("checks each namespace for this identity after Rule 21", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 21 });
    const low = { ...levelClaim, level: 5, eligible: false, reason: "level" };
    withIdentity(low);
    answer({ claimable: false, handleClaim: low });
    render(<ChainIdentityPage />);
    await type("riverboat");
    expect(
      (
        await screen.findByText(/Regular handles need Level 6. You can claim/)
      ).closest('[aria-live="polite"]')
    ).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
    expect(screen.queryByText(/Everyone will be able/)).not.toBeInTheDocument();
    expect(screen.getByText(/At any level, use T-/)).toHaveTextContent(
      "You can change names every 7 days."
    );
    answer({
      claimable: true,
      handleClaim: { ...levelClaim, level: 5, minLevel: 0 },
    });
    await type("T-riverboat");
    await waitFor(() => expect(claimButton()).toBeEnabled());
    fireEvent.click(claimButton());
    await waitFor(() =>
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          body: { handle: "t-riverboat", expectedCurrent: "" },
        }),
        "HandleClaim"
      )
    );
  });

  it("creates the identity without a handle and says the handle comes after", async () => {
    gateway["getIdentityByWallet"]!.mockResolvedValue(null);
    render(<ChainIdentityPage />);
    expect(await screen.findByText(LATER)).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Handle (optional)")
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create identity" }));
    await waitFor(() =>
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          opType: "IDENTITY_CREATE",
          body: { legacyId: null, handle: "", profileDocCid: "0x" },
        }),
        "IdentityCreate"
      )
    );
    expect(gateway["getHandle"]).not.toHaveBeenCalled();
  });

  it("offers no handle at create while the rule version is unknown", async () => {
    gateway["getStatus"]!.mockRejectedValue(new Error("down"));
    gateway["getIdentityByWallet"]!.mockResolvedValue(null);
    render(<ChainIdentityPage />);
    expect(await screen.findByText(LATER)).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Handle (optional)")
    ).not.toBeInTheDocument();
  });

  it("says to claim after when the chain refuses a handle at create", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 7 });
    gateway["getIdentityByWallet"]!.mockResolvedValue(null);
    (draftOperation as jest.Mock).mockRejectedValueOnce(
      new ChainGatewayError(
        422,
        "inadmissible",
        "0x010D FIELD_RULE, detail 131072: Create the identity first, then claim a handle."
      )
    );
    render(<ChainIdentityPage />);
    fireEvent.change(await screen.findByLabelText("Handle (optional)"), {
      target: { value: "tester_two" },
    });
    expect(await screen.findByText("Available.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Create identity" }));
    expect(
      await screen.findByText(
        "Nothing changed. Create the identity first, then claim a handle."
      )
    ).toBeInTheDocument();
  });

  it("still takes a handle at create before rule version 8", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 7 });
    gateway["getIdentityByWallet"]!.mockResolvedValue(null);
    render(<ChainIdentityPage />);
    expect(
      await screen.findByLabelText("Handle (optional)")
    ).toBeInTheDocument();
    expect(screen.queryByText(LATER)).not.toBeInTheDocument();
    const input = screen.getByLabelText("Handle (optional)");
    expect(input).not.toHaveAttribute("maxlength");
    fireEvent.change(input, { target: { value: "abcdefghijklmnop" } });
    expect(input).toHaveValue("abcdefghijklmnop");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(
      screen.getByRole("button", { name: "Create identity" })
    ).toBeDisabled();
    expect(gateway["getHandle"]).not.toHaveBeenCalled();
    expect(draftOperation).not.toHaveBeenCalled();
  });

  it("preserves the handle confirmation when a status refresh fails", async () => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 20 });
    withIdentity(OPEN);
    answer({ claimable: true, handleClaim: OPEN });
    render(<ChainIdentityPage />);
    await type("riverboat");
    await waitFor(() => expect(claimButton()).toBeEnabled());
    fireEvent.click(claimButton());
    const sign = { name: "Sign with wallet" };
    expect(await screen.findByRole("button", sign)).toBeInTheDocument();
    gateway["getStatus"]!.mockRejectedValue(new Error("offline"));
    act(() => {
      focusManager.setFocused(false);
      focusManager.setFocused(true);
    });
    await waitFor(() =>
      expect(screen.queryByText(/Today you need/)).not.toBeInTheDocument()
    );
    act(() => focusManager.setFocused(undefined));
    expect(screen.getByRole("button", sign)).toBeInTheDocument();
    expect(screen.getByLabelText("New handle")).toHaveValue("riverboat");
    expect(submitAndAwait).not.toHaveBeenCalled();
  });

  it("discards a handle confirmation when another wallet of the same identity takes over", async () => {
    const other = "0x00000000000000000000000000000000000000bb";
    const identity = {
      principalId: PRINCIPAL,
      handle: "tester_one",
      wallets: [WALLET, other],
      profile: null,
      handleClaim: OPEN,
    };
    gateway["getIdentityByWallet"]!.mockResolvedValue(identity);
    const client = new QueryClient();
    // A cached read lets the second wallet open the same page without a loading step.
    client.setQueryData(chainIdentityByWalletQuery(other).queryKey, identity);
    const view = () => (
      <QueryClientProvider client={client}>
        <ChainIdentityPage />
      </QueryClientProvider>
    );
    const { rerender } = render(view());
    await type("tester_two");
    await waitFor(() => expect(changeButton()).toBeEnabled());
    fireEvent.click(changeButton());
    const sign = { name: "Sign with wallet" };
    expect(await screen.findByRole("button", sign)).toBeInTheDocument();

    mockAddress = other;
    rerender(view());
    expect(screen.queryByRole("button", sign)).not.toBeInTheDocument();
    expect(screen.getByLabelText("New handle")).toHaveValue("");
    expect(submitAndAwait).not.toHaveBeenCalled();
  });

  it("asks the chain whether this identity may claim the handle, and claims it", async () => {
    withIdentity(OPEN);
    answer({ claimable: true, handleClaim: OPEN });
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "You can use your wallet-based ID to chat in open Waves. A custom handle is optional."
      )
    ).toBeInTheDocument();
    await type("Tester_Two");
    expect(await screen.findByText("Available.")).toBeInTheDocument();
    expect(gateway["getHandle"]).toHaveBeenCalledWith(
      "tester_two",
      expect.anything(),
      PRINCIPAL
    );
    // A first handle is claimed, not changed.
    expect(
      screen.queryByRole("button", { name: "Change handle" })
    ).not.toBeInTheDocument();
    fireEvent.click(claimButton());
    await waitFor(() =>
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          opType: "HANDLE_CLAIM",
          principal: PRINCIPAL,
          body: expect.objectContaining({ handle: "tester_two" }),
        }),
        "HandleClaim"
      )
    );
  });

  it("holds short handles back", async () => {
    withIdentity(OPEN);
    answer({
      claimable: false,
      handleClaim: { ...OPEN, eligible: false, reason: "short" },
    });
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "5 to 15 characters: a to z, 0 to 9 and _. Shorter handles open later."
      )
    ).toBeInTheDocument();
    await type("ally");
    expect(await screen.findByText(SHORT)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
  });

  it("holds a short handle back when only the handle read says so", async () => {
    withIdentity(undefined, "tester_one");
    answer({
      claimable: false,
      handleClaim: { ...OPEN, eligible: false, reason: "short" },
    });
    render(<ChainIdentityPage />);
    await type("ally");
    expect(await screen.findByText(SHORT)).toBeInTheDocument();
    expect(changeButton()).toBeDisabled();
  });

  it("never reads as available when the chain says the claim can't go ahead", async () => {
    withIdentity(undefined, "tester_one");
    answer({
      claimable: false,
      handleClaim: { ...OPEN, eligible: false, reason: "wait" },
    });
    render(<ChainIdentityPage />);
    await type("tester_two");
    expect(await screen.findByText(NOT_YET)).toBeInTheDocument();
    expect(screen.queryByText("Available.")).not.toBeInTheDocument();
    expect(changeButton()).toBeDisabled();
  });

  it("holds short handles back on an older gateway's plain answer too", async () => {
    withIdentity(OPEN);
    render(<ChainIdentityPage />);
    await type("ally");
    expect(await screen.findByText(SHORT)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
  });

  it("says when the identity can change its handle again", async () => {
    const wait = {
      ...OPEN,
      eligible: false,
      nextClaimAt: Date.UTC(2026, 11, 30, 12, 0),
      reason: "wait",
    };
    withIdentity(wait, "tester_one");
    answer({ claimable: false, handleClaim: wait });
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        /^One handle change per 30 days\. You can change it again on .*2026.*\.$/
      )
    ).toBeInTheDocument();
    await type("tester_two");
    expect(await screen.findByText(NOT_YET)).toBeInTheDocument();
    expect(changeButton()).toBeDisabled();
  });

  it.each(["0", "200"])(
    "shows %s eligible TDH without guessing which wallets are waiting",
    async (seasonedTdh) => {
      gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 20 });
      const low = { ...OPEN, eligible: false, seasonedTdh, reason: "tdh" };
      withIdentity(low);
      answer({ claimable: false, handleClaim: low });
      render(<ChainIdentityPage />);
      expect(
        await screen.findByText(
          `Your wallets have ${seasonedTdh} of the 1,000 TDH that count toward a handle.`
        )
      ).toBeInTheDocument();
      // The reason is read out with the field, before the hint.
      expect(screen.getByLabelText("New handle")).toHaveAttribute(
        "aria-describedby",
        "chain-identity-handle-reason chain-identity-handle-tdh chain-identity-handle-hint"
      );
      expect(screen.getByLabelText("New handle")).toHaveAccessibleDescription(
        /counts after 30 days in your identity.*Wallets imported with your identity count right away/
      );
      await type("tester_two");
      expect(await screen.findByText(NOT_YET)).toBeInTheDocument();
      expect(claimButton()).toBeDisabled();
    }
  );

  it("names the reason in the hint when only the handle read gives it", async () => {
    const low = { ...OPEN, eligible: false, seasonedTdh: "200", reason: "tdh" };
    withIdentity(undefined, "tester_one");
    answer({ claimable: false, handleClaim: low });
    render(<ChainIdentityPage />);
    await type("tester_two");
    expect(
      await screen.findByText(
        "Your wallets have 200 of the 1,000 TDH that count toward a handle."
      )
    ).toBeInTheDocument();
    expect(changeButton()).toBeDisabled();
  });

  it("lets a claim go ahead when the TDH can only be checked when it runs", async () => {
    const unchecked = { ...OPEN, seasonedTdh: null, reason: "tdh_unchecked" };
    withIdentity(unchecked);
    answer({ claimable: true, handleClaim: unchecked });
    render(<ChainIdentityPage />);
    await type("tester_two");
    expect(
      await screen.findByText(
        "Available. Your TDH can't be checked right now, so it is checked when the claim runs. Handles need 1,000 TDH from wallets that have been in your identity for 30 days. With less, the claim fails and its fee is still paid."
      )
    ).toBeInTheDocument();
    expect(claimButton()).toBeEnabled();
  });

  it("goes by availability alone when the gateway doesn't say who may claim", async () => {
    withIdentity(undefined, "tester_one");
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText("3 to 15 characters: a to z, 0 to 9 and _.")
    ).toBeInTheDocument();
    await type("abc");
    expect(await screen.findByText("Available.")).toBeInTheDocument();
    expect(changeButton()).toBeEnabled();
    expect(
      screen.queryByRole("button", { name: "Claim handle" })
    ).not.toBeInTheDocument();
  });
});

describe("checked against the identity 6529.io shows as signed in", () => {
  describe("when 6529.io's identity for this wallet is out of date", () => {
    it("shows the node's identity for the wallet, passes the check, and drafts the leave for it", async () => {
      // 6529.io still files this wallet under another id, handle and
      // primary wallet; the node's identity for it is tester_one.
      mockAuth = signedInAs(STALE);
      // The chain has an identity for 6529.io's primary wallet too, so a
      // target looked up through that wallet would be OLD_PRINCIPAL.
      const OLD_PRINCIPAL = `0x${"0c".repeat(32)}`;
      gateway["getIdentityByWallet"]!.mockImplementation(
        async (wallet: string) =>
          wallet.toLowerCase() === STALE_PRIMARY
            ? {
                principalId: OLD_PRINCIPAL,
                handle: "old_name",
                wallets: [STALE_PRIMARY],
                profile: null,
              }
            : {
                principalId: PRINCIPAL,
                handle: "tester_one",
                wallets: [WALLET, "0x00000000000000000000000000000000000000bb"],
                profile: null,
              }
      );
      render(<ChainIdentityPage />);
      expect(await screen.findByText("tester_one")).toBeInTheDocument();
      expect(screen.queryByText("old_name")).not.toBeInTheDocument();
      expect(gateway["getIdentityByWallet"]).toHaveBeenCalledWith(
        WALLET,
        expect.anything()
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Leave this identity" })
      );
      expect(
        await screen.findByRole("button", { name: "Sign with wallet" })
      ).toBeInTheDocument();
      expect(checkChainSigner).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ wallet: WALLET, identity: STALE })
      );
      expect(checkChainSigner).toHaveReturnedWith(WALLET);
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          opType: "IDENTITY_REMOVE",
          principal: PRINCIPAL,
          body: { wallet: WALLET },
        }),
        "IdentityRemove"
      );
      // Nothing was looked up through 6529.io's primary wallet.
      expect(
        gateway["getIdentityByWallet"]!.mock.calls.map(([wallet]) =>
          String(wallet).toLowerCase()
        )
      ).not.toContain(STALE_PRIMARY);
    });
  });
});
