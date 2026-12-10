import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import UserPageXtdh from "@/components/user/xtdh/UserPageXtdh";

const mockUseSearchParams = jest.fn();
const mockReplace = jest.fn();

jest.mock("next/navigation", () => ({
  useSearchParams: () => mockUseSearchParams(),
  useRouter: () => ({ replace: mockReplace }),
  usePathname: () => "/profile/xtdh",
}));

const mockGrantedProps = jest.fn();

jest.mock("@/components/user/xtdh/UserPageXtdhGranted", () => (props: any) => {
  mockGrantedProps(props);
  return <div data-testid="granted-view" />;
});

jest.mock("@/components/xtdh/user/received", () => () => (
  <div data-testid="received-view" />
));

jest.mock("@/components/user/xtdh/UserPageXtdhStatsHeader", () => () => (
  <div data-testid="stats-header" />
));

jest.mock("@/components/auth/Auth", () => {
  const React = require("react");
  // The context's default value; tests change its fields.
  const authValue = { connectedProfile: null, activeProfileProxy: null };
  return { AuthContext: React.createContext(authValue), authValue };
});

const mockAuth: { connectedProfile: unknown; activeProfileProxy: unknown } =
  jest.requireMock("@/components/auth/Auth").authValue;

jest.mock("@/components/utils/select/CommonSelect", () => ({
  __esModule: true,
  default: ({ items, activeItem, setSelected }: any) => (
    <div>
      {items.map((item: any) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={activeItem === item.value}
          onClick={() => setSelected(item.value)}
        >
          {item.label}
        </button>
      ))}
    </div>
  ),
}));

describe("UserPageXtdh", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth.connectedProfile = null;
    mockAuth.activeProfileProxy = null;
  });

  it("says xTDH is ending and offers no new grant to the owner", () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
    mockAuth.connectedProfile = { handle: "alice", consolidation_key: "key" };
    const profile = {
      handle: "alice",
      primary_wallet: "0xabc",
      consolidation_key: "key",
    } as ApiIdentity;
    render(<UserPageXtdh profile={profile} />);
    expect(
      screen.getByRole("region", { name: "xTDH ends on Thursday 17 December" })
    ).toHaveTextContent("New xTDH grants have stopped");
    expect(
      screen.queryByRole("button", { name: "Grant" })
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/xTDH Beta/)).not.toBeInTheDocument();
  });

  it.each([
    {
      viewer: "the owner",
      connectedProfile: { handle: "alice", consolidation_key: "key" },
      activeProfileProxy: null,
      isSelf: true,
    },
    {
      viewer: "the owner acting as a proxy",
      connectedProfile: { handle: "alice", consolidation_key: "key" },
      activeProfileProxy: { id: "proxy" },
      isSelf: false,
    },
    {
      viewer: "another identity",
      connectedProfile: { handle: "bob", consolidation_key: "other" },
      activeProfileProxy: null,
      isSelf: false,
    },
  ])(
    "lets $viewer stop or revoke grants: $isSelf",
    ({ connectedProfile, activeProfileProxy, isSelf }) => {
      mockUseSearchParams.mockReturnValue(new URLSearchParams("tab=granted"));
      mockAuth.connectedProfile = connectedProfile;
      mockAuth.activeProfileProxy = activeProfileProxy;
      const profile = {
        handle: "alice",
        primary_wallet: "0xabc",
        consolidation_key: "key",
      } as ApiIdentity;
      render(<UserPageXtdh profile={profile} />);
      expect(mockGrantedProps).toHaveBeenLastCalledWith(
        expect.objectContaining({ isSelf })
      );
    }
  );

  it("does not schedule a second navigation when mounted without a tab", () => {
    mockUseSearchParams.mockReturnValue(new URLSearchParams());
    const profile = { handle: "alice", primary_wallet: "0xabc" } as ApiIdentity;
    render(<UserPageXtdh profile={profile} />);
    expect(screen.getByTestId("granted-view")).toBeInTheDocument();
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it("clears non-shared params when switching tabs", async () => {
    mockUseSearchParams.mockReturnValue(
      new URLSearchParams("tab=granted&status=PENDING&sort=created_at")
    );

    const profile = {
      query: "simo",
      handle: "simo",
      primary_wallet: "0xabc",
      consolidation_key: "key",
    } as unknown as ApiIdentity;

    render(<UserPageXtdh profile={profile} />);

    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Received" }));

    expect(mockReplace).toHaveBeenCalledWith(
      "/profile/xtdh?tab=received&status=PENDING&sort=created_at",
      {
        scroll: false,
      }
    );
  });
});
