/**
 * @jest-environment node
 */
import { hashTypedData } from "viem";
import {
  APP_GRANT_DOMAIN_V2,
  computeAppGrantId,
} from "@/lib/device-signing/app-grant";
import {
  botGrantTypedData,
  isBotGrantValid,
  PINNED_BOT_GRANTS,
  type PinnedBotGrant,
  hasBotGrantEnded,
  isAcceptedWalletSignature,
} from "@/lib/bot-grants/pinned-grants";

// The three real grants as the backend's grant CLI built them from each KMS
// key (backend PR #2705, `buildKmsBotGrant`): grant id = EIP-712 digest.
// Equal ids mean the page and the CLI sign byte-identical typed data.
const CLI_GRANTS = [
  {
    handle: "help6529",
    grantId:
      "0x96221e634c3cbd4fcf6904e8705897dcac8c85922faf190dc6404af3c46d8a64",
    statement:
      "Turn on signed messages on this device until 30 May 2027. This device will sign your posts and reactions so anyone can verify they came from your wallet. It can't move funds, change your handle, add devices or act as an admin. No transaction, no gas, no token approvals. (Device key f6c5948e...1496e956)",
  },
  {
    handle: "subs6529",
    grantId:
      "0x9f8175de771076bdd9714b85c1924d15c8fe23434c8ae338825e77ac127e9bb5",
    statement:
      "Turn on signed messages on this device until 30 May 2027. This device will sign your posts and reactions so anyone can verify they came from your wallet. It can't move funds, change your handle, add devices or act as an admin. No transaction, no gas, no token approvals. (Device key bfd8fec3...cabfadc4)",
  },
  {
    handle: "6529Deployer",
    grantId:
      "0xfea5222fad52e4c27b42fb8fe9214dda83249da6fbcefd640851c83c027b9889",
    statement:
      "Turn on signed messages on this device until 30 May 2027. This device will sign your posts and reactions so anyone can verify they came from your wallet. It can't move funds, change your handle, add devices or act as an admin. No transaction, no gas, no token approvals. (Device key da7773ec...6e67f06f)",
  },
] as const;

// Cross-repo vectors for other inputs. Expected values come from
// 6529seize-backend main (21e279a883): `buildBotDeviceGrant({ wallet,
// deviceKey, issuedAt })` from src/api-serverless/src/device-signing/
// bot-device-grant.ts, then `buildAppDeviceGrantMessage`,
// `computeAppDeviceGrantId` (= the EIP-712 digest of
// `botDeviceGrantTypedData`, the typed data the grant CLI hands the wallet)
// and `serializeAppDeviceGrantMessage` from app-device-grant.ts. The device
// keys are the shared app-grant test keys, never a bot's real key.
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
  describe("the real grants", () => {
    it.each(CLI_GRANTS)(
      "$handle hashes to the grant id the backend CLI built",
      ({ handle, grantId, statement }) => {
        const typedData = botGrantTypedData(handle);
        expect(typedData).not.toBeNull();
        expect(typedData!.message.statement).toBe(statement);
        expect(
          hashTypedData(
            typedData as unknown as Parameters<typeof hashTypedData>[0]
          )
        ).toBe(grantId);
      }
    );

    it("names the three bots with their profiles, wallets and keys", () => {
      expect(PINNED_BOT_GRANTS).toEqual([
        {
          handle: "help6529",
          wallet: "0xea41f6d333a113596d86a74364b710bf797cdb4c",
          deviceKeyHex:
            "0xf6c5948e2b8a5a5d1ab65f714ca3cfb76fedaecc55f349649794afdd1496e956",
          issuedAtSeconds: 1796162220,
          expiresAtSeconds: 1811714220,
        },
        {
          handle: "6529Deployer",
          wallet: "0x4b76837f8d8ad0a28590d06e53dcd44b6b7d4554",
          deviceKeyHex:
            "0xda7773ec9cf99604bc224dfa2f125a93aee3671cd3e0cf0527e506ce6e67f06f",
          issuedAtSeconds: 1796162220,
          expiresAtSeconds: 1811714220,
        },
        {
          handle: "subs6529",
          wallet: "0x6496c16a6d7266602eed35dc1a5969c17aa5d043",
          deviceKeyHex:
            "0xbfd8fec329fbfaeb9391bf35b6b45d96f02af3b8fc573137942b4acecabfadc4",
          issuedAtSeconds: 1796162220,
          expiresAtSeconds: 1811714220,
        },
      ]);
    });

    it.each(PINNED_BOT_GRANTS.map((grant) => [grant.handle, grant] as const))(
      "%s is valid",
      (_handle, grant) => {
        expect(isBotGrantValid(grant)).toBe(true);
      }
    );

    it("uses a different device key for each bot", () => {
      const keys = PINNED_BOT_GRANTS.map((grant) => grant.deviceKeyHex);
      expect(new Set(keys).size).toBe(keys.length);
    });
  });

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

  describe("validity", () => {
    it("refuses a key that is not a raw Ed25519 key", () => {
      for (const deviceKeyHex of [
        `0x${"0".repeat(64)}`,
        BACKEND_VECTORS[0].deviceKey.toUpperCase().replace("0X", "0x"),
        BACKEND_VECTORS[0].deviceKey.slice(0, 64),
        BACKEND_VECTORS[0].deviceKey.slice(2),
      ]) {
        expect(isBotGrantValid(grantWith({ deviceKeyHex }))).toBe(false);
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
        expect(isBotGrantValid(grantWith({ expiresAtSeconds }))).toBe(false);
      }
      expect(
        isBotGrantValid(grantWith({ issuedAtSeconds: issuedAt + 0.5 }))
      ).toBe(false);
    });

    it("offers no typed data for an invalid grant", () => {
      expect(
        botGrantTypedData("6529Deployer", [
          grantWith({ expiresAtSeconds: BACKEND_VECTORS[0].expiresAt + 60 }),
        ])
      ).toBeNull();
    });
  });

  describe("the wallet signature form", () => {
    const r = "11".repeat(32);
    const lowS = `7${"f".repeat(63)}`.slice(0, 64);
    const halfN =
      "7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0";
    const halfNPlusOne =
      "7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a1";

    it("takes a 65-byte signature with a low s, in any letter case", () => {
      expect(isAcceptedWalletSignature(`0x${r}${"22".repeat(32)}1b`)).toBe(
        true
      );
      expect(isAcceptedWalletSignature(`0x${r}${halfN}1c`)).toBe(true);
      expect(
        isAcceptedWalletSignature(
          `0x${r}${"22".repeat(32)}1B`.toUpperCase().replace("0X", "0x")
        )
      ).toBe(true);
    });

    it("refuses the 64-byte compact form, a high s, a zero s and junk", () => {
      expect(isAcceptedWalletSignature(`0x${r}${"22".repeat(32)}`)).toBe(false);
      expect(isAcceptedWalletSignature(`0x${r}${halfNPlusOne}1b`)).toBe(false);
      expect(isAcceptedWalletSignature(`0x${r}${"ff".repeat(32)}1b`)).toBe(
        false
      );
      expect(isAcceptedWalletSignature(`0x${r}${"00".repeat(32)}1b`)).toBe(
        false
      );
      expect(isAcceptedWalletSignature(`0x${r}${lowS}1b00`)).toBe(false);
      expect(isAcceptedWalletSignature("not a signature")).toBe(false);
    });
  });

  describe("the expiry gate", () => {
    const grant = {
      handle: "help6529" as const,
      wallet: "0xea41f6d333a113596d86a74364b710bf797cdb4c",
      deviceKeyHex: `0x${"ab".repeat(32)}`,
      issuedAtSeconds: 1796162220,
      expiresAtSeconds: 1811714220,
    };

    it("ends exactly at expiresAt", () => {
      expect(hasBotGrantEnded(grant, 1811714220 * 1000 - 1)).toBe(false);
      expect(hasBotGrantEnded(grant, 1811714220 * 1000)).toBe(true);
    });
  });

  it("refuses a grant whose wallet is not a lowercase address", () => {
    const grant = PINNED_BOT_GRANTS[0]!;
    expect(
      isBotGrantValid({
        ...grant,
        wallet: grant.wallet.toUpperCase().replace("0X", "0x"),
      })
    ).toBe(false);
    expect(isBotGrantValid({ ...grant, wallet: "0x1234" })).toBe(false);
    expect(isBotGrantValid(grant)).toBe(true);
  });
});
