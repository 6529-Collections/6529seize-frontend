import { act, render, screen } from "@testing-library/react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import WaveDropRatings from "@/components/waves/drops/WaveDropRatings";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { ApiWaveCreditType } from "@/generated/models/ApiWaveCreditType";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { voteStageOf } from "@/lib/chain-waves/heldWrites";
import { resumeInBlock } from "@/lib/chain-waves/inBlockWatch";
import { startVoteOverlay } from "@/lib/chain-waves/voteOverlay";

jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock(
  "@/components/waves/drops/participation/ratings/ParticipationDropVoteDetailsTrigger",
  () => () => null
);

const viewer = "0x00000000000000000000000000000000000000aa";
const tx: Hex = `0x${"ab".repeat(32)}`;
const queryKey = [QueryKey.DROP, { drop_id: "entry-drop" }];

function indexed(rating: number): ApiDrop {
  return {
    id: "entry-drop",
    wave: { id: "migrated-wave", voting_credit_type: ApiWaveCreditType.Rep },
    rating: 10 + rating,
    realtime_rating: 10 + rating,
    rating_prediction: 10 + rating,
    raters_count: 2,
    top_raters: [],
    context_profile_context: { rating, min_rating: 0, max_rating: 10 },
  } as unknown as ApiDrop;
}

function Ratings() {
  const { data } = useQuery({
    queryKey,
    queryFn: async () => indexed(3),
    staleTime: Infinity,
  });
  return data ? <WaveDropRatings drop={data} /> : null;
}

it("keeps vote details through reload until the index catches up", async () => {
  jest.useFakeTimers();
  localStorage.clear();
  const client = new QueryClient();
  const read = jest.spyOn(chainGateway, "readTx").mockResolvedValue({
    tx: { status: "final", height: 100 },
    heights: { headHeight: 120, finalizedHeight: 110, finalizedTime: 1 },
  });

  // The page which sent the vote went away before its block was final.
  // Only storage crosses into the new follower, query cache and ratings.
  jest.isolateModules(() => {
    const { followInBlock } = jest.requireActual<
      typeof import("@/lib/chain-waves/inBlockWatch")
    >("@/lib/chain-waves/inBlockWatch");
    followInBlock(
      tx,
      "VoteSet",
      Date.now() + 60_000,
      { status: "in_block", height: 100 },
      { wallet: viewer, scope: "entry-drop", amount: 5 }
    );
  });
  jest.clearAllTimers();

  const stop = startVoteOverlay(client, viewer);
  resumeInBlock();
  const view = render(
    <QueryClientProvider client={client}>
      <Ratings />
    </QueryClientProvider>
  );

  const savedAmount = (value: number) => {
    const line = screen.getByText("Your votes:").parentElement;
    expect(line).toHaveTextContent(`Your votes: ${value} Rep`);
    const amount = screen.getByText(String(value));
    expect(line).toContainElement(amount);
    expect(amount).toBeVisible();
    return amount;
  };

  // A real query response, not an optimistic setQueryData write.
  const refetch = async (amount: number) => {
    await act(async () => {
      await client.fetchQuery({
        queryKey,
        queryFn: async () => indexed(amount),
        staleTime: 0,
      });
      await jest.advanceTimersByTimeAsync(10);
    });
  };

  try {
    await act(async () => {
      await jest.advanceTimersByTimeAsync(10);
    });
    expect(read).not.toHaveBeenCalled();
    expect(savedAmount(5).closest("[tabindex]")).toHaveAttribute(
      "tabindex",
      "0"
    );
    expect(voteStageOf("entry-drop")?.stage).toBe("in_block");

    await act(async () => {
      await jest.advanceTimersByTimeAsync(15_000);
    });
    expect(read).toHaveBeenCalledWith(tx);
    await refetch(3);
    expect(savedAmount(5).closest("[tabindex]")).toHaveAttribute(
      "tabindex",
      "0"
    );
    expect(voteStageOf("entry-drop")?.stage).toBe("final");

    await refetch(5);
    expect(savedAmount(5).closest("[tabindex]")).toBeNull();
    expect(voteStageOf("entry-drop")).toBeNull();
    await refetch(4);
    expect(savedAmount(4).closest("[tabindex]")).toBeNull();
  } finally {
    view.unmount();
    stop();
    client.clear();
    read.mockRestore();
    localStorage.clear();
    jest.useRealTimers();
  }
});
