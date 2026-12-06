import { act, renderHook } from "@testing-library/react";

import { useMediaActions } from "@/components/drops/view/item/content/media/useMediaActions";
import { downloadMediaUrl } from "@/helpers/media-download.helpers";

let mockIsCapacitor = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isCapacitor: mockIsCapacitor }),
}));

// Android app versions with the MediaSave plugin save to the phone.
let mockCanSaveToDevice = false;
const mockSaveWithFeedback = jest.fn(async (save: () => Promise<unknown>) => {
  await save();
  return true;
});
jest.mock("@/hooks/useNativeSaveToDevice", () => ({
  __esModule: true,
  default: () => ({
    canSaveToDevice: mockCanSaveToDevice,
    saveWithFeedback: (save: () => Promise<unknown>) =>
      mockSaveWithFeedback(save),
  }),
}));

jest.mock("@/helpers/media-download.helpers", () => ({
  ...jest.requireActual("@/helpers/media-download.helpers"),
  downloadMediaUrl: jest.fn(),
}));

beforeEach(() => {
  mockIsCapacitor = false;
  mockCanSaveToDevice = false;
  jest.mocked(downloadMediaUrl).mockReset();
  mockSaveWithFeedback.mockClear();
});

const renderActions = (url: string) =>
  renderHook(() =>
    useMediaActions({ url, fallbackFileName: "media", mimeType: "image/png" })
  ).result.current;

describe("useMediaActions open action", () => {
  it("opens HTTPS media without an opener or referrer", () => {
    const open = jest.spyOn(globalThis.window, "open").mockReturnValue(null);
    const actions = renderActions(
      "https://d3lqz0a4bldqgf.cloudfront.net/a.png"
    );

    actions.openMedia?.();

    expect(open).toHaveBeenCalledWith(
      "https://d3lqz0a4bldqgf.cloudfront.net/a.png",
      "_blank",
      "noopener,noreferrer"
    );
    open.mockRestore();
  });

  it.each(["javascript:alert(1)", "data:text/html,<p>x</p>"])(
    "offers no open action for %s",
    (url) => {
      const actions = renderActions(url);
      expect(actions.openMedia).toBeUndefined();
      expect(actions.openLabel).toBeUndefined();
    }
  );
});

describe("useMediaActions download and share", () => {
  const url = "https://d3lqz0a4bldqgf.cloudfront.net/a.png";
  const request = {
    url,
    fileName: "a.png",
    isCapacitor: true,
    dialogTitle: "Save file",
    mimeType: "image/png",
  };

  it("keeps one share-panel download in apps that cannot save to the phone", async () => {
    mockIsCapacitor = true;
    const { result } = renderHook(() =>
      useMediaActions({ url, fallbackFileName: "media", mimeType: "image/png" })
    );

    expect(result.current.shareMedia).toBeUndefined();
    await act(async () => {
      await result.current.downloadMedia();
    });

    expect(downloadMediaUrl).toHaveBeenCalledWith(request);
    expect(mockSaveWithFeedback).not.toHaveBeenCalled();
  });

  it("saves to the phone from downloadMedia and shares from shareMedia", async () => {
    mockIsCapacitor = true;
    mockCanSaveToDevice = true;
    jest.mocked(downloadMediaUrl).mockResolvedValue({
      uri: "content://media/external/images/media/1",
      collection: "images",
    });
    const { result } = renderHook(() =>
      useMediaActions({ url, fallbackFileName: "media", mimeType: "image/png" })
    );

    await act(async () => {
      await result.current.downloadMedia();
    });
    expect(mockSaveWithFeedback).toHaveBeenCalledTimes(1);
    expect(downloadMediaUrl).toHaveBeenLastCalledWith({
      ...request,
      nativeAction: "save",
    });

    await act(async () => {
      await result.current.shareMedia?.();
    });
    expect(downloadMediaUrl).toHaveBeenLastCalledWith(request);
    expect(mockSaveWithFeedback).toHaveBeenCalledTimes(1);
  });
});
