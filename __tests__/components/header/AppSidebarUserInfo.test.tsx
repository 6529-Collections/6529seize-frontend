import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AppSidebarUserInfo from "@/components/header/AppSidebarUserInfo";
import React from "react";
import { ImageScale } from "@/helpers/image.helpers";
import {
  CDN_AVATAR_URL,
  getRequestedImageSrc,
  scaledAvatarPath,
} from "@/__tests__/utils/avatarSrc";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children, ...rest }: any) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

jest.mock("next/image", () => ({
  __esModule: true,
  default: (props: any) => <img {...props} alt={props.alt} />,
}));

jest.mock("@/components/header/AppSidebarUserStats", () => (props: any) => {
  return <div data-testid="stats">{JSON.stringify(props)}</div>;
});

jest.mock("@/components/user/utils/level/UserLevel", () => (props: any) => {
  return <div data-testid="level">{JSON.stringify(props)}</div>;
});

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));

jest.mock("@/components/auth/useConnectedWallet", () => ({
  useConnectedWallet: () => ({
    wallet: "0xdd19000000000000000000000000000000c0c045",
    isPending: false,
  }),
}));

jest.mock("@/components/auth/Auth", () => ({
  useAuth: jest.fn(),
}));

jest.mock("@/hooks/useIdentity", () => ({
  useIdentity: jest.fn(),
}));

const {
  useSeizeConnectContext,
} = require("@/components/auth/SeizeConnectContext");
const { useAuth } = require("@/components/auth/Auth");
const { useIdentity } = require("@/hooks/useIdentity");

function setup(options: any) {
  (useSeizeConnectContext as jest.Mock).mockReturnValue({
    address: options.address,
    isAuthenticated: !!options.address,
    hasValidWalletAuth: !!options.address,
    isConnected: options.isConnected ?? false,
    connectedAccountUnreadNotifications:
      options.connectedAccountUnreadNotifications ?? {},
    connectedAccounts: options.connectedAccounts ?? [],
    canAddConnectedAccount: options.canAddConnectedAccount ?? false,
    seizeConnectOpen: options.seizeConnectOpen ?? false,
    seizeAddConnectedAccount: jest.fn(),
    seizeSwitchConnectedAccount: jest.fn(),
  });
  (useAuth as jest.Mock).mockReturnValue({
    activeProfileProxy: options.activeProfileProxy,
    setToast: jest.fn(),
  });
  (useIdentity as jest.Mock).mockReturnValue({ profile: options.profile });
  return render(<AppSidebarUserInfo onNavigate={options.onNavigate} />);
}

describe("AppSidebarUserInfo", () => {
  afterEach(() => jest.clearAllMocks());

  it("shows a connected wallet that isn't the active profile's", () => {
    const hot = "0xbf6c000000000000000000000000000000002be0";
    setup({
      address: hot,
      profile: { handle: "maxand98", primary_wallet: hot, wallets: [] },
    });
    expect(screen.getByText("Connected wallet:")).toHaveTextContent(
      /^Connected wallet: 0xdd19/i
    );
    expect(
      screen.getByText("This wallet isn't one of the active profile's wallets.")
    ).toBeInTheDocument();
  });

  it("uses active profile proxy data when available", () => {
    const proxy = {
      created_by: {
        handle: "alice",
        pfp: "/alice.png",
        level: 5,
        tdh: 10,
        xtdh: 18,
        rep: 20,
      },
    };
    setup({ address: "0x123", activeProfileProxy: proxy, profile: null });

    expect(screen.getByAltText("alice's profile picture")).toHaveAttribute(
      "src",
      "/alice.png"
    );
    expect(screen.getByText("alice")).toBeInTheDocument();
    expect(screen.getByTestId("level")).toHaveTextContent('"level":5');
    const stats = JSON.parse(screen.getByTestId("stats").textContent as string);
    expect(stats.handle).toBe("alice");
    expect(stats.tdh).toBe(10);
    expect(stats).not.toHaveProperty("xtdh");
    expect(stats).not.toHaveProperty("xtdh_rate");
    expect(stats.rep).toBe(20);
    expect(stats.profileId).toBeNull();
    expect(
      screen.getByRole("link", { name: "Open alice profile" })
    ).toHaveAttribute("href", "/alice");
  });

  it("falls back to profile when no active proxy", () => {
    const profile = {
      id: "p1",
      handle: "bob",
      pfp: "/bob.png",
      level: 3,
      tdh: 4,
      rep: 5,
    };
    setup({ address: "0xabc", activeProfileProxy: null, profile });

    expect(screen.getByAltText("bob's profile picture")).toHaveAttribute(
      "src",
      "/bob.png"
    );
    expect(screen.getByText("bob")).toBeInTheDocument();
    expect(screen.getByTestId("level")).toHaveTextContent('"level":3');
    const stats = JSON.parse(screen.getByTestId("stats").textContent as string);
    expect(stats.handle).toBe("bob");
    expect(stats.tdh).toBe(4);
    expect(stats.rep).toBe(5);
    expect(stats.profileId).toBe("p1");
    expect(
      screen.getByRole("link", { name: "Open bob profile" })
    ).toHaveAttribute("href", "/bob");
  });

  it("requests the AUTOx50 derivative of a CDN profile picture", () => {
    setup({
      address: "0xabc",
      activeProfileProxy: null,
      profile: { id: "p1", handle: "bob", pfp: CDN_AVATAR_URL },
    });
    expect(
      getRequestedImageSrc(screen.getByAltText("bob's profile picture"))
    ).toContain(scaledAvatarPath(ImageScale.W_AUTO_H_50));
  });

  it("uses address when no profile data", () => {
    setup({ address: "0xabcdef1234", activeProfileProxy: null, profile: null });

    expect(screen.queryByAltText("pfp")).not.toBeInTheDocument();
    expect(screen.getByText("0xabcd")).toBeInTheDocument();
    const stats = JSON.parse(screen.getByTestId("stats").textContent as string);
    expect(stats.handle).toBe("0xabcdef1234");
    expect(stats.tdh).toBe(0);
    expect(stats.rep).toBe(0);
    expect(stats.profileId).toBeNull();
    expect(
      screen.getByRole("link", { name: "Open 0xabcd profile" })
    ).toHaveAttribute("href", "/0xabcdef1234");
  });

  it("navigates and calls onNavigate when profile summary is clicked", async () => {
    const onNavigate = jest.fn();
    setup({
      address: "0xabc",
      activeProfileProxy: null,
      profile: { handle: "bob" },
      onNavigate,
    });

    await userEvent.click(
      screen.getByRole("link", { name: "Open bob profile" })
    );
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("navigates when clicking handle text", async () => {
    const onNavigate = jest.fn();
    setup({
      address: "0xabc",
      activeProfileProxy: null,
      profile: { handle: "bob" },
      onNavigate,
    });

    await userEvent.click(screen.getByText("bob"));
    expect(onNavigate).toHaveBeenCalledTimes(1);
  });

  it("uses the user fallback when the profile label is blank", () => {
    setup({
      address: null,
      activeProfileProxy: null,
      profile: { handle: "   " },
    });

    expect(
      screen.getByRole("link", { name: "Open user profile" })
    ).toHaveAttribute("href", "/profile");
  });

  it("keeps level control outside profile link", () => {
    setup({
      address: "0xabc",
      activeProfileProxy: null,
      profile: { handle: "bob", level: 3 },
    });

    expect(screen.getByTestId("level").closest("a")).toBeNull();
  });
});
