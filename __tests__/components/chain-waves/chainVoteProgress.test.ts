import { toast } from "react-toastify";
import { startChainVoteProgress } from "@/components/chain-waves/chainVoteProgress";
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

beforeEach(() => {
  jest.clearAllMocks();
  let id = 0;
  shown.mockImplementation(() => `toast-${++id}`);
});

describe("startChainVoteProgress", () => {
  it("shows the wallet, then the send, then the vote in with its note, each in the last one's place", () => {
    const progress = startChainVoteProgress("en-US");
    progress.stage("wallet");
    progress.stage("sending");
    progress.stage("sending");
    progress.done("sent", "d1");

    expect(shown.mock.calls.map(([input]) => input)).toEqual([
      { type: "info", message: "Waiting for your wallet.", autoClose: false },
      {
        type: "info",
        message: "Sending to the 6529 Network.",
        autoClose: false,
      },
      {
        type: "success",
        title: "Your vote is in.",
        description: `Final in a few minutes. ${AGAIN}`,
      },
    ]);
    expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
  });

  it("says a vote that already was the vote is already yours, with the note while its block isn't final", () => {
    startChainVoteProgress("en-US").done("unchanged", "d1");
    (voteStageOf as jest.Mock).mockReturnValueOnce({
      stage: "in_block",
      amount: 3,
    });
    startChainVoteProgress("en-US").done("unchanged", "d1");

    expect(shown.mock.calls.map(([input]) => input)).toEqual([
      { type: "info", title: "That's already your vote.", description: AGAIN },
      {
        type: "info",
        title: "That's already your vote.",
        description: `Final in a few minutes. ${AGAIN}`,
      },
    ]);
    expect(voteStageOf).toHaveBeenCalledWith("d1");
  });

  it("takes its toast away when the vote stops", () => {
    const progress = startChainVoteProgress("en-US");
    progress.stop();
    expect(dismiss).not.toHaveBeenCalled();
    progress.stage("wallet");
    progress.stop();
    progress.stop();
    expect(dismiss.mock.calls).toEqual([["toast-1"]]);
  });
});
