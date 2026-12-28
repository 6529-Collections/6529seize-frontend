import { act, render, screen, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainActionStatus from "@/components/chain-identity/ChainActionStatus";
import { ChainRuleVersionContext } from "@/components/chain-identity/chainRuleVersion";
import { useChainAction } from "@/components/chain-identity/useChainAction";
import type { ChainDraft, ChainTxStatus } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  submitAndAwait,
} from "@/lib/chain-identity/operation";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import { followWrite, writeOutcome } from "@/lib/chain-waves/followWrite";
import { subscribeInBlock } from "@/lib/chain-waves/inBlockWatch";

jest.mock("@/lib/chain-identity/operation", () => ({
  ...jest.requireActual("@/lib/chain-identity/operation"),
  submitAndAwait: jest.fn(),
}));
jest.mock("@/lib/chain-waves/followWrite", () => ({
  followWrite: jest.fn(async (draft: unknown) => draft),
  writeOutcome: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: jest.fn(),
}));

const TX: Hex = `0x${"ab".repeat(32)}`;
const draft = {
  txId: TX,
  unsigned: "0x02",
  fee: { maxFee: "1000000000000" },
  typedData: { primaryType: "HandleSet", message: { header: {} } },
} as unknown as ChainDraft;
const IN_BLOCK: ChainTxStatus = { status: "in_block", final: false, height: 7 };

type Listener = (record: InBlockRecord) => void;
let listeners: Listener[] = [];
/** Resolves the follower's outcome for the write. */
let settle: (outcome: "final" | "failed" | "lapsed" | null) => void;

const record = (
  phase: InBlockRecord["phase"],
  resultName: string | null = null
): InBlockRecord => ({
  txId: TX,
  primaryType: "HandleSet",
  expiresAt: Date.now() + 600_000,
  height: 7,
  block: null,
  phase,
  resultName,
  scope: null,
  amount: null,
  wallet: null,
  seenAt: Date.now(),
  misses: 0,
  lapses: 0,
});

const move = (next: InBlockRecord) =>
  act(() => {
    for (const listener of listeners) {
      listener(next);
    }
  });

interface Hooks {
  readonly afterIncluded?: jest.Mock;
  readonly afterFinal?: jest.Mock;
}

let confirmNow: () => Promise<void>;
let cancelNow: () => void;
const onDone = jest.fn();
const onMove = jest.fn();
const WALLET: Hex = "0x00000000000000000000000000000000000000aa";

function Harness({ hooks }: { readonly hooks: Hooks }) {
  const action = useChainAction(onDone, { onMove, wallet: WALLET });
  confirmNow = action.confirm;
  cancelNow = action.cancel;
  return (
    <>
      <span data-testid="busy">{String(action.busy)}</span>
      <button
        type="button"
        onClick={() =>
          void action.prepare(async () => ({
            draft,
            signer: { keyType: 1, sign: async () => "0x5151" as Hex },
            payer: "identity",
            ...hooks,
          }))
        }
      >
        Start
      </button>
      <ChainActionStatus
        state={action.state}
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
      />
    </>
  );
}

function renderHarness(hooks: Hooks = {}) {
  return render(
    <ChainRuleVersionContext.Provider value={6}>
      <Harness hooks={hooks} />
    </ChainRuleVersionContext.Provider>
  );
}

async function startAndConfirm() {
  act(() => screen.getByRole("button", { name: "Start" }).click());
  await screen.findByRole("button", { name: "Sign with wallet" });
  await act(async () => {
    await confirmNow();
  });
}

async function send(hooks: Hooks = {}) {
  const view = renderHarness(hooks);
  await startAndConfirm();
  return view;
}

const busy = () => screen.getByTestId("busy").textContent;

beforeEach(() => {
  jest.clearAllMocks();
  listeners = [];
  (subscribeInBlock as jest.Mock).mockImplementation((listener: Listener) => {
    listeners.push(listener);
    return () => {
      listeners = listeners.filter((item) => item !== listener);
    };
  });
  (writeOutcome as jest.Mock).mockImplementation(
    () =>
      new Promise((resolve) => {
        settle = resolve;
      })
  );
});

describe("useChainAction: done once a block holds the change", () => {
  it("waits only for a block, and says done with the note that it is final in a few minutes", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    await send();
    expect(submitAndAwait).toHaveBeenCalledWith(
      draft,
      [{ role: 0, keyType: 1, sig: "0x5151" }],
      undefined,
      "included"
    );
    expect(
      screen.getByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    expect(onDone).toHaveBeenCalledTimes(1);
    // Named "Your change" for the wallet, in the site's notices.
    await waitFor(() =>
      expect(followWrite).toHaveBeenCalledWith(draft, IN_BLOCK, {
        wallet: WALLET,
        write: null,
      })
    );
  });

  it("runs afterIncluded before it says done, and afterFinal only once the block is final", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    const order: string[] = [];
    const afterIncluded = jest.fn(() => {
      order.push("included");
    });
    const afterFinal = jest.fn();
    onDone.mockImplementation(() => order.push("done"));
    await send({ afterIncluded, afterFinal });
    expect(order).toEqual(["included", "done"]);
    await waitFor(() => expect(writeOutcome).toHaveBeenCalledWith(TX));
    expect(afterFinal).not.toHaveBeenCalled();

    move(record("final"));
    await act(async () => {
      settle("final");
    });
    expect(afterFinal).toHaveBeenCalledWith(draft, "final");
    expect(screen.getByText("Done.")).toBeInTheDocument();
    expect(
      screen.queryByText("Done. Final in a few minutes.")
    ).not.toBeInTheDocument();
    expect(afterIncluded).toHaveBeenCalledTimes(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it("says done without the note when the block was already final", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue({
      status: "final",
      height: 7,
    });
    const afterFinal = jest.fn();
    await send({ afterFinal });
    expect(screen.getByText("Done.")).toBeInTheDocument();
    await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
    await act(async () => {
      settle("final");
    });
    expect(afterFinal).toHaveBeenCalledWith(draft, "final");
  });

  it("says when the block that held it wasn't kept, and when its time passed", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    const afterFinal = jest.fn();
    await send({ afterFinal });
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("waiting"));
    expect(screen.getByText("Waiting for a block.")).toBeInTheDocument();
    move(record("lapsed"));
    expect(
      screen.getByText(
        "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again."
      )
    ).toBeInTheDocument();
    await act(async () => {
      settle("lapsed");
    });
    expect(afterFinal).not.toHaveBeenCalled();
  });

  it("shows no done for a refusal from a final block, and says the fee was charged", async () => {
    (submitAndAwait as jest.Mock).mockRejectedValue(
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: HANDLE_TAKEN.",
        "HANDLE_TAKEN",
        {},
        { status: { status: "failed", final: true, height: 7 }, draft }
      )
    );
    const afterIncluded = jest.fn();
    await send({ afterIncluded });
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^The change didn't go through, and its fee was still charged\./
    );
    expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
    expect(afterIncluded).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
    expect(followWrite).not.toHaveBeenCalled();
  });

  it("gives a refusal in a block not final yet its reason alone, and no done", async () => {
    const status: ChainTxStatus = {
      status: "failed",
      final: false,
      height: 7,
      result: { code: 1, name: "HANDLE_TAKEN", detail: 0 },
    };
    (submitAndAwait as jest.Mock).mockRejectedValue(
      new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: HANDLE_TAKEN.",
        "HANDLE_TAKEN",
        {},
        { status, draft }
      )
    );
    await send();
    const alert = screen.getByRole("alert");
    expect(alert).not.toHaveTextContent(/fee was still charged/);
    expect(alert).not.toHaveTextContent(/didn't go through|Nothing changed/);
    expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
    expect(onDone).not.toHaveBeenCalled();
    // Followed until its block is final: the refusal may not stand.
    await waitFor(() =>
      expect(followWrite).toHaveBeenCalledWith(draft, status, {
        wallet: WALLET,
        write: null,
      })
    );
  });

  it("says the fee was charged once a final block keeps the refusal", async () => {
    (submitAndAwait as jest.Mock).mockRejectedValue(
      new ChainOperationError(
        "failed",
        "refused",
        "HANDLE_TAKEN",
        {},
        { status: { status: "failed", final: false, height: 7 }, draft }
      )
    );
    const afterFinal = jest.fn();
    await send({ afterFinal });
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("failed", "HANDLE_TAKEN"));
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^The change didn't go through, and its fee was still charged\./
    );
    await act(async () => {
      settle("failed");
    });
    expect(afterFinal).toHaveBeenCalledWith(draft, "failed");
  });

  it("is done once a refusal in a block not final doesn't stand", async () => {
    (submitAndAwait as jest.Mock).mockRejectedValue(
      new ChainOperationError(
        "failed",
        "refused",
        "NONCE",
        {},
        { status: { status: "failed", final: false, height: 7 }, draft }
      )
    );
    const afterIncluded = jest.fn();
    await send({ afterIncluded });
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("in_block"));
    expect(
      screen.getByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    await waitFor(() => expect(afterIncluded).toHaveBeenCalledWith(draft));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
  it("takes back done when a final block refuses it after all, and re-reads the page on each move", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    await send();
    await waitFor(() => expect(listeners).toHaveLength(1));
    expect(onMove).not.toHaveBeenCalled();
    move(record("waiting"));
    expect(screen.getByText("Waiting for a block.")).toBeInTheDocument();
    // Still on its way: nothing is offered again meanwhile.
    expect(busy()).toBe("true");
    move(record("failed", "HANDLE_TAKEN"));
    expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^The change didn't go through, and its fee was still charged\./
    );
    expect(busy()).toBe("false");
    expect(onMove).toHaveBeenCalledTimes(2);
  });

  it("is busy while a refusal in a block not final may not stand", async () => {
    (submitAndAwait as jest.Mock).mockRejectedValue(
      new ChainOperationError(
        "failed",
        "refused",
        "NONCE",
        {},
        { status: { status: "failed", final: false, height: 7 }, draft }
      )
    );
    await send();
    expect(busy()).toBe("true");
  });

  it("asks for a reload, and is no longer busy, when a refusal not final is followed no more", async () => {
    (submitAndAwait as jest.Mock).mockRejectedValue(
      new ChainOperationError(
        "failed",
        "refused",
        "NONCE",
        {},
        { status: { status: "failed", final: false, height: 7 }, draft }
      )
    );
    await send();
    expect(busy()).toBe("true");
    await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
    await act(async () => {
      settle(null);
    });
    // Nothing said its block wasn't kept: the line says only that it
    // isn't followed any more.
    expect(
      screen.getByText(
        "This page stopped checking the change before it was final. Before you try again, reload the page to see whether the change went through."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/wasn't kept/)).not.toBeInTheDocument();
    expect(busy()).toBe("false");
  });

  it("says its block wasn't kept when a change waiting for a block is followed no more", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    await send();
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("waiting"));
    expect(busy()).toBe("true");
    await act(async () => {
      settle(null);
    });
    expect(
      screen.getByText(
        "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again."
      )
    ).toBeInTheDocument();
    expect(busy()).toBe("false");
  });

  it("keeps a done change done when it is followed no more", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    await send();
    await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
    await act(async () => {
      settle(null);
    });
    expect(
      screen.getByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
  });

  it("runs afterFinal once even after the page is gone", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    const afterFinal = jest.fn();
    const view = await send({ afterFinal });
    await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
    view.unmount();
    await act(async () => {
      settle("final");
    });
    expect(afterFinal).toHaveBeenCalledTimes(1);
    expect(afterFinal).toHaveBeenCalledWith(draft, "final");
  });

  it("runs afterFinal once after the page moved on to a new step, and shows nothing of it", async () => {
    (submitAndAwait as jest.Mock).mockResolvedValue(IN_BLOCK);
    const afterFinal = jest.fn();
    await send({ afterFinal });
    await waitFor(() => expect(writeOutcome).toHaveBeenCalled());
    act(() => cancelNow());
    move(record("waiting"));
    expect(screen.queryByText("Waiting for a block.")).not.toBeInTheDocument();
    await act(async () => {
      settle("final");
    });
    expect(afterFinal).toHaveBeenCalledTimes(1);
    expect(screen.queryByText("Done.")).not.toBeInTheDocument();
  });
});
