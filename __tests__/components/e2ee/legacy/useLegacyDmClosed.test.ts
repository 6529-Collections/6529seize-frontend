import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { act, renderHook } from "@testing-library/react";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import { LEGACY_DM_DELETION_AT } from "@/components/e2ee/legacy/legacyDmRetention";

let mockE2eeEnabled = true;
jest.mock("@/config/e2eeEnv", () => ({
  isE2eeEnabled: () => mockE2eeEnabled,
}));

const DELETION_MS = Date.parse(LEGACY_DM_DELETION_AT);
let now = DELETION_MS;

function ServerProbe({ enabled }: { readonly enabled?: boolean }) {
  return createElement("output", null, String(useLegacyDmClosed(enabled)));
}

describe("useLegacyDmClosed", () => {
  beforeEach(() => {
    mockE2eeEnabled = true;
    now = DELETION_MS;
    jest.spyOn(Date, "now").mockImplementation(() => now);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it("is closed from the deletion time on", () => {
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(true);
    now = DELETION_MS + 86_400_000;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(true);
  });

  it("is open before the deletion time", () => {
    now = DELETION_MS - 60_000;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(false);
  });

  it("counts as closed on the server, before the device clock is read", () => {
    now = DELETION_MS - 60_000;
    expect(renderToString(createElement(ServerProbe))).toContain("true");
    expect(
      renderToString(createElement(ServerProbe, { enabled: false }))
    ).toContain("false");
  });

  it("re-renders only when the closed state changes", () => {
    jest.useFakeTimers({ doNotFake: ["Date"] });
    now = DELETION_MS - 30_000;
    let renders = 0;
    const { result } = renderHook(() => {
      renders += 1;
      return useLegacyDmClosed();
    });
    expect(result.current).toBe(false);
    const before = renders;

    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current).toBe(false);
    expect(renders).toBe(before);

    now = DELETION_MS + 1;
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(result.current).toBe(true);
    const afterClose = renders;
    now = DELETION_MS + 120_000;
    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(renders).toBe(afterClose);
  });

  it("is never closed when encrypted messages are off", () => {
    mockE2eeEnabled = false;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(false);
    expect(renderToString(createElement(ServerProbe))).toContain("false");
  });

  it("is never closed for a conversation it does not apply to", () => {
    expect(renderHook(() => useLegacyDmClosed(false)).result.current).toBe(
      false
    );
  });
});
