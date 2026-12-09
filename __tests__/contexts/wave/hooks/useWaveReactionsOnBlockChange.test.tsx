import { useWaveReactionsOnBlockChange } from "@/contexts/wave/hooks/useWaveReactionsOnBlockChange";
import type { WaveMessages } from "@/contexts/wave/hooks/types";
import type { ApiDrop } from "@/generated/models/ApiDrop";
import { DropSize, type ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import { reconcileIdentityFollowingAfterBlockChange } from "@/services/content-moderation/content-moderation-query";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";

jest.mock("@/services/api/drop-api", () => ({
  fetchDropsByIds: jest.fn(),
}));

const original = {
  id: "drop-1",
  type: DropSize.FULL,
  reactions: [{ reaction: ":+1:", profiles: [], count: 2 }],
} as ExtendedDrop;

const createStore = () => {
  const wave: WaveMessages = {
    id: "wave-1",
    drops: [original],
    isLoading: false,
    hasNextPage: true,
    isLoadingNextPage: false,
    latestFetchedSerialNo: 10,
  };
  return {
    getCachedWaves: jest.fn(() => [wave]),
    getData: jest.fn(() => wave),
    updateData: jest.fn(),
  };
};

describe("Wave reaction refresh after blocking or unblocking", () => {
  beforeEach(() => jest.clearAllMocks());

  it("refreshes resident drop reactions while preserving the loaded Wave history", async () => {
    const store = createStore();
    const reactions = [{ reaction: ":+1:", profiles: [], count: 1 }];
    jest
      .mocked(fetchDropsByIds)
      .mockResolvedValue([{ ...original, reactions }]);
    renderHook(() => useWaveReactionsOnBlockChange(store));

    await act(async () => {
      await reconcileIdentityFollowingAfterBlockChange(
        new QueryClient(),
        "alice"
      );
    });

    expect(fetchDropsByIds).toHaveBeenCalledWith(["drop-1"]);
    expect(store.updateData).toHaveBeenCalledWith({
      key: "wave-1",
      drops: [{ ...original, reactions }],
    });
  });

  it("keeps a reaction update received while the block refresh is in flight", async () => {
    const store = createStore();
    let finishFetch: (drops: ApiDrop[]) => void = () => undefined;
    jest.mocked(fetchDropsByIds).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishFetch = resolve;
        })
    );
    renderHook(() => useWaveReactionsOnBlockChange(store));

    await act(async () => {
      await reconcileIdentityFollowingAfterBlockChange(
        new QueryClient(),
        "alice"
      );
    });

    const currentWave = store.getData();
    store.getData.mockReturnValue({
      ...currentWave,
      drops: [{ ...original, reactions: [] }],
    });

    await act(async () => {
      finishFetch([
        {
          ...original,
          reactions: [{ reaction: ":+1:", profiles: [], count: 1 }],
        },
      ]);
    });

    expect(store.updateData).not.toHaveBeenCalled();
  });
});
