import { Capacitor } from "@capacitor/core";
import { act, renderHook } from "@testing-library/react";
import useNativeSaveToDevice, {
  getSaveToDeviceMessage,
} from "@/hooks/useNativeSaveToDevice";

// The hook asks the root's toast container for a toast with a window event.
const mockShowAppToast = jest.fn();
const onToastRequest = (event: Event) =>
  mockShowAppToast((event as CustomEvent<unknown>).detail);
jest.mock("@capacitor/core", () => ({
  ...jest.requireActual("@capacitor/core"),
  Capacitor: { isNativePlatform: jest.fn(), isPluginAvailable: jest.fn() },
  registerPlugin: jest.fn(),
}));
beforeAll(() => {
  globalThis.addEventListener("6529:app-toast", onToastRequest);
});

afterAll(() => {
  globalThis.removeEventListener("6529:app-toast", onToastRequest);
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(true);
});

it("says where the file went or why it was not saved", () => {
  expect(
    getSaveToDeviceMessage("en-US", {
      result: { uri: "content://1", collection: "images" },
    })
  ).toBe("Saved to your gallery.");
  expect(
    getSaveToDeviceMessage("en-US", {
      result: { uri: "content://2", collection: "videos" },
    })
  ).toBe("Saved to your gallery.");
  expect(
    getSaveToDeviceMessage("en-US", {
      result: { uri: "content://3", collection: "downloads" },
    })
  ).toBe("Saved to Downloads.");
  expect(getSaveToDeviceMessage("en-US", { error: { code: "DENIED" } })).toBe(
    "Couldn’t save without storage access. Allow it in your phone’s settings, then try again."
  );
  expect(getSaveToDeviceMessage("en-US", { error: new Error("IO") })).toBe(
    "Couldn’t save to your phone. Try again, or use Share."
  );
});

it("is off on the web and in apps without the plugin", () => {
  jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(false);
  expect(renderHook(() => useNativeSaveToDevice()).result.current).toEqual(
    expect.objectContaining({ canSaveToDevice: false })
  );

  jest.mocked(Capacitor.isNativePlatform).mockReturnValue(false);
  jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(true);
  expect(
    renderHook(() => useNativeSaveToDevice()).result.current.canSaveToDevice
  ).toBe(false);
});

it("reports a save in a success toast and a failure in an error toast", async () => {
  const { result } = renderHook(() => useNativeSaveToDevice());
  expect(result.current.canSaveToDevice).toBe(true);

  let saved: boolean | undefined;
  await act(async () => {
    saved = await result.current.saveWithFeedback(() =>
      Promise.resolve({ uri: "content://1", collection: "downloads" })
    );
  });
  expect(saved).toBe(true);
  expect(mockShowAppToast).toHaveBeenLastCalledWith({
    type: "success",
    title: "Saved to Downloads.",
  });

  await act(async () => {
    saved = await result.current.saveWithFeedback(() =>
      Promise.reject(new Error("IO"))
    );
  });
  expect(saved).toBe(false);
  expect(mockShowAppToast).toHaveBeenLastCalledWith({
    type: "error",
    title: "Couldn’t save to your phone. Try again, or use Share.",
  });
});
