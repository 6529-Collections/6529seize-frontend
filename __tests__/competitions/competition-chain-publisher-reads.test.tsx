import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useState } from "react";
import type { Hex } from "viem";
import { WagmiContext } from "wagmi";
import { useChainDecisionPublisher } from "@/components/competitions/ChainDecisionPublish";
import type { ApiCompetitionDraftInput } from "@/generated/models/ApiCompetitionDraftInput";
import type { ApiWave } from "@/generated/models/ApiWave";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  chainDecisionNow,
  openChainDecision,
  sentStepOne,
  writeChainDecision,
} from "@/lib/chain-waves/decisionWriters";
import { inBlockOutcome } from "@/lib/chain-waves/inBlockWatch";

/**
 * How the decision publisher reads a step 1 sent but not in a block, and
 * when Publish comes back: only visible pages read, tabs share a read, and
 * only a step 1 that can't land any more brings Publish back.
 */

jest.mock("@/hooks/useWavesMovePhase", () => ({
  useChainWavesActive: () => true,
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/components/auth/Auth", () => ({
  // Signed in as the identity whose wallet signs.
  useAuth: () => ({
    activeProfileProxy: null,
    fetchingProfile: false,
    connectedProfile: {
      handle: "manager",
      primary_wallet: "0x1111111111111111111111111111111111111111",
    },
  }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    address: "0x1111111111111111111111111111111111111111",
  }),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({
    address: "0x1111111111111111111111111111111111111111",
  }),
}));
jest.mock("@/lib/chain-waves/decisionWriters", () => ({
  writeChainDecision: jest.fn(),
  openChainDecision: jest.fn(),
  chainDecisionNow: jest.fn(),
  sentStepOne: jest.fn(),
  createdDecisionId: (txId: string) =>
    `0x${txId.slice(2, 10)}${"d2".repeat(28)}`,
}));
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  inBlockOutcome: jest.fn(),
  followedInBlock: jest.fn(() => []),
  resumeInBlock: jest.fn(),
}));

const WAVE_ID: Hex = `0x${"22".repeat(32)}`;
const DECISION: Hex = `0x${"d1".repeat(32)}`;
const CREATE_TX: Hex = `0x${"c1".repeat(32)}`;
const RECEIPT = {
  decisionId: DECISION,
  createTxId: CREATE_TX,
  waveId: WAVE_ID,
};
const OTHER_DECISION: Hex = `0x${"d9".repeat(32)}`;
const OTHER_TX: Hex = `0x${"c9".repeat(32)}`;
const OPEN = "Open the decision (step 2 of 2)";
const DRAFT_KEY = "competition-editor:v1:viewer:wave-uuid:new";
const NOTE_KEY = `chain-decision:${DRAFT_KEY}`;
const READ_KEY = `chain-decision-read:${CREATE_TX}`;
const SENT_ELSEWHERE =
  "Another tab of this browser sent this decision's step 1 first, so this tab didn't send its own. This page now follows that step 1.";
const CREATE_PENDING =
  "Your decision was sent to the 6529 Network but isn't in a block yet. It may still land, so open it in a few minutes rather than publish it again.";
const TOO_LATE =
  "The decision you started here earlier can't be opened now, because its first result time has passed. Set new times and publish it again.";
const HOUR = 60 * 60 * 1000;
/** A step 1 whose time to go into a block hasn't ended yet. */
const soon = () => Date.now() + 10 * 60 * 1000;
/** A step 1 whose time ended more than the hour's grace ago. */
const longAgo = () => Date.now() - 2 * HOUR;

const wave = { id: "wave-uuid", chain_id: WAVE_ID } as ApiWave;
const draft = { title: "Pick of the week" } as ApiCompetitionDraftInput;
const write = writeChainDecision as jest.Mock;
const open = openChainDecision as jest.Mock;
const decisionNow = chainDecisionNow as jest.Mock;
const stepOneNow = sentStepOne as jest.Mock;

type WriteInput = Parameters<typeof writeChainDecision>[2];
type HarnessOptions = Pick<
  NonNullable<Parameters<typeof useChainDecisionPublisher>[1]>,
  "remember" | "checkEveryMs"
>;

function Harness({ options }: { readonly options: HarnessOptions }) {
  const publisher = useChainDecisionPublisher(wave, options);
  // As the editor does, Publish can't be pressed while a publish runs.
  const [submitting, setSubmitting] = useState(false);
  if (publisher === null) {
    return null;
  }
  return (
    <>
      {!publisher.done && !publisher.created && (
        <button
          type="button"
          disabled={submitting}
          onClick={() => {
            setSubmitting(true);
            void publisher.publish(draft).finally(() => setSubmitting(false));
          }}
        >
          Publish
        </button>
      )}
      {publisher.status}
    </>
  );
}

const page = (options: HarnessOptions) => (
  <WagmiContext.Provider value={{ chains: [] } as never}>
    <Harness options={options} />
  </WagmiContext.Provider>
);

const steps = () =>
  screen.getAllByRole("listitem").map((item) => item.textContent);
const noButton = (name: string) =>
  expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
const note = () => JSON.parse(localStorage.getItem(NOTE_KEY) ?? "null");
const noteStepOne = (extra: Record<string, unknown>) =>
  localStorage.setItem(
    NOTE_KEY,
    JSON.stringify({ decisionId: DECISION, createTxId: CREATE_TX, ...extra })
  );
const stamp = () => JSON.parse(localStorage.getItem(READ_KEY) ?? "null");
/** Another tab's read of step 1, stamped `agoMs` ago. */
const stampOtherTab = (agoMs: number) =>
  localStorage.setItem(
    READ_KEY,
    JSON.stringify({
      reader: "another-tab",
      checkedAt: Date.now() - agoMs,
      checked: "in_block",
    })
  );
/** A promise the test settles. */
function later<T>() {
  let settle: (value: T) => void = () => undefined;
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle: (value: T) => settle(value) };
}
/** Step 1 isn't in a block by the end of the wait, as the writer throws it. */
const stepOneTimesOut = (expiresAt: number) =>
  write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
    input.onSigned?.({ ...RECEIPT, expiresAt });
    throw Object.assign(new ChainOperationError("timeout", CREATE_PENDING), {
      step: 1,
      receipt: RECEIPT,
      expiresAt,
    });
  });
const pause = (ms: number) =>
  act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));

let visibility: DocumentVisibilityState = "visible";
beforeAll(() => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => visibility,
  });
});

beforeEach(() => {
  jest.clearAllMocks();
  visibility = "visible";
  (inBlockOutcome as jest.Mock).mockReturnValue(new Promise(() => undefined));
  decisionNow.mockReset().mockResolvedValue(null);
  stepOneNow.mockReset().mockResolvedValue("pending");
  localStorage.clear();
});

describe("reading a step 1 sent but not in a block", () => {
  it("doesn't read while the page is hidden, and reads once when it's shown", async () => {
    visibility = "hidden";
    stepOneTimesOut(soon());
    render(page({ remember: DRAFT_KEY, checkEveryMs: 300 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(CREATE_PENDING);

    await pause(600);
    expect(stepOneNow).not.toHaveBeenCalled();

    visibility = "visible";
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(1));
    expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX);
  });

  it("takes a read another tab made less than 15 s ago instead of reading again", async () => {
    noteStepOne({ expiresAt: soon() });
    stampOtherTab(0);
    render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));

    await waitFor(() =>
      expect(steps()[0]).toBe(
        "Step 1 of 2: Create the decision: In a block, not final yet"
      )
    );
    await pause(100);
    // Only the read the page makes when it opens; the watch reads none.
    expect(stepOneNow).toHaveBeenCalledTimes(1);
  });

  it("reads for itself when another tab's read is 15 s old", async () => {
    noteStepOne({ expiresAt: soon() });
    stampOtherTab(15_000);
    render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));

    await waitFor(() =>
      expect(stepOneNow.mock.calls.length).toBeGreaterThan(2)
    );
    expect(steps()[0]).toBe(
      "Step 1 of 2: Create the decision: Sent, not in a block yet"
    );
    expect(stamp()).toMatchObject({ checked: "pending" });
    expect(note()).not.toHaveProperty("checked");
  });
});

describe("the slower reads, and how many there are", () => {
  it("makes no reads in the slower phase while the page is hidden", async () => {
    stepOneTimesOut(soon());
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(stepOneNow.mock.calls.length).toBeGreaterThan(42)
    );

    visibility = "hidden";
    await pause(60);
    const made = stepOneNow.mock.calls.length;
    await pause(300);
    expect(stepOneNow).toHaveBeenCalledTimes(made);

    visibility = "visible";
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() =>
      expect(stepOneNow.mock.calls.length).toBeGreaterThan(made)
    );
  });

  it("makes one read a wait in two tabs, through the stamped read", async () => {
    noteStepOne({ expiresAt: soon() });
    stepOneNow.mockResolvedValue("in_block");
    const setItem = jest.spyOn(Storage.prototype, "setItem");
    render(
      <>
        {page({ remember: DRAFT_KEY, checkEveryMs: 20 })}
        {page({ remember: DRAFT_KEY, checkEveryMs: 20 })}
      </>
    );

    // Two reads as the tabs open, then the watches' reads.
    await waitFor(() =>
      expect(stepOneNow.mock.calls.length).toBeGreaterThan(8)
    );
    const readers = new Set(
      setItem.mock.calls
        .filter(([key]) => key === READ_KEY)
        .map(([, value]) => JSON.parse(value).reader)
    );
    setItem.mockRestore();
    expect([...readers]).toEqual([expect.any(String)]);
    expect(screen.getAllByText("In a block, not final yet")).toHaveLength(2);
  });

  it("stops reading once the hour past step 1's time is over", async () => {
    stepOneTimesOut(Date.now() - HOUR + 400);
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await pause(1000);
    const made = stepOneNow.mock.calls.length;
    expect(made).toBeGreaterThan(40);
    await pause(200);
    expect(stepOneNow).toHaveBeenCalledTimes(made);
    // Still on its way as far as the node says: Publish stays away.
    noButton("Publish");
  });
});

describe("when Publish comes back", () => {
  it("keeps Publish away while the node doesn't hold step 1 before its time and the hour after", async () => {
    stepOneTimesOut(soon());
    stepOneNow.mockResolvedValue("gone");
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() =>
      expect(stepOneNow.mock.calls.length).toBeGreaterThan(3)
    );
    noButton("Publish");
    expect(screen.getByRole("button", { name: OPEN })).toBeInTheDocument();
    expect(note()).toMatchObject({
      decisionId: DECISION,
      createTxId: CREATE_TX,
    });
  });

  it("brings Publish back once the node doesn't hold step 1 an hour past its time", async () => {
    stepOneTimesOut(longAgo());
    const read = later<string>();
    stepOneNow.mockReturnValueOnce(read.promise);
    render(page({ remember: DRAFT_KEY, checkEveryMs: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();

    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    await waitFor(() =>
      expect(steps()[0]).toBe(
        "Step 1 of 2: Create the decision: Sent, not in a block yet"
      )
    );
    noButton("Publish");
    expect(note()).toMatchObject({ createTxId: CREATE_TX });
    await act(async () => {
      read.settle("gone");
    });

    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    expect(steps()[0]).toBe("Step 1 of 2: Create the decision: Didn't go in");
    noButton(OPEN);
    expect(note()).toBeNull();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("keeps reading past the first 40 reads, more slowly, until the hour past its time", async () => {
    stepOneTimesOut(Date.now() - HOUR + 1500);
    stepOneNow.mockResolvedValue("gone");
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() =>
      expect(stepOneNow.mock.calls.length).toBeGreaterThan(40)
    );
    noButton("Publish");
    expect(
      await screen.findByRole("button", { name: "Publish" }, { timeout: 5000 })
    ).toBeEnabled();
    expect(note()).toBeNull();
  });

  it("doesn't bring Publish back on one read of a page opened again before that hour", async () => {
    noteStepOne({ expiresAt: soon() });
    stepOneNow.mockResolvedValue("gone");
    render(page({ remember: DRAFT_KEY }));

    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    await waitFor(() =>
      expect(steps()[0]).toBe(
        "Step 1 of 2: Create the decision: Sent, not in a block yet"
      )
    );
    noButton("Publish");
    expect(note()).toMatchObject({ createTxId: CREATE_TX });
  });

  it("brings Publish back on a page opened again an hour past step 1's time", async () => {
    noteStepOne({ expiresAt: longAgo() });
    stepOneNow.mockResolvedValue("gone");
    render(page({ remember: DRAFT_KEY }));
    noButton("Publish");

    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    noButton(OPEN);
    expect(note()).toBeNull();
  });

  it("notes step 1 when the wallet signs it, so a page closed before a block holds it opens again without Publish", async () => {
    const expiresAt = soon();
    write.mockImplementation((_config, _wallet, input: WriteInput) => {
      input.onSigned?.({ ...RECEIPT, expiresAt });
      return new Promise(() => undefined);
    });
    const first = render(page({ remember: DRAFT_KEY }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() =>
      expect(note()).toEqual({
        decisionId: DECISION,
        createTxId: CREATE_TX,
        expiresAt,
      })
    );
    first.unmount();

    render(page({ remember: DRAFT_KEY }));

    noButton("Publish");
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    expect(
      await screen.findByRole("button", { name: OPEN })
    ).toBeInTheDocument();
    noButton("Publish");
  });

  it("holds Publish while a refusal of step 1 isn't final, and brings it back once it is", async () => {
    write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
      input.onSigned?.({ ...RECEIPT, expiresAt: soon() });
      throw new ChainOperationError(
        "failed",
        "The 6529 Network refused this change: STALE_VERSION.",
        "STALE_VERSION",
        {},
        { status: { status: "failed", height: 57_100, final: false } as never }
      );
    });
    const refusal = later<string>();
    stepOneNow.mockReturnValueOnce(refusal.promise);
    render(page({ remember: DRAFT_KEY, checkEveryMs: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));

    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    noButton("Publish");
    noButton(OPEN);
    expect(note()).toMatchObject({ createTxId: CREATE_TX });

    await act(async () => {
      refusal.settle("failed");
    });

    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    noButton(OPEN);
    expect(note()).toBeNull();
  });

  it("keeps reading step 1 when Open is pressed before a block holds it", async () => {
    stepOneTimesOut(soon());
    const firstRead = later<string>();
    stepOneNow.mockReturnValueOnce(firstRead.promise);
    open.mockRejectedValue(
      new ChainOperationError(
        "rejected",
        "This decision isn't on the 6529 Network yet. Try again in a minute."
      )
    );
    render(page({ remember: DRAFT_KEY, checkEveryMs: 0 }));
    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(1));

    fireEvent.click(screen.getByRole("button", { name: OPEN }));
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
    noButton("Publish");
    await act(async () => {
      firstRead.settle("failed");
    });

    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    expect(steps()[0]).toBe("Step 1 of 2: Create the decision: Didn't go in");
    expect(note()).toBeNull();
  });

  it("starts no second watch when the page's reads begin again", async () => {
    noteStepOne({ expiresAt: soon() });
    const otherKey = `${DRAFT_KEY}:again`;
    localStorage.setItem(
      `chain-decision:${otherKey}`,
      localStorage.getItem(NOTE_KEY) ?? ""
    );
    const inFlight = later<string>();
    stepOneNow
      .mockResolvedValueOnce("pending")
      .mockReturnValueOnce(inFlight.promise)
      .mockResolvedValueOnce("pending")
      .mockReturnValue(new Promise(() => undefined));
    const view = render(page({ remember: DRAFT_KEY, checkEveryMs: 0 }));
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(2));

    view.rerender(page({ remember: otherKey, checkEveryMs: 0 }));
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(4));
    await act(async () => {
      inFlight.settle("pending");
    });
    await pause(50);

    // The first watch's read came back after the second began: it stops.
    expect(stepOneNow).toHaveBeenCalledTimes(4);
  });
});

describe("a noted draft that can't be opened any more", () => {
  it("drops its note, says so, and brings Publish back on a page opened again", async () => {
    noteStepOne({ expiresAt: soon() });
    decisionNow.mockResolvedValue("too_late");
    render(page({ remember: DRAFT_KEY }));
    noButton("Publish");

    expect(await screen.findByRole("alert")).toHaveTextContent(TOO_LATE);
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    noButton(OPEN);
    expect(note()).toBeNull();
  });

  it("drops its note, says so, and brings Publish back when Open finds it too late", async () => {
    noteStepOne({ expiresAt: soon() });
    decisionNow.mockResolvedValue("draft");
    stepOneNow.mockResolvedValue("final");
    open.mockRejectedValue(
      Object.assign(
        new ChainOperationError(
          "rejected",
          "This draft's first result time has passed, so it can't be opened. Changing its schedule isn't on this site yet."
        ),
        { tooLate: true }
      )
    );
    render(page({ remember: DRAFT_KEY }));

    const openButton = await screen.findByRole("button", { name: OPEN });
    noButton("Publish");
    fireEvent.click(openButton);

    expect(await screen.findByRole("alert")).toHaveTextContent(TOO_LATE);
    expect(screen.getByRole("button", { name: "Publish" })).toBeEnabled();
    noButton(OPEN);
    expect(note()).toBeNull();
  });
});

describe("two tabs of the same draft in one browser", () => {
  it("can't publish twice: Publish in the second tab reads the first tab's step 1", async () => {
    stepOneTimesOut(soon());
    const first = render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));
    const second = render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));
    fireEvent.click(
      within(first.container).getByRole("button", { name: "Publish" })
    );
    expect(
      await within(first.container).findByRole("button", { name: OPEN })
    ).toBeInTheDocument();
    expect(note()).toMatchObject({ createTxId: CREATE_TX });

    fireEvent.click(
      within(second.container).getByRole("button", { name: "Publish" })
    );

    await waitFor(() =>
      expect(
        within(second.container).queryByRole("button", { name: "Publish" })
      ).not.toBeInTheDocument()
    );
    expect(write).toHaveBeenCalledTimes(1);
    expect(decisionNow).toHaveBeenCalledWith(DECISION);
    expect(note()).toMatchObject({ createTxId: CREATE_TX });
  });

  it("offers no Publish once another tab notes a step 1 for the draft", async () => {
    render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));
    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();

    noteStepOne({ expiresAt: soon() });
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    });

    await waitFor(() => noButton("Publish"));
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    expect(write).not.toHaveBeenCalled();
  });

  it("reads a note another tab wrote while this tab was busy, once it's done", async () => {
    const wallet = later<void>();
    write.mockImplementationOnce(async () => {
      await wallet.promise;
      throw new ChainOperationError("rejected", "The wallet said no.");
    });
    render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));

    // While this tab's wallet asks, another tab sends its step 1 and notes it.
    noteStepOne({ expiresAt: soon() });
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    });
    await act(async () => {
      wallet.settle();
    });

    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    noButton("Publish");
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("reads a newer note another tab wrote when the step 1 it read can't land", async () => {
    noteStepOne({ expiresAt: longAgo() });
    const read = later<string>();
    stepOneNow.mockReturnValueOnce(read.promise);
    render(page({ remember: DRAFT_KEY, checkEveryMs: 0 }));
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));

    // Meanwhile another tab sends a newer step 1 and notes it.
    const newer = {
      decisionId: OTHER_DECISION,
      createTxId: OTHER_TX,
      expiresAt: soon(),
    };
    localStorage.setItem(NOTE_KEY, JSON.stringify(newer));
    await act(async () => {
      read.settle("gone");
    });

    // Its own step 1 can't land; the newer one may, so it's read, not
    // offered again.
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(OTHER_TX));
    noButton("Publish");
    expect(note()).toEqual(newer);
  });
});

describe("the slower reads, at their real pace", () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it("makes one read a 5-minute wait in two tabs past the first 40 reads", async () => {
    jest.useFakeTimers();
    noteStepOne({ expiresAt: Date.now() + 3 * HOUR });
    render(page({ remember: DRAFT_KEY }));
    // The second tab opens 157 s later, so the two don't read together.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(157_000);
    });
    render(page({ remember: DRAFT_KEY }));
    // Both tabs' first 40 reads, 15 s apart, are over 13 minutes in.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(13 * 60_000 - 157_000);
    });
    const before = stepOneNow.mock.calls.length;

    await act(async () => {
      await jest.advanceTimersByTimeAsync(30 * 60_000);
    });

    // Six 5-minute waits: one read each, from one tab; the other takes it.
    expect(stepOneNow.mock.calls.length - before).toBeGreaterThanOrEqual(5);
    expect(stepOneNow.mock.calls.length - before).toBeLessThanOrEqual(7);
  });

  it("reads for itself in the slower phase when another tab's read has been under way for 16 s", async () => {
    jest.useFakeTimers();
    noteStepOne({ expiresAt: Date.now() + 3 * HOUR });
    render(page({ remember: DRAFT_KEY }));
    // The first 40 reads, 15 s apart, are over 10 minutes in.
    await act(async () => {
      await jest.advanceTimersByTimeAsync(11 * 60_000);
    });
    const before = stepOneNow.mock.calls.length;

    // For 6 minutes, another tab's read has always been under way for 16 s,
    // as a tab that closed mid-read leaves it.
    for (let waited = 0; waited < 6 * 60_000; waited += 10_000) {
      localStorage.setItem(
        READ_KEY,
        JSON.stringify({
          reader: "another-tab",
          checkedAt: Date.now() - 16_000,
          checked: null,
        })
      );
      await act(async () => {
        await jest.advanceTimersByTimeAsync(10_000);
      });
    }

    // At least one 5-minute wait ends in that time, with a read of its own.
    expect(stepOneNow.mock.calls.length - before).toBeGreaterThanOrEqual(1);
  });
});

describe("a page opened past the hour after step 1's time", () => {
  it("reads once more and stops, in the first 40 reads too", async () => {
    noteStepOne({ expiresAt: longAgo() });
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));

    // The page's own read, then the watch's first; step 1 is still pending.
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(2));
    await pause(100);
    expect(stepOneNow).toHaveBeenCalledTimes(2);
    noButton("Publish");
  });
});

describe("a read under way when its watch ends", () => {
  it("is taken back when the page closes", async () => {
    noteStepOne({ expiresAt: soon() });
    stepOneNow
      .mockResolvedValueOnce("pending")
      .mockReturnValue(new Promise(() => undefined));
    const view = render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));
    // The page's own read, then the watch's first, which doesn't end.
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(2));
    expect(stamp()).toMatchObject({ checked: null });

    view.unmount();

    expect(stamp()).toBeNull();
  });

  it("is taken back when the browser closes the page", async () => {
    noteStepOne({ expiresAt: soon() });
    stepOneNow
      .mockResolvedValueOnce("pending")
      .mockReturnValue(new Promise(() => undefined));
    render(page({ remember: DRAFT_KEY, checkEveryMs: 5 }));
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(2));
    expect(stamp()).toMatchObject({ checked: null });

    act(() => {
      window.dispatchEvent(new Event("pagehide"));
    });

    expect(stamp()).toBeNull();
  });
});

describe("two tabs whose wallets both sign before either sends", () => {
  it("sends one step 1: the tab that signs second reads the first tab's", async () => {
    const sends = jest.fn();
    write.mockImplementation(async (_config, _wallet, input: WriteInput) => {
      // The wallet has signed; the writer asks whether to send.
      if (input.mayStillSend?.() === false) {
        throw Object.assign(new ChainOperationError("stated", "Not sent."), {
          sentElsewhere: true,
        });
      }
      input.onSigned?.({ ...RECEIPT, expiresAt: soon() });
      sends();
      return new Promise(() => undefined);
    });
    const first = render(page({ remember: DRAFT_KEY }));
    const second = render(page({ remember: DRAFT_KEY }));
    fireEvent.click(
      within(first.container).getByRole("button", { name: "Publish" })
    );
    fireEvent.click(
      within(second.container).getByRole("button", { name: "Publish" })
    );

    expect(
      await within(second.container).findByText(SENT_ELSEWHERE)
    ).toBeInTheDocument();
    expect(write).toHaveBeenCalledTimes(2);
    expect(sends).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledWith(CREATE_TX));
    expect(
      within(second.container).queryByRole("button", { name: "Publish" })
    ).not.toBeInTheDocument();
    expect(note()).toMatchObject({ createTxId: CREATE_TX });
  });
});

describe("a failed read past the hour after step 1's time", () => {
  it("is tried again, and Publish comes back once the node doesn't hold step 1", async () => {
    noteStepOne({ expiresAt: longAgo() });
    stepOneNow
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce("gone");
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));

    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    expect(stepOneNow).toHaveBeenCalledTimes(3);
    expect(note()).toBeNull();
  });

  it("is tried three times at most", async () => {
    noteStepOne({ expiresAt: longAgo() });
    stepOneNow.mockRejectedValue(new Error("offline"));
    render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));

    // The page's own read, the watch's first, then three tries.
    await waitFor(() => expect(stepOneNow).toHaveBeenCalledTimes(5));
    await pause(200);
    expect(stepOneNow).toHaveBeenCalledTimes(5);
  });
});

describe("a page closed while it reads another tab's note", () => {
  it("stops a read the note's listener began", async () => {
    const head = later<null>();
    decisionNow.mockReturnValueOnce(head.promise);
    const view = render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();

    noteStepOne({ expiresAt: soon() });
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    });
    await waitFor(() => expect(decisionNow).toHaveBeenCalledWith(DECISION));
    view.unmount();
    await act(async () => {
      head.settle(null);
    });
    await pause(50);
    expect(stepOneNow).not.toHaveBeenCalled();
  });

  it("stops a read Publish began", async () => {
    const head = later<null>();
    const view = render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    // Another tab notes its step 1; this page hears no event of it.
    noteStepOne({ expiresAt: soon() });
    decisionNow.mockReturnValueOnce(head.promise);

    fireEvent.click(screen.getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(decisionNow).toHaveBeenCalledWith(DECISION));
    view.unmount();
    await act(async () => {
      head.settle(null);
    });
    await pause(50);
    expect(stepOneNow).not.toHaveBeenCalled();
    expect(write).not.toHaveBeenCalled();
  });
});

describe("a page closed while its wallet asks", () => {
  it("starts no reads when step 1 goes out after it closed", async () => {
    const wallet = later<void>();
    write.mockImplementationOnce(
      async (_config, _wallet, input: WriteInput) => {
        await wallet.promise;
        input.onSigned?.({ ...RECEIPT, expiresAt: soon() });
        throw Object.assign(
          new ChainOperationError("timeout", CREATE_PENDING),
          { step: 1, receipt: RECEIPT, expiresAt: soon() }
        );
      }
    );
    const view = render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    fireEvent.click(await screen.findByRole("button", { name: "Publish" }));
    await waitFor(() => expect(write).toHaveBeenCalledTimes(1));

    view.unmount();
    await act(async () => {
      wallet.settle();
    });
    await pause(50);
    expect(stepOneNow).not.toHaveBeenCalled();
  });
});

describe("a page closed before another tab notes a step 1", () => {
  it("hears nothing of it", async () => {
    const view = render(page({ remember: DRAFT_KEY, checkEveryMs: 1 }));
    expect(
      await screen.findByRole("button", { name: "Publish" })
    ).toBeEnabled();
    view.unmount();

    noteStepOne({ expiresAt: soon() });
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: NOTE_KEY }));
    });
    await pause(50);
    expect(decisionNow).not.toHaveBeenCalled();
  });
});
