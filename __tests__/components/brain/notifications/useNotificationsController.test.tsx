import { getNotificationsTitle } from "@/components/brain/notifications/utils/notificationsTitle";
import { loadLocaleMessages } from "@/i18n/messages";
import { act, renderHook } from "@testing-library/react";
import { useNotificationsController } from "@/components/brain/notifications/hooks/useNotificationsController";

const LOAD_TIMEOUT_MESSAGE =
  "Loading notifications is taking longer than expected. Please try again.";

const mockToast = jest.fn();
const mockQuery = jest.fn();
jest.mock("@/components/auth/Auth", () => ({
  AuthContext: jest
    .requireActual<typeof import("react")>("react")
    .createContext({
      connectedProfile: { id: "profile-id", handle: "alice" },
      isAuthenticated: true,
      fetchingProfile: false,
      activeProfileProxy: null,
      setToast: (toast: unknown) => mockToast(toast),
    }),
}));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () => ({
  ReactQueryWrapperContext: jest
    .requireActual<typeof import("react")>("react")
    .createContext({}),
}));
jest.mock("next/navigation", () => ({
  usePathname: () => "/notifications",
  useRouter: () => ({}),
  useSearchParams: () => null,
}));
jest.mock("@tanstack/react-query", () => ({
  useMutation: () => ({ mutateAsync: jest.fn().mockResolvedValue(undefined) }),
}));
jest.mock("@/contexts/TitleContext", () => ({ useSetTitle: jest.fn() }));
jest.mock("@/components/notifications/NotificationsContext", () => ({
  useNotificationsContext: () => ({}),
}));
jest.mock("@/components/brain/my-stream/layout/LayoutContext", () => ({
  useLayout: () => ({ notificationsViewStyle: {} }),
}));
jest.mock("@/hooks/useNotificationsQuery", () => ({
  useNotificationsQuery: () => mockQuery(),
}));
jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: () => ({ hideNftPurchasing: false }),
}));
jest.mock("@/components/e2ee/legacy/useLegacyDmClosed", () => ({
  useLegacyDmClosed: () => false,
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiPostWithoutBodyAndResponse: jest.fn(),
}));

it("warns once after a 15-second stall and shows the feed when the retry succeeds", async () => {
  jest.useFakeTimers();
  try {
    const refetch = jest.fn().mockResolvedValue(undefined);
    const pending = {
      items: [],
      rawItems: [],
      error: null,
      isFetching: true,
      isSuccess: false,
      isInitialQueryDone: false,
      refetch,
    };
    mockQuery.mockReturnValue(pending);
    const { result, rerender } = renderHook(useNotificationsController);
    await act(() => jest.advanceTimersByTimeAsync(14_999));
    expect(result.current.contentState.showLoader).toBe(true);
    expect(result.current.contentState.showErrorState).toBe(false);
    expect(mockToast).not.toHaveBeenCalled();

    await act(() => jest.advanceTimersByTimeAsync(1));
    expect(result.current.contentState).toMatchObject({
      showLoader: false,
      showErrorState: true,
      resolvedErrorMessage: LOAD_TIMEOUT_MESSAGE,
    });
    expect(mockToast).toHaveBeenCalledWith({
      message: LOAD_TIMEOUT_MESSAGE,
      type: "warning",
    });
    rerender();
    expect(mockToast).toHaveBeenCalledTimes(1);

    act(() => result.current.handlers.handleRetry());
    expect(refetch).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledWith({ cancelRefetch: true });
    expect(result.current.contentState.showLoader).toBe(true);

    const rows = [{ id: 101, cause: "DROP_REPLIED" }];
    mockQuery.mockReturnValue({
      ...pending,
      items: rows,
      rawItems: rows,
      isFetching: false,
      isSuccess: true,
      isInitialQueryDone: true,
    });
    rerender();
    expect(result.current.contentState).toMatchObject({
      showLoader: false,
      showErrorState: false,
      showNoItems: false,
    });
    expect(result.current.items).toEqual(rows);
    expect(mockToast).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it("uses the localized navigation labels for every notification title segment", async () => {
  await loadLocaleMessages("de-DE");
  expect(getNotificationsTitle("en-US")).toBe(
    "Notifications | My Stream | Brain"
  );
  expect(getNotificationsTitle("de-DE")).toBe(
    "Benachrichtigungen | Mein Stream | Brain"
  );
});
