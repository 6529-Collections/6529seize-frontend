import { toast } from "react-toastify";
import type { startChainVoteProgress as Start } from "@/components/chain-waves/chainVoteProgress";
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

/** The module as a fresh page loads it: no toast shown yet. */
let start: typeof Start;

beforeEach(() => {
  jest.clearAllMocks();
  let id = 0;
  shown.mockImplementation(() => `toast-${++id}`);
  jest.isolateModules(() => {
    ({
      startChainVoteProgress: start,
    } = require("@/components/chain-waves/chainVoteProgress"));
  });
});

const inputs = () => shown.mock.calls.map(([input]) => input);

describe("startChainVoteProgress", () => {
  it("shows the wallet, then the send, then the vote in with its note, each in the last one's place", () => {
    const progress = start("en-US");
    progress.stage("wallet");
    progress.stage("sending");
    progress.stage("sending");
    progress.done("sent", "d1", 3);

    expect(inputs()).toEqual([
      { type: "info", message: "Waiting for your wallet.", autoClose: false },
      {
        type: "info",
        message: "Sending to the 6529 Network.",
        autoClose: false,
      },
      {
        type: "success",
        title: "Your vote is in.",
        description: `${NOTE} ${AGAIN}`,
      },
    ]);
    expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
  });

  it("says a vote taken back to 0 is removed", () => {
    start("en-US").done("sent", "d1", 0);
    expect(inputs()).toEqual([
      { type: "success", title: "Your vote is removed.", description: NOTE },
    ]);
  });

  it("says a vote that already was the vote is already yours, with the note while that vote's block isn't final", () => {
    start("en-US").done("unchanged", "d1", 3);
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 3,
    });
    start("en-US").done("unchanged", "d1", 3);
    // A vote of another amount in a block: no note for this one.
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 5,
    });
    start("en-US").done("unchanged", "d1", 3);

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

  it("shows one vote's toast at a time when votes follow one another", () => {
    start("en-US").done("sent", "d1", 0);
    start("en-US").done("sent", "d2", 0);
    start("en-US").done("sent", "d3", 0);
    expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
  });

  it("takes its toast away when the vote stops", () => {
    const progress = start("en-US");
    progress.stop();
    expect(dismiss).not.toHaveBeenCalled();
    progress.stage("wallet");
    progress.stop();
    progress.stop();
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
    // The next vote has no toast of this one to take away.
    start("en-US").stage("wallet");
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
  });
});
