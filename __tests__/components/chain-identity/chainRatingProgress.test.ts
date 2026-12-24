import { toast } from "react-toastify";
import { startChainRatingProgress } from "@/components/chain-identity/chainRatingProgress";
import { showAppToast } from "@/components/utils/toast/AppToast";

jest.mock("react-toastify", () => ({
  toast: { dismiss: jest.fn() },
}));
jest.mock("@/components/utils/toast/AppToast", () => ({
  showAppToast: jest.fn(),
}));

const shown = showAppToast as jest.Mock;
const dismiss = toast.dismiss as unknown as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  let id = 0;
  shown.mockImplementation(() => `toast-${++id}`);
});

it("shows each step in the last one's place, with the usual wait once sent", () => {
  const progress = startChainRatingProgress("en-US");
  progress.stage("wallet");
  progress.stage("sending");
  progress.stage("waiting");
  expect(shown.mock.calls.map(([input]) => input)).toEqual([
    { type: "info", autoClose: false, title: "Waiting for your wallet." },
    { type: "info", autoClose: false, title: "Sending to the 6529 Network." },
    {
      type: "info",
      autoClose: false,
      title: "Sent, not in a block yet",
      description:
        "It's waiting for a block, which usually takes under a minute.",
    },
  ]);
  expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-2"]]);
});

it("takes its toast away once, and nothing when it showed none", () => {
  const progress = startChainRatingProgress("en-US");
  progress.stop();
  expect(dismiss).not.toHaveBeenCalled();
  progress.stage("sending");
  progress.stop();
  progress.stop();
  expect(dismiss.mock.calls).toEqual([["toast-1"]]);
});

it("never throws into the rating when a toast can't show", () => {
  shown.mockImplementation(() => {
    throw new Error("no toast");
  });
  const progress = startChainRatingProgress("en-US");
  expect(() => progress.stage("waiting")).not.toThrow();
  expect(() => progress.stop()).not.toThrow();
});
