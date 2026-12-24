import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import { withoutLocaleDictionary } from "@/__tests__/utils/withoutLocaleDictionary";
import { t } from "@/i18n/messages";
import { fireEvent, render, screen, within } from "@testing-library/react";
import UserPageIdentityStatementsConsolidatedAddresses from "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddresses";
import { AuthContext, type AuthContextType } from "@/components/auth/Auth";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import type { ConsolidationLimits } from "@/helpers/consolidationPolicy";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import type { ApiProfileProxy } from "@/generated/models/ApiProfileProxy";

let mockLimits: ConsolidationLimits | null = {
  maxWallets: 4,
  ungatedMaxWallets: 3,
};

jest.mock("@/hooks/useConsolidationPolicy", () => ({
  useConsolidationPolicy: () => ({ limits: mockLimits }),
}));

let mockIsOwner = true;
let mockAddress: string | undefined = "0x2";

jest.mock(
  "@/components/user/identity/statements/consolidated-addresses/UserPageIdentityStatementsConsolidatedAddressesItem",
  () => (props: any) => (
    <li data-testid={`item-${props.address.wallet}`}>
      <button onClick={props.onToggleOpen}>
        toggle-{props.address.wallet}
      </button>
      <span data-testid={`state-${props.address.wallet}`}>
        {props.isOpen ? "open" : "closed"}
      </span>
      {props.address.wallet}
    </li>
  )
);
jest.mock("@/components/user/utils/icons/EthereumIcon", () => () => <div />);
jest.mock("next/link", () => ({
  __esModule: true,
  default: (props: any) => <a {...props}>{props.children}</a>,
}));
jest.mock("@tanstack/react-query", () => ({ useQueries: () => [] }));
jest.mock("@/helpers/Helpers", () => ({
  amIUser: () => mockIsOwner,
  formatNumberWithCommasOrDash: (x: number) => String(x),
  createPossessionStr:
    jest.requireActual("@/helpers/Helpers").createPossessionStr,
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({ address: mockAddress }),
}));

describe("UserPageIdentityStatementsConsolidatedAddresses", () => {
  beforeEach(() => {
    mockLimits = { maxWallets: 4, ungatedMaxWallets: 3 };
    mockIsOwner = true;
    mockAddress = "0x2";
  });

  const profile: ApiIdentity = {
    handle: "alice",
    primary_wallet: null,
    wallets: [
      { wallet: "0x1", tdh: 1 } as any,
      { wallet: "0x2", tdh: 2 } as any,
    ],
  } as any;

  it.each([
    ["prxt0", "prxt0's Wallet"],
    ["James", "James' Wallet"],
    ["A".repeat(100), `${"A".repeat(100)}'s Wallet`],
    [null, "Wallet"],
    ["", "Wallet"],
  ] as const)(
    "uses the viewed profile identity %s for a single-address wallet",
    (handle, heading) => {
      mockIsOwner = false;
      render(
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={{
            ...profile,
            handle,
            wallets: [profile.wallets![0]!],
          }}
        />
      );
      expect(
        screen.getByRole("heading", { name: heading })
      ).toBeInTheDocument();
      expect(screen.getByText("1 of 4 addresses")).toBeInTheDocument();
    }
  );

  it.each(SUPPORTED_LOCALES)("uses localized wallet copy for %s", (locale) => {
    const languages = jest
      .spyOn(navigator, "languages", "get")
      .mockReturnValue([locale]);
    try {
      render(
        <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
      );
      expect(
        screen.getByRole("heading", {
          name: t(locale, "user.profile.identity.statements.walletHeading", {
            name:
              locale === "en-US" || locale === "en-GB" ? "alice's" : "alice",
          }),
        })
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          t(locale, "user.profile.identity.statements.walletCount", {
            count: 2,
            limit: 4,
          })
        )
      ).toBeInTheDocument();
    } finally {
      languages.mockRestore();
    }
  });

  it("uses a standalone wallet title without a handle and honors an explicit title", () => {
    const renderWallet = (heading?: string) => (
      <RouteLanguageContext.Provider value="fr-FR">
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={{ ...profile, handle: null }}
          heading={heading}
        />
      </RouteLanguageContext.Provider>
    );
    const { rerender } = render(renderWallet());
    expect(
      screen.getByRole("heading", { name: "Portefeuille" })
    ).toBeInTheDocument();
    rerender(renderWallet("Adresse principale"));
    expect(
      screen.getByRole("heading", { name: "Adresse principale" })
    ).toBeInTheDocument();
  });

  it("uses the English wallet possessive when a translation is unavailable", async () => {
    await withoutLocaleDictionary(() => {
      render(
        <RouteLanguageContext.Provider value="fr-FR">
          <UserPageIdentityStatementsConsolidatedAddresses
            profile={{ ...profile, handle: "James" }}
          />
        </RouteLanguageContext.Provider>
      );
      expect(
        screen.getByRole("heading", { name: "James' Wallet" })
      ).toBeInTheDocument();
    });
  });

  it("does not flash a bare count before limits load, and keeps the viewed count current", () => {
    mockLimits = null;
    const { rerender } = render(
      <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
    );
    const header = screen.getByRole("heading", {
      name: "alice's Wallet",
    }).parentElement!;
    expect(header).toHaveTextContent(/^alice's Wallet$/);
    expect(screen.getByRole("list").children).toHaveLength(2);
    expect(
      screen.getByRole("link", { name: "Wallet Checker" })
    ).toBeInTheDocument();

    mockLimits = { maxWallets: 4, ungatedMaxWallets: 3 };
    rerender(
      <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
    );
    expect(screen.getByText("2 of 4 addresses")).toBeInTheDocument();

    rerender(
      <UserPageIdentityStatementsConsolidatedAddresses
        profile={{
          ...profile,
          handle: "prxt0",
          wallets: [profile.wallets![0]!],
        }}
      />
    );
    expect(
      screen.getByRole("heading", { name: "prxt0's Wallet" })
    ).toBeInTheDocument();
    expect(screen.getByText("1 of 4 addresses")).toBeInTheDocument();
    expect(screen.queryByText("2 of 4 addresses")).not.toBeInTheDocument();

    mockLimits = null;
    rerender(
      <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
    );
    expect(header).toHaveTextContent(/^alice's Wallet$/);
  });

  it("uses the policy maximum instead of hardcoding four", () => {
    mockLimits = { maxWallets: 6, ungatedMaxWallets: 3 };
    render(
      <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
    );
    expect(screen.getByText("2 of 6 addresses")).toBeInTheDocument();
  });

  it.each([[], undefined])(
    "omits the count when wallet data is empty or unavailable",
    (wallets) => {
      const viewedProfile = { ...profile };
      if (wallets) {
        viewedProfile.wallets = wallets;
      } else {
        delete viewedProfile.wallets;
      }
      render(
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={viewedProfile}
        />
      );
      expect(
        screen.getByRole("heading", { name: "alice's Wallet" }).parentElement
      ).toHaveTextContent(/^alice's Wallet$/);
      expect(screen.getByRole("list").children).toHaveLength(0);
    }
  );

  it("links owners to the guided consolidation flow and shows the wallet count", () => {
    render(
      <AuthContext.Provider
        value={{ activeProfileProxy: null } as AuthContextType}
      >
        <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("button", { name: "About identity statements" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "alice's Wallet" })
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Consolidated Addresses")
    ).not.toBeInTheDocument();
    expect(
      document.querySelector('[data-tooltip-id="statements-help"]')
    ).toBeNull();
    expect(
      screen.getByRole("link", { name: "Add another wallet" })
    ).toHaveAttribute("href", "/safe-collecting/build-consolidation");
    expect(
      screen.getByText(
        "Link another wallet you control. Your NFTs stay in their wallets."
      )
    ).toBeInTheDocument();
    expect(screen.getByText("2 of 4 addresses")).toBeInTheDocument();
    expect(
      screen.queryByText("This consolidation has the maximum of 4 wallets.")
    ).not.toBeInTheDocument();
  });

  it("still offers a fourth wallet when the profile already has three", () => {
    render(
      <AuthContext.Provider
        value={{ activeProfileProxy: null } as AuthContextType}
      >
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={{
            ...profile,
            wallets: [
              ...profile.wallets!,
              { wallet: "0x3", display: "c.eth", tdh: 3 },
            ],
          }}
        />
      </AuthContext.Provider>
    );
    expect(screen.getByText("3 of 4 addresses")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Add another wallet" })
    ).toHaveAttribute("href", "/safe-collecting/build-consolidation");
  });

  it("replaces the wallet entry with a limit note at four wallets", () => {
    const fullProfile = {
      ...profile,
      wallets: [
        { wallet: "0x1", tdh: 1 },
        { wallet: "0x2", tdh: 2 },
        { wallet: "0x3", tdh: 3 },
        { wallet: "0x4", tdh: 4 },
      ],
    } as ApiIdentity;
    render(
      <AuthContext.Provider
        value={{ activeProfileProxy: null } as AuthContextType}
      >
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={fullProfile}
        />
      </AuthContext.Provider>
    );

    expect(screen.getByText("4 of 4 addresses")).toBeInTheDocument();
    const walletRows = within(screen.getByRole("list")).getAllByRole(
      "listitem"
    );
    expect(walletRows).toHaveLength(4);
    for (const wallet of fullProfile.wallets!) {
      expect(
        within(screen.getByRole("list")).getByTestId(`item-${wallet.wallet}`)
      ).toBeInTheDocument();
    }
    fireEvent.click(screen.getByRole("button", { name: "toggle-0x4" }));
    expect(screen.getByTestId("state-0x4")).toHaveTextContent("open");
    expect(
      screen.queryByRole("link", { name: "Add another wallet" })
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("This consolidation has the maximum of 4 wallets.")
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Wallet Checker" })
    ).toBeInTheDocument();
  });

  it("shows the limit note only to the owner", () => {
    mockIsOwner = false;
    const fullProfile = {
      ...profile,
      wallets: [
        { wallet: "0x1", tdh: 1 },
        { wallet: "0x2", tdh: 2 },
        { wallet: "0x3", tdh: 3 },
        { wallet: "0x4", tdh: 4 },
      ],
    } as ApiIdentity;
    render(
      <AuthContext.Provider
        value={{ activeProfileProxy: null } as AuthContextType}
      >
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={fullProfile}
        />
      </AuthContext.Provider>
    );

    expect(screen.getByText("4 of 4 addresses")).toBeInTheDocument();
    expect(
      within(screen.getByRole("list")).getAllByRole("listitem")
    ).toHaveLength(4);
    expect(screen.getByTestId("item-0x4")).toBeInTheDocument();
    expect(
      screen.queryByText("This consolidation has the maximum of 4 wallets.")
    ).not.toBeInTheDocument();
  });

  it.each(["visitor", "disconnected", "proxy"] as const)(
    "hides the wallet entry for a %s while keeping Wallet Checker",
    (viewer) => {
      mockIsOwner = viewer === "proxy";
      mockAddress = viewer === "disconnected" ? undefined : "0x2";
      const activeProfileProxy =
        viewer === "proxy" ? ({ id: "proxy" } as ApiProfileProxy) : null;
      render(
        <AuthContext.Provider value={{ activeProfileProxy } as AuthContextType}>
          <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
        </AuthContext.Provider>
      );

      expect(
        screen.getByRole("heading", { name: "alice's Wallet" })
      ).toBeInTheDocument();
      expect(screen.getByText("2 of 4 addresses")).toBeInTheDocument();
      expect(
        screen.queryByRole("link", { name: "Add another wallet" })
      ).not.toBeInTheDocument();
      expect(
        screen.queryByText(
          "Link another wallet you control. Your NFTs stay in their wallets."
        )
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("link", { name: "Wallet Checker" })
      ).toBeInTheDocument();
    }
  );

  it("sorts wallets and sets wallet checker link", () => {
    render(
      <AuthContext.Provider value={{ activeProfileProxy: null } as any}>
        <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
      </AuthContext.Provider>
    );
    const firstItem = screen.getByTestId("item-0x2");
    expect(firstItem).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Wallet Checker" })
    ).toHaveAttribute("href", "/safe-collecting/wallet-checker?address=0x2");
  });

  it("omits wallet actions when the profile has no wallets", () => {
    render(
      <AuthContext.Provider value={{ activeProfileProxy: null } as any}>
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={{ ...profile, wallets: [] }}
        />
      </AuthContext.Provider>
    );

    expect(
      screen.queryByRole("link", { name: "Wallet Checker" })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Add another wallet" })
    ).not.toBeInTheDocument();
  });

  it("keeps a single row expanded at a time", () => {
    render(
      <AuthContext.Provider value={{ activeProfileProxy: null } as any}>
        <UserPageIdentityStatementsConsolidatedAddresses profile={profile} />
      </AuthContext.Provider>
    );

    expect(screen.getByTestId("state-0x1")).toHaveTextContent("closed");
    expect(screen.getByTestId("state-0x2")).toHaveTextContent("closed");

    fireEvent.click(screen.getByRole("button", { name: "toggle-0x2" }));
    expect(screen.getByTestId("state-0x2")).toHaveTextContent("open");
    expect(screen.getByTestId("state-0x1")).toHaveTextContent("closed");

    fireEvent.click(screen.getByRole("button", { name: "toggle-0x1" }));
    expect(screen.getByTestId("state-0x1")).toHaveTextContent("open");
    expect(screen.getByTestId("state-0x2")).toHaveTextContent("closed");

    fireEvent.click(screen.getByRole("button", { name: "toggle-0x1" }));
    expect(screen.getByTestId("state-0x1")).toHaveTextContent("closed");
  });

  it.each([
    ["loaded", { maxWallets: 4, ungatedMaxWallets: 3 }],
    ["not loaded", null],
  ] as const)(
    "shows a given count in place of the limit, with the limits %s",
    (_state, limits) => {
      mockLimits = limits;
      mockIsOwner = false;
      render(
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={profile}
          countLabel="2 wallets"
        />
      );
      expect(screen.getByText("2 wallets")).toBeInTheDocument();
      expect(screen.queryByText(/addresses$/)).not.toBeInTheDocument();
    }
  );

  it.each([
    ["loaded", { maxWallets: 4, ungatedMaxWallets: 3 }, "2 of 4 addresses"],
    ["not loaded", null, null],
  ] as const)(
    "takes a null count as none given, with the limits %s",
    (_state, limits, expected) => {
      mockLimits = limits;
      mockIsOwner = false;
      const { container } = render(
        <UserPageIdentityStatementsConsolidatedAddresses
          profile={profile}
          countLabel={null}
        />
      );
      const count = container.querySelector("[data-wallet-count]");
      if (expected === null) {
        // No limit to count against: no label, never "2 of  addresses".
        expect(count).toBeNull();
      } else {
        expect(count).toHaveTextContent(expected);
      }
    }
  );
});
