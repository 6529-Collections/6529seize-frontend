import { Capacitor } from "@capacitor/core";
import { triggerPinnedRowHaptic } from "@/helpers/pinned-row-haptics";

const mockImpact = jest.fn().mockResolvedValue(undefined);
jest.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: jest.fn(), isPluginAvailable: jest.fn() },
  registerPlugin: () => ({ impact: () => mockImpact() }),
}));

beforeEach(() => jest.clearAllMocks());

it.each([
  [false, true],
  [true, false],
])("skips haptics with native=%s and plugin=%s", (native, available) => {
  jest.mocked(Capacitor.isNativePlatform).mockReturnValue(native);
  jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(available);

  triggerPinnedRowHaptic();

  expect(mockImpact).not.toHaveBeenCalled();
});

it("requests the native impact and tolerates a rejected bridge call", async () => {
  jest.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(true);
  mockImpact.mockRejectedValueOnce(new Error("Unavailable"));

  triggerPinnedRowHaptic();
  await Promise.resolve();

  expect(Capacitor.isPluginAvailable).toHaveBeenCalledWith("PinnedRowHaptics");
  expect(mockImpact).toHaveBeenCalledTimes(1);
});
