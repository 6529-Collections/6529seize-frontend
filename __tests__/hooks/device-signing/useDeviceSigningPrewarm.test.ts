import { useDeviceSigningPrewarm } from "@/hooks/device-signing/useDeviceSigningPrewarm";
import { renderHook } from "@testing-library/react";

let mockEnabled = true;
jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => mockEnabled,
}));

let mockWallet: string | null = "0xabc";
jest.mock("@/services/auth/auth.utils", () => ({
  getWalletAddress: () => mockWallet,
}));

const mockPrewarm = jest.fn(async () => undefined);
jest.mock("@/lib/device-signing/prewarm", () => ({
  prewarmDeviceSigning: () => mockPrewarm(),
}));

const setVisibility = (state: DocumentVisibilityState) => {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
  document.dispatchEvent(new Event("visibilitychange"));
};

/** The warming code loads on first use; let any pending load finish. */
const expectWarmed = async (times: number) => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(mockPrewarm).toHaveBeenCalledTimes(times);
};

describe("useDeviceSigningPrewarm", () => {
  beforeEach(() => {
    mockEnabled = true;
    mockWallet = "0xabc";
    mockPrewarm.mockClear();
  });

  it("warms on mount, when the tab becomes visible and on composer focus", async () => {
    const { result, unmount } = renderHook(() => useDeviceSigningPrewarm());
    await expectWarmed(1);

    setVisibility("hidden");
    await expectWarmed(1);
    setVisibility("visible");
    await expectWarmed(2);

    result.current();
    await expectWarmed(3);

    unmount();
    setVisibility("visible");
    await expectWarmed(3);
  });

  it("does nothing while signed messages are off", async () => {
    mockEnabled = false;
    const { result } = renderHook(() => useDeviceSigningPrewarm());
    result.current();
    setVisibility("visible");
    await expectWarmed(0);
  });

  it("does nothing for a visitor without a wallet", async () => {
    mockWallet = null;
    const { result } = renderHook(() => useDeviceSigningPrewarm());
    result.current();
    setVisibility("visible");
    await expectWarmed(0);
  });
});
