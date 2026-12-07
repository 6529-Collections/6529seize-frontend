import { act, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  DmUnreadStateProvider,
  useDmUnreadConversation,
  useOptionalDmUnreadActions,
  useDmUnreadSummary,
} from "@/services/dm-unread/DmUnreadStateProvider";
import {
  WebSocketContext,
  type WebSocketContextValue,
} from "@/services/websocket/WebSocketContext";
import { WebSocketStatus } from "@/services/websocket/WebSocketTypes";
import { fakeJwt } from "../../helpers/fakeJwt";
import { mockRandomUnit } from "../../helpers/mockRandomUnit";

const commonApiFetchMock = jest.fn();
let connectedProfileId = "profile-1";
let jwt = "jwt-profile-1";
let isConnected = false;
let isCapacitor = false;
let isActive = true;
const websocketHandlers = new Map<string, (value: unknown) => void>();
let capturedDmUnreadActions: ReturnType<typeof useOptionalDmUnreadActions> =
  null;

jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({
    activeProfileProxy: null,
    connectedProfile: connectedProfileId ? { id: connectedProfileId } : null,
    isAuthenticated: true,
  }),
}));

let mockLegacyDmsClosed = false;
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => mockLegacyDmsClosed,
}));
let mockE2eeEnabled = true;
jest.mock("@/config/e2eeEnv", () => ({
  ...jest.requireActual("@/config/e2eeEnv"),
  isE2eeEnabled: () => mockE2eeEnabled,
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isActive, isCapacitor }),
}));

jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: (...args: unknown[]) => commonApiFetchMock(...args),
}));

jest.mock("@/services/auth/auth-token-fingerprint", () => ({
  getAuthTokenFingerprint: (value: string | null) => value,
}));

jest.mock("@/services/auth/auth.utils", () => ({
  AUTH_TOKEN_CHANGED_EVENT: "auth-token-changed",
  PROFILE_SWITCHED_EVENT: "profile-switched",
  WALLET_ACCOUNTS_UPDATED_EVENT: "wallet-accounts-updated",
  getAuthJwt: () => jwt,
  isAuthJwtUsable: (value: string | null) => Boolean(value),
}));

jest.mock("@/services/websocket/useWebSocketMessage", () => ({
  useWebSocketMessage: (type: string, handler: (value: unknown) => void) => {
    websocketHandlers.set(type, handler);
    return { isConnected };
  },
}));

const state = ({
  profileId = "profile-1",
  waveId = "wave-1",
  unreadCount = 1,
  version = 1,
  latestDropSerialNo = 10,
  firstUnreadDropSerialNo = unreadCount > 0 ? latestDropSerialNo : null,
  latestReadSerialNo = unreadCount > 0
    ? latestDropSerialNo - 1
    : latestDropSerialNo,
}: {
  profileId?: string;
  waveId?: string;
  unreadCount?: number;
  version?: number;
  latestDropSerialNo?: number;
  firstUnreadDropSerialNo?: number | null;
  latestReadSerialNo?: number;
} = {}) => ({
  profile_id: profileId,
  wave_id: waveId,
  unread_count: unreadCount,
  first_unread_drop_serial_no: firstUnreadDropSerialNo,
  latest_drop_serial_no: latestDropSerialNo,
  latest_read_serial_no: latestReadSerialNo,
  version,
});

const snapshot = (
  profileId: string,
  conversations = [state({ profileId })]
) => ({
  profile_id: profileId,
  count: conversations.reduce(
    (total, conversation) => total + conversation.unread_count,
    0
  ),
  conversations,
});

// Full socket frames carry the wave's direct-message flag.
const dropUpdate = ({
  authorId = "profile-2",
  serialNo = 11,
  waveId = "wave-1",
  isDirectMessage = true,
}: {
  authorId?: string;
  serialNo?: number;
  waveId?: string;
  isDirectMessage?: boolean;
} = {}) => ({
  author: { id: authorId },
  serial_no: serialNo,
  wave: { id: waveId, is_direct_message: isDirectMessage },
});

const dropUpdateRef = ({
  authorId = "profile-2",
  serialNo = 11,
  waveId = "wave-1",
}: {
  authorId?: string;
  serialNo?: number;
  waveId?: string;
} = {}) => ({
  author_id: authorId,
  serial_no: serialNo,
  update_type: "DROP_UPDATE",
  wave_id: waveId,
});

function Capture() {
  const summary = useDmUnreadSummary();
  const conversation = useDmUnreadConversation("wave-1");
  return (
    <div>
      <span data-testid="messages">{summary.totalUnreadMessages}</span>
      <span data-testid="conversations">{summary.unreadConversationCount}</span>
      <span data-testid="wave">{conversation?.unread_count ?? 0}</span>
    </div>
  );
}

function CaptureActions() {
  capturedDmUnreadActions = useOptionalDmUnreadActions();
  return null;
}

describe("DmUnreadStateProvider", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockLegacyDmsClosed = false;
    mockE2eeEnabled = true;
    connectedProfileId = "profile-1";
    jwt = "jwt-profile-1";
    isConnected = false;
    isCapacitor = false;
    isActive = true;
    websocketHandlers.clear();
    capturedDmUnreadActions = null;
    commonApiFetchMock.mockResolvedValue(snapshot("profile-1"));
  });

  it("loads one initial snapshot and applies recipient-scoped websocket state", async () => {
    render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("messages")).toHaveTextContent("1")
    );
    expect(commonApiFetchMock).toHaveBeenCalledWith({
      endpoint: "dm-drops/unread/snapshot",
      headers: { Authorization: "Bearer jwt-profile-1" },
      errorMode: "structured",
    });

    act(() => {
      websocketHandlers.get("DM_UNREAD_STATE_CHANGED")?.(
        state({ profileId: "profile-1", unreadCount: 3, version: 2 })
      );
    });

    expect(screen.getByTestId("messages")).toHaveTextContent("3");
    expect(screen.getByTestId("conversations")).toHaveTextContent("1");
    expect(screen.getByTestId("wave")).toHaveTextContent("3");
    expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
  });

  it("requests no unencrypted unread state once unencrypted DMs are closed", async () => {
    mockLegacyDmsClosed = true;
    render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    act(() => {
      websocketHandlers.get("DM_UNREAD_STATE_CHANGED")?.(
        state({ profileId: "profile-1", unreadCount: 3, version: 2 })
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(commonApiFetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("messages")).toHaveTextContent("0");
  });

  it("requests no unread state in a build with encrypted DMs off", async () => {
    mockE2eeEnabled = false;
    render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    act(() => {
      websocketHandlers.get("DM_UNREAD_STATE_CHANGED")?.(
        state({ profileId: "profile-1", unreadCount: 3, version: 2 })
      );
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(commonApiFetchMock).not.toHaveBeenCalled();
    expect(screen.getByTestId("messages")).toHaveTextContent("0");
  });

  it("recovers a missed unread event after an incoming DM drop update", async () => {
    jest.useFakeTimers();
    commonApiFetchMock
      .mockResolvedValueOnce(
        snapshot("profile-1", [state({ unreadCount: 0, version: 1 })])
      )
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({ unreadCount: 1, version: 2, latestDropSerialNo: 11 }),
        ])
      );

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      act(() => {
        websocketHandlers.get("DROP_UPDATE")?.(dropUpdate());
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_499);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(1);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("recovers an incoming DM when the conversation is absent from the snapshot", async () => {
    jest.useFakeTimers();
    commonApiFetchMock
      .mockResolvedValueOnce(snapshot("profile-1", []))
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({ unreadCount: 1, version: 1, latestDropSerialNo: 11 }),
        ])
      );

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      act(() => {
        websocketHandlers.get("DROP_UPDATE")?.(dropUpdate());
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_500);
      });

      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("does not satisfy drop recovery with a snapshot started before the drop", async () => {
    jest.useFakeTimers();
    let resolvePreDropSnapshot!: (value: unknown) => void;
    commonApiFetchMock
      .mockResolvedValueOnce(
        snapshot("profile-1", [state({ unreadCount: 0, version: 1 })])
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolvePreDropSnapshot = resolve;
          })
      )
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({ unreadCount: 1, version: 2, latestDropSerialNo: 11 }),
        ])
      );

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      // A focus resyncs once the last snapshot is a minute old.
      await act(async () => {
        await jest.advanceTimersByTimeAsync(60_000);
      });
      act(() => window.dispatchEvent(new Event("focus")));
      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);

      act(() => {
        websocketHandlers.get("DROP_UPDATE")?.(dropUpdate());
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_500);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);

      await act(async () => {
        resolvePreDropSnapshot(
          snapshot("profile-1", [state({ unreadCount: 0, version: 1 })])
        );
      });

      expect(commonApiFetchMock).toHaveBeenCalledTimes(3);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("recovers a missed unread event after a compact DM drop reference", async () => {
    jest.useFakeTimers();
    commonApiFetchMock
      .mockResolvedValueOnce(
        snapshot("profile-1", [state({ unreadCount: 0, version: 1 })])
      )
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({ unreadCount: 1, version: 2, latestDropSerialNo: 11 }),
        ])
      );

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      act(() => {
        websocketHandlers.get("DROP_UPDATE_REF")?.(dropUpdateRef());
      });
      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_500);
      });

      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("does not fetch when canonical unread state catches up in the grace period", async () => {
    jest.useFakeTimers();
    commonApiFetchMock.mockResolvedValueOnce(
      snapshot("profile-1", [state({ unreadCount: 0, version: 1 })])
    );

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      act(() => {
        websocketHandlers.get("DROP_UPDATE")?.(dropUpdate());
        websocketHandlers.get("DM_UNREAD_STATE_CHANGED")?.(
          state({ unreadCount: 1, version: 2, latestDropSerialNo: 11 })
        );
      });

      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_500);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("recovers when an optimistic read still suppresses the incoming DM", async () => {
    jest.useFakeTimers();
    commonApiFetchMock
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({
            unreadCount: 1,
            firstUnreadDropSerialNo: 10,
            latestDropSerialNo: 10,
            latestReadSerialNo: 9,
            version: 1,
          }),
        ])
      )
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({
            unreadCount: 1,
            firstUnreadDropSerialNo: 11,
            latestDropSerialNo: 11,
            latestReadSerialNo: 10,
            version: 3,
          }),
        ])
      );

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
        <CaptureActions />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      act(() => {
        capturedDmUnreadActions?.beginRead("wave-1", 10);
      });
      expect(screen.getByTestId("messages")).toHaveTextContent("0");

      act(() => {
        websocketHandlers.get("DROP_UPDATE")?.(dropUpdate());
        websocketHandlers.get("DM_UNREAD_STATE_CHANGED")?.(
          state({
            unreadCount: 1,
            firstUnreadDropSerialNo: 10,
            latestDropSerialNo: 11,
            latestReadSerialNo: 9,
            version: 2,
          })
        );
      });
      expect(screen.getByTestId("messages")).toHaveTextContent("0");

      await act(async () => {
        await jest.advanceTimersByTimeAsync(1_500);
      });

      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("retries a transient snapshot failure through the jittered recovery policy", async () => {
    jest.useFakeTimers();
    const error = new Error("snapshot failed");
    const consoleError = jest.spyOn(console, "error").mockImplementation();
    commonApiFetchMock
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce(snapshot("profile-1"));

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("messages")).toHaveTextContent("0");

      await act(async () => {
        await jest.advanceTimersByTimeAsync(3_999);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_001);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");
      expect(consoleError).not.toHaveBeenCalled();
    } finally {
      rendered.unmount();
      consoleError.mockRestore();
      jest.useRealTimers();
    }
  });

  it("stops retrying terminal snapshot failures for the current activation", async () => {
    jest.useFakeTimers();
    const consoleError = jest.spyOn(console, "error").mockImplementation();
    commonApiFetchMock.mockRejectedValue({ status: 403 });

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      expect(consoleError).toHaveBeenCalledTimes(1);

      await act(async () => {
        window.dispatchEvent(new Event("focus"));
        window.dispatchEvent(new Event("online"));
        await jest.advanceTimersByTimeAsync(10 * 60 * 1_000);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
    } finally {
      rendered.unmount();
      consoleError.mockRestore();
      jest.useRealTimers();
    }
  });

  it("periodically reconciles state after a missed server event", async () => {
    jest.useFakeTimers();
    commonApiFetchMock
      .mockResolvedValueOnce(snapshot("profile-1"))
      .mockResolvedValueOnce(snapshot("profile-1", []));

    const rendered = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    try {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      expect(screen.getByTestId("messages")).toHaveTextContent("1");

      await act(async () => {
        await jest.advanceTimersByTimeAsync(5 * 60 * 1_000);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(screen.getByTestId("messages")).toHaveTextContent("0");
    } finally {
      rendered.unmount();
      jest.useRealTimers();
    }
  });

  it("coalesces reconnect and browser recovery events", async () => {
    const nowSpy = jest.spyOn(Date, "now").mockReturnValue(10_000);
    const { rerender } = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(1));

    isConnected = true;
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(2));

    act(() => {
      window.dispatchEvent(new Event("focus"));
      window.dispatchEvent(new Event("online"));
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(commonApiFetchMock).toHaveBeenCalledTimes(2);

    // Switching windows soon after a snapshot does not resync.
    nowSpy.mockReturnValue(11_501);
    act(() => window.dispatchEvent(new Event("focus")));
    expect(commonApiFetchMock).toHaveBeenCalledTimes(2);

    nowSpy.mockReturnValue(70_001);
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(3));
    nowSpy.mockRestore();
  });

  describe("focus and visibility resync", () => {
    const advance = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };
    let visibility: DocumentVisibilityState = "visible";
    const setVisibility = (next: DocumentVisibilityState) => {
      visibility = next;
      act(() => {
        document.dispatchEvent(new Event("visibilitychange"));
      });
    };
    const snapshotRequests = () =>
      commonApiFetchMock.mock.calls.filter(
        ([request]) => request?.endpoint === "dm-drops/unread/snapshot"
      ).length;

    beforeEach(() => {
      jest.useFakeTimers();
      visibility = "visible";
      Object.defineProperty(document, "visibilityState", {
        configurable: true,
        get: () => visibility,
      });
    });

    afterEach(() => {
      Reflect.deleteProperty(document, "visibilityState");
      jest.useRealTimers();
    });

    const renderLoaded = async () => {
      const rendered = render(
        <DmUnreadStateProvider>
          <Capture />
        </DmUnreadStateProvider>
      );
      await advance(0);
      expect(snapshotRequests()).toBe(1);
      return rendered;
    };

    it("ignores window focus within a minute of the last snapshot", async () => {
      const rendered = await renderLoaded();
      for (let index = 0; index < 10; index++) {
        act(() => window.dispatchEvent(new Event("focus")));
        await advance(5_000);
      }
      expect(snapshotRequests()).toBe(1);
      rendered.unmount();
    });

    it("resyncs on focus once the last snapshot is a minute old", async () => {
      const rendered = await renderLoaded();
      await advance(60_000);
      act(() => window.dispatchEvent(new Event("focus")));
      await advance(0);
      expect(snapshotRequests()).toBe(2);
      rendered.unmount();
    });

    it("resyncs on return after the tab was hidden 30 seconds", async () => {
      const rendered = await renderLoaded();
      setVisibility("hidden");
      await advance(29_000);
      setVisibility("visible");
      await advance(0);
      expect(snapshotRequests()).toBe(1);

      setVisibility("hidden");
      await advance(30_000);
      setVisibility("visible");
      await advance(0);
      expect(snapshotRequests()).toBe(2);
      rendered.unmount();
    });
  });

  describe("reconnect resync stagger", () => {
    // A fresh element per call so rerender() re-reads the mocked socket state.
    const providerUi = () => (
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    // Mounts, connects for the first time (immediate resync), then drops the
    // socket past the recovery cooldown so the next connect is a reconnect.
    const mountAfterFirstConnect = async () => {
      const rendered = render(providerUi());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      isConnected = true;
      rendered.rerender(providerUi());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(0);
      });
      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);

      isConnected = false;
      rendered.rerender(providerUi());
      await act(async () => {
        await jest.advanceTimersByTimeAsync(2_000);
      });
      return rendered;
    };

    let randomUnitSpy: jest.SpyInstance;

    beforeEach(() => {
      jest.useFakeTimers();
      randomUnitSpy = mockRandomUnit(0.5);
    });

    afterEach(() => {
      randomUnitSpy.mockRestore();
      jest.useRealTimers();
    });

    it("delays the snapshot that follows a reconnect by a random 0-3s", async () => {
      const rendered = await mountAfterFirstConnect();
      try {
        isConnected = true;
        rendered.rerender(providerUi());
        await act(async () => {
          await jest.advanceTimersByTimeAsync(1_499);
        });
        expect(commonApiFetchMock).toHaveBeenCalledTimes(2);

        await act(async () => {
          await jest.advanceTimersByTimeAsync(1);
        });
        expect(commonApiFetchMock).toHaveBeenCalledTimes(3);
      } finally {
        rendered.unmount();
      }
    });

    it("cancels the pending reconnect snapshot when the socket drops again", async () => {
      const rendered = await mountAfterFirstConnect();
      try {
        isConnected = true;
        rendered.rerender(providerUi());
        isConnected = false;
        rendered.rerender(providerUi());
        await act(async () => {
          await jest.advanceTimersByTimeAsync(3_000);
        });

        expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      } finally {
        rendered.unmount();
      }
    });

    it("takes a staggered snapshot when the server sends a resync marker", async () => {
      const rendered = await mountAfterFirstConnect();
      try {
        isConnected = true;
        rendered.rerender(providerUi());
        await act(async () => {
          await jest.advanceTimersByTimeAsync(3_000);
        });
        expect(commonApiFetchMock).toHaveBeenCalledTimes(3);
        // Past the recovery cooldown, as after a real delivery failure.
        await act(async () => {
          await jest.advanceTimersByTimeAsync(2_000);
        });

        act(() => {
          websocketHandlers.get("RESYNC_REQUIRED")?.({});
        });
        await act(async () => {
          await jest.advanceTimersByTimeAsync(1_499);
        });
        expect(commonApiFetchMock).toHaveBeenCalledTimes(3);
        await act(async () => {
          await jest.advanceTimersByTimeAsync(1);
        });
        expect(commonApiFetchMock).toHaveBeenCalledTimes(4);
      } finally {
        rendered.unmount();
      }
    });

    it("cancels the pending reconnect snapshot on unmount", async () => {
      const rendered = await mountAfterFirstConnect();
      isConnected = true;
      rendered.rerender(providerUi());
      rendered.unmount();
      await act(async () => {
        await jest.advanceTimersByTimeAsync(3_000);
      });

      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
    });
  });

  describe("first snapshot and the socket", () => {
    let socketStatus: WebSocketStatus | undefined;
    // A fresh element per call so rerender() re-reads the socket state.
    const providerUi = () => (
      <WebSocketContext.Provider
        value={{ status: socketStatus } as unknown as WebSocketContextValue}
      >
        <DmUnreadStateProvider>
          <Capture />
        </DmUnreadStateProvider>
      </WebSocketContext.Provider>
    );
    const flush = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };

    beforeEach(() => {
      jest.useFakeTimers();
      socketStatus = WebSocketStatus.CONNECTING;
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it.each([WebSocketStatus.CONNECTING, WebSocketStatus.AUTHENTICATING])(
      "waits while the socket is %s and takes one snapshot when it connects",
      async (status) => {
        socketStatus = status;
        const rendered = render(providerUi());
        await flush(1_000);
        expect(commonApiFetchMock).not.toHaveBeenCalled();

        socketStatus = WebSocketStatus.CONNECTED;
        isConnected = true;
        rendered.rerender(providerUi());
        await flush(5_000);

        expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
        rendered.unmount();
      }
    );

    it("retries with the rotated token when the old one is rejected mid-request", async () => {
      socketStatus = undefined;
      jwt = fakeJwt({ id: "first", sub: "0xprofile1" });
      const rotated = fakeJwt({ id: "rotated", sub: "0xprofile1" });
      commonApiFetchMock.mockImplementationOnce(async () => {
        jwt = rotated;
        throw Object.assign(new Error("Unauthorized"), { status: 401 });
      });
      const rendered = render(providerUi());
      await flush(0);
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      await flush(10_000);

      expect(commonApiFetchMock).toHaveBeenCalledTimes(2);
      expect(commonApiFetchMock).toHaveBeenLastCalledWith(
        expect.objectContaining({
          headers: { Authorization: `Bearer ${rotated}` },
        })
      );
      rendered.unmount();
    });

    it("takes the snapshot after 3 s when the socket does not connect", async () => {
      const rendered = render(providerUi());
      await flush(2_999);
      expect(commonApiFetchMock).not.toHaveBeenCalled();

      await flush(1);
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      rendered.unmount();
    });

    it("takes the snapshot at once without a connecting socket", async () => {
      socketStatus = WebSocketStatus.DISCONNECTED;
      const rendered = render(providerUi());
      await flush(0);

      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      rendered.unmount();
    });

    it("keeps the snapshot loop through a same-identity token rotation", async () => {
      socketStatus = undefined;
      jwt = fakeJwt({ id: "first", sub: "0xprofile1" });
      const rendered = render(providerUi());
      await flush(0);
      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);

      jwt = fakeJwt({ id: "rotated", sub: "0xprofile1" });
      act(() => {
        window.dispatchEvent(new Event("auth-token-changed"));
      });
      rendered.rerender(providerUi());
      await flush(10_000);

      expect(commonApiFetchMock).toHaveBeenCalledTimes(1);
      rendered.unmount();
    });
  });

  it("does not let a stale profile snapshot bleed into the switched profile", async () => {
    let resolveProfileOne!: (value: unknown) => void;
    let resolveReturnedProfileOne!: (value: unknown) => void;
    commonApiFetchMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveProfileOne = resolve;
          })
      )
      .mockResolvedValueOnce(
        snapshot("profile-2", [
          state({ profileId: "profile-2", unreadCount: 4, version: 1 }),
        ])
      )
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveReturnedProfileOne = resolve;
          })
      );
    const { rerender } = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    connectedProfileId = "profile-2";
    jwt = "jwt-profile-2";
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() =>
      expect(screen.getByTestId("messages")).toHaveTextContent("4")
    );

    await act(async () => {
      resolveProfileOne(
        snapshot("profile-1", [
          state({ profileId: "profile-1", unreadCount: 99, version: 99 }),
        ])
      );
    });

    expect(screen.getByTestId("messages")).toHaveTextContent("4");
    expect(screen.getByTestId("wave")).toHaveTextContent("4");

    connectedProfileId = "profile-1";
    jwt = "jwt-profile-1";
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    expect(screen.getByTestId("messages")).toHaveTextContent("0");
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(3));

    await act(async () => {
      resolveReturnedProfileOne(snapshot("profile-1"));
    });
  });

  it("does not reuse an old in-flight snapshot after A to B to A", async () => {
    let resolveOldProfileOne!: (value: unknown) => void;
    commonApiFetchMock
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOldProfileOne = resolve;
          })
      )
      .mockResolvedValueOnce(snapshot("profile-2"))
      .mockResolvedValueOnce(
        snapshot("profile-1", [
          state({ profileId: "profile-1", unreadCount: 7, version: 2 }),
        ])
      );
    const { rerender } = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    connectedProfileId = "profile-2";
    jwt = "jwt-profile-2";
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(2));

    connectedProfileId = "profile-1";
    jwt = "jwt-profile-1";
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    await waitFor(() =>
      expect(screen.getByTestId("messages")).toHaveTextContent("7")
    );
    expect(commonApiFetchMock).toHaveBeenCalledTimes(3);

    await act(async () => {
      resolveOldProfileOne(
        snapshot("profile-1", [
          state({ profileId: "profile-1", unreadCount: 99, version: 99 }),
        ])
      );
    });
    expect(screen.getByTestId("messages")).toHaveTextContent("7");
  });

  it("rejects an HTTP callback captured before A to B to A", async () => {
    const { rerender } = render(
      <DmUnreadStateProvider>
        <Capture />
        <CaptureActions />
      </DmUnreadStateProvider>
    );
    await waitFor(() => expect(capturedDmUnreadActions).not.toBeNull());
    const oldProfileOneActions = capturedDmUnreadActions;

    connectedProfileId = "profile-2";
    jwt = "jwt-profile-2";
    commonApiFetchMock.mockResolvedValueOnce(snapshot("profile-2"));
    rerender(
      <DmUnreadStateProvider>
        <Capture />
        <CaptureActions />
      </DmUnreadStateProvider>
    );
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(2));

    connectedProfileId = "profile-1";
    jwt = "jwt-profile-1";
    commonApiFetchMock.mockResolvedValueOnce(snapshot("profile-1"));
    rerender(
      <DmUnreadStateProvider>
        <Capture />
        <CaptureActions />
      </DmUnreadStateProvider>
    );
    await waitFor(() =>
      expect(screen.getByTestId("messages")).toHaveTextContent("1")
    );

    act(() => {
      oldProfileOneActions?.applyServerState(
        state({ profileId: "profile-1", unreadCount: 99, version: 99 })
      );
    });
    expect(screen.getByTestId("messages")).toHaveTextContent("1");
  });

  it("ignores websocket state for an inactive profile", async () => {
    const { rerender } = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() =>
      expect(screen.getByTestId("messages")).toHaveTextContent("1")
    );

    commonApiFetchMock
      .mockResolvedValueOnce(
        snapshot("profile-2", [
          state({ profileId: "profile-2", unreadCount: 4, version: 1 }),
        ])
      )
      .mockImplementationOnce(() => new Promise(() => undefined));
    connectedProfileId = "profile-2";
    jwt = "jwt-profile-2";
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() =>
      expect(screen.getByTestId("messages")).toHaveTextContent("4")
    );

    act(() => {
      websocketHandlers.get("DM_UNREAD_STATE_CHANGED")?.(
        state({ profileId: "profile-1", unreadCount: 99, version: 99 })
      );
    });

    connectedProfileId = "profile-1";
    jwt = "jwt-profile-1";
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    expect(screen.getByTestId("messages")).toHaveTextContent("0");
  });

  it("takes one snapshot when the native app returns to the foreground", async () => {
    isCapacitor = true;
    isActive = false;
    const { rerender } = render(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );
    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(1));

    isActive = true;
    rerender(
      <DmUnreadStateProvider>
        <Capture />
      </DmUnreadStateProvider>
    );

    await waitFor(() => expect(commonApiFetchMock).toHaveBeenCalledTimes(2));
  });

  describe("drops in waves that may not be direct messages", () => {
    const snapshotRequests = () =>
      commonApiFetchMock.mock.calls.filter(
        ([request]) => request?.endpoint === "dm-drops/unread/snapshot"
      ).length;

    const renderProvider = (wrap: (node: ReactNode) => ReactNode = (n) => n) =>
      render(
        wrap(
          <DmUnreadStateProvider>
            <Capture />
          </DmUnreadStateProvider>
        )
      );

    const advance = async (ms: number) => {
      await act(async () => {
        await jest.advanceTimersByTimeAsync(ms);
      });
    };

    beforeEach(() => {
      jest.useFakeTimers();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it("never requests a snapshot for drops in waves that are not direct messages", async () => {
      const rendered = renderProvider();
      await advance(0);
      expect(snapshotRequests()).toBe(1);

      // Ten drops in ten seconds, in waves the snapshot doesn't know.
      for (let index = 0; index < 10; index++) {
        act(() => {
          websocketHandlers.get("DROP_UPDATE")?.(
            dropUpdate({
              waveId: `public-${index}`,
              serialNo: 100 + index,
              isDirectMessage: false,
            })
          );
        });
        await advance(1_000);
      }
      await advance(60_000);

      expect(snapshotRequests()).toBe(1);
      rendered.unmount();
    });

    it("skips compact references to waves known not to be direct messages", async () => {
      const queryClient = new QueryClient();
      queryClient.setQueryData(["WAVES_V2", { list: "all" }], {
        pages: [{ waves: [{ id: "listed", isDirectMessage: false }] }],
        pageParams: [1],
      });
      const rendered = renderProvider((node) => (
        <QueryClientProvider client={queryClient}>{node}</QueryClientProvider>
      ));
      await advance(0);

      act(() => {
        websocketHandlers.get("DROP_UPDATE")?.(
          dropUpdate({ waveId: "seen", isDirectMessage: false })
        );
        websocketHandlers.get("DROP_UPDATE_REF")?.(
          dropUpdateRef({ waveId: "seen", serialNo: 12 })
        );
        websocketHandlers.get("DROP_UPDATE_REF")?.(
          dropUpdateRef({ waveId: "listed", serialNo: 13 })
        );
      });
      await advance(60_000);

      expect(snapshotRequests()).toBe(1);
      rendered.unmount();
      queryClient.clear();
    });

    it("checks compact references to unknown waves once, late and jittered", async () => {
      const randomUnit = mockRandomUnit(0.5);
      try {
        const rendered = renderProvider();
        await advance(0);

        for (let index = 0; index < 10; index++) {
          act(() => {
            websocketHandlers.get("DROP_UPDATE_REF")?.(
              dropUpdateRef({
                waveId: `unknown-${index}`,
                serialNo: 100 + index,
              })
            );
          });
          await advance(500);
        }
        // The earliest possible check is 7.5 s after the first reference.
        await advance(7_500 - 5_000 - 1);
        expect(snapshotRequests()).toBe(1);
        await advance(30_000);
        expect(snapshotRequests()).toBe(2);
        rendered.unmount();
      } finally {
        randomUnit.mockRestore();
      }
    });

    it("lets a direct message pull a pending late check forward", async () => {
      const rendered = renderProvider();
      await advance(0);

      act(() => {
        websocketHandlers.get("DROP_UPDATE_REF")?.(
          dropUpdateRef({ waveId: "unknown", serialNo: 20 })
        );
        websocketHandlers.get("DROP_UPDATE")?.(
          dropUpdate({ waveId: "new-dm", serialNo: 21 })
        );
      });
      await advance(1_500);

      expect(snapshotRequests()).toBe(2);
      rendered.unmount();
    });
  });
});
