import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import PushNotificationSettings from "@/components/header/PushNotificationSettings";

let mockRestricted = true;
const mockStorefront = jest.fn();
const mockPlatform = jest.fn();
const mockBrowserAppEnvironment = jest.fn();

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
  commonApiFetch: async () => ({
    identity_subscribed: true,
    subscription_coverage: true,
  }),
  commonApiPut: jest.fn(),
}));
jest.mock("@/components/mobile-wrapper-dialog/MobileWrapperDialog", () => ({
  __esModule: true,
  default: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));

beforeEach(() => {
  mockBrowserAppEnvironment.mockReturnValue({ hostname: "staging.6529.io" });
  mockPlatform.mockReturnValue({ isCapacitor: true, isIos: true });
  mockStorefront.mockClear();
  mockStorefront.mockReturnValue({ countryCode: "USA", status: "available" });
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

it.each([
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
    expect(screen.getByRole("status")).toHaveTextContent(label);
    expect(await screen.findByText("New Follows")).toBeInTheDocument();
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
