import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactNode } from "react";
import type { Config } from "wagmi";
import ChainIdentityWallets, {
  type PolicyGate,
} from "@/components/chain-identity/ChainIdentityWallets";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { draftOperation } from "@/lib/chain-identity/operation";
import { startedJoins } from "@/lib/chain-identity/pendingJoin";
import { chainRelay } from "@/lib/chain-identity/relay";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";
import {
  REFUSALS,
  SIGNED_IN,
  signedInAs,
  STALE,
  STALE_PRIMARY,
  STAND_IN,
} from "../../lib/chain-identity/signedInFixture";
import {
  IDENTITY_WALLET,
  JOIN_EXPIRES_AT,
  JOIN_PRINCIPAL,
  joinDraft,
  JOINING_WALLET,
} from "../../lib/chain-identity/joinFixture";
import {
  controlRead,
  OTHER_WALLET,
  waitingChange,
} from "../../lib/chain-identity/controlFixture";

const mockRequestAuth = jest.fn(async () => ({ success: true }));
// What 6529.io shows as signed in, and the wallet's current account.
let mockAuth: Record<string, unknown> = {};
let mockAccount: string | undefined;
// Rule version 6: an identity pays for the changes signed for it.
jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => 6,
}));
jest.mock("@/components/auth/authContext", () => ({
  useAuth: () => ({ ...mockAuth, requestAuth: mockRequestAuth }),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockAuth,
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: mockAccount }),
}));
jest.mock("@/lib/chain-identity/signerCheck", () => {
  const actual = jest.requireActual("@/lib/chain-identity/signerCheck");
  return { checkChainSigner: jest.fn(actual.checkChainSigner) };
});
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    draft: jest.fn(),
    getWalletMembership: jest.fn(),
    getIdentityControl: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
}));
jest.mock("@/lib/chain-identity/relay", () => ({
  ...jest.requireActual("@/lib/chain-identity/relay"),
  chainRelay: { hold: jest.fn(async () => ({})), get: jest.fn() },
}));
const mockSign = jest.fn(async () => "0x5151");
jest.mock("@/lib/chain-identity/signers", () => ({
  ...jest.requireActual("@/lib/chain-identity/signers"),
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => false,
}));
// Each frame a status block paints: its state, and whether the section then
// says a read failed, or that the signing rules need other approvals. A test
// can also press its confirm in such a frame, before the section's effects
// run.
const mockStatusFrames: { kind: string; unread: boolean; refused: boolean }[] =
  [];
let mockPressInUnreadFrame = false;
let mockPressInRefusedFrame = false;
jest.mock("@/components/chain-identity/ChainActionStatus", () => {
  const react = jest.requireActual("react");
  const actual = jest.requireActual(
    "@/components/chain-identity/ChainActionStatus"
  );
  function RecordedStatus(props: {
    readonly state: { readonly kind: string };
    readonly onConfirm: () => void;
  }) {
    react.useLayoutEffect(() => {
      const text = globalThis.document.body.textContent ?? "";
      const unread = text.includes("couldn't read who approves");
      const refused = text.includes("This page can't collect those approvals");
      mockStatusFrames.push({ kind: props.state.kind, unread, refused });
      if (
        (mockPressInUnreadFrame && unread) ||
        (mockPressInRefusedFrame && refused)
      ) {
        props.onConfirm();
      }
    });
    return react.createElement(actual.default, props);
  }
  return { __esModule: true, ...actual, default: RecordedStatus };
});
// The control status each started join's row was given, in order.
const mockStartedRows: string[] = [];
jest.mock("@/components/chain-identity/ChainStartedJoin", () => {
  const react = jest.requireActual("react");
  const actual = jest.requireActual(
    "@/components/chain-identity/ChainStartedJoin"
  );
  function RecordedRow(props: { readonly controlStatus?: string }) {
    mockStartedRows.push(props.controlStatus ?? "ready");
    return react.createElement(actual.default, props);
  }
  return { __esModule: true, ...actual, default: RecordedRow };
});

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

/** The section for this wallet, as a page renders it. */
function walletsSection(
  wallets: string[],
  rejoinWaitMs: number | null = DAY,
  compact?: { heading: string; listedElsewhere: string[] },
  policyRead?: PolicyGate
) {
  return (
    <ChainIdentityWallets
      wallet={IDENTITY_WALLET}
      config={{} as Config}
      identity={identity(wallets)}
      rejoinWaitMs={rejoinWaitMs}
      onChanged={jest.fn()}
      {...(compact ? { compact } : {})}
      {...(policyRead === undefined ? {} : { policyRead })}
    />
  );
}

function renderWallets(
  wallets: string[],
  rejoinWaitMs: number | null = DAY,
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } }),
  compact?: { heading: string; listedElsewhere: string[] },
  policyRead?: PolicyGate
) {
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(walletsSection(wallets, rejoinWaitMs, compact, policyRead), {
    wrapper: Wrapper,
  });
}

/** The section's lines while a read it needs is still out, or failed. */
const CHECKING_READS = "Checking who approves changes to your wallets…";
const UNREAD_LEAVE =
  "This page couldn't read who approves changes to your wallets, so you can't add a wallet or leave yet. It asks again in a moment.";
const UNREAD_ADD =
  "This page couldn't read who approves changes to your wallets, so you can't add a wallet yet. It asks again in a moment.";

/**
 * Add a wallet shows its one line only: no step text, no wait line, no
 * field, no button, and no fee or Sign.
 */
function expectAddHeldBack() {
  expect(
    screen.queryByText((text) => text.startsWith("Both wallets sign."))
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText((text) =>
      text.startsWith("Your signing rules say which of your wallets approve")
    )
  ).not.toBeInTheDocument();
  expect(
    screen.queryByText((text) => text.includes("a wallet you add here waits"))
  ).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Wallet address")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Add wallet" })
  ).not.toBeInTheDocument();
  expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
}

/** Add a wallet's heading, if it shows. */
const addHeading = () =>
  screen.queryByRole("heading", { name: "Add a wallet", level: 3 });

/**
 * Fails a control read under an open confirm, pressing the confirm in the
 * first frame that says so, and returns the frames painted since.
 */
async function failUnderConfirm(client: QueryClient) {
  const from = mockStatusFrames.length;
  gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
  mockPressInUnreadFrame = true;
  try {
    await act(async () => {
      await client.refetchQueries();
    });
    // The section says so once the query passes the failure on.
    await screen.findByText(UNREAD_LEAVE);
  } finally {
    mockPressInUnreadFrame = false;
  }
  return mockStatusFrames.slice(from);
}

/** Exactly one line in the section says a read failed. */
function expectOneReadLine() {
  expect(
    screen.queryAllByText(
      (text) => text === UNREAD_LEAVE || text === UNREAD_ADD
    )
  ).toHaveLength(1);
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockStatusFrames.length = 0;
  mockPressInUnreadFrame = false;
  mockPressInRefusedFrame = false;
  mockStartedRows.length = 0;
  // Signed in to 6529.io as the identity with this wallet, the account on it.
  mockAuth = signedInAs(SIGNED_IN);
  mockAccount = IDENTITY_WALLET;
  // A chain from before the identity control rule: no policy in force,
  // and the wallets' standing decides nothing.
  gateway["getIdentityControl"]!.mockResolvedValue(
    controlRead({ controlRule: false, decides: false, policyInForce: false })
  );
  (draftOperation as jest.Mock).mockResolvedValue({
    txId: "0x01",
    fee: { maxFee: "1000000000000" },
  });
});

it("offers leaving only on this wallet's own row, and says it leaves by signing for itself", async () => {
  renderWallets([IDENTITY_WALLET, SECOND]);
  await screen.findByRole("button", { name: "Leave this identity" });
  const [own, other] = screen.getAllByRole("listitem");
  expect(own).toHaveTextContent(IDENTITY_WALLET);
  expect(
    within(own!).getByRole("button", { name: "Leave this identity" })
  ).toBeInTheDocument();
  expect(other).toHaveTextContent(SECOND);
  expect(within(other!).queryByRole("button")).not.toBeInTheDocument();
  expect(
    within(own!).getByRole("button", { name: "Leave this identity" })
  ).toHaveAccessibleDescription("This wallet can leave by signing for itself.");
  expect(screen.getByText(/^Both wallets sign\./)).toHaveTextContent(
    /Add only a wallet you control: it signs for your identity on its own, and once it is long-standing it can add or remove wallets too\.$/
  );
});

it("finds this wallet's row wherever it is and however its letters are cased", async () => {
  renderWallets([
    SECOND,
    IDENTITY_WALLET.replace(/[a-f]/g, (letter) => letter.toUpperCase()),
  ]);
  await screen.findByRole("button", { name: "Leave this identity" });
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
      await screen.findByRole("button", { name: "Leave this identity" })
    );
    // Short paragraphs: what leaving does, then what comes after.
    expect(
      await screen.findByText(
        "Once this wallet leaves, it no longer signs for your identity, and it can't join another identity or create one until Nov 26, 2026, 12:00 PM UTC. It can rejoin yours at any time. Its NFTs stop counting toward your identity's TDH; if the REP or NIC you have given then adds up to more than your TDH, the 6529 Network scales your ratings down."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Afterwards, manage your identity from one of its other wallets. This browser's key, if it is on, keeps signing for your identity until you turn it off."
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
  fireEvent.click(
    await screen.findByRole("button", { name: "Leave this identity" })
  );
  expect(
    await screen.findByText(
      "Once this wallet leaves, it no longer signs for your identity. It can rejoin yours at any time. Its NFTs stop counting toward your identity's TDH; if the REP or NIC you have given then adds up to more than your TDH, the 6529 Network scales your ratings down."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Afterwards, manage your identity from one of its other wallets. This browser's key, if it is on, keeps signing for your identity until you turn it off."
    )
  ).toBeInTheDocument();
});

it("checks the new wallet on the chain before anything is signed", async () => {
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: `0x${"0c".repeat(32)}`,
  });
  renderWallets([IDENTITY_WALLET]);
  fireEvent.change(await screen.findByLabelText("Wallet address"), {
    target: { value: JOINING_WALLET },
  });
  expect(
    await screen.findByText(
      "That wallet belongs to another identity. It has to leave that identity first."
    )
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Add wallet" })).toBeDisabled();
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
  fireEvent.change(await screen.findByLabelText("Wallet address"), {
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
  // Named where that wallet signs, not "this page": the identity page shows
  // a wallet outside the identity no join.
  expect(
    await screen.findByText(
      /^Waiting for 0x000000…0000bb to sign, until .+\. Sign in to 6529\.io with that wallet and open your identity on the 6529 Network\.$/
    )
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
  fireEvent.change(await screen.findByLabelText("Wallet address"), {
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
  fireEvent.change(await screen.findByLabelText("Wallet address"), {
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
  const input = await screen.findByLabelText("Wallet address");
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

/** A made-up third wallet, for a policy of three. */
const THIRD_WALLET = `0x${"3d".repeat(20)}`;

/**
 * A policy read as the identity page passes it: members, all bound unless
 * named in `unbound`, those that approve alone, and a waiting change's.
 */
const readPolicy = (
  joinsAlone: readonly string[],
  members: readonly string[] = [IDENTITY_WALLET, OTHER_WALLET],
  waitingNames: readonly string[] = [],
  unbound: readonly string[] = []
): PolicyGate => ({
  status: "read",
  inForce: true,
  joinsAlone: joinsAlone.map((item) => item.toLowerCase()),
  members: members.map((address) => ({
    address: address.toLowerCase(),
    bound: !unbound.includes(address),
  })),
  waitingNames: waitingNames.map((item) => item.toLowerCase()),
});

/** A policy read that finds no policy in force. */
const NO_POLICY_READ: PolicyGate = {
  status: "read",
  inForce: false,
  joinsAlone: [],
  members: [],
  waitingNames: [],
};

/** A wallet as the identity page's Each wallet rows show it. */
const short = (wallet: string) => `${wallet.slice(0, 6)}…${wallet.slice(-4)}`;

describe("under the identity control rule", () => {
  const typeFreeWallet = async () => {
    gateway["getWalletMembership"]!.mockResolvedValue({
      wallet: JOINING_WALLET,
      principalId: null,
      leftAt: null,
    });
    fireEvent.change(await screen.findByLabelText("Wallet address"), {
      target: { value: JOINING_WALLET },
    });
    await screen.findByText("That wallet can join.");
  };

  it("says on Add a wallet, before signing, the day the new wallet joins with two long-standing wallets", async () => {
    jest.useFakeTimers({
      now: Date.UTC(2026, 11, 7, 20, 30),
      doNotFake: ["queueMicrotask"],
    });
    try {
      gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
      gateway["draft"]!.mockResolvedValue(joinDraft());
      (draftOperation as jest.Mock).mockImplementation(
        jest.requireActual("@/lib/chain-identity/operation").draftOperation
      );
      renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
      expect(
        await screen.findByText(
          "Your identity has 2 long-standing wallets, so a wallet you add here waits 7 days after the join goes through. It joins after 00:00 UTC the day after that, on December 15, 2026 at the earliest. Until 23:59 UTC the day before, any long-standing wallet of your identity can cancel the join here."
        )
      ).toBeInTheDocument();
      expect(gateway["getIdentityControl"]).toHaveBeenCalledWith(
        JOIN_PRINCIPAL,
        expect.anything()
      );
      await typeFreeWallet();
      fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
      expect(
        await screen.findByText(
          "You sign first, with this wallet. Then 0x000000…0000bb signs. It joins your identity on December 15, 2026 at the earliest, after 00:00 UTC, unless a long-standing wallet cancels it first or it can no longer apply then."
        )
      ).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("adds at once with one long-standing wallet, and says no wait", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing: "senior" },
          { wallet: OTHER_WALLET, standing: "probation" },
        ],
        seniors: 1,
        atOnceSigners: 1,
      })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    await typeFreeWallet();
    expect(screen.getByRole("button", { name: "Add wallet" })).toBeEnabled();
    // No wait is claimed: the only words naming long-standing wallets are
    // the section's line about adding or removing one, and what a new
    // wallet can do once it is long-standing.
    expect(screen.getAllByText(/long-standing/)).toEqual([
      screen.getByText((text) =>
        text.startsWith("Each wallet signs on its own")
      ),
      screen.getByText((text) => text.startsWith("Both wallets sign.")),
    ]);
  });

  it("won't start a join from a wallet that isn't long-standing", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing: "probation" },
          { wallet: OTHER_WALLET, standing: "senior" },
        ],
        seniors: 1,
        atOnceSigners: 1,
      })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    expect(
      await screen.findByText(
        "This wallet is too new to start a change. Start it from one of your identity's long-standing wallets."
      )
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Wallet address")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Add wallet" })
    ).not.toBeInTheDocument();
  });

  it("won't start a third waiting change from this wallet", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        pending: [1, 2].map((n) =>
          waitingChange({
            changeId: `0x${String(n).padStart(64, "0")}`,
            proposer: IDENTITY_WALLET,
          })
        ),
      })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    expect(
      await screen.findByText(
        "This wallet already has 2 changes waiting, the most one wallet can have. Add a wallet from another long-standing wallet, or once one of these changes has ended."
      )
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Wallet address")).not.toBeInTheDocument();
  });

  it("lists the identity's waiting changes from the control read", async () => {
    // 8 December 2026, a week before the change applies: its Cancel shows
    // whatever day the test runs.
    jest.useFakeTimers({
      now: Date.UTC(2026, 11, 8),
      doNotFake: ["queueMicrotask"],
    });
    try {
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ pending: [waitingChange()] })
      );
      renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
      expect(
        await screen.findByRole("heading", { name: "Waiting changes" })
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC. Started by 0x000000…0000cc."
        )
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Cancel change" })
      ).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("says nothing of the rule for an identity with signing rules", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        decides: false,
        policyInForce: true,
        pending: [waitingChange()],
      })
    );
    // This wallet approves a new wallet alone under the policy.
    renderWallets(
      [IDENTITY_WALLET, OTHER_WALLET],
      DAY,
      undefined,
      undefined,
      readPolicy([IDENTITY_WALLET])
    );
    await typeFreeWallet();
    expect(screen.getByRole("button", { name: "Add wallet" })).toBeEnabled();
    expect(
      screen.queryByText(/long-standing|too new|changes waiting/)
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Waiting changes" })
    ).not.toBeInTheDocument();
  });

  it("marks the identity's long-standing wallets in the list", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing: "senior" },
          { wallet: OTHER_WALLET, standing: "probation" },
        ],
        seniors: 1,
        atOnceSigners: 1,
      })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    const rows = within(screen.getAllByRole("list")[0]!).getAllByRole(
      "listitem"
    );
    await waitFor(() => expect(rows[0]).toHaveTextContent("Long-standing"));
    expect(rows[0]).toHaveTextContent("This wallet");
    expect(rows[1]).not.toHaveTextContent("Long-standing");
    // Only the address breaks anywhere: a tag stays whole, never
    // "Long-s" on one line and "tanding" on the next.
    const tags = rows[0]!.querySelectorAll("[data-wallet-tag]");
    expect([...tags].map((tag) => tag.textContent)).toEqual([
      "This wallet",
      "Long-standing",
    ]);
    for (const tag of tags) {
      expect(tag).toHaveClass("tw-whitespace-nowrap");
      expect(tag.closest(".tw-break-all")).toBeNull();
    }
  });

  it("lists each wallet whole, under Wallets, with its tags, unless asked to be compact", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing: "senior" },
          { wallet: OTHER_WALLET, standing: "senior" },
        ],
        seniors: 2,
        atOnceSigners: 1,
      })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    expect(
      screen.getByRole("heading", { level: 2, name: "Wallets" })
    ).toBeInTheDocument();
    const rows = within(screen.getAllByRole("list")[0]!).getAllByRole(
      "listitem"
    );
    await waitFor(() => expect(rows[1]).toHaveTextContent("Long-standing"));
    expect(rows[0]).toHaveTextContent(IDENTITY_WALLET);
    expect(rows[1]).toHaveTextContent(OTHER_WALLET);
    expect(rows[0]).toHaveTextContent("This wallet");
  });

  it("compact: names each wallet short under the page's heading, and tags only the wallets the page doesn't list", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing: "senior" },
          { wallet: OTHER_WALLET, standing: "senior" },
        ],
        seniors: 2,
        atOnceSigners: 1,
      })
    );
    renderWallets(
      [IDENTITY_WALLET, OTHER_WALLET],
      DAY,
      undefined,
      // The page lists this wallet with its tags; not the other one.
      {
        heading: "Add or remove wallets",
        listedElsewhere: [IDENTITY_WALLET.toUpperCase().replace("0X", "0x")],
      }
    );
    expect(
      screen.getByRole("heading", { level: 2, name: "Add or remove wallets" })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { level: 2, name: "Wallets" })
    ).not.toBeInTheDocument();
    const rows = within(screen.getAllByRole("list")[0]!).getAllByRole(
      "listitem"
    );
    // The wallet not on the page's list keeps its tag here.
    await waitFor(() => expect(rows[1]).toHaveTextContent("Long-standing"));
    expect(rows[0]).not.toHaveTextContent(IDENTITY_WALLET);
    // The same short form as the page's Each wallet rows: 0x1234…abcd.
    expect(rows[0]).toHaveTextContent(short(IDENTITY_WALLET));
    expect(rows[1]).toHaveTextContent(short(OTHER_WALLET));
    // A short form never breaks: on a narrow phone, never "0x1234…ab" on
    // one line and "cd" beside Leave this identity.
    for (const [at, wallet] of [IDENTITY_WALLET, OTHER_WALLET].entries()) {
      const address = within(rows[at]!).getByText(short(wallet));
      expect(address).toHaveClass("tw-whitespace-nowrap");
      expect(address).not.toHaveClass("tw-break-all");
    }
    expect(rows[0]!.querySelector("[data-wallet-tag]")).toBeNull();
    const leave = within(rows[0]!).getByRole("button", {
      name: "Leave this identity",
    });
    const hint = "This wallet can leave by signing for itself.";
    expect(within(rows[0]!).getByText(hint)).toBeInTheDocument();
    expect(leave).toHaveAccessibleDescription(hint);
    expect(screen.getByText("Both wallets sign.")).toBeInTheDocument();
    expect(screen.getByLabelText("Wallet address")).toHaveAccessibleDescription(
      /Add only a wallet you control:.*This wallet signs first\./
    );
    const steps = within(
      screen.getByText("This wallet signs first.").closest("ol")!
    );
    expect(
      steps.getByRole("link", { name: "your identity on the 6529 Network" })
    ).toHaveAttribute("href", "/network/identity");
    expect(
      screen.getByText("Add only a wallet you control:")
    ).toBeInTheDocument();
  });

  it.each([
    [
      "under a policy in force, its rules",
      { decides: false, policyInForce: true },
      "Your signing rules say which of these wallets sign. Your identity always keeps at least one wallet.",
    ],
    [
      "while the wallets' standing decides, each wallet but long-standing ones for changes",
      { decides: true, policyInForce: false },
      "Each wallet signs on its own, but adding or removing another wallet needs your long-standing wallets. Your identity always keeps at least one wallet.",
    ],
    [
      "with neither rules nor standing deciding, any wallet",
      { controlRule: false, decides: false, policyInForce: false },
      "Any of these wallets can sign for your identity. Your identity always keeps at least one wallet.",
    ],
  ])("compact: says who signs, %s", async (_case, read, words) => {
    gateway["getIdentityControl"]!.mockResolvedValue(controlRead(read));
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, undefined, {
      heading: "Add or remove wallets",
      listedElsewhere: [],
    });
    await waitFor(() =>
      expect(gateway["getIdentityControl"]).toHaveBeenCalled()
    );
    // Once the control read is in.
    await act(async () => {});
    expect(await screen.findByText(words)).toBeInTheDocument();
  });

  it.each([
    [
      "under a policy in force",
      { decides: false, policyInForce: true },
      "Your signing rules say which of these wallets sign.",
      "Your signing rules say which of your wallets approve a new wallet, and the new wallet signs too.",
    ],
    [
      "while seniority decides",
      { decides: true, policyInForce: false },
      "Each wallet signs on its own, but adding or removing another wallet needs your long-standing wallets.",
      "Both wallets sign. This wallet signs first.",
    ],
  ])(
    "says who signs and who approves a new wallet, %s",
    async (_case, read, body, add) => {
      gateway["getIdentityControl"]!.mockResolvedValue(controlRead(read));
      // This wallet approves a new wallet alone under the policy; with
      // none, the policy read says so too.
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        read.policyInForce ? readPolicy([IDENTITY_WALLET]) : NO_POLICY_READ
      );
      expect(
        await screen.findByText((text) => text.startsWith(body))
      ).toBeInTheDocument();
      // Add a wallet's words wait on the control read too.
      expect(
        await screen.findByText((text) => text.startsWith(add))
      ).toBeInTheDocument();
      if (read.policyInForce) {
        expect(
          screen.queryByText((text) =>
            text.includes("as its other wallets can")
          )
        ).not.toBeInTheDocument();
      }
    }
  );

  const NEEDS_RULES =
    "Your signing rules decide who approves a new wallet. This page can't collect those approvals yet.";
  it.each([
    [
      "a policy, and this wallet approves alone",
      true,
      readPolicy([IDENTITY_WALLET]),
      "form",
    ],
    [
      "a policy, and this wallet needs others",
      true,
      readPolicy([OTHER_WALLET]),
      "line",
    ],
    ["a policy, and no wallet approves alone", true, readPolicy([]), "line"],
    ["a policy, and no policy read given", true, undefined, "line"],
    ["no policy", false, undefined, "today"],
  ] as const)(
    "offers Add a wallet as the rules allow: %s",
    async (_case, policyInForce, policyRead, shown) => {
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ decides: !policyInForce, policyInForce })
      );
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        policyRead
      );
      await waitFor(() =>
        expect(gateway["getIdentityControl"]).toHaveBeenCalled()
      );
      const underRules = (text: string) =>
        text.startsWith("Your signing rules say which of your wallets approve");
      if (shown === "line") {
        expect(await screen.findByText(NEEDS_RULES)).toBeInTheDocument();
        expect(
          screen.queryByLabelText("Wallet address")
        ).not.toBeInTheDocument();
        expect(screen.queryByText(underRules)).not.toBeInTheDocument();
        expect(
          screen.queryByText((text) => text.startsWith("Both wallets sign."))
        ).not.toBeInTheDocument();
        return;
      }
      expect(
        await screen.findByText(
          shown === "form"
            ? underRules
            : (text: string) => text.startsWith("Both wallets sign.")
        )
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Wallet address")).toBeInTheDocument();
      expect(screen.queryByText(NEEDS_RULES)).not.toBeInTheDocument();
    }
  );

  it.each([
    ["no signing rules", false, undefined],
    [
      "signing rules this wallet meets alone",
      true,
      readPolicy([IDENTITY_WALLET]),
    ],
  ] as const)(
    "sends the new wallet, under %s, to sign on its identity on the 6529 chain",
    async (_case, policyInForce, policyRead) => {
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ decides: !policyInForce, policyInForce })
      );
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        policyRead
      );
      const link = await screen.findByRole("link", {
        name: "your identity on the 6529 Network",
      });
      // Not the identity page: it shows a wallet outside the identity no
      // join to sign.
      expect(link).toHaveAttribute("href", "/network/identity");
      expect(link.closest("p")).toHaveTextContent(
        "open your identity on the 6529 Network and sign there."
      );
      expect(screen.queryByText(/this page/)).not.toBeInTheDocument();
    }
  );

  it("shows no Add a wallet form under a policy while the policy is read", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ decides: false, policyInForce: true })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, undefined, undefined, {
      status: "reading",
    });
    await waitFor(() =>
      expect(gateway["getIdentityControl"]).toHaveBeenCalled()
    );
    // The policy read decides the words too: until it is in, only what
    // always holds.
    await act(async () => {});
    expect(
      screen.getByText("Your identity always keeps at least one wallet.")
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Wallet address")).not.toBeInTheDocument();
    expect(screen.queryByText(NEEDS_RULES)).not.toBeInTheDocument();
  });

  // One line per section for each failure: "or leave" only where the
  // failed read holds Leave back, and then under the wallets.
  it.each([
    [
      "the control read only: Leave stays, decided by the policy read",
      "control",
      readPolicy([IDENTITY_WALLET]),
      UNREAD_ADD,
      true,
    ],
    [
      "the policy read only",
      "policy",
      { status: "error" } as PolicyGate,
      UNREAD_LEAVE,
      false,
    ],
    [
      "both reads",
      "both",
      { status: "error" } as PolicyGate,
      UNREAD_LEAVE,
      false,
    ],
  ] as const)(
    "says once that a read failed, when %s fails",
    async (_case, failed, policyRead, line, leaveOffered) => {
      if (failed === "policy") {
        gateway["getIdentityControl"]!.mockResolvedValue(
          controlRead({ decides: false, policyInForce: true })
        );
      } else {
        gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
      }
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        policyRead
      );
      const shown = await screen.findByText(line);
      expectOneReadLine();
      expectAddHeldBack();
      expect(screen.queryByText(NEEDS_RULES)).not.toBeInTheDocument();
      if (leaveOffered) {
        // Leaving itself is never a control change: the policy read decides.
        expect(shown).not.toHaveAttribute("id");
        expect(addHeading()).toBeInTheDocument();
        expect(
          screen.getByRole("button", { name: "Leave this identity" })
        ).toHaveAccessibleDescription(
          "Your signing rules let this wallet leave by signing for itself."
        );
      } else {
        expect(shown).toHaveAttribute("id", "chain-identity-leave-hint");
        expect(
          screen.queryByRole("button", { name: "Leave this identity" })
        ).not.toBeInTheDocument();
        // The leave line says adding waits: no empty Add a wallet heading.
        expect(addHeading()).not.toBeInTheDocument();
      }
    }
  );

  it.each([
    ["the identity's last wallet", [IDENTITY_WALLET]],
    ["a wallet that isn't one of the identity's", [OTHER_WALLET, THIRD_WALLET]],
  ])(
    "says adding waits, without leaving, for %s when a read fails",
    async (_case, wallets) => {
      gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
      renderWallets([...wallets], DAY, undefined, undefined, {
        status: "error",
      });
      expect(await screen.findByText(UNREAD_ADD)).not.toHaveAttribute("id");
      expectOneReadLine();
      expectAddHeldBack();
      expect(addHeading()).toBeInTheDocument();
    }
  );

  it.each([
    [
      "the policy read says no rules while the control read is still out",
      () => new Promise<never>(() => {}),
      NO_POLICY_READ,
      true,
    ],
    [
      "the policy read is still out",
      () =>
        Promise.resolve(controlRead({ decides: true, policyInForce: false })),
      { status: "reading" } as PolicyGate,
      false,
    ],
  ] as const)(
    "shows only the checking line in Add a wallet while %s",
    async (_case, answer, policyRead, leaveOffered) => {
      gateway["getIdentityControl"]!.mockImplementation(answer);
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        policyRead
      );
      expect(await screen.findByText(CHECKING_READS)).toBeInTheDocument();
      await act(async () => {});
      expectAddHeldBack();
      expect(
        screen.queryByRole("button", { name: "Leave this identity" }) !== null
      ).toBe(leaveOffered);
    }
  );

  it("withdraws an open Add confirm, its fee and Sign, when a later read fails", async () => {
    gateway["draft"]!.mockResolvedValue(joinDraft());
    (draftOperation as jest.Mock).mockImplementation(
      jest.requireActual("@/lib/chain-identity/operation").draftOperation
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, client);
    await typeFreeWallet();
    fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
    expect(await screen.findByText(/^Fee:/)).toBeInTheDocument();
    const frames = await failUnderConfirm(client);
    expect(await screen.findByText(UNREAD_LEAVE)).toBeInTheDocument();
    // Not even the first frame that says the read failed shows the fee or
    // Sign, and a press then signs nothing.
    expect(frames.some((frame) => frame.unread)).toBe(true);
    expect(
      frames.filter((frame) => frame.unread && frame.kind === "confirm")
    ).toEqual([]);
    expectAddHeldBack();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("gives a started join's row a later failed control read as failed, not the cached read", async () => {
    startedJoins.save({
      txId: `0x${"5a".repeat(32)}`,
      principalId: JOIN_PRINCIPAL,
      identityWallet: IDENTITY_WALLET,
      joiningWallet: JOINING_WALLET,
      expiresAtMs: Date.now() + DAY,
    });
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, client);
    await waitFor(() => expect(mockStartedRows.at(-1)).toBe("ready"));
    gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
    await act(async () => {
      await client.refetchQueries();
    });
    expect(await screen.findByText(UNREAD_LEAVE)).toBeInTheDocument();
    expect(mockStartedRows.at(-1)).toBe("failed");
    // The row still stands under Add a wallet's heading.
    expect(addHeading()).toBeInTheDocument();
  });

  it("never shows a draft that was still preparing as a confirm once a read fails", async () => {
    let answer: (draft: ReturnType<typeof joinDraft>) => void = () => undefined;
    gateway["draft"]!.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    (draftOperation as jest.Mock).mockImplementation(
      jest.requireActual("@/lib/chain-identity/operation").draftOperation
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, client);
    await typeFreeWallet();
    fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
    await waitFor(() => expect(gateway["draft"]).toHaveBeenCalled());
    const frames = await failUnderConfirm(client);
    expect(await screen.findByText(UNREAD_LEAVE)).toBeInTheDocument();
    const from = mockStatusFrames.length;
    await act(async () => answer(joinDraft()));
    expect(
      [...frames, ...mockStatusFrames.slice(from)].filter(
        (frame) => frame.unread && frame.kind === "confirm"
      )
    ).toEqual([]);
    expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it("keeps an open Leave confirm when only the control read fails later, since the policy read decides leaving", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ decides: false, policyInForce: true })
    );
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderWallets(
      [IDENTITY_WALLET, OTHER_WALLET],
      DAY,
      client,
      undefined,
      readPolicy([IDENTITY_WALLET])
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Leave this identity" })
    );
    expect(await screen.findByText(/^Fee:/)).toBeInTheDocument();
    gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
    await act(async () => {
      await client.refetchQueries();
    });
    expect(await screen.findByText(UNREAD_ADD)).toBeInTheDocument();
    expect(screen.getByText(/^Fee:/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign with wallet" })
    ).toBeInTheDocument();
  });

  it("withdraws an open Leave confirm, its fee and Sign, when a later read fails", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, client);
    fireEvent.click(
      await screen.findByRole("button", { name: "Leave this identity" })
    );
    expect(await screen.findByText(/^Fee:/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign with wallet" })
    ).toBeInTheDocument();
    const frames = await failUnderConfirm(client);
    expect(await screen.findByText(UNREAD_LEAVE)).toBeInTheDocument();
    expect(frames.some((frame) => frame.unread)).toBe(true);
    expect(
      frames.filter((frame) => frame.unread && frame.kind === "confirm")
    ).toEqual([]);
    expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText((text) => text.startsWith("Once this wallet leaves"))
    ).not.toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
  });

  const LEAVE_NEEDS_RULES =
    "Your signing rules decide who approves this wallet leaving. This page can't collect those approvals yet.";
  it.each([
    [
      "a member that approves alone, which no waiting change names",
      readPolicy([IDENTITY_WALLET]),
      true,
    ],
    [
      "a member that approves alone, which a waiting change also names",
      readPolicy([IDENTITY_WALLET], undefined, [IDENTITY_WALLET]),
      true,
    ],
    [
      "a member of a 2 of 3 rule, which needs others",
      readPolicy([], [IDENTITY_WALLET, OTHER_WALLET, THIRD_WALLET]),
      false,
    ],
    [
      "a wallet no rule names",
      readPolicy([OTHER_WALLET], [OTHER_WALLET, THIRD_WALLET]),
      true,
    ],
    [
      "a wallet only a waiting change names",
      readPolicy([OTHER_WALLET], [OTHER_WALLET], [IDENTITY_WALLET]),
      false,
    ],
    ["no policy read given", undefined, false],
  ] as const)(
    "under a policy, offers Leave only where this wallet's signature does: %s",
    async (_case, policyRead, offered) => {
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ decides: false, policyInForce: true })
      );
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        policyRead
      );
      await waitFor(() =>
        expect(gateway["getIdentityControl"]).toHaveBeenCalled()
      );
      if (offered) {
        expect(
          await screen.findByRole("button", { name: "Leave this identity" })
        ).toBeInTheDocument();
        expect(screen.queryByText(LEAVE_NEEDS_RULES)).not.toBeInTheDocument();
        return;
      }
      expect(await screen.findByText(LEAVE_NEEDS_RULES)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Leave this identity" })
      ).not.toBeInTheDocument();
    }
  );

  /**
   * Gives the open section a new policy read, pressing its confirm in the
   * first frame that says the rules need other approvals, and returns the
   * frames painted since.
   */
  async function refuseUnderConfirm(
    view: ReturnType<typeof renderWallets>,
    wallets: string[],
    policyRead: PolicyGate
  ) {
    const from = mockStatusFrames.length;
    mockPressInRefusedFrame = true;
    try {
      view.rerender(walletsSection(wallets, DAY, undefined, policyRead));
      // Lets a press that went through reach the signer.
      await act(async () => {});
    } finally {
      mockPressInRefusedFrame = false;
    }
    return mockStatusFrames.slice(from);
  }

  /** In no frame that says the rules need others is the confirm open. */
  function expectNoRefusedConfirm(
    frames: { kind: string; refused: boolean }[]
  ) {
    expect(frames.some((frame) => frame.refused)).toBe(true);
    expect(
      frames.filter((frame) => frame.refused && frame.kind === "confirm")
    ).toEqual([]);
  }

  it("withdraws an open Leave confirm, its fee and Sign, when a new policy read needs other wallets to approve", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ decides: false, policyInForce: true })
    );
    const wallets = [IDENTITY_WALLET, OTHER_WALLET];
    const alone = readPolicy([IDENTITY_WALLET]);
    const view = renderWallets(wallets, DAY, undefined, undefined, alone);
    fireEvent.click(
      await screen.findByRole("button", { name: "Leave this identity" })
    );
    expect(await screen.findByText(/^Fee:/)).toBeInTheDocument();
    // A 2 of 3 rule: this wallet's signature alone no longer does.
    const frames = await refuseUnderConfirm(
      view,
      wallets,
      readPolicy([], [IDENTITY_WALLET, OTHER_WALLET, THIRD_WALLET])
    );
    expect(screen.getByText(LEAVE_NEEDS_RULES)).toBeInTheDocument();
    expectNoRefusedConfirm(frames);
    expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
    // Withdrawn, not only hidden: once the rules allow it again, leaving
    // starts over.
    view.rerender(walletsSection(wallets, DAY, undefined, alone));
    expect(
      await screen.findByRole("button", { name: "Leave this identity" })
    ).toBeEnabled();
    expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
  });

  it("withdraws an open Add confirm, its fee and Sign, when a new policy read needs other wallets to approve", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ decides: false, policyInForce: true })
    );
    gateway["draft"]!.mockResolvedValue(joinDraft());
    (draftOperation as jest.Mock).mockImplementation(
      jest.requireActual("@/lib/chain-identity/operation").draftOperation
    );
    const wallets = [IDENTITY_WALLET, OTHER_WALLET];
    const alone = readPolicy([IDENTITY_WALLET]);
    const view = renderWallets(wallets, DAY, undefined, undefined, alone);
    await typeFreeWallet();
    fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
    expect(await screen.findByText(/^Fee:/)).toBeInTheDocument();
    // Another wallet approves alone now; this one needs others.
    const frames = await refuseUnderConfirm(
      view,
      wallets,
      readPolicy([OTHER_WALLET])
    );
    expect(screen.getByText(NEEDS_RULES)).toBeInTheDocument();
    expectNoRefusedConfirm(frames);
    expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
    view.rerender(walletsSection(wallets, DAY, undefined, alone));
    expect(
      await screen.findByRole("button", { name: "Add wallet" })
    ).toBeEnabled();
    expect(screen.queryByText(/^Fee:/)).not.toBeInTheDocument();
  });

  it("shows no Leave while the policy is read", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ decides: false, policyInForce: true })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, undefined, undefined, {
      status: "reading",
    });
    await waitFor(() =>
      expect(gateway["getIdentityControl"]).toHaveBeenCalled()
    );
    await act(async () => {});
    expect(
      screen.getByText("Your identity always keeps at least one wallet.")
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Leave this identity" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(LEAVE_NEEDS_RULES)).not.toBeInTheDocument();
  });

  const RULES_CHANGE =
    "Leaving changes your signing rules. Until you set new ones, each change they cover needs every wallet they name that stays. A rules change or recovery waiting to take effect is dropped.";
  it.each([
    [
      "a member, with another member staying",
      readPolicy([IDENTITY_WALLET]),
      RULES_CHANGE,
    ],
    [
      "a member a waiting change also names",
      readPolicy([IDENTITY_WALLET], undefined, [IDENTITY_WALLET]),
      RULES_CHANGE,
    ],
    [
      "the last bound member",
      readPolicy([IDENTITY_WALLET], undefined, [], [OTHER_WALLET]),
      "Leaving ends your signing rules. Each wallet then signs on its own, but adding or removing another wallet needs your long-standing wallets. A rules change or recovery waiting to take effect is dropped.",
    ],
    [
      "a wallet no rule names",
      readPolicy([OTHER_WALLET], [OTHER_WALLET, THIRD_WALLET]),
      null,
    ],
  ] as const)(
    "says before leaving what it does to the signing rules: %s",
    async (_case, policyRead, words) => {
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ decides: false, policyInForce: true })
      );
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        policyRead
      );
      // Once the control read is in, the hint says the rules let it leave.
      await screen.findByText((text) =>
        text.startsWith("Your signing rules let this wallet leave")
      );
      fireEvent.click(
        screen.getByRole("button", { name: "Leave this identity" })
      );
      const effect = await screen.findByText((text) =>
        text.startsWith("Once this wallet leaves")
      );
      if (words === null) {
        expect(
          screen.queryByText((text) => text.startsWith("Leaving "))
        ).not.toBeInTheDocument();
        expect(effect.textContent).not.toContain("signing rules");
      } else {
        // Its own paragraph, first.
        const rulesLine = screen.getByText(words);
        expect(rulesLine.tagName).toBe("P");
        expect(
          rulesLine.compareDocumentPosition(effect) &
            Node.DOCUMENT_POSITION_FOLLOWING
        ).toBeTruthy();
      }
    }
  );

  // While this section's control read is still out, failed or found no
  // identity, the page's own policy read still decides Leave and the words.
  it.each([
    ["still out", () => new Promise<never>(() => {})],
    ["failed", () => Promise.reject(new Error("down"))],
    ["empty", () => Promise.resolve(null)],
  ] as const)(
    "decides Leave from the policy read while the control read is %s",
    async (_case, answer) => {
      gateway["getIdentityControl"]!.mockImplementation(answer);
      // A 2 of 3 policy that names this wallet: it doesn't leave alone.
      renderWallets(
        [IDENTITY_WALLET, OTHER_WALLET],
        DAY,
        undefined,
        undefined,
        readPolicy([], [IDENTITY_WALLET, OTHER_WALLET, THIRD_WALLET])
      );
      expect(await screen.findByText(LEAVE_NEEDS_RULES)).toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Leave this identity" })
      ).not.toBeInTheDocument();
      expect(
        screen.getByText(
          "Your signing rules say which of these wallets sign. Your identity always keeps at least one wallet."
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByText((text) => text.startsWith("Any of these wallets"))
      ).not.toBeInTheDocument();
    }
  );

  // With no policy read given, as on /network/identity, a missing control
  // read leaves it unknown: no Leave, and only what always holds.
  it.each([
    ["still out", () => new Promise<never>(() => {}), CHECKING_READS],
    ["failed", () => Promise.reject(new Error("down")), UNREAD_LEAVE],
    ["empty", () => Promise.resolve(null), UNREAD_LEAVE],
  ] as const)(
    "offers no Leave or Add and says only what always holds while the control read is %s",
    async (_case, answer, line) => {
      gateway["getIdentityControl"]!.mockImplementation(answer);
      renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
      expect(
        await screen.findByText(
          "Your identity always keeps at least one wallet."
        )
      ).toBeInTheDocument();
      await waitFor(() =>
        expect(gateway["getIdentityControl"]).toHaveBeenCalled()
      );
      expect(await screen.findByText(line)).toBeInTheDocument();
      expectAddHeldBack();
      expect(
        screen.queryByRole("button", { name: "Leave this identity" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText((text) => text.startsWith("Any of these wallets"))
      ).not.toBeInTheDocument();
      // Checking shows under Add a wallet; a failed read's one line under
      // the wallets says adding waits, so no empty heading stands below it.
      if (line === CHECKING_READS) {
        expect(addHeading()).toBeInTheDocument();
      } else {
        expect(addHeading()).not.toBeInTheDocument();
      }
    }
  );

  it("asks for a failed control read again in a moment, as it says", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
      renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
      await act(async () => {});
      expect(gateway["getIdentityControl"]).toHaveBeenCalledTimes(1);
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ decides: true, policyInForce: false })
      );
      await act(async () => {
        jest.advanceTimersByTime(10_000);
      });
      expect(gateway["getIdentityControl"]).toHaveBeenCalledTimes(2);
      expect(
        await screen.findByRole("button", { name: "Leave this identity" })
      ).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
    }
  });

  it("says only what always holds while the policy read is out", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ decides: true, policyInForce: false })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, undefined, undefined, {
      status: "reading",
    });
    await waitFor(() =>
      expect(gateway["getIdentityControl"]).toHaveBeenCalled()
    );
    await act(async () => {});
    expect(
      screen.getByText("Your identity always keeps at least one wallet.")
    ).toBeInTheDocument();
  });

  it("says no wallet can start a change while none is long-standing", async () => {
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        wallets: [
          { wallet: IDENTITY_WALLET, standing: "junior" },
          { wallet: OTHER_WALLET, standing: "probation" },
        ],
        seniors: 0,
        atOnceSigners: null,
      })
    );
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    expect(
      await screen.findByText(
        "None of your identity's wallets is long-standing yet, so no wallet can start a change until one is."
      )
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Wallet address")).not.toBeInTheDocument();
  });

  it("shows only the checking line in Add a wallet while the control read is still out, then the form", async () => {
    let answer: (read: ReturnType<typeof controlRead>) => void = () =>
      undefined;
    gateway["getIdentityControl"]!.mockReturnValue(
      new Promise((resolve) => {
        answer = resolve;
      })
    );
    gateway["getWalletMembership"]!.mockResolvedValue({
      wallet: JOINING_WALLET,
      principalId: null,
      leftAt: null,
    });
    renderWallets([IDENTITY_WALLET]);
    expect(await screen.findByText(CHECKING_READS)).toBeInTheDocument();
    expectAddHeldBack();
    await act(async () =>
      answer(
        controlRead({
          wallets: [{ wallet: IDENTITY_WALLET, standing: "senior" }],
          seniors: 1,
          atOnceSigners: 1,
        })
      )
    );
    fireEvent.change(await screen.findByLabelText("Wallet address"), {
      target: { value: JOINING_WALLET },
    });
    expect(
      await screen.findByText("That wallet can join.")
    ).toBeInTheDocument();
    expect(screen.queryByText(CHECKING_READS)).not.toBeInTheDocument();
  });

  it("starts nothing when the control read fails, and says so once", async () => {
    gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
    renderWallets([IDENTITY_WALLET, OTHER_WALLET]);
    expect(await screen.findByText(UNREAD_LEAVE)).toHaveAttribute(
      "id",
      "chain-identity-leave-hint"
    );
    expectOneReadLine();
    expectAddHeldBack();
  });

  it("starts nothing while a later control read fails, keeps the earlier read on screen, and offers Add again once a read succeeds", async () => {
    const read = controlRead({
      wallets: [
        { wallet: IDENTITY_WALLET, standing: "senior" },
        { wallet: OTHER_WALLET, standing: "probation" },
      ],
      seniors: 1,
      atOnceSigners: 1,
    });
    gateway["getIdentityControl"]!.mockResolvedValue(read);
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    renderWallets([IDENTITY_WALLET, OTHER_WALLET], DAY, client);
    await typeFreeWallet();
    expect(screen.getByRole("button", { name: "Add wallet" })).toBeEnabled();
    // The next read fails; the earlier one stays on screen.
    gateway["getIdentityControl"]!.mockRejectedValue(new Error("down"));
    await act(async () => {
      await client.refetchQueries();
    });
    expect(await screen.findByText(UNREAD_LEAVE)).toBeInTheDocument();
    expectOneReadLine();
    expectAddHeldBack();
    expect(
      screen.queryByRole("button", { name: "Leave this identity" })
    ).not.toBeInTheDocument();
    const rows = within(screen.getAllByRole("list")[0]!).getAllByRole(
      "listitem"
    );
    expect(rows[0]).toHaveTextContent("Long-standing");
    expect(mockRequestAuth).not.toHaveBeenCalled();
    expect(draftOperation).not.toHaveBeenCalled();
    expect(gateway["draft"]).not.toHaveBeenCalled();
    expect(chainRelay.hold).not.toHaveBeenCalled();
    // A read succeeds again: Add is back, the wallet still typed.
    gateway["getIdentityControl"]!.mockResolvedValue(read);
    await act(async () => {
      await client.refetchQueries();
    });
    expect(
      await screen.findByRole("button", { name: "Add wallet" })
    ).toBeEnabled();
    expect(screen.getByText("That wallet can join.")).toBeInTheDocument();
  });
});

describe("checked against the identity 6529.io shows as signed in", () => {
  const signerCheck = checkChainSigner as jest.Mock;
  const draft = draftOperation as jest.Mock;
  /** Leave, once the reads show it. */
  const leave = async () =>
    fireEvent.click(
      await screen.findByRole("button", { name: "Leave this identity" })
    );
  /** Types a wallet free to join, and waits until it can be added. */
  const readyToAdd = async () => {
    gateway["getWalletMembership"]!.mockResolvedValue({
      wallet: JOINING_WALLET,
      principalId: null,
      leftAt: null,
    });
    fireEvent.change(await screen.findByLabelText("Wallet address"), {
      target: { value: JOINING_WALLET },
    });
    await screen.findByText("That wallet can join.");
  };
  // Clicked in the test itself, just before it waits, so a refusal's
  // update lands inside that wait.
  const add = () =>
    fireEvent.click(screen.getByRole("button", { name: "Add wallet" }));
  /** The join's draft as the gateway gives it, checked as on the page. */
  const draftJoins = () => {
    gateway["draft"]!.mockResolvedValue(joinDraft());
    draft.mockImplementation(
      jest.requireActual("@/lib/chain-identity/operation").draftOperation
    );
  };

  it.each(REFUSALS)(
    "refuses leaving for %s, with nothing drafted or signed",
    async (_name, auth, account, reason) => {
      mockAuth = auth;
      mockAccount = account;
      renderWallets([IDENTITY_WALLET, SECOND]);
      await leave();
      expect(await screen.findByRole("alert")).toHaveTextContent(
        `Nothing changed. ${reason}`
      );
      expect(signerCheck).toHaveBeenCalledTimes(1);
      expect(draftOperation).not.toHaveBeenCalled();
      expect(mockSign).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("button", { name: "Sign with wallet" })
      ).not.toBeInTheDocument();
    }
  );

  it.each(REFUSALS)(
    "refuses adding a wallet for %s, with no sign-in prompt, draft or signature",
    async (_name, auth, account, reason) => {
      mockAuth = auth;
      mockAccount = account;
      renderWallets([IDENTITY_WALLET]);
      await readyToAdd();
      add();
      expect(await screen.findByRole("alert")).toHaveTextContent(
        `Nothing changed. ${reason}`
      );
      expect(signerCheck).toHaveBeenCalledTimes(1);
      expect(mockRequestAuth).not.toHaveBeenCalled();
      expect(draftOperation).not.toHaveBeenCalled();
      expect(gateway["draft"]).not.toHaveBeenCalled();
      expect(chainRelay.hold).not.toHaveBeenCalled();
      expect(mockSign).not.toHaveBeenCalled();
    }
  );

  it.each([
    ["its own identity", SIGNED_IN],
    ["the stand-in for a wallet it has no identity for", STAND_IN],
  ])(
    "lets the wallet leave when 6529.io shows %s, checked before the draft",
    async (_name, profile) => {
      mockAuth = signedInAs(profile);
      renderWallets([IDENTITY_WALLET, SECOND]);
      await leave();
      expect(
        await screen.findByRole("button", { name: "Sign with wallet" })
      ).toBeInTheDocument();
      expect(signerCheck).toHaveBeenCalledWith(expect.anything(), {
        wallet: IDENTITY_WALLET,
        identity: profile,
        loadingIdentity: false,
        actingAsProxy: false,
      });
      expect(signerCheck).toHaveReturnedWith(IDENTITY_WALLET);
      expect(signerCheck.mock.invocationCallOrder[0]).toBeLessThan(
        draft.mock.invocationCallOrder[0]!
      );
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          opType: "IDENTITY_REMOVE",
          principal: JOIN_PRINCIPAL,
        }),
        "IdentityRemove"
      );
    }
  );

  it.each([
    ["its own identity", SIGNED_IN],
    ["the stand-in for a wallet it has no identity for", STAND_IN],
  ])(
    "lets the wallet add a wallet when 6529.io shows %s, checked before the sign-in and the draft",
    async (_name, profile) => {
      mockAuth = signedInAs(profile);
      draftJoins();
      renderWallets([IDENTITY_WALLET]);
      await readyToAdd();
      add();
      expect(
        await screen.findByRole("button", { name: "Sign with wallet" })
      ).toBeInTheDocument();
      expect(signerCheck).toHaveReturnedWith(IDENTITY_WALLET);
      const checkedAt = signerCheck.mock.invocationCallOrder[0]!;
      expect(checkedAt).toBeLessThan(
        mockRequestAuth.mock.invocationCallOrder[0]!
      );
      expect(checkedAt).toBeLessThan(draft.mock.invocationCallOrder[0]!);
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          opType: "IDENTITY_JOIN",
          principal: JOIN_PRINCIPAL,
        }),
        "IdentityJoin"
      );
    }
  );

  describe("when 6529.io's identity for this wallet is out of date", () => {
    // 6529.io still files this wallet under another id, handle and primary
    // wallet. The section and its writes go by the node's identity for the
    // wallet; the check only asks that 6529.io lists the wallet.
    beforeEach(() => {
      mockAuth = signedInAs(STALE);
    });

    const showsTheNodesIdentity = () => {
      const [own, other] = within(screen.getAllByRole("list")[0]!).getAllByRole(
        "listitem"
      );
      expect(own).toHaveTextContent(IDENTITY_WALLET);
      expect(other).toHaveTextContent(SECOND);
      expect(document.body).not.toHaveTextContent(STALE_PRIMARY);
      expect(document.body).not.toHaveTextContent("old_name");
    };

    it("lists the node's wallets, passes the check, and drafts the leave for the node's identity", async () => {
      renderWallets([IDENTITY_WALLET, SECOND]);
      showsTheNodesIdentity();
      await leave();
      expect(
        await screen.findByRole("button", { name: "Sign with wallet" })
      ).toBeInTheDocument();
      expect(signerCheck).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ wallet: IDENTITY_WALLET, identity: STALE })
      );
      expect(signerCheck).toHaveReturnedWith(IDENTITY_WALLET);
      expect(draftOperation).toHaveBeenCalledWith(
        expect.objectContaining({
          opType: "IDENTITY_REMOVE",
          principal: JOIN_PRINCIPAL,
          body: { wallet: IDENTITY_WALLET },
        }),
        "IdentityRemove"
      );
    });

    it("passes the check, and drafts the join for the node's identity", async () => {
      draftJoins();
      renderWallets([IDENTITY_WALLET, SECOND]);
      showsTheNodesIdentity();
      await readyToAdd();
      add();
      // Checked first: a join drafted for another identity fails here, not
      // at the draft check that would then refuse it.
      await waitFor(() =>
        expect(draftOperation).toHaveBeenCalledWith(
          expect.objectContaining({
            opType: "IDENTITY_JOIN",
            principal: JOIN_PRINCIPAL,
            body: { wallet: JOINING_WALLET },
          }),
          "IdentityJoin"
        )
      );
      expect(
        await screen.findByRole("button", { name: "Sign with wallet" })
      ).toBeInTheDocument();
      expect(signerCheck).toHaveReturnedWith(IDENTITY_WALLET);
    });
  });
});
