import { renderHook } from "@testing-library/react";
import { useLegacyDmClosed } from "@/components/e2ee/legacy/useLegacyDmClosed";
import { isE2eeEnabled } from "@/config/e2eeEnv";

let mockNow = 0;

jest.mock("@/config/e2eeEnv", () => ({ isE2eeEnabled: jest.fn() }));
jest.mock("@/components/e2ee/useE2eeNow", () => ({
  useE2eeNow: () => mockNow,
}));

const CUTOFF = Date.parse("2026-12-01T00:00:00Z");
const closed = (isDirectMessage: boolean) =>
  renderHook(() => useLegacyDmClosed(isDirectMessage)).result.current;

describe("useLegacyDmClosed", () => {
  beforeEach(() => {
    (isE2eeEnabled as jest.Mock).mockReturnValue(true);
    mockNow = CUTOFF;
  });

  it("closes an unencrypted DM from the cutoff", () => {
    expect(closed(true)).toBe(true);
    mockNow = CUTOFF - 60_000;
    expect(closed(true)).toBe(false);
  });

  it("leaves ordinary waves alone", () => {
    expect(closed(false)).toBe(false);
  });

  it("leaves DMs alone in builds without encrypted messages", () => {
    (isE2eeEnabled as jest.Mock).mockReturnValue(false);
    expect(closed(true)).toBe(false);
  });

  it("never counts the time before the first client tick as closed", () => {
    mockNow = 0;
    expect(closed(true)).toBe(false);
  });
});
