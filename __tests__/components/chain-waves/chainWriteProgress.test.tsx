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
const AGAIN = "Voting again changes your vote. It doesn't add to it.";
const inputs = () => shown.mock.calls.map(([input]) => input);

beforeEach(() => {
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
    progress.done();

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
    ["entry", "Your entry is in."],
    ["ballot", "Your poll answer is in."],
    ["rating", "Your wave REP is in."],
    ["withdrawal", "Your withdrawal is in."],
  ] as const)(
    "says the %s is in, with the note until its block is final",
    (write, title) => {
      startChainWriteProgress("en-US", write).done();
      expect(inputs()).toEqual([
        { type: "success", title, description: "Final in a few minutes." },
      ]);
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
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sending to the 6529 Network."
    );
    act(() => {
      jest.advanceTimersByTime(5_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Waiting for a block… 5 s"
    );
    act(() => {
      jest.advanceTimersByTime(7_000);
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Waiting for a block… 12 s"
    );
  });

  it("says a vote that already was the vote is already yours, with the note while its block isn't final", () => {
    startChainWriteProgress("en-US", "vote").unchanged("d1");
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 3,
    });
    startChainWriteProgress("en-US", "vote").unchanged("d1");

    expect(inputs()).toEqual([
      { type: "info", title: "That's already your vote.", description: AGAIN },
      {
        type: "info",
        title: "That's already your vote.",
        description: `Final in a few minutes. ${AGAIN}`,
      },
    ]);
    expect(voteStageOf).toHaveBeenCalledWith("d1");
  });

  it("takes its toast away when the write stops", () => {
    const progress = startChainWriteProgress("en-US", "ballot");
    progress.stop();
    expect(dismiss).not.toHaveBeenCalled();
    progress.stage("wallet");
    progress.stop();
    progress.stop();
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
  });
});
