import { act, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { hydrateRoot, type Root } from "react-dom/client";
import UserPageIdentityAddStatementsHeader from "@/components/user/identity/statements/header/UserPageIdentityAddStatementsHeader";
import { RouteLanguageContext } from "@/components/i18n/RouteLanguageContext";
import MobileStatementsTabContent from "@/components/user/rep/MobileStatementsTabContent";
import { withoutLocaleDictionary } from "@/__tests__/utils/withoutLocaleDictionary";
import { AuthContext } from "@/components/auth/Auth";
import { useSeizeConnectContext } from "@/components/auth/SeizeConnectContext";

jest.mock(
  "@/components/user/identity/statements/add/UserPageIdentityStatementsAddButton",
  () => ({
    __esModule: true,
    default: () => <div data-testid="add-button" />,
  })
);

jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: jest.fn(),
}));

jest.mock(
  "@/components/user/identity/statements/UserPageIdentityStatements",
  () => () => null
);

const mockedUseSeize = useSeizeConnectContext as jest.Mock;

const profile = { handle: "alice", wallets: [{ wallet: "0x1" }] } as any;

describe("UserPageIdentityAddStatementsHeader", () => {
  it.each([
    ["en-US", "Alice", "Alice's ID Statements"],
    ["en-GB", "James", "James' ID Statements"],
    ["fr-FR", "punk6529", "Déclarations d’identité de punk6529"],
    ["es-ES", "James", "Declaraciones de identidad de James"],
    ["ja-JP", "punk6529", "punk6529のIDステートメント"],
    ["ar", "ALi_2", "بيانات هوية ALi_2"],
    ["fr-FR", null, "Déclarations d’identité"],
  ] as const)(
    "uses %s ownership for both statements headings and the mobile region with %s",
    (locale, handle, expected) => {
      mockedUseSeize.mockReturnValue({ address: undefined });
      const viewedProfile = { ...profile, handle };
      render(
        <RouteLanguageContext.Provider value={locale}>
          <UserPageIdentityAddStatementsHeader profile={viewedProfile} />
          <MobileStatementsTabContent
            profile={viewedProfile}
            canEditStatements={false}
            statementCount={3}
          />
        </RouteLanguageContext.Provider>
      );
      for (const level of [2, 3]) {
        const heading = screen.getByRole("heading", { level, name: expected });
        expect(heading.textContent).toBe(expected);
        if (locale === "ar") {
          expect(within(heading).getByText("ALi_2")).toHaveAttribute(
            "dir",
            "auto"
          );
        }
      }
      expect(
        screen.getByRole("region", { name: expected })
      ).toBeInTheDocument();
    }
  );

  it("applies English possession once when the selected dictionary is missing", async () => {
    mockedUseSeize.mockReturnValue({ address: undefined });
    await withoutLocaleDictionary(() => {
      render(
        <RouteLanguageContext.Provider value="fr-FR">
          <UserPageIdentityAddStatementsHeader profile={profile} />
        </RouteLanguageContext.Provider>
      );
      expect(
        screen.getByRole("heading", { name: "alice's ID Statements" })
      ).toHaveAttribute("lang", "en-US");
    });
  });

  it("hydrates when the owner wallet is restored before the statements", async () => {
    const header = () => (
      <UserPageIdentityAddStatementsHeader profile={profile} />
    );
    mockedUseSeize.mockReturnValue({ address: undefined });
    const container = document.createElement("div");
    container.innerHTML = renderToString(header());
    document.body.append(container);
    expect(within(container).queryByTestId("add-button")).toBeNull();

    mockedUseSeize.mockReturnValue({ address: "0x1" });
    const onRecoverableError = jest.fn();
    let root: Root | undefined;
    try {
      await act(async () => {
        root = hydrateRoot(container, header(), { onRecoverableError });
      });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(within(container).getByTestId("add-button")).toBeInTheDocument();
    } finally {
      act(() => root?.unmount());
      container.remove();
    }
  });

  it("shows add button when viewing own profile", () => {
    mockedUseSeize.mockReturnValue({ address: "0x1" });
    render(
      <AuthContext.Provider value={{ activeProfileProxy: undefined } as any}>
        <UserPageIdentityAddStatementsHeader profile={profile} />
      </AuthContext.Provider>
    );
    expect(screen.getByTestId("add-button")).toBeInTheDocument();
    expect(screen.getByRole("heading")).toHaveTextContent(
      "alice's ID Statements"
    );
  });

  it("hides add button when not my profile", () => {
    mockedUseSeize.mockReturnValue({ address: "0x2" });
    render(
      <AuthContext.Provider value={{ activeProfileProxy: undefined } as any}>
        <UserPageIdentityAddStatementsHeader profile={profile} />
      </AuthContext.Provider>
    );
    expect(screen.queryByTestId("add-button")).toBeNull();
  });

  it.each(["0x1", "0x2"])(
    "omits the heading help button for wallet %s",
    (address) => {
      mockedUseSeize.mockReturnValue({ address });
      render(<UserPageIdentityAddStatementsHeader profile={profile} />);
      expect(
        screen.getByRole("heading", { name: "alice's ID Statements" })
      ).toBeVisible();
      expect(
        screen.queryByRole("button", { name: "About identity statements" })
      ).not.toBeInTheDocument();
    }
  );
});
