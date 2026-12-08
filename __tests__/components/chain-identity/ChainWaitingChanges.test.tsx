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
import ChainWaitingChanges from "@/components/chain-identity/ChainWaitingChanges";
import {
  chainGateway,
  type ChainIdentity,
  type ChainIdentityControl,
} from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  draftOperation,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import {
  CHANGE_ID,
  cancelDraft,
  controlRead,
  lapsedChange,
  OTHER_WALLET,
  waitingChange,
} from "../../lib/chain-identity/controlFixture";
import {
  IDENTITY_WALLET,
  JOIN_PRINCIPAL,
} from "../../lib/chain-identity/joinFixture";
import { checkChainSigner } from "@/lib/chain-identity/signerCheck";
import {
  REFUSALS,
  SIGNED_IN,
  signedInAs,
  STALE,
  STALE_PRIMARY,
  STAND_IN,
} from "../../lib/chain-identity/signedInFixture";

jest.mock("@/components/chain-identity/chainRuleVersion", () => ({
  ...jest.requireActual("@/components/chain-identity/chainRuleVersion"),
  useChainRuleVersion: () => 11,
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  draftOperation: jest.fn(),
  submitAndAwait: jest.fn(async () => ({ status: "final" })),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  writeOutcome: jest.fn(async () => "final"),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: () => () => undefined,
}));
const mockSign = jest.fn(async () => "0x5151");
jest.mock("@/lib/chain-identity/signers", () => ({
  ...jest.requireActual("@/lib/chain-identity/signers"),
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
// What 6529.io shows as signed in, and the wallet's current account.
let mockAuth: Record<string, unknown> = {};
let mockAccount: string | undefined;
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
let mockDesktopWallet = false;
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => mockDesktopWallet,
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getIdentityControl: jest.fn() },
}));
/** 8 December 2026, a week before the fixture's change applies. */
const BEFORE_DUE = Date.UTC(2026, 11, 8);
let mockNow = BEFORE_DUE;
jest.mock("@/components/chain-identity/useChainClock", () => ({
  useChainClock: () => mockNow,
}));
const freshRead = chainGateway.getIdentityControl as jest.Mock;

const identity = {
  principalId: JOIN_PRINCIPAL,
  wallets: [IDENTITY_WALLET, OTHER_WALLET],
} as unknown as ChainIdentity;

function renderList(control: ChainIdentityControl, onChanged = jest.fn()) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const list = (read: ChainIdentityControl) => (
    <ChainWaitingChanges
      wallet={IDENTITY_WALLET}
      config={{} as Config}
      identity={identity}
      control={read}
      onChanged={onChanged}
    />
  );
  const view = render(list(control), { wrapper: Wrapper });
  return {
    ...view,
    onChanged,
    /** The list as the page shows it after a later read, or a later tick. */
    again: (read: ChainIdentityControl = control) => view.rerender(list(read)),
  };
}

/** One minute before the fixture's change applies: its cancel's end. */
const CANCEL_ENDS = Date.UTC(2026, 11, 14, 23, 59);
const HOUR = 3_600_000;
/** The longest a transaction may be valid: a day (maxValidityMs). */
const MAX_VALIDITY_MS = 86_400_000;
/** A draft's window starts by default a minute before now. */
const EARLY_MS = 60_000;
/** 00:00 UTC on 15 December, when the fixture's change is due. */
const DUE_AT = CANCEL_ENDS + 60_000;
const TOO_LATE_DUE = "Too late to cancel here: it's due at 00:00 UTC.";
const TOO_LATE_WAS_DUE = "Too late to cancel here: it was due at 00:00 UTC.";

/** What the page asked the gateway to draft first. */
const draftRequest = () =>
  (draftOperation as jest.Mock).mock.calls[0]?.[0] as {
    readonly expiresAt: number;
  };

beforeEach(() => {
  jest.clearAllMocks();
  mockDesktopWallet = false;
  mockNow = BEFORE_DUE;
  // Signed in to 6529.io as the identity with this wallet, the account on it.
  mockAuth = signedInAs(SIGNED_IN);
  mockAccount = IDENTITY_WALLET;
  // The page's clock and the click's are the same here, unless a test
  // moves one.
  jest.spyOn(Date, "now").mockImplementation(() => mockNow);
  // The gateway drafts the cancel with the expiry it was asked for.
  (draftOperation as jest.Mock).mockImplementation(
    async (request: { readonly expiresAt: number }) =>
      cancelDraft({ expiresAt: String(request.expiresAt) })
  );
  // The read just before a cancel: the change still waits.
  freshRead.mockResolvedValue(controlRead({ pending: [waitingChange()] }));
});

afterEach(() => {
  jest.mocked(Date.now).mockRestore();
});

it("lists every waiting change from the control read, with its wallet and day", () => {
  renderList(
    controlRead({
      pending: [
        waitingChange(),
        waitingChange({
          changeId: `0x${"c6".repeat(32)}`,
          kind: "remove",
          proposer: IDENTITY_WALLET,
          wallet: OTHER_WALLET,
        }),
        waitingChange({
          changeId: `0x${"c7".repeat(32)}`,
          kind: "firstPolicy",
          wallet: null,
          policyMembers: 2,
        }),
      ],
    })
  );
  expect(
    screen.getByRole("heading", { name: "Waiting changes" })
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      /^Any long-standing wallet of your identity can cancel a change here until 23:59 UTC the day before its date\./
    )
  ).toBeInTheDocument();
  const rows = screen.getAllByRole("listitem");
  expect(rows).toHaveLength(3);
  expect(rows[0]).toHaveTextContent(
    "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC. Started by 0x000000…0000cc."
  );
  expect(rows[1]).toHaveTextContent(
    "0x000000…0000cc is removed from your identity on December 15, 2026, after 00:00 UTC. Started by this wallet."
  );
  expect(rows[2]).toHaveTextContent(
    "Your identity's first signing rules apply on December 15, 2026, after 00:00 UTC."
  );
  for (const row of rows) {
    const button = within(row).getByRole("button", { name: "Cancel change" });
    expect(button).toBeEnabled();
    // Each Cancel names the change it cancels.
    expect(button).toHaveAccessibleDescription(
      row.querySelector("span")?.textContent ?? ""
    );
  }
});

it("says it is this wallet when a waiting change removes it", () => {
  renderList(
    controlRead({
      pending: [
        waitingChange({
          kind: "remove",
          proposer: OTHER_WALLET,
          wallet: IDENTITY_WALLET,
        }),
      ],
    })
  );
  expect(screen.getByRole("listitem")).toHaveTextContent(
    "This wallet is removed from your identity on December 15, 2026, after 00:00 UTC. Started by 0x000000…0000cc."
  );
});

it("says in plain words that the change no longer waits when the cancel comes too late", async () => {
  (submitAndAwait as jest.Mock).mockRejectedValueOnce(
    new ChainOperationError("failed", "refused", "NOT_FOUND")
  );
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The change didn't go through, and its fee was still charged. That change isn't waiting anymore: it applied, didn't apply, or another wallet cancelled it."
  );
  expect(document.body.textContent).not.toMatch(/NOT_FOUND/);
  // The list is read again, so the stale row and its Cancel go.
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("reads the list again before a cancel, and signs nothing for a change that no longer waits", async () => {
  freshRead.mockResolvedValue(controlRead({ pending: [] }));
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^That change isn't waiting anymore: it applied, didn't apply, or another wallet cancelled it\.$/
  );
  expect(freshRead).toHaveBeenCalledWith(JOIN_PRINCIPAL);
  expect(draftOperation).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("offers no Cancel once a listed change came due, and reads the list again", async () => {
  // 00:01 UTC on 15 December: the change applies in the next block.
  mockNow = Date.UTC(2026, 11, 15, 0, 1);
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("offers no Cancel from one minute before the change applies", () => {
  mockNow = CANCEL_ENDS - 1;
  const { again } = renderList(controlRead({ pending: [waitingChange()] }));
  expect(
    screen.getByRole("button", { name: "Cancel change" })
  ).toBeInTheDocument();
  mockNow = CANCEL_ENDS;
  again();
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
});

it("drafts the cancel to expire within the hour, and signs nothing that expires after its end", async () => {
  (draftOperation as jest.Mock).mockResolvedValue(
    cancelDraft({ expiresAt: String(CANCEL_ENDS + 1) })
  );
  renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Nothing changed."
  );
  expect(draftOperation).toHaveBeenCalledWith(
    expect.objectContaining({ expiresAt: BEFORE_DUE + HOUR }),
    "PolicyCancel",
    undefined
  );
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
  expect(mockSign).not.toHaveBeenCalled();
});

it("drafts a cancel a week before its end within the day a transaction may be valid", async () => {
  // 8 December: the change applies on 15 December.
  renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  // The node counts the window from its default notBefore, a minute before
  // now, and refuses one longer than a day.
  expect(draftRequest().expiresAt).toBeGreaterThan(BEFORE_DUE);
  expect(
    draftRequest().expiresAt - (BEFORE_DUE - EARLY_MS)
  ).toBeLessThanOrEqual(MAX_VALIDITY_MS);
});

it("drafts a cancel in its last hour to expire at its end", async () => {
  mockNow = CANCEL_ENDS - 30 * 60_000;
  renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  await waitFor(() => expect(draftOperation).toHaveBeenCalled());
  expect(draftRequest().expiresAt).toBe(CANCEL_ENDS);
});

it("says it is too late to cancel once its end passes while the change still waits, and signs nothing", async () => {
  const { again } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(
    await screen.findByRole("button", { name: "Sign with wallet" })
  ).toBeInTheDocument();
  // 23:59:30 UTC: the change is still listed, and due at 00:00.
  mockNow = CANCEL_ENDS + 30_000;
  again();
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument()
  );
  expect(screen.getByRole("alert").textContent).toBe(TOO_LATE_DUE);
  expect(mockSign).not.toHaveBeenCalled();
});

it.each([
  ["23:59:59.5 UTC", DUE_AT - 500, TOO_LATE_DUE],
  ["00:00:01 UTC", DUE_AT + 1_000, TOO_LATE_WAS_DUE],
])(
  "says it is too late for a click at %s on a page clock before its end, and drafts nothing",
  async (_name, clickMs, line) => {
    mockNow = CANCEL_ENDS - 5_000;
    renderList(controlRead({ pending: [waitingChange()] }));
    // The page's clock hasn't moved since before the end.
    jest.mocked(Date.now).mockImplementation(() => clickMs);
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    expect((await screen.findByRole("alert")).textContent).toBe(line);
    expect(draftOperation).not.toHaveBeenCalled();
    expect(mockSign).not.toHaveBeenCalled();
  }
);

it("forgets a cancel the wallet backed out of", async () => {
  const { again } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
  // Days later the change applied: nothing is said of the abandoned cancel.
  again(controlRead({ pending: [] }));
  mockNow = Date.UTC(2026, 11, 15, 0, 1);
  again(controlRead({ pending: [] }));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(
    screen.queryByText(/Too late to cancel|isn't waiting anymore/)
  ).not.toBeInTheDocument();
});

it("keeps a dropped cancel dropped when a later read lists its change again", async () => {
  const { again } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(
    await screen.findByRole("button", { name: "Sign with wallet" })
  ).toBeInTheDocument();
  again(controlRead({ pending: [] }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument()
  );
  // A lagging read lists it again: its Sign doesn't come back.
  again(controlRead({ pending: [waitingChange()] }));
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent(
    /^That change isn't waiting anymore: it applied, didn't apply, or another wallet cancelled it\.$/
  );
  expect(mockSign).not.toHaveBeenCalled();
});

it("drops a cancel at its sign step once 00:00 UTC passes, and signs nothing", async () => {
  const { again } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(
    await screen.findByRole("button", { name: "Sign with wallet" })
  ).toBeInTheDocument();
  // The clock moves past 00:00 UTC while the wallet hasn't signed, and
  // the page's read still lists the change.
  mockNow = Date.UTC(2026, 11, 15, 0, 0, 30);
  again();
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument()
  );
  expect(screen.getByRole("alert").textContent).toBe(TOO_LATE_WAS_DUE);
  expect(mockSign).not.toHaveBeenCalled();
  expect(submitAndAwait).not.toHaveBeenCalled();
});

it("drops a cancel at its sign step once a read no longer lists its change, and signs nothing", async () => {
  const { again } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(
    await screen.findByRole("button", { name: "Sign with wallet" })
  ).toBeInTheDocument();
  // Another wallet cancelled it: the page's next read no longer lists it.
  again(controlRead({ pending: [] }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument()
  );
  expect(screen.getByRole("alert")).toHaveTextContent(
    /^That change isn't waiting anymore: it applied, didn't apply, or another wallet cancelled it\.$/
  );
  expect(mockSign).not.toHaveBeenCalled();
  expect(submitAndAwait).not.toHaveBeenCalled();
});

describe("a cancel's draft past its signed expiry", () => {
  const EXPIRED =
    "This cancel expired before it was signed. Nothing was signed. Cancel the change again to start a new one.";

  it("drops a cancel at its sign step once its draft expires before its end, signs nothing, and drafts a new one on Cancel", async () => {
    const { again } = renderList(controlRead({ pending: [waitingChange()] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    expect(
      await screen.findByRole("button", { name: "Sign with wallet" })
    ).toBeInTheDocument();
    // An hour and a second on: the draft has expired, the change still
    // waits, and its end is days away.
    mockNow = BEFORE_DUE + HOUR + 1_000;
    again();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Sign with wallet" })
      ).not.toBeInTheDocument()
    );
    expect(screen.getByRole("alert").textContent).toBe(EXPIRED);
    expect(mockSign).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
    // Cancel stays, and drafts a new cancel that signs.
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    await waitFor(() => expect(submitAndAwait).toHaveBeenCalledTimes(1));
    expect(draftOperation).toHaveBeenLastCalledWith(
      expect.objectContaining({ expiresAt: BEFORE_DUE + 2 * HOUR + 1_000 }),
      "PolicyCancel",
      undefined
    );
    expect(screen.queryByText(EXPIRED)).not.toBeInTheDocument();
  });

  it("drops a cancel whose draft expired by the click on Sign, on a page clock before that, and signs nothing", async () => {
    renderList(controlRead({ pending: [waitingChange()] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    const sign = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    // The page's clock hasn't moved since the draft; the click comes an
    // hour and a second after it.
    jest.mocked(Date.now).mockImplementation(() => BEFORE_DUE + HOUR + 1_000);
    fireEvent.click(sign);
    expect((await screen.findByRole("alert")).textContent).toBe(EXPIRED);
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Cancel change" })).toBeEnabled();
  });

  it("still signs a cancel clicked a second before its draft expires", async () => {
    renderList(controlRead({ pending: [waitingChange()] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    const sign = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    jest.mocked(Date.now).mockImplementation(() => BEFORE_DUE + HOUR - 1_000);
    fireEvent.click(sign);
    await waitFor(() => expect(submitAndAwait).toHaveBeenCalledTimes(1));
    expect(mockSign).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(EXPIRED)).not.toBeInTheDocument();
  });

  it("drops a cancel at its sign step once the page's clock reaches its draft's expiry exactly, and signs nothing", async () => {
    const { again } = renderList(controlRead({ pending: [waitingChange()] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    expect(
      await screen.findByRole("button", { name: "Sign with wallet" })
    ).toBeInTheDocument();
    // Expired means now >= expiresAt, as the node has it.
    mockNow = BEFORE_DUE + HOUR;
    again();
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Sign with wallet" })
      ).not.toBeInTheDocument()
    );
    expect(screen.getByRole("alert").textContent).toBe(EXPIRED);
    expect(mockSign).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  });

  it("signs nothing on a click at exactly its draft's expiry, on a page clock a second before", async () => {
    const { again } = renderList(controlRead({ pending: [waitingChange()] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
    expect(
      await screen.findByRole("button", { name: "Sign with wallet" })
    ).toBeInTheDocument();
    mockNow = BEFORE_DUE + HOUR - 1_000;
    again();
    const sign = screen.getByRole("button", { name: "Sign with wallet" });
    jest.mocked(Date.now).mockImplementation(() => BEFORE_DUE + HOUR);
    fireEvent.click(sign);
    expect((await screen.findByRole("alert")).textContent).toBe(EXPIRED);
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
    expect(mockSign).not.toHaveBeenCalled();
    expect(submitAndAwait).not.toHaveBeenCalled();
  });
});

it("reads the list again every 15 seconds while a listed change is past due, for up to 10 minutes", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  try {
    mockNow = Date.UTC(2026, 11, 15, 0, 1);
    const { onChanged } = renderList(
      controlRead({ pending: [waitingChange()] })
    );
    expect(onChanged).toHaveBeenCalledTimes(1);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(onChanged).toHaveBeenCalledTimes(2);
    await act(async () => {
      await jest.advanceTimersByTimeAsync(20 * 60_000);
    });
    // 40 reads in all, 15 seconds apart: 10 minutes.
    expect(onChanged).toHaveBeenCalledTimes(40);
  } finally {
    jest.useRealTimers();
  }
});

it("stops reading the list again once no listed change is past due, and when the list goes", async () => {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  try {
    mockNow = Date.UTC(2026, 11, 15, 0, 1);
    const { onChanged, again, unmount } = renderList(
      controlRead({ pending: [waitingChange()] })
    );
    await act(async () => {
      await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(onChanged).toHaveBeenCalledTimes(2);
    // A read no longer lists it.
    again(controlRead({ pending: [] }));
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000);
    });
    expect(onChanged).toHaveBeenCalledTimes(2);
    // Listed again, past due, then the list goes.
    again(controlRead({ pending: [waitingChange()] }));
    expect(onChanged).toHaveBeenCalledTimes(3);
    unmount();
    await act(async () => {
      await jest.advanceTimersByTimeAsync(60_000);
    });
    expect(onChanged).toHaveBeenCalledTimes(3);
  } finally {
    jest.useRealTimers();
  }
});

it("in 6529 Desktop's browser wallet, says a cancel needs a browser", () => {
  mockDesktopWallet = true;
  renderList(controlRead({ pending: [waitingChange()] }));
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(
      /6529 Desktop's wallet can't sign a cancel yet\. To cancel one, open 6529\.io in a browser with this wallet\.$/
    )
  ).toBeInTheDocument();
});

it("cancels with POLICY_CANCEL kind 4 of that change, signed by this wallet alone", async () => {
  const { onChanged } = renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(
    await screen.findByText(
      "This wallet cancels adding 0x000000…0000bb. It signs alone."
    )
  ).toBeInTheDocument();
  expect(draftOperation).toHaveBeenCalledWith(
    {
      opType: "POLICY_CANCEL",
      principal: JOIN_PRINCIPAL,
      keyType: 1,
      signer: IDENTITY_WALLET,
      body: { kind: 4, proposalId: CHANGE_ID },
      expiresAt: BEFORE_DUE + HOUR,
    },
    "PolicyCancel",
    undefined
  );
  fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
  await waitFor(() => expect(submitAndAwait).toHaveBeenCalled());
  const [draft, signatures] = (submitAndAwait as jest.Mock).mock.calls[0];
  expect(draft).toEqual(cancelDraft({ expiresAt: String(BEFORE_DUE + HOUR) }));
  expect(signatures).toEqual([{ role: 0, keyType: 1, sig: "0x5151" }]);
  await waitFor(() => expect(onChanged).toHaveBeenCalled());
});

it("signs nothing when the gateway drafts anything but that cancel", async () => {
  (draftOperation as jest.Mock).mockResolvedValue(
    cancelDraft({ body: { kind: 4, proposalId: `0x${"c5".repeat(32)}` } })
  );
  renderList(controlRead({ pending: [waitingChange()] }));
  fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Nothing changed."
  );
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
  expect(mockSign).not.toHaveBeenCalled();
});

it("offers no Cancel to a wallet that isn't long-standing, and says why", () => {
  renderList(
    controlRead({
      wallets: [
        { wallet: IDENTITY_WALLET, standing: "probation" },
        { wallet: OTHER_WALLET, standing: "senior" },
      ],
      seniors: 1,
      atOnceSigners: 1,
      pending: [waitingChange()],
    })
  );
  expect(
    screen.queryByRole("button", { name: "Cancel change" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(/This wallet is too new to cancel one\.$/)
  ).toBeInTheDocument();
});

it("says in words why a change didn't apply, never the node's code", () => {
  renderList(
    controlRead({
      lapsed: [
        lapsedChange(),
        lapsedChange({
          changeId: `0x${"c8".repeat(32)}`,
          kind: "remove",
          wallet: OTHER_WALLET,
          reason: "proposer no longer in the identity",
          reasonCode: 3,
        }),
        lapsedChange({
          changeId: `0x${"c9".repeat(32)}`,
          reason: "unknown",
          reasonCode: 99,
        }),
      ],
    })
  );
  expect(
    screen.getByRole("heading", { name: "Changes that didn't apply" })
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("heading", { name: "Waiting changes" })
  ).not.toBeInTheDocument();
  const rows = screen.getAllByRole("listitem");
  // The UTC day, as the waiting rows give it.
  expect(rows[0]).toHaveTextContent(
    "Adding 0x000000…0000bb didn't apply on December 15, 2026. The wallet already belonged to an identity."
  );
  expect(rows[1]).toHaveTextContent(
    "Removing 0x000000…0000cc didn't apply on December 15, 2026. The wallet that started it had left your identity."
  );
  expect(rows[2]).toHaveTextContent(/The 6529 Network didn't say why\.$/);
  const text = document.body.textContent ?? "";
  expect(text).not.toMatch(/wallet joined an identity|proposer no longer/);
  expect(text).not.toMatch(/\b99\b|reasonCode/);
});

it("shows nothing for an identity with signing rules", () => {
  const { container } = renderList(
    controlRead({
      decides: false,
      policyInForce: true,
      pending: [waitingChange()],
      lapsed: [lapsedChange()],
    })
  );
  expect(container).toBeEmptyDOMElement();
});

describe("checked against the identity 6529.io shows as signed in", () => {
  const signerCheck = checkChainSigner as jest.Mock;
  const cancelChange = () => {
    renderList(controlRead({ pending: [waitingChange()] }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel change" }));
  };
  /** The cancel the page drafts: POLICY_CANCEL of the change, by this wallet. */
  const theCancel = {
    opType: "POLICY_CANCEL",
    principal: JOIN_PRINCIPAL,
    keyType: 1,
    signer: IDENTITY_WALLET,
    body: { kind: 4, proposalId: CHANGE_ID },
    expiresAt: BEFORE_DUE + HOUR,
  };

  it.each(REFUSALS)(
    "refuses cancelling for %s, with nothing read again, drafted or signed",
    async (_name, auth, account, reason) => {
      mockAuth = auth;
      mockAccount = account;
      cancelChange();
      expect(await screen.findByRole("alert")).toHaveTextContent(
        `Nothing changed. ${reason}`
      );
      expect(signerCheck).toHaveBeenCalledTimes(1);
      expect(freshRead).not.toHaveBeenCalled();
      expect(draftOperation).not.toHaveBeenCalled();
      expect(mockSign).not.toHaveBeenCalled();
      expect(
        screen.queryByRole("button", { name: "Sign with wallet" })
      ).not.toBeInTheDocument();
    }
  );

  it.each([
    ["its own identity", SIGNED_IN],
    ["the stand-in for a wallet it has no identity for", STAND_IN],
  ])(
    "lets the wallet cancel when 6529.io shows %s, checked before the read and the draft",
    async (_name, profile) => {
      mockAuth = signedInAs(profile);
      cancelChange();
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
      const checkedAt = signerCheck.mock.invocationCallOrder[0]!;
      expect(checkedAt).toBeLessThan(freshRead.mock.invocationCallOrder[0]!);
      expect(checkedAt).toBeLessThan(
        (draftOperation as jest.Mock).mock.invocationCallOrder[0]!
      );
      expect(draftOperation).toHaveBeenCalledWith(
        theCancel,
        "PolicyCancel",
        undefined
      );
    }
  );

  describe("when 6529.io's identity for this wallet is out of date", () => {
    // 6529.io still files this wallet under another id, handle and primary
    // wallet. The list and the cancel go by the node's identity for the
    // wallet; the check only asks that 6529.io lists the wallet.
    it("lists the node's waiting change, passes the check, and drafts the cancel for the node's identity", async () => {
      mockAuth = signedInAs(STALE);
      cancelChange();
      expect(
        screen.getByText(
          "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC. Started by 0x000000…0000cc."
        )
      ).toBeInTheDocument();
      // Checked first: a cancel drafted for another identity fails here,
      // not at the draft check that would then refuse it.
      await waitFor(() =>
        expect(draftOperation).toHaveBeenCalledWith(
          theCancel,
          "PolicyCancel",
          undefined
        )
      );
      expect(
        await screen.findByRole("button", { name: "Sign with wallet" })
      ).toBeInTheDocument();
      expect(document.body).not.toHaveTextContent(STALE_PRIMARY);
      expect(document.body).not.toHaveTextContent("old_name");
      expect(signerCheck).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ wallet: IDENTITY_WALLET, identity: STALE })
      );
      expect(signerCheck).toHaveReturnedWith(IDENTITY_WALLET);
      expect(freshRead).toHaveBeenCalledWith(JOIN_PRINCIPAL);
    });
  });
});
