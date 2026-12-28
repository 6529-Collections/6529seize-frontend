import { render, screen } from "@testing-library/react";

import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";
import WebSidebar from "@/components/layout/sidebar/WebSidebar";
import useIsConstrainedNetwork from "@/hooks/useIsConstrainedNetwork";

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
  default: ({ warmWaves }: { readonly warmWaves?: boolean }) => (
    <output aria-label="Warm Waves">{String(warmWaves)}</output>
  ),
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
  { signedIn: true, isMobile: false, constrained: false, warm: "true" },
  { signedIn: false, isMobile: false, constrained: false, warm: "false" },
  { signedIn: true, isMobile: true, constrained: false, warm: "false" },
  { signedIn: true, isMobile: false, constrained: true, warm: "false" },
])(
  "warms Waves only for signed-in desktop readers on a good connection: %o",
  ({ signedIn, isMobile, constrained, warm }) => {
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

    expect(screen.getByLabelText("Warm Waves")).toHaveTextContent(warm);
  }
);
