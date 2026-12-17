import { PtdhTooManyError } from "@/lib/chain-ptdh/gateway";
import { subscribeToDisplay } from "@/services/api/network-display";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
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
