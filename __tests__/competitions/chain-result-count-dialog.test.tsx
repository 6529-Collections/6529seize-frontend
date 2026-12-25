import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { Hex } from "viem";
import ChainResultCount from "@/components/competitions/ChainResultCount";
import useIsMobileLayoutViewport from "@/hooks/useIsMobileLayoutViewport";
import useIsTouchDevice from "@/hooks/useIsTouchDevice";
import {
  readSettlement,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";
import { countChainResult } from "@/lib/chain-waves/settlementWriter";

// The decision admin's count with its real confirmation dialog, whose focus
// trap gives focus back when it closes. jsdom has no `inert`, and it doesn't
// take focus from a control that turns disabled, as a browser does. So this
// checks the dialog's own restore and the block's move after it.

const DECISION: Hex = `0x${"db".repeat(32)}`;
const NOW = Date.now();

jest.mock("@/contexts/CompetitionContext", () => ({
  useCompetition: () => ({
    competition: {
      id: "competition",
      wave_id: "wave",
      title: "Pick of the week",
    },
  }),
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => "0x1111111111111111111111111111111111111111",
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  readSettlement: jest.fn(),
}));
jest.mock("@/lib/chain-waves/settlementWriter", () => ({
  countChainResult: jest.fn(),
}));
jest.mock("@/hooks/useIsMobileLayoutViewport");
jest.mock("@/hooks/useIsTouchDevice");

const settlement = (
  overrides: Partial<ChainSettlement> = {}
): ChainSettlement => ({
  decisionId: DECISION,
  counted: true,
  due: true,
  occurrence: 2,
  resultTime: NOW - 60_000,
  activeEntries: 40,
  scored: 0,
  perRequest: 50,
  ...overrides,
});

const WAITING =
  "This decision's next result is waiting to be counted. Pausing and resuming come back once it's counted.";

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  jest.mocked(useIsMobileLayoutViewport).mockReturnValue(false);
  jest.mocked(useIsTouchDevice).mockReturnValue(false);
  jest.mocked(readSettlement).mockResolvedValue(settlement());
});

it("moves focus to the block's first line once a count closes its dialog and takes the count button away", async () => {
  jest.mocked(countChainResult).mockResolvedValue({
    decisionId: DECISION,
    txId: `0x${"c3".repeat(32)}`,
    occurrence: 2,
    maxEntries: 40,
  });
  const user = userEvent.setup();
  render(
    <>
      <button type="button">Before</button>
      <ChainResultCount
        decisionId={DECISION}
        onCounted={jest.fn().mockResolvedValue(undefined)}
      />
    </>
  );
  const action = await screen.findByRole("button", {
    name: "Count the result",
  });
  screen.getByRole("button", { name: "Before" }).focus();
  await user.tab();
  expect(action).toHaveFocus();
  // Once counted, the next result isn't due, so the count button goes, and
  // no count waits for a block, so there is no wait line.
  jest
    .mocked(readSettlement)
    .mockResolvedValue(settlement({ due: false, occurrence: 3 }));
  await user.keyboard("{Enter}");
  const confirm = await screen.findByRole("button", { name: "Confirm" });
  confirm.focus();
  expect(confirm).toHaveFocus();
  await user.keyboard("{Enter}");
  await waitFor(() => expect(screen.queryAllByRole("dialog")).toHaveLength(0));
  expect(
    screen.queryAllByRole("button", { name: "Count the result" })
  ).toHaveLength(0);
  await waitFor(() => expect(screen.queryAllByText(WAITING)[0]).toHaveFocus());
});
