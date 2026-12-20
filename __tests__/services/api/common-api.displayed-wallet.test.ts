import {
  commonApiDelete,
  commonApiFetch,
  commonApiPatch,
  commonApiPost,
  commonApiPut,
  postPeerRequest,
} from "@/services/api/common-api";
import { getApiBase } from "@/services/api/api-endpoints";
import { getAuthJwt } from "@/services/auth/auth.utils";
import {
  DisplayedProfileChangedError,
  showSignedInWallet,
} from "@/services/auth/displayed-wallet-guard";

// Exercise the real request boundary even when Jest discovers the root API mock.
jest.unmock("@/services/api/common-api");

jest.mock("@/services/auth/auth.utils", () => ({
  AUTH_STORAGE_KEYS: { activeAddress: "6529-wallet-active-address" },
  getStagingAuth: jest.fn(() => null),
  getAuthJwt: jest.fn(),
  getWalletAddress: jest.fn(() => null),
  getWalletRole: jest.fn(() => null),
  hasActiveSessionV2Auth: jest.fn(() => false),
}));

const WALLET_X = "0x1111111111111111111111111111111111111111";
const WALLET_Y = "0x2222222222222222222222222222222222222222";

const encode = (value: object): string =>
  Buffer.from(JSON.stringify(value)).toString("base64url");

const tokenFor = (wallet: string): string =>
  `${encode({ alg: "HS256", typ: "JWT" })}.${encode({
    sub: wallet,
    exp: 4_102_444_800,
  })}.signature`;

const fetchMock = globalThis.fetch as jest.Mock;
const getAuthJwtMock = getAuthJwt as jest.Mock;
let resetShownWallet: () => void = () => undefined;

const okResponse = () => ({
  ok: true,
  status: 200,
  json: async () => ({ ok: true }),
});

beforeEach(() => {
  jest.clearAllMocks();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(okResponse());
});

afterEach(() => {
  resetShownWallet();
  jest.useRealTimers();
});

describe("writes and the profile this tab shows", () => {
  it("refuses a write sent with another wallet's session and catches up", async () => {
    jest.useFakeTimers();
    resetShownWallet = showSignedInWallet(WALLET_X);
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));
    const storageEvents: StorageEvent[] = [];
    const onStorage = (event: Event) => {
      storageEvents.push(event as StorageEvent);
    };
    globalThis.addEventListener("storage", onStorage);

    const write = commonApiPost({ endpoint: "drops", body: { text: "hi" } });

    await expect(write).rejects.toBeInstanceOf(DisplayedProfileChangedError);
    await expect(write).rejects.toThrow(
      "Nothing was sent: the signed-in profile changed in another tab."
    );
    expect(fetchMock).not.toHaveBeenCalled();
    jest.runAllTimers();
    expect(storageEvents.map((event) => event.key)).toEqual([
      "6529-wallet-active-address",
    ]);
    globalThis.removeEventListener("storage", onStorage);
  });

  it.each([
    ["PUT", () => commonApiPut({ endpoint: "profiles/x", body: {} })],
    ["PATCH", () => commonApiPatch({ endpoint: "profiles/x", body: {} })],
    ["DELETE", () => commonApiDelete({ endpoint: "drops/1" })],
  ])("refuses a mismatched %s write", async (_method, send) => {
    resetShownWallet = showSignedInWallet(WALLET_X);
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));

    await expect(send()).rejects.toBeInstanceOf(DisplayedProfileChangedError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends a write whose session matches the shown wallet", async () => {
    resetShownWallet = showSignedInWallet(WALLET_X.toUpperCase());
    const token = tokenFor(WALLET_X);
    getAuthJwtMock.mockReturnValue(token);

    await expect(
      commonApiPost({ endpoint: "drops", body: { text: "hi" } })
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://api.test.6529.io/api/drops",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({ Authorization: `Bearer ${token}` }),
      })
    );
  });

  it("keeps reads unchanged while the tab is catching up", async () => {
    resetShownWallet = showSignedInWallet(WALLET_X);
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));

    await expect(commonApiFetch({ endpoint: "drops" })).resolves.toEqual({
      ok: true,
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends writes unchanged when no signed-in wallet is shown", async () => {
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));

    await expect(
      commonApiPost({ endpoint: "drops", body: {} })
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not check sign-in endpoints or requests with their own credential", async () => {
    resetShownWallet = showSignedInWallet(WALLET_X);
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));

    await commonApiPost({ endpoint: "auth/session-refresh", body: {} });
    await commonApiPost({
      endpoint: "push-notifications/register",
      body: {},
      headers: { Authorization: `Bearer ${tokenFor(WALLET_Y)}-other` },
    });
    await commonApiPost({
      endpoint: "device-grants",
      body: {},
      includeWalletAuth: false,
      headers: { Authorization: `Bearer ${tokenFor(WALLET_Y)}` },
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("sends a write that brings its own credential equal to the stored session", async () => {
    resetShownWallet = showSignedInWallet(WALLET_X);
    const storedToken = tokenFor(WALLET_Y);
    getAuthJwtMock.mockReturnValue(storedToken);

    await commonApiPost({
      endpoint: "device-grants",
      body: {},
      headers: { Authorization: `Bearer ${storedToken}` },
    });
    await commonApiPut({
      endpoint: "e2ee/devices",
      body: {},
      headers: { authorization: `Bearer ${storedToken}` },
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("schedules one catch-up for writes refused together", async () => {
    jest.useFakeTimers();
    resetShownWallet = showSignedInWallet(WALLET_X);
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));
    const onStorage = jest.fn();
    globalThis.addEventListener("storage", onStorage);

    const results = await Promise.allSettled([
      commonApiPost({ endpoint: "a", body: {} }),
      commonApiPost({ endpoint: "b", body: {} }),
      commonApiDelete({ endpoint: "c" }),
    ]);
    jest.runAllTimers();

    expect(results.map((result) => result.status)).toEqual([
      "rejected",
      "rejected",
      "rejected",
    ]);
    expect(onStorage).toHaveBeenCalledTimes(1);

    // A later refusal schedules a new catch-up.
    await expect(
      commonApiPost({ endpoint: "d", body: {} })
    ).rejects.toBeInstanceOf(DisplayedProfileChangedError);
    jest.runAllTimers();
    expect(onStorage).toHaveBeenCalledTimes(2);
    globalThis.removeEventListener("storage", onStorage);
  });

  it("stops checking once the provider resets, but not after a newer wallet is shown", async () => {
    const resetX = showSignedInWallet(WALLET_X);
    resetShownWallet = showSignedInWallet(WALLET_Y);
    resetX();
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_X));

    await expect(
      commonApiPost({ endpoint: "drops", body: {} })
    ).rejects.toBeInstanceOf(DisplayedProfileChangedError);

    resetShownWallet();
    await expect(
      commonApiPost({ endpoint: "drops", body: {} })
    ).resolves.toEqual({ ok: true });
  });
});

describe("a public Wave request belongs to the displayed session", () => {
  function input() {
    const token = tokenFor(WALLET_X);
    getAuthJwtMock.mockReturnValue(token);
    resetShownWallet = showSignedInWallet(WALLET_X);
    return {
      token,
      operation: "checkpoint" as const,
      api: getApiBase(),
      body: { purpose: "read" },
      signal: new AbortController().signal,
    };
  }

  it("pins a single POST to the selected API with the original account", async () => {
    const request = input();
    await expect(postPeerRequest(request)).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      request.api + "/api/wave-peer/public-associations/checkpoint",
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: "Bearer " + request.token,
        }),
        method: "POST",
        body: JSON.stringify(request.body),
        credentials: "omit",
        cache: "no-store",
        redirect: "error",
        signal: request.signal,
      })
    );
  });

  it("does not substitute a refreshed session, a different service or a cancelled request", async () => {
    const request = input();
    await expect(
      postPeerRequest({ ...request, api: request.api + "/other" })
    ).resolves.toBeNull();
    const closed = new AbortController();
    closed.abort();
    await expect(
      postPeerRequest({ ...request, signal: closed.signal })
    ).resolves.toBeNull();
    getAuthJwtMock.mockReturnValue(tokenFor(WALLET_Y));
    await expect(postPeerRequest(request)).resolves.toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("retains the displayed-wallet check when automatic session refresh is off", async () => {
    jest.useFakeTimers();
    const request = input();
    const other = tokenFor(WALLET_Y);
    getAuthJwtMock.mockReturnValue(other);
    await expect(
      postPeerRequest({ ...request, token: other })
    ).rejects.toBeInstanceOf(DisplayedProfileChangedError);
    expect(fetchMock).not.toHaveBeenCalled();
    jest.runOnlyPendingTimers();
  });

  it("does not silently replay a consent request after a 401", async () => {
    const request = input();
    fetchMock.mockResolvedValueOnce({
      ok: false,
      status: 401,
      statusText: "Unauthorized",
      text: async () => "",
    });
    await expect(
      postPeerRequest({ ...request, operation: "link" })
    ).rejects.toMatchObject({ status: 401 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
