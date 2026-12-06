import { renderHook } from "@testing-library/react";
import type { SecurityDevice } from "@/components/preferences/devices-security/classifyDevices";
import { useAnnouncedDevices } from "@/components/preferences/devices-security/useAnnouncedDevices";
import type { ApiDeviceGrant } from "@/generated/models/ApiDeviceGrant";
import type { ApiDeviceSecurityNotice } from "@/generated/models/ApiDeviceSecurityNotice";
import type { E2eeDeviceInfo } from "@/lib/e2ee/types";

const OWN_KEY = `0x${"aa".repeat(32)}`;
const PHONE_KEY = `0x${"bb".repeat(32)}`;
const LAPTOP_KEY = `0x${"cc".repeat(32)}`;

let mockNotices: ApiDeviceSecurityNotice[] | null | undefined;
jest.mock("@/hooks/device-signing/useDeviceSecurityNotices", () => ({
  useDeviceSecurityNotices: () => ({
    notices: mockNotices,
    removeNotice: jest.fn(),
  }),
}));
let mockNewDevices: E2eeDeviceInfo[] = [];
let mockLegacyEnabled: boolean | undefined;
jest.mock("@/components/e2ee/devices/useE2eeNewDevices", () => ({
  useE2eeNewDevices: (_profile: unknown, _devices: unknown, enabled: boolean) => {
    mockLegacyEnabled = enabled;
    return { newDevices: mockNewDevices, acknowledge: jest.fn() };
  },
}));
// This browser's signing key store and the grants it remembers as its own.
let mockLocalKeys: { loaded: boolean; failed: boolean; publicKeys: string[] } =
  { loaded: true, failed: false, publicKeys: [] };
let mockLocalGrantIds: string[] | undefined;
jest.mock("@/hooks/device-signing/useSignedMessagesAccount", () => ({
  useSignedMessagesAccount: () => "0xwallet",
}));
jest.mock("@/hooks/device-signing/useLocalDeviceKeys", () => ({
  useLocalDeviceKeys: () => ({ ...mockLocalKeys, grant: null }),
}));
jest.mock("@/components/device-signing/signedMessagesNoticeStorage", () => ({
  useSignedMessagesNoticeState: () => ({ localGrantIds: mockLocalGrantIds }),
}));
let mockE2eeStatus = "ready";
jest.mock("@/hooks/e2ee/useE2ee", () => ({
  useE2ee: () => ({
    devices: [],
    profileId: "profile-1",
    status: mockE2eeStatus,
    localDeviceKey: OWN_KEY,
  }),
}));

const notice = (
  patch: Partial<ApiDeviceSecurityNotice>
): ApiDeviceSecurityNotice =>
  ({
    device_label: "6529 app on iPhone",
    signing_grant_id: null,
    signing_device_key: null,
    encrypted_dm_device_key: null,
    ...patch,
  }) as ApiDeviceSecurityNotice;

const device = (
  encryptedKey: string | null,
  grantId: string | null = null
): SecurityDevice =>
  ({
    encryptedDevice: encryptedKey === null ? null : { deviceKey: encryptedKey },
    grant: grantId === null ? null : ({ id: grantId } as ApiDeviceGrant),
  }) as SecurityDevice;

describe("useAnnouncedDevices", () => {
  beforeEach(() => {
    mockNotices = [];
    mockNewDevices = [];
    mockLocalKeys = { loaded: true, failed: false, publicKeys: [] };
    mockLocalGrantIds = undefined;
    mockE2eeStatus = "ready";
  });

  it("never marks this browser's own old grant, even after it lost the key, but marks a new device", () => {
    mockNotices = [
      notice({ signing_grant_id: "grant-own", signing_device_key: "0xlost" }),
      notice({ signing_grant_id: "grant-laptop", signing_device_key: "0xlaptop" }),
    ];
    // The key is gone, but this browser remembers the grant as its own.
    mockLocalKeys = { loaded: true, failed: false, publicKeys: [] };
    mockLocalGrantIds = ["grant-own"];
    const { result } = renderHook(() => useAnnouncedDevices());
    expect(result.current(device(null, "grant-own"))).toBe(false);
    expect(result.current(device(null, "grant-laptop"))).toBe(true);
  });

  it("never marks the grant of this browser's own signing key", () => {
    mockNotices = [
      notice({ signing_grant_id: "grant-key", signing_device_key: "0xOWNKEY" }),
    ];
    mockLocalKeys = { loaded: true, failed: false, publicKeys: ["0xownkey"] };
    const { result } = renderHook(() => useAnnouncedDevices());
    expect(result.current(device(null, "grant-key"))).toBe(false);
  });

  it("marks no grant until this browser's key store is read, nor when it can't be", () => {
    mockNotices = [
      notice({ signing_grant_id: "grant-laptop", signing_device_key: "0xlaptop" }),
      notice({ encrypted_dm_device_key: PHONE_KEY }),
    ];
    mockLocalKeys = { loaded: false, failed: false, publicKeys: [] };
    const { result, rerender } = renderHook(() => useAnnouncedDevices());
    expect(result.current(device(null, "grant-laptop"))).toBe(false);
    // Encrypted devices don't depend on the signing key store.
    expect(result.current(device(PHONE_KEY))).toBe(true);
    mockLocalKeys = { loaded: true, failed: true, publicKeys: [] };
    rerender();
    expect(result.current(device(null, "grant-laptop"))).toBe(false);
  });

  it("marks the devices the server's pending notices name", () => {
    mockNotices = [
      notice({ encrypted_dm_device_key: PHONE_KEY.toUpperCase() }),
      notice({ signing_grant_id: "grant-laptop", signing_device_key: "0xlaptop" }),
      notice({ encrypted_dm_device_key: OWN_KEY }),
    ];
    const { result } = renderHook(() => useAnnouncedDevices());
    const isNew = result.current;
    expect(isNew(device(PHONE_KEY))).toBe(true);
    expect(isNew(device(null, "grant-laptop"))).toBe(true);
    // This browser's own notice isn't news to it.
    expect(isNew(device(OWN_KEY))).toBe(false);
    expect(isNew(device(LAPTOP_KEY, "grant-other"))).toBe(false);
    // The server answers, so this browser's own list isn't consulted.
    expect(mockLegacyEnabled).toBe(false);
  });

  it("marks an encrypted-DMs device only where an alert shows its notice", () => {
    // Encrypted messages aren't running here: the encrypted-DMs alert is
    // off, and only a notice with a signing grant has an alert to answer.
    mockE2eeStatus = "idle";
    mockNotices = [
      notice({ encrypted_dm_device_key: PHONE_KEY }),
      notice({
        encrypted_dm_device_key: LAPTOP_KEY,
        signing_grant_id: "grant-laptop",
        signing_device_key: "0xlaptop",
      }),
    ];
    const { result } = renderHook(() => useAnnouncedDevices());
    expect(result.current(device(PHONE_KEY))).toBe(false);
    expect(result.current(device(LAPTOP_KEY, "grant-laptop"))).toBe(true);
  });

  it("marks no grant whose notice the signing alert can't show (no device key)", () => {
    mockNotices = [notice({ signing_grant_id: "grant-keyless" })];
    const { result } = renderHook(() => useAnnouncedDevices());
    expect(result.current(device(null, "grant-keyless"))).toBe(false);
  });

  it("falls back to this browser's own list where the server has no notices", () => {
    mockNotices = null;
    mockNewDevices = [{ deviceKey: LAPTOP_KEY } as E2eeDeviceInfo];
    const { result } = renderHook(() => useAnnouncedDevices());
    expect(mockLegacyEnabled).toBe(true);
    expect(result.current(device(LAPTOP_KEY))).toBe(true);
    expect(result.current(device(PHONE_KEY))).toBe(false);
  });
});
