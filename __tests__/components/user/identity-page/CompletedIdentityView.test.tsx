import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { Hex } from "viem";
import { useAuth } from "@/components/auth/Auth";
import CompletedIdentityView from "@/components/user/identity-page/CompletedIdentityView";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { readCompletedIdentity } from "@/lib/identity-page/completedIdentity";
import { commonApiFetch } from "@/services/api/common-api";
import { followCanonicalDisplay } from "@/components/react-query-wrapper/canonicalDisplay";
import { isNetworkDisplay } from "@/components/react-query-wrapper/canonicalDisplayQueries";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";

const mockRefresh = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: mockRefresh }),
}));
jest.mock("@/components/auth/Auth", () => ({ useAuth: jest.fn() }));
jest.mock("@/hooks/useBrowserLocale", () => ({
  useBrowserLocale: () => "en-US",
}));
jest.mock("@/hooks/useHasHydrated", () => ({ useHasHydrated: () => true }));
jest.mock("@/services/api/common-api", () => ({ commonApiFetch: jest.fn() }));
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
}));
jest.mock("@/lib/chain-identity/operation", () => ({
  expectedNetworkId: () => null,
}));
jest.mock("@/lib/identity-page/switches", () => ({
  isTransactionsPageOn: () => true,
}));
jest.mock("@/config/env", () => ({
  publicEnv: { NEXT_PUBLIC_CHAIN_NETWORK_ID: "0x" + "cc".repeat(32) },
}));
const word = (x: string): Hex => `0x${x.repeat(32)}`;
const first = {
  network: word("cc"),
  height: 101,
  root: word("ad"),
  chain_id: word("ab"),
  created_height: 101,
  finalized_height: 100,
  rep: 112,
  cic: 31,
  level: null,
};
const wallet = "0x" + "ae".repeat(20);
const fetchPublic = jest.mocked(commonApiFetch);
const history = jest.spyOn(chainGateway, "getIdentityHistory");
beforeEach(() => {
  fetchPublic.mockReset();
  history.mockReset();
  mockRefresh.mockClear();
});
afterAll(() => history.mockRestore());
async function show() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  });
  await act(async () => {
    render(
      <QueryClientProvider client={client}>
        <CompletedIdentityView snapshot={first} user={first.chain_id} history />
      </QueryClientProvider>
    );
  });
  return client;
}
function response(snapshot: typeof first, includes: boolean) {
  return {
    read: snapshot,
    next: null,
    data: {
      principalId: first.chain_id,
      wallets: [wallet],
      asOf: { height: snapshot.height, root: snapshot.root },
      transactions: includes
        ? [
            {
              id: word("11"),
              name: "IDENTITY_CREATE",
              via: [wallet],
              op: {},
              state: snapshot.finalized_height === 101 ? "final" : "in_block",
              result: { ok: true },
              block: {
                height: 101,
                final: snapshot.finalized_height === 101,
                time: 1796202000000,
              },
            },
          ]
        : [],
      more: false,
      complete: true,
    },
  };
}
it.each(["owner", "visitor"])(
  "keeps %s read only across replacement, finality and disappearance",
  async (viewer) => {
    (useAuth as jest.Mock).mockReturnValue({
      connectedProfile:
        viewer === "owner" ? { chain_id: first.chain_id } : null,
    });
    let current = first;
    fetchPublic.mockImplementation(async () => current);
    history.mockImplementation(async () =>
      response(current, current.root === first.root)
    );
    const client = await show();
    const refresh = async () =>
      act(async () => {
        await client.refetchQueries({ predicate: isNetworkDisplay });
      });
    expect(await screen.findByText("In a block")).toBeVisible();
    const row = screen.getByText("In a block").closest("li");
    expect(row).not.toBeNull();
    expect(
      row?.querySelector('[data-sentence], div[aria-hidden="true"]')
    ).toBeNull();
    expect(screen.getByText(/creation is not final/)).toBeVisible();
    expect(fetchPublic).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: `identities/${first.chain_id}/completed`,
        includeWalletAuth: false,
        cache: "no-store",
      })
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(client.getQueriesData({ queryKey: [QueryKey.PROFILE] })).toEqual([]);
    expect(useAuth).not.toHaveBeenCalled();
    current = { ...first, root: word("ae"), rep: 315 };
    await refresh();
    expect(await screen.findByText("315")).toBeVisible();
    expect(await screen.findByText("No transactions yet.")).toBeVisible();
    expect(screen.queryByText("In a block")).toBeNull();
    current = { ...first, finalized_height: 101 };
    await refresh();
    expect(await screen.findByText("Final")).toBeVisible();
    expect(screen.getByText(/Creation confirmed/)).toBeVisible();
    fetchPublic.mockRejectedValue({ status: 404 });
    await refresh();
    expect(await screen.findByText(/couldn't verify/)).toBeVisible();
    expect(screen.queryByText(first.chain_id)).toBeNull();
    expect(screen.queryByText("Final")).toBeNull();
    fetchPublic.mockResolvedValue(current);
    fireEvent.click(screen.getByRole("button", { name: "Refresh identity" }));
    expect(await screen.findByText(/Creation confirmed/)).toBeVisible();
    expect(mockRefresh).toHaveBeenCalledTimes(1);
  }
);
it("does not reassign a handle on a replacement block", async () => {
  fetchPublic.mockResolvedValue({ ...first, chain_id: word("de") });
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <CompletedIdentityView user="alice" snapshot={first} history={false} />
    </QueryClientProvider>
  );
  await waitFor(() =>
    expect(screen.getByText(/couldn't verify/)).toBeVisible()
  );
  expect(screen.queryByText(first.chain_id)).toBeNull();
  expect(history).not.toHaveBeenCalled();
});
it("keeps test and regular aliases separate on public completed reads", async () => {
  const regular = { ...first, chain_id: word("de") };
  fetchPublic.mockResolvedValueOnce(first).mockResolvedValueOnce(regular);
  await expect(readCompletedIdentity("T%2DRiverbot")).resolves.toEqual(first);
  await expect(readCompletedIdentity("Riverbot")).resolves.toEqual(regular);
  expect(fetchPublic.mock.calls.map(([args]) => args.endpoint)).toEqual([
    "identities/t-riverbot/completed",
    "identities/riverbot/completed",
  ]);
});
it.each([wallet, "t-1234567890123"])(
  "accepts the completed route for %s",
  async (user) => {
    fetchPublic.mockResolvedValue(first);
    await expect(readCompletedIdentity(user)).resolves.toEqual(first);
    expect(fetchPublic).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: `identities/${user}/completed`,
        includeWalletAuth: false,
        cache: "no-store",
      })
    );
  }
);
it.each([
  "t-1234567",
  "t-12345678901234",
  "t-river-bot",
  "t-riverbot%2Fhistory",
  "0x" + "00".repeat(20),
  word("00"),
])("rejects invalid completed routes before fetching %s", async (user) => {
  await expect(readCompletedIdentity(user)).rejects.toThrow("Invalid identity");
  expect(fetchPublic).not.toHaveBeenCalled();
});
it("shows the test alias only while its confirmed identity matches", async () => {
  const client = new QueryClient();
  const confirmed = { ...first, finalized_height: first.created_height };
  fetchPublic.mockResolvedValue(first);
  render(
    <QueryClientProvider client={client}>
      <CompletedIdentityView
        user="t-riverbot"
        snapshot={first}
        history={false}
      />
    </QueryClientProvider>
  );
  await waitFor(() => expect(client.isFetching()).toBe(0));
  expect(screen.queryByText("T-riverbot")).toBeNull();
  fetchPublic.mockResolvedValue(confirmed);
  await act(async () => client.refetchQueries());
  expect(await screen.findByText("T-riverbot")).toBeVisible();
  expect(screen.getByRole("link")).toHaveAttribute(
    "href",
    `/${first.chain_id}/history`
  );
  fetchPublic.mockResolvedValue({ ...confirmed, chain_id: word("de") });
  await act(async () => client.refetchQueries());
  expect(await screen.findByText(/couldn't verify/)).toBeVisible();
  expect(screen.queryByText("T-riverbot")).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
});
it.each([
  { chain_id: word("fa") },
  { network: word("ab") },
  { root: word("00") },
  { created_height: 102 },
  { finalized_height: 102 },
  { height: 0 },
  { rep: 0.1 },
  { rep: Number.MAX_SAFE_INTEGER + 1 },
])("rejects an inconsistent read %#", async (fields) => {
  fetchPublic.mockResolvedValue({ ...first, ...fields });
  await expect(readCompletedIdentity(first.chain_id)).rejects.toThrow();
});
it("keeps only public fields in the server snapshot", async () => {
  fetchPublic.mockResolvedValue({
    ...first,
    wallets: [wallet],
    media: "hidden",
    id: "local",
    handle: "private",
  });
  await expect(readCompletedIdentity("Alice")).resolves.toEqual(first);
});

it("withdraws the preview when only site visibility changes", async () => {
  jest.useFakeTimers();
  fetchPublic
    .mockResolvedValueOnce(first)
    .mockRejectedValue(new Error("withdrawn"));
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <CompletedIdentityView user="alice" snapshot={first} history={false} />
    </QueryClientProvider>
  );
  try {
    expect(await screen.findByText(first.chain_id)).toBeVisible();
    await act(() => jest.advanceTimersByTimeAsync(10_050));
    expect(await screen.findByText(/couldn't verify/)).toBeVisible();
    expect(screen.queryByText(first.chain_id)).toBeNull();
  } finally {
    view.unmount();
    client.clear();
    jest.useRealTimers();
  }
});

it.each([
  { code: 404, id: "mapped", principal: first.chain_id, refreshes: 1 },
  { code: 404, id: "other", principal: word("de"), refreshes: 0 },
  { code: 404, id: null, principal: first.chain_id, refreshes: 0 },
  { code: 403, id: "denied", principal: first.chain_id, refreshes: 0 },
])(
  "hands off a withdrawn identity only after verifying the site binding %#",
  async ({ code, id, principal, refreshes }) => {
    jest.useFakeTimers();
    fetchPublic
      .mockResolvedValueOnce(first)
      .mockRejectedValueOnce({ status: code })
      .mockResolvedValue({ id, chain_id: principal });
    const client = new QueryClient();
    const view = render(
      <QueryClientProvider client={client}>
        <CompletedIdentityView user="alice" snapshot={first} history={false} />
      </QueryClientProvider>
    );
    const stop = followCanonicalDisplay(client, async () => ({
      ready: true,
      head: first,
      finalized: { height: 100 },
    }));
    try {
      await act(() => jest.advanceTimersByTimeAsync(2_100));
      await act(() => jest.advanceTimersByTimeAsync(30_000));
      expect(screen.queryByText(first.chain_id)).toBeNull();
      expect(screen.queryByText(principal)).toBeNull();
      expect(fetchPublic).toHaveBeenCalledTimes(code === 404 ? 3 : 2);
      if (code === 404) {
        expect(fetchPublic).toHaveBeenLastCalledWith(
          expect.objectContaining({
            endpoint: "identities/alice",
            includeWalletAuth: false,
            cache: "no-store",
          })
        );
      }
      expect(mockRefresh).toHaveBeenCalledTimes(refreshes);
    } finally {
      stop?.();
      view.unmount();
      client.clear();
      jest.useRealTimers();
    }
  }
);
