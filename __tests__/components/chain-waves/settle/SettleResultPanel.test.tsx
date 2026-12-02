import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { loadSettleFlow } from "@/components/chain-waves/settle/loadSettleFlow";
import SettleResultPanel from "@/components/chain-waves/settle/SettleResultPanel";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { SettleStage } from "@/lib/chain-waves/settle";
import type { ChainSettlement } from "@/lib/chain-waves/settlement";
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
const PENDING =
  "Until someone settles it, this decision takes no new entries or votes. Later result times that pass before it's settled are skipped.";

const loadFlow = loadSettleFlow as jest.Mock;
const estimateSettleFee = jest.fn();
const settleResult = jest.fn();
const onRefresh = jest.fn();

const row = (overrides: Partial<ChainSettlement> = {}): ChainSettlement => ({
  decisionId: DECISION,
  due: true,
  occurrence: 2,
  resultTime: 1_764_000_000_000,
  activeEntries: 0,
  count: null,
  maxEntriesPerRequest: 10,
  draft: { body: { maxEntries: 10 } },
  ...overrides,
});

interface PanelProps {
  readonly row?: ChainSettlement;
  readonly due?: boolean;
  readonly compact?: boolean;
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
    />
  );
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <WagmiContext.Provider value={{} as never}>{children}</WagmiContext.Provider>
    </QueryClientProvider>
  );
  const view = render(panel(props), { wrapper });
  return {
    ...view,
    update: (next: PanelProps) => view.rerender(panel(next)),
  };
}

const settleButton = () => screen.getByRole("button", { name: "Settle result" });

beforeEach(() => {
  jest.clearAllMocks();
  mockAccount = WALLET;
  estimateSettleFee.mockResolvedValue(FEE);
  settleResult.mockResolvedValue(undefined);
  loadFlow.mockResolvedValue({ estimateSettleFee, settleResult });
});

it("says the result is ready, what settling it costs and what waits for it", async () => {
  renderPanel();
  expect(await screen.findByText(DUE_WITH_FEE)).toBeInTheDocument();
  expect(screen.getByText(PENDING)).toBeInTheDocument();
  expect(settleButton()).toBeEnabled();
  expect(estimateSettleFee).toHaveBeenCalledWith(
    { decisionId: DECISION, occurrence: 2, maxEntries: 1 },
    WALLET,
    expect.anything()
  );
});

it("says the result is ready while the fee isn't known", async () => {
  estimateSettleFee.mockRejectedValue(new Error("gateway"));
  renderPanel();
  await waitFor(() => expect(estimateSettleFee).toHaveBeenCalled());
  expect(
    screen.getByText("This result is ready. Anyone in the wave can settle it.")
  ).toBeInTheDocument();
  expect(screen.queryByText(DUE_WITH_FEE)).not.toBeInTheDocument();
});

it("shows nothing for a result that isn't due", () => {
  const { container } = renderPanel({ due: false });
  expect(container).toBeEmptyDOMElement();
  expect(estimateSettleFee).not.toHaveBeenCalled();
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
  expect(settleButton()).toBeEnabled();
  view.update({ due: false });
  expect(screen.getByText("Settled.")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
});

it("offers to continue a count that one request didn't finish", () => {
  renderPanel({
    row: row({
      activeEntries: 27,
      count: { status: "counting", stage: "scoring", next: 10 },
    }),
  });
  expect(
    screen.getByRole("button", { name: "Continue settling (2 of 3)" })
  ).toBeInTheDocument();
  expect(screen.queryByText("Settle result")).not.toBeInTheDocument();
});

it("says already settled when another request counted it first, and reads it again", async () => {
  settleResult.mockRejectedValue(
    new ChainOperationError(
      "failed",
      "The 6529 Network refused this change: RESULT_NOT_DUE.",
      "RESULT_NOT_DUE"
    )
  );
  const view = renderPanel();
  fireEvent.click(settleButton());
  expect(await screen.findByText("Already settled")).toBeInTheDocument();
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  view.update({ due: false });
  expect(screen.getByText("Already settled")).toBeInTheDocument();
  expect(screen.queryByRole("button")).not.toBeInTheDocument();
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
  fireEvent.click(settleButton());
  await waitFor(() => expect(settleButton()).toBeEnabled());
  expect(settleResult).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  expect(screen.queryByText("Already settled")).not.toBeInTheDocument();
  expect(onRefresh).not.toHaveBeenCalled();
});

it("stops with a plain message when settling doesn't load", async () => {
  loadFlow.mockRejectedValue(new Error("Loading chunk 77 failed."));
  renderPanel();
  fireEvent.click(settleButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This part of the page didn't load. Try again."
  );
  expect(settleButton()).toBeEnabled();
  expect(settleResult).not.toHaveBeenCalled();
  // The next press loads it again.
  loadFlow.mockResolvedValue({ estimateSettleFee, settleResult });
  fireEvent.click(settleButton());
  await waitFor(() => expect(settleResult).toHaveBeenCalledTimes(1));
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("asks for a connected wallet", async () => {
  mockAccount = undefined;
  renderPanel();
  await waitFor(() =>
    expect(estimateSettleFee).toHaveBeenCalledWith(
      expect.anything(),
      null,
      expect.anything()
    )
  );
  fireEvent.click(settleButton());
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Connect your wallet to act on the 6529 Network."
  );
  expect(settleResult).not.toHaveBeenCalled();
});

it("under a refusal that already says the result is due, shows only the button", async () => {
  renderPanel({ compact: true });
  fireEvent.click(settleButton());
  await waitFor(() => expect(settleResult).toHaveBeenCalledTimes(1));
  expect(screen.queryByText(PENDING)).not.toBeInTheDocument();
  expect(screen.queryByText(/^This result is ready\./)).not.toBeInTheDocument();
  expect(estimateSettleFee).not.toHaveBeenCalled();
});
