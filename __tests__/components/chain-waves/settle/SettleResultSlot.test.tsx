import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { loadSettlePanel } from "@/components/chain-waves/settle/loadSettlePanel";
import type { SettleResultPanelProps } from "@/components/chain-waves/settle/SettleResultPanel";
import SettleResultSlot from "@/components/chain-waves/settle/SettleResultSlot";
import { legacyObjectId } from "@/lib/chain-waves/ids";
import { dueSettlements, type ChainSettlement } from "@/lib/chain-waves/settlement";

jest.mock("@/components/chain-waves/settle/loadSettlePanel", () => ({
  loadSettlePanel: jest.fn(),
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  dueSettlements: jest.fn(),
}));

const WAVE_UUID = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const COMPETITION_UUID = "9e0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const NATIVE_DECISION: Hex = `0x${"d2".repeat(32)}`;

const due = dueSettlements as jest.Mock;
const loadPanel = loadSettlePanel as jest.Mock;

const row = (decisionId: Hex = DECISION): ChainSettlement => ({
  decisionId,
  due: true,
  occurrence: 2,
  resultTime: 1_764_000_000_000,
  activeEntries: 3,
  count: null,
  maxEntriesPerRequest: 10,
  draft: { body: { maxEntries: 3 } },
});

function FakePanel({
  row: shown,
  due: isDue,
  compact,
  onRefresh,
}: SettleResultPanelProps) {
  return (
    <>
      <p>
        {shown.decisionId} {isDue ? "due" : "not due"}
        {compact ? " compact" : ""}
      </p>
      <button type="button" onClick={onRefresh}>
        Read again
      </button>
    </>
  );
}

const renderSlot = (ui: ReactNode) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
};

beforeEach(() => {
  jest.clearAllMocks();
  loadPanel.mockResolvedValue({ default: FakePanel });
});

it("shows nothing, and loads no panel, while no result is due", async () => {
  due.mockResolvedValue([]);
  const { container } = renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  await waitFor(() => expect(due).toHaveBeenCalled());
  expect(container).toBeEmptyDOMElement();
  expect(loadPanel).not.toHaveBeenCalled();
});

it("shows the panel for each due result of the wave", async () => {
  due.mockResolvedValue([row()]);
  renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  expect(await screen.findByText(`${DECISION} due`)).toBeInTheDocument();
  // An imported wave's chain id derives from its 6529.io id.
  expect(due).toHaveBeenCalledWith(
    { decisionId: null, waveId: legacyObjectId(WAVE_UUID, 0x0501) },
    expect.anything()
  );
});

it("looks only at one decision on its page, by the chain id 6529.io gives", async () => {
  due.mockResolvedValue([row(NATIVE_DECISION)]);
  renderSlot(
    <SettleResultSlot
      wave={{ id: WAVE_UUID }}
      competition={{ id: COMPETITION_UUID, chain_id: NATIVE_DECISION }}
    />
  );
  expect(await screen.findByText(`${NATIVE_DECISION} due`)).toBeInTheDocument();
  expect(due).toHaveBeenCalledWith(
    {
      decisionId: NATIVE_DECISION,
      waveId: legacyObjectId(WAVE_UUID, 0x0501),
    },
    expect.anything()
  );
});

it("derives an imported decision's id from its competition", async () => {
  due.mockResolvedValue([]);
  renderSlot(
    <SettleResultSlot
      wave={{ id: WAVE_UUID }}
      competition={{ id: COMPETITION_UUID }}
    />
  );
  await waitFor(() =>
    expect(due).toHaveBeenCalledWith(
      expect.objectContaining({
        decisionId: legacyObjectId(COMPETITION_UUID, 0x0601),
      }),
      expect.anything()
    )
  );
});

it("checks nothing for a wave with no chain id", () => {
  renderSlot(<SettleResultSlot wave={{ id: "not-a-wave-id" }} />);
  expect(due).not.toHaveBeenCalled();
});

it("passes the compact form on to the panel", async () => {
  due.mockResolvedValue([row()]);
  renderSlot(
    <SettleResultSlot
      wave={{ id: WAVE_UUID }}
      competition={{ id: COMPETITION_UUID }}
      compact
    />
  );
  expect(await screen.findByText(`${DECISION} due compact`)).toBeInTheDocument();
});

it("keeps a panel once found, told the result is no longer due", async () => {
  due.mockResolvedValueOnce([row()]).mockResolvedValue([]);
  renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  expect(await screen.findByText(`${DECISION} due`)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Read again" }));
  expect(await screen.findByText(`${DECISION} not due`)).toBeInTheDocument();
  expect(due).toHaveBeenCalledTimes(2);
});
