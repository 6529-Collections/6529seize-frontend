import { useDeviceSignatureRequired } from "@/hooks/device-signing/useDeviceSignatureRequired";
import {
  DEVICE_SIGNATURE_REQUIREMENT_TTL_MS,
  forgetDeviceSignatureRequirement,
  noteDeviceSignatureRequired,
} from "@/lib/device-signing/signature-requirement";
import { act, renderHook } from "@testing-library/react";

const NOW = Date.UTC(2026, 11, 1, 12, 0);
let mockNow = NOW;
jest.mock("@/hooks/device-signing/useMinuteClock", () => ({
  useMinuteClock: () => mockNow,
}));

describe("useDeviceSignatureRequired", () => {
  beforeEach(() => {
    forgetDeviceSignatureRequirement();
    mockNow = NOW;
  });

  it("follows 6529.io's refusals of unsigned writes, and lapses after a while", () => {
    const { result, rerender } = renderHook(() => useDeviceSignatureRequired());
    expect(result.current).toBe(false);

    act(() => noteDeviceSignatureRequired(NOW));
    expect(result.current).toBe(true);

    mockNow = NOW + DEVICE_SIGNATURE_REQUIREMENT_TTL_MS;
    rerender();
    expect(result.current).toBe(false);
  });
});
