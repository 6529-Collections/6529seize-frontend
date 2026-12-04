import { renderHook } from "@testing-library/react";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import { LEGACY_DM_DELETION_AT } from "@/components/e2ee/legacy/legacyDmRetention";

let mockE2eeEnabled = true;
jest.mock("@/config/e2eeEnv", () => ({
  isE2eeEnabled: () => mockE2eeEnabled,
}));

let mockNow = 0;
jest.mock("@/components/e2ee/useE2eeNow", () => ({
  useE2eeNow: () => mockNow,
}));

const DELETION_MS = Date.parse(LEGACY_DM_DELETION_AT);

describe("useLegacyDmClosed", () => {
  beforeEach(() => {
    mockE2eeEnabled = true;
    mockNow = DELETION_MS;
  });

  it("is closed from the deletion time on", () => {
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(true);
    mockNow = DELETION_MS + 86_400_000;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(true);
  });

  it("is open before the deletion time", () => {
    mockNow = DELETION_MS - 60_000;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(false);
  });

  it("counts as closed before the first client tick (fails closed)", () => {
    mockNow = 0;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(true);
  });

  it("opens once the first tick shows a time before the deletion", () => {
    mockNow = 0;
    const { result, rerender } = renderHook(() => useLegacyDmClosed());
    expect(result.current).toBe(true);
    mockNow = DELETION_MS - 60_000;
    rerender();
    expect(result.current).toBe(false);
  });

  it("is never closed before the first tick when it does not apply", () => {
    mockNow = 0;
    expect(renderHook(() => useLegacyDmClosed(false)).result.current).toBe(
      false
    );
    mockE2eeEnabled = false;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(false);
  });

  it("is never closed when encrypted messages are off", () => {
    mockE2eeEnabled = false;
    expect(renderHook(() => useLegacyDmClosed()).result.current).toBe(false);
  });

  it("is never closed for a conversation it does not apply to", () => {
    expect(renderHook(() => useLegacyDmClosed(false)).result.current).toBe(
      false
    );
  });
});
