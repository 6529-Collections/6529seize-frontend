import { installNodeWebCrypto, VECTORS } from "./device-signing-test-utils";

// The sign-in path fails to load (a failed chunk). Writes must go on as
// before: sent unsigned, and 6529.io's refusal shown as it is.
jest.mock("@/lib/device-signing/setup-path", () => {
  throw Object.assign(new Error("Loading chunk failed"), {
    name: "ChunkLoadError",
  });
});

jest.mock("@/lib/device-signing/device-key-storage", () => ({
  deviceKeyStorage: {
    read: async () => undefined,
    write: async () => undefined,
    readAll: async () => [],
  },
}));

jest.mock("@/utils/monitoring/deviceSigningMonitoring", () => ({
  reportSignedWriteFallback: jest.fn(),
  recordDeviceSigningEvent: jest.fn(),
}));

jest.mock("@/lib/device-signing/feature", () => ({
  isSignedMessagesEnabled: () => true,
}));

jest.mock("@/lib/waves-move/schedule", () => ({
  ...jest.requireActual("@/lib/waves-move/schedule"),
  getWavesMoveSchedule: () => ({ freezeAtMs: 0, switchOnMs: 1 }),
  getWavesMovePhase: () => "moved",
}));

jest.mock("@/services/auth/auth.utils", () => ({
  getWalletAddress: () => "0x1111111111111111111111111111111111111111",
  getConnectedWalletAccounts: () => [
    {
      address: "0x1111111111111111111111111111111111111111",
      role: "own-profile",
      profileId: "own-profile",
    },
  ],
}));

jest.mock("@/services/api/common-api", () => ({
  ...jest.requireActual("@/services/api/common-api"),
  commonApiPost: jest.fn(),
  commonApiDelete: jest.fn(),
}));

import { noteDeviceSignatureRequired } from "@/lib/device-signing/signature-requirement";
import { rememberWaveMove } from "@/lib/waves-move/scope";
import { commonApiPost } from "@/services/api/common-api";
import { postDrop } from "@/services/api/signed-drop-writes";

const postMock = commonApiPost as jest.Mock;
const WAVE_ID = VECTORS.body.wave_id;
const body = () =>
  ({ ...VECTORS.body }) as unknown as Parameters<typeof postDrop>[0];

describe("device-signed writes when the sign-in path can't load", () => {
  beforeAll(installNodeWebCrypto);
  beforeEach(() => {
    globalThis.localStorage.clear();
    rememberWaveMove(WAVE_ID, true);
    noteDeviceSignatureRequired();
    postMock.mockReset();
  });

  it("sends the write unsigned, as before", async () => {
    postMock.mockResolvedValueOnce({ id: "drop" });

    await expect(postDrop(body())).resolves.toEqual({ id: "drop" });

    expect(postMock).toHaveBeenCalledTimes(1);
    expect(
      (postMock.mock.calls[0]![0] as { body: { device_signature?: unknown } })
        .body.device_signature
    ).toBeUndefined();
  });

  it("shows 6529.io's refusal as it is", async () => {
    const refusal = Object.assign(
      new Error(
        "Posts in waves are now signed by your device. Sign in again on this device to set it up, then post again."
      ),
      {
        status: 403,
        response: {
          status: 403,
          body: JSON.stringify({ code: "DEVICE_SIGNATURE_REQUIRED" }),
        },
      }
    );
    postMock.mockRejectedValueOnce(refusal);

    await expect(postDrop(body())).rejects.toBe(refusal);
    expect(postMock).toHaveBeenCalledTimes(1);
  });
});
