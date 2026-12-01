import { act, renderHook } from "@testing-library/react";
import { useE2eeRecoverySync } from "@/components/e2ee/useE2eeRecoverySync";
import { WsMessageType } from "@/helpers/Types";
import { WebSocketStatus } from "@/services/websocket/WebSocketTypes";
import { createFakeE2eeEngine, conversation, message } from "./fakeE2eeEngine";

let mockActive = true;
let mockStatus = WebSocketStatus.CONNECTED;
const mockHandlers = new Map<WsMessageType, () => void>();
const mockSubscribe = jest.fn((type: WsMessageType, handler: () => void) => {
  mockHandlers.set(type, handler);
  return () => {
    mockHandlers.delete(type);
  };
});
jest.mock("@/hooks/useNativeAppActivity", () => ({
  useNativeAppActivity: () => mockActive,
}));
jest.mock("@/services/app-activity/native-app-activity", () => ({
  getNativeAppActivity: () => mockActive,
}));
jest.mock("@/services/websocket/useWebSocket", () => ({
  useWebSocket: () => ({ status: mockStatus, subscribe: mockSubscribe }),
}));

function setVisibility(value: DocumentVisibilityState) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    value,
  });
  document.dispatchEvent(new Event("visibilitychange"));
}
const flushTimers = () => act(() => jest.advanceTimersByTime(3_100));

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockHandlers.clear();
  mockActive = true;
  mockStatus = WebSocketStatus.CONNECTED;
  setVisibility("visible");
});
afterEach(() => {
  jest.useRealTimers();
});

it("keeps the initial sync owned by engine startup", () => {
  const engine = createFakeE2eeEngine();
  renderHook(() => useE2eeRecoverySync(engine, true));
  flushTimers();
  expect(engine.sync).not.toHaveBeenCalled();
});

it("fetches a missed message on native resume without a push or visibility event", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  const received = message({ id: "missed", text: "Arrived in background" });
  jest.mocked(engine.sync).mockImplementation(async () => {
    engine.update({ conversations: [conversation({ lastMessage: received })] });
  });
  const { rerender } = renderHook(() => useE2eeRecoverySync(engine, true));
  mockActive = false;
  rerender();
  flushTimers();
  expect(engine.sync).not.toHaveBeenCalled();
  mockActive = true;
  rerender();
  flushTimers();
  expect(engine.getConversations()[0]?.lastMessage?.id).toBe("missed");
  expect(engine.sync).toHaveBeenCalledTimes(1);
  expect(engine.markRead).not.toHaveBeenCalled();
});

it("catches up on reconnect while outside encrypted routes without another message event", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  const { rerender } = renderHook(() => useE2eeRecoverySync(engine, false));
  mockStatus = WebSocketStatus.DISCONNECTED;
  rerender();
  mockStatus = WebSocketStatus.CONNECTED;
  rerender();
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("covers the gap before the socket's first connection", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  mockStatus = WebSocketStatus.CONNECTING;
  const { rerender } = renderHook(() => useE2eeRecoverySync(engine, false));
  mockStatus = WebSocketStatus.CONNECTED;
  rerender();
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("checks for missed messages when entering encrypted routes with an existing engine", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  const { rerender } = renderHook(
    ({ encrypted }) => useE2eeRecoverySync(engine, encrypted),
    { initialProps: { encrypted: false } }
  );
  rerender({ encrypted: true });
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("coalesces resume, online and server recovery markers", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  const { rerender } = renderHook(() => useE2eeRecoverySync(engine, true));
  mockActive = false;
  rerender();
  mockActive = true;
  rerender();
  act(() => {
    globalThis.dispatchEvent(new Event("online"));
    mockHandlers.get(WsMessageType.RESYNC_REQUIRED)?.();
    mockHandlers.get(WsMessageType.RESYNC_REQUIRED)?.();
  });
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("keeps recovery when resume, reconnect and inbox entry commit together", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  mockActive = false;
  mockStatus = WebSocketStatus.DISCONNECTED;
  const { rerender } = renderHook(
    ({ inbox }) => useE2eeRecoverySync(engine, inbox),
    { initialProps: { inbox: false } }
  );
  mockActive = true;
  mockStatus = WebSocketStatus.CONNECTED;
  rerender({ inbox: true });
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("retains a queued recovery when leaving the inbox before its timer fires", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  const { rerender } = renderHook(
    ({ inbox }) => useE2eeRecoverySync(engine, inbox),
    { initialProps: { inbox: true } }
  );
  act(() => globalThis.dispatchEvent(new Event("online")));
  rerender({ inbox: false });
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("catches up the new engine when a backgrounded browser changes profiles", () => {
  const oldEngine = createFakeE2eeEngine({ status: "ready" });
  const nextEngine = createFakeE2eeEngine({ status: "ready" });
  const { rerender } = renderHook(
    ({ engine }) => useE2eeRecoverySync(engine, true),
    { initialProps: { engine: oldEngine } }
  );
  act(() => setVisibility("hidden"));
  rerender({ engine: nextEngine });
  act(() => {
    jest.advanceTimersByTime(30_000);
    setVisibility("visible");
  });
  flushTimers();
  expect(nextEngine.sync).toHaveBeenCalledTimes(1);
  expect(oldEngine.sync).not.toHaveBeenCalled();
});

it("defers recovery received while hidden until visible", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  renderHook(() => useE2eeRecoverySync(engine, true));
  act(() => {
    setVisibility("hidden");
    mockHandlers.get(WsMessageType.RESYNC_REQUIRED)?.();
  });
  flushTimers();
  expect(engine.sync).not.toHaveBeenCalled();
  act(() => setVisibility("visible"));
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("refreshes a browser tab after a long absence but skips brief switches", () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  renderHook(() => useE2eeRecoverySync(engine, true));
  act(() => {
    setVisibility("hidden");
    jest.advanceTimersByTime(1_000);
    setVisibility("visible");
  });
  flushTimers();
  expect(engine.sync).not.toHaveBeenCalled();
  act(() => {
    setVisibility("hidden");
    jest.advanceTimersByTime(30_000);
    setVisibility("visible");
  });
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(1);
});

it("cancels work for an old engine on profile switch and on unmount", () => {
  const oldEngine = createFakeE2eeEngine({ status: "ready" });
  const nextEngine = createFakeE2eeEngine({ status: "ready" });
  const { rerender, unmount } = renderHook(
    ({ engine }) => useE2eeRecoverySync(engine, true),
    { initialProps: { engine: oldEngine } }
  );
  act(() => globalThis.dispatchEvent(new Event("online")));
  rerender({ engine: nextEngine });
  flushTimers();
  expect(oldEngine.sync).not.toHaveBeenCalled();
  act(() => globalThis.dispatchEvent(new Event("online")));
  unmount();
  flushTimers();
  expect(nextEngine.sync).not.toHaveBeenCalled();
  expect(mockHandlers.size).toBe(0);
});

it("allows recovery after a failed sync and never syncs an unenrolled engine", async () => {
  const engine = createFakeE2eeEngine({ status: "ready" });
  jest.mocked(engine.sync).mockRejectedValueOnce(new Error("offline"));
  renderHook(() => useE2eeRecoverySync(engine, true));
  act(() => globalThis.dispatchEvent(new Event("online")));
  flushTimers();
  await act(async () => {
    await Promise.resolve();
  });
  act(() => globalThis.dispatchEvent(new Event("online")));
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(2);
  engine.update({ status: "needs-enrollment" });
  act(() => globalThis.dispatchEvent(new Event("online")));
  flushTimers();
  expect(engine.sync).toHaveBeenCalledTimes(2);
});
