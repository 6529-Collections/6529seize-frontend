import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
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
import { inBlockOutcome } from "@/lib/chain-waves/inBlockWatch";

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: jest.fn(() => true),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ activeProfileProxy: null }),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({
    address: "0x1111111111111111111111111111111111111111",
  }),
}));
jest.mock("@/lib/chain-waves/decisionWriters", () => ({
  writeChainDecision: jest.fn(),
  openChainDecision: jest.fn(),
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  inBlockOutcome: jest.fn(),
}));

const WALLET = "0x1111111111111111111111111111111111111111";
const WAVE_ID: Hex = `0x${"22".repeat(32)}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const CREATE_TX: Hex = `0x${"c1".repeat(32)}`;
const OPEN_TX: Hex = `0x${"c2".repeat(32)}`;
const RECEIPT = {
  decisionId: DECISION,
  createTxId: CREATE_TX,
  waveId: WAVE_ID,
};
const DONE =
  "Done. Final in a few minutes. It shows up in this wave's decisions once it's final.";
const TWO_SIGNATURES =
  "Publishing on the 6529 Network takes two wallet signatures: one creates the decision, one opens it. Each has a fee.";

const wave = { id: "wave-uuid", chain_id: WAVE_ID } as ApiWave;
const draft = { title: "Pick of the week" } as ApiCompetitionDraftInput;
const write = writeChainDecision as jest.Mock;
const open = openChainDecision as jest.Mock;
const outcome = inBlockOutcome as jest.Mock;

type WriteInput = Parameters<typeof writeChainDecision>[2];

function Harness() {
  const publisher = useChainDecisionPublisher(wave);
  if (publisher === null) {
    return <p>Published through 6529.io</p>;
  }
  return (
    <>
      <button type="button" onClick={() => void publisher.publish(draft)}>
        Publish
      </button>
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
  expect(
    screen.queryByRole("button", { name: "Open the decision (step 2 of 2)" })
  ).not.toBeInTheDocument();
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
    /^Only a wave manager can create a decision here\.$/
  );
  expect(screen.queryByText(/fee was still charged/)).not.toBeInTheDocument();
  expect(screen.queryByText(DONE)).not.toBeInTheDocument();
  expect(steps()[0]).toBe("Step 1 of 2: Create the decision: Didn't go in");
  // Nothing was made, so there's nothing to open.
  expect(
    screen.queryByRole("button", { name: "Open the decision (step 2 of 2)" })
  ).not.toBeInTheDocument();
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

  const openButton = await screen.findByRole("button", {
    name: "Open the decision (step 2 of 2)",
  });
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

  fireEvent.click(
    screen.getByRole("button", { name: "Open the decision (step 2 of 2)" })
  );

  expect(await screen.findByText(DONE)).toBeInTheDocument();
  expect(open).toHaveBeenCalledWith(
    expect.anything(),
    WALLET,
    expect.objectContaining({ decisionId: DECISION, scope: "wave-uuid" })
  );
  expect(write).not.toHaveBeenCalled();
  expect(
    screen.queryByRole("button", { name: "Open the decision (step 2 of 2)" })
  ).not.toBeInTheDocument();
});
