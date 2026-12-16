import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { TakesFocusOnHold } from "@/__tests__/helpers/takesFocusOnHold";
import ChainResultCount from "@/components/competitions/ChainResultCount";
import { formatDate } from "@/i18n/format";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { holdCount } from "@/lib/chain-waves/countHolds";
import {
  readSettlement,
  type ChainSettlement,
} from "@/lib/chain-waves/settlement";
import { countChainResult } from "@/lib/chain-waves/settlementWriter";

const DECISION: Hex = `0x${"db".repeat(32)}`;
const MOCK_WALLET = "0x1111111111111111111111111111111111111111";
const NOW = Date.now();
const TX: Hex = `0x${"c3".repeat(32)}`;

const mockCompetition = {
  id: "competition",
  wave_id: "wave",
  title: "Pick of the week",
};

jest.mock("@/contexts/CompetitionContext", () => ({
  useCompetition: () => ({ competition: mockCompetition }),
}));
jest.mock("@/components/chain-identity/useChainSigner", () => ({
  useChainSigner: () => () => MOCK_WALLET,
}));
jest.mock("@/lib/chain-waves/settlement", () => ({
  ...jest.requireActual("@/lib/chain-waves/settlement"),
  readSettlement: jest.fn(),
}));
jest.mock("@/lib/chain-waves/settlementWriter", () => ({
  countChainResult: jest.fn(),
}));
jest.mock(
  "@/components/mobile-wrapper-dialog/MobileWrapperConfirmationDialog",
  () =>
    (props: {
      children: ReactNode;
      title: string;
      message: string;
      isConfirming: boolean;
      onConfirm: () => void;
      onClose: () => void;
    }) => (
      <div role="dialog" aria-label={props.title}>
        <p>{props.message}</p>
        {props.children}
        <button disabled={props.isConfirming} onClick={props.onConfirm}>
          Confirm
        </button>
        <button onClick={props.onClose}>Go back</button>
      </div>
    )
);

const read = readSettlement as jest.Mock;
const count = countChainResult as jest.Mock;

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
const DIALOG =
  "The 6529 Network counts a result only when someone asks. It counts the votes it already holds, so nobody picks a score or a winner. Your wallet signs it and pays the fee from its own $fake6529. If someone else counts it first, the network refuses yours and still charges the fee.";

const PENDING =
  "Your count was sent to the 6529 Network but isn't in a block yet. Check again in a few minutes before you count again.";

const onCounted = jest.fn();

const show = () =>
  render(<ChainResultCount decisionId={DECISION} onCounted={onCounted} />);

const openDialog = async () => {
  fireEvent.click(
    await screen.findByRole("button", { name: "Count the result" })
  );
  return screen.getByRole("dialog", {
    name: "Count the result: Pick of the week",
  });
};

beforeEach(() => {
  localStorage.clear();
  jest.clearAllMocks();
  read.mockResolvedValue(settlement());
  onCounted.mockResolvedValue(undefined);
});

it("offers to count a result that is waiting, beside the reason pausing waits", async () => {
  show();
  expect(screen.getByText(WAITING)).toBeInTheDocument();
  expect(
    await screen.findByRole("button", { name: "Count the result" })
  ).toBeEnabled();
  expect(read).toHaveBeenCalledWith(DECISION, expect.anything());
});

it("offers nothing once the result is counted", async () => {
  read.mockResolvedValue(settlement({ due: false, occurrence: 3 }));
  show();
  await waitFor(() => expect(read).toHaveBeenCalled());
  // The read has answered and the page has drawn its answer.
  await act(async () => {
    await read.mock.results[0]?.value;
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  expect(screen.getByText(WAITING)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Count the result" })).toBeNull();
});

it("says when where the result stands can't be read, and reads it again", async () => {
  read.mockRejectedValueOnce(new Error("The gateway didn't answer."));
  show();
  await waitFor(() =>
    expect(screen.queryByRole("alert")?.textContent).toBe(
      "Where this decision's result stands couldn't be read from the 6529 Network, so it can't be counted from here yet. Try again."
    )
  );
  expect(
    screen.queryAllByRole("button", { name: "Count the result" })
  ).toHaveLength(0);

  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(
      screen.queryAllByRole("button", { name: "Count the result" })
    ).toHaveLength(1)
  );
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  expect(screen.queryAllByRole("button", { name: "Try again" })).toHaveLength(
    0
  );
});

it("moves focus to Count the result once a read again succeeds", async () => {
  let answer: (head: ChainSettlement) => void = () => undefined;
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockReturnValueOnce(
      new Promise<ChainSettlement>((resolve) => {
        answer = resolve;
      })
    );
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  // A click in a test doesn't move focus as a keyboard press does.
  retry.focus();
  fireEvent.click(retry);
  // The read again answers later, as a gateway's does.
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  await act(async () => {
    answer(settlement());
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

it("says it is trying again while a read again is out, keeps focus and takes no second press", async () => {
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockReturnValueOnce(new Promise<ChainSettlement>(() => undefined));
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
  await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
  expect(retry).toHaveAttribute("aria-disabled", "true");
  expect(retry).not.toBeDisabled();
  expect(retry).toHaveAccessibleName("Trying again");
  expect(retry).toHaveFocus();
  // The failure is still said while the read again is out.
  expect(screen.queryAllByRole("alert")).toHaveLength(1);
  fireEvent.click(retry);
  expect(read).toHaveBeenCalledTimes(2);
});

it("gives Try again back, with focus, when the read again fails", async () => {
  let failRead: (error: Error) => void = () => undefined;
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockReturnValueOnce(
      new Promise<ChainSettlement>((_resolve, reject) => {
        failRead = reject;
      })
    );
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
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

it("says so when a read again fails too, and keeps focus on Try again", async () => {
  let failRead: (error: Error) => void = () => undefined;
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockReturnValueOnce(
      new Promise<ChainSettlement>((_resolve, reject) => {
        failRead = reject;
      })
    );
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  // The alert alone says the first failure. The line for a second one is
  // already on the page, empty.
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

it("forgets the retry when switching decisions and coming back", async () => {
  read.mockRejectedValue(new Error("The gateway didn't answer."));
  const { rerender } = show();
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await screen.findByText(/It still couldn't be read/);
  const other: Hex = `0x${"dc".repeat(32)}`;
  rerender(<ChainResultCount decisionId={other} onCounted={onCounted} />);
  await screen.findByRole("button", { name: "Try again" });
  rerender(<ChainResultCount decisionId={DECISION} onCounted={onCounted} />);
  await screen.findByRole("button", { name: "Try again" });
  expect(screen.queryByText(/It still couldn't be read/)).toBeNull();
});

it("says no failure once a read again finds nothing to read", async () => {
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockResolvedValueOnce(null);
  show();
  fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.queryAllByRole("alert")).toHaveLength(0));
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});

it("doesn't say again a failed read from before the block opened, and reads again", async () => {
  let answer: (head: ChainSettlement) => void = () => undefined;
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockReturnValueOnce(
      new Promise<ChainSettlement>((resolve) => {
        answer = resolve;
      })
    );
  const { rerender } = show();
  await screen.findByRole("alert");
  // The block closes and opens again, and the page still holds the failed
  // read. The read again on opening is out.
  rerender(<></>);
  rerender(<ChainResultCount decisionId={DECISION} onCounted={onCounted} />);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  expect(screen.queryAllByRole("button")).toHaveLength(0);
  await act(async () => {
    answer(settlement());
  });
  await waitFor(() =>
    expect(
      screen.queryAllByRole("button", { name: "Count the result" })
    ).toHaveLength(1)
  );
});

it("moves focus to the block's first line when a read again finds no result due", async () => {
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockResolvedValue(settlement({ due: false, occurrence: 3 }));
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
  await waitFor(() =>
    expect(screen.queryAllByRole("button", { name: "Try again" })).toHaveLength(
      0
    )
  );
  await waitFor(() => expect(screen.queryAllByText(WAITING)[0]).toHaveFocus());
});

it("leaves focus where the person moved it while the read was out", async () => {
  let answer: (head: ChainSettlement) => void = () => undefined;
  read
    .mockRejectedValueOnce(new Error("The gateway didn't answer."))
    .mockReturnValueOnce(
      new Promise<ChainSettlement>((resolve) => {
        answer = resolve;
      })
    );
  render(
    <>
      <ChainResultCount decisionId={DECISION} onCounted={onCounted} />
      <button type="button">Elsewhere</button>
    </>
  );
  const retry = await screen.findByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2));
  const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
  elsewhere.focus();
  // The read answers, and the page draws the count and settles.
  await act(async () => {
    answer(settlement());
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  await waitFor(() =>
    expect(
      screen.queryAllByRole("button", { name: "Count the result" })
    ).toHaveLength(1)
  );
  expect(elsewhere).toHaveFocus();
});

it("says how far a count under way has got", async () => {
  read.mockResolvedValue(settlement({ scored: 12 }));
  show();
  expect(
    await screen.findByText("12 of 40 entries counted so far.", {
      exact: false,
    })
  ).toBeInTheDocument();
});

it("says in its dialog who counts, what it counts from and who pays", async () => {
  show();
  const dialog = await openDialog();
  expect(dialog).toHaveTextContent(DIALOG);
  expect(dialog).not.toHaveTextContent("entries left to count");
});

it("says about how many counts the result needs, each signed and paid", async () => {
  read.mockResolvedValue(settlement({ activeEntries: 1_200, perRequest: 29 }));
  show();
  const dialog = await openDialog();
  // 1,200 / 29 = 41.4: the last count takes the 11 left over.
  expect(dialog).toHaveTextContent(
    "This result has 1,200 entries left to count. One count takes up to 29 of them, so it needs about 42 counts. Each one is signed and pays its own fee."
  );
});

it("counts from where a count under way stopped", async () => {
  read.mockResolvedValue(
    settlement({ activeEntries: 100, scored: 40, perRequest: 30 })
  );
  show();
  const dialog = await openDialog();
  expect(dialog).toHaveTextContent(
    "This result has 60 entries left to count. One count takes up to 30 of them, so it needs about 2 counts."
  );
});

it("says nothing of more counts when the gateway doesn't say how many one takes", async () => {
  read.mockResolvedValue(
    settlement({ activeEntries: 1_200, perRequest: null })
  );
  show();
  const dialog = await openDialog();
  expect(dialog).toHaveTextContent(DIALOG);
  expect(dialog).not.toHaveTextContent("entries left to count");
});

it("counts the result the dialog showed, then reads the decision again", async () => {
  count.mockResolvedValue({
    decisionId: DECISION,
    txId: TX,
    occurrence: 2,
    maxEntries: 40,
  });
  show();
  const dialog = await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(dialog).not.toBeInTheDocument());
  expect(count).toHaveBeenCalledWith(
    expect.anything(),
    MOCK_WALLET,
    expect.objectContaining({
      decisionId: DECISION,
      scope: "wave",
      shown: { occurrence: 2 },
    })
  );
  // The wait line's status region is empty: nothing waits for a block.
  expect(
    screen.queryAllByRole("status").map((node) => node.textContent)
  ).toEqual(["", "Done. It's in a block and becomes final in a few minutes."]);
  expect(onCounted).toHaveBeenCalledTimes(1);
  expect(read.mock.calls.length).toBeGreaterThan(1);
});

it("says the count is done when a read after it fails", async () => {
  count.mockResolvedValue({
    decisionId: DECISION,
    txId: TX,
    occurrence: 2,
    maxEntries: 40,
  });
  onCounted.mockRejectedValue(new Error("The decision couldn't be read."));
  show();
  await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(screen.queryAllByRole("dialog")).toHaveLength(0));
  expect(
    screen.queryAllByRole("status").map((node) => node.textContent)
  ).toEqual(["", "Done. It's in a block and becomes final in a few minutes."]);
  expect(screen.queryAllByRole("alert")).toHaveLength(0);
  expect(onCounted).toHaveBeenCalledTimes(1);
});

it("says someone else counted it first when the network refused a late count", async () => {
  count.mockRejectedValue(
    new ChainOperationError(
      "failed",
      "The 6529 Network refused this change (RESULT_NOT_DUE).",
      "RESULT_NOT_DUE"
    )
  );
  show();
  const dialog = await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "The change didn't go through, and its fee was still charged. Someone else counted this result first."
  );
  expect(dialog).toBeInTheDocument();
});

it("words this site's refusal of a held count from its message", async () => {
  count.mockRejectedValue(
    new ChainOperationError("rejected", "raw", "COUNT_HELD")
  );
  show();
  const dialog = await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() =>
    expect(
      screen.queryAllByRole("alert").map((node) => node.textContent)
    ).toEqual([
      "A count of this result sent from this browser isn't in a block yet, so nothing was signed. Check again in a few minutes.",
    ])
  );
  expect(dialog).toBeInTheDocument();
});

it("words the note of a sent count no block took yet from its message", async () => {
  count.mockRejectedValue(new ChainOperationError("timeout", "raw"));
  show();
  await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await waitFor(() => expect(screen.queryAllByRole("dialog")).toHaveLength(0));
  expect(
    screen.queryAllByRole("status").map((node) => node.textContent)
  ).toContain(PENDING);
});

it("shows the count's fee once the wallet is asked to sign it", async () => {
  count.mockImplementation(async (_config, _wallet, input) => {
    input.onFee?.(2_250_000_000_000_000n);
    throw new ChainOperationError(
      "failed",
      "The 6529 Network refused this change (RESULT_NOT_DUE).",
      "RESULT_NOT_DUE"
    );
  });
  show();
  const dialog = await openDialog();
  expect(dialog).not.toHaveTextContent("This count's fee");
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await screen.findByRole("alert");
  expect(dialog).toHaveTextContent(
    "This count's fee is 0.00225 $fake6529 at today's prices."
  );
});

/** The writer holds the count from its signature; no block takes it in time. */
const sentNoBlock = (until: number) => {
  count.mockImplementation(async () => {
    holdCount(settlement(), until);
    throw new ChainOperationError("timeout", PENDING);
  });
};

it("holds the action while a sent count waits for a block", async () => {
  const until = NOW + 600_000;
  sentNoBlock(until);
  show();
  await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  expect(
    await screen.findByText(
      `Your count is waiting for a block. If no block takes it by ${formatDate("en-US", until, { timeStyle: "short" })}, it doesn't happen.`
    )
  ).toBeInTheDocument();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByRole("button", { name: "Count the result" })).toBeNull();
});

it("keeps holding the action when the page is opened again", async () => {
  const until = NOW + 600_000;
  const line = `Your count is waiting for a block. If no block takes it by ${formatDate("en-US", until, { timeStyle: "short" })}, it doesn't happen.`;
  sentNoBlock(until);
  const first = show();
  await openDialog();
  fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  await screen.findByText(line);
  first.unmount();

  show();
  // Once the new page has read the result, it still holds the count.
  await waitFor(() => expect(screen.queryAllByText(line)).toHaveLength(1));
  expect(
    screen.queryAllByRole("button", { name: "Count the result" })
  ).toHaveLength(0);
});

it("holds the action when another page of this browser sent a count", async () => {
  show();
  await screen.findByRole("button", { name: "Count the result" });
  act(() => {
    holdCount(settlement(), NOW + 600_000);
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
});

it("says a count held from another page as a status message", async () => {
  show();
  await screen.findByRole("button", { name: "Count the result" });
  act(() => {
    holdCount(settlement(), NOW + 600_000);
  });
  await waitFor(() =>
    expect(
      screen.queryAllByRole("status").map((node) => node.textContent)
    ).toContainEqual(
      expect.stringContaining("Your count is waiting for a block.")
    )
  );
});

it("keeps the status region in place before any hold", async () => {
  show();
  await screen.findByRole("button", { name: "Count the result" });
  // A region already on the page is announced when its line appears.
  const regions = screen.queryAllByRole("status");
  expect(regions).toHaveLength(1);
  expect(regions[0]?.textContent).toBe("");
});

it("moves focus to the wait line when a hold takes away the focused count button", async () => {
  show();
  const action = await screen.findByRole("button", {
    name: "Count the result",
  });
  action.focus();
  act(() => {
    holdCount(settlement(), NOW + 600_000);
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

it("leaves focus where the person moved it when a hold takes away the count button", async () => {
  render(
    <>
      <ChainResultCount decisionId={DECISION} onCounted={onCounted} />
      <button type="button">Elsewhere</button>
    </>
  );
  const action = await screen.findByRole("button", {
    name: "Count the result",
  });
  action.focus();
  const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
  elsewhere.focus();
  act(() => {
    holdCount(settlement(), NOW + 600_000);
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
  expect(elsewhere).toHaveFocus();
});

it("leaves focus on the page when the person clicked away from the count button before a hold takes it", async () => {
  show();
  const action = await screen.findByRole("button", {
    name: "Count the result",
  });
  action.focus();
  // A press on the page outside any control: focus leaves the button for
  // the page's body.
  fireEvent.pointerDown(document.body);
  action.blur();
  act(() => {
    holdCount(settlement(), NOW + 600_000);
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
  expect(document.body).toHaveFocus();
});

it("leaves focus on what took it as a hold takes away the count button", async () => {
  render(
    <>
      <ChainResultCount decisionId={DECISION} onCounted={onCounted} />
      <TakesFocusOnHold />
    </>
  );
  const action = await screen.findByRole("button", {
    name: "Count the result",
  });
  action.focus();
  act(() => {
    holdCount(settlement(), NOW + 600_000);
  });
  await waitFor(() =>
    expect(
      screen.queryAllByRole("button", { name: "Count the result" })
    ).toHaveLength(0)
  );
  expect(screen.getByRole("textbox", { name: "Note" })).toHaveFocus();
});

it("moves focus to the block's first line when a read finds the result counted while the count button has focus", async () => {
  jest.useFakeTimers({ now: NOW });
  try {
    show();
    const action = await screen.findByRole("button", {
      name: "Count the result",
    });
    action.focus();
    // Someone else counted it. The page's next read, 30 seconds on, finds
    // the next result, which isn't due, so the count button goes, and no
    // count waits for a block, so there is no wait line.
    read.mockResolvedValue(settlement({ due: false, occurrence: 3 }));
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    await waitFor(() =>
      expect(
        screen.queryAllByRole("button", { name: "Count the result" })
      ).toHaveLength(0)
    );
    await waitFor(() =>
      expect(screen.queryAllByText(WAITING)[0]).toHaveFocus()
    );
  } finally {
    jest.useRealTimers();
  }
});

it("holds the action for a count another page signed after this one opened", async () => {
  jest.useFakeTimers({ now: NOW });
  try {
    show();
    await screen.findByRole("button", { name: "Count the result" });
    // Five minutes on, another page signs a count, open for its whole
    // window.
    jest.setSystemTime(NOW + 300_000);
    act(() => {
      holdCount(settlement(), NOW + 900_000);
    });
    await waitFor(() =>
      expect(
        screen.queryAllByRole("button", { name: "Count the result" })
      ).toHaveLength(0)
    );
  } finally {
    jest.useRealTimers();
  }
});

it("stops its clock once a sent count's wait is over", async () => {
  jest.useFakeTimers({ now: NOW });
  const started = jest.spyOn(globalThis, "setInterval");
  const stopped = jest.spyOn(globalThis, "clearInterval");
  try {
    sentNoBlock(NOW + 10_000);
    show();
    await openDialog();
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
    const line = await screen.findByText("Your count is waiting for a block.", {
      exact: false,
    });
    // The clock ticks every 15 seconds while the count waits.
    const clocks = started.mock.calls.flatMap((call, index) =>
      call[1] === 15_000 ? [started.mock.results[index]?.value] : []
    );
    expect(clocks.length).toBeGreaterThan(0);
    expect(stopped).not.toHaveBeenCalledWith(clocks.at(-1));

    // Its first tick is past the wait: the line goes, the action comes
    // back, and the clock stops.
    await act(async () => {
      jest.advanceTimersByTime(15_000);
    });
    expect(line).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Count the result" })
    ).toBeEnabled();
    for (const clock of clocks) {
      expect(stopped).toHaveBeenCalledWith(clock);
    }
  } finally {
    started.mockRestore();
    stopped.mockRestore();
    jest.useRealTimers();
  }
});

const STILL =
  "It still couldn't be read from the 6529 Network. Try again in a moment.";

it("doesn't say it is trying again while a read the page makes on its own is out", async () => {
  jest.useFakeTimers({ now: NOW });
  try {
    read
      .mockRejectedValueOnce(new Error("The gateway didn't answer."))
      .mockReturnValueOnce(new Promise<ChainSettlement>(() => undefined));
    show();
    const retry = await screen.findByRole("button", { name: "Try again" });
    // The page reads again by itself every 30 seconds.
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(read).toHaveBeenCalledTimes(2);
    expect(retry).toHaveAccessibleName("Try again");
    expect(retry).not.toHaveAttribute("aria-busy");
    expect(retry).not.toHaveAttribute("aria-disabled");
  } finally {
    jest.useRealTimers();
  }
});

it("takes a press while a read the page makes on its own is out, and says so when that read fails", async () => {
  jest.useFakeTimers({ now: NOW });
  try {
    let failRead: (error: Error) => void = () => undefined;
    read
      .mockRejectedValueOnce(new Error("The gateway didn't answer."))
      .mockReturnValueOnce(
        new Promise<ChainSettlement>((_resolve, reject) => {
          failRead = reject;
        })
      );
    show();
    const retry = await screen.findByRole("button", { name: "Try again" });
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    expect(read).toHaveBeenCalledTimes(2);
    retry.focus();
    fireEvent.click(retry);
    await waitFor(() => expect(retry).toHaveAttribute("aria-busy", "true"));
    // The press waits on the read that is already out.
    expect(read).toHaveBeenCalledTimes(2);
    await act(async () => {
      failRead(new Error("The gateway didn't answer."));
    });
    await waitFor(() =>
      expect(
        screen.queryAllByRole("status").map((node) => node.textContent)
      ).toContain(STILL)
    );
    expect(retry).toHaveFocus();
  } finally {
    jest.useRealTimers();
  }
});

it("says a failure after a read that answered as a first failure", async () => {
  jest.useFakeTimers({ now: NOW });
  try {
    read
      .mockRejectedValueOnce(new Error("The gateway didn't answer."))
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(new Error("The gateway didn't answer."));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    // The read again finds nothing to read, so the failure goes.
    await waitFor(() =>
      expect(screen.queryAllByRole("alert")).toHaveLength(0)
    );
    // The page's own read 30 seconds on fails.
    await act(async () => {
      jest.advanceTimersByTime(30_000);
    });
    await waitFor(() =>
      expect(screen.queryAllByRole("alert")).toHaveLength(1)
    );
    expect(
      screen.queryAllByRole("status").map((node) => node.textContent)
    ).not.toContain(STILL);
  } finally {
    jest.useRealTimers();
  }
});
