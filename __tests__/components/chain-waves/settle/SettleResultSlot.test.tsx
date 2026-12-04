import {
  focusManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { loadSettlePanel } from "@/components/chain-waves/settle/loadSettlePanel";
import type { SettleResultPanelProps } from "@/components/chain-waves/settle/SettleResultPanel";
import SettleResultSlot from "@/components/chain-waves/settle/SettleResultSlot";
import { legacyObjectId } from "@/lib/chain-waves/ids";
import {
  dueSettlements,
  type ChainSettlement,
  type DueSettlement,
} from "@/lib/chain-waves/settlement";

jest.mock("@/components/chain-waves/settle/loadSettlePanel", () => ({
  loadSettlePanel: jest.fn(),
}));
let mockCompetitionPages: readonly { readonly data: readonly unknown[] }[] = [];
const mockListFilters: string[] = [];
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionList: (_waveId: string, filter: string, enabled: boolean) => {
    mockListFilters.push(`${filter}:${String(enabled)}`);
    return { data: { pages: filter === "active" ? mockCompetitionPages : [] } };
  },
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  dueSettlements: jest.fn(),
}));

const WAVE_UUID = "7d0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const COMPETITION_UUID = "9e0a2c4e-9a1b-4c3d-8e5f-0a1b2c3d4e5f";
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const OTHER_DECISION: Hex = `0x${"d2".repeat(32)}`;

const due = dueSettlements as jest.Mock;
const loadPanel = loadSettlePanel as jest.Mock;

const row = (decisionId: Hex = DECISION): ChainSettlement => ({
  decisionId,
  due: true,
  occurrence: 2,
  resultTime: 9_000,
  activeEntries: 3,
  count: null,
  maxEntriesPerRequest: 10,
});

const item = (
  decisionId: Hex = DECISION,
  decisionNumber: number | null = 7
): DueSettlement => ({ row: row(decisionId), decisionNumber });

function FakePanel({
  row: shown,
  due: isDue,
  compact,
  label,
  onRefresh,
}: SettleResultPanelProps) {
  return (
    <>
      <p>
        {label ? `${label}: ` : ""}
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
  return {
    client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
};

beforeEach(() => {
  jest.clearAllMocks();
  mockCompetitionPages = [];
  mockListFilters.length = 0;
  loadPanel.mockResolvedValue({ default: FakePanel });
});

it("shows nothing, and loads no panel, while no result is due", async () => {
  due.mockResolvedValue([]);
  const { container } = renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  await waitFor(() => expect(due).toHaveBeenCalled());
  expect(container).toBeEmptyDOMElement();
  expect(loadPanel).not.toHaveBeenCalled();
});

it("shows a panel for each due result of the wave, named by its decision", async () => {
  due.mockResolvedValue([item(), item(OTHER_DECISION, null)]);
  renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  expect(
    await screen.findByText(`Decision 7: ${DECISION} due`)
  ).toBeInTheDocument();
  expect(
    screen.getByText(`Decision 0xd2d2…d2d2: ${OTHER_DECISION} due`)
  ).toBeInTheDocument();
  // An imported wave's chain id derives from its 6529.io id.
  expect(due).toHaveBeenCalledWith(
    { decisionId: null, waveId: legacyObjectId(WAVE_UUID, 0x0501) },
    expect.anything()
  );
});

it("looks only at one decision on its page, by the chain id 6529.io gives, unnamed", async () => {
  due.mockResolvedValue([item(OTHER_DECISION)]);
  renderSlot(
    <SettleResultSlot
      wave={{ id: WAVE_UUID }}
      competition={{ id: COMPETITION_UUID, chain_id: OTHER_DECISION }}
    />
  );
  expect(await screen.findByText(`${OTHER_DECISION} due`)).toBeInTheDocument();
  expect(due).toHaveBeenCalledWith(
    {
      decisionId: OTHER_DECISION,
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
  due.mockResolvedValue([item()]);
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
  due.mockResolvedValueOnce([item()]).mockResolvedValue([]);
  renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  expect(await screen.findByText(`Decision 7: ${DECISION} due`)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Read again" }));
  expect(
    await screen.findByText(`Decision 7: ${DECISION} not due`)
  ).toBeInTheDocument();
  expect(due).toHaveBeenCalledTimes(2);
});

it("reads at most once a minute, and focus doesn't read sooner", async () => {
  due.mockResolvedValue([]);
  const { client } = renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  await waitFor(() => expect(due).toHaveBeenCalledTimes(1));
  const query = client.getQueryCache().findAll({ queryKey: ["chain-settle", "due"] })[0];
  expect(query?.options).toMatchObject({
    refetchInterval: 60_000,
    staleTime: 60_000,
  });
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await act(async () => {
    await Promise.resolve();
  });
  expect(due).toHaveBeenCalledTimes(1);
  focusManager.setFocused(undefined);
});

it("names a due result by its competition where 6529.io has it, from the lists the page loaded", async () => {
  const imported = legacyObjectId(COMPETITION_UUID, 0x0601);
  mockCompetitionPages = [
    {
      data: [
        { id: COMPETITION_UUID, title: "  Main Stage  ", chain_id: null },
        { id: "native", title: "Open Call", chain_id: OTHER_DECISION },
      ],
    },
  ];
  due.mockResolvedValue([
    item(imported),
    item(OTHER_DECISION, null),
    item(DECISION, 7),
  ]);
  renderSlot(<SettleResultSlot wave={{ id: WAVE_UUID }} />);
  expect(
    await screen.findByText(`Main Stage: ${imported} due`)
  ).toBeInTheDocument();
  expect(screen.getByText(`Open Call: ${OTHER_DECISION} due`)).toBeInTheDocument();
  // No name on 6529.io: the decision's number.
  expect(screen.getByText(`Decision 7: ${DECISION} due`)).toBeInTheDocument();
  // The lists are read as the page has them; nothing is fetched for names.
  expect(new Set(mockListFilters)).toEqual(new Set(["active:false", "all:false"]));
});
