import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import AppSidebar from "@/components/header/AppSidebar";
import { loadLocaleMessages } from "@/i18n/messages";
import type AppSidebarMenuItems from "@/components/header/AppSidebarMenuItems";
import { DEFAULT_DROP_FORGE_PERMISSIONS } from "../../helpers/dropForgePermissions";

let mockPathname = "/about";
jest.mock("next/navigation", () => ({ usePathname: () => mockPathname }));

let headerProps: any = null;
let connectProps: any = null;
let mockDropForgePermissions = { ...DEFAULT_DROP_FORGE_PERMISSIONS };

let mockMembershipAuth = {
  connectedProfile: null,
  isAuthenticated: false,
  fetchingProfile: false,
};
let mockConnectionState = "disconnected";
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ connectionState: mockConnectionState }),
}));

let mockModeratorAccess = {
  data: { moderator: false, has_open_reports: false, needs_review_count: 0 },
};

let mockTransactionsOn = false;
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: () => mockTransactionsOn,
}));

type AppSidebarMenuItemsProps = Parameters<typeof AppSidebarMenuItems>[0];
type SidebarMenu = AppSidebarMenuItemsProps["menu"];
type SidebarMenuItem = SidebarMenu[number];
type SidebarMenuChildren = NonNullable<SidebarMenuItem["children"]>;

let menuProps: AppSidebarMenuItemsProps | null = null;

jest.mock("@/components/header/AppSidebarHeader", () => (props: any) => {
  headerProps = props;
  return <div data-testid="header" />;
});
jest.mock(
  "@/components/header/AppSidebarMenuItems",
  () => (props: AppSidebarMenuItemsProps) => {
    menuProps = props;
    return <div data-testid="menu" />;
  }
);
jest.mock("@/components/header/AppUserConnect", () => (props: any) => {
  connectProps = props;
  return <div data-testid="connect" />;
});

jest.mock("@/components/app-wallets/AppWalletsContext");
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => mockMembershipAuth,
}));
jest.mock("@/hooks/useDropForgePermissions", () => ({
  useDropForgePermissions: () => mockDropForgePermissions,
}));
jest.mock("@/hooks/content-moderation/useContentModeratorAccess", () => ({
  useContentModeratorAccess: () => mockModeratorAccess,
}));
let mockIsIos = false;
jest.mock("@/hooks/useCapacitor", () => ({
  __esModule: true,
  default: () => ({ isIos: mockIsIos }),
}));

let optionalCookieConsentCountry: string | undefined = "US";
jest.mock("@/components/cookies/CookieConsentContext", () => ({
  useOptionalCookieConsent: () =>
    optionalCookieConsentCountry === undefined
      ? undefined
      : { country: optionalCookieConsentCountry },
}));

((describe) => {
  const {
    useAppWallets,
  } = require("@/components/app-wallets/AppWalletsContext");

  describe("AppSidebar", () => {
    const setCookieCountry = (nextCountry: string) => {
      optionalCookieConsentCountry = nextCountry;
    };

    const clearOptionalCookieConsent = () => {
      optionalCookieConsentCountry = undefined;
    };

    const getMenu = (): SidebarMenu => {
      if (menuProps === null) {
        throw new Error("AppSidebarMenuItems was not rendered.");
      }

      return menuProps.menu;
    };

    const getMenuItem = (label: string): SidebarMenuItem => {
      const item = getMenu().find((menuItem) => menuItem.label === label);
      if (item === undefined) {
        throw new Error(`Missing ${label} menu item.`);
      }

      return item;
    };

    const getMenuChildren = (label: string): SidebarMenuChildren => {
      const children = getMenuItem(label).children;
      if (children === undefined) {
        throw new Error(`Missing ${label} menu children.`);
      }

      return children;
    };

    const flattenMenuChildren = (
      children: SidebarMenuChildren
    ): SidebarMenuChildren =>
      children.flatMap((child) => [child, ...(child.children ?? [])]);

    const getChildGroup = (
      children: SidebarMenuChildren,
      label: string
    ): SidebarMenuItem => {
      const group = children.find((child) => child.label === label);
      if (group === undefined) {
        throw new Error(`Missing ${label} child group.`);
      }

      return group;
    };

    beforeEach(() => {
      mockMembershipAuth = {
        connectedProfile: null,
        isAuthenticated: false,
        fetchingProfile: false,
      };
      mockConnectionState = "disconnected";
      mockPathname = "/about";
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });
      headerProps = menuProps = connectProps = null;
      mockDropForgePermissions = { ...DEFAULT_DROP_FORGE_PERMISSIONS };
      mockModeratorAccess = {
        data: {
          moderator: false,
          has_open_reports: false,
          needs_review_count: 0,
        },
      };
      mockIsIos = false;
      mockTransactionsOn = false;
      setCookieCountry("US");
    });

    it("offers a language choice above the account controls", () => {
      render(<AppSidebar open={true} onClose={() => {}} />);
      const picker = screen.getByRole("button", {
        name: "Language English (US) Beta",
      });
      expect(picker).toHaveAttribute("aria-haspopup", "listbox");
      expect(
        picker.compareDocumentPosition(screen.getByTestId("connect")) &
          Node.DOCUMENT_POSITION_FOLLOWING
      ).toBeTruthy();
    });

    it("uses the selected language for drawer links and the navigation landmark", async () => {
      await loadLocaleMessages("es-ES");
      const languages = jest
        .spyOn(navigator, "languages", "get")
        .mockReturnValue(["es-ES"]);
      try {
        mockTransactionsOn = true;
        render(<AppSidebar open onClose={jest.fn()} />);
        expect(
          await screen.findByRole("navigation", {
            name: "Navegación principal",
          })
        ).toBeInTheDocument();
        expect(
          screen.getByRole("dialog", { name: "Barra lateral principal" })
        ).toBeInTheDocument();
        expect(getMenuItem("Museo").path).toBe("/museum/network");
        expect(getMenuItem("MD").path).toBe("/messages");
        expect(getMenuItem("Unirse a 6529").path).toBe("/join-6529");
        expect(getMenuItem("Transacciones").path).toBe("/transactions");
        expect(getMenuItem("Acerca de").menuId).toBe("about");
        expect(getMenuChildren("Acerca de")).toContainEqual(
          expect.objectContaining({
            label: "Red y reputación",
            menuId: "networkReputation",
          })
        );
      } finally {
        languages.mockRestore();
      }
    });

    it("puts Transactions after 6529 AI only where the build has the page", () => {
      render(<AppSidebar open onClose={jest.fn()} />);
      expect(getMenu().map((item) => item.label)).not.toContain("Transactions");
    });

    it("links Transactions after 6529 AI where the build has the page", () => {
      mockTransactionsOn = true;
      mockPathname = "/transactions/claim";
      render(<AppSidebar open onClose={jest.fn()} />);
      const labels = getMenu().map((item) => item.label);
      expect(labels.indexOf("Transactions")).toBe(
        labels.indexOf("6529 AI") + 1
      );
      expect(getMenuItem("Transactions")).toMatchObject({
        path: "/transactions",
        active: true,
      });
    });

    it.each([false, true])(
      "uses the same membership slot in native iOS and Android menus (iOS=%s)",
      (isIos) => {
        mockIsIos = isIos;
        mockConnectionState = "connected";
        mockMembershipAuth.isAuthenticated = true;
        mockPathname = "/validator/status";
        render(<AppSidebar open onClose={jest.fn()} />);
        expect(
          getMenu()
            .slice(0, 7)
            .map((item) => item.label)
        ).toEqual([
          "NFTs",
          "Museum",
          "Waves",
          "DMs",
          "Validator",
          "6529 AI",
          "About",
        ]);
        expect(getMenuItem("Validator")).toMatchObject({
          path: "/validator",
          pending: false,
          active: true,
        });
      }
    );

    it("keeps a pending menu row during profile restoration", () => {
      mockConnectionState = "connected";
      mockMembershipAuth.fetchingProfile = true;
      render(<AppSidebar open onClose={jest.fn()} />);
      expect(getMenuItem("Join 6529")).toMatchObject({
        path: "/join-6529",
        pending: true,
      });
    });

    it("renders the menu IA with App Wallets under About when supported and handles close", () => {
      const onClose = jest.fn();
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: true,
      });
      render(<AppSidebar open={true} onClose={onClose} />);
      expect(getMenu().map((item) => item.label)).toEqual([
        "NFTs",
        "Museum",
        "Waves",
        "DMs",
        "Join 6529",
        "6529 AI",
        "About",
      ]);
      expect(getMenu()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ label: "DMs", path: "/messages" }),
          expect.objectContaining({
            label: "Museum",
            path: "/museum/network",
          }),
          expect.objectContaining({
            label: "Join 6529",
            path: "/join-6529",
          }),
          expect.objectContaining({ label: "6529 AI", path: "/ai" }),
        ])
      );
      expect(getMenuItem("Museum").children).toBeUndefined();
      expect(getMenuChildren("NFTs")).toEqual([
        { label: "Collect", path: "/collect" },
        { label: "The Memes", path: "/the-memes" },
        { label: "6529 Gradient", path: "/6529-gradient" },
        { label: "NextGen", path: "/nextgen" },
        { label: "Meme Lab", path: "/meme-lab" },
        { label: "ReMemes", path: "/rememes" },
        { label: "6529 Stream", path: "/stream" },
        { label: "NFT Activity", path: "/nft-activity" },
        { label: "Memes Calendar", path: "/meme-calendar" },
      ]);
      expect(getMenuChildren("Waves")).toEqual([
        { label: "Waves", path: "/waves" },
        { label: "Discover Waves", path: "/discover" },
      ]);
      const aboutChildren = getMenuChildren("About");
      expect(aboutChildren).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ label: "Overview", section: true }),
          expect.objectContaining({
            label: "Collections & Minting",
            section: true,
          }),
          expect.objectContaining({
            label: "Network & Reputation",
            section: true,
          }),
          expect.objectContaining({
            label: "Safe Collecting",
            section: true,
          }),
          expect.objectContaining({
            label: "Data & Developer Tools",
            section: true,
          }),
          expect.objectContaining({ label: "Legal", section: true }),
        ])
      );
      // 6529 Explained is the About flyout's first row (MAP.md 1.1).
      expect(aboutChildren.slice(0, 4)).toEqual([
        { label: "6529 Explained", path: "/explained" },
        { label: "Overview", path: "/about" },
        expect.objectContaining({ label: "Overview", section: true }),
        expect.objectContaining({
          label: "Collections & Minting",
          section: true,
        }),
      ]);
      expect(
        getChildGroup(aboutChildren, "Collections & Minting").children
      ).toEqual([
        { label: "About The Memes", path: "/about/the-memes" },
        { label: "Subscription Minting", path: "/about/subscriptions" },
        { label: "Meme Lab", path: "/about/meme-lab" },
        { label: "6529 Gradient", path: "/about/6529-gradient" },
        { label: "Minting", path: "/about/minting" },
        { label: "GDRC", path: "/about/gdrc1" },
      ]);
      expect(
        getChildGroup(aboutChildren, "Network & Reputation").children
      ).toEqual(
        expect.arrayContaining([
          { label: "Identities", path: "/network" },
          { label: "Wave Score", path: "/network/wave-score" },
          { label: "Network Nerd", path: "/network/nerd" },
          {
            label: "TDH: versions and boosts",
            path: "/network/tdh/historic-boosts",
          },
        ])
      );
      expect(
        flattenMenuChildren(aboutChildren).some(
          (item) => item.path === "/network/prenodes"
        )
      ).toBe(false);
      expect(
        flattenMenuChildren(aboutChildren).some(
          (item) => item.path === "/xtdh" || item.path === "/network/xtdh"
        )
      ).toBe(false);
      expect(getChildGroup(aboutChildren, "Safe Collecting").children).toEqual(
        expect.arrayContaining([
          { label: "Safe Collecting", path: "/safe-collecting" },
          { label: "App Wallets", path: "/tools/app-wallets" },
          { label: "Primary Address", path: "/about/primary-address" },
        ])
      );
      expect(
        getChildGroup(aboutChildren, "Data & Developer Tools").children
      ).toEqual(
        expect.arrayContaining([
          { label: "Open Data", path: "/open-data" },
          { label: "ReMemes Data", path: "/open-data/rememes" },
          { label: "Team Data", path: "/open-data/team" },
        ])
      );
      headerProps.onClose();
      expect(onClose).toHaveBeenCalled();
      connectProps.onNavigate();
      expect(onClose).toHaveBeenCalledTimes(2);
    });

    it("starts sign-out only after the sidebar closes", async () => {
      const onClose = jest.fn();
      const signOut = jest.fn();
      const { rerender } = render(<AppSidebar open onClose={onClose} />);

      await waitFor(() => {
        expect(document.querySelector("[data-transition]")).toBeNull();
      });
      connectProps.onSignOut(signOut);
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(signOut).not.toHaveBeenCalled();

      rerender(<AppSidebar open={false} onClose={onClose} />);
      await waitFor(() => {
        expect(screen.queryByTestId("connect")).not.toBeInTheDocument();
        expect(signOut).toHaveBeenCalledTimes(1);
      });
    });

    it("discards a queued sign-out if the sidebar reopens during the close", async () => {
      const onClose = jest.fn();
      const signOut = jest.fn();
      const { rerender } = render(<AppSidebar open onClose={onClose} />);

      await waitFor(() => {
        expect(document.querySelector("[data-transition]")).toBeNull();
      });
      connectProps.onSignOut(signOut);
      rerender(<AppSidebar open={false} onClose={onClose} />);
      rerender(<AppSidebar open onClose={onClose} />);

      await waitFor(() => {
        expect(document.querySelector("[data-transition]")).toBeNull();
      });
      rerender(<AppSidebar open={false} onClose={onClose} />);
      await waitFor(() => {
        expect(screen.queryByTestId("connect")).not.toBeInTheDocument();
      });
      expect(signOut).not.toHaveBeenCalled();
    });

    it("adds Drop Forge as a gated top-level row after About", () => {
      mockDropForgePermissions = {
        ...DEFAULT_DROP_FORGE_PERMISSIONS,
        canAccessLanding: true,
      };
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: true,
      });

      render(<AppSidebar open={true} onClose={() => {}} />);

      expect(getMenu().map((item) => item.label)).toEqual([
        "NFTs",
        "Museum",
        "Waves",
        "DMs",
        "Join 6529",
        "6529 AI",
        "About",
        "Drop Forge",
      ]);
      expect(getMenuItem("Drop Forge")).toEqual(
        expect.objectContaining({
          label: "Drop Forge",
          path: "/drop-forge",
        })
      );
      expect(getMenuChildren("About")).toEqual(
        expect.not.arrayContaining([
          expect.objectContaining({ label: "Drop Forge" }),
        ])
      );
    });

    it("adds WatchTower with the open-report indicator for moderators", () => {
      mockModeratorAccess = {
        data: {
          moderator: true,
          has_open_reports: false,
          needs_review_count: 1,
        },
      };
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });

      render(<AppSidebar open={true} onClose={() => {}} />);

      expect(getMenuItem("WatchTower")).toEqual(
        expect.objectContaining({
          path: "/content-moderation",
          hasIndicator: true,
          indicatorLabel: "Cases need manual review",
        })
      );
    });

    it("places WatchTower after Drop Forge when both are available", () => {
      mockDropForgePermissions = {
        ...DEFAULT_DROP_FORGE_PERMISSIONS,
        canAccessLanding: true,
      };
      mockModeratorAccess = {
        data: {
          moderator: true,
          has_open_reports: false,
          needs_review_count: 0,
        },
      };
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });

      render(<AppSidebar open={true} onClose={() => {}} />);

      expect(
        getMenu()
          .slice(-2)
          .map((item) => item.label)
      ).toEqual(["Drop Forge", "WatchTower"]);
    });

    it("omits App Wallets when unsupported", () => {
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });
      render(<AppSidebar open={true} onClose={() => {}} />);
      expect(flattenMenuChildren(getMenuChildren("About"))).toEqual(
        expect.not.arrayContaining([
          expect.objectContaining({ label: "App Wallets" }),
        ])
      );
    });

    it("renders nothing when closed", () => {
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });
      const { queryByTestId } = render(
        <AppSidebar open={false} onClose={() => {}} />
      );
      expect(queryByTestId("menu")).toBeNull();
    });

    it("hides subscriptions in the About submenu for restricted iOS users", () => {
      mockIsIos = true;
      setCookieCountry("DE");
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });

      render(<AppSidebar open={true} onClose={() => {}} />);

      const aboutChildren = getMenuChildren("About");
      expect(flattenMenuChildren(aboutChildren)).toEqual(
        expect.not.arrayContaining([
          expect.objectContaining({ label: "Subscription Minting" }),
        ])
      );
      expect(flattenMenuChildren(aboutChildren)).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ label: "About The Memes" }),
          expect.objectContaining({ label: "Meme Lab" }),
        ])
      );
    });

    it("hides purchase navigation on iOS without the optional consent provider", () => {
      mockIsIos = true;
      clearOptionalCookieConsent();
      (useAppWallets as jest.Mock).mockReturnValue({
        appWalletsSupported: false,
      });

      render(<AppSidebar open={true} onClose={() => {}} />);

      expect(getMenuChildren("NFTs")).not.toContainEqual({
        label: "Collect",
        path: "/collect",
      });
      expect(flattenMenuChildren(getMenuChildren("About"))).toEqual(
        expect.not.arrayContaining([
          expect.objectContaining({ label: "Subscription Minting" }),
        ])
      );
    });
  });
})(describe);
