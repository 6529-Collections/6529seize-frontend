import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import { TakesFocusOnHold } from "@/__tests__/helpers/takesFocusOnHold";
import ChainEntryDisqualifyDialog from "@/components/chain-waves/ChainEntryDisqualifyDialog";
import { invalidateChainEntryQueries } from "@/components/chain-waves/useChainEntryWriters";
import { ReactQueryWrapperContext } from "@/components/react-query-wrapper/ReactQueryWrapper";
import { WavesMoveScope } from "@/components/waves-move/WavesMoveScope";
import WaveDropActionsDisqualify from "@/components/waves/drops/WaveDropActionsDisqualify";
import { ApiCompetitionEntryStatus } from "@/generated/models/ApiCompetitionEntryStatus";
import { ApiDropType } from "@/generated/models/ApiDropType";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { holdCount } from "@/lib/chain-waves/countHolds";
import {
  ChainResultPendingError,
  disqualifyChainEntry,
} from "@/lib/chain-waves/moderationWriters";
import { readSettlement } from "@/lib/chain-waves/settlement";
import { countChainResult } from "@/lib/chain-waves/settlementWriter";

const MOCK_WALLET = "0x1111111111111111111111111111111111111111";
const DECISION = `0x${"d4".repeat(32)}` as const;
const mockSetToast = jest.fn();
let mockActive = true;
let mockModerator = true;
let mockProxy: object | null = null;

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    connectedProfile: { id: "moderator-id", handle: "moderator" },
    isAuthenticated: true,
    isDirectProfileSession: true,
    fetchingProfile: false,
    activeProfileProxy: mockProxy,
    setToast: mockSetToast,
  }),
}));
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => mockActive,
}));
jest.mock("@/components/chain-waves/useChainModerator", () => ({
  useChainModerator: () => mockModerator,
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => MOCK_WALLET,
}));
jest.mock("@/hooks/desktop/useIsDesktopBrowserWallet", () => ({
  useIsDesktopBrowserWallet: () => false,
}));
jest.mock("@/lib/chain-waves/moderationWriters", () => ({
  MAX_REASON_LENGTH: 500,
  disqualifyChainEntry: jest.fn(),
  ChainResultPendingError: jest.requireActual(
    "@/lib/chain-waves/moderationWriters"
  ).ChainResultPendingError,
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  readSettlement: jest.fn(),
}));
jest.mock("@/lib/chain-waves/settlementWriter", () => ({
  countChainResult: jest.fn(),
}));
jest.mock("@/components/chain-waves/useChainEntryWriters", () => ({
  invalidateChainEntryQueries: jest.fn(),
}));
jest.mock(
  "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog",
  () =>
    (props: {
      children: ReactNode;
      title: string;
      message: string;
      confirmText: string;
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
          {props.confirmText}
        </button>
        <button onClick={props.onClose}>Go back</button>
      </div>
    )
);

const entry = (overrides: Record<string, unknown> = {}) =>
  ({
    id: "8f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
    drop_type: ApiDropType.Participatory,
    author: { id: "author-id", handle: "artist", is_anonymous: false },
    wave: { id: "wave-1" },
    ...overrides,
  }) as never;

describe("Disqualify in a drop's menu", () => {
  beforeEach(() => {
    mockActive = true;
    mockModerator = true;
    mockProxy = null;
  });

  it("is offered to a moderator on someone else's entry in a wave on the 6529 Network", () => {
    const onSelect = jest.fn();
    render(<WaveDropActionsDisqualify drop={entry()} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Record<string, unknown>, () => void]>([
    [
      "before the wave's writes go to the 6529 Network",
      {},
      () => {
        mockActive = false;
      },
    ],
    [
      "to a viewer who doesn't moderate the wave",
      {},
      () => {
        mockModerator = false;
      },
    ],
    [
      "while acting as a proxy",
      {},
      () => {
        mockProxy = { id: "proxy" };
      },
    ],
    [
      "on the viewer's own entry",
      {
        author: {
          id: "moderator-id",
          handle: "moderator",
          is_anonymous: false,
        },
      },
      () => undefined,
    ],
    ["on a winner", { drop_type: ApiDropType.Winner }, () => undefined],
    [
      "on a chat drop that isn't an entry",
      { drop_type: ApiDropType.Chat },
      () => undefined,
    ],
    [
      "on an entry the page knows is out of the running",
      {
        competition_context: {
          data: {
            entry: {
              drop_id: "8f1c2d3e-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
              status: ApiCompetitionEntryStatus.Withdrawn,
            },
          },
        },
      },
      () => undefined,
    ],
  ])("is not offered %s", (_name, overrides, arrange) => {
    arrange();
    render(
      <WaveDropActionsDisqualify drop={entry(overrides)} onSelect={jest.fn()} />
    );
    expect(
      screen.queryByRole("button", { name: "Disqualify" })
    ).not.toBeInTheDocument();
  });

  it.each(["checking", "unavailable"] as const)(
    "is not offered while the page's check of the wave is %s",
    (writeCheck) => {
      render(
        <WavesMoveScope wave={undefined} waveId={null} writeCheck={writeCheck}>
          <WaveDropActionsDisqualify drop={entry()} onSelect={jest.fn()} />
        </WavesMoveScope>
      );
      expect(
        screen.queryByRole("button", { name: "Disqualify" })
      ).not.toBeInTheDocument();
    }
  );
});

describe("the disqualify confirmation", () => {
  const invalidateDrops = jest.fn();
  const onClose = jest.fn();
  const drop = { id: "drop-1", wave: { id: "wave-1" } };
  const renderDialog = (beside?: ReactNode) =>
    render(
      <ReactQueryWrapperContext.Provider value={{ invalidateDrops } as never}>
        <ChainEntryDisqualifyDialog drop={drop} onClose={onClose} />
        {beside}
      </ReactQueryWrapperContext.Provider>
    );
  const typeReason = (value: string) =>
    fireEvent.change(screen.getByRole("textbox", { name: "Reason" }), {
      target: { value },
    });

  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(invalidateChainEntryQueries).mockResolvedValue(undefined);
  });

  it("says what a disqualification does and waits for a reason", () => {
    renderDialog();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "The entry leaves the decision for good and can't win."
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Up to 500 characters."
    );
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveAttribute(
      "maxLength",
      "500"
    );
    const confirm = screen.getByRole("button", { name: "Disqualify" });
    expect(confirm).toBeDisabled();
    typeReason("   ");
    expect(confirm).toBeDisabled();
    typeReason("Not the artist's own work.");
    expect(confirm).toBeEnabled();
  });

  it("sends the reason with one wallet signature, then closes with a toast", async () => {
    jest.mocked(disqualifyChainEntry).mockResolvedValue({
      entryId: `0x${"e4".repeat(32)}`,
      txId: `0x${"c3".repeat(32)}`,
      reasonCid: `0x01551220${"ab".repeat(32)}`,
    });
    renderDialog();
    typeReason("Not the artist's own work.");
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(disqualifyChainEntry).toHaveBeenCalledWith(
      expect.anything(),
      MOCK_WALLET,
      expect.objectContaining({
        dropId: "drop-1",
        reason: "Not the artist's own work.",
        inDesktop: false,
      })
    );
    expect(mockSetToast).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Entry disqualified.",
        type: "warning",
      })
    );
    expect(invalidateDrops).toHaveBeenCalled();
    expect(invalidateChainEntryQueries).toHaveBeenCalledWith(
      expect.anything(),
      "wave-1"
    );
  });

  it("keeps the dialog open with the reason when the write is refused", async () => {
    jest
      .mocked(disqualifyChainEntry)
      .mockRejectedValue(
        new ChainOperationError(
          "rejected",
          "This entry is no longer in the running, so it can't be disqualified."
        )
      );
    renderDialog();
    typeReason("Not the artist's own work.");
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This entry is no longer in the running, so it can't be disqualified."
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(mockSetToast).not.toHaveBeenCalled();
  });

  it("offers to count a result that is waiting, then disqualifies again", async () => {
    // One count takes fewer entries than the result holds.
    jest.mocked(readSettlement).mockResolvedValue({
      decisionId: DECISION,
      counted: true,
      due: true,
      occurrence: 4,
      resultTime: 0,
      activeEntries: 40,
      scored: 0,
      perRequest: 16,
    });
    jest.mocked(countChainResult).mockResolvedValue({
      decisionId: DECISION,
      txId: `0x${"c3".repeat(32)}`,
      occurrence: 4,
      maxEntries: 40,
    });
    jest
      .mocked(disqualifyChainEntry)
      .mockRejectedValueOnce(new ChainResultPendingError(DECISION));
    renderDialog();
    typeReason("Not the artist's own work.");
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));

    const dialog = screen.getByRole("dialog");
    await waitFor(() =>
      expect(dialog).toHaveTextContent(
        "This decision's next result is waiting to be counted, and the 6529 Network takes no disqualification until it is. Count it here, then disqualify the entry."
      )
    );
    expect(dialog).toHaveTextContent(
      "Your wallet signs it and pays the fee from its own $fake6529."
    );
    // The refusal's shared sentence isn't shown as an error: the count is.
    expect(screen.queryByRole("alert")).toBeNull();
    expect(readSettlement).toHaveBeenCalledWith(DECISION, expect.anything());

    const action = await screen.findByRole("button", {
      name: "Count the result",
    });
    expect(dialog).toHaveTextContent(
      "This result has 40 entries left to count. One count takes up to 16 of them, so it needs about 3 counts."
    );
    // Once counted, the next result isn't due, and nothing of it is
    // counted yet.
    jest.mocked(readSettlement).mockResolvedValue({
      decisionId: DECISION,
      counted: true,
      due: false,
      occurrence: 5,
      resultTime: 0,
      activeEntries: 40,
      scored: 0,
      perRequest: 16,
    });
    fireEvent.click(action);
    // The wait line's status region stays empty: nothing waits for a block.
    await waitFor(() =>
      expect(
        screen.queryAllByRole("status").map((node) => node.textContent)
      ).toEqual([
        "",
        "Done. It's in a block and becomes final in a few minutes.",
      ])
    );
    await waitFor(() =>
      expect(dialog).toHaveTextContent(
        "The result is counted. Disqualify the entry now."
      )
    );
    expect(dialog).not.toHaveTextContent("waiting to be counted");
    // The next result's entries aren't left over from this count.
    expect(dialog).not.toHaveTextContent("entries left to count");
    expect(
      screen.queryByRole("button", { name: "Count the result" })
    ).toBeNull();
    expect(countChainResult).toHaveBeenCalledWith(
      expect.anything(),
      MOCK_WALLET,
      expect.objectContaining({
        decisionId: DECISION,
        scope: "wave-1",
        shown: { occurrence: 4 },
      })
    );

    jest.mocked(disqualifyChainEntry).mockResolvedValueOnce({
      entryId: `0x${"e4".repeat(32)}`,
      txId: `0x${"c4".repeat(32)}`,
      reasonCid: `0x01551220${"ab".repeat(32)}`,
    });
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(disqualifyChainEntry).toHaveBeenCalledTimes(2);
  });

  it("says when the waiting result can't be read, and reads it again", async () => {
    let failRead: (error: Error) => void = () => undefined;
    jest.mocked(readSettlement).mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        failRead = reject;
      })
    );
    jest
      .mocked(disqualifyChainEntry)
      .mockRejectedValueOnce(new ChainResultPendingError(DECISION));
    renderDialog();
    typeReason("Not the artist's own work.");
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));

    // While the read is under way, nothing says it failed.
    await waitFor(() => expect(readSettlement).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alert")).toBeNull();

    await act(async () => {
      failRead(new Error("The gateway didn't answer."));
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Where this decision's result stands couldn't be read from the 6529 Network, so it can't be counted from here yet. Try again."
    );
    expect(
      screen.queryByRole("button", { name: "Count the result" })
    ).toBeNull();

    jest.mocked(readSettlement).mockResolvedValue({
      decisionId: DECISION,
      counted: true,
      due: true,
      occurrence: 4,
      resultTime: 0,
      activeEntries: 40,
      scored: 0,
      perRequest: 50,
    });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByRole("button", { name: "Count the result" })
    ).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Count it here, then disqualify the entry."
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  const waiting = {
    decisionId: DECISION,
    counted: true,
    due: true,
    occurrence: 4,
    resultTime: 0,
    activeEntries: 40,
    scored: 0,
    perRequest: 50,
  };

  describe("focus once a read again succeeds", () => {
    /** Opens the count with a failed read, then reads again from "Try again". */
    const retryFailedRead = async () => {
      jest
        .mocked(disqualifyChainEntry)
        .mockRejectedValueOnce(new ChainResultPendingError(DECISION));
      renderDialog();
      typeReason("Not the artist's own work.");
      fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
      const retry = await screen.findByRole("button", { name: "Try again" });
      // A click in a test doesn't move focus as a keyboard press does.
      retry.focus();
      fireEvent.click(retry);
      return retry;
    };

    it("moves focus to Count the result", async () => {
      let answer: (head: typeof waiting) => void = () => undefined;
      jest
        .mocked(readSettlement)
        .mockResolvedValue(waiting)
        .mockRejectedValueOnce(new Error("The gateway didn't answer."))
        .mockReturnValueOnce(
          new Promise<typeof waiting>((resolve) => {
            answer = resolve;
          })
        );
      await retryFailedRead();
      // The read again answers later, as a gateway's does.
      await waitFor(() => expect(readSettlement).toHaveBeenCalledTimes(2));
      await act(async () => {
        answer(waiting);
      });
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Count the result" })
        ).toHaveLength(1)
      );
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Count the result" })[0]
        ).toHaveFocus()
      );
    });

    it("says it is trying again while the read again is out, keeps focus and takes no second press", async () => {
      jest
        .mocked(readSettlement)
        .mockRejectedValueOnce(new Error("The gateway didn't answer."))
        .mockReturnValueOnce(new Promise<typeof waiting>(() => undefined));
      const retry = await retryFailedRead();
      await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
      expect(retry).toHaveAttribute("aria-disabled", "true");
      expect(retry).not.toBeDisabled();
      expect(retry).toHaveAccessibleName("Trying again");
      expect(retry).toHaveFocus();
      // The failure is still said while the read again is out.
      expect(screen.queryAllByRole("alert")).toHaveLength(1);
      fireEvent.click(retry);
      expect(readSettlement).toHaveBeenCalledTimes(2);
    });

    it("gives Try again back, with focus, when the read again fails", async () => {
      let failRead: (error: Error) => void = () => undefined;
      jest
        .mocked(readSettlement)
        .mockRejectedValueOnce(new Error("The gateway didn't answer."))
        .mockReturnValueOnce(
          new Promise<typeof waiting>((_resolve, reject) => {
            failRead = reject;
          })
        );
      const retry = await retryFailedRead();
      await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
      await act(async () => {
        failRead(new Error("The gateway didn't answer."));
      });
      await waitFor(() => expect(retry).not.toHaveAttribute("aria-busy"));
      expect(retry).not.toHaveAttribute("aria-disabled");
      expect(retry).toHaveAccessibleName("Try again");
      expect(retry).toBeInTheDocument();
      expect(retry).toHaveFocus();
      expect(screen.queryAllByRole("alert")).toHaveLength(1);
    });

    it("says so when the read again fails too, and keeps focus on Try again", async () => {
      let failRead: (error: Error) => void = () => undefined;
      jest
        .mocked(readSettlement)
        .mockRejectedValueOnce(new Error("The gateway didn't answer."))
        .mockReturnValueOnce(
          new Promise<typeof waiting>((_resolve, reject) => {
            failRead = reject;
          })
        );
      jest
        .mocked(disqualifyChainEntry)
        .mockRejectedValueOnce(new ChainResultPendingError(DECISION));
      renderDialog();
      typeReason("Not the artist's own work.");
      fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
      const retry = await screen.findByRole("button", { name: "Try again" });
      // The alert alone says the first failure. The line for a second one
      // is already in the dialog, empty.
      const regions = screen.queryAllByRole("status");
      expect(regions.map((node) => node.textContent)).toEqual(["", ""]);
      retry.focus();
      fireEvent.click(retry);
      await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
      expect(regions.map((node) => node.textContent)).toEqual(["", ""]);
      await act(async () => {
        failRead(new Error("The gateway didn't answer."));
      });
      await waitFor(() =>
        expect(regions.map((node) => node.textContent)).toContain(
          "It still couldn't be read from the 6529 Network. Try again in a moment."
        )
      );
      expect(retry).toHaveFocus();
    });

    it("moves focus to the line that says to disqualify now, once the result is counted", async () => {
      jest
        .mocked(readSettlement)
        .mockRejectedValueOnce(new Error("The gateway didn't answer."))
        .mockResolvedValue({ ...waiting, due: false, occurrence: 5 });
      await retryFailedRead();
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Try again" })
        ).toHaveLength(0)
      );
      await waitFor(() =>
        expect(
          screen.queryAllByText(
            "The result is counted. Disqualify the entry now."
          )[0]
        ).toHaveFocus()
      );
    });

    it("leaves focus in the reason when the person moved it there while the read was out", async () => {
      let answer: (head: typeof waiting) => void = () => undefined;
      jest
        .mocked(readSettlement)
        .mockResolvedValue(waiting)
        .mockRejectedValueOnce(new Error("The gateway didn't answer."))
        .mockReturnValueOnce(
          new Promise<typeof waiting>((resolve) => {
            answer = resolve;
          })
        );
      await retryFailedRead();
      await waitFor(() => expect(readSettlement).toHaveBeenCalledTimes(2));
      const reason = screen.getByRole("textbox", { name: "Reason" });
      reason.focus();
      // The read answers, and the dialog draws the count and settles.
      await act(async () => {
        answer(waiting);
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Count the result" })
        ).toHaveLength(1)
      );
      expect(reason).toHaveFocus();
    });
  });

  describe("a count held from another page", () => {
    beforeEach(() => {
      localStorage.clear();
    });
    afterEach(() => {
      localStorage.clear();
    });

    /** Opens the count of a result that is waiting. */
    const openCount = (beside?: ReactNode) => {
      jest.mocked(readSettlement).mockResolvedValue(waiting);
      jest
        .mocked(disqualifyChainEntry)
        .mockRejectedValueOnce(new ChainResultPendingError(DECISION));
      renderDialog(beside);
      typeReason("Not the artist's own work.");
      fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
      return screen.findByRole("button", { name: "Count the result" });
    };

    it("is said as a status message", async () => {
      await openCount();
      act(() => {
        holdCount(waiting, Date.now() + 600_000);
      });
      await waitFor(() =>
        expect(
          screen.queryAllByRole("status").map((node) => node.textContent)
        ).toContainEqual(
          expect.stringContaining("Your count is waiting for a block.")
        )
      );
    });

    it("moves focus to the wait line when it takes away the focused count button", async () => {
      const action = await openCount();
      action.focus();
      act(() => {
        holdCount(waiting, Date.now() + 600_000);
      });
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Count the result" })
        ).toHaveLength(0)
      );
      await waitFor(() =>
        expect(
          screen.queryAllByText("Your count is waiting for a block.", {
            exact: false,
          })[0]
        ).toHaveFocus()
      );
    });

    it("leaves focus in the reason when the person moved it there before a hold takes away the count button", async () => {
      const action = await openCount();
      action.focus();
      const reason = screen.getByRole("textbox", { name: "Reason" });
      reason.focus();
      act(() => {
        holdCount(waiting, Date.now() + 600_000);
      });
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Count the result" })
        ).toHaveLength(0)
      );
      expect(
        screen.queryAllByText("Your count is waiting for a block.", {
          exact: false,
        })
      ).toHaveLength(1);
      expect(reason).toHaveFocus();
    });

    it("leaves focus on what took it as a hold takes away the count button", async () => {
      const action = await openCount(<TakesFocusOnHold />);
      action.focus();
      act(() => {
        holdCount(waiting, Date.now() + 600_000);
      });
      await waitFor(() =>
        expect(
          screen.queryAllByRole("button", { name: "Count the result" })
        ).toHaveLength(0)
      );
      expect(screen.getByRole("textbox", { name: "Note" })).toHaveFocus();
    });
  });

  it("moves focus to the line that says to disqualify now when a count takes away the focused count button", async () => {
    jest.mocked(readSettlement).mockResolvedValue(waiting);
    jest.mocked(countChainResult).mockResolvedValue({
      decisionId: DECISION,
      txId: `0x${"c3".repeat(32)}`,
      occurrence: 4,
      maxEntries: 40,
    });
    jest
      .mocked(disqualifyChainEntry)
      .mockRejectedValueOnce(new ChainResultPendingError(DECISION));
    renderDialog();
    typeReason("Not the artist's own work.");
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
    const action = await screen.findByRole("button", {
      name: "Count the result",
    });
    // Once counted, the next result isn't due, so the count button goes,
    // and no count waits for a block, so there is no wait line.
    jest
      .mocked(readSettlement)
      .mockResolvedValue({ ...waiting, due: false, occurrence: 5 });
    // A click in a test doesn't move focus as a keyboard press does.
    action.focus();
    fireEvent.click(action);
    await waitFor(() =>
      expect(
        screen.queryAllByRole("button", { name: "Count the result" })
      ).toHaveLength(0)
    );
    await waitFor(() =>
      expect(
        screen.queryAllByText(
          "The result is counted. Disqualify the entry now."
        )[0]
      ).toHaveFocus()
    );
  });

  it("closes and says so when the write was sent but no block held it in time", async () => {
    const pending =
      "The disqualification was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you try again.";
    jest
      .mocked(disqualifyChainEntry)
      .mockRejectedValue(new ChainOperationError("timeout", pending));
    renderDialog();
    typeReason("Not the artist's own work.");
    fireEvent.click(screen.getByRole("button", { name: "Disqualify" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(mockSetToast).toHaveBeenCalledWith({
      message: pending,
      type: "warning",
    });
  });
});
