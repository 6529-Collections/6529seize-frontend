import { toast } from "react-toastify";
import { startChainRatingProgress } from "@/components/chain-identity/chainRatingProgress";
import { showAppToast } from "@/components/utils/toast/AppToast";

jest.mock("react-toastify", () => ({
  toast: {
    dismiss: jest.fn(),
    isActive: jest.fn(() => true),
    onChange: jest.fn(),
  },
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

it("retires a queued stage when it appears after its rating ends", () => {
  const unsubscribe = jest.fn();
  jest.mocked(toast.isActive).mockReturnValueOnce(false);
  jest.mocked(toast.onChange).mockReturnValueOnce(unsubscribe);
  const first = startChainRatingProgress("en-US");
  const second = startChainRatingProgress("en-US");
  first.stage("sending");
  second.stage("wallet");
  first.stop();
  const onChange = jest.mocked(toast.onChange).mock.calls[0]![0];
  const added = (id: string) =>
    onChange({ id, status: "added" } as Parameters<typeof onChange>[0]);
  added("toast-2");
  expect(unsubscribe).not.toHaveBeenCalled();
  expect(dismiss.mock.calls).toEqual([["toast-1"]]);
  added("toast-1");
  expect(unsubscribe).toHaveBeenCalledTimes(1);
  expect(dismiss.mock.calls).toEqual([["toast-1"], ["toast-1"]]);
  second.stop();
  expect(dismiss).toHaveBeenLastCalledWith("toast-2");
});

it("does not throw or repeat a dismissal when it fails", () => {
  dismiss.mockImplementationOnce(() => {
    throw new Error("no container");
  });
  const progress = startChainRatingProgress("en-US");
  progress.stage("sending");
  expect(() => progress.stop()).not.toThrow();
  progress.stop();
  expect(dismiss).toHaveBeenCalledTimes(1);
});

it("never throws into the rating when a toast can't show", () => {
  shown.mockImplementation(() => {
    throw new Error("no toast");
  });
  const progress = startChainRatingProgress("en-US");
  expect(() => progress.stage("waiting")).not.toThrow();
  expect(() => progress.stop()).not.toThrow();
});
