import {
  appGrantTimes,
  buildAppGrantTypedData,
} from "@/lib/device-signing/app-grant";

/**
 * The device grants of 6529.io's own bots, pinned in reviewed code. Each bot
 * signs its posts with an Ed25519 device key held in AWS KMS in 6529's bots
 * account; the bot's existing wallet signs one app device grant (EIP-712
 * "6529 Device Grant", version 2) for that key, once, on /tools/bot-grant.
 * The page signs exactly these values and takes nothing from its URL.
 *
 * The values must be the ones the backend's grant CLI printed for the bot
 * (`waves:bot-device-grant --typed-data-out`): the KMS key's raw public key
 * and its `--issued-at`. The backend rebuilds the grant from the wallet, that
 * key and that time (`buildBotDeviceGrant` in 6529seize-backend) and refuses
 * a signature over anything else.
 */

type BotHandle = "help6529" | "6529Deployer" | "subs6529";

export interface PinnedBotGrant {
  readonly handle: BotHandle;
  readonly profileId: string;
  /** The bot's wallet, lowercase. */
  readonly wallet: string;
  /** The KMS key's raw Ed25519 public key: 0x and 64 lowercase hex. */
  readonly deviceKeyHex: string | null;
  /** Unix seconds, as the grant CLI printed it (`--issued-at`). */
  readonly issuedAtSeconds: number | null;
  /** Unix seconds: 180 days after issuedAt, on a whole minute. */
  readonly expiresAtSeconds: number | null;
}

/** A pinned grant with every value filled in and consistent. */
type ReadyBotGrant = PinnedBotGrant & {
  readonly deviceKeyHex: string;
  readonly issuedAtSeconds: number;
  readonly expiresAtSeconds: number;
};

/** What every bot grant allows: posting and reacting, nothing more. */
const BOT_GRANT_SCOPES = ["post", "react"] as const;
/** Where a bot grant says it was signed; readers recognise this origin. */
const BOT_GRANT_ORIGIN = "6529.io";

// PLACEHOLDER: a value that does not exist yet. The bots' KMS keys are
// created in the bots account first; until a bot's key, issuedAt and
// expiresAt are filled in, the page shows that bot as not ready and offers
// nothing to sign. __tests__/lib/bot-grants/pinned-grants.test.ts fails on a
// half-filled or inconsistent grant.
const NOT_CREATED_YET = null;

export const PINNED_BOT_GRANTS: readonly PinnedBotGrant[] = [
  {
    handle: "help6529",
    profileId: "3c0cc4f2-0900-47ad-baf8-3eca09998276",
    wallet: "0xea41f6d333a113596d86a74364b710bf797cdb4c",
    // PLACEHOLDER: the public key of KMS alias/bots/help6529/device.
    deviceKeyHex: NOT_CREATED_YET,
    issuedAtSeconds: NOT_CREATED_YET,
    expiresAtSeconds: NOT_CREATED_YET,
  },
  {
    handle: "6529Deployer",
    profileId: "e071a3d6-3eb4-11ef-9d82-029a0e4b6159",
    wallet: "0x4b76837f8d8ad0a28590d06e53dcd44b6b7d4554",
    // PLACEHOLDER: the public key of KMS alias/bots/6529deployer/device.
    deviceKeyHex: NOT_CREATED_YET,
    issuedAtSeconds: NOT_CREATED_YET,
    expiresAtSeconds: NOT_CREATED_YET,
  },
  {
    handle: "subs6529",
    profileId: "027af379-1f37-4429-a42e-fdf22dafbba4",
    wallet: "0x6496c16a6d7266602eed35dc1a5969c17aa5d043",
    // PLACEHOLDER: the public key of KMS alias/bots/subs6529/device.
    deviceKeyHex: NOT_CREATED_YET,
    issuedAtSeconds: NOT_CREATED_YET,
    expiresAtSeconds: NOT_CREATED_YET,
  },
];

const DEVICE_KEY_PATTERN = /^0x[0-9a-f]{64}$/;
const ZERO_KEY = `0x${"0".repeat(64)}`;

/**
 * Whether a grant's values are all filled in and are what the backend
 * rebuilds: a raw Ed25519 key, and an expiry 180 days after issuedAt on a
 * whole minute (the backend's computeGrantExpiresAtSeconds).
 */
export function isBotGrantReady(grant: PinnedBotGrant): grant is ReadyBotGrant {
  const { deviceKeyHex, issuedAtSeconds, expiresAtSeconds } = grant;
  return (
    deviceKeyHex !== null &&
    DEVICE_KEY_PATTERN.test(deviceKeyHex) &&
    deviceKeyHex !== ZERO_KEY &&
    issuedAtSeconds !== null &&
    Number.isSafeInteger(issuedAtSeconds) &&
    issuedAtSeconds > 0 &&
    expiresAtSeconds === appGrantTimes(issuedAtSeconds * 1000).expiresAtSeconds
  );
}

/**
 * The exact typed data a bot's wallet signs (eth_signTypedData_v4), or null
 * while the bot's grant is not ready. A v2 signing-only app grant: scopes
 * post and react, no encrypted-messages key, origin 6529.io.
 */
export function botGrantTypedData(
  handle: BotHandle,
  grants: readonly PinnedBotGrant[] = PINNED_BOT_GRANTS
) {
  const grant = grants.find((pinned) => pinned.handle === handle);
  if (!grant || !isBotGrantReady(grant)) {
    return null;
  }
  return buildAppGrantTypedData({
    version: 2,
    wallet: grant.wallet,
    deviceKeyHex: grant.deviceKeyHex,
    scopes: BOT_GRANT_SCOPES,
    mls: null,
    issuedAtSeconds: grant.issuedAtSeconds,
    expiresAtSeconds: grant.expiresAtSeconds,
    origin: BOT_GRANT_ORIGIN,
  });
}
