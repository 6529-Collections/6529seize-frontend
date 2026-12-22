import { act, renderHook, waitFor } from "@testing-library/react";
import { useWaveShareCopyAction } from "@/hooks/waves/useWaveShareCopyAction";

const mockCopyToClipboard = jest.fn();
const mockCapacitorIsNativePlatform = jest.fn();
const mockCapacitorShare = jest.fn();

jest.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => mockCapacitorIsNativePlatform(),
  },
  registerPlugin: jest.fn(() => ({
    get: jest.fn(),
    remove: jest.fn(),
    set: jest.fn(),
  })),
}));

jest.mock("@capacitor/share", () => ({
  Share: {
    share: (...args: unknown[]) => mockCapacitorShare(...args),
  },
}));

jest.mock("capacitor-secure-storage-plugin", () => ({
  SecureStoragePlugin: {
    get: jest.fn(),
    remove: jest.fn(),
    set: jest.fn(),
  },
}));

jest.mock("react-use", () => {
  const actual = jest.requireActual("react-use");
  return {
    __esModule: true,
    ...actual,
    useCopyToClipboard: () => [null, mockCopyToClipboard],
  };
});

describe("useWaveShareCopyAction", () => {
  const defaultParams = {
    waveId: "w1",
    waveName: "Wave",
    isDirectMessage: false,
  } as const;

  const setNavigatorShare = (shareImpl?: unknown) => {
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: shareImpl,
    });
  };

  const renderUseWaveShareCopyAction = (
    overrides: Partial<Parameters<typeof useWaveShareCopyAction>[0]> = {}
  ) => {
    const params = { ...defaultParams, ...overrides };
    return renderHook(useWaveShareCopyAction, {
      initialProps: params,
    });
  };

  beforeEach(() => {
    mockCopyToClipboard.mockReset();
    mockCapacitorShare.mockReset();
    mockCapacitorIsNativePlatform.mockReset();
    mockCapacitorIsNativePlatform.mockReturnValue(false);
    mockCapacitorShare.mockResolvedValue({});
    setNavigatorShare(undefined);
  });

  it("uses share mode in app context when running under Capacitor", () => {
    mockCapacitorIsNativePlatform.mockReturnValue(true);

    const { result } = renderUseWaveShareCopyAction();

    expect(result.current.mode).toBe("share");
    expect(result.current.label).toBe("Share wave");
  });

  it("uses Capacitor Share plugin in app context", async () => {
    mockCapacitorIsNativePlatform.mockReturnValue(true);

    const { result } = renderUseWaveShareCopyAction();

    await act(async () => {
      result.current.onClick();
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(mockCapacitorShare).toHaveBeenCalledWith({
        title: "Wave",
        url: "https://test.6529.io/waves/w1",
      })
    );
    expect(mockCopyToClipboard).not.toHaveBeenCalled();
    await waitFor(() => expect(result.current.label).toBe("Link shared"));
  });

  it("can keep Capacitor share presentation active without success feedback", async () => {
    mockCapacitorIsNativePlatform.mockReturnValue(true);
    let resolveShare: (value: unknown) => void = () => undefined;
    mockCapacitorShare.mockReturnValue(
      new Promise((resolve) => {
        resolveShare = resolve;
      })
    );

    const { result } = renderUseWaveShareCopyAction({
      showShareFeedback: false,
    });

    act(() => {
      result.current.onClick();
    });

    await waitFor(() => expect(result.current.isSharing).toBe(true));

    act(() => {
      result.current.onClick();
    });

    expect(mockCapacitorShare).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveShare({});
      await Promise.resolve();
    });

    await waitFor(() => expect(result.current.isSharing).toBe(false));
    expect(result.current.label).toBe("Share wave");
    expect(result.current.mode).toBe("share");
    expect(mockCopyToClipboard).not.toHaveBeenCalled();
  });

  it("falls back to copy after non-abort Capacitor share failure", async () => {
    mockCapacitorIsNativePlatform.mockReturnValue(true);
    mockCapacitorShare.mockRejectedValue(new Error("Share failed"));

    const { result } = renderUseWaveShareCopyAction();

    await act(async () => {
      result.current.onClick();
      await Promise.resolve();
    });

    await waitFor(() =>
      expect(mockCopyToClipboard).toHaveBeenCalledWith(
        "https://test.6529.io/waves/w1"
      )
    );
    await waitFor(() => expect(result.current.mode).toBe("copy"));
  });

  it("does not fallback to copy when Capacitor share is dismissed", async () => {
    mockCapacitorIsNativePlatform.mockReturnValue(true);
    mockCapacitorShare.mockRejectedValue(new Error("Share cancelled"));

    const { result } = renderUseWaveShareCopyAction();

    act(() => {
      result.current.onClick();
    });

    await waitFor(() => expect(mockCapacitorShare).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(result.current.isSharing).toBe(false));
    expect(mockCopyToClipboard).not.toHaveBeenCalled();
    expect(result.current.mode).toBe("share");
    expect(result.current.label).toBe("Share wave");
  });

  it("does not fallback to copy when Capacitor share is cancelled", async () => {
    mockCapacitorIsNativePlatform.mockReturnValue(true);
    const abortError = new Error("Cancelled");
    Object.defineProperty(abortError, "name", { value: "AbortError" });
    mockCapacitorShare.mockRejectedValue(abortError);

    const { result } = renderUseWaveShareCopyAction();

    act(() => {
      result.current.onClick();
    });

    await waitFor(() => expect(mockCapacitorShare).toHaveBeenCalledTimes(1));
    expect(mockCopyToClipboard).not.toHaveBeenCalled();
    expect(result.current.mode).toBe("share");
  });

  it("uses copy mode on web when navigator.share is unavailable", () => {
    const { result } = renderUseWaveShareCopyAction();

    expect(result.current.mode).toBe("copy");
    expect(result.current.label).toBe("Copy wave link");

    act(() => {
      result.current.onClick();
    });

    expect(mockCopyToClipboard).toHaveBeenCalledWith(
      "http://localhost/waves/w1"
    );
  });

  it("resets copied feedback when target wave URL changes", () => {
    const { result, rerender } = renderUseWaveShareCopyAction();

    act(() => {
      result.current.onClick();
    });

    expect(result.current.label).toBe("Link copied");
    expect(mockCopyToClipboard).toHaveBeenCalledWith(
      "http://localhost/waves/w1"
    );

    rerender({
      waveId: "w2",
      waveName: "Wave Two",
      isDirectMessage: false,
    });

    expect(result.current.label).toBe("Copy wave link");

    act(() => {
      result.current.onClick();
    });

    expect(mockCopyToClipboard).toHaveBeenLastCalledWith(
      "http://localhost/waves/w2"
    );
  });

  it("resets shared feedback when target wave URL changes", async () => {
    const navigatorShare = jest.fn().mockResolvedValue(undefined);
    setNavigatorShare(navigatorShare);

    const { result, rerender } = renderUseWaveShareCopyAction();
    expect(result.current.mode).toBe("share");

    act(() => {
      result.current.onClick();
    });

    await waitFor(() =>
      expect(navigatorShare).toHaveBeenCalledWith({
        title: "Wave",
        url: "http://localhost/waves/w1",
      })
    );
    await waitFor(() => expect(result.current.label).toBe("Link shared"));

    rerender({
      waveId: "w2",
      waveName: "Wave Two",
      isDirectMessage: false,
    });

    expect(result.current.mode).toBe("share");
    expect(result.current.label).toBe("Share wave");
  });

  describe("in 6529 Desktop, which serves the page from localhost", () => {
    const desktopWindow = window as unknown as {
      api?: unknown;
      nativeAuth?: unknown;
    };

    beforeEach(() => {
      desktopWindow.api = { openExternal: jest.fn() };
      desktopWindow.nativeAuth = { sessionLogin: jest.fn() };
    });

    afterEach(() => {
      delete desktopWindow.api;
      delete desktopWindow.nativeAuth;
    });

    it("copies a link on the public site", () => {
      const { result } = renderUseWaveShareCopyAction();

      expect(window.location.origin).toBe("http://localhost");
      expect(result.current.mode).toBe("copy");

      act(() => {
        result.current.onClick();
      });

      expect(mockCopyToClipboard).toHaveBeenCalledWith(
        "https://test.6529.io/waves/w1"
      );
      expect(mockCapacitorShare).not.toHaveBeenCalled();
    });

    it("shares a link on the public site when the window can share", async () => {
      const navigatorShare = jest.fn().mockResolvedValue(undefined);
      setNavigatorShare(navigatorShare);

      const { result } = renderUseWaveShareCopyAction();
      expect(result.current.mode).toBe("share");

      act(() => {
        result.current.onClick();
      });

      await waitFor(() =>
        expect(navigatorShare).toHaveBeenCalledWith({
          title: "Wave",
          url: "https://test.6529.io/waves/w1",
        })
      );
      expect(mockCapacitorShare).not.toHaveBeenCalled();
    });
  });
});
