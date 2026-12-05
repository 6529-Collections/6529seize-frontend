import { render, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainInBlockNotices from "@/components/chain-waves/ChainInBlockNotices";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/chain-waves/config", () => ({
  isChainWavesEnabled: () => true,
}));
type Listener = (record: InBlockRecord, previous: string) => void;
const mockListeners: Listener[] = [];
const mockResume = jest.fn();
jest.mock("@/lib/chain-waves/inBlockWatch", () => ({
  subscribeInBlock: (listener: Listener) => {
    mockListeners.push(listener);
    return () => undefined;
  },
  resumeInBlock: () => mockResume(),
}));

const record = (phase: InBlockRecord["phase"]): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "VoteSet",
  expiresAt: 0,
  height: 100,
  block: null,
  phase,
  resultName: null,
  seenAt: 0,
  misses: 0,
  lapses: 0,
});

describe("the in-block notices on every page", () => {
  it("tells two moves as two toasts, in order", async () => {
    render(<ChainInBlockNotices />);
    await waitFor(() => expect(mockResume).toHaveBeenCalled());
    const [listener] = mockListeners;
    listener?.(record("waiting"), "in_block");
    listener?.(record("in_block"), "waiting");
    await waitFor(() => expect(mockSetToast).toHaveBeenCalledTimes(2));
    expect(mockSetToast.mock.calls.map(([toast]) => toast.title)).toEqual([
      "Your vote: Waiting for a block",
      "Your vote: Done",
    ]);
  });
});
