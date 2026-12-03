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
 * The values are the ones the backend's grant CLI printed for each bot
 * (`waves:bot-device-grant`): the KMS key's raw public key and its
 * `--issued-at`. The backend rebuilds the grant from the wallet, that key and
 * that time (`buildBotDeviceGrant` in 6529seize-backend) and refuses a
 * signature over anything else; the grant ids in
 * __tests__/lib/bot-grants/pinned-grants.test.ts are the CLI's. A renewal
 * (by day 170) replaces the key's issuedAt and expiresAt with new CLI values.
 */

type BotHandle = "help6529" | "6529Deployer" | "subs6529";

export interface PinnedBotGrant {
  readonly handle: BotHandle;
  /** The bot's wallet, lowercase. */
  readonly wallet: string;
  /** The KMS key's raw Ed25519 public key: 0x and 64 lowercase hex. */
  readonly deviceKeyHex: string;
  /** Unix seconds, as the grant CLI printed it (`--issued-at`). */
  readonly issuedAtSeconds: number;
  /** Unix seconds: 180 days after issuedAt, on a whole minute. */
  readonly expiresAtSeconds: number;
}

/** What every bot grant allows: posting and reacting, nothing more. */
const BOT_GRANT_SCOPES = ["post", "react"] as const;
/** Where a bot grant says it was signed; readers recognise this origin. */
const BOT_GRANT_ORIGIN = "6529.io";

/** 2026-12-01T21:57:00Z, the CLI's --issued-at for all three grants. */
const ISSUED_AT_SECONDS = 1796162220;
/** 2027-05-30T21:57:00Z: 180 days later. */
const EXPIRES_AT_SECONDS = 1811714220;

export const PINNED_BOT_GRANTS: readonly PinnedBotGrant[] = [
  {
    handle: "help6529",
    wallet: "0xea41f6d333a113596d86a74364b710bf797cdb4c",
    deviceKeyHex:
      "0xf6c5948e2b8a5a5d1ab65f714ca3cfb76fedaecc55f349649794afdd1496e956",
    issuedAtSeconds: ISSUED_AT_SECONDS,
    expiresAtSeconds: EXPIRES_AT_SECONDS,
  },
  {
    handle: "6529Deployer",
    wallet: "0x4b76837f8d8ad0a28590d06e53dcd44b6b7d4554",
    deviceKeyHex:
      "0xda7773ec9cf99604bc224dfa2f125a93aee3671cd3e0cf0527e506ce6e67f06f",
    issuedAtSeconds: ISSUED_AT_SECONDS,
    expiresAtSeconds: EXPIRES_AT_SECONDS,
  },
  {
    handle: "subs6529",
    wallet: "0x6496c16a6d7266602eed35dc1a5969c17aa5d043",
    deviceKeyHex:
      "0xbfd8fec329fbfaeb9391bf35b6b45d96f02af3b8fc573137942b4acecabfadc4",
    issuedAtSeconds: ISSUED_AT_SECONDS,
    expiresAtSeconds: EXPIRES_AT_SECONDS,
  },
];

const DEVICE_KEY_PATTERN = /^0x[0-9a-f]{64}$/;
/** The backend's wallet format (app grants' `wallet_format`). */
const WALLET_PATTERN = /^0x[0-9a-f]{40}$/;
const ZERO_KEY = `0x${"0".repeat(64)}`;

/**
 * Whether a grant's values are what the backend rebuilds: a lowercase wallet
 * address, a raw Ed25519 key,
 * and an expiry 180 days after issuedAt on a whole minute (the backend's
 * computeGrantExpiresAtSeconds). The page signs nothing for any other grant.
 */
export function isBotGrantValid(grant: PinnedBotGrant): boolean {
  const { wallet, deviceKeyHex, issuedAtSeconds, expiresAtSeconds } = grant;
  return (
    WALLET_PATTERN.test(wallet) &&
    DEVICE_KEY_PATTERN.test(deviceKeyHex) &&
    deviceKeyHex !== ZERO_KEY &&
    Number.isSafeInteger(issuedAtSeconds) &&
    issuedAtSeconds > 0 &&
    expiresAtSeconds === appGrantTimes(issuedAtSeconds * 1000).expiresAtSeconds
  );
}

/**
 * The exact typed data a bot's wallet signs (eth_signTypedData_v4), or null
 * for an unknown bot or an invalid grant. A v2 signing-only app grant: scopes
 * post and react, no encrypted-messages key, origin 6529.io.
 */
export function botGrantTypedData(
  handle: BotHandle,
  grants: readonly PinnedBotGrant[] = PINNED_BOT_GRANTS
) {
  const grant = grants.find((pinned) => pinned.handle === handle);
  if (!grant || !isBotGrantValid(grant)) {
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

/** Half of secp256k1's group order: a canonical (low-s) signature's s is at most this. */
const SECP256K1_HALF_N =
  0x7fffffffffffffffffffffffffffffff5d576e7357a4501ddfe92f46681b20a0n;
const WALLET_SIGNATURE_PATTERN = /^0x[0-9a-f]{130}$/;

/**
 * Whether a wallet signature has the form the backend's grant CLI takes: 65
 * bytes (not the 64-byte compact form) with a low s (ethers, the backend's
 * library, refuses a high s). The page shows only such a signature.
 */
export function isAcceptedWalletSignature(signature: string): boolean {
  const lower = signature.toLowerCase();
  if (!WALLET_SIGNATURE_PATTERN.test(lower)) {
    return false;
  }
  const s = BigInt(`0x${lower.slice(66, 130)}`);
  return s > 0n && s <= SECP256K1_HALF_N;
}

/** Whether a grant's validity has ended at `nowMs`. */
export function hasBotGrantEnded(
  grant: PinnedBotGrant,
  nowMs: number
): boolean {
  return nowMs >= grant.expiresAtSeconds * 1000;
}
