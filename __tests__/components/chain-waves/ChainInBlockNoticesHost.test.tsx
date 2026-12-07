import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, waitFor } from "@testing-library/react";
import type { Hex } from "viem";
import ChainInBlockNotices from "@/components/chain-waves/ChainInBlockNotices";
import type { InBlockRecord } from "@/lib/chain-waves/inBlock";

const mockSetToast = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: mockSetToast, activeProfileProxy: null }),
}));
let mockAddress: string | undefined = "0xAaAa";
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockAddress }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
let mockWavesOn = true;
jest.mock("@/lib/chain-waves/config", () => ({
  isChainWavesEnabled: () => mockWavesOn,
}));
let mockIdentityOn = false;
jest.mock("@/lib/chain-identity/config", () => ({
  isChainIdentityEnabled: () => mockIdentityOn,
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

const record = (
  phase: InBlockRecord["phase"],
  wallet = "0xaaaa"
): InBlockRecord => ({
  txId: `0x${"7e".repeat(32)}` as Hex,
  primaryType: "VoteSet",
  expiresAt: 0,
  height: 100,
  block: null,
  phase,
  resultName: null,
  scope: null,
  amount: null,
  wallet,
  seenAt: 0,
  misses: 0,
  lapses: 0,
});

describe("the in-block notices on every page", () => {
  beforeEach(() => {
    mockWavesOn = true;
    mockIdentityOn = false;
    mockAddress = "0xAaAa";
    mockOverlayViewers.length = 0;
    // Each test hears its own render's listener.
    mockListeners.length = 0;
    mockResume.mockClear();
    mockSetToast.mockClear();
  });

  it("tells identity changes too when only identities are on the 6529 Network", async () => {
    mockWavesOn = false;
    mockIdentityOn = true;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChainInBlockNotices />
      </QueryClientProvider>
    );
    await waitFor(() => expect(mockResume).toHaveBeenCalled());
    // No vote overlay without waves.
    expect(mockOverlayViewers).toEqual([]);
    const [listener] = mockListeners;
    listener?.(
      { ...record("waiting"), primaryType: "RatingSet", write: null },
      "in_block",
      true,
      false
    );
    await waitFor(() =>
      expect(mockSetToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Your change: Waiting for a block" })
      )
    );
  });

  it("follows nothing with neither on", async () => {
    mockWavesOn = false;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChainInBlockNotices />
      </QueryClientProvider>
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(mockResume).not.toHaveBeenCalled();
  });

  it("loads no vote overlay with no wallet connected", async () => {
    mockAddress = undefined;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ChainInBlockNotices />
      </QueryClientProvider>
    );
    await waitFor(() => expect(mockResume).toHaveBeenCalled());
    expect(mockOverlayViewers).toEqual([]);
  });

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
    // Another identity's write, signed here before a switch: not told.
    listener?.(record("failed", "0xbbbb"), "in_block", true, false);
    listener?.(record("in_block", "0xbbbb"), "waiting", true, false);
    listener?.(record("in_block"), "waiting", true, false);
    await waitFor(() => expect(mockSetToast).toHaveBeenCalledTimes(2));
    expect(mockSetToast.mock.calls.map(([toast]) => toast.title)).toEqual([
      "Your vote: Waiting for a block",
      "Your vote: Done",
    ]);
  });
});
