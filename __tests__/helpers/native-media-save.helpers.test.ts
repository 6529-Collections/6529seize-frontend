import { Capacitor, registerPlugin } from "@capacitor/core";
import {
  canSaveToDeviceInNativeApp,
  isSaveToDeviceDenied,
  saveCachedFileToDevice,
} from "@/helpers/native-media-save.helpers";

const mockSaveToDevice = jest.fn();
jest.mock("@capacitor/core", () => ({
  Capacitor: { isNativePlatform: jest.fn(), isPluginAvailable: jest.fn() },
  registerPlugin: jest.fn(() => ({
    saveToDevice: (...args: unknown[]) => mockSaveToDevice(...args),
  })),
}));

beforeEach(() => {
  jest.mocked(Capacitor.isNativePlatform).mockReset();
  jest.mocked(Capacitor.isPluginAvailable).mockReset();
  mockSaveToDevice.mockReset();
});

it.each([
  [false, true, false],
  [true, false, false],
  [true, true, true],
])(
  "saves to the device only in a phone app with MediaSave (native=%s, plugin=%s)",
  (native, available, expected) => {
    jest.mocked(Capacitor.isNativePlatform).mockReturnValue(native);
    jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(available);

    expect(canSaveToDeviceInNativeApp()).toBe(expected);
    if (native) {
      expect(Capacitor.isPluginAvailable).toHaveBeenCalledWith("MediaSave");
    } else {
      expect(Capacitor.isPluginAvailable).not.toHaveBeenCalled();
    }
  }
);

it("registers the plugin on first use and passes the cached file's URI as its path", async () => {
  expect(registerPlugin).not.toHaveBeenCalled();
  const saved = {
    uri: "content://media/external/images/media/1",
    collection: "images",
  };
  mockSaveToDevice.mockResolvedValue(saved);

  await expect(
    saveCachedFileToDevice({
      uri: "file:///data/user/0/app/cache/share-temp/1-photo.png",
      fileName: "photo.png",
      mimeType: "image/png",
    })
  ).resolves.toEqual(saved);
  await saveCachedFileToDevice({ uri: "file:///x", fileName: "x.csv" });

  expect(registerPlugin).toHaveBeenCalledTimes(1);
  expect(registerPlugin).toHaveBeenCalledWith("MediaSave");
  expect(mockSaveToDevice).toHaveBeenNthCalledWith(1, {
    path: "file:///data/user/0/app/cache/share-temp/1-photo.png",
    fileName: "photo.png",
    mimeType: "image/png",
  });
  expect(mockSaveToDevice).toHaveBeenNthCalledWith(2, {
    path: "file:///x",
    fileName: "x.csv",
    mimeType: undefined,
  });
});

it("recognises a refused storage permission by its error code", () => {
  expect(isSaveToDeviceDenied({ code: "DENIED", message: "No" })).toBe(true);
  expect(isSaveToDeviceDenied({ code: "IO_ERROR" })).toBe(false);
  expect(isSaveToDeviceDenied(new Error("DENIED"))).toBe(false);
  expect(isSaveToDeviceDenied(null)).toBe(false);
});
