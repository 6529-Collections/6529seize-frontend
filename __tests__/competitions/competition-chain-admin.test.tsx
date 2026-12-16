import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { Hex } from "viem";
import type { ReactNode } from "react";
import { ChainPausedNotice } from "@/components/competitions/ChainDecisionAdmin";
import CompetitionAdmin from "@/components/competitions/CompetitionAdmin";
import {
  useChainDecisionAdmin,
  type ChainDecisionAdminState,
} from "@/components/competitions/useChainDecisionAdmin";
import { useIsDesktopBrowserWallet } from "@/hooks/desktop/useIsDesktopBrowserWallet";
import { formatDate } from "@/i18n/format";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  archiveChainDecision,
  pauseChainDecision,
  resumeChainDecision,
} from "@/lib/chain-waves/decisionAdminWriters";
import type { ChainPause } from "@/lib/chain-waves/gateway";
import { invalidateCompetition } from "@/services/api/competitions-api";

const DECISION: Hex = `0x${"d4".repeat(32)}`;
const MOCK_WALLET = "0x1111111111111111111111111111111111111111";
const NOW = Date.now();

const mockCompetition = {
  id: "competition",
  wave_id: "wave",
  title: "Pick of the week",
  lifecycle: "PUBLISHED",
  config_version: 4,
  permissions: { administer: true, edit_rules_after_activity: false },
};
const mockPush = jest.fn();
const refetch = jest.fn();
let mockChain: ChainDecisionAdminState;
let mockSitePauses: {
  id: string;
  start_time: number;
  end_time: number | null;
  reason: string | null;
}[] = [];
let mockSitePaging = {
  hasNextPage: false,
  isFetchingNextPage: false,
  isFetchNextPageError: false,
};
const mockFetchNextPage = jest.fn();

jest.mock("@/contexts/CompetitionContext", () => ({
  useCompetition: () => ({ competition: mockCompetition }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
  useWavesWritesPaused: () => true,
}));
jest.mock("@/components/competitions/useChainDecisionAdmin", () => ({
  useChainDecisionAdmin: jest.fn(() => mockChain),
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => MOCK_WALLET,
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: jest.fn(() => false),
}));
jest.mock("@/lib/chain-waves/decisionAdminWriters", () => ({
  pauseChainDecision: jest.fn(),
  resumeChainDecision: jest.fn(),
  archiveChainDecision: jest.fn(),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ requestAuth: async () => ({ success: true }) }),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));
jest.mock("@/hooks/competitions/useCompetitionQueries", () => ({
  useCompetitionResource: () => ({
    data: { pages: [{ data: mockSitePauses }] },
    isLoading: false,
    isError: false,
    ...mockSitePaging,
    fetchNextPage: mockFetchNextPage,
  }),
}));
jest.mock("@/helpers/competition.helpers", () => ({
  newCompetitionRequestKey: () => "request-key",
  getCompetitionRoute: jest.fn(),
  getCompetitionsRoute: () => "/waves/wave/decisions",
}));
jest.mock("@/services/api/competitions-api", () => ({
  performCompetitionAction: jest.fn(),
  invalidateCompetition: jest.fn(),
  competitionScope: jest.requireActual("@/services/api/competitions-api")
    .competitionScope,
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  readSettlement: jest.fn(async () => ({
    decisionId: `0x${"d4".repeat(32)}`,
    counted: true,
    due: true,
    occurrence: 2,
    resultTime: 0,
    activeEntries: 40,
    scored: 0,
    perRequest: 50,
  })),
}));
jest.mock("@/components/competitions/CompetitionAppearance", () => () => null);
jest.mock(
  "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog",
  () =>
    (props: {
      children: ReactNode;
      title: string;
      message: string;
      confirmDisabled: boolean;
      isConfirming: boolean;
      onConfirm: () => void;
      onClose: () => void;
    }) => (
      <div role="dialog" aria-label={props.title}>
        <p>{props.message}</p>
        {props.children}
        <button
          disabled={props.confirmDisabled || props.isConfirming}
          onClick={props.onConfirm}
        >
          Confirm
        </button>
        <button onClick={props.onClose}>Go back</button>
      </div>
    )
);

const pause = (overrides: Partial<ChainPause> = {}): ChainPause => ({
  pauseId: 1,
  start: NOW - 60_000,
  end: 0,
  reason: 6,
  version: 1,
  status: "active",
  live: true,
  ...overrides,
});

const chainState = (
  overrides: Partial<ChainDecisionAdminState> = {}
): ChainDecisionAdminState => ({
  decisionId: DECISION,
  decision: {
    decisionId: DECISION,
    legacyId: null,
    waveId: `0x${"22".repeat(32)}`,
    configVersion: 3,
    status: "published",
    kind: "rank",
    config: {},
    due: false,
  } as never,
  pauses: [],
  loading: false,
  error: false,
  refetch,
  pausedNow: false,
  resumable: null,
  resumeCancels: false,
  canPause: false,
  pauseWait: null,
  canArchive: false,
  ...overrides,
});

beforeEach(() => {
  jest.clearAllMocks();
  mockChain = chainState();
  mockSitePauses = [];
  mockSitePaging = {
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
  };
  refetch.mockResolvedValue(undefined);
  jest.mocked(invalidateCompetition).mockResolvedValue(undefined);
  jest.mocked(useIsDesktopBrowserWallet).mockReturnValue(false);
});

it("shows everyone the pauses the 6529 Network holds, and no actions to a viewer who doesn't manage the wave", () => {
  mockChain = chainState({ pauses: [pause()], pausedNow: true });
  render(<CompetitionAdmin paused={false} />);
  expect(screen.getByText("Paused")).toBeInTheDocument();
  expect(screen.getByText("Until resumed")).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Pause results" })
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /Archive/ })
  ).not.toBeInTheDocument();
});

it("pauses with one wallet signature, asking for no written reason", async () => {
  mockChain = chainState({ canPause: true });
  jest.mocked(pauseChainDecision).mockResolvedValue({
    decisionId: DECISION,
    txId: `0x${"c3".repeat(32)}`,
    start: NOW + 120_000,
  });
  render(<CompetitionAdmin paused={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Pause results" }));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent(
    "Results pause about 2 minutes after you confirm"
  );
  expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));

  await waitFor(() =>
    expect(pauseChainDecision).toHaveBeenCalledWith(
      expect.anything(),
      MOCK_WALLET,
      expect.objectContaining({
        decisionId: DECISION,
        scope: "wave",
        inDesktop: false,
        locale: "en-US",
      })
    )
  );
  expect(
    await screen.findByText(
      "Done. It's in a block and becomes final in a few minutes."
    )
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(refetch).toHaveBeenCalled();
  expect(invalidateCompetition).toHaveBeenCalledWith(expect.anything(), {
    waveId: "wave",
    competitionId: "competition",
  });
});

it("offers to cancel a pause that hasn't started, and to resume one that has", async () => {
  const scheduled = pause({ start: NOW + 60_000 });
  mockChain = chainState({
    pauses: [scheduled],
    resumable: scheduled,
    resumeCancels: true,
  });
  const { unmount } = render(<CompetitionAdmin paused={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Cancel the pause" }));
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "The pause hasn't started yet, so this cancels it."
  );
  unmount();

  mockChain = chainState({
    pauses: [pause()],
    pausedNow: true,
    resumable: pause(),
  });
  jest.mocked(resumeChainDecision).mockResolvedValue({
    decisionId: DECISION,
    txId: `0x${"c3".repeat(32)}`,
  });
  render(<CompetitionAdmin paused={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Resume results" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(resumeChainDecision).toHaveBeenCalledTimes(1));
  expect(resumeChainDecision).toHaveBeenCalledWith(
    expect.anything(),
    MOCK_WALLET,
    expect.objectContaining({ shown: { pauseId: 1, pauseVersion: 1 } })
  );
});

it("archives only once the exact name is typed, and says it goes to the 6529 Network", async () => {
  mockChain = chainState({ canArchive: true });
  jest.mocked(archiveChainDecision).mockResolvedValue({
    decisionId: DECISION,
    txId: `0x${"c3".repeat(32)}`,
  });
  render(<CompetitionAdmin paused={false} />);
  fireEvent.click(
    screen.getByRole("button", { name: "Archive and stop decision" })
  );
  expect(screen.getByRole("dialog")).toHaveTextContent(
    "This goes to the 6529 Network. Your wallet signs it, and it has a fee."
  );
  const confirm = screen.getByRole("button", { name: "Confirm" });
  expect(confirm).toBeDisabled();
  fireEvent.change(
    screen.getByRole("textbox", { name: "Decision name to confirm archival" }),
    { target: { value: "Pick of the week" } }
  );
  expect(confirm).toBeEnabled();
  fireEvent.click(confirm);
  await waitFor(() => expect(archiveChainDecision).toHaveBeenCalledTimes(1));
  expect(archiveChainDecision).toHaveBeenCalledWith(
    expect.anything(),
    MOCK_WALLET,
    expect.objectContaining({
      shown: { status: "published", configVersion: 3 },
    })
  );
  expect(mockPush).not.toHaveBeenCalled();
});

it("leaves to the decisions list after archiving a draft", async () => {
  mockChain = chainState({
    canArchive: true,
    decision: { ...chainState().decision, status: "draft" } as never,
  });
  jest.mocked(archiveChainDecision).mockResolvedValue({
    decisionId: DECISION,
    txId: `0x${"c3".repeat(32)}`,
  });
  render(<CompetitionAdmin archiveOnly />);
  fireEvent.click(screen.getByRole("button", { name: "Archive" }));
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "Pick of the week" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() =>
    expect(mockPush).toHaveBeenCalledWith("/waves/wave/decisions")
  );
});

it("keeps the dialog open with the reason when the write is refused", async () => {
  mockChain = chainState({ canPause: true });
  jest
    .mocked(pauseChainDecision)
    .mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "This decision is counting its result. Try again in a few minutes."
      )
    );
  render(<CompetitionAdmin paused={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Pause results" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "This decision is counting its result. Try again in a few minutes."
  );
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});

describe("in 6529 Desktop with a browser wallet", () => {
  const SENT = { decisionId: DECISION, txId: `0x${"c3".repeat(32)}` } as const;
  const inDesktop = expect.objectContaining({ inDesktop: true });

  beforeEach(() => {
    jest.mocked(useIsDesktopBrowserWallet).mockReturnValue(true);
  });

  it("offers Pause, Resume and Archive and sends each to the writer, with no refusal", async () => {
    mockChain = chainState({ canPause: true });
    jest
      .mocked(pauseChainDecision)
      .mockResolvedValue({ ...SENT, start: NOW + 120_000 });
    const first = render(<CompetitionAdmin paused={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause results" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(pauseChainDecision).toHaveBeenCalledWith(
        expect.anything(),
        MOCK_WALLET,
        inDesktop
      )
    );
    expect(screen.queryByText(/6529 Desktop/)).not.toBeInTheDocument();
    first.unmount();

    mockChain = chainState({
      pauses: [pause()],
      pausedNow: true,
      resumable: pause(),
    });
    jest.mocked(resumeChainDecision).mockResolvedValue(SENT);
    const second = render(<CompetitionAdmin paused={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Resume results" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(resumeChainDecision).toHaveBeenCalledWith(
        expect.anything(),
        MOCK_WALLET,
        inDesktop
      )
    );
    expect(screen.queryByText(/6529 Desktop/)).not.toBeInTheDocument();
    second.unmount();

    mockChain = chainState({ canArchive: true });
    jest.mocked(archiveChainDecision).mockResolvedValue(SENT);
    render(<CompetitionAdmin paused={false} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Archive and stop decision" })
    );
    fireEvent.change(
      screen.getByRole("textbox", {
        name: "Decision name to confirm archival",
      }),
      { target: { value: "Pick of the week" } }
    );
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    await waitFor(() =>
      expect(archiveChainDecision).toHaveBeenCalledWith(
        expect.anything(),
        MOCK_WALLET,
        inDesktop
      )
    );
    expect(screen.queryByText(/6529 Desktop/)).not.toBeInTheDocument();
  });

  it("shows the writer's words when this 6529 Desktop can't sign the request", async () => {
    const refused =
      "This version of 6529 Desktop can't sign this request. Nothing was signed. Update 6529 Desktop, or open this decision on 6529.io in your web browser.";
    mockChain = chainState({ canPause: true });
    jest
      .mocked(pauseChainDecision)
      .mockRejectedValue(new ChainOperationError("rejected", refused));
    render(<CompetitionAdmin paused={false} />);
    fireEvent.click(screen.getByRole("button", { name: "Pause results" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(refused);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});

it("closes the dialog and says so when the write was sent but no block held it in time", async () => {
  mockChain = chainState({ canPause: true });
  jest
    .mocked(pauseChainDecision)
    .mockRejectedValue(
      new ChainOperationError(
        "timeout",
        "Your pause was sent to the 6529 Network but isn't in a block yet."
      )
    );
  render(<CompetitionAdmin paused={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Pause results" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  expect(
    await screen.findByText(
      "Your pause was sent to the 6529 Network but isn't in a block yet."
    )
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("says results are paused from the 6529 Network's pauses", () => {
  mockChain = chainState({ pausedNow: true });
  const { rerender } = render(<ChainPausedNotice />);
  expect(
    screen.getByText(
      "Results are paused. Entries and voting continue within their configured periods."
    )
  ).toBeInTheDocument();
  mockChain = chainState({ pausedNow: false });
  rerender(<ChainPausedNotice />);
  expect(screen.queryByText(/Results are paused/)).not.toBeInTheDocument();
});

it("says why Pause or Resume waits instead of offering it", async () => {
  const at = NOW + 150_000;
  mockChain = chainState({ pauseWait: { kind: "result", at } });
  const { unmount } = render(<CompetitionAdmin paused={false} />);
  expect(
    screen.getByText(
      `The next result is counted at ${formatDate("en-US", at, { timeStyle: "short" })}. Pausing and resuming come back after that.`
    )
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /results/ })).toBeNull();
  unmount();

  mockChain = chainState({ pauseWait: { kind: "counting" } });
  render(<CompetitionAdmin paused={false} />);
  expect(
    screen.getByText(
      "This decision's next result is waiting to be counted. Pausing and resuming come back once it's counted."
    )
  ).toBeInTheDocument();
  // Anyone can ask for the count: it is offered where the wait is said.
  expect(
    await screen.findByRole("button", { name: "Count the result" })
  ).toBeEnabled();
});

it("holds Pause until a pause sent but not yet in a block expires at its start", async () => {
  mockChain = chainState({ canPause: true });
  const start = NOW + 120_000;
  jest
    .mocked(pauseChainDecision)
    .mockImplementation(async (_config, _wallet, input) => {
      input.onSigned?.(`0x${"c3".repeat(32)}`, start);
      throw new ChainOperationError(
        "timeout",
        "Your pause was sent to the 6529 Network but isn't in a block yet."
      );
    });
  render(<CompetitionAdmin paused={false} />);
  expect(jest.mocked(useChainDecisionAdmin)).toHaveBeenLastCalledWith(
    expect.anything(),
    { pauseSentUntil: null }
  );
  fireEvent.click(screen.getByRole("button", { name: "Pause results" }));
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await screen.findByText(
    "Your pause was sent to the 6529 Network but isn't in a block yet."
  );
  expect(jest.mocked(useChainDecisionAdmin)).toHaveBeenLastCalledWith(
    expect.anything(),
    { pauseSentUntil: start }
  );
});

it("says that a pause sent is waiting for a block, and until when", () => {
  const until = NOW + 120_000;
  mockChain = chainState({ pauseWait: { kind: "sent", until } });
  render(<CompetitionAdmin paused={false} />);
  expect(
    screen.getByText(
      `Your pause is waiting for a block. If no block takes it by ${formatDate("en-US", until, { timeStyle: "short" })}, it doesn't happen.`
    )
  ).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Pause results" })).toBeNull();
});

it("shows the reason written on 6529.io for a pause the move brought over, and none for one made on the network", () => {
  const imported = pause({ pauseId: 1, start: NOW - 900_000, end: 0 });
  const made = pause({
    pauseId: 2,
    start: NOW - 300_000,
    end: NOW - 200_000,
  });
  mockChain = chainState({ pauses: [made, imported] });
  mockSitePauses = [
    {
      id: "site-pause",
      start_time: NOW - 900_000,
      end_time: null,
      reason: "Waiting for the artist's reply",
    },
  ];
  render(<CompetitionAdmin paused={false} />);
  const rows = within(
    screen.getByRole("region", { name: "Pause history" })
  ).getAllByRole("listitem");
  expect(rows).toHaveLength(2);
  expect(rows[0]).toHaveTextContent("No reason recorded.");
  expect(rows[1]).toHaveTextContent("Waiting for the artist's reply");
});

it("loads 6529.io's next page of pauses once, and doesn't ask again for a page that failed", () => {
  mockSitePaging = {
    hasNextPage: true,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
  };
  const { rerender, unmount } = render(<CompetitionAdmin paused={false} />);
  rerender(<CompetitionAdmin paused={false} />);
  expect(mockFetchNextPage).toHaveBeenCalledTimes(1);
  unmount();

  mockFetchNextPage.mockClear();
  mockSitePaging = {
    hasNextPage: true,
    isFetchingNextPage: false,
    isFetchNextPageError: true,
  };
  render(<CompetitionAdmin paused={false} />);
  expect(mockFetchNextPage).not.toHaveBeenCalled();
});
