import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { getAccount } from "wagmi/actions";
import {
  ChainDecisionDraftPanel,
  useChainDecisionPublisher,
} from "@/components/competitions/ChainDecisionPublish";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { useChainWavesActive } from "@/hooks/useWavesMovePhase";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  openChainDecision,
  writeChainDecision,
} from "@/lib/chain-waves/decisionWriters";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";
import {
  followedInBlock,
  inBlockOutcome,
  resumeInBlock,
} from "@/lib/chain-waves/inBlockWatch";

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: jest.fn(() => true),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ activeProfileProxy: null }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: "0x1111111111111111111111111111111111111111",
  }),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: jest.fn(() => ({
    address: "0x1111111111111111111111111111111111111111",
  })),
}));
jest.mock("@/lib/chain-waves/decisionWriters", () => ({
  writeChainDecision: jest.fn(),
  openChainDecision: jest.fn(),
  // The decision a held step 1 made, as the chain names it.
  createdDecisionId: (txId: string) =>
    `0x${txId.slice(2, 10)}${"d2".repeat(28)}`,
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  inBlockOutcome: jest.fn(),
  followedInBlock: jest.fn(() => []),
  resumeInBlock: jest.fn(),
}));

const WALLET = "0x1111111111111111111111111111111111111111";
const WAVE_ID: Hex = `0x${"22".repeat(32)}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const CREATE_TX: Hex = `0x${"c1".repeat(32)}`;
const OPEN_TX: Hex = `0x${"c2".repeat(32)}`;
const OPEN_AGAIN_TX: Hex = `0x${"c3".repeat(32)}`;
/** A step 1 a reload left in a block, and the decision it made. */
const HELD_TX: Hex = `0x${"c4".repeat(32)}`;
const HELD_DECISION: Hex = `0x${"c4".repeat(4)}${"d2".repeat(28)}`;
const RECEIPT = {
  decisionId: DECISION,
  createTxId: CREATE_TX,
  waveId: WAVE_ID,
};
const DONE =
  "Done. Final in a few minutes. It shows up in this wave's decisions once it's final.";
const OPEN = "Open the decision (step 2 of 2)";
const TWO_SIGNATURES =
  "Publishing on the 6529 Network takes two wallet signatures: one creates the decision, one opens it. Each has a fee.";

const wave = { id: "wave-uuid", chain_id: WAVE_ID } as ApiWave;
const draft = { title: "Pick of the week" } as ApiCompetitionDraftInput;
const write = writeChainDecision as jest.Mock;
const open = openChainDecision as jest.Mock;
const outcome = inBlockOutcome as jest.Mock;
const followed = followedInBlock as jest.Mock;
/** What the page runs once step 2 is final: the editor drops its copy. */
const whenFinal = jest.fn();

/** Each transaction's outcome; one not named stays in a block, not final. */
const outcomes = (byTx: Readonly<Record<string, Promise<string> | string>>) =>
  outcome.mockImplementation((txId: Hex) =>
    txId in byTx ? Promise.resolve(byTx[txId]) : new Promise(() => undefined)
  );

/** A promise the test settles. */
function later<T>() {
  let settle: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle: (value: T) => settle(value) };
}

type WriteInput = Parameters<typeof writeChainDecision>[2];

function Harness() {
  const publisher = useChainDecisionPublisher(wave, { whenFinal });
  if (publisher === null) {
    return <p>Published through 6529.io</p>;
  }
  // As the editor does: no second Publish once step 1 or 2 is in.
  return (
    <>
      {!publisher.done && !publisher.created && (
        <button type="button" onClick={() => void publisher.publish(draft)}>
          Publish
        </button>
      )}
      {publisher.status}
    </>
  );
}

const renderPublisher = () =>
  render(
    <WagmiContext.Provider value={{ chains: [] } as never}>
      <Harness />
    </WagmiContext.Provider>
  );

const steps = () =>
  screen.getAllByRole("listitem").map((item) => item.textContent);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(useChainWavesActive).mockReturnValue(true);
  // Final comes later: each step stays in a block, not final.
  outcome.mockReturnValue(new Promise(() => undefined));
  followed.mockReturnValue([]);
});

it("is not used in a wave whose writes stay on 6529.io", () => {
  jest.mocked(useChainWavesActive).mockReturnValue(false);
  renderPublisher();
  expect(screen.getByText("Published through 6529.io")).toBeInTheDocument();
});

it("says both signatures up front and is done once step 2 is in a block", async () => {
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onProgress?.(1, "wallet");
    input.onCreated?.(RECEIPT);
    input.onInBlock?.(1, CREATE_TX);
    input.onProgress?.(2, "wallet");
    input.onInBlock?.(2, OPEN_TX);
    return { ...RECEIPT, openTxId: OPEN_TX };
  });
  renderPublisher();
  expect(screen.getByText(TWO_SIGNATURES)).toBeInTheDocument();
  expect(screen.queryByText(DONE)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  expect(await screen.findByText(DONE)).toBeInTheDocument();
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: In a block, not final yet",
    "Step 2 of 2: Open it: In a block, not final yet",
  ]);
  expect(write).toHaveBeenCalledWith(
    expect.anything(),
    WALLET,
    expect.objectContaining({ waveId: WAVE_ID, scope: "wave-uuid", draft })
  );
  expect(outcome.mock.calls).toEqual([[CREATE_TX], [OPEN_TX]]);
  expect(screen.queryByRole("button", { name: OPEN })).not.toBeInTheDocument();
  // In a block isn't final: the editor keeps its copy of the draft.
  expect(whenFinal).not.toHaveBeenCalled();
});

it("says a step is final once its block is", async () => {
  outcome.mockResolvedValue("final");
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onCreated?.(RECEIPT);
    input.onInBlock?.(1, CREATE_TX);
    input.onInBlock?.(2, OPEN_TX);
    return { ...RECEIPT, openTxId: OPEN_TX };
  });
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  await waitFor(() =>
    expect(steps()).toEqual([
      "Step 1 of 2: Create the decision: Final",
      "Step 2 of 2: Open it: Final",
    ])
  );
  expect(whenFinal).toHaveBeenCalledTimes(1);
});

it("gives a refusal from a block not final yet in plain words, with no fee and no done", async () => {
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onProgress?.(1, "wallet");
    throw new ChainOperationError(
      "failed",
      "The 6529 Network refused this change: NOT_AUTHORIZED_FOR_OBJECT.",
      "NOT_AUTHORIZED_FOR_OBJECT",
      {},
      { status: { status: "failed", height: 57_100, final: false } }
    );
  });
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    /^Only a wave manager can create or open a decision here\.$/
  );
  expect(screen.queryByText(/fee was still charged/)).not.toBeInTheDocument();
  expect(screen.queryByText(DONE)).not.toBeInTheDocument();
  expect(steps()[0]).toBe("Step 1 of 2: Create the decision: Didn't go in");
  // Nothing was made, so there's nothing to open.
  expect(screen.queryByRole("button", { name: OPEN })).not.toBeInTheDocument();
});

it("offers step 2 alone when step 1 is in and step 2 didn't go in", async () => {
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onCreated?.(RECEIPT);
    input.onInBlock?.(1, CREATE_TX);
    input.onProgress?.(2, "wallet");
    throw Object.assign(new Error("User rejected the request."), {
      code: 4001,
    });
  });
  open.mockImplementation(
    async (
      _config,
      _wallet,
      input: Parameters<typeof openChainDecision>[2]
    ) => {
      input.onInBlock?.(2, OPEN_TX);
      return OPEN_TX;
    }
  );
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  const openButton = await screen.findByRole("button", { name: OPEN });
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: In a block, not final yet",
    "Step 2 of 2: Open it: Didn't go in",
  ]);
  expect(screen.queryByText(DONE)).not.toBeInTheDocument();

  fireEvent.click(openButton);

  expect(await screen.findByText(DONE)).toBeInTheDocument();
  expect(open).toHaveBeenCalledWith(
    expect.anything(),
    WALLET,
    expect.objectContaining({ decisionId: DECISION, scope: "wave-uuid" })
  );
  expect(write).toHaveBeenCalledTimes(1);
});

it.each([
  { phase: "lapsed", words: "The block it was in wasn't kept" },
  { phase: "failed", words: "Didn't go in" },
])(
  "takes Done back when step 2's block comes back $phase, and offers step 2 again",
  async ({ phase, words }) => {
    outcomes({
      [CREATE_TX]: "final",
      [OPEN_TX]: phase,
      [OPEN_AGAIN_TX]: "final",
    });
    write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
      input.onCreated?.(RECEIPT);
      input.onInBlock?.(1, CREATE_TX);
      input.onInBlock?.(2, OPEN_TX);
      return { ...RECEIPT, openTxId: OPEN_TX };
    });
    open.mockImplementation(
      async (
        _config,
        _wallet,
        input: Parameters<typeof openChainDecision>[2]
      ) => {
        input.onInBlock?.(2, OPEN_AGAIN_TX);
        return OPEN_AGAIN_TX;
      }
    );
    renderPublisher();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    const openButton = await screen.findByRole("button", { name: OPEN });
    expect(steps()).toEqual([
      "Step 1 of 2: Create the decision: Final",
      `Step 2 of 2: Open it: ${words}`,
    ]);
    expect(screen.queryByText(DONE)).not.toBeInTheDocument();
    expect(whenFinal).not.toHaveBeenCalled();
    // Step 1 stands: step 2 alone, never a second decision.
    expect(
      screen.queryByRole("button", { name: "Publish" })
    ).not.toBeInTheDocument();

    fireEvent.click(openButton);

    await waitFor(() =>
      expect(steps()).toEqual([
        "Step 1 of 2: Create the decision: Final",
        "Step 2 of 2: Open it: Final",
      ])
    );
    expect(screen.getByText(DONE)).toBeInTheDocument();
    expect(open).toHaveBeenCalledWith(
      expect.anything(),
      WALLET,
      expect.objectContaining({ decisionId: DECISION, scope: "wave-uuid" })
    );
    expect(write).toHaveBeenCalledTimes(1);
    expect(whenFinal).toHaveBeenCalledTimes(1);
  }
);

it.each([
  { phase: "lapsed", words: "The block it was in wasn't kept" },
  { phase: "failed", words: "Didn't go in" },
])(
  "takes the decision back when step 1's block comes back $phase, and offers Publish again",
  async ({ phase, words }) => {
    const stepOne = later<string>();
    outcomes({ [CREATE_TX]: stepOne.promise });
    write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
      input.onCreated?.(RECEIPT);
      input.onInBlock?.(1, CREATE_TX);
      input.onProgress?.(2, "wallet");
      throw Object.assign(new Error("User rejected the request."), {
        code: 4001,
      });
    });
    renderPublisher();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(
      await screen.findByRole("button", { name: OPEN })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Publish" })
    ).not.toBeInTheDocument();

    await act(async () => {
      stepOne.settle(phase);
    });

    expect(steps()[0]).toBe(`Step 1 of 2: Create the decision: ${words}`);
    // Nothing to open: the decision step 1 made didn't stand.
    expect(
      screen.queryByRole("button", { name: OPEN })
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(2));
    expect(open).not.toHaveBeenCalled();
    expect(whenFinal).not.toHaveBeenCalled();
  }
);

it("offers step 2 alone, never a second step 1, when no block held step 1 by the end of the wait", async () => {
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onProgress?.(1, "sending");
    // As the writer throws it: the decision step 1 made rides along.
    throw Object.assign(
      new ChainOperationError(
        "timeout",
        "Your decision was sent to the 6529 Network but isn't in a block yet."
      ),
      { step: 1, receipt: RECEIPT }
    );
  });
  open.mockImplementation(
    async (
      _config,
      _wallet,
      input: Parameters<typeof openChainDecision>[2]
    ) => {
      input.onInBlock?.(2, OPEN_TX);
      return OPEN_TX;
    }
  );
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  const openButton = await screen.findByRole("button", { name: OPEN });
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: Sent, not in a block yet",
    "Step 2 of 2: Open it: After step 1",
  ]);
  expect(
    screen.queryByRole("button", { name: "Publish" })
  ).not.toBeInTheDocument();

  fireEvent.click(openButton);

  expect(await screen.findByText(DONE)).toBeInTheDocument();
  expect(open).toHaveBeenCalledWith(
    expect.anything(),
    WALLET,
    expect.objectContaining({ decisionId: DECISION, scope: "wave-uuid" })
  );
  expect(write).toHaveBeenCalledTimes(1);
});

it("gives no decision to open when step 2, not step 1, timed out", async () => {
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onCreated?.(RECEIPT);
    input.onInBlock?.(1, CREATE_TX);
    input.onProgress?.(2, "sending");
    throw Object.assign(
      new ChainOperationError(
        "timeout",
        "Opening your decision was sent to the 6529 Network but isn't in a block yet."
      ),
      { step: 2, receipt: { ...RECEIPT, decisionId: HELD_DECISION } }
    );
  });
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  await waitFor(() =>
    expect(steps()[1]).toBe("Step 2 of 2: Open it: Sent, not in a block yet")
  );
  // Step 2 may still land: nothing more is offered until the page knows.
  expect(screen.queryByRole("button", { name: OPEN })).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Publish" })
  ).not.toBeInTheDocument();
});

const heldStepOne = (extra: Partial<InBlockRecord> = {}): InBlockRecord => ({
  txId: HELD_TX,
  primaryType: "DecisionCreate",
  expiresAt: 2_000,
  height: 100,
  block: null,
  phase: "in_block",
  resultName: null,
  scope: "wave-uuid",
  amount: null,
  wallet: WALLET,
  seenAt: 1_000,
  misses: 0,
  lapses: 0,
  ...extra,
});

it("after a reload, offers step 2 alone on the decision a step 1 still in a block made", async () => {
  followed.mockReturnValue([heldStepOne()]);
  open.mockImplementation(
    async (
      _config,
      _wallet,
      input: Parameters<typeof openChainDecision>[2]
    ) => {
      input.onInBlock?.(2, OPEN_TX);
      return OPEN_TX;
    }
  );
  renderPublisher();

  const openButton = await screen.findByRole("button", { name: OPEN });
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: In a block, not final yet",
    "Step 2 of 2: Open it: After step 1",
  ]);
  expect(
    screen.queryByRole("button", { name: "Publish" })
  ).not.toBeInTheDocument();
  expect(resumeInBlock).toHaveBeenCalled();
  expect(outcome).toHaveBeenCalledWith(HELD_TX);

  fireEvent.click(openButton);

  expect(await screen.findByText(DONE)).toBeInTheDocument();
  expect(open).toHaveBeenCalledWith(
    expect.anything(),
    WALLET,
    expect.objectContaining({ decisionId: HELD_DECISION, scope: "wave-uuid" })
  );
  expect(write).not.toHaveBeenCalled();
  expect(whenFinal).not.toHaveBeenCalled();
});

it("after a reload, offers Publish when the only step 1 held is another identity's or another wave's", async () => {
  followed.mockReturnValue([
    heldStepOne({ wallet: "0x2222222222222222222222222222222222222222" }),
    heldStepOne({ scope: "another-wave" }),
  ]);
  renderPublisher();
  await waitFor(() => expect(resumeInBlock).toHaveBeenCalled());
  expect(screen.getByRole("button", { name: "Publish" })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: OPEN })).not.toBeInTheDocument();
  expect(outcome).not.toHaveBeenCalled();
});

it("says step 2 is final when the decision was already open", async () => {
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onCreated?.(RECEIPT);
    input.onInBlock?.(1, CREATE_TX);
    input.onProgress?.(2, "preparing");
    return { ...RECEIPT, openTxId: null };
  });
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  await waitFor(() =>
    expect(steps()).toEqual([
      "Step 1 of 2: Create the decision: In a block, not final yet",
      "Step 2 of 2: Open it: Final",
    ])
  );
  expect(screen.getByText(DONE)).toBeInTheDocument();
  expect(whenFinal).toHaveBeenCalledTimes(1);
});

it("opens a draft the 6529 Network holds with one signature", async () => {
  open.mockImplementation(
    async (
      _config,
      _wallet,
      input: Parameters<typeof openChainDecision>[2]
    ) => {
      input.onInBlock?.(2, OPEN_TX);
      return OPEN_TX;
    }
  );
  render(
    <WagmiContext.Provider value={{ chains: [] } as never}>
      <ChainDecisionDraftPanel wave={wave} decisionId={DECISION} />
    </WagmiContext.Provider>
  );
  expect(
    screen.getByText("This decision is on the 6529 Network as a draft.")
  ).toBeInTheDocument();
  expect(screen.queryByText(TWO_SIGNATURES)).not.toBeInTheDocument();

  fireEvent.click(screen.getByRole("button", { name: OPEN }));

  expect(await screen.findByText(DONE)).toBeInTheDocument();
  expect(open).toHaveBeenCalledWith(
    expect.anything(),
    WALLET,
    expect.objectContaining({ decisionId: DECISION, scope: "wave-uuid" })
  );
  expect(write).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: OPEN })).not.toBeInTheDocument();
});

it("fails step 2, not step 1, when opening a draft finds no wallet", async () => {
  jest.mocked(getAccount).mockReturnValueOnce({ address: undefined } as never);
  render(
    <WagmiContext.Provider value={{ chains: [] } as never}>
      <ChainDecisionDraftPanel wave={wave} decisionId={DECISION} />
    </WagmiContext.Provider>
  );

  fireEvent.click(screen.getByRole("button", { name: OPEN }));

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(/Connect your wallet/)
  );
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: Final",
    "Step 2 of 2: Open it: Didn't go in",
  ]);
  expect(open).not.toHaveBeenCalled();
});

it("fails step 1 when publishing again finds no wallet, after step 2 was the last one tried", async () => {
  outcomes({ [CREATE_TX]: "lapsed" });
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onCreated?.(RECEIPT);
    input.onInBlock?.(1, CREATE_TX);
    input.onProgress?.(2, "wallet");
    throw Object.assign(new Error("User rejected the request."), {
      code: 4001,
    });
  });
  renderPublisher();
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));
  await waitFor(() =>
    expect(steps()).toEqual([
      "Step 1 of 2: Create the decision: The block it was in wasn't kept",
      "Step 2 of 2: Open it: Didn't go in",
    ])
  );
  jest.mocked(getAccount).mockReturnValueOnce({ address: undefined } as never);

  // Step 1 didn't stand, so Publish is back.
  fireEvent.click(screen.getByRole("button", { name: "Publish" }));

  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(/Connect your wallet/)
  );
  expect(steps()).toEqual([
    "Step 1 of 2: Create the decision: Didn't go in",
    "Step 2 of 2: Open it: After step 1",
  ]);
  expect(write).toHaveBeenCalledTimes(1);
});
