/**
 * Body rules of delegations on the 6529 Network: registering one and
 * revoking one.
 */

import type { Address } from "viem";
import { NETWORK_DELEGATION } from "./table";
import {
  address,
  fail,
  isZeroWord,
  uint,
  word,
  ZERO_ADDRESS,
  type BodyResult,
  type Json,
  type NetworkDelegation,
  type NetworkHeader,
  type Summary,
} from "./checkValues";

/** The delegation key both operations carry; `useCases` bounds the use case. */
function delegationKey(
  body: Json,
  isUseCase: (useCase: number) => boolean
): Omit<NetworkDelegation, "expiry" | "highImpact"> {
  const collection = address(body["collection"]);
  const delegate = address(body["delegate"]);
  const useCase = Number(uint(body["useCase"], 16));
  const allTokens = uint(body["allTokens"], 8);
  const tokenId = word(body["tokenId"]);
  const ok =
    collection !== ZERO_ADDRESS &&
    delegate !== ZERO_ADDRESS &&
    isUseCase(useCase) &&
    (allTokens === 0n || (allTokens === 1n && isZeroWord(tokenId)));
  if (!ok) return fail();
  return {
    collection,
    delegate,
    useCase,
    tokenId: allTokens === 1n ? null : BigInt(tokenId),
  };
}

const isHighImpact = (useCase: number): boolean =>
  (NETWORK_DELEGATION.highImpactUseCases as readonly number[]).includes(
    useCase
  );

/** The delegation's summary values: ids as text for the sentence. */
const delegationSummary = (delegation: NetworkDelegation): Summary => ({
  delegate: delegation.delegate,
  collection: delegation.collection,
  useCase: String(delegation.useCase),
});

/**
 * DELEGATION_SET (0x0120) as the Delegation Center on the 6529 Network
 * writes it: one of its collections and use cases, a non-zero delegate that
 * is not the signing wallet, every token or one token, and an expiry of 0
 * (never) or a time up to `maxExpiry` that, by the page's clock, has not
 * passed. Principal zero is the wallet's own record; p, its identity's.
 */
export function delegationSet(
  body: Json,
  header: NetworkHeader,
  wallet: Address,
  nowMs: number | null
): BodyResult {
  const key = delegationKey(body, (useCase) =>
    (NETWORK_DELEGATION.useCases as readonly number[]).includes(useCase)
  );
  const expiry = uint(body["expiry"], 64);
  const ok =
    (NETWORK_DELEGATION.collections as readonly string[]).includes(
      key.collection
    ) &&
    key.delegate !== wallet.toLowerCase() &&
    (expiry === 0n ||
      (expiry <= NETWORK_DELEGATION.maxExpiry &&
        (nowMs === null || expiry * 1000n > BigInt(nowMs))));
  if (!ok) return fail();
  const delegation = { ...key, expiry, highImpact: isHighImpact(key.useCase) };
  return {
    title:
      header.principal === null
        ? "DelegationSet.wallet"
        : "DelegationSet.identity",
    summary: delegationSummary(delegation),
    delegation,
  };
}

const DELEGATION_SCOPE_IDENTITY = 1n;
const DELEGATION_SCOPE_WALLET = 2n;

/**
 * DELEGATION_REVOKE (0x0121) as the chain takes it: the wallet's own record
 * (principal zero, scope 2, holder = this wallet's word), or for the
 * identity its record (scope 1, holder = p) or one of its wallets' records
 * (scope 2, holder an address word). Any non-zero collection and use cases
 * 1 to 998, so imported records can be revoked.
 */
export function delegationRevoke(
  body: Json,
  header: NetworkHeader,
  wallet: Address
): BodyResult {
  const scope = uint(body["scope"], 8);
  const holder = word(body["holder"]);
  const key = delegationKey(
    body,
    (useCase) => useCase >= 1 && useCase <= NETWORK_DELEGATION.maxRevokeUseCase
  );
  const walletWord = `0x${"00".repeat(12)}${wallet.slice(2).toLowerCase()}`;
  const isAddressWord =
    holder.startsWith(`0x${"00".repeat(12)}`) && !isZeroWord(holder);
  const ok =
    header.principal === null
      ? scope === DELEGATION_SCOPE_WALLET && holder === walletWord
      : (scope === DELEGATION_SCOPE_IDENTITY && holder === header.principal) ||
        (scope === DELEGATION_SCOPE_WALLET && isAddressWord);
  if (!ok) return fail();
  const delegation = {
    ...key,
    expiry: null,
    highImpact: isHighImpact(key.useCase),
  };
  return {
    title: "DelegationRevoke",
    summary: delegationSummary(delegation),
    delegation,
  };
}
