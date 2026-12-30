import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ApiIdentity } from "@/generated/models/ApiIdentity";
import { ChainGatewayError, chainGateway } from "@/lib/chain-identity/gateway";
import { readBlockTime } from "@/lib/identity-page/chainReads";
import IdentityHistory from "@/components/user/identity-page/IdentityHistory";
import { commonApiFetch } from "@/services/api/common-api";

jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
jest.mock("@/components/auth/Auth", () => ({
  useAuth: () => ({ connectedProfile: { handle: "north" } }),
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  expectedNetworkId: () => null,
}));
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
}));
jest.mock("@/lib/identity-page/chainReads", () => ({
  readBlockTime: jest.fn(),
}));
jest.mock("@/components/transactions/useTxBase", () => ({
  txKey: (...parts: string[]) => ["tx", ...parts],
}));
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: () => true,
}));

const id = (byte: string) => `0x${byte.repeat(32)}`;
const principal = id("aa"),
  other = id("bb"),
  tx = id("dd");
const rating = {
  id: tx,
  via: [principal],
  principal: other,
  name: "RATING_SET",
  state: "final",
  block: { time: Date.UTC(2026, 11, 2), final: true },
  result: { ok: true },
  op: {
    matter: "1",
    targetKind: "1",
    target: principal,
    categoryName: "Art",
    value: "40000",
  },
};
const page = (
  changes: Record<string, unknown> = {},
  next: string | null = null
) => ({
  read: { network: id("cc"), height: 12000 },
  next,
  data: {
    principalId: principal,
    transactions: [],
    wallets: [],
    complete: true,
    more: next !== null,
    ratingsReceivedFrom: null,
    ...changes,
  },
});
const get = jest.spyOn(chainGateway, "getIdentityHistory");
const identity = jest.spyOn(chainGateway, "getIdentity");
beforeEach(() => {
  get.mockReset();
  identity.mockReset().mockResolvedValue(null);
  jest.mocked(commonApiFetch).mockReset();
  jest.mocked(readBlockTime).mockResolvedValue(null);
});
afterAll(() => {
  get.mockRestore();
  identity.mockRestore();
});
function show(handle = "north", chainId: string | null = principal) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  });
  const view = (name: string, chain_id: string | null) => (
    <QueryClientProvider client={client}>
      <IdentityHistory profile={{ handle: name, chain_id } as ApiIdentity} />
    </QueryClientProvider>
  );
  const { rerender } = render(view(handle, chainId));
  return (name: string, chain: string) => rerender(view(name, chain));
}

it("keeps the incomplete warning without a false empty state", async () => {
  get.mockResolvedValue(page({ complete: false }));
  show();
  expect(
    await screen.findByText(/Some transactions may be missing/)
  ).toBeInTheDocument();
  expect(screen.queryByText(/No transactions yet/)).not.toBeInTheDocument();
});
it("shows an empty list only with explicit complete coverage and no next page", async () => {
  get.mockResolvedValue(page());
  show();
  expect(await screen.findByText("No transactions yet.")).toBeInTheDocument();
  expect(
    screen.getByRole("heading", { name: "Transactions on the 6529 Network" })
  ).toBeVisible();
  expect(
    screen.getByText(
      "This identity and its linked wallets, newest first. Each rating shows the value set at the time."
    )
  ).toBeVisible();
  expect(screen.queryByText(/may be missing/)).not.toBeInTheDocument();
});
it("shows the cutoff block's own UTC day for the owner", async () => {
  jest.mocked(readBlockTime).mockResolvedValue(Date.UTC(2026, 11, 2, 23, 59));
  get.mockResolvedValue(page({ ratingsReceivedFrom: 1234 }));
  show();
  expect(
    await screen.findByText(
      /Ratings you received up to Dec 2, 2026 may be missing here/
    )
  ).toBeInTheDocument();
  expect(screen.queryByText(/No transactions yet/)).not.toBeInTheDocument();
});
it("gives the block number for a visitor if the date cannot be read", async () => {
  get.mockResolvedValue(page({ ratingsReceivedFrom: 1234 }));
  show("other");
  expect(
    await screen.findByText(
      /Ratings it received before block 1,234 may be missing here/
    )
  ).toBeInTheDocument();
});
it("uses a public record link and drops old rows when navigating to another identity", async () => {
  get
    .mockResolvedValueOnce(page({ transactions: [rating] }))
    .mockResolvedValueOnce(page({ principalId: other }));
  const change = show();
  expect(await screen.findByText("Received")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Record for/ })).toHaveAttribute(
    "href",
    "/transactions/" + tx
  );
  expect(screen.getByRole("listitem")).toHaveTextContent("40,000");
  change("other", other);
  expect(screen.queryByText("Received")).not.toBeInTheDocument();
  expect(await screen.findByText("No transactions yet.")).toBeInTheDocument();
  expect(get.mock.calls.map((args) => args[0])).toEqual([principal, other]);
});
it("shares the sentence's account reads and falls back when a picture fails", async () => {
  identity.mockImplementation(async (principalId) => ({
    principalId,
    handle: principalId === other ? "south" : "north",
    kind: "identity",
    status: "active",
    primary: "0x11",
    anchor: "0x11",
    wallets: [],
    profile: null,
  }));
  jest.mocked(commonApiFetch).mockImplementation(async ({ endpoint }) => ({
    pfp:
      endpoint === "identities/south" ? "https://example.test/south.gif" : null,
  }));
  get.mockResolvedValue(page({ transactions: [rating] }));
  show();
  const picture = await screen.findByAltText("");
  expect(picture).toHaveAttribute("src", "https://example.test/south.gif");
  expect(picture).toHaveAttribute("width", "24");
  const sides = picture.parentElement;
  expect(sides).toHaveAttribute("aria-hidden", "true");
  expect(sides?.firstElementChild).toBe(picture);
  expect(sides?.children).toHaveLength(3);
  expect(screen.getByRole("link", { name: "@south" })).toHaveAttribute(
    "href",
    "/south"
  );
  expect(screen.getByRole("link", { name: "@north" })).toHaveAttribute(
    "href",
    "/north"
  );
  expect(identity).toHaveBeenCalledTimes(2);
  fireEvent.error(picture);
  expect(sides?.firstElementChild).toHaveClass("tw-size-6");
  expect(sides?.querySelector("img")).toBeNull();
});

it("distinguishes negative ratings from amounts, categories and retractions", async () => {
  get.mockResolvedValue(
    page({
      transactions: [
        rating,
        {
          ...rating,
          id: id("cd"),
          name: "PTDH_RATE",
          op: { ...rating.op, value: "-2300", categoryName: "-123" },
        },
        {
          ...rating,
          id: id("ce"),
          principal,
          op: { ...rating.op, targetKind: 2, value: -7 },
        },
        { ...rating, id: id("cf"), op: { ...rating.op, value: "0" } },
      ],
    })
  );
  show();
  expect(await screen.findByText("40,000")).toHaveClass("tw-text-iron-100");
  expect(screen.getByText("-2,300")).toHaveClass("tw-text-rose-400");
  expect(screen.getByText("-123")).toHaveClass("tw-text-iron-300");
  expect(screen.getByText("-7")).toHaveClass("tw-text-rose-400");
  expect(screen.getByText(/took back/)).toBeVisible();
  expect(screen.queryByText("0")).toBeNull();
});

it("shows a fading line for a claim or a validator and omits the graphic without a sentence", async () => {
  get.mockResolvedValue(
    page({
      transactions: [
        { ...rating, name: "HANDLE_CLAIM", op: { handle: "north" } },
        {
          ...rating,
          id: id("ca"),
          name: "VALIDATOR_EXIT",
          principal: null,
          op: {},
        },
        { ...rating, id: id("cb"), result: null },
        { ...rating, id: id("cc"), op: null },
      ],
    })
  );
  show();
  expect(await screen.findByText("Result unknown")).toBeVisible();
  const rows = screen.getAllByRole("listitem");
  const sides = rows.map((row) => row.querySelector('div[aria-hidden="true"]'));
  expect(sides[0]?.children).toHaveLength(2);
  expect(sides[0]?.lastElementChild).toHaveClass("tw-to-transparent");
  expect(sides[1]?.firstElementChild).toHaveClass("tw-bg-iron-800");
  expect(rows[1]).toHaveTextContent("A validator");
  expect(sides.slice(2)).toEqual([null, null]);
  expect(commonApiFetch).not.toHaveBeenCalled();
});

it("never presents a failed or unsettled operation as applied", async () => {
  get.mockResolvedValue(
    page({
      transactions: [
        { ...rating, state: "failed" },
        { ...rating, id: id("de"), state: "in_block" },
      ],
    })
  );
  show();
  expect(await screen.findByText("Failed")).toBeInTheDocument();
  expect(screen.getByText("Failed")).toHaveClass("tw-text-rose-300");
  expect(screen.getByText("Waiting for a final result")).toBeInTheDocument();
  expect(screen.queryByText("Received")).not.toBeInTheDocument();
  expect(screen.queryByText("Final")).not.toBeInTheDocument();
});
it("retains earlier records through a page failure and retries the same cursor", async () => {
  get
    .mockResolvedValueOnce(page({ transactions: [rating] }, tx))
    .mockRejectedValueOnce(new Error("busy"))
    .mockResolvedValueOnce(page());
  show();
  const more = await screen.findByRole("button", {
    name: "Show older transactions",
  });
  more.focus();
  fireEvent.click(more);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't load older transactions."
  );
  expect(screen.getByText("Received")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Try again" })).toHaveFocus();
  fireEvent.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() =>
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  );
  await waitFor(() => expect(screen.getByRole("listitem")).toHaveFocus());
  expect(get.mock.calls.map((args) => args[1])).toEqual([undefined, tx, tx]);
});
it("keeps an unavailable gateway distinct from an empty history", async () => {
  get.mockRejectedValue(new ChainGatewayError(404, "not_found", "missing"));
  show();
  expect(await screen.findByText(/isn't available/)).toHaveClass(
    "tw-italic",
    "tw-text-iron-500"
  );
  expect(screen.queryByText(/No transactions yet/)).not.toBeInTheDocument();
});
it("does not infer history from a login or a previously linked wallet", () => {
  show("north", null);
  expect(screen.getByText(/isn't available/)).toHaveClass(
    "tw-italic",
    "tw-text-iron-500"
  );
  expect(get).not.toHaveBeenCalled();
  expect(identity).not.toHaveBeenCalled();
});

it("keeps keyboard focus on the first new transaction even with another page to load", async () => {
  const older = { ...rating, id: id("ef") };
  get
    .mockResolvedValueOnce(page({ transactions: [rating] }, tx))
    .mockResolvedValueOnce(page({ transactions: [older] }, older.id));
  show();
  const more = await screen.findByRole("button", {
    name: "Show older transactions",
  });
  more.focus();
  fireEvent.click(more);
  await waitFor(() => expect(screen.getAllByRole("listitem")[1]).toHaveFocus());
  expect(screen.getByRole("status")).toHaveTextContent("Transactions shown: 2");
  expect(more).toHaveAccessibleName("Show older transactions");
});

it("removes the initial error only after a successful retry", async () => {
  get.mockRejectedValueOnce(new Error("busy")).mockResolvedValueOnce(page());
  show();
  expect(await screen.findByRole("alert")).toBeInTheDocument();
  expect(screen.queryByText("No transactions yet.")).not.toBeInTheDocument();
  const retry = screen.getByRole("button", { name: "Try again" });
  retry.focus();
  fireEvent.click(retry);
  expect(await screen.findByText("No transactions yet.")).toBeInTheDocument();
  expect(
    screen.getByText(/This identity and its linked wallets/)
  ).toHaveFocus();
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();
});

it("respects focus moved elsewhere while retrying the first page", async () => {
  get
    .mockRejectedValueOnce(new Error("busy"))
    .mockResolvedValueOnce(page({ transactions: [rating] }));
  show();
  const retry = await screen.findByRole("button", { name: "Try again" });
  render(<button type="button">Outside history</button>);
  const outside = screen.getByRole("button", { name: "Outside history" });
  retry.focus();
  fireEvent.click(retry);
  outside.focus();
  expect(await screen.findByText("Received")).toBeInTheDocument();
  expect(outside).toHaveFocus();
});

it("shows the received rating before finality and distinguishes a refused edit", async () => {
  const success = {
    ...rating,
    state: "in_block",
    block: { ...rating.block, final: false },
  };
  get.mockResolvedValue(
    page({
      transactions: [
        success,
        { ...success, id: id("ee"), result: { ok: false }, state: "failed" },
      ],
    })
  );
  show();
  expect(await screen.findByText("In a block")).toBeInTheDocument();
  expect(screen.getByText("Received")).toBeInTheDocument();
  expect(screen.getByText("Failed in this block")).toBeInTheDocument();
  expect(screen.getByText("Failed in this block")).toHaveClass(
    "tw-text-rose-300"
  );
});

it.each(["not_found", "no_identity"])(
  "retracts cached transactions on a first-page %s",
  async (code) => {
    get
      .mockResolvedValueOnce(page({ transactions: [rating] }))
      .mockRejectedValueOnce(new ChainGatewayError(404, code, "missing"));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={client}>
        <IdentityHistory
          profile={{ handle: "north", chain_id: principal } as ApiIdentity}
        />
      </QueryClientProvider>
    );
    expect(await screen.findByText("Received")).toBeVisible();
    await act(async () => {
      await client.refetchQueries();
    });
    expect(await screen.findByText(/isn't available/)).toBeVisible();
    get.mockRejectedValueOnce(new Error("offline"));
    await act(async () => {
      await client.refetchQueries();
    });
    expect(screen.queryByText("Received")).toBeNull();
    expect(
      JSON.stringify(
        client
          .getQueryCache()
          .getAll()
          .map((q) => q.state.data)
      )
    ).not.toContain(tx);
  }
);
it("retains the first page when an older cursor goes missing", async () => {
  get
    .mockResolvedValueOnce(page({ transactions: [rating] }, tx))
    .mockRejectedValueOnce(new ChainGatewayError(404, "not_found", "missing"));
  show();
  fireEvent.click(
    await screen.findByRole("button", { name: "Show older transactions" })
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Couldn't load older transactions."
  );
  expect(screen.getByText("Received")).toBeVisible();
});
