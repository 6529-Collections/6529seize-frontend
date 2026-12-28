/**
 * @jest-environment node
 */
import { getWaveShareUrl } from "@/helpers/waves/wave-share-link.helpers";

jest.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => false,
  },
}));

describe("getWaveShareUrl during server rendering", () => {
  it("returns the route alone without a window", () => {
    expect(typeof window).toBe("undefined");
    expect(getWaveShareUrl({ waveId: "w1", isDirectMessage: false })).toBe(
      "/waves/w1"
    );
  });
});
