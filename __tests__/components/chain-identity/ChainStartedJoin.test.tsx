import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import ChainStartedJoin, {
  type ControlReadStatus,
} from "@/components/chain-identity/ChainStartedJoin";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import {
  snapshotStartedJoins,
  startedJoins,
  type StartedJoin,
} from "@/lib/chain-identity/pendingJoin";
import { chainRelay } from "@/lib/chain-identity/relay";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import {
  heldJoin,
  IDENTITY_WALLET,
  JOIN_EXPIRES_AT,
  JOIN_PRINCIPAL,
  JOINING_WALLET,
} from "../../lib/chain-identity/joinFixture";
import {
  controlRead,
  lapsedChange,
  waitingChange,
} from "../../lib/chain-identity/controlFixture";
import { joinChangeId } from "@/lib/chain-identity/controlChanges";

const mockRequestAuth = jest.fn(async () => ({ success: true }));
jest.mock("@/components/auth/authContext", () => ({
  useAuth: () => ({ requestAuth: mockRequestAuth }),
}));
jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGateway: { getTx: jest.fn() },
}));
jest.mock("@/lib/chain-identity/relay", () => ({
  ...jest.requireActual("@/lib/chain-identity/relay"),
  chainRelay: { get: jest.fn(), retry: jest.fn(), cancel: jest.fn() },
}));

const relay = chainRelay as unknown as Record<string, jest.Mock>;
const gateway = chainGateway as unknown as Record<string, jest.Mock>;
const op = heldJoin();
const join: StartedJoin = {
  txId: op.tx_id,
  principalId: JOIN_PRINCIPAL,
  identityWallet: IDENTITY_WALLET,
  joiningWallet: JOINING_WALLET,
  expiresAtMs: JOIN_EXPIRES_AT,
};
const identity = (wallets: string[]) =>
  ({ principalId: JOIN_PRINCIPAL, wallets }) as unknown as ChainIdentity;

function renderRow(onChanged = jest.fn(), wallets = [IDENTITY_WALLET]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <ul>{children}</ul>
    </QueryClientProvider>
  );
  const view = render(
    <ChainStartedJoin
      join={join}
      identity={identity(wallets)}
      onChanged={onChanged}
    />,
    { wrapper: Wrapper }
  );
  return { ...view, onChanged };
}

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  startedJoins.save(join);
});

/** Runs `test` on fake timers, taken back afterwards. */
async function onFakeTimers(test: () => Promise<void>) {
  jest.useFakeTimers({ doNotFake: ["queueMicrotask"] });
  try {
    await test();
  } finally {
    jest.useRealTimers();
  }
}

/** The row's next poll of the chain, 5 s on. */
const nextPoll = () =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(5_000);
  });

it("follows a sent join on the chain and refreshes the identity once when it is final", async () => {
  relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  gateway["getTx"]!.mockResolvedValue({ status: "final", height: 9 });
  const { onChanged, rerender } = renderRow();
  expect(
    await screen.findByText(
      "Both wallets signed. Waiting for the 6529 Network to add 0x000000…0000bb."
    )
  ).toBeInTheDocument();
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
  // A new render with a new callback doesn't refresh again.
  const again = jest.fn();
  rerender(
    <ChainStartedJoin
      join={join}
      identity={identity([IDENTITY_WALLET])}
      onChanged={again}
    />
  );
  expect(again).not.toHaveBeenCalled();
  // Once the wallet is in the identity the row goes, and so does the record.
  rerender(
    <ChainStartedJoin
      join={join}
      identity={identity([IDENTITY_WALLET, JOINING_WALLET])}
      onChanged={again}
    />
  );
  await waitFor(() => expect(snapshotStartedJoins()).toEqual([]));
  expect(screen.queryByRole("listitem")).not.toBeInTheDocument();
});

it("refreshes the identity once a block holds the join, before its block is final", async () => {
  relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  gateway["getTx"]!.mockResolvedValue({
    status: "in_block",
    final: false,
    height: 9,
  });
  const { onChanged } = renderRow();
  await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
});

it("keeps following a join the identity shows until its block is final, and only then lets it go", () =>
  onFakeTimers(async () => {
    relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
    gateway["getTx"]!.mockResolvedValue({
      status: "in_block",
      final: false,
      height: 9,
    });
    const onChanged = jest.fn();
    const { rerender } = renderRow(onChanged);
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    // The identity read at the head has the wallet: done, final soon.
    rerender(
      <ChainStartedJoin
        join={join}
        identity={identity([IDENTITY_WALLET, JOINING_WALLET])}
        onChanged={onChanged}
      />
    );
    expect(
      await screen.findByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    expect(snapshotStartedJoins()).toHaveLength(1);
    // Final at the next poll: the identity is read again and the row lets
    // the join go.
    gateway["getTx"]!.mockResolvedValue({ status: "final", height: 9 });
    await nextPoll();
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(snapshotStartedJoins()).toEqual([]));
  }));

it("keeps a join the identity already shows on a fresh page until the chain says it is final", async () => {
  // A reload: the identity already has the wallet, and the relay isn't read.
  gateway["getTx"]!.mockResolvedValue({
    status: "in_block",
    final: false,
    height: 9,
  });
  renderRow(jest.fn(), [IDENTITY_WALLET, JOINING_WALLET]);
  expect(
    await screen.findByText("Done. Final in a few minutes.")
  ).toBeInTheDocument();
  await waitFor(() => expect(gateway["getTx"]).toHaveBeenCalled());
  expect(relay["get"]).not.toHaveBeenCalled();
  expect(snapshotStartedJoins()).toHaveLength(1);
});

it("keeps following a join whose block isn't kept, though the identity still shows it", () =>
  onFakeTimers(async () => {
    relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
    gateway["getTx"]!.mockResolvedValue({
      status: "in_block",
      final: false,
      height: 9,
    });
    const onChanged = jest.fn();
    renderRow(onChanged, [IDENTITY_WALLET, JOINING_WALLET]);
    expect(
      await screen.findByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    // A block holds it: the identity is read again, once.
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    // The block isn't kept: at the next poll the join is back in the pool.
    // The identity hasn't been read again yet and still shows the wallet.
    gateway["getTx"]!.mockResolvedValue({ status: "pending" });
    await nextPoll();
    expect(await screen.findByText("Waiting for a block.")).toBeInTheDocument();
    expect(snapshotStartedJoins()).toHaveLength(1);
    // The move reads the identity again.
    expect(onChanged).toHaveBeenCalledTimes(2);
  }));

it("gives a refusal not final its reason on a row the identity still shows", () =>
  onFakeTimers(async () => {
    relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
    gateway["getTx"]!.mockResolvedValue({
      status: "in_block",
      final: false,
      height: 9,
    });
    const onChanged = jest.fn();
    renderRow(onChanged, [IDENTITY_WALLET, JOINING_WALLET]);
    expect(
      await screen.findByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
    // That block isn't kept, and a block not final refuses the join. The
    // identity hasn't been read again yet and still shows the wallet.
    gateway["getTx"]!.mockResolvedValue({
      status: "failed",
      final: false,
      height: 10,
      result: { code: 0x2101, name: "ADDRESS_BOUND", detail: 1 },
    });
    await nextPoll();
    expect(
      await screen.findByText(
        "The 6529 Network refused the join. That wallet already belongs to an identity."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("Waiting for a block.")).not.toBeInTheDocument();
    // The refusal may not stand: the join is still followed.
    expect(snapshotStartedJoins()).toHaveLength(1);
    expect(onChanged).toHaveBeenCalledTimes(2);
  }));

it("lets a join the identity shows go once the chain says it is final", async () => {
  gateway["getTx"]!.mockResolvedValue({ status: "final", height: 9 });
  renderRow(jest.fn(), [IDENTITY_WALLET, JOINING_WALLET]);
  await waitFor(() => expect(snapshotStartedJoins()).toEqual([]));
});

it("gives a refusal in a block not final yet its reason alone, with no fee sentence", async () => {
  relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  gateway["getTx"]!.mockResolvedValue({
    status: "failed",
    final: false,
    height: 9,
    result: { code: 0x2101, name: "ADDRESS_BOUND", detail: 1 },
  });
  const { onChanged } = renderRow();
  expect(
    await screen.findByText(
      "The 6529 Network refused the join. That wallet already belongs to an identity."
    )
  ).toBeInTheDocument();
  expect(screen.queryByText(/fee was still charged/)).not.toBeInTheDocument();
  expect(onChanged).not.toHaveBeenCalled();
});

it("says the fee was charged when the chain ran the join and it failed", async () => {
  relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  gateway["getTx"]!.mockResolvedValue({
    status: "failed",
    result: { code: 0x2101, name: "ADDRESS_BOUND", detail: 1 },
  });
  renderRow();
  expect(
    await screen.findByText(
      "The join didn't go through, and its fee was still charged to your identity. That wallet already belongs to an identity. Take it off this list to start again."
    )
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Take off this list" }));
  expect(snapshotStartedJoins()).toEqual([]);
});

it("can always be taken off the list when the relay no longer has the join", async () => {
  relay["get"]!.mockRejectedValue(
    Object.assign(new Error("Not found"), { status: 404 })
  );
  renderRow();
  expect(
    await screen.findByText(
      "This join has ended: it expired, or a wallet withdrew it."
    )
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Take off this list" }));
  expect(snapshotStartedJoins()).toEqual([]);
});

it("asks to sign in when 6529.io's session is gone", async () => {
  relay["get"]!.mockRejectedValueOnce(
    Object.assign(new Error("Unauthorized"), { status: 401 })
  );
  relay["get"]!.mockResolvedValue(op);
  renderRow();
  fireEvent.click(await screen.findByRole("button", { name: "Sign in" }));
  await waitFor(() => expect(mockRequestAuth).toHaveBeenCalled());
  expect(
    await screen.findByText(/^Waiting for 0x000000…0000bb to sign, until/)
  ).toBeInTheDocument();
});

it("sends a fully signed join again after the network was unreachable, or withdraws it", async () => {
  relay["get"]!.mockResolvedValue({
    ...op,
    last_error: "The 6529 Network could not be reached: timeout",
    signers: op.signers.map((entry) => ({ ...entry, signed: true })),
  });
  relay["retry"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  relay["cancel"]!.mockResolvedValue({ ...op, status: "CANCELLED" });
  renderRow();
  expect(
    await screen.findByText(
      "Both wallets signed, but 6529.io couldn't reach the 6529 Network."
    )
  ).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Send again" }));
  await waitFor(() => expect(relay["retry"]).toHaveBeenCalledWith(op.tx_id));
  // The row is busy until the relay is read again.
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Withdraw" })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: "Withdraw" }));
  await waitFor(() => expect(relay["cancel"]).toHaveBeenCalledWith(op.tx_id));
  expect(snapshotStartedJoins()).toEqual([]);
});

it("ends a sent join the network no longer knows once it has expired", async () => {
  const expiredJoin = { ...join, expiresAtMs: Date.now() - 1_000 };
  gateway["getTx"]!.mockResolvedValue(null);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  // The relay's answer from before the expiry is still in the cache.
  client.setQueryData([QueryKey.CHAIN_IDENTITY, "relay", op.tx_id], {
    ...op,
    status: "SUBMITTED",
  });
  render(
    <QueryClientProvider client={client}>
      <ul>
        <ChainStartedJoin
          join={expiredJoin}
          identity={identity([IDENTITY_WALLET])}
          onChanged={jest.fn()}
        />
      </ul>
    </QueryClientProvider>
  );
  expect(
    await screen.findByText(
      "This join has ended: it expired, or a wallet withdrew it."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Take off this list" })
  ).toBeInTheDocument();
});

it("words a refusal the network didn't name as the general one", async () => {
  relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
  gateway["getTx"]!.mockResolvedValue({ status: "failed" });
  renderRow();
  expect(
    await screen.findByText(
      "The join didn't go through, and its fee was still charged to your identity. The 6529 Network didn't say why. Take it off this list to start again."
    )
  ).toBeInTheDocument();
});

it("keeps waiting while the network doesn't know a sent join that hasn't expired", () =>
  onFakeTimers(async () => {
    relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
    gateway["getTx"]!.mockResolvedValueOnce({ status: "pending" });
    gateway["getTx"]!.mockResolvedValue(null);
    renderRow();
    expect(
      await screen.findByText(
        "Both wallets signed. Waiting for the 6529 Network to add 0x000000…0000bb."
      )
    ).toBeInTheDocument();
    await waitFor(() => expect(gateway["getTx"]).toHaveBeenCalledTimes(1));
    await nextPoll();
    await waitFor(() => expect(gateway["getTx"]).toHaveBeenCalledTimes(2));
    expect(
      screen.getByText(
        "Both wallets signed. Waiting for the 6529 Network to add 0x000000…0000bb."
      )
    ).toBeInTheDocument();
  }));

describe("a join the identity control rule holds", () => {
  const changeId = joinChangeId(op.tx_id)!;
  // The relay's 23-hour window long gone: a later visit, during the wait.
  const pastWindow: StartedJoin = {
    ...join,
    expiresAtMs: Date.UTC(2026, 10, 1),
  };
  const renderWith = (
    control: ReturnType<typeof controlRead> | null,
    started: StartedJoin = join,
    controlStatus: ControlReadStatus = "ready",
    relayAnswer?: ReturnType<typeof heldJoin>
  ) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    // The relay's last answer, kept from before the window passed.
    if (relayAnswer !== undefined) {
      client.setQueryData(
        [QueryKey.CHAIN_IDENTITY, "relay", started.txId],
        relayAnswer
      );
    }
    const onChanged = jest.fn();
    const tree = (
      read: ReturnType<typeof controlRead> | null,
      status: ControlReadStatus
    ) => (
      <QueryClientProvider client={client}>
        <ul>
          <ChainStartedJoin
            join={started}
            identity={identity([IDENTITY_WALLET])}
            control={read}
            controlStatus={status}
            onChanged={onChanged}
          />
        </ul>
      </QueryClientProvider>
    );
    const view = render(tree(control, controlStatus));
    return {
      ...view,
      client,
      onChanged,
      /** The section's control read, answered later. */
      again: (
        read: ReturnType<typeof controlRead> | null,
        status: ControlReadStatus = "ready"
      ) => view.rerender(tree(read, status)),
    };
  };

  beforeEach(() => {
    relay["get"]!.mockResolvedValue({ ...op, status: "SUBMITTED" });
    gateway["getTx"]!.mockResolvedValue({ status: "final", height: 9 });
  });

  it("says the day it joins while the control read lists it as waiting", async () => {
    renderWith(controlRead({ pending: [waitingChange({ changeId })] }));
    expect(
      await screen.findByText(
        "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC, unless a long-standing wallet cancels it or it can no longer apply then."
      )
    ).toBeInTheDocument();
  });

  it("says the day it joins after the relay's window, without asking the relay", async () => {
    renderWith(
      controlRead({ pending: [waitingChange({ changeId })] }),
      pastWindow
    );
    expect(
      await screen.findByText(
        "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC, unless a long-standing wallet cancels it or it can no longer apply then."
      )
    ).toBeInTheDocument();
    expect(relay["get"]).not.toHaveBeenCalled();
    expect(screen.queryByText(/This join has ended/)).not.toBeInTheDocument();
  });

  it("says in words why it didn't apply, once it came due", async () => {
    renderWith(
      controlRead({ lapsed: [lapsedChange({ changeId })] }),
      pastWindow
    );
    expect(
      await screen.findByText(
        "Adding 0x000000…0000bb didn't apply. The wallet already belonged to an identity. Take it off this list."
      )
    ).toBeInTheDocument();
    expect(relay["get"]).not.toHaveBeenCalled();
  });

  it("says the wallet wasn't added when a read from its block on no longer lists it", async () => {
    renderWith(
      controlRead({ pending: [waitingChange()], readHeight: 9 }),
      pastWindow
    );
    expect(
      await screen.findByText(
        "0x000000…0000bb wasn't added: a long-standing wallet cancelled the join, or it didn't apply. Take it off this list."
      )
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Take off this list" })
    ).toBeInTheDocument();
  });

  it("claims nothing from a read made before the join's block", async () => {
    renderWith(controlRead({ pending: [waitingChange()], readHeight: 8 }));
    expect(
      await screen.findByText(
        "Both wallets signed. Waiting for the 6529 Network to add 0x000000…0000bb."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/wasn't added/)).not.toBeInTheDocument();
  });

  it("says a join it lists won't be added while the identity has signing rules", async () => {
    renderWith(
      controlRead({
        decides: false,
        policyInForce: true,
        pending: [waitingChange({ changeId })],
        readHeight: 9,
      })
    );
    expect(
      await screen.findByText(
        "0x000000…0000bb won't be added while your identity has signing rules. Take it off this list."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/December 15/)).not.toBeInTheDocument();
  });

  it("past the window, says it is checking until a late control read lists it, never that it ended", async () => {
    const { again } = renderWith(null, pastWindow, "loading");
    expect(
      await screen.findByText(
        "Checking whether 0x000000…0000bb has joined your identity."
      )
    ).toBeInTheDocument();
    await waitFor(() => expect(gateway["getTx"]).toHaveBeenCalled());
    expect(screen.queryByText(/This join has ended/)).not.toBeInTheDocument();
    again(controlRead({ pending: [waitingChange({ changeId })] }));
    expect(
      await screen.findByText(
        "0x000000…0000bb joins your identity on December 15, 2026, after 00:00 UTC, unless a long-standing wallet cancels it or it can no longer apply then."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/This join has ended/)).not.toBeInTheDocument();
  });

  it("says plainly that it can't read the join when the control read failed", async () => {
    renderWith(null, pastWindow, "failed");
    expect(
      await screen.findByText(
        "6529.io can't read this join right now. Reload the page to check again, or take it off this list."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/This join has ended/)).not.toBeInTheDocument();
  });

  const controlKey = [QueryKey.CHAIN_IDENTITY, "control", JOIN_PRINCIPAL];
  const fifteenSeconds = () =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(15_000);
    });

  it("reads a control read older than the join's block again, and says it is checking meanwhile", () =>
    onFakeTimers(async () => {
      const { client, again, onChanged } = renderWith(
        controlRead({ pending: [waitingChange()], readHeight: 8 }),
        pastWindow
      );
      const invalidate = jest.spyOn(client, "invalidateQueries");
      expect(
        await screen.findByText(
          "Checking whether 0x000000…0000bb has joined your identity."
        )
      ).toBeInTheDocument();
      // The join's final status refreshes the identity once; its effect
      // can land after the text shows.
      await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
      await fifteenSeconds();
      // The control read alone, not every read of the identity.
      expect(invalidate).toHaveBeenCalledWith({ queryKey: controlKey });
      expect(invalidate.mock.calls).toEqual(
        invalidate.mock.calls.map(() => [{ queryKey: controlKey }])
      );
      expect(onChanged).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByText(/This join has ended|wasn't added/)
      ).not.toBeInTheDocument();
      // A read from the join's block on: no more reads.
      again(controlRead({ pending: [waitingChange()], readHeight: 9 }));
      invalidate.mockClear();
      await fifteenSeconds();
      await fifteenSeconds();
      expect(invalidate).not.toHaveBeenCalled();
    }));

  it("reads a control read older than the join's block again past the window, though the relay's last answer was SUBMITTED", () =>
    onFakeTimers(async () => {
      const { client, again, onChanged } = renderWith(
        controlRead({ pending: [waitingChange()], readHeight: 8 }),
        pastWindow,
        "ready",
        { ...op, status: "SUBMITTED" }
      );
      const invalidate = jest.spyOn(client, "invalidateQueries");
      expect(
        await screen.findByText(
          "Both wallets signed. Waiting for the 6529 Network to add 0x000000…0000bb."
        )
      ).toBeInTheDocument();
      // The join's final status, read: it refreshes the identity once.
      await waitFor(() => expect(onChanged).toHaveBeenCalledTimes(1));
      await fifteenSeconds();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: controlKey });
      // The section's next read is from the join's block on: the row
      // says where the join went.
      again(controlRead({ pending: [waitingChange()], readHeight: 9 }));
      expect(
        await screen.findByText(
          "0x000000…0000bb wasn't added: a long-standing wallet cancelled the join, or it didn't apply. Take it off this list."
        )
      ).toBeInTheDocument();
      expect(screen.queryByText(/Both wallets signed/)).not.toBeInTheDocument();
    }));

  it("says the wallet wasn't added after a final block the node gives as in_block with final true", async () => {
    gateway["getTx"]!.mockResolvedValue({
      status: "in_block",
      final: true,
      height: 9,
    });
    renderWith(
      controlRead({ pending: [waitingChange()], readHeight: 9 }),
      pastWindow
    );
    expect(
      await screen.findByText(
        "0x000000…0000bb wasn't added: a long-standing wallet cancelled the join, or it didn't apply. Take it off this list."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Checking whether/)).not.toBeInTheDocument();
  });

  it("stops reading the control read again once the row is gone", () =>
    onFakeTimers(async () => {
      const { client, unmount } = renderWith(
        controlRead({ pending: [waitingChange()], readHeight: 8 }),
        pastWindow
      );
      const invalidate = jest.spyOn(client, "invalidateQueries");
      expect(
        await screen.findByText(
          "Checking whether 0x000000…0000bb has joined your identity."
        )
      ).toBeInTheDocument();
      await fifteenSeconds();
      expect(invalidate).toHaveBeenCalledWith({ queryKey: controlKey });
      unmount();
      invalidate.mockClear();
      await fifteenSeconds();
      await fifteenSeconds();
      expect(invalidate).not.toHaveBeenCalled();
    }));

  it("counts the wallet as joined once the control read has it, though the identity's read doesn't yet", async () => {
    renderWith(
      controlRead({
        wallets: [
          ...controlRead().wallets,
          { wallet: JOINING_WALLET, standing: "probation" },
        ],
        readHeight: 9,
      }),
      pastWindow
    );
    await waitFor(() => expect(gateway["getTx"]).toHaveBeenCalled());
    // Final and joined: the row goes, with no word of an end.
    await waitFor(() =>
      expect(screen.queryByRole("listitem")).not.toBeInTheDocument()
    );
    expect(
      screen.queryByText(/This join has ended|wasn't added/)
    ).not.toBeInTheDocument();
  });

  it("says why a block refused it, after the window too", async () => {
    gateway["getTx"]!.mockResolvedValue({
      status: "failed",
      final: true,
      height: 9,
      result: { code: "0x2105", name: "IDENTITY_FULL", detail: 0 },
    });
    renderWith(controlRead(), pastWindow);
    expect(
      await screen.findByText(
        /^The join didn't go through, and its fee was still charged to your identity\./
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/This join has ended/)).not.toBeInTheDocument();
  });
});
