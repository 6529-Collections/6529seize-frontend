/**
 * @jest-environment node
 */
import {
  APP_GRANT_DOMAIN_V2,
  computeAppGrantId,
} from "@/lib/device-signing/app-grant";
import {
  botGrantTypedData,
  isBotGrantReady,
  PINNED_BOT_GRANTS,
  type PinnedBotGrant,
} from "@/lib/bot-grants/pinned-grants";

// Cross-repo vectors. Expected values come from 6529seize-backend main
// (21e279a883): `buildBotDeviceGrant({ wallet, deviceKey, issuedAt })` from
// src/api-serverless/src/device-signing/bot-device-grant.ts, then
// `buildAppDeviceGrantMessage`, `computeAppDeviceGrantId` (= the EIP-712
// digest of `botDeviceGrantTypedData`, the typed data the grant CLI hands the
// wallet) and `serializeAppDeviceGrantMessage` from app-device-grant.ts. The
// device keys are the shared app-grant test keys, never a bot's real key.
const BACKEND_VECTORS = [
  {
    // issuedAt off the minute: the expiry floors to the minute, then 180 days.
    wallet: "0x4b76837f8d8ad0a28590d06e53dcd44b6b7d4554",
    deviceKey:
      "0xd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a",
    issuedAt: 1796169845,
    expiresAt: 1811721840,
    grantId:
      "0xd7e0590e3bcaf613ec4a66292572c00ff66d6c84dc23570831e1b85223308172",
    stored:
      '{"statement":"Turn on signed messages on this device until 31 May 2027. This device will sign your posts and reactions so anyone can verify they came from your wallet. It can\'t move funds, change your handle, add devices or act as an admin. No transaction, no gas, no token approvals. (Device key d75a9801...f707511a)","wallet":"0x4B76837F8D8Ad0A28590d06E53dCD44b6B7D4554","deviceKey":"0xd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a","scopes":"post,react","mlsDeviceKey":"0x0000000000000000000000000000000000000000000000000000000000000000","ciphersuites":[],"issuedAt":1796169845,"expiresAt":1811721840,"origin":"6529.io"}',
  },
  {
    wallet: "0xea41f6d333a113596d86a74364b710bf797cdb4c",
    deviceKey:
      "0x3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c",
    issuedAt: 1796169600,
    expiresAt: 1811721600,
    grantId:
      "0xe0bf02f2f3b90e4c81ecb6eba1204c42d9199f7b53082e3ab771b2e20d0faad9",
    stored:
      '{"statement":"Turn on signed messages on this device until 31 May 2027. This device will sign your posts and reactions so anyone can verify they came from your wallet. It can\'t move funds, change your handle, add devices or act as an admin. No transaction, no gas, no token approvals. (Device key 3d4017c3...2af4660c)","wallet":"0xea41f6D333A113596D86A74364b710bF797cdB4c","deviceKey":"0x3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c","scopes":"post,react","mlsDeviceKey":"0x0000000000000000000000000000000000000000000000000000000000000000","ciphersuites":[],"issuedAt":1796169600,"expiresAt":1811721600,"origin":"6529.io"}',
  },
] as const;

const DAYS_180 = 180 * 24 * 60 * 60;

const grantWith = (
  overrides: Partial<PinnedBotGrant> = {}
): PinnedBotGrant => ({
  handle: "6529Deployer",
  profileId: "e071a3d6-3eb4-11ef-9d82-029a0e4b6159",
  wallet: BACKEND_VECTORS[0].wallet,
  deviceKeyHex: BACKEND_VECTORS[0].deviceKey,
  issuedAtSeconds: BACKEND_VECTORS[0].issuedAt,
  expiresAtSeconds: BACKEND_VECTORS[0].expiresAt,
  ...overrides,
});

/** The backend's stored message: the signed typed message as JSON. */
function storedMessage(
  typedData: NonNullable<ReturnType<typeof botGrantTypedData>>
) {
  const { message } = typedData;
  return JSON.stringify({
    ...message,
    issuedAt: Number(message.issuedAt),
    expiresAt: Number(message.expiresAt),
  });
}

describe("pinned bot grants", () => {
  describe("cross-repo vectors", () => {
    it.each(BACKEND_VECTORS)(
      "gives the backend's grant id for $wallet",
      (vector) => {
        const typedData = botGrantTypedData("6529Deployer", [
          grantWith({
            wallet: vector.wallet,
            deviceKeyHex: vector.deviceKey,
            issuedAtSeconds: vector.issuedAt,
            expiresAtSeconds: vector.expiresAt,
          }),
        ]);
        expect(typedData).not.toBeNull();
        expect(computeAppGrantId(typedData!.message)).toBe(vector.grantId);
        expect(storedMessage(typedData!)).toBe(vector.stored);
      }
    );

    it("signs a v2 signing-only grant for posts and reactions on 6529.io", () => {
      const typedData = botGrantTypedData("6529Deployer", [grantWith()]);
      expect(typedData?.domain).toEqual(APP_GRANT_DOMAIN_V2);
      expect(typedData?.domain.version).toBe("2");
      expect(typedData?.primaryType).toBe("DeviceGrant");
      expect(typedData?.message).toMatchObject({
        scopes: "post,react",
        mlsDeviceKey: `0x${"0".repeat(64)}`,
        ciphersuites: [],
        origin: "6529.io",
      });
    });

    it("builds only the grant of the bot asked for", () => {
      const grants = [
        grantWith(),
        grantWith({
          handle: "help6529",
          wallet: BACKEND_VECTORS[1].wallet,
          deviceKeyHex: BACKEND_VECTORS[1].deviceKey,
        }),
      ];
      expect(
        botGrantTypedData("help6529", grants)?.message.wallet.toLowerCase()
      ).toBe(BACKEND_VECTORS[1].wallet);
      expect(botGrantTypedData("subs6529", grants)).toBeNull();
    });
  });

  describe("readiness", () => {
    it("is ready only with every value filled in and consistent", () => {
      expect(isBotGrantReady(grantWith())).toBe(true);
      expect(isBotGrantReady(grantWith({ deviceKeyHex: null }))).toBe(false);
      expect(isBotGrantReady(grantWith({ issuedAtSeconds: null }))).toBe(false);
      expect(isBotGrantReady(grantWith({ expiresAtSeconds: null }))).toBe(
        false
      );
    });

    it("refuses a key that is not a raw Ed25519 key", () => {
      for (const deviceKeyHex of [
        `0x${"0".repeat(64)}`,
        BACKEND_VECTORS[0].deviceKey.toUpperCase().replace("0X", "0x"),
        BACKEND_VECTORS[0].deviceKey.slice(0, 64),
        BACKEND_VECTORS[0].deviceKey.slice(2),
      ]) {
        expect(isBotGrantReady(grantWith({ deviceKeyHex }))).toBe(false);
      }
    });

    it("refuses an expiry other than 180 days after issuedAt, on the minute", () => {
      const { issuedAt, expiresAt } = BACKEND_VECTORS[0];
      for (const expiresAtSeconds of [
        expiresAt + 60,
        expiresAt - 60,
        issuedAt + DAYS_180,
        expiresAt + 1,
      ]) {
        expect(isBotGrantReady(grantWith({ expiresAtSeconds }))).toBe(false);
      }
      expect(
        isBotGrantReady(grantWith({ issuedAtSeconds: issuedAt + 0.5 }))
      ).toBe(false);
    });

    it("offers no typed data while a grant is not ready", () => {
      expect(
        botGrantTypedData("6529Deployer", [grantWith({ deviceKeyHex: null })])
      ).toBeNull();
    });
  });

  describe("the pinned values", () => {
    it("names the three bots with their profiles and wallets", () => {
      expect(
        PINNED_BOT_GRANTS.map(({ handle, profileId, wallet }) => ({
          handle,
          profileId,
          wallet,
        }))
      ).toEqual([
        {
          handle: "help6529",
          profileId: "3c0cc4f2-0900-47ad-baf8-3eca09998276",
          wallet: "0xea41f6d333a113596d86a74364b710bf797cdb4c",
        },
        {
          handle: "6529Deployer",
          profileId: "e071a3d6-3eb4-11ef-9d82-029a0e4b6159",
          wallet: "0x4b76837f8d8ad0a28590d06e53dcd44b6b7d4554",
        },
        {
          handle: "subs6529",
          profileId: "027af379-1f37-4429-a42e-fdf22dafbba4",
          wallet: "0x6496c16a6d7266602eed35dc1a5969c17aa5d043",
        },
      ]);
    });

    // A grant is either still all placeholders, which the page shows as
    // not ready, or complete and consistent. A half-filled or mistyped grant
    // fails here rather than quietly showing "not ready" in production.
    it.each(PINNED_BOT_GRANTS.map((grant) => [grant.handle, grant] as const))(
      "%s is all placeholders or ready",
      (_handle, grant) => {
        const values = [
          grant.deviceKeyHex,
          grant.issuedAtSeconds,
          grant.expiresAtSeconds,
        ];
        if (values.every((value) => value === null)) {
          expect(isBotGrantReady(grant)).toBe(false);
          return;
        }
        expect(isBotGrantReady(grant)).toBe(true);
      }
    );

    it("uses a different device key for each bot", () => {
      const keys = PINNED_BOT_GRANTS.flatMap((grant) =>
        grant.deviceKeyHex === null ? [] : [grant.deviceKeyHex]
      );
      expect(new Set(keys).size).toBe(keys.length);
    });
  });
});
