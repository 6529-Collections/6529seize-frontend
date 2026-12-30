import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createContext, memo, useContext, type ReactNode } from "react";
import { MyStreamWaveQueryContext } from "@/components/brain/my-stream/MyStreamWaveQueryContext";
import PublicWaveEntry from "@/components/brain/my-stream/tabs/PublicWaveEntry";
import { createGeneralQueryHandlers } from "@/components/react-query-wrapper/ReactQueryWrapper.generalHandlers";
import { createWaveQueryHandlers } from "@/components/react-query-wrapper/ReactQueryWrapper.waveHandlers";
import { ApiWaveType } from "@/generated/models/ApiWaveType";
import { useWaveData } from "@/hooks/useWaveData";
import { getWaveQueryKey } from "@/services/api/wave-query";

const mockSignedIn = createContext(false);
const mockFetch = jest.fn();
const mockSign = jest.fn();
const mockObserve = jest.fn();
const mockJoin = jest.fn();
const waveId = "fbacc093-dae7-4a50-968c-784ef4f416a5";
const installation = { route: {} };
jest.mock("@/services/api/common-api", () => ({
  commonApiFetch: (args: unknown) => mockFetch(args),
  getStructuredApiErrorStatus: () => 403,
}));
jest.mock("@/components/react-query-wrapper/ReactQueryWrapper", () =>
  jest.requireActual("@/components/react-query-wrapper/query-keys")
);
jest.mock("@/lib/wave-peer/public-assignment", () => ({
  designatedWave: () => ({ waveUuid: waveId }),
}));
jest.mock("@/components/auth/SeizeConnectContext", () => ({
  useSeizeConnectContext: () => ({
    connectionState: "disconnected",
    hasActiveWalletAddress: false,
  }),
}));
jest.mock("@/components/brain/my-stream/tabs/useDirectWaveViewer", () => ({
  useDirectWaveViewer: () =>
    useContext(mockSignedIn)
      ? { address: "fixture", profileId: "direct" }
      : null,
}));
jest.mock("@/components/auth/useAppGrantSigner", () => ({
  useAppGrantSigner: () => mockSign,
}));
jest.mock("@/components/e2ee/ui/E2eeDialog", () => ({
  E2eeDialog: ({ children }: { children: ReactNode }) => (
    <div role="dialog">{children}</div>
  ),
}));
jest.mock("@/lib/wave-peer/public-account", () => ({
  deviceAudience: () => "6529.io",
  openPeerAccount: () => ({
    current: () => true,
    close: jest.fn(),
    signal: new AbortController().signal,
  }),
}));
jest.mock("@/lib/wave-peer/public-identity", () => ({ peerLogin: jest.fn() }));
jest.mock("@/lib/wave-peer/public-installation", () => ({
  installedPeerWave: () => installation,
}));
jest.mock("@/lib/wave-peer/public-enrollment", () => ({
  joinPeer: () => mockJoin(),
}));
jest.mock("@/lib/wave-peer/public-device", () => ({
  onPeerWithdrawal: () => () => undefined,
  readPeerDevice: async () => undefined,
  consentState: () => null,
}));
jest.mock("@/lib/wave-peer/public-head", () => ({
  createPeerVerifier: () => ({
    watch: jest.fn(),
    close: jest.fn(),
    observe: () => mockObserve(),
  }),
  bindPeerView: (_: unknown, view: unknown) => view,
}));
jest.mock("@/lib/wave-peer/public-relay", () => ({ openPeerRelay: jest.fn() }));
jest.mock("@/lib/wave-peer/public-publish", () => ({
  publishPeerPost: jest.fn(),
}));
jest.mock("@/lib/wave-peer/public-packet", () => ({
  isValidPublicText: jest.fn(),
}));
jest.mock("@/lib/wave-peer/public-timeline", () => ({
  peerTimeline: () => ({ clear: jest.fn() }),
}));

const wave = (eligible: boolean | undefined, next?: number) => ({
  id: waveId,
  wave: { type: ApiWaveType.Chat },
  visibility: { scope: { group: null } },
  chat: {
    scope: { group: null },
    enabled: true,
    authenticated_user_eligible: eligible,
    next_drop_allowed: next,
  },
  subscribed_actions: [],
});

const Wave = memo(function Wave() {
  const query = useWaveData({ waveId });
  return (
    <MyStreamWaveQueryContext.Provider value={query}>
      {query.data && <PublicWaveEntry wave={query.data} />}
    </MyStreamWaveQueryContext.Provider>
  );
});

function renderWave(row = wave(false)) {
  const client = new QueryClient();
  client.setQueryData(getWaveQueryKey(waveId), row);
  const tree = (direct: boolean) => (
    <QueryClientProvider client={client}>
      <mockSignedIn.Provider value={direct}>
        <Wave />
      </mockSignedIn.Provider>
    </QueryClientProvider>
  );
  const view = render(tree(false));
  return {
    client,
    signIn: () => view.rerender(tree(true)),
    release: () => {
      view.unmount();
      client.clear();
    },
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockFetch.mockReset();
  mockObserve.mockResolvedValue({
    generation: 1,
    watch: jest.fn(),
    current: () => true,
    validUntilMs: Date.now() + 60_000,
  });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

async function expectHeld() {
  expect(await screen.findByText("Disconnected")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  expect(mockObserve).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
}

it("reattaches after sign-in and waits for Check again when Wave Join changes permission", async () => {
  const { client, signIn, release } = renderWave();
  expect(screen.getByRole("button", { name: "Sign in for P2P" })).toBeVisible();
  mockFetch
    .mockResolvedValueOnce(wave(false))
    .mockResolvedValueOnce(wave(true));
  act(() => createGeneralQueryHandlers(client, jest.fn()).invalidateAll());
  signIn();
  await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
  await waitFor(() =>
    expect(client.getQueryData(getWaveQueryKey(waveId))).toEqual(wave(false))
  );
  fireEvent.click(await screen.findByRole("button", { name: "P2P" }));
  await expectHeld();
  jest.useFakeTimers();
  act(() =>
    createWaveQueryHandlers(client).onWaveFollowChange({
      waveId,
      following: true,
    })
  );
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1000);
  });
  const retry = await screen.findByRole("button", { name: "Check again" });
  expect(mockFetch).toHaveBeenCalledTimes(2);
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  expect(mockObserve).not.toHaveBeenCalled();
  fireEvent.click(retry);
  expect(
    await screen.findByRole("button", { name: "Join on this device" })
  ).toBeEnabled();
  expect(mockObserve).toHaveBeenCalledTimes(1);
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  release();
});

it.each([
  ["a denial", wave(false)],
  ["missing permission", wave(undefined)],
  ["a cooldown", wave(false, Date.now() + 60_000)],
  ["an optimistic cooldown", wave(true, Date.now() + 60_000)],
  ["an expired cooldown awaiting confirmation", wave(false, Date.now() - 1)],
] as const)(
  "keeps %s closed without refetching an existing row",
  async (_, row) => {
    const { signIn, release } = renderWave(row);
    signIn();
    fireEvent.click(await screen.findByRole("button", { name: "P2P" }));
    await expectHeld();
    expect(mockFetch).not.toHaveBeenCalled();
    release();
  }
);

it("restores after sign-in finishes with the direct action already mounted", async () => {
  const { client, signIn, release } = renderWave();
  signIn();
  await screen.findByRole("button", { name: "P2P" });
  expect(mockFetch).not.toHaveBeenCalled();
  mockFetch.mockResolvedValueOnce(wave(true));
  act(() => createGeneralQueryHandlers(client, jest.fn()).invalidateAll());
  await waitFor(() =>
    expect(client.getQueryData(getWaveQueryKey(waveId))).toEqual(wave(true))
  );
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(mockFetch).toHaveBeenCalledWith(
    expect.objectContaining({ endpoint: "waves/" + waveId, cache: "no-store" })
  );
  expect(mockObserve).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "P2P" }));
  expect(
    await screen.findByRole("button", { name: "Join on this device" })
  ).toBeEnabled();
  expect(mockObserve).toHaveBeenCalledTimes(1);
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  release();
});

it("defers a hidden sign-in until visible and keeps a fresh denial closed", async () => {
  const visibility = jest
    .spyOn(document, "visibilityState", "get")
    .mockReturnValue("hidden");
  const { client, signIn, release } = renderWave();
  mockFetch.mockResolvedValueOnce(wave(false));
  act(() => createGeneralQueryHandlers(client, jest.fn()).invalidateAll());
  signIn();
  await screen.findByRole("button", { name: "P2P" });
  expect(mockFetch).not.toHaveBeenCalled();
  visibility.mockRestore();
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await waitFor(() =>
    expect(client.getQueryData(getWaveQueryKey(waveId))).toEqual(wave(false))
  );
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(mockObserve).not.toHaveBeenCalled();
  fireEvent.click(await screen.findByRole("button", { name: "P2P" }));
  await expectHeld();
  release();
});

it("discards the former viewer's positive result if fresh Wave access fails", async () => {
  const { client, signIn, release } = renderWave(wave(true));
  mockFetch.mockRejectedValueOnce(new Error("forbidden"));
  act(() => createGeneralQueryHandlers(client, jest.fn()).invalidateAll());
  signIn();
  await waitFor(() =>
    expect(client.getQueryState(getWaveQueryKey(waveId))?.status).toBe("error")
  );
  await waitFor(() =>
    expect(screen.queryByRole("button", { name: "P2P" })).toBeNull()
  );
  expect(mockFetch).toHaveBeenCalledTimes(1);
  expect(mockObserve).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  release();
});

it("keeps ordinary subscription changes separate from cooldown and consent", async () => {
  const { client, signIn, release } = renderWave(wave(true));
  signIn();
  fireEvent.click(await screen.findByRole("button", { name: "P2P" }));
  expect(
    await screen.findByRole("button", { name: "Join on this device" })
  ).toBeEnabled();
  act(() => {
    client.setQueryData(getWaveQueryKey(waveId), {
      ...wave(true),
      subscribed_actions: ["DROP_CREATED"],
    });
  });
  expect(
    screen.getByRole("button", { name: "Join on this device" })
  ).toBeEnabled();
  act(() => {
    client.setQueryData(
      getWaveQueryKey(waveId),
      wave(true, Date.now() + 60_000)
    );
  });
  expect(await screen.findByText("Disconnected")).toBeVisible();
  expect(screen.queryByRole("button", { name: "Check again" })).toBeNull();
  act(() => {
    client.setQueryData(getWaveQueryKey(waveId), wave(true));
  });
  expect(
    await screen.findByRole("button", { name: "Check again" })
  ).toBeEnabled();
  expect(
    screen.queryByRole("button", { name: "Join on this device" })
  ).toBeNull();
  expect(mockObserve).toHaveBeenCalledTimes(1);
  expect(mockFetch).not.toHaveBeenCalled();
  expect(mockJoin).not.toHaveBeenCalled();
  expect(mockSign).not.toHaveBeenCalled();
  release();
});
