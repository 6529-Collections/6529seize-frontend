import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import type { Config } from "wagmi";
import ChainJoinRequests from "@/components/chain-identity/ChainJoinRequests";
import { joinChangeId } from "@/lib/chain-identity/controlChanges";
import {
  controlRead,
  lapsedChange,
  OTHER_WALLET,
  waitingChange,
} from "../../lib/chain-identity/controlFixture";
import { lapsedReasonText } from "@/components/chain-identity/controlWords";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  awaitFinal,
  ChainOperationError,
} from "@/lib/chain-identity/operation";
import { chainRelay } from "@/lib/chain-identity/relay";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import {
  heldJoin,
  IDENTITY_WALLET,
  JOIN_PRINCIPAL,
  joinDraft,
  JOINING_WALLET,
} from "../../lib/chain-identity/joinFixture";
import { ChainRelayError } from "@/lib/chain-identity/relay";
import { followWrite, writeOutcome } from "@/lib/chain-waves/followWrite";
import type { InBlockPhase, InBlockRecord } from "@/lib/chain-waves/inBlock";
import { subscribeInBlock } from "@/lib/chain-waves/inBlockWatch";
import {
  SIGNED_IN,
  signedInAs,
} from "../../lib/chain-identity/signedInFixture";
import { withHostTimeZone } from "../../utils/timeZoneHarness";

const mockRequestAuth = jest.fn(async () => ({ success: true }));
// What 6529.io shows as signed in, and the wallet's current account. The
// joining wallet's card checks only for a proxy; the signer check's own
// inputs are mocked too, so a card that ran it would read these.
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
jest.mock("@/services/auth/auth.utils", () => ({
  getAuthJwt: jest.fn(),
  getWalletAddress: jest.fn(),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: {
    getIdentity: jest.fn(),
    getWalletMembership: jest.fn(),
    getIdentityControl: jest.fn(),
  },
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  awaitFinal: jest.fn(async () => ({ status: "final" })),
}));
jest.mock("@/lib/chain-identity/relay", () => ({
  ...jest.requireActual("@/lib/chain-identity/relay"),
  chainRelay: {
    waiting: jest.fn(),
    sign: jest.fn(),
    cancel: jest.fn(),
    retry: jest.fn(),
  },
}));
const mockSign = jest.fn(async () => "0x5252");
jest.mock("@/lib/chain-identity/signers", () => ({
  ...jest.requireActual("@/lib/chain-identity/signers"),
  walletSigner: () => ({ keyType: 1, sign: mockSign }),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  writeOutcome: jest.fn(() => new Promise(() => undefined)),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: jest.fn(() => () => undefined),
}));

const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const relay = chainRelay as unknown as Record<string, jest.Mock>;

function renderRequests() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(
    <ChainJoinRequests
      wallet={JOINING_WALLET}
      config={{} as Config}
      rejoinWaitMs={86_400_000}
      onChanged={jest.fn()}
    />,
    { wrapper: Wrapper }
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = {};
  mockAccount = JOINING_WALLET;
  (getWalletAddress as jest.Mock).mockReturnValue(JOINING_WALLET);
  (getAuthJwt as jest.Mock).mockReturnValue("jwt");
  gateway["getIdentity"]!.mockResolvedValue({
    principalId: JOIN_PRINCIPAL,
    handle: "tester_one",
    wallets: [IDENTITY_WALLET],
  });
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: null,
  });
  relay["waiting"]!.mockResolvedValue([heldJoin()]);
  // A gateway without the control read: the card works as before it.
  gateway["getIdentityControl"]!.mockResolvedValue(null);
});

it("asks the wallet to sign in before it can see requests", async () => {
  (getAuthJwt as jest.Mock).mockReturnValue(null);
  renderRequests();
  expect(
    screen.getByText(
      "Asked to add this wallet to an identity? Sign in to 6529.io with it to see the request."
    )
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(mockRequestAuth).toHaveBeenCalled());
  expect(relay["waiting"]).not.toHaveBeenCalled();
});

it("signs a held join after showing who asks and the fee, then waits for the chain", async () => {
  const op = heldJoin();
  relay["sign"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  renderRequests();
  expect(
    await screen.findByText(
      /^tester_one asks to add this wallet\. Signed by 0x000000…0000aa\. Open until/
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "Sign only if you asked for this from your own identity. Once this wallet joins an identity, its NFTs count toward that identity's TDH, that identity's delegations (where airdrops go, for example) apply to it, and any of that identity's wallets can revoke this wallet's delegations."
    )
  ).toBeInTheDocument();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  expect(
    await screen.findByText(
      "Fee: at most 0.003 $fake6529, from that identity's balance."
    )
  ).toBeInTheDocument();
  expect(screen.getByText("This wallet joins tester_one.")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
  await waitFor(() =>
    expect(relay["sign"]).toHaveBeenCalledWith(op.tx_id, {
      role: 4,
      key_type: 1,
      sig: "0x5252",
    })
  );
  expect(awaitFinal).toHaveBeenCalledWith(
    op.tx_id,
    undefined,
    undefined,
    "included"
  );
  expect(await screen.findByText("Done.")).toBeInTheDocument();
});

it("says the join is done once a block holds it, final in a few minutes, and follows it", async () => {
  const op = heldJoin();
  const status = { status: "in_block", final: false, height: 12 };
  relay["sign"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  (awaitFinal as jest.Mock).mockResolvedValueOnce(status);
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText("Done. Final in a few minutes.")
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(followWrite).toHaveBeenCalledWith(
      expect.objectContaining({ txId: op.tx_id }),
      status,
      { wallet: JOINING_WALLET, write: null }
    )
  );
});

it("says the chain refused a join in a block not final yet, with no fee sentence and no done", async () => {
  relay["sign"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  (awaitFinal as jest.Mock).mockRejectedValueOnce(
    new ChainOperationError(
      "failed",
      "refused",
      "IDENTITY_FULL",
      {},
      {
        status: { status: "failed", final: false, height: 12 },
      }
    )
  );
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows."
    )
  ).toBeInTheDocument();
  expect(screen.queryByText(/paid the fee/)).not.toBeInTheDocument();
  expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
  // The refusal may not stand: the request isn't ended, it is followed,
  // and it can't be signed again while it may still go in.
  await waitFor(() =>
    expect(followWrite).toHaveBeenCalledWith(
      expect.objectContaining({ txId: heldJoin().tx_id }),
      { status: "failed", final: false, height: 12 },
      { wallet: JOINING_WALLET, write: null }
    )
  );
  expect(
    screen.getByRole("button", { name: "Review and sign" })
  ).toBeDisabled();
});

it("offers no decline once a join a block not final refused is followed no more", async () => {
  relay["sign"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  (awaitFinal as jest.Mock).mockRejectedValueOnce(
    new ChainOperationError(
      "failed",
      "refused",
      "IDENTITY_FULL",
      {},
      {
        status: { status: "failed", final: false, height: 12 },
      }
    )
  );
  let stopFollowing: (outcome: null) => void = () => undefined;
  (writeOutcome as jest.Mock).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        stopFollowing = resolve;
      })
  );
  renderRequests();
  // An ordinary request offers both.
  expect(
    await screen.findByRole("button", { name: "Decline" })
  ).toBeInTheDocument();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows."
    )
  ).toBeInTheDocument();
  // While the refusal may not stand, Decline waits.
  expect(screen.getByRole("button", { name: "Decline" })).toBeDisabled();
  await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
  await act(async () => {
    stopFollowing(null);
  });
  expect(
    screen.getByText(
      "This page stopped checking the change before it was final. Before you try again, reload the page to see whether the change went through."
    )
  ).toBeInTheDocument();
  // The join may have gone in: declining it isn't offered.
  expect(
    screen.queryByRole("button", { name: "Decline" })
  ).not.toBeInTheDocument();
});

it("hands a join a block took to the page, which shows where it stands", async () => {
  relay["sign"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  (awaitFinal as jest.Mock).mockResolvedValueOnce({
    status: "in_block",
    final: false,
    height: 12,
  });
  const onIncluded = jest.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ChainJoinRequests
        wallet={JOINING_WALLET}
        config={{} as Config}
        rejoinWaitMs={86_400_000}
        onChanged={jest.fn()}
        onIncluded={onIncluded}
      />
    </QueryClientProvider>
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  await waitFor(() =>
    expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
  );
  // The card shows no second line: the page says it.
  expect(
    screen.queryByText("Done. Final in a few minutes.")
  ).not.toBeInTheDocument();
});

it("says from the joining wallet's side the day a join that waits joins", async () => {
  const op = heldJoin();
  relay["sign"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  // The asking identity has two long-standing wallets; once a block took
  // the join, its control read lists it as waiting.
  gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
  const onIncluded = jest.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ChainJoinRequests
        wallet={JOINING_WALLET}
        config={{} as Config}
        rejoinWaitMs={86_400_000}
        onChanged={() => void client.invalidateQueries()}
        onIncluded={onIncluded}
      />
    </QueryClientProvider>
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  expect(
    await screen.findByText(
      /^This wallet joins tester_one on .+ at the earliest, after 00:00 UTC, unless a long-standing wallet of that identity cancels it first\. If this wallet joins or creates another identity before then, this join doesn't apply\.$/
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByText("This wallet joins tester_one.")
  ).not.toBeInTheDocument();
  gateway["getIdentityControl"]!.mockResolvedValue(
    controlRead({
      pending: [
        waitingChange({
          changeId: joinChangeId(op.tx_id)!,
          proposer: IDENTITY_WALLET,
        }),
      ],
    })
  );
  // Set just before the click, so it can't reach a later test.
  (awaitFinal as jest.Mock).mockResolvedValueOnce({
    status: "in_block",
    final: false,
    height: 12,
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
  expect(
    await screen.findByText(
      "This wallet joins tester_one on December 15, 2026, after 00:00 UTC, unless a long-standing wallet of that identity cancels it. If this wallet joins or creates another identity before then, this join doesn't apply."
    )
  ).toBeInTheDocument();
  // The card keeps it: the page's own status would call the join done.
  expect(onIncluded).not.toHaveBeenCalled();
});

describe("a card left open past the day its waiting join applies", () => {
  // The request is open until 9 December, 12:00 UTC.
  const REQUEST_EXPIRES = Date.UTC(2026, 11, 9, 12);
  const op = {
    ...heldJoin(joinDraft({ expiresAt: REQUEST_EXPIRES })),
    expires_at: REQUEST_EXPIRES,
  };
  const changeId = joinChangeId(op.tx_id)!;
  const WAITING_LINE =
    "This wallet joins tester_one on December 15, 2026, after 00:00 UTC, unless a long-standing wallet of that identity cancels it. If this wallet joins or creates another identity before then, this join doesn't apply.";
  const GONE_LINE = "Joining tester_one didn't go through.";

  /** This wallet signed: no second signing, and no word of the expiry. */
  const expectNoSecondSigning = () => {
    expect(
      screen.queryByRole("button", { name: "Review and sign" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("The request expired before it went through.")
    ).not.toBeInTheDocument();
  };

  /** The join didn't go through: the signature's "Done." isn't beside it. */
  const expectNoDone = () =>
    expect(document.body.textContent ?? "").not.toContain("Done.");

  /** Runs `test` on fake timers from 8 December 2026, 12:00 UTC. */
  async function onFakeTimers(test: () => Promise<void>) {
    jest.useFakeTimers({
      now: Date.UTC(2026, 11, 8, 12),
      doNotFake: ["queueMicrotask"],
    });
    try {
      await test();
    } finally {
      jest.useRealTimers();
    }
  }

  /**
   * Signs the join; a block takes it, and the asking identity's control
   * read at height 12 lists it as waiting, to apply from 15 December,
   * 00:00 UTC. `sendAgain`: 6529.io can't reach the network at first, and
   * Send again puts the join in.
   */
  async function signWaitingJoin({ sendAgain = false } = {}) {
    relay["waiting"]!.mockResolvedValue([op]);
    relay["sign"]!.mockResolvedValue(
      sendAgain
        ? {
            ...op,
            last_error: "The 6529 Network could not be reached: timeout",
          }
        : { ...op, status: "SUBMITTED" }
    );
    relay["retry"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
    gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
    const onIncluded = jest.fn();
    const onChanged = jest.fn();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ChainJoinRequests
          wallet={JOINING_WALLET}
          config={{} as Config}
          rejoinWaitMs={86_400_000}
          onChanged={onChanged}
          onIncluded={onIncluded}
        />
      </QueryClientProvider>
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Review and sign" })
    );
    expect(
      await screen.findByText(
        /^This wallet joins tester_one on .+ at the earliest/
      )
    ).toBeInTheDocument();
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        pending: [waitingChange({ changeId, proposer: IDENTITY_WALLET })],
        readHeight: 12,
      })
    );
    // Set just before the click, so it can't reach a later test.
    (awaitFinal as jest.Mock).mockResolvedValueOnce({
      status: "in_block",
      final: false,
      height: 12,
    });
    fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
    if (sendAgain) {
      fireEvent.click(
        await screen.findByRole("button", { name: "Send again" })
      );
    }
    expect(await screen.findByText(WAITING_LINE)).toBeInTheDocument();
    expectNoSecondSigning();
    return { onIncluded, onChanged, client };
  }

  /** The tab stays open past 00:00 UTC on 15 December, to the next tick. */
  const pastItsDay = () =>
    act(async () => {
      jest.setSystemTime(Date.UTC(2026, 11, 15, 0, 0, 30));
      await jest.advanceTimersByTimeAsync(15_000);
    });

  it("reads again past the day, and says the join didn't apply once a read lists it lapsed, with none of the identity side's reasons", () =>
    onFakeTimers(async () => {
      const { onIncluded } = await signWaitingJoin();
      // It lapsed for a reason worded for the identity's own wallets.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ lapsed: [lapsedChange({ changeId, reasonCode: 2 })] })
      );
      const controlReads = gateway["getIdentityControl"]!.mock.calls.length;
      const membershipReads = gateway["getWalletMembership"]!.mock.calls.length;
      await pastItsDay();
      expect(
        await screen.findByText(
          "Joining tester_one didn't apply at 00:00 UTC on December 15, 2026."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(WAITING_LINE)).not.toBeInTheDocument();
      // Those reasons say "your identity": not this wallet's.
      const page = document.body.textContent ?? "";
      for (let code = 0; code <= 10; code += 1) {
        expect(page).not.toContain(lapsedReasonText("en-US", code));
      }
      expect(gateway["getIdentityControl"]!.mock.calls.length).toBeGreaterThan(
        controlReads
      );
      expect(gateway["getWalletMembership"]!.mock.calls.length).toBeGreaterThan(
        membershipReads
      );
      expect(onIncluded).not.toHaveBeenCalled();
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      expectNoSecondSigning();
      expectNoDone();
    }));

  const LAPSED_LINE =
    "Joining tester_one didn't apply at 00:00 UTC on December 15, 2026.";

  /** Signs the join; past its day, a read lists it lapsed with `reasonCode`. */
  async function lapsedWith(reasonCode: number) {
    await signWaitingJoin();
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ lapsed: [lapsedChange({ changeId, reasonCode })] })
    );
    await pastItsDay();
    return screen.findByText(LAPSED_LINE);
  }

  it.each([
    [
      1,
      "tester_one was no longer active by then. There's nothing for this wallet to do.",
    ],
    [
      2,
      "tester_one had signing rules by then. If it asks again, this wallet can sign the new request.",
    ],
    [
      3,
      "The wallet that asked was no longer one of tester_one's wallets by then. If another wallet of tester_one asks again, this wallet can sign the new request.",
    ],
    [
      4,
      "This wallet was already in an identity by then. There's nothing for this wallet to do.",
    ],
    [
      5,
      "This wallet had left another identity too recently to join this one. After its wait ends, it can sign a new request from tester_one.",
    ],
    [
      6,
      "tester_one already had as many wallets as it can hold. If it removes one and asks again, this wallet can sign the new request.",
    ],
  ])(
    "says from this wallet's side why its join didn't apply (code %i), and what it can do next",
    (reasonCode, reason) =>
      onFakeTimers(async () => {
        const line = await lapsedWith(reasonCode);
        expect(line.parentElement?.textContent).toBe(
          `${LAPSED_LINE} ${reason}`
        );
      })
  );

  // 7 to 9 are a removal's and a first policy's codes. 10, wallet rules,
  // can be the asking wallet's or this wallet's own, so no one next step
  // fits. 99 isn't a code known here.
  it.each([7, 8, 9, 10, 99])(
    "says only that the join didn't apply for code %i",
    (reasonCode) =>
      onFakeTimers(async () => {
        const line = await lapsedWith(reasonCode);
        expect(line.parentElement?.textContent).toBe(LAPSED_LINE);
      })
  );

  it("says until when the request is open in UTC, wherever the browser is", () =>
    onFakeTimers(() =>
      withHostTimeZone("America/Los_Angeles", async () => {
        relay["waiting"]!.mockResolvedValue([op]);
        renderRequests();
        expect(
          await screen.findByText(
            "tester_one asks to add this wallet. Signed by 0x000000…0000aa. Open until Dec 9, 2026, 12:00 PM UTC."
          )
        ).toBeInTheDocument();
      })
    ));

  it("reads again past the day, and hands the join to the page once a read has this wallet in the identity", () =>
    onFakeTimers(async () => {
      const { onIncluded, onChanged } = await signWaitingJoin();
      onChanged.mockClear();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          wallets: [
            ...controlRead().wallets,
            { wallet: JOINING_WALLET, standing: "probation" },
          ],
        })
      );
      gateway["getWalletMembership"]!.mockResolvedValue({
        wallet: JOINING_WALLET,
        principalId: JOIN_PRINCIPAL,
        leftAt: null,
      });
      await pastItsDay();
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(op.tx_id, true)
      );
      expect(onIncluded).toHaveBeenCalledTimes(1);
      expect(onChanged).toHaveBeenCalled();
      expect(screen.queryByText(WAITING_LINE)).not.toBeInTheDocument();
      expect(screen.queryByText(/didn't apply/)).not.toBeInTheDocument();
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      expectNoSecondSigning();
    }));

  it("says the join didn't go through without what Send again gave beside it", () =>
    onFakeTimers(async () => {
      await signWaitingJoin({ sendAgain: true });
      expect(
        screen.getByText("Done. Final in a few minutes.")
      ).toBeInTheDocument();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await pastItsDay();
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      expectNoSecondSigning();
    }));

  /** The asking wallet's own 2 changes waiting, the most it can have. */
  const askerAtLimit = [
    waitingChange({
      changeId: `0x${"c6".repeat(32)}`,
      proposer: IDENTITY_WALLET,
    }),
    waitingChange({
      changeId: `0x${"c7".repeat(32)}`,
      proposer: IDENTITY_WALLET,
    }),
  ];
  const ASKER_LIMIT =
    "The wallet of tester_one that asked already has 2 changes waiting, the most one wallet can have, so this join can't go through now.";

  it("gives no reason against signing beside the line that says the join didn't apply", () =>
    onFakeTimers(async () => {
      await signWaitingJoin();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          pending: askerAtLimit,
          lapsed: [lapsedChange({ changeId, reasonCode: 2 })],
          readHeight: 13,
        })
      );
      await pastItsDay();
      expect(
        await screen.findByText(
          "Joining tester_one didn't apply at 00:00 UTC on December 15, 2026."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(ASKER_LIMIT)).not.toBeInTheDocument();
      expectNoSecondSigning();
    }));

  it("gives no reason against signing beside the line that says the join didn't go through", () =>
    onFakeTimers(async () => {
      await signWaitingJoin();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ pending: askerAtLimit, readHeight: 13 })
      );
      await pastItsDay();
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expect(screen.queryByText(ASKER_LIMIT)).not.toBeInTheDocument();
      expectNoSecondSigning();
    }));

  it("offers no second signing, and no expired line, while the join waits past the request's expiry", () =>
    onFakeTimers(async () => {
      await signWaitingJoin();
      await act(async () => {
        jest.setSystemTime(Date.UTC(2026, 11, 10, 12));
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(screen.getByText(WAITING_LINE)).toBeInTheDocument();
      expectNoSecondSigning();
    }));

  it("says the join didn't go through once a read past its day lists it neither waiting nor lapsed, as after a cancel", () =>
    onFakeTimers(async () => {
      const { onIncluded } = await signWaitingJoin();
      // A long-standing wallet cancelled it: no record is left.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await pastItsDay();
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expect(screen.queryByText(WAITING_LINE)).not.toBeInTheDocument();
      expect(screen.queryByText(/didn't apply/)).not.toBeInTheDocument();
      expectNoSecondSigning();
      expectNoDone();
      expect(onIncluded).not.toHaveBeenCalled();
    }));

  it("says the join didn't go through once a later change of the identity has cleared its lapsed record", () =>
    onFakeTimers(async () => {
      const { onIncluded } = await signWaitingJoin();
      // The identity's next change: its lapsed records go.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          pending: [
            waitingChange({
              kind: "remove",
              wallet: OTHER_WALLET,
              proposer: IDENTITY_WALLET,
              dueMs: Date.UTC(2026, 11, 22, 9),
            }),
          ],
          readHeight: 13,
        })
      );
      await pastItsDay();
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expect(screen.queryByText(WAITING_LINE)).not.toBeInTheDocument();
      expect(screen.queryByText(/didn't apply/)).not.toBeInTheDocument();
      expectNoSecondSigning();
      expectNoDone();
      expect(onIncluded).not.toHaveBeenCalled();
    }));

  it("reads again a control read from before the one that listed the join waiting, and says it didn't go through only from a read at or past that one", () =>
    onFakeTimers(async () => {
      const { onIncluded, client } = await signWaitingJoin();
      // The page reads again, and a node behind the read at height 12
      // answers, with nothing for the join.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 11 })
      );
      await act(async () => {
        await client.invalidateQueries({
          queryKey: [QueryKey.CHAIN_IDENTITY],
        });
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1);
      });
      // The line from the read that listed it waiting stays meanwhile.
      expect(screen.getByText(WAITING_LINE)).toBeInTheDocument();
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      const controlReads = gateway["getIdentityControl"]!.mock.calls.length;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(gateway["getIdentityControl"]!.mock.calls.length).toBeGreaterThan(
        controlReads
      );
      expect(screen.getByText(WAITING_LINE)).toBeInTheDocument();
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      // A read at height 13, with nothing for the join.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expect(screen.queryByText(WAITING_LINE)).not.toBeInTheDocument();
      expect(screen.queryByText(/didn't apply/)).not.toBeInTheDocument();
      expectNoSecondSigning();
      expectNoDone();
      expect(onIncluded).not.toHaveBeenCalled();
    }));

  it("reads again a control read that doesn't say its height, and says the join didn't go through only from a read that does", () =>
    onFakeTimers(async () => {
      const { onIncluded, client } = await signWaitingJoin();
      // The page reads again, and the node doesn't say where it read.
      gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
      await act(async () => {
        await client.invalidateQueries({
          queryKey: [QueryKey.CHAIN_IDENTITY],
        });
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1);
      });
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      const controlReads = gateway["getIdentityControl"]!.mock.calls.length;
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(gateway["getIdentityControl"]!.mock.calls.length).toBeGreaterThan(
        controlReads
      );
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      // A read at height 12, with nothing for the join.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(15_000);
      });
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expectNoSecondSigning();
      expect(onIncluded).not.toHaveBeenCalled();
    }));

  /** The action's line while the join waits for another block. */
  const STILL_WAITING = "Waiting for a block.";

  /**
   * Signs the join; the block that held it isn't kept, so it waits for
   * another, and a read at the same height, on the chain that was kept,
   * has nothing for the join. `move` tells the card a later move.
   */
  async function notKeptThenNotListed() {
    let hear: ((record: InBlockRecord) => void) | null = null;
    (subscribeInBlock as jest.Mock).mockImplementationOnce(
      (listener: (record: InBlockRecord) => void) => {
        hear = listener;
        return () => undefined;
      }
    );
    const signed = await signWaitingJoin();
    await waitFor(() => expect(subscribeInBlock).toHaveBeenCalled());
    const move = async (phase: InBlockPhase) => {
      await act(async () => {
        hear!({
          txId: op.tx_id,
          primaryType: "IdentityJoin",
          expiresAt: REQUEST_EXPIRES,
          height: 12,
          block: null,
          phase,
          resultName: null,
          scope: null,
          amount: null,
          wallet: JOINING_WALLET.toLowerCase(),
          seenAt: Date.now(),
          misses: 0,
          lapses: 0,
        });
      });
    };
    await move("waiting");
    expect(screen.getByText(STILL_WAITING)).toBeInTheDocument();
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ readHeight: 12 })
    );
    await act(async () => {
      await signed.client.invalidateQueries({
        queryKey: [QueryKey.CHAIN_IDENTITY],
      });
    });
    await waitFor(() =>
      expect(screen.queryByText(WAITING_LINE)).not.toBeInTheDocument()
    );
    return { ...signed, move };
  }

  it("doesn't say the join didn't go through while it can still go into a later block, its block not kept", () =>
    onFakeTimers(async () => {
      const { onIncluded } = await notKeptThenNotListed();
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      expect(screen.getByText(STILL_WAITING)).toBeInTheDocument();
      expectNoSecondSigning();
      expect(onIncluded).not.toHaveBeenCalled();
    }));

  it("says the join didn't go through once its time to go into another block has passed, without the action's line", () =>
    onFakeTimers(async () => {
      const { onIncluded, move } = await notKeptThenNotListed();
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      // The read the card makes once the join's time has passed is held.
      let answer: (read: ReturnType<typeof controlRead>) => void = () =>
        undefined;
      gateway["getIdentityControl"]!.mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        })
      );
      const controlReads = gateway["getIdentityControl"]!.mock.calls.length;
      await move("lapsed");
      await waitFor(() =>
        expect(
          gateway["getIdentityControl"]!.mock.calls.length
        ).toBeGreaterThan(controlReads)
      );
      // The read from before can't say the join went nowhere.
      expect(screen.queryByText(GONE_LINE)).not.toBeInTheDocument();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_000);
        answer(controlRead({ readHeight: 12 }));
      });
      expect(await screen.findByText(GONE_LINE)).toBeInTheDocument();
      expect(
        screen.queryByText(
          "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again."
        )
      ).not.toBeInTheDocument();
      expect(screen.queryByText(STILL_WAITING)).not.toBeInTheDocument();
      expectNoSecondSigning();
      expect(onIncluded).not.toHaveBeenCalled();
    }));
});

it("lets the wallet sign only once the asking identity's control read is in", async () => {
  let answer: (read: ReturnType<typeof controlRead>) => void = () => undefined;
  gateway["getIdentityControl"]!.mockReturnValue(
    new Promise((resolve) => {
      answer = resolve;
    })
  );
  renderRequests();
  expect(
    await screen.findByText(
      "Checking whether tester_one adds wallets at once or after a wait."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
  await act(async () => answer(controlRead()));
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  // Two long-standing wallets: the note says the join waits.
  expect(
    await screen.findByText(
      /^This wallet joins tester_one on .+ at the earliest/
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByText("This wallet joins tester_one.")
  ).not.toBeInTheDocument();
});

it("won't let the wallet sign when the asking identity's control read fails", async () => {
  gateway["getIdentityControl"]!.mockRejectedValue(new Error("unreachable"));
  renderRequests();
  expect(
    await screen.findByText(
      "6529.io can't read tester_one's long-standing wallets right now, so it can't tell whether this join would wait. Reload the page to try again."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled();
});

/** The asking identity with one long-standing wallet: a join applies at once. */
const oneLongStanding = (standing: "senior" | "probation" = "senior") =>
  controlRead({
    wallets: [
      { wallet: IDENTITY_WALLET, standing },
      {
        wallet: OTHER_WALLET,
        standing: standing === "senior" ? "junior" : "senior",
      },
    ],
    seniors: 1,
    atOnceSigners: 1,
  });

it("words the join from a fresh read when the card's read went stale before signing", async () => {
  // The card's read: one long-standing wallet, so the join would apply at
  // once. By the time the wallet signs, a second one is long-standing.
  gateway["getIdentityControl"]!.mockResolvedValueOnce(oneLongStanding());
  gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  expect(
    await screen.findByText(
      /^This wallet joins tester_one on .+ at the earliest, after 00:00 UTC, unless a long-standing wallet of that identity cancels it first\./
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByText("This wallet joins tester_one.")
  ).not.toBeInTheDocument();
  expect(gateway["getIdentityControl"]).toHaveBeenLastCalledWith(
    JOIN_PRINCIPAL
  );
});

it("keeps a join a fresh read after its block lists as waiting, though the card's read said it applies at once", async () => {
  const op = heldJoin();
  relay["sign"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  // The card's read and the read before signing: one long-standing wallet.
  // The read after the block lists the join as waiting.
  gateway["getIdentityControl"]!.mockResolvedValueOnce(oneLongStanding())
    .mockResolvedValueOnce(oneLongStanding())
    .mockResolvedValue(
      controlRead({
        pending: [
          waitingChange({
            changeId: joinChangeId(op.tx_id)!,
            proposer: IDENTITY_WALLET,
          }),
        ],
      })
    );
  const onIncluded = jest.fn();
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={client}>
      <ChainJoinRequests
        wallet={JOINING_WALLET}
        config={{} as Config}
        rejoinWaitMs={86_400_000}
        onChanged={() => void client.invalidateQueries()}
        onIncluded={onIncluded}
      />
    </QueryClientProvider>
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  expect(
    await screen.findByText("This wallet joins tester_one.")
  ).toBeInTheDocument();
  // Set just before the click, so it can't reach a later test.
  (awaitFinal as jest.Mock).mockResolvedValueOnce({
    status: "in_block",
    final: false,
    height: 12,
  });
  fireEvent.click(screen.getByRole("button", { name: "Sign with wallet" }));
  expect(
    await screen.findByText(
      /^This wallet joins tester_one on December 15, 2026, after 00:00 UTC/
    )
  ).toBeInTheDocument();
  expect(onIncluded).not.toHaveBeenCalled();
});

describe("handing a join to the page once a block took it", () => {
  const controlReads = () => gateway["getIdentityControl"]!.mock.calls.length;

  /**
   * Signs the join, with the asking identity's control rule deciding. A
   * block at `height` takes it (`undefined`: its status gives no height),
   * and every control read from then answers `read`. Returns once the
   * hand-off has asked for its read, with the count of reads by then.
   */
  async function signIntoBlock(
    height: number | undefined,
    read: ReturnType<typeof controlRead>
  ) {
    relay["sign"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
    gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
    const onIncluded = jest.fn();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ChainJoinRequests
          wallet={JOINING_WALLET}
          config={{} as Config}
          rejoinWaitMs={86_400_000}
          onChanged={jest.fn()}
          onIncluded={onIncluded}
        />
      </QueryClientProvider>
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Review and sign" })
    );
    const signButton = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    gateway["getIdentityControl"]!.mockResolvedValue(read);
    // Set just before the click, so it can't reach a later test.
    (awaitFinal as jest.Mock).mockResolvedValueOnce(
      height === undefined
        ? { status: "in_block", final: false }
        : { status: "in_block", final: false, height }
    );
    const reads = controlReads() + 1;
    fireEvent.click(signButton);
    await waitFor(() => expect(controlReads()).toBe(reads));
    return { onIncluded, reads };
  }

  /** Lets what is due answer, and moves the clock on by `ms`. */
  const moveOn = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms);
    });

  it("keeps the join while a read is from below its block or doesn't say its height, reads again every 15 seconds, and hands it over from a read at that height", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const { onIncluded, reads } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      await moveOn(1_000);
      // A read from before the join's block can't say whether it waits.
      expect(onIncluded).not.toHaveBeenCalled();
      // Nor can a read that doesn't say its height.
      gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 1);
      expect(onIncluded).not.toHaveBeenCalled();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 2);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
      // Then it reads no more.
      await moveOn(30_000);
      expect(controlReads()).toBe(reads + 2);
      expect(onIncluded).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("hands the join to the page from a read at its block's height that doesn't list it as waiting", async () => {
    const { onIncluded } = await signIntoBlock(
      12,
      controlRead({ readHeight: 12 })
    );
    await waitFor(() =>
      expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
    );
  });

  it("hands the join over as before when its block's status gives no height", async () => {
    const { onIncluded } = await signIntoBlock(undefined, controlRead());
    await waitFor(() =>
      expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
    );
  });

  it("keeps a join sent again while a read is from below the block Send again gave, and hands it over from a read at that height", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      // 6529.io can't reach the network on signing, so signing gives no
      // block. Send again puts the join in a block at height 12.
      relay["sign"]!.mockResolvedValue({
        ...heldJoin(),
        last_error: "The 6529 Network could not be reached: timeout",
      });
      relay["retry"]!.mockResolvedValue({
        ...heldJoin(),
        status: "SUBMITTED",
      });
      gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
      const onIncluded = jest.fn();
      const client = new QueryClient({
        defaultOptions: { queries: { retry: false } },
      });
      render(
        <QueryClientProvider client={client}>
          <ChainJoinRequests
            wallet={JOINING_WALLET}
            config={{} as Config}
            rejoinWaitMs={86_400_000}
            onChanged={jest.fn()}
            onIncluded={onIncluded}
          />
        </QueryClientProvider>
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Review and sign" })
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Sign with wallet" })
      );
      const sendAgain = await screen.findByRole("button", {
        name: "Send again",
      });
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 11 })
      );
      // Set just before the click, so it can't reach a later test.
      (awaitFinal as jest.Mock).mockResolvedValueOnce({
        status: "in_block",
        final: false,
        height: 12,
      });
      const reads = controlReads() + 1;
      fireEvent.click(sendAgain);
      await waitFor(() => expect(controlReads()).toBe(reads));
      await moveOn(1_000);
      // A read from before the block Send again gave can't say whether the
      // join waits: the card keeps it.
      expect(onIncluded).not.toHaveBeenCalled();
      expect(
        screen.getByText("Done. Final in a few minutes.")
      ).toBeInTheDocument();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
    } finally {
      jest.useRealTimers();
    }
  });

  /**
   * Gives the join's moves to every subscriber, so the card's action and
   * its hand-off both hear them: `move` tells them the join's next phase,
   * with the chain's reason when a block refused it, and `hearing` counts
   * them.
   */
  function hearMoves() {
    const listeners = new Set<(record: InBlockRecord) => void>();
    (subscribeInBlock as jest.Mock).mockImplementation(
      (listener: (record: InBlockRecord) => void) => {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      }
    );
    const move = async (
      phase: InBlockPhase,
      resultName: string | null = null
    ) => {
      await act(async () => {
        for (const listener of [...listeners]) {
          listener({
            txId: heldJoin().tx_id,
            primaryType: "IdentityJoin",
            expiresAt: heldJoin().expires_at,
            height: 12,
            block: null,
            phase,
            resultName,
            scope: null,
            amount: null,
            wallet: JOINING_WALLET.toLowerCase(),
            seenAt: Date.now(),
            misses: 0,
            lapses: 0,
          });
        }
      });
    };
    return { move, hearing: () => listeners.size };
  }

  /** Back to the module mock's own: nothing is heard. */
  const hearNothing = () =>
    (subscribeInBlock as jest.Mock).mockImplementation(() => () => undefined);

  it("hands the join over as final once its block is final while the card holds it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const { onIncluded } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      // The card's action and its hand-off both hear the join.
      await waitFor(() => expect(hearing()).toBe(2));
      await moveOn(1_000);
      expect(onIncluded).not.toHaveBeenCalled();
      await move("final");
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, true)
      );
      expect(onIncluded).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("keeps the join while its block isn't kept, and hands nothing over once its time to go into another block has passed", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const { onIncluded, reads } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      await waitFor(() => expect(hearing()).toBe(2));
      await moveOn(1_000);
      // Its block wasn't kept, and it can still go into another: a read at
      // that block's height that doesn't list it hands nothing over.
      await move("waiting");
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 1);
      expect(onIncluded).not.toHaveBeenCalled();
      // Its time to go into another block passed: the hold ends. The card
      // reads once more itself, for its own lines, and then no more.
      await move("lapsed");
      await moveOn(1_000);
      const settled = controlReads();
      await moveOn(30_000);
      expect(onIncluded).not.toHaveBeenCalled();
      expect(controlReads()).toBe(settled);
      // The card stays on the page.
      expect(
        screen.getByText(/^tester_one asks to add this wallet\./)
      ).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("keeps the newer read on the card when an older one answers after it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const { onIncluded, reads } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      await moveOn(1_000);
      // Two of the hand-off's reads overlap, and the older answers last.
      let answerOlder: (read: ReturnType<typeof controlRead>) => void = () =>
        undefined;
      let answerNewer: (read: ReturnType<typeof controlRead>) => void = () =>
        undefined;
      gateway["getIdentityControl"]!.mockReturnValueOnce(
        new Promise((resolve) => {
          answerOlder = resolve;
        })
      );
      await moveOn(15_000);
      gateway["getIdentityControl"]!.mockReturnValueOnce(
        new Promise((resolve) => {
          answerNewer = resolve;
        })
      );
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 2);
      // The newer read, at 13, doesn't list the join: it is handed over.
      await act(async () => answerNewer(controlRead({ readHeight: 13 })));
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
      // The older read, at 12, still lists it as waiting.
      const older = controlRead({
        readHeight: 12,
        pending: [
          waitingChange({
            changeId: joinChangeId(heldJoin().tx_id)!,
            proposer: IDENTITY_WALLET,
          }),
        ],
      });
      await act(async () => answerOlder(older));
      await moveOn(1_000);
      // The card still shows the newer read: no waiting line.
      expect(
        screen.queryByText(
          /^This wallet joins tester_one on .+, after 00:00 UTC, unless a long-standing wallet of that identity cancels it\./
        )
      ).not.toBeInTheDocument();
      expect(onIncluded).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
    }
  });

  it("hands the join over once, though an earlier read answers after the hand-over", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const { onIncluded, reads } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      await moveOn(1_000);
      // A read that answers late, from below the join's block.
      let answerLate: (read: ReturnType<typeof controlRead>) => void = () =>
        undefined;
      gateway["getIdentityControl"]!.mockReturnValueOnce(
        new Promise((resolve) => {
          answerLate = resolve;
        })
      );
      await moveOn(15_000);
      // The next read, at 12, doesn't list the join: it is handed over.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
      expect(controlReads()).toBe(reads + 2);
      // The late answer, at 11, starts no more reads.
      await act(async () => answerLate(controlRead({ readHeight: 11 })));
      await moveOn(30_000);
      expect(onIncluded).toHaveBeenCalledTimes(1);
      expect(controlReads()).toBe(reads + 2);
    } finally {
      jest.useRealTimers();
    }
  });

  it("ends the request once a final block refuses the join the card holds, and offers no signing again", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const { onIncluded } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      // The read is from below the join's block: the card holds it.
      await waitFor(() => expect(hearing()).toBe(2));
      await moveOn(1_000);
      expect(onIncluded).not.toHaveBeenCalled();
      // A final block refused it.
      await move("failed");
      const ended = await screen.findByText(
        "This request has ended. The wallet that asked can send a new one."
      );
      // In the joining wallet's words, above the ended line.
      const reason = screen.getByText(
        "The join didn't go through, and tester_one paid the fee for it. The 6529 Network didn't say why."
      );
      expect(reason.compareDocumentPosition(ended)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
      expect(
        screen.queryByRole("button", { name: "Review and sign" })
      ).not.toBeInTheDocument();
      await moveOn(30_000);
      expect(onIncluded).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  describe("a join the card holds, through a failed list read or sign-in", () => {
    const SIGN_IN =
      "Asked to add this wallet to an identity? Sign in to 6529.io with it to see the request.";
    const LOAD_ERROR =
      "6529.io can't list the requests for this wallet right now.";

    /** The line shows, and the card stays under it. */
    async function expectLineOverCard(line: string) {
      expect(await screen.findByText(line)).toBeInTheDocument();
      expect(
        screen.getByText(/^tester_one asks to add this wallet\./)
      ).toBeInTheDocument();
    }

    /** Nothing to sign again, and a read at 12 hands the join over once. */
    async function expectHoldKept(onIncluded: jest.Mock) {
      expect(
        screen.queryByRole("button", { name: "Review and sign" })
      ).not.toBeInTheDocument();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
      await moveOn(30_000);
      expect(onIncluded).toHaveBeenCalledTimes(1);
    }

    it("keeps the card while the list can't be read, with the line above it", async () => {
      jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
      try {
        const { onIncluded } = await signIntoBlock(
          12,
          controlRead({ readHeight: 11 })
        );
        await moveOn(1_000);
        // The list's next read, 30 seconds on, fails.
        relay["waiting"]!.mockRejectedValue(
          Object.assign(new Error("Service unavailable"), { status: 503 })
        );
        await moveOn(30_000);
        await expectLineOverCard(LOAD_ERROR);
        // It answers again, without the join this wallet signed.
        relay["waiting"]!.mockResolvedValue([]);
        fireEvent.click(screen.getByRole("button", { name: "Try again" }));
        await waitFor(() =>
          expect(screen.queryByText(LOAD_ERROR)).not.toBeInTheDocument()
        );
        await expectHoldKept(onIncluded);
      } finally {
        jest.useRealTimers();
      }
    });

    it.each([401, 403])(
      "keeps the card while the list answers %i, with the sign-in line above it",
      async (status) => {
        jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
        try {
          const { onIncluded } = await signIntoBlock(
            12,
            controlRead({ readHeight: 11 })
          );
          await moveOn(1_000);
          // The list's next read, 30 seconds on, is refused.
          relay["waiting"]!.mockRejectedValue(
            new ChainRelayError(status, "Unauthorized")
          );
          await moveOn(30_000);
          await expectLineOverCard(SIGN_IN);
          // Signed in again, the list answers.
          relay["waiting"]!.mockResolvedValue([]);
          fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
          await waitFor(() =>
            expect(screen.queryByText(SIGN_IN)).not.toBeInTheDocument()
          );
          await expectHoldKept(onIncluded);
        } finally {
          jest.useRealTimers();
        }
      }
    );

    it("keeps the card once 6529.io's session has lapsed, with the sign-in line above it", async () => {
      jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
      try {
        const { onIncluded } = await signIntoBlock(
          12,
          controlRead({ readHeight: 11 })
        );
        await moveOn(1_000);
        // The session's token goes. The list's next read, 30 seconds on,
        // no longer lists the join this wallet signed, and the list finds
        // the wallet signed out.
        (getAuthJwt as jest.Mock).mockReturnValue(null);
        relay["waiting"]!.mockResolvedValue([]);
        await moveOn(30_000);
        await expectLineOverCard(SIGN_IN);
        (getAuthJwt as jest.Mock).mockReturnValue("jwt");
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        await waitFor(() =>
          expect(screen.queryByText(SIGN_IN)).not.toBeInTheDocument()
        );
        await expectHoldKept(onIncluded);
      } finally {
        jest.useRealTimers();
      }
    });

    it("offers no signing under the sign-in line for a join cancelled before it was signed", async () => {
      jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
      try {
        renderRequests();
        fireEvent.click(
          await screen.findByRole("button", { name: "Review and sign" })
        );
        // Cancelled at the confirm step: nothing was signed.
        fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
        expect(
          await screen.findByRole("button", { name: "Review and sign" })
        ).toBeInTheDocument();
        await moveOn(1_000);
        // The list's next read, 30 seconds on, is refused.
        relay["waiting"]!.mockRejectedValue(
          new ChainRelayError(401, "Unauthorized")
        );
        await moveOn(30_000);
        await expectLineOverCard(SIGN_IN);
        expect(
          screen.queryByRole("button", { name: "Review and sign" })
        ).not.toBeInTheDocument();
        expect(relay["sign"]).not.toHaveBeenCalled();
      } finally {
        jest.useRealTimers();
      }
    });

    it("offers no signing from an open review under the sign-in line, and shows the review again once the list answers", async () => {
      jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
      try {
        renderRequests();
        fireEvent.click(
          await screen.findByRole("button", { name: "Review and sign" })
        );
        expect(
          await screen.findByRole("button", { name: "Sign with wallet" })
        ).toBeInTheDocument();
        await moveOn(1_000);
        // The list's next read, 30 seconds on, is refused.
        relay["waiting"]!.mockRejectedValue(
          new ChainRelayError(401, "Unauthorized")
        );
        await moveOn(30_000);
        // The sign-in line shows once that read has reached the card.
        await expectLineOverCard(SIGN_IN);
        expect(
          screen.queryByRole("button", { name: "Sign with wallet" })
        ).not.toBeInTheDocument();
        expect(mockSign).not.toHaveBeenCalled();
        expect(relay["sign"]).not.toHaveBeenCalled();
        // Signed in again, the list answers with the request.
        relay["waiting"]!.mockResolvedValue([heldJoin()]);
        fireEvent.click(screen.getByRole("button", { name: "Sign in" }));
        await waitFor(() =>
          expect(screen.queryByText(SIGN_IN)).not.toBeInTheDocument()
        );
        // The same review shows again.
        expect(
          await screen.findByRole("button", { name: "Sign with wallet" })
        ).toBeInTheDocument();
      } finally {
        jest.useRealTimers();
      }
    });
  });

  /**
   * Signs the join while 6529.io can't reach the network, so signing gives
   * no block. Send again puts it in a block at 12, and every control read
   * from then answers at 11. Returns once the hand-off has asked for its
   * read.
   */
  async function sendAgainIntoBlock() {
    relay["sign"]!.mockResolvedValue({
      ...heldJoin(),
      last_error: "The 6529 Network could not be reached: timeout",
    });
    relay["retry"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
    gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
    const onIncluded = jest.fn();
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ChainJoinRequests
          wallet={JOINING_WALLET}
          config={{} as Config}
          rejoinWaitMs={86_400_000}
          onChanged={jest.fn()}
          onIncluded={onIncluded}
        />
      </QueryClientProvider>
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Review and sign" })
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Sign with wallet" })
    );
    const sendAgain = await screen.findByRole("button", {
      name: "Send again",
    });
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ readHeight: 11 })
    );
    // Set just before the click, so it can't reach a later test.
    (awaitFinal as jest.Mock).mockResolvedValueOnce({
      status: "in_block",
      final: false,
      height: 12,
    });
    const reads = controlReads() + 1;
    fireEvent.click(sendAgain);
    await waitFor(() => expect(controlReads()).toBe(reads));
    return onIncluded;
  }

  it("says the request has ended once a final block refuses a join sent again, in place of what Send again gave", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const onIncluded = await sendAgainIntoBlock();
      // Only the hand-off hears the join: the action follows nothing.
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      expect(
        screen.getByText("Done. Final in a few minutes.")
      ).toBeInTheDocument();
      await move("failed");
      expect(
        await screen.findByText(
          "This request has ended. The wallet that asked can send a new one."
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Decline" })
      ).not.toBeInTheDocument();
      await moveOn(30_000);
      expect(onIncluded).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("says the block wasn't kept once a join sent again can't go into another, in place of what Send again gave", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const onIncluded = await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      await move("lapsed");
      expect(
        await screen.findByText(
          "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again."
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Decline" })
      ).not.toBeInTheDocument();
      await moveOn(30_000);
      expect(onIncluded).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("says a join sent again waits for a block once its block isn't kept, and hands it over once a block takes it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const onIncluded = await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      // Its block wasn't kept: it can still go into another.
      await move("waiting");
      expect(
        await screen.findByText("Waiting for a block.")
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      expect(onIncluded).not.toHaveBeenCalled();
      // A block took it: what Send again gave shows again, and the read 15
      // seconds after Send again, at 12, hands it over, once.
      await move("in_block");
      expect(
        screen.queryByText("Waiting for a block.")
      ).not.toBeInTheDocument();
      expect(
        screen.getByText("Done. Final in a few minutes.")
      ).toBeInTheDocument();
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
      await moveOn(30_000);
      expect(onIncluded).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("doesn't say a join sent again didn't go through while its block isn't kept, though a later read no longer lists it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      // Its block wasn't kept: it can still go into another.
      await move("waiting");
      // The read 15 seconds after Send again, at 12, lists the join as
      // waiting, for a day a week on: this test runs on today's clock.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          readHeight: 12,
          pending: [
            waitingChange({
              changeId: joinChangeId(heldJoin().tx_id)!,
              proposer: IDENTITY_WALLET,
              dueMs: Date.now() + 7 * 86_400_000,
            }),
          ],
        })
      );
      await moveOn(15_000);
      // The read 30 seconds after Send again, at 13, no longer lists it.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await moveOn(15_000);
      expect(
        screen.queryByText("Joining tester_one didn't go through.")
      ).not.toBeInTheDocument();
      expect(screen.getByText("Waiting for a block.")).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("says a join sent again didn't go through once its time to go into another block passed after its block wasn't kept", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      // Its block wasn't kept: it can still go into another.
      await move("waiting");
      // The read 15 seconds after Send again, at 12, lists the join as
      // waiting, for a day a week on: this test runs on today's clock.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          readHeight: 12,
          pending: [
            waitingChange({
              changeId: joinChangeId(heldJoin().tx_id)!,
              proposer: IDENTITY_WALLET,
              dueMs: Date.now() + 7 * 86_400_000,
            }),
          ],
        })
      );
      await moveOn(15_000);
      // Its time to go into another block passed. The read the card makes
      // then, at 13, no longer lists it.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await move("lapsed");
      expect(
        await screen.findByText("Joining tester_one didn't go through.")
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Waiting for a block.")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(
          "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again."
        )
      ).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("says a join sent again is done once its block is final, while a read lists it waiting", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const onIncluded = await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      // The read 15 seconds after Send again, at 12, lists the join as
      // waiting, for a day a week on: this test runs on today's clock.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          readHeight: 12,
          pending: [
            waitingChange({
              changeId: joinChangeId(heldJoin().tx_id)!,
              proposer: IDENTITY_WALLET,
              dueMs: Date.now() + 7 * 86_400_000,
            }),
          ],
        })
      );
      await moveOn(15_000);
      expect(
        screen.getByText("Done. Final in a few minutes.")
      ).toBeInTheDocument();
      // Its block is final.
      await move("final");
      expect(await screen.findByText("Done.")).toBeInTheDocument();
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      expect(onIncluded).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("shows a refusal in a block not final after Send again, as after signing, in place of what Send again gave", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      // Its block wasn't kept, and then a block not final refused it.
      await move("waiting");
      expect(
        await screen.findByText("Waiting for a block.")
      ).toBeInTheDocument();
      await move("in_block", "IDENTITY_FULL");
      expect(
        await screen.findByText(
          "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows."
        )
      ).toBeInTheDocument();
      expect(
        screen.queryByText("Done. Final in a few minutes.")
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText("Waiting for a block.")
      ).not.toBeInTheDocument();
      // A block took it after all: what Send again gave shows again.
      await move("in_block");
      expect(
        await screen.findByText("Done. Final in a few minutes.")
      ).toBeInTheDocument();
      expect(
        screen.queryByText(
          "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows."
        )
      ).not.toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("gives the reason in the joining wallet's words above the ended line once a final block refuses a join sent again, as after signing", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      await move("failed", "IDENTITY_FULL");
      const ended = await screen.findByText(
        "This request has ended. The wallet that asked can send a new one."
      );
      const reason = screen.getByText(
        "The join didn't go through, and tester_one paid the fee for it. tester_one has as many wallets as the 6529 Network allows."
      );
      expect(reason.compareDocumentPosition(ended)).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING
      );
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("doesn't say the join didn't go through while a block not final has refused it, though a later read no longer lists it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    const refusal =
      "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows.";
    // The waiting line, not the note before signing ("cancels it first").
    const waitingLine =
      /^This wallet joins tester_one on .+ cancels it\. If this wallet/;
    try {
      await signIntoBlock(12, controlRead({ readHeight: 11 }));
      await waitFor(() => expect(hearing()).toBe(2));
      await moveOn(1_000);
      // A block not final refused it: it may still go in.
      await move("in_block", "IDENTITY_FULL");
      expect(await screen.findByText(refusal)).toBeInTheDocument();
      // The read 15 seconds on, at 12, lists the join as waiting, for a day
      // a week on: this test runs on today's clock.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          readHeight: 12,
          pending: [
            waitingChange({
              changeId: joinChangeId(heldJoin().tx_id)!,
              proposer: IDENTITY_WALLET,
              dueMs: Date.now() + 7 * 86_400_000,
            }),
          ],
        })
      );
      await moveOn(15_000);
      // Once the read at 12 reaches the card, its waiting line shows.
      expect(await screen.findByText(waitingLine)).toBeInTheDocument();
      // The read 30 seconds on, at 13, no longer lists it.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await moveOn(15_000);
      // Once the read at 13 reaches the card, the waiting line goes.
      await waitFor(() =>
        expect(screen.queryByText(waitingLine)).not.toBeInTheDocument()
      );
      expect(
        screen.queryByText("Joining tester_one didn't go through.")
      ).not.toBeInTheDocument();
      expect(screen.getByText(refusal)).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("doesn't say the join didn't go through while signing's own answer is a refusal in a block not final, though a later read no longer lists it", async () => {
    relay["sign"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
    gateway["getIdentityControl"]!.mockResolvedValue(controlRead());
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <ChainJoinRequests
          wallet={JOINING_WALLET}
          config={{} as Config}
          rejoinWaitMs={86_400_000}
          onChanged={jest.fn()}
        />
      </QueryClientProvider>
    );
    fireEvent.click(
      await screen.findByRole("button", { name: "Review and sign" })
    );
    const signButton = await screen.findByRole("button", {
      name: "Sign with wallet",
    });
    // Set just before the click, so it can't reach a later test.
    (awaitFinal as jest.Mock).mockRejectedValueOnce(
      new ChainOperationError(
        "failed",
        "refused",
        "IDENTITY_FULL",
        {},
        {
          status: { status: "failed", final: false, height: 12 },
        }
      )
    );
    fireEvent.click(signButton);
    const refusal =
      "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows.";
    expect(await screen.findByText(refusal)).toBeInTheDocument();
    // The card's control query reads again, at 12, and lists the join as
    // waiting, for a day a week on.
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({
        readHeight: 12,
        pending: [
          waitingChange({
            changeId: joinChangeId(heldJoin().tx_id)!,
            proposer: IDENTITY_WALLET,
            dueMs: Date.now() + 7 * 86_400_000,
          }),
        ],
      })
    );
    await act(async () => {
      await client.invalidateQueries({
        queryKey: [QueryKey.CHAIN_IDENTITY, "control"],
      });
    });
    // The waiting line, not the note before signing ("cancels it first").
    const waitingLine =
      /^This wallet joins tester_one on .+ cancels it\. If this wallet/;
    // Once the read at 12 reaches the card, its waiting line shows.
    expect(await screen.findByText(waitingLine)).toBeInTheDocument();
    // It reads again, at 13, and no longer lists it.
    gateway["getIdentityControl"]!.mockResolvedValue(
      controlRead({ readHeight: 13 })
    );
    await act(async () => {
      await client.invalidateQueries({
        queryKey: [QueryKey.CHAIN_IDENTITY, "control"],
      });
    });
    // Once the read at 13 reaches the card, the waiting line goes.
    await waitFor(() =>
      expect(screen.queryByText(waitingLine)).not.toBeInTheDocument()
    );
    expect(
      screen.queryByText("Joining tester_one didn't go through.")
    ).not.toBeInTheDocument();
    expect(screen.getByText(refusal)).toBeInTheDocument();
  });

  it("doesn't say a join sent again didn't go through while a block not final has refused it, though a later read no longer lists it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    const refusal =
      "The 6529 Network refused the join. tester_one has as many wallets as the 6529 Network allows.";
    // The waiting line, not the note before signing ("cancels it first").
    const waitingLine =
      /^This wallet joins tester_one on .+ cancels it\. If this wallet/;
    try {
      await sendAgainIntoBlock();
      await waitFor(() => expect(hearing()).toBe(1));
      await moveOn(1_000);
      // A block not final refused it: it may still go in.
      await move("in_block", "IDENTITY_FULL");
      expect(await screen.findByText(refusal)).toBeInTheDocument();
      // The read 15 seconds after Send again, at 12, lists the join as
      // waiting, for a day a week on: this test runs on today's clock.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          readHeight: 12,
          pending: [
            waitingChange({
              changeId: joinChangeId(heldJoin().tx_id)!,
              proposer: IDENTITY_WALLET,
              dueMs: Date.now() + 7 * 86_400_000,
            }),
          ],
        })
      );
      await moveOn(15_000);
      // Once the read at 12 reaches the card, its waiting line shows.
      expect(await screen.findByText(waitingLine)).toBeInTheDocument();
      // The read 30 seconds after Send again, at 13, no longer lists it.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 13 })
      );
      await moveOn(15_000);
      // Once the read at 13 reaches the card, the waiting line goes.
      await waitFor(() =>
        expect(screen.queryByText(waitingLine)).not.toBeInTheDocument()
      );
      expect(
        screen.queryByText("Joining tester_one didn't go through.")
      ).not.toBeInTheDocument();
      expect(screen.getByText(refusal)).toBeInTheDocument();
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("keeps the join while a block not final has refused it, and hands it over from the next read once a block takes it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    const { move, hearing } = hearMoves();
    try {
      const { onIncluded, reads } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      await waitFor(() => expect(hearing()).toBe(2));
      await moveOn(1_000);
      // A block not final refused it, so it may still go in: the read 15
      // seconds on, at 12, hands nothing over.
      await move("in_block", "IDENTITY_FULL");
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({ readHeight: 12 })
      );
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 1);
      expect(onIncluded).not.toHaveBeenCalled();
      // A block took it after all: the read 30 seconds on, still at 12,
      // hands it over, once.
      await move("in_block");
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 2);
      await waitFor(() =>
        expect(onIncluded).toHaveBeenCalledWith(heldJoin().tx_id, false)
      );
      await moveOn(30_000);
      expect(onIncluded).toHaveBeenCalledTimes(1);
    } finally {
      jest.useRealTimers();
      hearNothing();
    }
  });

  it("reads no more once a read lists the join waiting, though an earlier read answers after it", async () => {
    jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
    try {
      const { onIncluded, reads } = await signIntoBlock(
        12,
        controlRead({ readHeight: 11 })
      );
      await moveOn(1_000);
      // The read 15 seconds on is slow: the next one answers first.
      let answerOlder: (read: ReturnType<typeof controlRead>) => void = () =>
        undefined;
      gateway["getIdentityControl"]!.mockReturnValueOnce(
        new Promise((resolve) => {
          answerOlder = resolve;
        })
      );
      await moveOn(15_000);
      // The read 30 seconds on, at 13, lists the join as waiting, for a day
      // a week on: this test runs on today's clock.
      gateway["getIdentityControl"]!.mockResolvedValue(
        controlRead({
          readHeight: 13,
          pending: [
            waitingChange({
              changeId: joinChangeId(heldJoin().tx_id)!,
              proposer: IDENTITY_WALLET,
              dueMs: Date.now() + 7 * 86_400_000,
            }),
          ],
        })
      );
      await moveOn(15_000);
      expect(controlReads()).toBe(reads + 2);
      // The slow read answers last, from below the join's block: it starts
      // no more reads.
      await act(async () => answerOlder(controlRead({ readHeight: 11 })));
      await moveOn(30_000);
      expect(controlReads()).toBe(reads + 2);
      expect(onIncluded).not.toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });
});

it("signs nothing when a fresh read before signing finds the asking wallet at its limit", async () => {
  gateway["getIdentityControl"]!.mockResolvedValueOnce(controlRead());
  gateway["getIdentityControl"]!.mockResolvedValue(
    controlRead({
      pending: [
        waitingChange({ proposer: IDENTITY_WALLET }),
        waitingChange({
          changeId: `0x${"c6".repeat(32)}`,
          proposer: IDENTITY_WALLET,
        }),
      ],
    })
  );
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Review and sign" })
    ).not.toBeInTheDocument()
  );
  expect(
    screen.queryByRole("button", { name: "Sign with wallet" })
  ).not.toBeInTheDocument();
  expect(
    screen.getByText(
      "The wallet of tester_one that asked already has 2 changes waiting, the most one wallet can have, so this join can't go through now."
    )
  ).toBeInTheDocument();
  expect(relay["sign"]).not.toHaveBeenCalled();
});

it("offers nothing to sign when the asking wallet is too new to add a wallet", async () => {
  gateway["getIdentityControl"]!.mockResolvedValue(
    oneLongStanding("probation")
  );
  renderRequests();
  expect(
    await screen.findByText(
      "The wallet of tester_one that asked is too new to add a wallet, so this join can't go through. One of that identity's long-standing wallets can ask instead."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Decline" })).toBeEnabled();
});

it("offers nothing to sign when the asking wallet already has 2 changes waiting", async () => {
  gateway["getIdentityControl"]!.mockResolvedValue(
    controlRead({
      pending: [
        waitingChange({ proposer: IDENTITY_WALLET }),
        waitingChange({
          changeId: `0x${"c6".repeat(32)}`,
          proposer: IDENTITY_WALLET,
        }),
      ],
    })
  );
  renderRequests();
  expect(
    await screen.findByText(
      "The wallet of tester_one that asked already has 2 changes waiting, the most one wallet can have, so this join can't go through now."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
});

it("offers nothing to sign when the asking identity already has 32 changes waiting", async () => {
  gateway["getIdentityControl"]!.mockResolvedValue(
    controlRead({
      pending: Array.from({ length: 32 }, (_, i) =>
        waitingChange({
          changeId: `0x${(i + 1).toString(16).padStart(64, "0")}`,
        })
      ),
    })
  );
  renderRequests();
  expect(
    await screen.findByText(
      "tester_one already has 32 changes waiting, the most an identity can have, so this join can't go through now."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
});

it("says no day for a listed join while the asking identity has signing rules", async () => {
  const op = heldJoin();
  gateway["getIdentityControl"]!.mockResolvedValue(
    controlRead({
      decides: false,
      policyInForce: true,
      pending: [
        waitingChange({
          changeId: joinChangeId(op.tx_id)!,
          proposer: IDENTITY_WALLET,
        }),
      ],
    })
  );
  renderRequests();
  expect(
    await screen.findByRole("button", { name: "Review and sign" })
  ).toBeInTheDocument();
  expect(screen.queryByText(/December 15/)).not.toBeInTheDocument();
});

it("says why when the chain refuses the join through the relay", async () => {
  relay["sign"]!.mockResolvedValue({
    ...heldJoin(),
    status: "FAILED",
    last_error:
      "The 6529 Network refused the operation: 0x210E REJOIN_WAIT, detail 1",
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. This wallet left another identity too recently to join this one yet."
    )
  ).toBeInTheDocument();
  expect(awaitFinal).not.toHaveBeenCalled();
});

it("only offers to decline when this wallet already belongs to an identity", async () => {
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: `0x${"0c".repeat(32)}`,
  });
  relay["cancel"]!.mockResolvedValue({ ...heldJoin(), status: "CANCELLED" });
  renderRequests();
  expect(
    await screen.findByText(
      "This wallet already belongs to an identity, so it can't join this one."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  await waitFor(() =>
    expect(relay["cancel"]).toHaveBeenCalledWith(heldJoin().tx_id)
  );
});

it("won't offer a held operation it can't check as this wallet's join", async () => {
  relay["waiting"]!.mockResolvedValue([
    { ...heldJoin(), tx_id: `0x${"99".repeat(32)}` },
  ]);
  renderRequests();
  expect(
    await screen.findByText(
      "This request isn't a wallet join this page can check, so it can't be signed here."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
});

it("says when the requests can't be listed, and lets the person try again", async () => {
  relay["waiting"]!.mockRejectedValueOnce(
    Object.assign(new Error("Service unavailable"), { status: 503 })
  );
  renderRequests();
  expect(
    await screen.findByText(
      "6529.io can't list the requests for this wallet right now."
    )
  ).toBeInTheDocument();
  relay["waiting"]!.mockResolvedValue([heldJoin()]);
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  expect(
    await screen.findByRole("button", { name: "Review and sign" })
  ).toBeInTheDocument();
});

it("tells the joiner who can send a held join again when the network can't be reached", async () => {
  relay["sign"]!.mockResolvedValue({
    ...heldJoin(),
    last_error: "The 6529 Network could not be reached: timeout",
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "Your signature is saved, but 6529.io couldn't reach the 6529 Network. Send it again in a minute."
    )
  ).toBeInTheDocument();
});

it("says the asking identity, not this wallet, is short of $fake6529", async () => {
  relay["sign"]!.mockResolvedValue({
    ...heldJoin(),
    status: "FAILED",
    last_error:
      "The 6529 Network refused the operation: 0x0305 FEE_UNCOVERED, detail 0",
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. tester_one doesn't have enough $fake6529 for the fee."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "This request has ended. The wallet that asked can send a new one."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("link", { name: "Get $fake6529 for fees." })
  ).not.toBeInTheDocument();
});

it("lets this wallet rejoin the identity it left without waiting", async () => {
  gateway["getWalletMembership"]!.mockResolvedValue({
    wallet: JOINING_WALLET,
    principalId: null,
    leftAt: { leftMs: Date.now() - 1_000, from: JOIN_PRINCIPAL },
  });
  renderRequests();
  expect(
    await screen.findByRole("button", { name: "Review and sign" })
  ).toBeInTheDocument();
});

it("says from this wallet's side why a join the chain ran didn't go through", async () => {
  relay["sign"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  (awaitFinal as jest.Mock).mockRejectedValueOnce(
    new ChainOperationError("failed", "refused", "IDENTITY_FULL")
  );
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The join didn't go through, and tester_one paid the fee for it. tester_one has as many wallets as the 6529 Network allows."
    )
  ).toBeInTheDocument();
});

it("won't say an identity asked when the asking wallet isn't one of its wallets", async () => {
  gateway["getIdentity"]!.mockResolvedValue({
    principalId: JOIN_PRINCIPAL,
    handle: "tester_one",
    wallets: [`0x${"55".repeat(20)}`],
  });
  renderRequests();
  expect(
    await screen.findByText(
      "The wallet that asked isn't one of tester_one's wallets, so this request can't be signed."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText(
      "A wallet that isn't one of tester_one's wallets asks to add this wallet. Signed by 0x000000…0000aa."
    )
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
});

it("says a request that closed since the list was read is no longer open", async () => {
  relay["sign"]!.mockRejectedValue(
    new ChainRelayError(400, "The operation is not open")
  );
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "Nothing changed. This request is no longer open: it was withdrawn, it expired, or it already went through."
    )
  ).toBeInTheDocument();
});

it("tells the joining wallet when fees rose while the request waited", async () => {
  relay["sign"]!.mockResolvedValue({
    ...heldJoin(),
    status: "FAILED",
    last_error: `/v1/submit: inadmissible: 0x0305 FEE_UNCOVERED, detail ${(0x100 + 13) * 0x10000}: the fee limit`,
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. Fees rose past the most the request allowed while it waited."
    )
  ).toBeInTheDocument();
});

it("keeps the card after signing, though the relay stops listing it, and sends a kept join again", async () => {
  relay["sign"]!.mockImplementation(async () => {
    // Once signed, the relay no longer lists the request for this wallet.
    relay["waiting"]!.mockResolvedValue([]);
    return {
      ...heldJoin(),
      last_error: "The 6529 Network could not be reached: timeout",
    };
  });
  relay["retry"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "Your signature is saved, but 6529.io couldn't reach the 6529 Network. Send it again in a minute."
    )
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Send again" }));
  await waitFor(() =>
    expect(relay["retry"]).toHaveBeenCalledWith(heldJoin().tx_id)
  );
  expect(awaitFinal).toHaveBeenCalledWith(
    heldJoin().tx_id,
    undefined,
    undefined,
    "included"
  );
  expect(await screen.findByText("Done.")).toBeInTheDocument();
});

it("offers no second signing once a join sent again is in, before a read lists it", async () => {
  relay["sign"]!.mockImplementation(async () => {
    relay["waiting"]!.mockResolvedValue([]);
    return {
      ...heldJoin(),
      last_error: "The 6529 Network could not be reached: timeout",
    };
  });
  relay["retry"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  fireEvent.click(await screen.findByRole("button", { name: "Send again" }));
  expect(await screen.findByText("Done.")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
});

it("says a join sent again is done, final in a few minutes, while its block isn't final", async () => {
  relay["sign"]!.mockImplementation(async () => {
    relay["waiting"]!.mockResolvedValue([]);
    return {
      ...heldJoin(),
      last_error: "The 6529 Network could not be reached: timeout",
    };
  });
  relay["retry"]!.mockResolvedValue({ ...heldJoin(), status: "SUBMITTED" });
  (awaitFinal as jest.Mock).mockResolvedValueOnce({
    status: "in_block",
    final: false,
    height: 12,
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  fireEvent.click(await screen.findByRole("button", { name: "Send again" }));
  expect(
    await screen.findByText("Done. Final in a few minutes.")
  ).toBeInTheDocument();
  await waitFor(() =>
    expect(followWrite).toHaveBeenCalledWith(
      expect.objectContaining({ txId: heldJoin().tx_id }),
      { status: "in_block", final: false, height: 12 },
      { wallet: JOINING_WALLET, write: null }
    )
  );
});

it("names an identity with no handle so it reads in a sentence", async () => {
  gateway["getIdentity"]!.mockResolvedValue({
    principalId: JOIN_PRINCIPAL,
    handle: null,
    wallets: [IDENTITY_WALLET],
  });
  renderRequests();
  expect(
    await screen.findByText(
      /^The identity 0x0a0a0a…0a0a0a asks to add this wallet\./
    )
  ).toBeInTheDocument();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  expect(
    await screen.findByText("This wallet joins the identity 0x0a0a0a…0a0a0a.")
  ).toBeInTheDocument();
});

it("gives the chain's reason code when no sentence fits the joining wallet", async () => {
  relay["sign"]!.mockResolvedValue({
    ...heldJoin(),
    status: "FAILED",
    last_error:
      "The 6529 Network refused the operation: 0x1009 WORK_EXHAUSTED, detail 0",
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(
    await screen.findByRole("button", { name: "Sign with wallet" })
  );
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. Its reason code is WORK_EXHAUSTED."
    )
  ).toBeInTheDocument();
});

it("won't offer to sign a request that has expired", async () => {
  relay["waiting"]!.mockResolvedValue([
    heldJoin(joinDraft({ expiresAt: Date.now() - 60_000 })),
  ]);
  renderRequests();
  expect(
    await screen.findByText("The request expired before it went through.")
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Review and sign" })
  ).not.toBeInTheDocument();
});

it("asks to sign in again when 6529.io's session has ended", async () => {
  relay["waiting"]!.mockRejectedValue(new ChainRelayError(401, "Unauthorized"));
  renderRequests();
  expect(
    await screen.findByText(
      "Asked to add this wallet to an identity? Sign in to 6529.io with it to see the request."
    )
  ).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Sign in" })).toBeInTheDocument();
});

it("takes a declined request off the page, even after a look at its fee", async () => {
  relay["cancel"]!.mockImplementation(async () => {
    relay["waiting"]!.mockResolvedValue([]);
    return { ...heldJoin(), status: "CANCELLED" };
  });
  renderRequests();
  fireEvent.click(
    await screen.findByRole("button", { name: "Review and sign" })
  );
  fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
  fireEvent.click(screen.getByRole("button", { name: "Decline" }));
  await waitFor(() =>
    expect(
      screen.queryByRole("button", { name: "Decline" })
    ).not.toBeInTheDocument()
  );
});

describe("the joining wallet's card, checked for a proxy only", () => {
  // Clicked in the test itself, just before it waits, so a refusal's
  // update lands inside that wait.
  const reviewButton = async () => {
    renderRequests();
    return screen.findByRole("button", { name: "Review and sign" });
  };

  it("refuses a proxy, with nothing read again, drafted, sent or signed", async () => {
    mockAuth = signedInAs(SIGNED_IN, {
      activeProfileProxy: { id: "proxy-1" },
    });
    const review = await reviewButton();
    const reads = gateway["getIdentityControl"]!.mock.calls.length;
    fireEvent.click(review);
    // Refused before the card reads the asking identity again.
    expect(gateway["getIdentityControl"]).toHaveBeenCalledTimes(reads);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Nothing changed. A proxy can't act on the 6529 Network. Switch back to your own identity, then try again."
    );
    expect(gateway["getIdentityControl"]).toHaveBeenCalledTimes(reads);
    expect(
      screen.queryByRole("button", { name: "Sign with wallet" })
    ).not.toBeInTheDocument();
    expect(relay["sign"]).not.toHaveBeenCalled();
    expect(mockSign).not.toHaveBeenCalled();
  });

  it.each([
    ["an identity that doesn't list it", signedInAs(SIGNED_IN)],
    ["no identity", signedInAs(null)],
    ["an identity still loading", signedInAs(null, { fetchingProfile: true })],
  ])(
    "lets the joining wallet sign when 6529.io shows %s as signed in",
    async (_name, auth) => {
      mockAuth = auth;
      const op = heldJoin();
      relay["sign"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
      fireEvent.click(await reviewButton());
      fireEvent.click(
        await screen.findByRole("button", { name: "Sign with wallet" })
      );
      await waitFor(() =>
        expect(relay["sign"]).toHaveBeenCalledWith(op.tx_id, {
          role: 4,
          key_type: 1,
          sig: "0x5252",
        })
      );
      expect(mockSign).toHaveBeenCalledTimes(1);
    }
  );
});
