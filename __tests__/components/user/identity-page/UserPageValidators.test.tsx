import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { chainGateway, ChainGatewayError } from "@/lib/chain-identity/gateway";
import { act, render as mount, screen, within } from "@testing-library/react";
import UserPageValidators from "@/components/user/identity-page/UserPageValidators";
import {
  readsChain,
  useChainIdentityOf,
  useIdentityValidators,
} from "@/components/user/identity-page/useIdentityChain";
import {
  NORTH_VALIDATORS,
  apiIdentity,
  chainIdentity,
  settled,
} from "./identityPageTestFixture";

jest.mock("@/components/user/identity-page/useIdentityChain", () => ({
  ...jest.requireActual("@/components/user/identity-page/useIdentityChain"),
  readsChain: jest.fn(() => true),
  useChainIdentityOf: jest.fn(),
  useIdentityValidators: jest.fn(),
}));

jest.mock("@/lib/chain-identity/operation", () => ({
  expectedNetworkId: () => null,
}));
const get = jest.spyOn(chainGateway, "getIdentityValidators");
const days = jest.spyOn(chainGateway, "getValidatorDays");
const roster = jest.spyOn(chainGateway, "getDayRoster");
function render(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  return {
    client,
    ...mount(ui, {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    }),
  };
}
const identityOf = jest.mocked(useChainIdentityOf);
const validatorsOf = jest.mocked(useIdentityValidators);

describe("UserPageValidators", () => {
  beforeEach(() => {
    jest.mocked(readsChain).mockReturnValue(true);
    get.mockReset().mockImplementation(() => new Promise(() => {}));
    days.mockReset();
    roster.mockReset();
  });

  it("shows the count, the wallet that stands for the identity and each validator", () => {
    identityOf.mockReturnValue(settled(chainIdentity("northlight")) as never);
    validatorsOf.mockReturnValue(settled(NORTH_VALIDATORS) as never);
    render(<UserPageValidators profile={apiIdentity("northlight")} />);

    expect(
      screen.getByText("northlight runs 2 validators on the 6529 Network.")
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "The wallet that stands for northlight on the 6529 Network"
      )
    ).toBeInTheDocument();
    expect(screen.getByText("0xa1c4…9f02")).toBeInTheDocument();
    const table = screen.getByRole("table");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0]!).getByText("9f3a2c71")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("50%")).toBeInTheDocument();
    expect(within(table).getByText("Named on")).toBeInTheDocument();
    expect(within(rows[0]!).getByText("Fri 20 Nov 2026")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("c7d2e9a4")).toBeInTheDocument();
    expect(within(rows[1]!).getByText("Tue 1 Dec 2026")).toBeInTheDocument();
    // The tab's heading carries no validator mark of its own.
    expect(
      screen.getByRole("heading", { name: "Validators", level: 2 })
    ).toBeInTheDocument();
    expect(document.querySelector("[data-validator-mark]")).toBeNull();
  });

  it("keeps awards when neither daily endpoint is available and never reports missed days from gaps", async () => {
    const identity = chainIdentity("northlight");
    identityOf.mockReturnValue(settled(identity) as never);
    validatorsOf.mockReturnValue(settled(NORTH_VALIDATORS) as never);
    const missing = new ChainGatewayError(404, "not_found", "unsupported");
    days.mockRejectedValue(missing);
    roster.mockRejectedValue(missing);
    const read = {
      network: "0x" + "aa".repeat(32),
      height: 700,
      time: 1797405120000,
    };
    get.mockResolvedValue({
      read,
      data: {
        principalId: identity.principalId,
        count: 1,
        standsFor: null,
        identityAccount: null,
        wallets: [
          {
            wallet: identity.primary,
            runs: true,
            keys: [
              {
                keyId: "0x" + "ab".repeat(32),
                code: "abcd1234",
                share: 10000,
                namedDay: 20781,
                status: "named",
                awards: {
                  lastDay: 20803,
                  settledDay: 20802,
                  lastAmount: "1000999999999999999999",
                  vesting: "1234500000000000000000000",
                },
              },
              {
                keyId: "0x" + "ac".repeat(32),
                code: "abcd5678",
                share: 0,
                namedDay: null,
                status: "dropped",
                awards: null,
              },
            ],
          },
        ],
      },
    });
    const { container, client } = render(
      <UserPageValidators profile={apiIdentity("northlight")} />
    );
    expect(await screen.findByText("1,000.99")).toBeInTheDocument();
    expect(screen.getByText("1,234,500.00")).toBeInTheDocument();
    const awards = within(screen.getByRole("table", { name: "Awards" }));
    // Implicit roles in jsdom cannot detect lost semantics in a CSS grid.
    for (const role of ["rowgroup", "cell"]) {
      for (const element of awards.getAllByRole(role)) {
        expect(element).toHaveAttribute("role", role);
      }
    }
    expect(awards.getByRole("rowheader", { name: /abcd1234/ })).toBeVisible();
    expect(
      awards.getByRole("rowheader", { name: /abcd5678/ })
    ).toHaveTextContent("No longer named");
    expect(
      awards.getAllByRole("columnheader").map((cell) => cell.textContent)
    ).toEqual([
      "Validator",
      "Last settled award",
      "Still vesting",
      "Last earned or credited",
      "Settled through",
    ]);
    expect(
      await screen.findByText(/no daily signing records/)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/cannot show which validators/)
    ).toBeInTheDocument();
    expect(screen.queryByText(/Missed 0/)).not.toBeInTheDocument();
    expect(container.querySelectorAll("[data-coming]")).toHaveLength(0);
    get.mockRejectedValueOnce(new Error("refresh failed"));
    await act(async () => {
      await client.refetchQueries();
    });
    expect(
      await screen.findByText(/last available result/)
    ).toBeInTheDocument();
    expect(screen.getByText("1,000.99")).toBeInTheDocument();
  });

  it("preserves an expanded record and keyboard focus when a finalized height advances", async () => {
    const identity = chainIdentity("northlight");
    identityOf.mockReturnValue(settled(identity) as never);
    validatorsOf.mockReturnValue(settled(NORTH_VALIDATORS) as never);
    const read = {
      network: "0x" + "aa".repeat(32),
      height: 700,
      time: 1797405120000,
    };
    const key = {
      keyId: "0x" + "bb".repeat(32),
      code: "ab123456",
      share: 10000,
      namedDay: 20781,
      status: "named",
      awards: null,
    };
    const data = {
      principalId: identity.principalId,
      count: 1,
      standsFor: null,
      identityAccount: null,
      wallets: [{ wallet: identity.primary, runs: true, keys: [key] }],
    };
    get
      .mockResolvedValueOnce({ read, data })
      .mockResolvedValue({ read: { ...read, height: 701 }, data });
    days.mockResolvedValue({
      read,
      data: {
        principalId: identity.principalId,
        from: 20800,
        to: 20802,
        held: { from: 20800, to: 20802 },
        gaps: [20801],
        keys: [
          {
            ...key,
            wallet: identity.primary,
            listed: 1,
            signed: [20800],
            missed: [],
          },
        ],
      },
    });
    roster.mockRejectedValue(
      new ChainGatewayError(404, "not_found", "unsupported")
    );
    const { client } = render(
      <UserPageValidators profile={apiIdentity("northlight")} />
    );
    const summary = await screen.findByText(/Signed 1/);
    const awards = within(screen.getByRole("table", { name: "Awards" }));
    expect(awards.getByRole("rowheader")).toHaveTextContent("ab123456");
    expect(awards.getByRole("cell")).toHaveTextContent(
      "No award recorded for this validator."
    );
    summary.click();
    summary.focus();
    expect(await screen.findByText("None")).toBeVisible();
    expect(screen.queryByText(/Only part/)).not.toBeInTheDocument();
    await act(async () => {
      await client.refetchQueries({
        predicate: (q) => q.queryKey.length === 5,
      });
    });
    expect(summary).toHaveFocus();
    expect(screen.getByText("None")).toBeVisible();
    expect(days).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("never substitutes a different wallet identity when the profile ID is known", async () => {
    identityOf.mockReturnValue(settled(chainIdentity("northlight")) as never);
    validatorsOf.mockReturnValue(settled(NORTH_VALIDATORS) as never);
    const other = chainIdentity("quietharbor");
    get.mockRejectedValue(
      new ChainGatewayError(404, "not_found", "unsupported")
    );
    render(
      <UserPageValidators
        profile={{ ...apiIdentity("quietharbor"), chain_id: other.principalId }}
      />
    );
    expect(await screen.findByText(/cannot show awards/)).toBeInTheDocument();
    expect(get.mock.calls[0]?.[0]).toBe(other.principalId);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(days).not.toHaveBeenCalled();
    expect(roster).not.toHaveBeenCalled();
  });
  it("says plainly when the identity runs none", () => {
    identityOf.mockReturnValue(settled(chainIdentity("quietharbor")) as never);
    validatorsOf.mockReturnValue(
      settled({ standsFor: null, validators: [] }) as never
    );
    const profile = apiIdentity("quietharbor");
    const { rerender } = render(<UserPageValidators profile={profile} />);
    expect(
      screen.getByText("quietharbor runs no validator on the 6529 Network.")
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(document.querySelector("[data-validator-mark]")).toBeNull();
    rerender(
      <UserPageValidators profile={{ ...profile, handle: "t-quietharbor" }} />
    );
    expect(
      screen.getByText("T-quietharbor runs no validator on the 6529 Network.")
    ).toBeInTheDocument();
  });

  it("says when the identity isn't on the 6529 chain, and when the build reads no chain", () => {
    identityOf.mockReturnValue(settled(null) as never);
    validatorsOf.mockReturnValue(settled(undefined) as never);
    const { rerender } = render(
      <UserPageValidators profile={apiIdentity("quietharbor")} />
    );
    expect(
      screen.getByText("quietharbor has no identity on the 6529 Network yet.")
    ).toBeInTheDocument();
    jest.mocked(readsChain).mockReturnValue(false);
    rerender(<UserPageValidators profile={apiIdentity("quietharbor")} />);
    expect(
      screen.getByText("This site doesn't read the 6529 Network yet.")
    ).toBeInTheDocument();
  });

  it("offers Try again when the read fails", () => {
    const failed = { ...settled(undefined), isError: true, isSuccess: false };
    identityOf.mockReturnValue(failed as never);
    validatorsOf.mockReturnValue(settled(undefined) as never);
    render(<UserPageValidators profile={apiIdentity("northlight")} />);
    screen.getByRole("button", { name: "Try again" }).click();
    expect(failed.refetch).toHaveBeenCalled();
  });
});
