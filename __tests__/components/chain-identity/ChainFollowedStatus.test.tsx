import { act, render, screen, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainFollowedStatus from "@/components/chain-identity/ChainFollowedStatus";
import { ChainRuleVersionContext } from "@/components/chain-identity/chainRuleVersion";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import { writeOutcome } from "@/lib/chain-waves/followWrite";
import { subscribeInBlock } from "@/lib/chain-waves/inBlockWatch";

jest.mock("@/lib/chain-waves/followWrite", () => ({
  writeOutcome: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: jest.fn(),
}));

const TX: Hex = `0x${"ab".repeat(32)}`;
type Listener = (record: InBlockRecord) => void;
let listeners: Listener[] = [];
let settle: (outcome: "final" | "failed" | "lapsed" | null) => void;

const record = (
  phase: InBlockRecord["phase"],
  resultName: string | null = null,
  txId: Hex = TX
): InBlockRecord => ({
  txId,
  primaryType: "IdentityCreate",
  expiresAt: 0,
  height: 7,
  block: null,
  phase,
  resultName,
  scope: null,
  amount: null,
  wallet: null,
  seenAt: 0,
  misses: 0,
  lapses: 0,
});

const move = (next: InBlockRecord) =>
  act(() => {
    for (const listener of listeners) {
      listener(next);
    }
  });

const show = (onMove = jest.fn()) => {
  const view = render(
    <ChainRuleVersionContext.Provider value={6}>
      <ChainFollowedStatus txId={TX} onMove={onMove} />
    </ChainRuleVersionContext.Provider>
  );
  return { ...view, onMove };
};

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

describe("ChainFollowedStatus: the page shows a create or join after its section goes", () => {
  it("says done, final in a few minutes, then done once final", async () => {
    show();
    expect(
      screen.getByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
    await waitFor(() => expect(writeOutcome).toHaveBeenCalledWith(TX));
    await act(async () => {
      settle("final");
    });
    expect(screen.getByText("Done.")).toBeInTheDocument();
  });

  it("says when its block isn't kept and when a final block refuses it, re-reading the page each time", async () => {
    const { onMove } = show();
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("waiting"));
    expect(screen.getByText("Waiting for a block.")).toBeInTheDocument();
    // Another write's move changes nothing here.
    move(record("final", null, `0x${"cd".repeat(32)}`));
    expect(screen.getByText("Waiting for a block.")).toBeInTheDocument();
    move(record("failed", "IDENTITY_FULL"));
    expect(screen.queryByText(/^Done/)).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /^The change didn't go through, and its fee was still charged\./
    );
    expect(onMove).toHaveBeenCalledTimes(2);
  });

  it("asks for a reload, and tells the page, when a change waiting for a block is followed no more", async () => {
    const onState = jest.fn();
    render(
      <ChainRuleVersionContext.Provider value={6}>
        <ChainFollowedStatus txId={TX} onMove={jest.fn()} onState={onState} />
      </ChainRuleVersionContext.Provider>
    );
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("waiting"));
    expect(screen.getByText("Waiting for a block.")).toBeInTheDocument();
    await act(async () => {
      settle(null);
    });
    expect(
      screen.getByText(
        "The block it was in wasn't kept. Reload the page to see whether the change went in before you try again."
      )
    ).toBeInTheDocument();
    // The page holds create and join no more.
    expect(onState).toHaveBeenLastCalledWith({ kind: "unkept", lapsed: true });
  });

  it("says only that it stopped following, and tells the page, when a refusal not final is followed no more", async () => {
    const onState = jest.fn();
    render(
      <ChainRuleVersionContext.Provider value={6}>
        <ChainFollowedStatus txId={TX} onMove={jest.fn()} onState={onState} />
      </ChainRuleVersionContext.Provider>
    );
    await waitFor(() => expect(listeners).toHaveLength(1));
    move(record("in_block", "NONCE"));
    await act(async () => {
      settle(null);
    });
    expect(
      screen.getByText(
        "This page stopped checking the change before it was final. Before you try again, reload the page to see whether the change went through."
      )
    ).toBeInTheDocument();
    expect(screen.queryByText(/wasn't kept/)).not.toBeInTheDocument();
    // The page holds create and join no more.
    expect(onState).toHaveBeenLastCalledWith({ kind: "unfollowed" });
  });

  it("stays done when a change in a block is followed no more", async () => {
    show();
    await waitFor(() => expect(writeOutcome).toHaveBeenCalledWith(TX));
    await act(async () => {
      settle(null);
    });
    expect(
      screen.getByText("Done. Final in a few minutes.")
    ).toBeInTheDocument();
  });

  it("stops listening once the page leaves", async () => {
    const { unmount } = show();
    await waitFor(() => expect(listeners).toHaveLength(1));
    unmount();
    expect(listeners).toHaveLength(0);
  });
});
