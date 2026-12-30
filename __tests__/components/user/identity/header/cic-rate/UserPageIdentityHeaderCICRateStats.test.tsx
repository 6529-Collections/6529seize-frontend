import { loadLocaleMessages } from "@/i18n/messages";
import { screen } from "@testing-library/react";
import UserPageIdentityHeaderCICRateStats from "@/components/user/identity/header/cic-rate/UserPageIdentityHeaderCICRateStats";
import { renderWithAuth } from "@/__tests__/utils/testContexts";
import { ApiProfileProxyActionType } from "@/generated/models/ApiProfileProxyActionType";

jest.mock("next/link", () => ({
  __esModule: true,
  default: ({ href, children }: any) => <a href={href}>{children}</a>,
}));
const profile = { handle: "bob" } as any;

function setup(authOverrides: any, props: any) {
  return renderWithAuth(
    <UserPageIdentityHeaderCICRateStats
      isTooltip={false}
      profile={profile}
      {...props}
    />,
    authOverrides
  );
}

describe("UserPageIdentityHeaderCICRateStats", () => {
  it("shows hero credit values without proxy", () => {
    setup(
      { activeProfileProxy: null },
      {
        minMaxValues: { min: 1, max: 2 },
        heroAvailableCredit: 50,
      }
    );

    expect(screen.queryByText(/Proxy for/)).toBeNull();
    expect(screen.getByText("Your available NIC:")).toBeInTheDocument();
    expect(
      screen.getByText("Your max/min NIC Rating to bob:")
    ).toBeInTheDocument();
    expect(screen.getByText("50")).toBeInTheDocument();
    expect(screen.getByText("+/- 2")).toBeInTheDocument();
  });

  it("renders proxy information when active", () => {
    const proxy = {
      created_by: { handle: "alice" },
      actions: [
        {
          action_type: ApiProfileProxyActionType.AllocateCic,
          credit_amount: 100,
          credit_spent: 10,
        },
      ],
    };

    setup(
      { activeProfileProxy: proxy },
      { minMaxValues: { min: 3, max: 4 }, heroAvailableCredit: 50 }
    );

    expect(screen.getByText("alice").closest("a")).toHaveAttribute(
      "href",
      "/alice"
    );
    expect(screen.getByText("Proxy for")).toBeInTheDocument();
  });
});

it("formats the available NIC and rating limits with the selected language", async () => {
  await loadLocaleMessages("de-DE");
  const languages = jest
    .spyOn(navigator, "languages", "get")
    .mockReturnValue(["de-DE"]);
  try {
    setup(
      { activeProfileProxy: null },
      {
        isTooltip: true,
        minMaxValues: { min: -1234, max: 1234 },
        heroAvailableCredit: 12345,
      }
    );
    expect(
      screen.getByText("Deine verfügbaren NIC-Punkte:")
    ).toBeInTheDocument();
    expect(
      screen.getByText("Deine höchste und niedrigste NIC-Bewertung für bob:")
    ).toBeInTheDocument();
    expect(screen.getByText("12.345")).toBeInTheDocument();
    expect(screen.getByText("+/- 1.234")).toBeInTheDocument();
  } finally {
    languages.mockRestore();
  }
});
