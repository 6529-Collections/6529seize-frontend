import { renderHook, act } from "@testing-library/react";
import { useLatestEditableChatDropTarget } from "@/components/waves/hooks/useLatestEditableChatDropTarget";
import { ApiDropType } from "@/generated/models/ApiDropType";
import type { ExtendedDrop } from "@/helpers/waves/drop.helpers";
import { DropSize } from "@/helpers/waves/drop.helpers";
import type { WaveMessages } from "@/contexts/wave/hooks/types";
import type { Listener } from "@/contexts/wave/hooks/useWaveMessagesStore";

const mockUseMyStream = jest.fn();
let mockWaveMessagesById: Record<string, WaveMessages | undefined> = {};
let mockListenersByWaveId: Record<string, Set<Listener>> = {};
let mockWaveMessagesStore: {
  readonly getData: jest.Mock<WaveMessages | undefined, [string]>;
  readonly subscribe: jest.Mock<void, [string, Listener]>;
  readonly unsubscribe: jest.Mock<void, [string, Listener]>;
};

let mockWritesPaused = false;
jest.mock("@/hooks/useWavesMovePhase", () => ({
  useWavesWritesPaused: () => mockWritesPaused,
}));

jest.mock("@/contexts/wave/MyStreamContext", () => ({
  useMyStreamActions: () => mockUseMyStream(),
}));

const connectedProfile = {
  id: "profile-1",
  handle: "alice",
};

const createdAt = Date.UTC(2026, 10, 5);
const editWindowMs = 300_000;

const createDrop = (overrides: Partial<ExtendedDrop> = {}): ExtendedDrop =>
  ({
    id: "drop-1",
    serial_no: 1,
    type: DropSize.FULL,
    stableKey: "drop-1",
    stableHash: "drop-1",
    drop_type: ApiDropType.Chat,
    wave: { id: "wave-1" },
    author: { id: "profile-1", handle: "alice" },
    created_at: createdAt,
    rank: null,
    winning_context: undefined,
    title: null,
    parts: [],
    metadata: [],
    ...overrides,
  }) as ExtendedDrop;

const createWaveMessages = (
  drops: readonly ExtendedDrop[],
  waveId = "wave-1"
): WaveMessages => ({
  id: waveId,
  isLoading: false,
  isLoadingNextPage: false,
  hasNextPage: false,
  drops: [...drops],
  latestFetchedSerialNo:
    drops.length > 0 ? Math.max(...drops.map((drop) => drop.serial_no)) : null,
});

const emitWaveMessages = (waveMessages: WaveMessages) => {
  mockWaveMessagesById[waveMessages.id] = waveMessages;
  mockListenersByWaveId[waveMessages.id]?.forEach((listener) => {
    listener(waveMessages);
  });
};

describe("useLatestEditableChatDropTarget", () => {
  beforeEach(() => {
    mockWaveMessagesById = {};
    mockListenersByWaveId = {};
    mockWaveMessagesStore = {
      getData: jest.fn((waveId: string) => mockWaveMessagesById[waveId]),
      subscribe: jest.fn((waveId: string, listener: Listener) => {
        const listeners = mockListenersByWaveId[waveId] ?? new Set<Listener>();
        listeners.add(listener);
        mockListenersByWaveId[waveId] = listeners;
        listener(mockWaveMessagesById[waveId]);
      }),
      unsubscribe: jest.fn((waveId: string, listener: Listener) => {
        mockListenersByWaveId[waveId]?.delete(listener);
      }),
    };
    mockUseMyStream.mockReturnValue({
      waveMessagesStore: mockWaveMessagesStore,
    });
  });

  it("leaves a latest post with a poll alone while its wave moves", () => {
    mockWritesPaused = true;
    try {
      mockWaveMessagesById["wave-1"] = createWaveMessages([
        createDrop({ id: "older-own", serial_no: 10 }),
        createDrop({
          id: "poll-own",
          serial_no: 12,
          poll: {} as NonNullable<ExtendedDrop["poll"]>,
        }),
      ]);
      const { result } = renderHook(() =>
        useLatestEditableChatDropTarget({
          waveId: "wave-1",
          connectedProfile,
          isProxyMode: false,
        })
      );
      expect(result.current).toBeNull();
    } finally {
      mockWritesPaused = false;
    }
  });

  it("leaves a latest entry the API still types as chat alone while its wave moves", () => {
    mockWritesPaused = true;
    try {
      mockWaveMessagesById["wave-1"] = createWaveMessages([
        createDrop({ id: "older-own", serial_no: 10 }),
        createDrop({
          id: "entry-own",
          serial_no: 12,
          competition_entry: { competition_id: "c1", entry_id: "e1" },
        }),
      ]);
      const { result } = renderHook(() =>
        useLatestEditableChatDropTarget({
          waveId: "wave-1",
          connectedProfile,
          isProxyMode: false,
        })
      );
      expect(result.current).toBeNull();
    } finally {
      mockWritesPaused = false;
    }
  });

  it("keeps the arrow edit of that drop where nothing is paused, as in a wave that stays", () => {
    mockWaveMessagesById["wave-1"] = createWaveMessages([
      createDrop({
        id: "entry-own",
        serial_no: 12,
        competition_entry: { competition_id: "c1", entry_id: "e1" },
      }),
    ]);

    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );

    expect(result.current).toEqual({
      id: "entry-own",
      serialNo: 12,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: true,
    });
  });

  it("says when the latest own post has a poll", () => {
    mockWaveMessagesById["wave-1"] = createWaveMessages([
      createDrop({ id: "older-own", serial_no: 10 }),
      createDrop({
        id: "poll-own",
        serial_no: 12,
        poll: {} as NonNullable<ExtendedDrop["poll"]>,
      }),
    ]);

    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );

    expect(result.current).toEqual({
      id: "poll-own",
      serialNo: 12,
      editUntil: createdAt + editWindowMs,
      hasPoll: true,
      isEntry: false,
    });
  });

  it("returns the latest own chat drop target from current store data", () => {
    mockWaveMessagesById["wave-1"] = createWaveMessages([
      createDrop({ id: "older-own", serial_no: 10 }),
      createDrop({ id: "newer-own", serial_no: 12 }),
    ]);

    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );

    expect(result.current).toEqual({
      id: "newer-own",
      serialNo: 12,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: false,
    });
  });

  it("refreshes the deadline after an edit to the same post", () => {
    const ownDrop = createDrop();
    mockWaveMessagesById["wave-1"] = createWaveMessages([ownDrop]);
    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );
    const updatedAt = createdAt + 60_000;

    act(() => {
      emitWaveMessages(
        createWaveMessages([{ ...ownDrop, updated_at: updatedAt }])
      );
    });

    expect(result.current?.editUntil).toBe(updatedAt + editWindowMs);
  });

  it("does not rerender when another user posts a newer drop", () => {
    const renderSpy = jest.fn();
    const ownDrop = createDrop({ id: "own-drop", serial_no: 10 });
    mockWaveMessagesById["wave-1"] = createWaveMessages([ownDrop]);

    const { result } = renderHook(() => {
      renderSpy();
      return useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      });
    });
    const renderCountAfterMount = renderSpy.mock.calls.length;

    act(() => {
      emitWaveMessages(
        createWaveMessages([
          ownDrop,
          createDrop({
            id: "other-user-drop",
            serial_no: 20,
            author: {
              id: "profile-2",
              handle: "bob",
            } as ExtendedDrop["author"],
          }),
        ])
      );
    });

    expect(result.current).toEqual({
      id: "own-drop",
      serialNo: 10,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: false,
    });
    expect(renderSpy).toHaveBeenCalledTimes(renderCountAfterMount);
  });

  it("updates when the connected user posts a newer saved chat drop", () => {
    const olderOwnDrop = createDrop({ id: "older-own", serial_no: 10 });
    mockWaveMessagesById["wave-1"] = createWaveMessages([olderOwnDrop]);

    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );

    act(() => {
      emitWaveMessages(
        createWaveMessages([
          olderOwnDrop,
          createDrop({ id: "newer-own", serial_no: 20 }),
        ])
      );
    });

    expect(result.current).toEqual({
      id: "newer-own",
      serialNo: 20,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: false,
    });
  });

  it("moves to the previous own chat drop when the latest target is removed", () => {
    const olderOwnDrop = createDrop({ id: "older-own", serial_no: 10 });
    const latestOwnDrop = createDrop({ id: "latest-own", serial_no: 20 });
    mockWaveMessagesById["wave-1"] = createWaveMessages([
      olderOwnDrop,
      latestOwnDrop,
    ]);

    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );

    expect(result.current).toEqual({
      id: "latest-own",
      serialNo: 20,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: false,
    });

    act(() => {
      emitWaveMessages(createWaveMessages([olderOwnDrop]));
    });

    expect(result.current).toEqual({
      id: "older-own",
      serialNo: 10,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: false,
    });
  });

  it("returns null when the removed target was the only own chat drop", () => {
    const latestOwnDrop = createDrop({ id: "latest-own", serial_no: 20 });
    mockWaveMessagesById["wave-1"] = createWaveMessages([latestOwnDrop]);

    const { result } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );

    expect(result.current).toEqual({
      id: "latest-own",
      serialNo: 20,
      editUntil: createdAt + editWindowMs,
      hasPoll: false,
      isEntry: false,
    });

    act(() => {
      emitWaveMessages(createWaveMessages([]));
    });

    expect(result.current).toBeNull();
  });

  it("returns null in proxy mode or without a connected profile", () => {
    mockWaveMessagesById["wave-1"] = createWaveMessages([
      createDrop({ id: "own-drop", serial_no: 10 }),
    ]);

    const { result, rerender } = renderHook(
      ({
        isProxyMode,
        profile,
      }: {
        readonly isProxyMode: boolean;
        readonly profile: typeof connectedProfile | null;
      }) =>
        useLatestEditableChatDropTarget({
          waveId: "wave-1",
          connectedProfile: profile,
          isProxyMode,
        }),
      {
        initialProps: {
          isProxyMode: true,
          profile: connectedProfile,
        },
      }
    );

    expect(result.current).toBeNull();

    rerender({ isProxyMode: false, profile: null });

    expect(result.current).toBeNull();
  });

  it("unsubscribes on cleanup", () => {
    mockWaveMessagesById["wave-1"] = createWaveMessages([
      createDrop({ id: "own-drop", serial_no: 10 }),
    ]);

    const { unmount } = renderHook(() =>
      useLatestEditableChatDropTarget({
        waveId: "wave-1",
        connectedProfile,
        isProxyMode: false,
      })
    );
    const listener = mockWaveMessagesStore.subscribe.mock.calls[0]?.[1];

    unmount();

    expect(listener).toBeDefined();
    expect(mockWaveMessagesStore.unsubscribe).toHaveBeenCalledWith(
      "wave-1",
      listener
    );
    expect(mockListenersByWaveId["wave-1"]?.size ?? 0).toBe(0);
  });
});
