import {
  QueryClient,
  QueryClientProvider,
  type DefaultOptions,
} from "@tanstack/react-query";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { shouldRetryQuery } from "@/components/react-query-wrapper/utils/query-utils";
import UserPageProxyTdh from "@/components/user/proxy-tdh/UserPageProxyTdh";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import {
  PtdhTooManyError,
  type PtdhGrant,
  type PtdhScope,
} from "@/lib/chain-ptdh/gateway";
import { readProxyTdh } from "@/lib/chain-ptdh/reads";

type ProxyTdhLists = Awaited<ReturnType<typeof readProxyTdh>>;

let mockConnected: Record<string, unknown> | null = null;
let mockLocale = "en-US";

jest.mock("@/components/auth/authContext", () => ({
  useAuth: () => ({ connectedProfile: mockConnected }),
}));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => mockLocale,
}));
jest.mock("@/lib/chain-ptdh/reads", () => ({
  readProxyTdh: jest.fn(),
}));

const read = readProxyTdh as jest.Mock;

const ALICE: Hex = `0x${"0a".repeat(32)}`;
const BOB: Hex = `0x${"0b".repeat(32)}`;
const CAROL: Hex = `0x${"0c".repeat(32)}`;
const WALLET: Hex = `0x1234${"00".repeat(16)}abcd`;
const DAY_MS = 86_400_000;
const JAN_9_2027 = Date.UTC(2027, 0, 9) / DAY_MS;
/** Words that would call proxy TDH a gift: the tab says "granted". */
const GIFT_WORDS =
  /\b(give|gives|given|giving|gave|giver|givers|gift|gifts)\b/i;

const PROFILE = {
  handle: "alice",
  primary_wallet: WALLET,
  consolidation_key: "alice-key",
  wallets: [{ wallet: WALLET, display: "alice.eth", tdh: 0 }],
} as unknown as ApiIdentity;

function scope(families: Partial<PtdhScope["families"]>): PtdhScope {
  return {
    scopeId: `0x${"00".repeat(32)}`,
    flags: 8,
    unlimited: false,
    nic: false,
    repAnyCategory: false,
    repCategories: [],
    waveRepAnyWave: false,
    waveRepWaves: [],
    allDecisions: true,
    waves: [],
    decisions: [],
    families: {
      rep: false,
      nic: false,
      waveRep: false,
      decisions: false,
      ...families,
    },
  };
}

let nextId = 1;
function grant(overrides: Partial<PtdhGrant>): PtdhGrant {
  const id = nextId++;
  return {
    grantId: `0x${id.toString(16).padStart(64, "0")}`,
    index: id,
    grantor: ALICE,
    grantee: { kind: "identity", principalId: BOB, wallet: null },
    status: "active",
    amount: "12000",
    held: "0",
    used: { rep: "0", nic: "0", waveRep: "0" },
    endDay: JAN_9_2027,
    settleDay: 0,
    cutDay: 0,
    votesEnded: false,
    scope: scope({ decisions: true }),
    ...overrides,
  };
}

function lists(overrides: Partial<ProxyTdhLists> = {}): ProxyTdhLists {
  return {
    principalId: ALICE,
    gave: [],
    holds: [],
    handles: { [BOB]: "bob" },
    ...overrides,
  };
}

/** The app's own retry rule, with no wait between tries. */
const APP_RETRY: DefaultOptions["queries"] = {
  retry: shouldRetryQuery,
  retryDelay: 0,
};

function renderTab(
  profile: ApiIdentity = PROFILE,
  queries: DefaultOptions["queries"] = { retry: false }
) {
  const client = new QueryClient({ defaultOptions: { queries } });
  const Wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return render(<UserPageProxyTdh profile={profile} />, { wrapper: Wrapper });
}

beforeEach(() => {
  read.mockReset();
  mockConnected = null;
  mockLocale = "en-US";
});

describe("UserPageProxyTdh", () => {
  it("says what proxy TDH is, and reads the identity's handle and wallets", async () => {
    read.mockResolvedValue(lists());
    renderTab();
    expect(
      screen.getByText(
        "Proxy TDH lets other identities use your TDH for you. It lasts until its end date, and either side can end it sooner."
      )
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Reading proxy TDH from the 6529 Network…"
    );
    expect(
      await screen.findByText("Proxy TDH alice granted")
    ).toBeInTheDocument();
    expect(read).toHaveBeenCalledWith(
      { handle: "alice", wallets: [WALLET] },
      expect.anything(),
      expect.any(QueryClient)
    );
  });

  it("reads by the primary wallet when the profile lists no wallets", async () => {
    read.mockResolvedValue(lists());
    renderTab({ ...PROFILE, wallets: [] } as unknown as ApiIdentity);
    expect(
      await screen.findByText("Proxy TDH alice granted")
    ).toBeInTheDocument();
    expect(read).toHaveBeenCalledWith(
      { handle: "alice", wallets: [WALLET] },
      expect.anything(),
      expect.any(QueryClient)
    );
  });

  it("doesn't add the primary wallet when the list has it in another case", async () => {
    const OTHER: Hex = `0x5678${"00".repeat(16)}ef01`;
    read.mockResolvedValue(lists());
    renderTab({
      ...PROFILE,
      primary_wallet: WALLET.toUpperCase().replace("0X", "0x"),
      wallets: [
        { wallet: OTHER, display: "other", tdh: 0 },
        { wallet: WALLET, display: "alice.eth", tdh: 0 },
      ],
    } as unknown as ApiIdentity);
    await screen.findByText("Proxy TDH alice granted");
    expect(read).toHaveBeenCalledWith(
      { handle: "alice", wallets: [OTHER, WALLET] },
      expect.anything(),
      expect.any(QueryClient)
    );
  });

  it("names the lists for another identity, with their empty words", async () => {
    read.mockResolvedValue(lists());
    renderTab();
    expect(
      await screen.findByText("alice hasn't granted any proxy TDH.")
    ).toBeInTheDocument();
    expect(screen.getByText("Proxy TDH alice holds")).toBeInTheDocument();
    expect(
      screen.getByText("No one has granted alice proxy TDH.")
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(GIFT_WORDS);
  });

  it("speaks to the viewer on their own identity", async () => {
    mockConnected = { handle: "Alice", consolidation_key: "other-key" };
    read.mockResolvedValue(lists());
    renderTab();
    expect(
      await screen.findByText("Proxy TDH you granted")
    ).toBeInTheDocument();
    expect(
      screen.getByText("You haven't granted any proxy TDH.")
    ).toBeInTheDocument();
    expect(screen.getByText("Proxy TDH you hold")).toBeInTheDocument();
    expect(
      screen.getByText("No one has granted you proxy TDH.")
    ).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(GIFT_WORDS);
  });

  it("speaks to a visitor as one when neither side has a consolidation key", async () => {
    mockConnected = { handle: "bob", consolidation_key: "" };
    read.mockResolvedValue(lists());
    renderTab({ ...PROFILE, consolidation_key: "" } as ApiIdentity);
    expect(
      await screen.findByText("Proxy TDH alice granted")
    ).toBeInTheDocument();
    expect(screen.queryByText("Proxy TDH you granted")).not.toBeInTheDocument();
  });

  it("says when the identity has none on the 6529 Network", async () => {
    read.mockResolvedValue(lists({ principalId: null }));
    renderTab();
    expect(
      await screen.findByText(
        "alice has no identity on the 6529 Network yet, so there is no proxy TDH to show."
      )
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Proxy TDH alice granted")
    ).not.toBeInTheDocument();
  });

  it("shows a failed read with a retry, never as an empty list", async () => {
    read.mockRejectedValueOnce(new Error("down"));
    read.mockResolvedValueOnce(lists());
    renderTab();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't read proxy TDH from the 6529 Network."
    );
    expect(
      screen.queryByText("alice hasn't granted any proxy TDH.")
    ).not.toBeInTheDocument();
    await userEvent
      .setup()
      .click(screen.getByRole("button", { name: "Try again" }));
    expect(
      await screen.findByText("alice hasn't granted any proxy TDH.")
    ).toBeInTheDocument();
  });

  it("says when a list is longer than the page reads, without a retry", async () => {
    read.mockRejectedValue(new PtdhTooManyError());
    renderTab();
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This identity's proxy TDH lists are too long to show here."
    );
    expect(
      screen.queryByRole("button", { name: "Try again" })
    ).not.toBeInTheDocument();
  });

  it("reads a list too long to show only once, under the app's retry rule", async () => {
    read.mockRejectedValue(new PtdhTooManyError());
    renderTab(PROFILE, APP_RETRY);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This identity's proxy TDH lists are too long to show here."
    );
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("retries any other failed read as the app's rule does", async () => {
    read.mockRejectedValue(new Error("down"));
    renderTab(PROFILE, APP_RETRY);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Couldn't read proxy TDH from the 6529 Network."
    );
    expect(read).toHaveBeenCalledTimes(4);
  });

  it("lists a grant with its amount, holder, scope, end date and status", async () => {
    mockConnected = { handle: "alice", consolidation_key: "alice-key" };
    read.mockResolvedValue(lists({ gave: [grant({ status: "pending" })] }));
    renderTab();
    const gave = await screen.findByTestId("proxy-tdh-gave");
    expect(within(gave).getByText("12,000 TDH")).toBeInTheDocument();
    expect(within(gave).getByRole("link", { name: "bob" })).toHaveAttribute(
      "href",
      "/bob"
    );
    expect(
      within(gave).getByText("For votes in every wave decision")
    ).toBeInTheDocument();
    expect(within(gave).getByText(/^Until Jan 9, 2027/)).toBeInTheDocument();
    expect(within(gave).getByTestId("proxy-tdh-status")).toHaveTextContent(
      "Starts after the next daily TDH update"
    );
  });

  it.each([
    ["en-GB", "12,000 TDH", /^Until 9 Jan 2027/],
    ["de-DE", "12.000 TDH", /9\. Jan\.? 2027/],
  ])(
    "writes the amount and end date in the %s locale",
    async (locale, amount, until) => {
      mockLocale = locale;
      read.mockResolvedValue(lists({ gave: [grant({})] }));
      renderTab();
      const gave = await screen.findByTestId("proxy-tdh-gave");
      expect(within(gave).getByText(amount)).toBeInTheDocument();
      expect(within(gave).getByText(until)).toBeInTheDocument();
    }
  );

  it("shows a pending ratings-only grant as active", async () => {
    read.mockResolvedValue(
      lists({
        gave: [
          grant({
            status: "pending",
            scope: { ...scope({ nic: true }), nic: true, allDecisions: false },
          }),
        ],
      })
    );
    renderTab();
    const status = await screen.findByTestId("proxy-tdh-status");
    expect(status).toHaveTextContent("Active");
    expect(status).toHaveClass("tw-text-emerald-400");
  });

  it("distinguishes the party link by weight without an underline", async () => {
    read.mockResolvedValue(lists({ gave: [grant({})] }));
    renderTab();
    const gave = await screen.findByTestId("proxy-tdh-gave");
    const link = within(gave).getByRole("link", { name: "bob" });
    expect(link).toHaveClass("tw-font-medium", "tw-no-underline");
    expect(link).not.toHaveClass("tw-underline");
  });

  it("names a holder wallet and a grantor with no handle", async () => {
    read.mockResolvedValue(
      lists({
        holds: [
          grant({
            grantor: CAROL,
            grantee: { kind: "wallet", principalId: null, wallet: WALLET },
          }),
        ],
      })
    );
    renderTab();
    const holds = await screen.findByTestId("proxy-tdh-holds");
    expect(
      within(holds).getByText(
        "from identity 0x0c0c…0c0c, held by wallet 0x1234…abcd"
      )
    ).toBeInTheDocument();
  });

  it("keeps ended grants behind Show ended, with the grantor's vote words", async () => {
    mockConnected = { handle: "alice", consolidation_key: "alice-key" };
    read.mockResolvedValue(
      lists({
        gave: [
          grant({ status: "ended" }),
          grant({ status: "ended", votesEnded: true }),
        ],
      })
    );
    renderTab();
    const gave = await screen.findByTestId("proxy-tdh-gave");
    expect(
      within(gave).getByText("None of it is active now.")
    ).toBeInTheDocument();
    expect(
      within(gave).queryByTestId("proxy-tdh-status")
    ).not.toBeInTheDocument();
    const toggle = within(gave).getByRole("button", { name: "Show ended (2)" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await userEvent.setup().click(toggle);
    const statuses = within(gave).getAllByTestId("proxy-tdh-status");
    expect(statuses.map((status) => status.textContent)).toEqual([
      "Ended. Your votes count again after the next daily TDH update",
      "Ended",
    ]);
    expect(
      within(gave).getByRole("button", { name: "Hide ended" })
    ).toHaveAttribute("aria-expanded", "true");
    // The rows and their statuses, once shown, use no gift words either.
    expect(document.body.textContent).not.toMatch(GIFT_WORDS);
  });

  it("never tells another identity's visitor about their votes", async () => {
    read.mockResolvedValue(lists({ gave: [grant({ status: "ended" })] }));
    renderTab();
    const gave = await screen.findByTestId("proxy-tdh-gave");
    await userEvent
      .setup()
      .click(within(gave).getByRole("button", { name: "Show ended (1)" }));
    expect(within(gave).getByTestId("proxy-tdh-status")).toHaveTextContent(
      /^Ended$/
    );
  });
});
