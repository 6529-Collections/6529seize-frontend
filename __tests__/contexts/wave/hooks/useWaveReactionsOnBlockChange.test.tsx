import useWaveMessagesStore from "@/contexts/wave/hooks/useWaveMessagesStore";
import { useWaveReactionsOnBlockChange } from "@/contexts/wave/hooks/useWaveReactionsOnBlockChange";
import {
  applyCanonicalDropUpdate,
  ProcessIncomingDropType,
} from "@/contexts/wave/hooks/useWaveRealtimeUpdater.helpers";
import type { WaveMessages } from "@/contexts/wave/hooks/types";
import { beginDropReactionWrite } from "@/helpers/reactions/dropReactionRequestQueue";
import { publishProfileBlockChange } from "@/services/content-moderation/profile-block-changes";
import { ApiDrop } from "@/generated/models/ApiDrop";
import {
  convertApiDropToExtendedDrop,
  DropSize,
} from "@/helpers/waves/drop.helpers";
import { fetchDropsByIds } from "@/services/api/drop-api";
import { reconcileIdentityFollowingAfterBlockChange } from "@/services/content-moderation/content-moderation-query";
import { QueryClient } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { deserialize, serialize } from "node:v8";

jest.mock("@/services/api/drop-api", () => ({
  fetchDropsByIds: jest.fn(),
  isDropFromCurrentBlockVersion: jest.fn(() => true),
}));

const originalApiDrop = Object.assign(new ApiDrop(), {
  id: "drop-1",
  serial_no: 2,
  created_at: 1000,
  wave: { id: "wave-1" },
  author: { id: "author", handle: "author" },
  metadata: [],
  boosts: 0,
  parts: [{ part_id: 1, content: "Comment", media: [], attachments: [] }],
  reactions: [{ reaction: ":+1:", profiles: [], count: 2 }],
});
const original = convertApiDropToExtendedDrop(originalApiDrop);
const refreshOptions = {
  signal: expect.any(AbortSignal),
  fetchChunk: expect.any(Function),
};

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
    getData: jest.fn((_waveId: string) => wave),
    getReactionVersion: jest.fn(() => undefined),
    updateData: jest.fn(),
  };
};

describe("Wave reaction refresh after blocking or unblocking", () => {
  const originalStructuredClone = globalThis.structuredClone;

  beforeAll(() => {
    globalThis.structuredClone ??= <T,>(value: T): T =>
      deserialize(serialize(value)) as T;
  });

  afterAll(() => {
    globalThis.structuredClone = originalStructuredClone;
  });

  beforeEach(() => jest.clearAllMocks());

  it("refreshes resident drop reactions while preserving the loaded Wave history", async () => {
    const reactions = [{ reaction: ":+1:", profiles: [], count: 1 }];
    jest
      .mocked(fetchDropsByIds)
      .mockResolvedValue([{ ...originalApiDrop, reactions }]);
    const { result } = renderHook(() => {
      const store = useWaveMessagesStore();
      useWaveReactionsOnBlockChange(store);
      return store;
    });
    const lightDrop = {
      id: "older-drop",
      serial_no: 1,
      type: DropSize.LIGHT as const,
      waveId: "wave-1",
      stableKey: "older-drop",
      stableHash: "older-drop",
    };
    act(() => {
      result.current.updateData({
        key: "background-wave",
        drops: [{ ...lightDrop, waveId: "background-wave" }],
      });
      result.current.updateData({
        key: "wave-1",
        drops: [original, lightDrop],
        latestFetchedSerialNo: 2,
        hasNextPage: true,
      });
      result.current.trackActiveWave("wave-1");
    });
    expect(result.current.getCachedWaves().map(({ id }) => id)).toEqual([
      "wave-1",
      "background-wave",
    ]);

    await act(async () => {
      await reconcileIdentityFollowingAfterBlockChange(
        new QueryClient(),
        "alice"
      );
    });

    expect(fetchDropsByIds).toHaveBeenCalledWith(["drop-1"], refreshOptions);
    expect(result.current.getData("wave-1")).toMatchObject({
      hasNextPage: true,
      latestFetchedSerialNo: 2,
      drops: expect.arrayContaining([lightDrop, { ...original, reactions }]),
    });
    expect(result.current.getData("wave-1")?.drops).toHaveLength(2);
  });

  it("refreshes another Wave while a slow read is still pending", async () => {
    const store = createStore();
    const wave = store.getData("wave-1");
    const unavailableWave = { ...wave, id: "unavailable-wave" };
    store.getCachedWaves.mockReturnValue([unavailableWave, wave]);
    store.getData.mockImplementation((waveId) =>
      waveId === unavailableWave.id ? unavailableWave : wave
    );
    const reactions = [{ reaction: ":+1:", profiles: [], count: 1 }];
    let rejectSlowRead: (error: Error) => void = () => undefined;
    jest
      .mocked(fetchDropsByIds)
      .mockImplementationOnce(
        () =>
          new Promise<never>((_resolve, reject) => {
            rejectSlowRead = reject;
          })
      )
      .mockResolvedValueOnce([{ ...originalApiDrop, reactions }]);
    const logError = jest
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    try {
      renderHook(() => useWaveReactionsOnBlockChange(store));
      await act(async () => {
        await reconcileIdentityFollowingAfterBlockChange(
          new QueryClient(),
          "alice"
        );
      });
      expect(fetchDropsByIds).toHaveBeenCalledTimes(2);
      expect(store.updateData).toHaveBeenCalledWith({
        key: "wave-1",
        drops: [{ ...original, reactions }],
      });
      expect(logError).not.toHaveBeenCalled();
      await act(async () => {
        rejectSlowRead(new Error("Wave unavailable"));
      });
      expect(logError).toHaveBeenCalledTimes(1);
    } finally {
      logError.mockRestore();
    }
  });

  it("releases all three Wave read slots when another block change supersedes them", async () => {
    const store = createStore();
    const wave = store.getData("wave-1");
    store.getCachedWaves.mockReturnValue([
      wave,
      { ...wave, id: "wave-2" },
      { ...wave, id: "wave-3" },
    ]);
    const activeSignals: AbortSignal[] = [];
    const read = jest.mocked(fetchDropsByIds);
    read.mockResolvedValue([{ ...originalApiDrop, reactions: [] }]);
    for (let index = 0; index < 3; index++) {
      read.mockImplementationOnce((_dropIds, options) => {
        const signal = options?.signal;
        if (!signal) throw new Error("Wave refresh did not pass its signal");
        activeSignals.push(signal);
        return new Promise((_resolve, reject) => {
          signal.addEventListener("abort", () => reject(signal.reason), {
            once: true,
          });
        });
      });
    }
    renderHook(() => useWaveReactionsOnBlockChange(store));

    await act(async () => publishProfileBlockChange());
    expect(read).toHaveBeenCalledTimes(3);
    await act(async () => publishProfileBlockChange());

    expect(activeSignals.every((signal) => signal.aborted)).toBe(true);
    expect(read).toHaveBeenCalledTimes(6);
    expect(store.updateData).toHaveBeenCalledTimes(3);
  });

  it("refreshes other drops immediately and waits for all writes to the pending drop", async () => {
    const store = createStore();
    const wave = store.getData("wave-1");
    const otherApiDrop = { ...originalApiDrop, id: "other-drop", serial_no: 3 };
    const other = convertApiDropToExtendedDrop(otherApiDrop);
    store.getData.mockReturnValue({ ...wave, drops: [original, other] });

    const viewerReactions = [{ reaction: ":wave:", profiles: [] }];
    const read = jest.mocked(fetchDropsByIds);
    read.mockResolvedValueOnce([{ ...otherApiDrop, reactions: [] }]);
    read.mockResolvedValueOnce([
      { ...originalApiDrop, reactions: viewerReactions },
    ]);
    const finishFirstWrite = beginDropReactionWrite(original.id);
    const finishSecondWrite = beginDropReactionWrite(original.id);
    renderHook(() => useWaveReactionsOnBlockChange(store));

    try {
      await act(async () => publishProfileBlockChange());
      expect(read).toHaveBeenCalledWith([other.id], refreshOptions);
      expect(store.updateData).toHaveBeenCalledWith({
        key: wave.id,
        drops: [{ ...other, reactions: [] }],
      });
      await act(async () => finishFirstWrite());
      expect(read).toHaveBeenCalledTimes(1);
    } finally {
      await act(async () => finishSecondWrite());
    }

    expect(read).toHaveBeenLastCalledWith([original.id], refreshOptions);
    expect(store.updateData).toHaveBeenLastCalledWith({
      key: wave.id,
      drops: [{ ...original, reactions: viewerReactions }],
    });
  });

  it("refetches the affected drop when an emoji write finishes during the read", async () => {
    const store = createStore();
    const wave = store.getData("wave-1");
    const otherApiDrop = { ...originalApiDrop, id: "other-drop", serial_no: 3 };
    const other = convertApiDropToExtendedDrop(otherApiDrop);
    store.getData.mockReturnValue({ ...wave, drops: [original, other] });

    let finishRead: (drops: ApiDrop[]) => void = () => undefined;
    const viewerReactions = [{ reaction: ":wave:", profiles: [] }];
    const read = jest.mocked(fetchDropsByIds);
    read
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishRead = resolve;
          })
      )
      .mockResolvedValueOnce([
        { ...originalApiDrop, reactions: viewerReactions },
      ]);
    renderHook(() => useWaveReactionsOnBlockChange(store));

    await act(async () => publishProfileBlockChange());
    expect(read).toHaveBeenCalledWith([original.id, other.id], refreshOptions);

    const finishWrite = beginDropReactionWrite(original.id);
    const optimistic = {
      ...original,
      reactions: [...original.reactions, ...viewerReactions],
    };
    store.getData.mockReturnValue({ ...wave, drops: [optimistic, other] });
    finishWrite();

    await act(async () => {
      finishRead([
        { ...originalApiDrop, reactions: [] },
        { ...otherApiDrop, reactions: [] },
      ]);
    });

    expect(read).toHaveBeenCalledTimes(2);
    expect(read).toHaveBeenLastCalledWith([original.id], refreshOptions);
    expect(store.updateData).toHaveBeenNthCalledWith(1, {
      key: wave.id,
      drops: [{ ...other, reactions: [] }],
    });
    expect(store.updateData).toHaveBeenNthCalledWith(2, {
      key: wave.id,
      drops: [{ ...optimistic, reactions: viewerReactions }],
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

    const currentWave = store.getData("wave-1");
    store.getData.mockReturnValue({
      ...currentWave,
      drops: [{ ...original, reactions: [] }],
    });

    await act(async () => {
      finishFetch([
        {
          ...originalApiDrop,
          reactions: [{ reaction: ":+1:", profiles: [] }],
        },
      ]);
    });

    expect(store.updateData).not.toHaveBeenCalled();
  });

  it.each([false, true])(
    "applies a block refresh during an optimistic boost (rolled back: %s)",
    async (rollBackBoost) => {
      let finishFetch: (drops: ApiDrop[]) => void = () => undefined;
      jest.mocked(fetchDropsByIds).mockImplementation(
        () =>
          new Promise((resolve) => {
            finishFetch = resolve;
          })
      );
      const { result } = renderHook(() => {
        const store = useWaveMessagesStore();
        useWaveReactionsOnBlockChange(store);
        return store;
      });
      const waveId = original.wave.id;
      act(() => {
        result.current.updateData({ key: waveId, drops: [original] });
      });
      await act(async () => {
        await reconcileIdentityFollowingAfterBlockChange(
          new QueryClient(),
          "alice"
        );
      });
      expect(fetchDropsByIds).toHaveBeenCalledWith(
        [original.id],
        refreshOptions
      );

      act(() => {
        const optimistic = result.current.optimisticUpdateDrop({
          waveId,
          dropId: original.id,
          update: (drop) => {
            if (drop.type === DropSize.FULL) drop.boosts = 1;
          },
        });
        expect(optimistic).not.toBeNull();
        if (rollBackBoost) optimistic?.rollback();
      });

      await act(async () => {
        finishFetch([{ ...originalApiDrop, reactions: [] }]);
      });
      expect(result.current.getData(waveId)?.drops[0]).toMatchObject({
        boosts: rollBackBoost ? 0 : 1,
        reactions: [],
      });
    }
  );

  it("keeps a live reaction update even when its reactions match the stored list", async () => {
    let finishFetch: (drops: ApiDrop[]) => void = () => undefined;
    jest.mocked(fetchDropsByIds).mockImplementation(
      () =>
        new Promise((resolve) => {
          finishFetch = resolve;
        })
    );
    const queryClient = new QueryClient();
    const { result } = renderHook(() => {
      const store = useWaveMessagesStore();
      useWaveReactionsOnBlockChange(store);
      return store;
    });
    const waveId = original.wave.id;
    act(() => {
      result.current.updateData({ key: waveId, drops: [original] });
    });
    await act(async () => {
      await reconcileIdentityFollowingAfterBlockChange(queryClient, "alice");
    });
    expect(fetchDropsByIds).toHaveBeenCalledWith([original.id], refreshOptions);

    const existingDrop = result.current.getData(waveId)?.drops[0];
    if (existingDrop?.type !== DropSize.FULL) {
      throw new Error("Expected a full drop in the Wave store");
    }
    await act(async () => {
      await applyCanonicalDropUpdate({
        dropId: existingDrop.id,
        existingDrop,
        waveId,
        queryClient,
        updateData: result.current.updateData,
        type: ProcessIncomingDropType.DROP_REACTION_UPDATE,
        options: {
          canonicalDrop: {
            ...originalApiDrop,
            reactions: [...originalApiDrop.reactions],
          },
        },
      });
    });
    expect(result.current.getData(waveId)?.drops[0]).toBe(existingDrop);

    await act(async () => {
      finishFetch([{ ...originalApiDrop, reactions: [] }]);
    });
    expect(result.current.getData(waveId)?.drops[0]).toBe(existingDrop);
  });
});
