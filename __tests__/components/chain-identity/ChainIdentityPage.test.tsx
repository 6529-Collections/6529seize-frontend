import {
  focusManager,
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import ChainIdentityPage from "@/components/chain-identity/ChainIdentityPage";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { ChainGatewayError, chainGateway } from "@/lib/chain-identity/gateway";
import { draftOperation, submitAndAwait } from "@/lib/chain-identity/operation";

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
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(async () => ({ status: "final" })),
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

it("says it is reading the 6529 Network, with a spinner, while the identity loads", () => {
  gateway["getIdentityByWallet"]!.mockImplementation(
    () => new Promise(() => undefined)
  );
  render(<ChainIdentityPage />);
  const status = screen.getByRole("status");
  expect(status).toHaveTextContent("Reading the 6529 Network");
  expect(status.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
});

it("creates an identity after showing the fee, paid by the wallet", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  render(<ChainIdentityPage />);
  await screen.findByRole("heading", { name: "Create your identity" });
  // The handle is optional here: its hint gives the format only.
  expect(
    await screen.findByText("3 to 15 characters: a to z, 0 to 9 and _.")
  ).toBeInTheDocument();
  expect(await screen.findByText("2 $fake6529")).toBeInTheDocument();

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
    expect(submitAndAwait).toHaveBeenCalledWith(draft, [
      { role: 0, keyType: 1, sig: "0x5151" },
    ])
  );
  expect(await screen.findByText("Done.")).toBeInTheDocument();
});

it("shows a spinner while Create's optional handle is checked", async () => {
  gateway["getIdentityByWallet"]!.mockResolvedValue(null);
  gateway["getHandle"]!.mockImplementation(() => new Promise(() => undefined));
  render(<ChainIdentityPage />);
  fireEvent.change(await screen.findByLabelText("Handle (optional)"), {
    target: { value: "Tester_Two" },
  });
  const checking = await screen.findByText("Checking the handle.");
  expect(checking.closest("p")).toHaveAttribute("aria-live", "polite");
  expect(checking.closest("p")?.querySelector("svg")).toHaveAttribute(
    "aria-hidden",
    "true"
  );
  const create = screen.getByRole("button", { name: "Create identity" });
  expect(create).toBeDisabled();
  // The disabled button names the handle check as its one reason.
  expect(create).toHaveAccessibleDescription("Checking the handle.");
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
    "Details",
    "Wallets",
    "Browser key",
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
      "Your TDH, 5,000, is the most REP you can give across everyone, and the most NIC. To give REP or NIC, open the person's page on 6529.io."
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
    "You claim a handle once the identity exists, in the Handle section. A handle needs TDH from wallets that have been in your identity for at least 30 days. Waiting alone isn't enough: those wallets must hold the TDH, and the Handle section shows how much.";
  const SHORT =
    "Handles of 3 or 4 characters aren't open yet. Use 5 to 15 characters.";
  const NOT_YET = "Available, but your identity can't claim a handle yet.";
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

  beforeEach(() => {
    gateway["getStatus"]!.mockResolvedValue({ ruleVersion: 8 });
  });

  it("creates the identity without a handle and says the handle comes after", async () => {
    gateway["getIdentityByWallet"]!.mockResolvedValue(null);
    render(<ChainIdentityPage />);
    expect(await screen.findByText(LATER)).toBeInTheDocument();
    // The wallet that creates the identity and pays, before anything starts.
    expect(
      screen.getByText(
        "This wallet, 0x000000…0000aa, has no identity on the 6529 Network. Create one and this wallet becomes its first wallet. You can add more wallets later. The fee comes from this wallet's balance, and you see it before you sign."
      )
    ).toBeInTheDocument();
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
  });

  it("asks the chain whether this identity may claim the handle, and claims it", async () => {
    withIdentity(OPEN);
    answer({ claimable: true, handleClaim: OPEN });
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "Your handle is your name on 6529.io and on the 6529 Network. Your identity doesn't have one yet."
      )
    ).toBeInTheDocument();
    await type("Tester_Two");
    expect(await screen.findByText("Available.")).toBeInTheDocument();
    expect(gateway["getHandle"]).toHaveBeenCalledWith(
      "tester_two",
      expect.anything(),
      PRINCIPAL
    );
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
        "Enter a handle of 5 to 15 characters: a to z, 0 to 9 and _. Handles of 3 or 4 characters aren't open yet."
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
    expect(claimButton()).toBeDisabled();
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
    expect(claimButton()).toBeDisabled();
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
    expect(claimButton()).toBeDisabled();
  });

  it("says how much TDH a handle needs when the identity has too little", async () => {
    const low = { ...OPEN, eligible: false, seasonedTdh: "200", reason: "tdh" };
    withIdentity(low);
    answer({ claimable: false, handleClaim: low });
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "Handles need 1,000 TDH from wallets that have been in your identity for at least 30 days. Your identity has 200 TDH that counts."
      )
    ).toBeInTheDocument();
    // The shortfall, from the same two numbers: 1,000 less 200.
    expect(
      screen.getByText(
        "You need 800 more TDH from those wallets. Meanwhile you can still save your details and add wallets."
      )
    ).toBeInTheDocument();
    // The reason is read out with the field, before the hint.
    expect(screen.getByLabelText("New handle")).toHaveAttribute(
      "aria-describedby",
      "chain-identity-handle-reason chain-identity-handle-hint"
    );
    // The disabled Claim handle points at the same reason.
    expect(claimButton()).toHaveAttribute(
      "aria-describedby",
      "chain-identity-handle-reason chain-identity-handle-hint"
    );
    await type("tester_two");
    expect(await screen.findByText(NOT_YET)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
  });

  it("gives the shortfall with grouping, and none when the minimum isn't known", async () => {
    const low = {
      ...OPEN,
      eligible: false,
      minTdh: "5000",
      seasonedTdh: "1200",
      reason: "tdh",
    };
    withIdentity(low);
    const view = render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "You need 3,800 more TDH from those wallets. Meanwhile you can still save your details and add wallets."
      )
    ).toBeInTheDocument();
    view.unmount();
    withIdentity({ ...low, minTdh: null });
    render(<ChainIdentityPage />);
    expect(await screen.findByLabelText("New handle")).toBeInTheDocument();
    expect(screen.queryByText(/^You need /)).not.toBeInTheDocument();
  });

  it("says a typed handle is already yours, without asking the chain", async () => {
    withIdentity(OPEN, "tester_one");
    render(<ChainIdentityPage />);
    await type("Tester_One");
    const current = "This is already your handle.";
    expect(await screen.findByText(current)).toBeInTheDocument();
    expect(screen.queryByText("Checking the handle.")).not.toBeInTheDocument();
    expect(gateway["getHandle"]).not.toHaveBeenCalled();
    expect(claimButton()).toBeDisabled();
    expect(claimButton()).toHaveAccessibleDescription(current);
  });

  it("keeps Claim off for your own handle even with an answer cached from before the claim", async () => {
    withIdentity(OPEN, "tester_one");
    // An answer from before this identity took the handle, still cached.
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    client.setQueryData(
      [QueryKey.CHAIN_IDENTITY, "handle", "tester_one", PRINCIPAL],
      {
        handle: "tester_one",
        valid: true,
        available: true,
        status: "free",
        principalId: null,
        claimable: true,
      }
    );
    const Wrapper = ({ children }: { readonly children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    render(<ChainIdentityPage />, { wrapper: Wrapper });
    await type("tester_one");
    const current = "This is already your handle.";
    expect(await screen.findByText(current)).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
    expect(claimButton()).toHaveAccessibleDescription(current);
    expect(gateway["getHandle"]).not.toHaveBeenCalled();
  });

  it("says it is checking while a typed handle waits for the network", async () => {
    withIdentity(OPEN, "tester_one");
    render(<ChainIdentityPage />);
    await screen.findByLabelText("New handle");
    act(() => {
      onlineManager.setOnline(false);
    });
    try {
      await type("tester_two");
      expect(
        await screen.findByText("Checking the handle.")
      ).toBeInTheDocument();
      expect(gateway["getHandle"]).not.toHaveBeenCalled();
      expect(screen.queryByText(/^Enter a handle/)).not.toBeInTheDocument();
      expect(claimButton()).toBeDisabled();
    } finally {
      act(() => {
        onlineManager.setOnline(true);
      });
    }
  });

  it("says why when the chain can't be asked about a typed handle", async () => {
    withIdentity(OPEN, "tester_one");
    gateway["getHandle"]!.mockRejectedValue(
      new ChainGatewayError(503, "busy", "busy")
    );
    render(<ChainIdentityPage />);
    await type("tester_two");
    const busy = "The 6529 Network is busy. Try again in a minute.";
    expect(await screen.findByText(busy)).toBeInTheDocument();
    expect(screen.queryByText(/^Enter a handle/)).not.toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
    expect(claimButton()).toHaveAccessibleDescription(busy);
  });

  it("says it is checking a typed handle, with a spinner, until the chain answers", async () => {
    withIdentity(OPEN, "tester_one");
    gateway["getHandle"]!.mockImplementation(
      () => new Promise(() => undefined)
    );
    render(<ChainIdentityPage />);
    await type("tester_two");
    const checking = await screen.findByText("Checking the handle.");
    expect(checking.closest("p")).toHaveAttribute("aria-live", "polite");
    expect(checking.closest("p")?.querySelector("svg")).toHaveAttribute(
      "aria-hidden",
      "true"
    );
    expect(claimButton()).toBeDisabled();
    expect(claimButton()).toHaveAttribute(
      "aria-describedby",
      "chain-identity-handle-hint"
    );
  });

  it("names the reason in the hint when only the handle read gives it", async () => {
    const low = { ...OPEN, eligible: false, seasonedTdh: "200", reason: "tdh" };
    withIdentity(undefined, "tester_one");
    answer({ claimable: false, handleClaim: low });
    render(<ChainIdentityPage />);
    await type("tester_two");
    expect(
      await screen.findByText(
        "Handles need 1,000 TDH from wallets that have been in your identity for at least 30 days. Your identity has 200 TDH that counts."
      )
    ).toBeInTheDocument();
    expect(claimButton()).toBeDisabled();
  });

  it("lets a claim go ahead when the TDH can only be checked when it runs", async () => {
    const unchecked = { ...OPEN, seasonedTdh: null, reason: "tdh_unchecked" };
    withIdentity(unchecked);
    answer({ claimable: true, handleClaim: unchecked });
    render(<ChainIdentityPage />);
    await type("tester_two");
    expect(
      await screen.findByText(
        "Available. Your TDH can't be checked right now, so it is checked when the claim runs. Handles need 1,000 TDH from wallets that have been in your identity for at least 30 days. With less, the claim fails and its fee is still paid."
      )
    ).toBeInTheDocument();
    expect(claimButton()).toBeEnabled();
  });

  it("goes by availability alone when the gateway doesn't say who may claim", async () => {
    withIdentity(undefined, "tester_one");
    render(<ChainIdentityPage />);
    expect(
      await screen.findByText(
        "Enter a handle of 3 to 15 characters: a to z, 0 to 9 and _."
      )
    ).toBeInTheDocument();
    await type("abc");
    expect(await screen.findByText("Available.")).toBeInTheDocument();
    expect(claimButton()).toBeEnabled();
  });
});
