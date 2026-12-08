import { act, renderHook, waitFor } from "@testing-library/react";
import { Capacitor } from "@capacitor/core";
import { useUsAppStorefront } from "@/hooks/useUsAppStorefront";

type StorefrontResponse = {
  countryCode: string | null;
  canOpenMemeMintInBrowser?: boolean;
};
const mockGetCurrent = jest.fn<Promise<StorefrontResponse>, []>();
const mockRemove = jest.fn(() => Promise.resolve());
const mockAddListener = jest.fn(
  async (_eventName: string, _listener: () => void) => ({
    remove: mockRemove,
  })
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

test.each([
  ["web", false],
  ["android", true],
  ["ios", true],
] as const)(
  "keeps eligibility off when the iOS bridge is missing (%s)",
  (platform, native) => {
    jest.mocked(Capacitor.getPlatform).mockReturnValue(platform);
    jest.mocked(Capacitor.isNativePlatform).mockReturnValue(native);
    jest
      .mocked(Capacitor.isPluginAvailable)
      .mockReturnValue(platform !== "ios");
    const { result } = renderHook(useUsAppStorefront);
    expect(result.current).toBe(false);
    expect(mockAddListener).not.toHaveBeenCalled();
    expect(mockGetCurrent).not.toHaveBeenCalled();
  }
);

test.each([
  ["USA", true, true],
  ["USA", false, false],
  ["USA", undefined, false],
  ["GBR", true, false],
  [null, true, false],
  ["US", true, false],
] as const)(
  "uses the StoreKit country code %s and browser capability %s",
  async (countryCode, canOpenMemeMintInBrowser, eligible) => {
    mockGetCurrent.mockResolvedValue({
      countryCode,
      ...(canOpenMemeMintInBrowser !== undefined && {
        canOpenMemeMintInBrowser,
      }),
    });
    const { result } = renderHook(useUsAppStorefront);
    expect(result.current).toBe(false);
    await waitFor(() => expect(mockGetCurrent).toHaveBeenCalledTimes(1));
    expect(result.current).toBe(eligible);
  }
);

test("clears eligibility on changes and ignores superseded readings", async () => {
  let finishRefresh: (value: StorefrontResponse) => void = () => {
    throw new Error("Expected a pending storefront lookup");
  };
  mockGetCurrent
    .mockResolvedValueOnce({
      countryCode: "USA",
      canOpenMemeMintInBrowser: true,
    })
    .mockReturnValueOnce(
      new Promise((resolve) => {
        finishRefresh = resolve;
      })
    )
    .mockResolvedValueOnce({ countryCode: "GBR" })
    .mockRejectedValueOnce(new Error("No storefront"));

  const { result, unmount } = renderHook(useUsAppStorefront);
  await waitFor(() => expect(result.current).toBe(true));
  const [event, onStorefrontChanged] = mockAddListener.mock.calls[0]!;
  expect(event).toBe("storefrontChanged");

  act(onStorefrontChanged);
  expect(result.current).toBe(false);
  await act(async () => onStorefrontChanged());
  await act(async () =>
    finishRefresh({ countryCode: "USA", canOpenMemeMintInBrowser: true })
  );
  expect(result.current).toBe(false);
  await act(async () => onStorefrontChanged());
  expect(result.current).toBe(false);

  unmount();
  await waitFor(() => expect(mockRemove).toHaveBeenCalledTimes(1));
});
