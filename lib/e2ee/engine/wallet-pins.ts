import type { StoredTrust } from "../records";
import type { EngineContext } from "./context";

/**
 * The wallets this profile trusts per person (trust on first use; see
 * `trust.ts`): the stored trust record, the wallets pinned for each person
 * and the user's own wallets. Kept apart from `trust.ts` so the
 * post-quantum pin rule (`pq-pins.ts`, which `trust.ts` imports) can apply
 * the same wallet rule.
 */

export const emptyTrust = (): StoredTrust => ({
  wallets: {},
  approved: [],
  ignored: [],
  ownWallets: [],
});

/**
 * A trust record written before own-device trust became explicit has no
 * `ownWallets`: the wallets it pinned for this profile then are kept as
 * `legacyOwnWallets`, which only judge this device's own revocation.
 * Records written since always carry `ownWallets`, so pins first-sighted
 * later never count there.
 */
export function normalizeTrust(
  trust: StoredTrust,
  profileId: string
): StoredTrust {
  if (trust.ownWallets !== undefined) {
    return trust;
  }
  return {
    ...trust,
    ownWallets: [],
    legacyOwnWallets: [...(trust.wallets[profileId] ?? [])],
  };
}

export const trustOf = (ctx: EngineContext): StoredTrust =>
  ctx.device?.trust
    ? normalizeTrust(ctx.device.trust, ctx.profileId)
    : emptyTrust();

const storedPins = (ctx: EngineContext, profileId: string): string[] =>
  trustOf(ctx).wallets[profileId] ?? [];

/** Whether this profile has seen (and pinned) `profileId` before. */
export const hasPinnedWallets = (
  ctx: EngineContext,
  profileId: string
): boolean => storedPins(ctx, profileId).length > 0;

/** Pinned wallets of `profileId`; our own device's wallet always counts. */
export function isPinnedWallet(
  ctx: EngineContext,
  profileId: string,
  wallet: string
): boolean {
  const key = wallet.toLowerCase();
  if (profileId === ctx.profileId && ctx.device?.wallet.toLowerCase() === key) {
    return true;
  }
  return storedPins(ctx, profileId).includes(key);
}

/** Wallets the user trusts for this profile's own devices (never first-sighted). */
export function isOwnWallet(ctx: EngineContext, wallet: string): boolean {
  const key = wallet.toLowerCase();
  return (
    ctx.device?.wallet.toLowerCase() === key ||
    (trustOf(ctx).ownWallets ?? []).includes(key)
  );
}

/**
 * Whether a device of `profileId` signed by `wallet` may be added without
 * asking: pinned for another person, an own wallet for this profile.
 */
export function isTrustedWallet(
  ctx: EngineContext,
  profileId: string,
  wallet: string
): boolean {
  return profileId === ctx.profileId
    ? isOwnWallet(ctx, wallet)
    : isPinnedWallet(ctx, profileId, wallet);
}

/**
 * Whether a first enrolment of `profileId` signed by `wallet` may be pinned
 * without asking (contract v1.6): its wallet meets the rule a device of
 * theirs would. For this profile, an own wallet; for another person, one of
 * their pinned wallets, or any wallet while none is pinned (the person is
 * seen for the first time). A wallet the server lists for a person but this
 * profile never pinned can't make their devices trusted that way.
 */
export function isFirstSightWallet(
  ctx: EngineContext,
  profileId: string,
  wallet: string
): boolean {
  if (profileId !== ctx.profileId && !hasPinnedWallets(ctx, profileId)) {
    return true;
  }
  return isTrustedWallet(ctx, profileId, wallet);
}
