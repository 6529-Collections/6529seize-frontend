import { act, render, screen } from "@testing-library/react";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import WebSidebar from "@/components/layout/sidebar/WebSidebar";
import { useHasHydrated } from "@/hooks/useHasHydrated";
import useIsConstrainedNetwork from "@/hooks/useIsConstrainedNetwork";

jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: jest.fn() }));
jest.mock("next/navigation", () => ({ usePathname: () => "/museum" }));
jest.mock("@/hooks/useIsConstrainedNetwork", () => ({
  __esModule: true,
  default: jest.fn(),
}));
jest.mock("@/hooks/useDeviceInfo", () => ({
  __esModule: true,
  default: () => ({
    isApp: false,
    isMobileDevice: false,
    isAppleMobile: false,
    hasTouchScreen: false,
  }),
}));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ connectedProfile: null }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));
jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: () => ({ profile: null }),
}));
jest.mock("@/hooks/useUnreadNotifications", () => ({
  useUnreadNotifications: () => ({ haveUnreadNotifications: false }),
}));
jest.mock("@/hooks/useIsTouchDevice", () => ({
  __esModule: true,
  default: () => false,
}));
jest.mock("@/components/layout/sidebar/WebSidebarNav", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/layout/sidebar/WavesWarmup", () => ({
  __esModule: true,
  default: () => <output aria-label="Warm Waves" />,
}));
jest.mock("@/components/layout/sidebar/WebSidebarHeader", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/layout/sidebar/WebSidebarUser", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/layout/sidebar/WebSidebarVersionUpdate", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/header/share/HeaderShare", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("@/components/header/header-search/HeaderSearchModal", () => ({
  __esModule: true,
  default: () => null,
}));
jest.mock("react-tooltip", () => ({ Tooltip: () => null }));

it.each([
  {
    signedIn: true,
    isMobile: false,
    constrained: false,
    hydrated: false,
    warm: 0,
  },
  { signedIn: true, isMobile: false, constrained: false, warm: 1 },
  { signedIn: false, isMobile: false, constrained: false, warm: 0 },
  { signedIn: true, isMobile: true, constrained: false, warm: 0 },
  { signedIn: true, isMobile: false, constrained: true, warm: 0 },
])(
  "warms Waves only for signed-in desktop readers on a good connection: %o",
  async ({ signedIn, isMobile, constrained, warm, hydrated = true }) => {
    jest.mocked(useHasHydrated).mockReturnValue(hydrated);
    jest.mocked(useSeizeConnectContext).mockReturnValue({
      address: undefined,
      hasValidWalletAuth: signedIn,
    } as unknown as ReturnType<typeof useSeizeConnectContext>);
    jest.mocked(useIsConstrainedNetwork).mockReturnValue(constrained);

    render(
      <WebSidebar
        isCollapsed={false}
        onToggle={jest.fn()}
        isMobile={isMobile}
        isOffcanvasOpen
        onCloseOffcanvas={jest.fn()}
        sidebarWidth="5rem"
      />
    );

    // The warm-up is a separate download, so let its import settle.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryAllByLabelText("Warm Waves")).toHaveLength(warm);
  }
);
