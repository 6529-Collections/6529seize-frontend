import {
  asE2eeApiError,
  createE2eeApiClient,
  E2eeApiError,
  e2eeErrorCode,
  toE2eeApiError,
} from "@/lib/e2ee/api";
import { createE2eeBackupApiClient } from "@/lib/e2ee/backup/api";
import {
  commonApiDelete,
  commonApiFetch,
  commonApiPost,
  commonApiPut,
} from "@/services/api/common-api";
import { getWalletAddress, getWalletRole } from "@/services/auth/auth.utils";

jest.mock("@/services/api/common-api", () => {
  const actual = jest.requireActual("@/services/api/common-api");
  return {
    ...actual,
    commonApiFetch: jest.fn(),
    commonApiPost: jest.fn(),
    commonApiPut: jest.fn(),
    commonApiDelete: jest.fn(),
  };
});

jest.mock("@/services/auth/auth.utils", () => ({
  ...jest.requireActual("@/services/auth/auth.utils"),
  getWalletAddress: jest.fn(),
  getWalletRole: jest.fn(),
}));

const fetchMock = commonApiFetch as jest.Mock;
const postMock = commonApiPost as jest.Mock;
const putMock = commonApiPut as jest.Mock;
const deleteMock = commonApiDelete as jest.Mock;
const walletMock = getWalletAddress as jest.Mock;
const roleMock = getWalletRole as jest.Mock;

const WALLET = `0x${"Ef".repeat(20)}`;
const ACCOUNT = { profileId: "profile-a", wallet: WALLET.toLowerCase() };

const KEY = `0x${"ab".repeat(32)}`;
const G = `0x${"cd".repeat(32)}`;

function structuredError(status: number, body: unknown) {
  const error = new Error("boom") as Error & {
    status: number;
    response: unknown;
  };
  error.status = status;
  error.response = { status, body: JSON.stringify(body) };
  return error;
}

describe("E2EE REST client (contract 4.2)", () => {
  beforeEach(() => {
    fetchMock.mockReset().mockResolvedValue({ ok: true });
    postMock.mockReset().mockResolvedValue({ ok: true });
    putMock.mockReset().mockResolvedValue({ ok: true });
    deleteMock.mockReset().mockResolvedValue(undefined);
    walletMock.mockReset().mockReturnValue(WALLET);
    roleMock.mockReset().mockReturnValue(null);
  });

  it("forwards the cosmetic device lookup abort signal to the transport", async () => {
    const signal = new AbortController().signal;
    await createE2eeApiClient(ACCOUNT).getDevice(KEY, signal);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: `e2ee/devices/${KEY}`, signal })
    );
  });

  it.each([{}, { has_pending_chats: true, has_queued_welcomes: "true" }])(
    "rejects a malformed inbox status %j",
    async (response) => {
      fetchMock.mockResolvedValueOnce(response);
      await expect(
        createE2eeApiClient(ACCOUNT).getDeviceInboxStatus(KEY)
      ).rejects.toThrow("Invalid encrypted inbox status");
    }
  );

  it("preserves the queued Welcome signal and forwards acknowledgement cancellation", async () => {
    const api = createE2eeApiClient(ACCOUNT);
    const signal = new AbortController().signal;
    const status = { has_pending_chats: true, has_queued_welcomes: false };
    fetchMock.mockResolvedValueOnce(status);
    await expect(api.getDeviceInboxStatus(KEY)).resolves.toEqual(status);
    await api.ackWelcome(KEY, "w", signal);
    expect(postMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: `e2ee/devices/${KEY}/welcomes/w/ack`,
        signal,
      })
    );
  });

  it("maps every endpoint with structured errors", async () => {
    const api = createE2eeApiClient(ACCOUNT);
    await api.getMe();
    await api.getDevice(KEY);
    await api.getProfileDevices("p 1");
    await api.getGroup(G, KEY);
    await api.getLog(G, { deviceKey: KEY, afterSeq: 5 });
    await api.getWelcomes(KEY);
    await api.getDeviceGroups(KEY);
    fetchMock.mockResolvedValueOnce({ has_pending_chats: true });
    await expect(api.getDeviceInboxStatus(KEY)).resolves.toEqual({
      has_pending_chats: true,
    });
    await api.getBlobChunk("0xb1", 2, KEY);
    expect(
      fetchMock.mock.calls.map(([arg]) => [arg.endpoint, arg.params ?? null])
    ).toEqual([
      ["e2ee/me", null],
      [`e2ee/devices/${KEY}`, null],
      ["e2ee/profiles/p%201/devices", null],
      [`e2ee/groups/${G}`, { device_key: KEY }],
      [
        `e2ee/groups/${G}/log`,
        { device_key: KEY, after_seq: "5", limit: "100" },
      ],
      [`e2ee/devices/${KEY}/welcomes`, null],
      [`e2ee/devices/${KEY}/groups`, null],
      [`e2ee/devices/${KEY}/inbox-status`, null],
      ["e2ee/blobs/0xb1/chunks/2", { device_key: KEY }],
    ]);
    for (const [arg] of fetchMock.mock.calls) {
      expect(arg).toMatchObject({ errorMode: "structured", cache: "no-store" });
    }

    const body = { x: 1 };
    await api.registerDevice(body as never);
    await api.revokeDevice(KEY, body as never);
    await api.uploadKeyPackages(KEY, body as never);
    await api.claimKeyPackages(body as never);
    await api.checkEligibility(body as never);
    await api.createGroup(body as never);
    await api.submitEntry(G, body as never);
    await api.sendMessage(G, body as never);
    await api.repairRoster(G, body as never);
    await api.ackWelcome(KEY, "w 1");
    await api.createBlob(body as never);
    await api.completeBlob("0xb1");
    await api.report(body as never);
    expect(postMock.mock.calls.map(([arg]) => arg.endpoint)).toEqual([
      "e2ee/devices",
      `e2ee/devices/${KEY}/revoke`,
      `e2ee/devices/${KEY}/key-packages`,
      "e2ee/key-packages/claim",
      "e2ee/eligibility",
      "e2ee/groups",
      `e2ee/groups/${G}/entries`,
      `e2ee/groups/${G}/messages`,
      `e2ee/groups/${G}/roster`,
      `e2ee/devices/${KEY}/welcomes/w%201/ack`,
      "e2ee/blobs",
      "e2ee/blobs/0xb1/complete",
      "e2ee/reports",
    ]);
    for (const [arg] of postMock.mock.calls) {
      expect(arg.errorMode).toBe("structured");
    }
    await api.putBlobChunk("0xb1", 3, { data: "AA==" });
    expect(putMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "e2ee/blobs/0xb1/chunks/3",
        body: { data: "AA==" },
      })
    );
  });

  it("keeps the private first-enrolment inbox and its actions separate from active records", async () => {
    const api = createE2eeApiClient(ACCOUNT);
    const endpoint = "e2ee/pq/first-enrolment";
    await api.getPqFirstEnrolment(KEY);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint,
        params: { device_key: KEY },
        errorMode: "structured",
        cache: "no-store",
      })
    );
    const request = { version: 1, device_key: KEY };
    const decision = { version: 1, action: "cancel" };
    await api.requestPqFirstEnrolment(request as never);
    await api.actOnPqFirstEnrolment(decision as never);
    expect(
      postMock.mock.calls.map(([arg]) => [
        arg.endpoint,
        arg.body,
        arg.errorMode,
      ])
    ).toEqual([
      [endpoint, request, "structured"],
      [endpoint + "/actions", decision, "structured"],
    ]);
  });

  it("maps the post-quantum device approval routes (D258(b))", async () => {
    const api = createE2eeApiClient(ACCOUNT);
    const signal = new AbortController().signal;
    const body = { x: 1 };
    await api.announcePqApprovalKey(KEY, body as never);
    await api.createPqEnrolment(body as never);
    await api.createPqGrant(body as never);
    await api.getProfilePq("p 1", signal);
    expect(
      postMock.mock.calls.map(([arg]) => [arg.endpoint, arg.body])
    ).toEqual([
      [`e2ee/devices/${KEY}/pq-key`, body],
      ["e2ee/pq/enrolments", body],
      ["e2ee/pq/grants", body],
    ]);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({
        endpoint: "e2ee/profiles/p%201/pq",
        errorMode: "structured",
        signal,
      })
    );
  });

  it("sends a KeyPackage claim as given: pq_aware is the engine's call (D258(b) F8, v1.3 11.2)", async () => {
    const claim = { targets: [{ profile_id: "p1" }], claimer_device_key: KEY };
    await createE2eeApiClient(ACCOUNT).claimKeyPackages(claim);
    expect(postMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        endpoint: "e2ee/key-packages/claim",
        body: claim,
      })
    );
    const aware = { ...claim, pq_aware: true };
    await createE2eeApiClient(ACCOUNT).claimKeyPackages(aware);
    expect(postMock).toHaveBeenLastCalledWith(
      expect.objectContaining({
        endpoint: "e2ee/key-packages/claim",
        body: aware,
      })
    );
  });

  it("turns structured errors into typed E2eeApiErrors", async () => {
    postMock.mockRejectedValueOnce(
      structuredError(409, {
        error: "conflict",
        code: "E2EE_EPOCH_CONFLICT",
        current_epoch: 7,
      })
    );
    const api = createE2eeApiClient(ACCOUNT);
    const error = await api
      .submitEntry(G, {} as never)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(E2eeApiError);
    expect(error).toMatchObject({
      status: 409,
      code: "E2EE_EPOCH_CONFLICT",
      currentEpoch: 7,
    });
    expect(e2eeErrorCode(error)).toBe("E2EE_EPOCH_CONFLICT");
  });

  it("preserves Retry-After when converting a rate-limited device lookup error", () => {
    const error = Object.assign(new Error("limited"), {
      status: 429,
      response: { headers: new Headers({ "Retry-After": "120" }) },
    });
    const converted = toE2eeApiError(error);
    expect(converted).toMatchObject({ status: 429, retryAfterMs: 120_000 });
    expect(asE2eeApiError(converted)).toMatchObject({ retryAfterMs: 120_000 });
  });

  it("treats network failures as status 0 and keeps aborts", () => {
    expect(toE2eeApiError(new Error("Network request failed"))).toMatchObject({
      status: 0,
      code: null,
    });
    const abort = new DOMException("aborted", "AbortError");
    expect(toE2eeApiError(abort)).toBe(abort);
  });

  it("recognizes duck-typed errors from test doubles", () => {
    const duck = Object.assign(new Error("x"), {
      name: "E2eeApiError",
      status: 404,
      code: "E2EE_NOT_MEMBER",
    });
    expect(asE2eeApiError(duck)).toMatchObject({
      status: 404,
      code: "E2EE_NOT_MEMBER",
      currentEpoch: null,
    });
    expect(asE2eeApiError(new Error("plain"))).toBeNull();
    expect(asE2eeApiError("string")).toBeNull();
  });

  it("sends nothing while another account's session is active", async () => {
    const api = createE2eeApiClient(ACCOUNT);
    walletMock.mockReturnValue(`0x${"12".repeat(20)}`);
    const error = await api.getWelcomes(KEY).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(E2eeApiError);
    expect(error).toMatchObject({ status: 0, code: "E2EE_ACCOUNT_CHANGED" });
    await expect(api.ackWelcome(KEY, "w")).rejects.toMatchObject({
      code: "E2EE_ACCOUNT_CHANGED",
    });
    await expect(api.putBlobChunk("0xb1", 0, { data: "" })).rejects.toThrow();

    // Same wallet acting as a proxy for another profile: refused too.
    walletMock.mockReturnValue(WALLET);
    roleMock.mockReturnValue("profile-b");
    await expect(api.getMe()).rejects.toMatchObject({
      code: "E2EE_ACCOUNT_CHANGED",
    });
    walletMock.mockReturnValue(null);
    roleMock.mockReturnValue(null);
    await expect(api.getMe()).rejects.toMatchObject({
      code: "E2EE_ACCOUNT_CHANGED",
    });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(postMock).not.toHaveBeenCalled();
    expect(putMock).not.toHaveBeenCalled();

    // Back on the engine's own account (its own role counts as direct).
    walletMock.mockReturnValue(WALLET);
    roleMock.mockReturnValue("profile-a");
    await api.getWelcomes(KEY);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("binds the backup client to the same account", async () => {
    const backup = createE2eeBackupApiClient(ACCOUNT);
    await backup.getStatus();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    walletMock.mockReturnValue(`0x${"12".repeat(20)}`);
    await expect(backup.getStatus()).rejects.toMatchObject({
      status: 0,
      code: "E2EE_ACCOUNT_CHANGED",
    });
    await expect(backup.deleteAll()).rejects.toMatchObject({
      code: "E2EE_ACCOUNT_CHANGED",
    });
    await expect(backup.activate("b1", KEY)).rejects.toMatchObject({
      code: "E2EE_ACCOUNT_CHANGED",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(postMock).not.toHaveBeenCalled();
    expect(deleteMock).not.toHaveBeenCalled();
  });
});
