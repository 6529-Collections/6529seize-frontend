import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { Hex } from "viem";
import { loadSettlePanel } from "@/components/chain-waves/settle/loadSettlePanel";
import SettleResultSlot from "@/components/chain-waves/settle/SettleResultSlot";
import { dueSettlements } from "@/lib/chain-waves/settlement";

jest.mock("@/components/chain-waves/settle/loadSettlePanel", () => ({
  loadSettlePanel: jest.fn(),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionList: () => ({ data: undefined }),
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  dueSettlements: jest.fn(),
}));

const DECISION: Hex = `0x${"d1".repeat(32)}`;

// Its own file: React keeps a lazy component's first load for the module.
it("says the result is ready and that the panel didn't load", async () => {
  (dueSettlements as jest.Mock).mockResolvedValue([
    {
      row: {
        decisionId: DECISION,
        due: true,
        occurrence: 2,
        resultTime: 9_000,
        activeEntries: 3,
        count: null,
        maxEntriesPerRequest: 10,
      },
      decisionNumber: 7,
    },
  ]);
  (loadSettlePanel as jest.Mock).mockRejectedValue(
    new Error("Loading chunk 78 failed.")
  );
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <SettleResultSlot wave={{ id: `0x${"05".repeat(32)}` }} />
    </QueryClientProvider>
  );
  expect(
    await screen.findByText(
      "This part of the page didn't load. Reload the page to try again."
    )
  ).toBeInTheDocument();
  expect(
    screen.getByText("This result is ready. Anyone in the wave can settle it.")
  ).toBeInTheDocument();
  expect(screen.getByRole("status")).toBeInTheDocument();
});
