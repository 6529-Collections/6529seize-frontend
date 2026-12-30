import { QueryClient } from "@tanstack/react-query";
import type { Hex } from "viem";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { voteStageOf } from "@/lib/chain-waves/heldWrites";
import { followInBlock } from "@/lib/chain-waves/inBlockWatch";
import { startVoteOverlay } from "@/lib/chain-waves/voteOverlay";

const wallet = "0xaaaa";
const tx: Hex = `0x${"ab".repeat(32)}`;
const scope = "drop-1";
const queryKey = [QueryKey.DROP, { drop_id: scope }];

const indexed = (rating: number) => ({
  id: scope,
  rating: 10 + rating,
  realtime_rating: 10 + rating,
  raters_count: 2,
  context_profile_context: { rating },
});

describe("votes already final at the first answer", () => {
  let client: QueryClient;
  let stop: (() => void) | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    localStorage.clear();
    client = new QueryClient();
    client.setQueryData(queryKey, indexed(3));
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    client.clear();
    jest.restoreAllMocks();
    localStorage.clear();
    jest.useRealTimers();
  });

  it("restores a vote saved before the overlay loaded and yields to the index", async () => {
    // The sending page closes immediately. Only storage reaches the next page.
    jest.isolateModules(() => {
      const watch = jest.requireActual<
        typeof import("@/lib/chain-waves/inBlockWatch")
      >("@/lib/chain-waves/inBlockWatch");
      watch.followInBlock(
        tx,
        "VoteSet",
        Date.now() + 60_000,
        { status: "final", height: 100 },
        { scope, wallet, amount: 5 }
      );
    });

    stop = startVoteOverlay(client, "0xbbbb");
    await jest.advanceTimersByTimeAsync(10);
    expect(client.getQueryData(queryKey)).toEqual(indexed(3));
    expect(voteStageOf(scope)).toBeNull();
    stop();

    stop = startVoteOverlay(client, wallet);
    await jest.advanceTimersByTimeAsync(10);
    expect(client.getQueryData(queryKey)).toEqual(indexed(5));
    expect(voteStageOf(scope)).toEqual({ stage: "final", amount: 5 });

    const refetch = async (amount: number) => {
      await client.fetchQuery({
        queryKey,
        queryFn: async () => ({
          ...indexed(amount),
          rating_prediction: 10 + amount,
        }),
        staleTime: 0,
      });
      await jest.advanceTimersByTimeAsync(10);
    };
    await refetch(3);
    expect(client.getQueryData(queryKey)).toMatchObject(indexed(5));
    await refetch(5);
    expect(voteStageOf(scope)).toBeNull();
    await refetch(4);
    expect(client.getQueryData(queryKey)).toMatchObject(indexed(4));
  });

  it("keeps a final removal in the open tab when storage is blocked", async () => {
    const blocked = (): never => {
      throw new Error("blocked");
    };
    jest.spyOn(Storage.prototype, "getItem").mockImplementation(blocked);
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(blocked);
    stop = startVoteOverlay(client, wallet);
    await jest.advanceTimersByTimeAsync(10);
    followInBlock(
      tx,
      "VoteSet",
      Date.now() + 60_000,
      { status: "in_block", final: true, height: 100 },
      { scope, wallet, amount: 0 }
    );
    await jest.advanceTimersByTimeAsync(10);
    expect(client.getQueryData(queryKey)).toEqual({
      ...indexed(0),
      raters_count: 1,
    });
    expect(voteStageOf(scope)).toEqual({ stage: "final", amount: 0 });
    await jest.advanceTimersByTimeAsync(10 * 60 * 1000);
    expect(voteStageOf(scope)).toBeNull();
    client.setQueryData(queryKey, indexed(3));
    await jest.advanceTimersByTimeAsync(10);
    expect(client.getQueryData(queryKey)).toEqual(indexed(3));
  });
});
