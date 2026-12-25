import { useAppStorefront } from "@/hooks/useAppStorefront";
import { Capacitor } from "@capacitor/core";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";

type StorefrontResponse = { countryCode: string | null };
const mockGetCurrent = jest.fn<Promise<StorefrontResponse>, []>();
const mockRemove = jest.fn(() => Promise.resolve());
const mockAddListener = jest.fn(
  async (_eventName: string, _listener: () => void) => ({ remove: mockRemove })
);

jest.mock("@capacitor/core", () => {
  const actual =
    jest.requireActual<typeof import("@capacitor/core")>("@capacitor/core");
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: jest.fn(() => "web"),
      isNativePlatform: jest.fn(() => false),
      isPluginAvailable: jest.fn(() => false),
    },
    registerPlugin: (name: string) =>
      name === "AppStorefront"
        ? {
            getCurrent: () => mockGetCurrent(),
            addListener: (eventName: string, listener: () => void) =>
              mockAddListener(eventName, listener),
          }
        : actual.registerPlugin(name),
  };
});

beforeEach(() => {
  jest.clearAllMocks();
  mockGetCurrent.mockReset();
  jest.mocked(Capacitor.getPlatform).mockReturnValue("ios");
  jest.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
  jest.mocked(Capacitor.isPluginAvailable).mockReturnValue(true);
});

afterEach(async () => {
  cleanup();
  await act(async () => undefined);
});

test.each([
  ["web", false],
  ["android", true],
  ["ios", true],
] as const)(
  "does not read the bridge when unsupported (%s)",
  (platform, native) => {
    jest.mocked(Capacitor.getPlatform).mockReturnValue(platform);
    jest.mocked(Capacitor.isNativePlatform).mockReturnValue(native);
    jest
      .mocked(Capacitor.isPluginAvailable)
      .mockReturnValue(platform !== "ios");
    const { result } = renderHook(useAppStorefront);
    expect(result.current).toEqual({
      countryCode: null,
      status: "unsupported",
      supportsExternalPurchases: false,
    });
    expect(mockAddListener).not.toHaveBeenCalled();
    expect(mockGetCurrent).not.toHaveBeenCalled();
  }
);

test.each([
  ["USA", "available", true],
  ["GBR", "available", false],
  ["US", "available", false],
  [null, "unavailable", false],
] as const)(
  "exposes StoreKit country code %s",
  async (countryCode, status, supportsExternalPurchases) => {
    mockGetCurrent.mockResolvedValue({ countryCode });
    const { result } = renderHook(useAppStorefront);
    expect(result.current).toEqual({
      countryCode: null,
      status: "loading",
      supportsExternalPurchases: false,
    });
    await waitFor(() =>
      expect(result.current).toEqual({
        countryCode,
        status,
        supportsExternalPurchases,
      })
    );
  }
);

test("refreshes the country code and ignores a superseded read", async () => {
  let finishOlderRead: (value: StorefrontResponse) => void = () => {
    throw new Error("Expected a pending storefront lookup");
  };
  mockGetCurrent
    .mockResolvedValueOnce({ countryCode: "USA" })
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishOlderRead = resolve;
      })
    )
    .mockResolvedValueOnce({ countryCode: "GBR" })
    .mockRejectedValueOnce(new Error("StoreKit unavailable"));
  const { result } = renderHook(useAppStorefront);
  await waitFor(() =>
    expect(result.current.supportsExternalPurchases).toBe(true)
  );

  const [event, onStorefrontChanged] = mockAddListener.mock.calls[0]!;
  expect(event).toBe("storefrontChanged");
  act(onStorefrontChanged);
  expect(result.current.status).toBe("loading");
  expect(result.current.supportsExternalPurchases).toBe(false);

  await act(async () => onStorefrontChanged());
  await act(async () => finishOlderRead({ countryCode: "USA" }));
  expect(result.current).toEqual({
    countryCode: "GBR",
    status: "available",
    supportsExternalPurchases: false,
  });

  await act(async () => onStorefrontChanged());
  expect(result.current).toEqual({
    countryCode: null,
    status: "unavailable",
    supportsExternalPurchases: false,
  });
});

test("shares the native subscription until the last consumer unmounts", async () => {
  mockGetCurrent.mockResolvedValue({ countryCode: "USA" });
  const first = renderHook(useAppStorefront);
  const second = renderHook(useAppStorefront);
  await waitFor(() => expect(second.result.current.countryCode).toBe("USA"));
  expect(first.result.current).toBe(second.result.current);
  expect(mockAddListener).toHaveBeenCalledTimes(1);
  expect(mockGetCurrent).toHaveBeenCalledTimes(1);

  first.unmount();
  await act(async () => undefined);
  expect(mockRemove).not.toHaveBeenCalled();
  second.unmount();
  await waitFor(() => expect(mockRemove).toHaveBeenCalledTimes(1));
});
