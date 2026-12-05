import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainInBlockNotices from "@/components/chain-waves/ChainInBlockNotices";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast, activeProfileProxy: null }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: "0xAaAa" }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/lib/chain-waves/config", () => ({
  isChainWavesEnabled: () => true,
}));
const mockOverlayViewers: (string | null)[] = [];
jest.mock("@/lib/chain-waves/voteOverlay", () => ({
  startVoteOverlay: (_client: unknown, viewer: string | null) => {
    mockOverlayViewers.push(viewer);
    return () => undefined;
  },
}));
type Listener = (
  record: InBlockRecord,
  previous: string,
  local: boolean,
  wasRefused: boolean
) => void;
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
  scope: null,
  amount: null,
  wallet: "0xaaaa",
  seenAt: 0,
  misses: 0,
  lapses: 0,
});

describe("the in-block notices on every page", () => {
  it("tells two moves this tab saw as two toasts, in order, and none another tab saw", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChainInBlockNotices />
      </QueryClientProvider>
    );
    await waitFor(() => expect(mockResume).toHaveBeenCalled());
    // The viewer's votes are kept for the connected wallet.
    await waitFor(() => expect(mockOverlayViewers).toEqual(["0xaaaa"]));
    const [listener] = mockListeners;
    listener?.(record("waiting"), "in_block", true, false);
    listener?.(record("final"), "waiting", false, false);
    listener?.(record("in_block"), "waiting", true, false);
    await waitFor(() => expect(mockSetToast).toHaveBeenCalledTimes(2));
    expect(mockSetToast.mock.calls.map(([toast]) => toast.title)).toEqual([
      "Your vote: Waiting for a block",
      "Your vote: Done",
    ]);
  });
});
