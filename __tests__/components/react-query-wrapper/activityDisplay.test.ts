import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { followCanonicalDisplay } from "@/components/react-query-wrapper/canonicalDisplay";
import {
  convertActivityLogParams,
  INITIAL_ACTIVITY_LOGS_PARAMS,
} from "@/helpers/profile-logs.helpers";
import { profileActivityLogsQueryOptions } from "@/services/api/profile-page-queries";
import {
  observeNetworkActivity,
  takeNetworkActivityRecheck,
} from "@/services/api/activity-display";

const mockRead = jest.fn();
let mockViewer: string | null;
jest.mock("@/lib/chain-identity/config", () => ({
  getChainGatewayUrl: () => "https://gateway.example.test",
}));
jest.mock("@/config/env", () => ({
  publicEnv: { NEXT_PUBLIC_CHAIN_NETWORK_ID: "0x" + "aa".repeat(32) },
}));
jest.mock("@/services/auth/profile-query-viewer", () => ({
  getCurrentProfileQueryViewer: () => mockViewer,
}));
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: (args: unknown) => mockRead(args),
}));

const first = convertActivityLogParams({
  params: INITIAL_ACTIVITY_LOGS_PARAMS,
  disableActiveGroup: true,
});
let root: string;
let source: string | null;
const tick = () => jest.advanceTimersByTimeAsync(2_000);

function setup() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity, staleTime: Infinity },
    },
  });
  const options = () => profileActivityLogsQueryOptions(first, mockViewer);
  const observer = new QueryObserver(client, options());
  const off = observer.subscribe(() => undefined);
  const stop = followCanonicalDisplay(client, async () => ({
    ready: true,
    head: {
      network: "0x" + "aa".repeat(32),
      height: 41,
      root: "0x" + root.repeat(32),
    },
    finalized: { height: 30 },
  }));
  return {
    client,
    observer,
    switchViewer: () => observer.setOptions(options()),
    close() {
      stop?.();
      off();
      client.clear();
    },
  };
}

beforeEach(() => {
  jest.useFakeTimers();
  root = "11";
  source = "completed";
  mockViewer = null;
  mockRead.mockReset().mockImplementation(async ({ onDisplaySource }) => {
    onDisplaySource?.(source);
    return {
      data: source === "completed" && root === "22" ? [{ id: "row" }] : [],
      next: false,
    };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});

it("rechecks an explicit fallback on resume, then rolls back the row", async () => {
  const hidden = jest.spyOn(document, "hidden", "get").mockReturnValue(false);
  const { observer, close } = setup();
  try {
    await tick();
    source = "finalized";
    root = "22";
    await tick();
    const reads = mockRead.mock.calls.length;
    expect(observer.getCurrentResult().data?.data).toEqual([]);
    source = "completed";
    hidden.mockReturnValue(true);
    await tick();
    expect(mockRead).toHaveBeenCalledTimes(reads);
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    await jest.advanceTimersByTimeAsync(0);
    expect(mockRead).toHaveBeenCalledTimes(reads + 1);
    expect(observer.getCurrentResult().data?.data).toEqual([{ id: "row" }]);
    root = "33";
    await tick();
    expect(observer.getCurrentResult().data?.data).toEqual([]);
  } finally {
    close();
  }
});

it("bounds one uninterrupted fallback across stamps and isolates viewers", async () => {
  const { switchViewer, close } = setup();
  try {
    await tick();
    source = "finalized";
    root = "22";
    await tick();
    const reads = mockRead.mock.calls.length;
    await jest.advanceTimersByTimeAsync(120_000);
    expect(mockRead).toHaveBeenCalledTimes(reads + 1);
    root = "33";
    await tick();
    await tick();
    expect(mockRead).toHaveBeenCalledTimes(reads + 2);
    mockViewer = "other";
    switchViewer();
    await tick();
    await tick();
    expect(mockRead).toHaveBeenCalledTimes(reads + 4);
    source = "completed";
    root = "44";
    await tick();
    source = "finalized";
    root = "55";
    await tick();
    await tick();
    expect(mockRead).toHaveBeenCalledTimes(reads + 7);
  } finally {
    close();
  }
});

it("does not retry missing headers or carry retired reads into another account", async () => {
  const { observer, switchViewer, close } = setup();
  try {
    await tick();
    source = "finalized";
    root = "22";
    await tick();
    const reads = mockRead.mock.calls.length;
    mockViewer = "new";
    source = null;
    switchViewer();
    expect(observer.getCurrentResult().data).toBeUndefined();
    await tick();
    await tick();
    expect(mockRead).toHaveBeenCalledTimes(reads + 1);
    expect(observer.getCurrentResult().data?.data).toEqual([]);
  } finally {
    close();
  }
});

it("ignores scoped, filtered, paged and superseded replies", async () => {
  const { observer, client, close } = setup();
  try {
    await tick();
    const query = observer.getCurrentQuery();
    const context = { client, queryKey: query.queryKey };
    for (const change of [
      { page: "2" },
      { log_type: "RATING_EDIT" },
      { target: "other" },
      { profile: "other" },
      { group_id: "" },
      { group_id: "example" },
    ])
      expect(
        observeNetworkActivity({ ...first, ...change }, context)
      ).toBeUndefined();
    const old = observeNetworkActivity(first, context);
    observeNetworkActivity(first, context)?.("completed");
    old?.("finalized");
    expect(takeNetworkActivityRecheck(query)).toBe(false);
  } finally {
    close();
  }
});
