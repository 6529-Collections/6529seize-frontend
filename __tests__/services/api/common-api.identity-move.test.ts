import {
  commonApiDelete,
  commonApiFetch,
  commonApiPost,
  commonApiPostForm,
  commonApiPut,
} from "@/services/api/common-api";
import { setProfileWave } from "@/services/api/profile-wave-api";
import { setIdentityFreezeAt } from "@/__tests__/helpers/identityFreeze";

jest.mock("@/config/env", () => {
  const actual = jest.requireActual("@/config/env");
  return {
    ...actual,
    get publicEnv() {
      return {
        ...actual.publicEnv,
        NEXT_PUBLIC_IDENTITY_SWITCH_ON_AT: "2026-11-25T00:00:00Z",
        NEXT_PUBLIC_WAVES_FREEZE_AT: "2026-11-24T00:00:00Z",
        NEXT_PUBLIC_WAVES_SWITCH_ON_AT: "2026-11-26T00:00:00Z",
        NEXT_PUBLIC_CHAIN_GATEWAY_URL: "https://gateway.example.test",
        NEXT_PUBLIC_CHAIN_NETWORK_ID: "test-network",
        NEXT_PUBLIC_FEATURE_CHAIN_WAVES: "true",
        NEXT_PUBLIC_IDENTITY_FREEZE_AT: (
          globalThis as { __identityFreezeAt?: string }
        ).__identityFreezeAt,
      };
    },
  };
});

jest.mock("@/services/auth/auth.utils", () => ({
  AUTH_STORAGE_KEYS: { activeAddress: "6529-wallet-active-address" },
  getStagingAuth: jest.fn(() => null),
  getAuthJwt: jest.fn(() => null),
  getWalletAddress: jest.fn(() => null),
  getWalletRole: jest.fn(() => null),
  hasActiveSessionV2Auth: jest.fn(() => false),
}));

const FREEZE = Date.UTC(2026, 10, 24, 0, 0, 0);
const fetchMock = globalThis.fetch as jest.Mock;

beforeEach(() => {
  jest.useFakeTimers();
  setIdentityFreezeAt("2026-11-24T00:00:00Z");
  fetchMock.mockReset();
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({ ok: true }),
  });
});

afterEach(() => {
  jest.useRealTimers();
  setIdentityFreezeAt(undefined);
});

describe("identity edits through the API helpers during the move", () => {
  it.each([
    ["profile save", () => commonApiPost({ endpoint: "profiles", body: {} })],
    [
      "REP rating",
      () =>
        commonApiPost({
          endpoint: "profiles/alice/rep/rating",
          body: { amount: 1, category: "Art" },
        }),
    ],
    [
      "statement removal",
      () => commonApiDelete({ endpoint: "profiles/alice/cic/statements/1" }),
    ],
    [
      "REP proxy action",
      () =>
        commonApiPost({
          endpoint: "proxies/p/actions",
          body: { action_type: "ALLOCATE_REP", credit_amount: 10 },
        }),
    ],
    [
      "profile wave change",
      () => commonApiPut({ endpoint: "profiles/alice/wave", body: {} }),
    ],
    [
      "picture upload",
      () =>
        commonApiPostForm({
          endpoint: "profiles/alice/pfp",
          body: new FormData(),
        }),
    ],
  ])("refuses a %s from the freeze without sending it", async (_name, send) => {
    jest.setSystemTime(FREEZE);
    await expect(send()).rejects.toThrow(
      "Paused for the move to the 6529 Network."
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const nativeWave = `0x${"2a".repeat(32)}`;
  const target = {
    wave_id: nativeWave,
    profile_curation_id: "picks",
    expected_profile_wave_id: null,
    expected_profile_curation_id: null,
  };
  it.each([24, 47])("waits for both moves at hour %s", async (hours) => {
    jest.setSystemTime(FREEZE + hours * 3600000);
    await expect(
      commonApiPost({ endpoint: "profiles/alice/wave", body: target })
    ).rejects.toThrow("Paused");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends only a confirmed native assignment via the real profile API after both moves", async () => {
    jest.setSystemTime(FREEZE + 48 * 3600000);
    await expect(
      setProfileWave({
        identity: "alice",
        waveId: nativeWave,
        profileCurationId: "picks",
        expected: { profile_wave_id: null, profile_curation_id: null },
      })
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual(target);
  });
  it.each([
    ["legacy target", { ...target, wave_id: "legacy" }],
    ["missing curation", { ...target, profile_curation_id: null }],
    ["unchecked wave", { ...target, expected_profile_wave_id: undefined }],
    [
      "unchecked curation",
      { ...target, expected_profile_curation_id: undefined },
    ],
    ["unrelated edit", { ...target, handle: "changed" }],
  ])("keeps %s closed after both moves", async (_label, body) => {
    jest.setSystemTime(FREEZE + 48 * 3600000);
    await expect(
      commonApiPost({ endpoint: "profiles/alice/wave", body })
    ).rejects.toThrow("Paused");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("does not open other profile routes or methods", async () => {
    jest.setSystemTime(FREEZE + 48 * 3600000);
    await expect(
      commonApiPost({ endpoint: "profiles/alice", body: target })
    ).rejects.toThrow("Paused");
    await expect(
      commonApiPut({ endpoint: "profiles/alice/wave", body: target })
    ).rejects.toThrow("Paused");
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("sends the same edit before the freeze", async () => {
    jest.setSystemTime(FREEZE - 1);
    await expect(
      commonApiPost({ endpoint: "profiles", body: {} })
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps reads and other writes going while frozen", async () => {
    jest.setSystemTime(FREEZE + 1);
    await expect(
      commonApiFetch({ endpoint: "profiles/alice/rep/rating" })
    ).resolves.toEqual({ ok: true });
    await expect(
      commonApiPost({ endpoint: "drops", body: { text: "gm" } })
    ).resolves.toEqual({ ok: true });
    await expect(
      commonApiPost({
        endpoint: "proxies/p/actions",
        body: { action_type: "CREATE_WAVE" },
      })
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
