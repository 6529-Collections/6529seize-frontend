import { act, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { toast } from "react-toastify";
import { startChainWriteProgress } from "@/components/chain-waves/chainWriteProgress";
import { showAppToast } from "@/components/utils/toast/AppToast";
import { voteStageOf } from "@/lib/chain-waves/heldWrites";

jest.mock("react-toastify", () => ({
  toast: { dismiss: jest.fn() },
}));
jest.mock("@/components/utils/toast/AppToast", () => ({
  showAppToast: jest.fn(),
}));
jest.mock("@/lib/chain-waves/heldWrites", () => ({
  voteStageOf: jest.fn(() => null),
}));

const shown = showAppToast as jest.Mock;
const dismiss = toast.dismiss as jest.Mock;
const NOTE = "Final in a few minutes.";
const AGAIN = "Voting again changes your vote. It doesn't add to it.";
const inputs = () => shown.mock.calls.map(([input]) => input);

beforeEach(() => {
  // A page with no write's toast shown yet: the last test's is taken away.
  const last = startChainWriteProgress("en-US", "ballot");
  last.done();
  last.stop();
  jest.clearAllMocks();
  let id = 0;
  shown.mockImplementation(() => `toast-${++id}`);
});

afterEach(() => {
  jest.useRealTimers();
});

describe("startChainWriteProgress", () => {
  it("shows the wallet, then the send, then the vote in with its note, each in the last one's place", () => {
    const progress = startChainWriteProgress("en-US", "vote");
    progress.stage("wallet");
    progress.stage("sending");
    progress.stage("sending");
    progress.done(3);

    expect(inputs()).toEqual([
      { type: "info", message: "Waiting for your wallet.", autoClose: false },
      { type: "info", message: expect.anything(), autoClose: false },
      {
        type: "success",
        title: "Your vote is in.",
        description: `Final in a few minutes. ${AGAIN}`,
      },
    ]);
    expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
  });

  it.each([
    // An entry shows in the lists only once final: its note says so.
    [
      "entry",
      "Your entry is in.",
      "Final in a few minutes. It shows up here once it's final.",
    ],
    ["ballot", "Your poll answer is in.", NOTE],
    ["rating", "Your wave REP is in.", NOTE],
    ["withdrawal", "Your withdrawal is in.", NOTE],
  ] as const)(
    "says the %s is in, with the note until its block is final",
    (write, title, description) => {
      startChainWriteProgress("en-US", write).done();
      expect(inputs()).toEqual([{ type: "success", title, description }]);
    }
  );

  it("says it is sending, then counts the seconds it has waited for a block", () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date("2026-12-06T22:00:00Z"));
    const progress = startChainWriteProgress("en-US", "entry");
    progress.stage("preparing");
    progress.stage("sending");
    progress.stage("in_block");
    expect(shown).toHaveBeenCalledTimes(1);
    render(inputs()[0].message as ReactElement);
    // A timer, not a live status: its count isn't read out each second.
    const line = screen.getByRole("timer");
    expect(line).toHaveAttribute("aria-live", "off");
    expect(line).toHaveTextContent("Sending to the 6529 Network.");
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(line).toHaveTextContent("Waiting for a block… 5 s");
    act(() => {
      jest.advanceTimersByTime(7_000);
    });
    expect(line).toHaveTextContent("Waiting for a block… 12 s");
  });

  it("says a vote taken back to 0 is removed", () => {
    startChainWriteProgress("en-US", "vote").done(0);
    expect(inputs()).toEqual([
      { type: "success", title: "Your vote is removed.", description: NOTE },
    ]);
  });

  it("says a vote that already was the vote is already yours, with the note while that vote's block isn't final", () => {
    startChainWriteProgress("en-US", "vote").unchanged("d1", 3);
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 3,
    });
    startChainWriteProgress("en-US", "vote").unchanged("d1", 3);
    // A vote of another amount in a block: no note for this one.
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 5,
    });
    startChainWriteProgress("en-US", "vote").unchanged("d1", 3);

    expect(inputs()).toEqual([
      { type: "info", title: "That's already your vote.", description: AGAIN },
      {
        type: "info",
        title: "That's already your vote.",
        description: `${NOTE} ${AGAIN}`,
      },
      { type: "info", title: "That's already your vote.", description: AGAIN },
    ]);
    expect(voteStageOf).toHaveBeenCalledWith("d1");
  });

  it("says a vote already taken back is already removed, with the note while that block isn't final", () => {
    startChainWriteProgress("en-US", "vote").unchanged("d1", 0);
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 0,
    });
    startChainWriteProgress("en-US", "vote").unchanged("d1", 0);

    expect(inputs()).toEqual([
      { type: "info", title: "Your vote is already removed." },
      {
        type: "info",
        title: "Your vote is already removed.",
        description: NOTE,
      },
    ]);
  });

  it("hides no write's done with another write's steps, and no wallet line with another write's done", () => {
    // Entry A is in; vote B then asks the wallet: A's "in" stays.
    startChainWriteProgress("en-US", "entry").done();
    const b = startChainWriteProgress("en-US", "vote");
    b.stage("wallet");
    expect(dismiss).not.toHaveBeenCalled();
    // Withdrawal C is in while B's wallet prompt is open: B's line stays,
    // and C's "in" takes A's place.
    startChainWriteProgress("en-US", "withdrawal").done();
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
    // B's own steps replace only its own line.
    b.stage("sending");
    expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
    b.done(3);
    // B's "in" takes the place of its own line and of C's "in".
    expect(dismiss.mock.calls).toEqual([
      ["toast-1"],
      ["toast-2"],
      ["toast-4"],
      ["toast-3"],
    ]);
  });

  it("shows one write's toast at a time when writes follow one another", () => {
    startChainWriteProgress("en-US", "vote").done(0);
    startChainWriteProgress("en-US", "vote").done(0);
    startChainWriteProgress("en-US", "ballot").done();
    expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
  });

  it("takes its toast away when the write stops", () => {
    const progress = startChainWriteProgress("en-US", "ballot");
    progress.stop();
    expect(dismiss).not.toHaveBeenCalled();
    progress.stage("wallet");
    progress.stop();
    progress.stop();
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
    // The next write has no toast of this one to take away.
    startChainWriteProgress("en-US", "vote").stage("wallet");
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
  });
});
