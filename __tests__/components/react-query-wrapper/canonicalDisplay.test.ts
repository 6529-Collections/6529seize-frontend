import { PtdhTooManyError } from "@/lib/chain-ptdh/gateway";
import {
  observeGivenRatings,
  profileDisplay,
  reportNetworkDisplay,
  subscribeToDisplay,
} from "@/services/api/network-display";
import {
  InfiniteQueryObserver,
  QueryClient,
  QueryObserver,
} from "@tanstack/react-query";
import { followCanonicalDisplay } from "@/components/react-query-wrapper/canonicalDisplay";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
}));
jest.mock("@/config/env", () => ({
  publicEnv: { NEXT_PUBLIC_CHAIN_NETWORK_ID: "0x" + "aa".repeat(32) },
}));
const status = (root: string, finalized = 12) => ({
  ready: true,
  head: {
    network: "0x" + "aa".repeat(32),
    height: 15,
    root: "0x" + root.repeat(32),
  },
  finalized: { height: finalized },
});
const tick = () => jest.advanceTimersByTimeAsync(2000);
beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});
it("updates the open recipient and visitor views without an outgoing write, then rolls back a replacement block", async () => {
  const client = new QueryClient();
  let value = 5;
  const read = jest.fn().mockResolvedValue(status("bb"));
  const keys = [
    [QueryKey.PROFILE, "alice"],
    [QueryKey.CIC_OVERVIEW, "alice"],
    [QueryKey.REP_OVERVIEW, "alice"],
    [QueryKey.PROFILE_LOGS, "alice"],
    [QueryKey.REP_CATEGORIES, "alice"],
    [QueryKey.CHAIN_IDENTITY, "identity-page", "history", "alice"],
    [QueryKey.CHAIN_IDENTITY, "rating-allowance", "alice"],
    [QueryKey.CHAIN_IDENTITY, "balances", "0xabc", "alice"],
    [QueryKey.CHAIN_IDENTITY, "given", "alice"],
    [QueryKey.CHAIN_IDENTITY, "identity-page", "rules", "0xabc"],
    [QueryKey.PROXY_TDH, "lists", "alice", "0xabc"],
    [QueryKey.PROXY_TDH, "lists", "signing", ""],
    [QueryKey.PROXY_TDH, "lists", null, "0xabc"],
    [QueryKey.WAVE_POLLS, "abc"],
    [QueryKey.DROP, "chain-poll", "drop-1"],
    [QueryKey.COMPETITION_RESOURCE, "d", "voters", "display"],
    [QueryKey.COMPETITION_RESOURCE, "d", "activity", "display"],
  ];
  const observe = (queryKey: readonly unknown[]) =>
    new QueryObserver(client, {
      queryKey,
      queryFn: async () => value,
      initialData: 5,
      staleTime: Infinity,
      gcTime: Infinity,
    }).subscribe(() => undefined);
  const off = keys.map(observe);
  off.push(subscribeToDisplay("Alice", () => undefined));
  const other = [QueryKey.PROFILE, "bob"];
  const drop = [QueryKey.DROP, { dropId: "listed" }];
  const excluded = ["signing", "rate", "recipient", "object", "label"].map(
    (part) => [QueryKey.PROXY_TDH, part, "alice"]
  );
  excluded.push(
    [QueryKey.COMPETITION_RESOURCE, "d", "votes/me"],
    [QueryKey.COMPETITION_RESOURCE, "d", "voters"],
    [QueryKey.CHAIN_IDENTITY, "identity-page", "control", "alice"],
    [QueryKey.CHAIN_IDENTITY, "transactions", "quote", "alice"],
    [QueryKey.CHAIN_IDENTITY, "session", "alice"]
  );
  off.push(observe(other), observe(drop), ...excluded.map(observe));
  client.setQueryData(drop, { chain_id: "listed" });
  client.setQueryData([QueryKey.PROFILE, "inactive"], 5);
  const unrelated = observe(["ethereum"]);
  const stop = followCanonicalDisplay(client, read);
  await tick();
  value = 125;
  await tick();
  expect(client.getQueryData(keys[0]!)).toBe(5);
  read.mockResolvedValue(status("cc"));
  await tick();
  for (const key of keys) expect(client.getQueryData(key)).toBe(125);
  expect(client.getQueryData(["ethereum"])).toBe(5);
  expect(client.getQueryData([QueryKey.PROFILE, "inactive"])).toBe(5);
  value = 5;
  read
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValueOnce({ ...status("dd"), ready: false })
    .mockResolvedValueOnce({
      ...status("dd"),
      head: { ...status("dd").head, network: "0x" + "ff".repeat(32) },
    });
  await tick();
  await tick();
  await tick();
  for (const key of keys) expect(client.getQueryData(key)).toBe(125);
  read.mockResolvedValue(status("dd"));
  await tick();
  for (const key of keys) expect(client.getQueryData(key)).toBe(5);
  value = 6;
  read.mockResolvedValue(status("dd", 13));
  await tick();
  for (const key of keys) expect(client.getQueryData(key)).toBe(6);
  for (const key of excluded) expect(client.getQueryData(key)).toBe(5);
  expect(client.getQueryData(other)).toBe(5);
  expect(client.getQueryData(drop)).toEqual({ chain_id: "listed" });
  off.forEach((dispose) => dispose());
  read.mockClear();
  await tick();
  expect(read).not.toHaveBeenCalled();
  unrelated();
  stop?.();
  client.clear();
});

it("refreshes visible Proxy TDH lists when a hidden tab returns", async () => {
  const client = new QueryClient();
  const key = [QueryKey.PROXY_TDH, "lists", "alice", ""];
  const read = jest.fn().mockResolvedValue(status("bb"));
  const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(true);
  const off = new QueryObserver(client, {
    queryKey: key,
    queryFn: async () => 10,
    initialData: 5,
    staleTime: Infinity,
  }).subscribe(() => undefined);
  const stop = followCanonicalDisplay(client, read);
  try {
    await tick();
    expect(read).not.toHaveBeenCalled();
    expect(client.getQueryData(key)).toBe(5);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await jest.advanceTimersByTimeAsync(0);
    expect(client.getQueryData(key)).toBe(10);
  } finally {
    hidden.mockRestore();
    off();
    stop?.();
    client.clear();
  }
});

it("retries a failed active poll read at the same root", async () => {
  const client = new QueryClient();
  const key = [QueryKey.DROP, "chain-poll", "drop-1"];
  const totals = jest
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(3);
  const off = new QueryObserver(client, {
    queryKey: key,
    queryFn: totals,
    initialData: 9,
    retry: false,
    staleTime: Infinity,
    gcTime: Infinity,
  }).subscribe(() => undefined);
  const stop = followCanonicalDisplay(client, async () => status("bb"));
  try {
    await tick();
    expect(client.getQueryState(key)?.status).toBe("error");
    expect(client.getQueryData(key)).toBe(9);
    await tick();
    expect(totals).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(key)).toBe(3);
  } finally {
    off();
    stop?.();
    client.clear();
  }
});

it("leaves oversized lists alone until a new visit but retries transient failures", async () => {
  const client = new QueryClient();
  const read = jest.fn().mockResolvedValue(status("bb"));
  const tooLong = new PtdhTooManyError();
  const lists = jest.fn().mockRejectedValueOnce(tooLong).mockResolvedValue(1);
  const other = jest
    .fn()
    .mockRejectedValueOnce(new Error("offline"))
    .mockResolvedValue(2);
  const key = [QueryKey.PROXY_TDH, "lists", "alice", ""];
  const options = { queryKey: key, queryFn: lists, retry: false };
  let off = new QueryObserver(client, options).subscribe(() => undefined);
  const stopOther = new QueryObserver(client, {
    ...options,
    queryKey: [QueryKey.PROXY_TDH, "lists", "bob", ""],
    queryFn: other,
  }).subscribe(() => undefined);
  const stop = followCanonicalDisplay(client, read);
  try {
    await jest.advanceTimersByTimeAsync(0);
    expect(client.getQueryState(key)?.error).toBe(tooLong);
    await tick();
    await tick();
    expect(other).toHaveBeenCalledTimes(2);
    read.mockResolvedValue(status("cc"));
    await tick();
    expect(other).toHaveBeenCalledTimes(3);
    expect(lists).toHaveBeenCalledTimes(1);
    off();
    off = new QueryObserver(client, options).subscribe(() => undefined);
    await jest.advanceTimersByTimeAsync(0);
    expect(lists).toHaveBeenCalledTimes(2);
    expect(client.getQueryData(key)).toBe(1);
  } finally {
    off();
    stopOther();
    stop?.();
    client.clear();
  }
});

it.each([false, true])(
  "recovers cached activity and an old late read after a rollback (restart %s)",
  async (restart) => {
    const client = new QueryClient();
    const read = jest.fn().mockResolvedValue(status("bb"));
    const key = [QueryKey.IDENTITY_ACTIVITY, "alice"];
    const wallet = [QueryKey.CHAIN_IDENTITY, "transactions", "held", "a"];
    const prior = [QueryKey.CHAIN_IDENTITY, "rating-allowance", "a"];
    const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(false);
    const view = (queryKey: string[], queryFn: () => Promise<number>) =>
      new QueryObserver(client, {
        queryKey,
        queryFn,
        staleTime: 900_000,
        gcTime: Infinity,
        retry: false,
      }).subscribe(() => undefined);
    client.setQueryData(prior, 9);
    let value = 9;
    const current = async () => value;
    let finish!: (n: number) => void;
    const slow = new Promise<number>((resolve) => {
      finish = resolve;
    });
    const load = jest.fn(current).mockReturnValueOnce(slow);
    const offBalance = view(wallet, current);
    let stop = followCanonicalDisplay(client, read);
    let off: (() => void) | undefined;
    let offPrior: (() => void) | undefined;
    try {
      await tick();
      // This request outlives the view and finishes on the wrong block.
      const close = view(key, load);
      close();
      if (restart) {
        stop?.();
        stop = followCanonicalDisplay(client, read);
      }
      value = 0;
      read.mockResolvedValue(status("cc"));
      await tick();
      expect(client.getQueryData(wallet)).toBe(0);
      finish(9);
      await jest.advanceTimersByTimeAsync(0);
      hidden.mockReturnValue(true);
      off = view(key, load);
      offPrior = view(prior, current);
      await tick();
      expect(client.getQueryData(key)).toBe(9);
      expect(client.getQueryData(prior)).toBe(9);
      read.mockRejectedValueOnce(new Error("offline"));
      hidden.mockReturnValue(false);
      document.dispatchEvent(new Event("visibilitychange"));
      await jest.advanceTimersByTimeAsync(0);
      expect(client.getQueryData(key)).toBe(9);
      await tick();
      expect(client.getQueryData(key)).toBe(0);
      expect(client.getQueryData(prior)).toBe(0);
      await tick();
      expect(load).toHaveBeenCalledTimes(2);
    } finally {
      hidden.mockRestore();
      off?.();
      offPrior?.();
      offBalance();
      stop?.();
      client.clear();
    }
  }
);

it("does not repeat a fresh read or denied preview on the same stamp", async () => {
  const client = new QueryClient();
  const read = jest.fn().mockResolvedValue(status("bb"));
  const off = new QueryObserver(client, {
    queryKey: [QueryKey.CIC_OVERVIEW, "alice"],
    queryFn: async () => 1,
  }).subscribe(() => undefined);
  const stop = followCanonicalDisplay(client, read);
  const load = jest.fn(async () => 1);
  const deny = jest.fn().mockRejectedValue({ status: 403 });
  const stopNew: (() => void)[] = [];
  try {
    await tick();
    stopNew.push(
      new QueryObserver(client, {
        queryKey: [QueryKey.PROXY_TDH, "lists", "alice", "a"],
        queryFn: load,
      }).subscribe(() => undefined),
      new QueryObserver(client, {
        queryKey: [QueryKey.DROP, "chain-wave-revision", "w"],
        queryFn: deny,
        retry: false,
        meta: { sitePreview: true },
      }).subscribe(() => undefined)
    );
    await tick();
    await tick();
    expect(load).toHaveBeenCalledTimes(1);
    expect(deny).toHaveBeenCalledTimes(1);
    read.mockResolvedValue(status("cc"));
    await tick();
    expect(load).toHaveBeenCalledTimes(2);
    expect(deny).toHaveBeenCalledTimes(2);
  } finally {
    stopNew.forEach((dispose) => dispose());
    off();
    stop?.();
    client.clear();
  }
});

it.each(["incoming", "outgoing"] as const)(
  "drops a removed %s REP page warning only after the shorter list succeeds",
  async (direction) => {
    const client = new QueryClient();
    const off = subscribeToDisplay("Alice", jest.fn());
    const given = observeGivenRatings("Alice", "rep");
    const stop = followCanonicalDisplay(client, async () => status("bb"));
    const base = "https://example.test/api/profiles/alice/rep/categories?";
    const url = base + "direction=" + direction + "&page=";
    const other =
      base + (direction === "incoming" ? "direction=outgoing&" : "") + "page=2";
    let count = 3;
    let fail = false;
    const query = new InfiniteQueryObserver(client, {
      queryKey: [
        QueryKey.REP_CATEGORIES,
        { handleOrWallet: "alice", direction },
        null,
      ],
      initialPageParam: 1,
      retry: false,
      queryFn: async ({ pageParam }) => {
        if (fail && pageParam === 2) throw new Error("unavailable");
        reportNetworkDisplay(
          url + pageParam,
          pageParam === 1 ? "completed" : "finalized"
        );
        return { page: pageParam, next: pageParam < count };
      },
      getNextPageParam: (page) => (page.next ? page.page + 1 : undefined),
    });
    const unwatch = query.subscribe(() => undefined);
    try {
      await query.refetch();
      await query.fetchNextPage();
      await query.fetchNextPage();
      expect(profileDisplay("alice")).toBe("finalized");
      fail = true;
      count = 2;
      expect((await query.refetch()).isError).toBe(true);
      expect(profileDisplay("alice")).toBe("finalized");
      fail = false;
      await query.refetch();
      expect(profileDisplay("alice")).toBe("finalized");
      reportNetworkDisplay(other, "finalized");
      count = 1;
      expect((await query.refetch()).data?.pages).toHaveLength(1);
      expect(profileDisplay("alice")).toBe("finalized");
      reportNetworkDisplay(other, "completed");
      expect(profileDisplay("alice")).toBe("completed");
    } finally {
      unwatch();
      stop?.();
      given();
      off();
      client.clear();
    }
  }
);
