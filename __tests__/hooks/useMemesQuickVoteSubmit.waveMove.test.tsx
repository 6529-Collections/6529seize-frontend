import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { useMemesQuickVoteSubmit } from "@/hooks/useMemesQuickVoteSubmit";
import { writeChainVote } from "@/lib/chain-waves/writers";
import { commonApiPost } from "@/services/api/common-api";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { WagmiContext } from "wagmi";
import { AuthContext } from "@/components/auth/Auth";
import {
  clearWavesFreeze,
  setWavesFreezeSchedule,
  WAVES_SWITCH_ON_MS,
} from "@/__tests__/helpers/wavesFreeze";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        ...(globalThis as { __wavesFreeze?: object }).__wavesFreeze,
      };
    },
  };
});
jest.mock("@/services/api/common-api", () => ({ commonApiPost: jest.fn() }));
jest.mock("@/lib/chain-waves/writers", () => ({
  writeChainVote: jest.fn(),
  writeChainPollBallot: jest.fn(),
  writeChainWaveRating: jest.fn(),
}));
jest.mock("wagmi/actions", () => ({
  getAccount: () => ({ address: "0x00000000000000000000000000000000000000aa" }),
}));

const post = jest.mocked(commonApiPost);
const chainVote = jest.mocked(writeChainVote);

const dropIn = (id: string, wave: object) =>
  ({
    id,
    wave,
    context_profile_context: { rating: 0, min_rating: 0, max_rating: 1000 },
  }) as ExtendedDrop;
/** The Memes - Main Stage stays on 6529.io. */
const mainStageDrop = (id: string) =>
  dropIn(id, { id: "main-stage", stays_on_site: true });
const movedDrop = (id: string) =>
  dropIn(id, { id: "moved-wave", stays_on_site: false });

function setup() {
  const client = new QueryClient();
  const options = {
    requestAuth: jest.fn().mockResolvedValue({ success: true }),
    onRatingFailure: jest.fn(),
    onRatingSuccess: jest.fn(),
    onRatingQueued: jest.fn(),
    setAndPersistRecentAmounts: jest.fn(),
    setToast: jest.fn(),
  };
  // Quick vote opens outside any wave: no WavesMoveScope here.
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <WagmiContext.Provider value={{} as never}>
        <AuthContext.Provider
          value={
            {
              activeProfileProxy: null,
              setToast: options.setToast,
              // Signed in with the wallet getAccount gives.
              connectedProfile: {
                handle: "voter",
                primary_wallet: "0x00000000000000000000000000000000000000aa",
              },
              fetchingProfile: false,
            } as never
          }
        >
          {children}
        </AuthContext.Provider>
      </WagmiContext.Provider>
    </QueryClientProvider>
  );
  return {
    ...renderHook(() => useMemesQuickVoteSubmit(options), { wrapper }),
    ...options,
  };
}

const ratingRequest = (dropId: string, rating: number) => ({
  endpoint: `drops/${dropId}/ratings`,
  body: { rating, category: "Rep" },
});

describe("quick vote after the switch-on, with the chain flows on", () => {
  beforeEach(() => {
    setWavesFreezeSchedule();
    const env = globalThis as { __wavesFreeze?: object };
    env.__wavesFreeze = {
      ...env.__wavesFreeze,
      NEXT_PUBLIC_FEATURE_CHAIN_WAVES: "true",
      NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test",
      NEXT_PUBLIC_CHAIN_NETWORK_ID: `0x${"ab".repeat(32)}`,
    };
    jest.spyOn(Date, "now").mockReturnValue(WAVES_SWITCH_ON_MS + 1);
    post.mockResolvedValue({} as never);
    chainVote.mockResolvedValue("sent");
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
    clearWavesFreeze();
  });

  it("sends a Main Stage vote to 6529.io, which still takes it", async () => {
    const { result, requestAuth, onRatingSuccess, onRatingFailure } = setup();
    await act(async () => {
      await result.current.submitVote(mainStageDrop("main-1"), 100);
    });
    expect(requestAuth).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenCalledWith(ratingRequest("main-1", 100));
    expect(chainVote).not.toHaveBeenCalled();
    expect(onRatingFailure).not.toHaveBeenCalled();
    // Not sent to the 6529 Network, so the refresh needn't wait for a block.
    expect(onRatingSuccess).toHaveBeenCalledWith(
      mainStageDrop("main-1"),
      100,
      900,
      "vote",
      false
    );
  });

  it("still sends a moved wave's vote to the 6529 Network", async () => {
    const { result, requestAuth, onRatingSuccess } = setup();
    await act(async () => {
      await result.current.submitVote(movedDrop("moved-1"), 100);
    });
    expect(requestAuth).not.toHaveBeenCalled();
    expect(post).not.toHaveBeenCalled();
    expect(chainVote).toHaveBeenCalledWith(
      {},
      "0x00000000000000000000000000000000000000aa",
      expect.objectContaining({ dropId: "moved-1", amount: 100n })
    );
    expect(onRatingSuccess).toHaveBeenCalledWith(
      movedDrop("moved-1"),
      100,
      900,
      "vote",
      true
    );
  });

  it("sends a wave that doesn't say to 6529.io, as a scope outside any wave reads it", async () => {
    const { result } = setup();
    await act(async () => {
      await result.current.submitVote(dropIn("unsaid-1", { id: "w" }), 50);
    });
    expect(post).toHaveBeenCalledWith(ratingRequest("unsaid-1", 50));
    expect(chainVote).not.toHaveBeenCalled();
  });

  it("routes each vote in a mixed queue by its own drop's wave", async () => {
    const { result, requestAuth, onRatingSuccess } = setup();
    await act(async () => {
      await result.current.submitVote(mainStageDrop("main-1"), 100);
      await result.current.submitVote(movedDrop("moved-1"), 200);
      await result.current.submitSkip(mainStageDrop("main-2"));
    });
    expect(post).toHaveBeenCalledTimes(2);
    expect(post).toHaveBeenNthCalledWith(1, ratingRequest("main-1", 100));
    expect(post).toHaveBeenNthCalledWith(2, ratingRequest("main-2", 0));
    expect(chainVote).toHaveBeenCalledTimes(1);
    expect(chainVote).toHaveBeenCalledWith(
      {},
      "0x00000000000000000000000000000000000000aa",
      expect.objectContaining({ dropId: "moved-1", amount: 200n })
    );
    // 6529.io's session is asked for only for the votes sent there.
    expect(requestAuth).toHaveBeenCalledTimes(2);
    expect(
      onRatingSuccess.mock.calls.map(([drop, , , , sentToChain]) => [
        (drop as ExtendedDrop).id,
        sentToChain,
      ])
    ).toEqual([
      ["main-1", false],
      ["moved-1", true],
      ["main-2", false],
    ]);
    expect(result.current.pendingDropIds).toEqual([]);
  });
});
