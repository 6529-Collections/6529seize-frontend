import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { loadSettleFlow } from "@/components/chain-waves/settle/loadSettleFlow";
import SettleResultPanel from "@/components/chain-waves/settle/SettleResultPanel";
import { ChainGatewayError } from "@/lib/chain-identity/gateway";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { SettleStage } from "@/lib/chain-waves/settle";
import {
  settlePlan,
  type ChainSettlement,
  type SettlePlan,
} from "@/lib/chain-waves/settlement";
import { invalidateCompetitionWave } from "@/services/api/competitions-api";

const WALLET = "0x1111111111111111111111111111111111111111";
let mockAccount: string | undefined = WALLET;

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockAccount }),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: mockAccount }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/chain-waves/settle/loadSettleFlow", () => ({
  loadSettleFlow: jest.fn(),
}));
jest.mock("@/services/api/competitions-api", () => ({
  invalidateCompetitionWave: jest.fn(async () => undefined),
}));
jest.mock("@/lib/chain-waves/optimistic", () => ({
  scheduleIndexRefresh: jest.fn(),
}));

const DECISION: Hex = `0x${"d1".repeat(32)}`;
const FEE = 2n * 10n ** 15n;
const DUE_WITH_FEE =
  "This result is ready. Anyone in the wave can settle it; it costs about 0.002 $fake6529.";
const DUE_NO_FEE = "This result is ready. Anyone in the wave can settle it.";
const PENDING =
  "Until someone settles it, this decision takes no new entries or votes. Later result times that pass before it's settled are skipped.";
const TOO_MUCH_WORK =
  "Even one entry is more work than this wallet's request can hold. Choose another wallet.";

const loadFlow = loadSettleFlow as jest.Mock;
const estimateSettleFee = jest.fn();
const settleResult = jest.fn();
const onRefresh = jest.fn();

const row = (overrides: Partial<ChainSettlement> = {}): ChainSettlement => ({
  decisionId: DECISION,
  due: true,
  occurrence: 2,
  resultTime: 9_000,
  activeEntries: 0,
  count: null,
  maxEntriesPerRequest: 10,
  ...overrides,
});

/** The estimate the flow gives: the fee, planned at the node's size or `cap`. */
const estimate = (shown: ChainSettlement, cap: number | null = null) => ({
  fee: FEE,
  plan: settlePlan(shown, cap) as SettlePlan,
});

interface PanelProps {
  readonly row?: ChainSettlement;
  readonly due?: boolean;
  readonly compact?: boolean;
  readonly label?: string;
}

function renderPanel(props: PanelProps = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const panel = (next: PanelProps) => (
    <SettleResultPanel
      row={next.row ?? row()}
      due={next.due ?? true}
      waveId="wave-1"
      onRefresh={onRefresh}
      compact={next.compact}
      label={next.label}
    />
  );
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <WagmiContext.Provider value={{} as never}>{children}</WagmiContext.Provider>
    </QueryClientProvider>
  );
  const view = render(panel(props), { wrapper });
  return { ...view, update: (next: PanelProps) => view.rerender(panel(next)) };
}

const settleButton = () => screen.getByRole("button", { name: "Settle result" });
/** The panel once its fee is known and the button is ready. */
const ready = async () => {
  await waitFor(() => expect(settleButton()).toBeEnabled());
};

beforeEach(() => {
  jest.clearAllMocks();
  mockAccount = WALLET;
  estimateSettleFee.mockImplementation(async (shown: ChainSettlement) =>
    estimate(shown)
  );
  settleResult.mockResolvedValue(undefined);
  loadFlow.mockResolvedValue({ estimateSettleFee, settleResult });
});

it("says the result is ready, what settling it costs and what waits for it", async () => {
  renderPanel();
  expect(await screen.findByText(DUE_WITH_FEE)).toBeInTheDocument();
  expect(screen.getByText(PENDING)).toBeInTheDocument();
  await ready();
  expect(estimateSettleFee).toHaveBeenCalledWith(row(), WALLET, expect.anything());
});

it("waits for the fee before the button asks for a signature", async () => {
  let resolve: (value: unknown) => void = () => undefined;
  estimateSettleFee.mockImplementation(
    () => new Promise((done) => (resolve = done))
  );
  renderPanel();
  expect(await screen.findByText("Working out the fee…")).toBeInTheDocument();
  expect(screen.getByText(DUE_NO_FEE)).toBeInTheDocument();
  expect(settleButton()).toBeDisabled();
  resolve(estimate(row()));
  await ready();
  expect(screen.queryByText("Working out the fee…")).not.toBeInTheDocument();
});

it("says when the fee couldn't be worked out, and keeps the button closed", async () => {
  estimateSettleFee.mockRejectedValue(new Error("gateway"));
  renderPanel();
  expect(
    await screen.findByText(
      "The fee couldn't be worked out. It tries again in a minute."
    )
  ).toBeInTheDocument();
  expect(screen.getByText(DUE_NO_FEE)).toBeInTheDocument();
  expect(settleButton()).toBeDisabled();
});

it("says when one entry is already more work than this wallet's request holds", async () => {
  estimateSettleFee.mockRejectedValue(
    new ChainOperationError("rejected", TOO_MUCH_WORK)
  );
  renderPanel();
  expect(await screen.findByText(TOO_MUCH_WORK)).toBeInTheDocument();
  expect(settleButton()).toBeDisabled();
});

it("keeps the button closed, with a plain reason, while the node can't size a request", () => {
  renderPanel({ row: row({ maxEntriesPerRequest: null }) });
  expect(
    screen.getByText("This request can't be sized yet. It tries again in a minute.")
  ).toBeInTheDocument();
  expect(settleButton()).toBeDisabled();
  expect(estimateSettleFee).not.toHaveBeenCalled();
});

it("says how many entries this wallet's request counts when that is fewer", async () => {
  const large = row({ activeEntries: 27 });
  estimateSettleFee.mockResolvedValue(estimate(large, 4));
  renderPanel({ row: large });
  expect(
    await screen.findByText("This wallet's request counts up to 4 entries at a time.")
  ).toBeInTheDocument();
  await ready();
});

it("shows nothing for a result that isn't due", () => {
  const { container } = renderPanel({ due: false });
  expect(container).toBeEmptyDOMElement();
  expect(estimateSettleFee).not.toHaveBeenCalled();
});

it("names the decision where a wave shows several", async () => {
  renderPanel({ label: "Decision 7" });
  expect(
    await screen.findByRole("heading", { name: "Decision 7" })
  ).toBeInTheDocument();
});

it("settles with one request, then says so once the result is no longer due", async () => {
  settleResult.mockImplementation(
    async (
      _config: unknown,
      _wallet: string,
      _input: unknown,
      onStage: (stage: SettleStage) => void
    ) => {
      onStage("wallet");
      onStage("sending");
    }
  );
  const view = renderPanel();
  await ready();
  fireEvent.click(settleButton());
  await waitFor(() => expect(onRefresh).toHaveBeenCalledTimes(1));
  expect(settleResult).toHaveBeenCalledWith(
    {},
    WALLET,
    { decisionId: DECISION, occurrence: 2 },
    expect.any(Function)
  );
  expect(invalidateCompetitionWave).toHaveBeenCalledWith(
    expect.anything(),
    "wave-1"
  );
  view.update({ due: false });
  expect(screen.getByText("Settled.")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("offers to continue a count that one request didn't finish", async () => {
  renderPanel({
    row: row({
      activeEntries: 27,
      count: { status: "counting", stage: "scoring", next: 10 },
    }),
  });
  expect(
    await screen.findByRole("button", { name: "Continue settling (2 of 3)" })
  ).toBeInTheDocument();
  expect(screen.queryByText("Settle result")).not.toBeInTheDocument();
});

it("plans n of m with the size this wallet's request holds", async () => {
  const underWay = row({
    activeEntries: 27,
    count: { status: "counting", stage: "scoring", next: 8 },
  });
  estimateSettleFee.mockResolvedValue(estimate(underWay, 4));
  renderPanel({ row: underWay });
  // 8 counted at 4 a request: two behind, five for the 19 left.
  expect(
    await screen.findByRole("button", { name: "Continue settling (3 of 7)" })
  ).toBeInTheDocument();
});

it.each(["RESULT_NOT_DUE", "DECISION_NOT_OPEN"])(
  "says already settled, and the fee a block still charged, for %s",
  async (name) => {
    settleResult.mockRejectedValue(
      new ChainOperationError(
        "failed",
        `The 6529 Network refused this change: ${name}.`,
        name,
        { feePaid: "1500000000000000" }
      )
    );
    const view = renderPanel();
    await ready();
    fireEvent.click(settleButton());
    expect(
      await screen.findByText(
        "Already settled; this request still paid its fee of 0.0015 $fake6529."
      )
    ).toBeInTheDocument();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    view.update({ due: false });
    expect(screen.getByText(/^Already settled; /)).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  }
);

it("says the fee a block charged exactly, never rounded up", async () => {
  settleResult.mockRejectedValue(
    new ChainOperationError(
      "failed",
      "The 6529 Network refused this change: RESULT_NOT_DUE.",
      "RESULT_NOT_DUE",
      { feePaid: "1500000000000001" }
    )
  );
  renderPanel();
  await ready();
  fireEvent.click(settleButton());
  expect(
    await screen.findByText(
      "Already settled; this request still paid its fee of 0.001500000000000001 $fake6529."
    )
  ).toBeInTheDocument();
  expect(screen.queryByText(/0\.001501/)).not.toBeInTheDocument();
});

it("still says a block charged the request when the node didn't say how much", async () => {
  settleResult.mockRejectedValue(
    new ChainOperationError(
      "failed",
      "The 6529 Network refused this change: DECISION_NOT_OPEN.",
      "DECISION_NOT_OPEN"
    )
  );
  renderPanel();
  await ready();
  fireEvent.click(settleButton());
  expect(
    await screen.findByText("Already settled; this request still paid its fee.")
  ).toBeInTheDocument();
  expect(screen.queryByText("Already settled")).not.toBeInTheDocument();
});

it.each([
  [
    "found before drafting",
    new ChainOperationError("rejected", "Already settled", "RESULT_NOT_DUE"),
  ],
  [
    "refused at admission",
    new ChainGatewayError(422, "inadmissible", "0x261B RESULT_NOT_DUE, detail 2"),
  ],
])("says plainly already settled when nothing was charged: %s", async (_case, failure) => {
  settleResult.mockRejectedValue(failure);
  renderPanel();
  await ready();
  fireEvent.click(settleButton());
  expect(await screen.findByText("Already settled")).toBeInTheDocument();
  expect(screen.queryByText(/paid its fee/)).not.toBeInTheDocument();
});

it("says what the wallet needs when it holds too little for the fee", async () => {
  settleResult.mockRejectedValue(
    new ChainOperationError(
      "rejected",
      "This wallet doesn't hold enough $fake6529 for the fee.",
      null,
      { needed: FEE.toString() }
    )
  );
  renderPanel();
  await ready();
  fireEvent.click(settleButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "You need about 0.002 $fake6529 in this wallet to settle."
  );
  expect(settleButton()).toBeEnabled();
});

it("goes quietly back to the button when the wallet declines", async () => {
  settleResult.mockRejectedValue(
    Object.assign(new Error("User rejected the request."), { code: 4001 })
  );
  renderPanel();
  await ready();
  fireEvent.click(settleButton());
  await waitFor(() => expect(settleResult).toHaveBeenCalledTimes(1));
  await ready();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByText("Already settled")).not.toBeInTheDocument();
  expect(onRefresh).not.toHaveBeenCalled();
});

it("stops with a plain message when settling doesn't load", async () => {
  renderPanel();
  await ready();
  loadFlow.mockRejectedValueOnce(new Error("Loading chunk 77 failed."));
  fireEvent.click(settleButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This part of the page didn't load. Try again."
  );
  expect(settleButton()).toBeEnabled();
  expect(settleResult).not.toHaveBeenCalled();
  // The next press loads it again.
  fireEvent.click(settleButton());
  await waitFor(() => expect(settleResult).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("asks for a connected wallet", async () => {
  mockAccount = undefined;
  renderPanel();
  await ready();
  expect(estimateSettleFee).toHaveBeenCalledWith(row(), null, expect.anything());
  fireEvent.click(settleButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Connect your wallet to act on the 6529 Network."
  );
  expect(settleResult).not.toHaveBeenCalled();
});

it("under a refusal that already says the result is due, shows the cost and the button", async () => {
  renderPanel({ compact: true });
  expect(
    await screen.findByText("It costs about 0.002 $fake6529.")
  ).toBeInTheDocument();
  expect(screen.queryByText(PENDING)).not.toBeInTheDocument();
  expect(screen.queryByText(/^This result is ready\./)).not.toBeInTheDocument();
  await ready();
  fireEvent.click(settleButton());
  await waitFor(() => expect(settleResult).toHaveBeenCalledTimes(1));
});

it("asks no signature in the compact form until the cost is shown", async () => {
  estimateSettleFee.mockImplementation(() => new Promise(() => undefined));
  renderPanel({ compact: true });
  expect(await screen.findByText("Working out the fee…")).toBeInTheDocument();
  expect(screen.queryByText(/^It costs about/)).not.toBeInTheDocument();
  expect(settleButton()).toBeDisabled();
});
