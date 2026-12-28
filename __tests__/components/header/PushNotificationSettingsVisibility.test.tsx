import { act, render, screen, waitFor } from "@testing-library/react";
import { saveLanguagePreference } from "@/i18n/languagePreference";
import { loadLocaleMessages, t } from "@/i18n/messages";
import { commonApiFetch } from "@/services/api/common-api";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import PushNotificationSettings from "@/components/header/PushNotificationSettings";

let mockRestricted = true;
const mockStorefront = jest.fn();
const mockPlatform = jest.fn();
const mockBrowserAppEnvironment = jest.fn();
const mockCheckPushPermission = jest.fn();
const mockCanOpenSettings = jest.fn();
const mockOpenSettings = jest.fn();

jest.mock("@capacitor/core", () => {
  const actual = jest.requireActual("@capacitor/core");
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isPluginAvailable: (name: string) =>
        name === "NotificationSettings" && mockCanOpenSettings(),
    },
    registerPlugin: (name: string) =>
      name === "NotificationSettings"
        ? { open: mockOpenSettings }
        : actual.registerPlugin(name),
  };
});
jest.mock("@capacitor/push-notifications", () => ({
  PushNotifications: { checkPermissions: () => mockCheckPushPermission() },
}));

jest.mock("@/config/appEnvironment", () => ({
  getBrowserAppEnvironment: () => mockBrowserAppEnvironment(),
}));
jest.mock("@/hooks/useAppStorefront", () => ({
  useAppStorefront: () => mockStorefront(),
}));
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => mockPlatform(),
}));
jest.mock("@/hooks/useNftPurchasingVisibility", () => ({
  useNftPurchasingVisibility: () => ({ hideNftPurchasing: mockRestricted }),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ setToast: jest.fn() }),
}));
jest.mock("@/components/notifications/stable-device-id", () => ({
  getStableDeviceId: async () => "test-device",
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: jest.fn(async () => ({
    identity_subscribed: true,
    subscription_coverage: true,
  })),
  commonApiPut: jest.fn(),
}));
jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => {
  mockBrowserAppEnvironment.mockReturnValue({ hostname: "staging.6529.io" });
  mockPlatform.mockReturnValue({
    isCapacitor: true,
    isIos: true,
    isActive: true,
  });
  mockCheckPushPermission.mockReset().mockResolvedValue({ receive: "granted" });
  mockCanOpenSettings.mockReturnValue(false);
  mockOpenSettings.mockReset().mockResolvedValue(undefined);
  mockStorefront.mockClear();
  mockStorefront.mockReturnValue({ countryCode: "USA", status: "available" });
});

it("keeps unsaved toggles and purchase restrictions across a language change", async () => {
  await loadLocaleMessages("es-ES");
  const user = userEvent.setup();
  mockRestricted = true;
  jest.mocked(commonApiFetch).mockClear();
  render(<PushNotificationSettings isOpen onClose={jest.fn()} />);
  const follows = await screen.findByLabelText("New Follows");
  expect(follows).toBeChecked();
  await user.click(screen.getByText("New Follows"));
  expect(follows).not.toBeChecked();
  try {
    act(() => saveLanguagePreference("es-ES"));
    const translated = t("es-ES", "interface.pushNewFollows");
    expect(screen.getByLabelText(translated)).not.toBeChecked();
    expect(
      screen.getByRole("button", {
        name: t("es-ES", "interface.pushSaveChanges"),
      })
    ).toBeEnabled();
    expect(
      screen.queryByText(t("es-ES", "interface.pushSubscriptionCoverage"))
    ).not.toBeInTheDocument();
    expect(commonApiFetch).toHaveBeenCalledTimes(1);
  } finally {
    act(() => saveLanguagePreference(null));
  }
});

it.each([true, false])(
  "preserves social settings and hides coverage only when restricted=%s",
  async (restricted) => {
    mockRestricted = restricted;
    render(<PushNotificationSettings isOpen onClose={jest.fn()} />);
    expect(await screen.findByText("New Follows")).toBeInTheDocument();
    expect(screen.queryByText("Subscription Coverage") !== null).toBe(
      !restricted
    );
  }
);

it.each<[string | null, string, string]>([
  ["USA", "available", "App Store storefront: USA"],
  ["CYP", "available", "App Store storefront: CYP"],
  [null, "loading", "Reading App Store storefront…"],
  [null, "unavailable", "App Store storefront unavailable"],
  [null, "unsupported", "App Store storefront unavailable"],
])(
  "shows the storefront on iOS staging for %s (%s)",
  async (countryCode, status, label) => {
    mockStorefront.mockReturnValue({ countryCode, status });
    render(<PushNotificationSettings isOpen onClose={jest.fn()} />);
    expect(screen.getByText(label)).toHaveRole("status");
    expect(await screen.findByText("New Follows")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(label);
  }
);

it.each([
  {
    platform: "production iOS",
    hostname: "6529.io",
    isCapacitor: true,
    isIos: true,
  },
  {
    platform: "Android staging",
    hostname: "staging.6529.io",
    isCapacitor: true,
    isIos: false,
  },
  {
    platform: "browser on staging",
    hostname: "staging.6529.io",
    isCapacitor: false,
    isIos: false,
  },
  {
    platform: "iOS on personal staging",
    hostname: "prxtstaging.6529.io",
    isCapacitor: true,
    isIos: true,
  },
])(
  "omits the storefront on $platform",
  async ({ hostname, isCapacitor, isIos }) => {
    mockBrowserAppEnvironment.mockReturnValue({ hostname });
    mockPlatform.mockReturnValue({ isCapacitor, isIos });
    render(<PushNotificationSettings isOpen onClose={jest.fn()} />);
    expect(await screen.findByText("New Follows")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(mockStorefront).not.toHaveBeenCalled();
  }
);

it("opens iOS notification settings and clears the notice after permission returns", async () => {
  mockBrowserAppEnvironment.mockReturnValue({ hostname: "6529.io" });
  mockCanOpenSettings.mockReturnValue(true);
  mockCheckPushPermission.mockResolvedValue({ receive: "denied" });
  const props = { isOpen: true, onClose: jest.fn() };
  const { rerender } = render(<PushNotificationSettings {...props} />);
  await userEvent.click(
    await screen.findByRole("button", { name: "Open Notification Settings" })
  );
  expect(mockOpenSettings).toHaveBeenCalledTimes(1);

  mockPlatform.mockReturnValue({
    isCapacitor: true,
    isIos: true,
    isActive: false,
  });
  rerender(<PushNotificationSettings {...props} />);
  mockCheckPushPermission.mockResolvedValue({ receive: "granted" });
  mockPlatform.mockReturnValue({
    isCapacitor: true,
    isIos: true,
    isActive: true,
  });
  rerender(<PushNotificationSettings {...props} />);
  await waitFor(() =>
    expect(
      screen.queryByText("Notifications are off in iOS Settings.")
    ).not.toBeInTheDocument()
  );
});

it("offers manual instructions on iOS builds without the Settings bridge", async () => {
  mockCheckPushPermission.mockResolvedValue({ receive: "denied" });
  render(<PushNotificationSettings isOpen onClose={jest.fn()} />);
  expect(
    await screen.findByText(/turn on Allow Notifications/)
  ).toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Open Notification Settings" })
  ).not.toBeInTheDocument();
  expect(mockOpenSettings).not.toHaveBeenCalled();
});
