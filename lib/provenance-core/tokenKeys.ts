// Copied from 6529-Collections/6529-provenance-app src/tokenKeys.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
//
// The one key form a token takes (profile/docs/token-index.md#keys), shared by the token index and
// the exports, so both give one answer to which token a value names. Not exported from the package
// but for `tokenKey`, which src/tokenIndex.ts re-exports.

// A CAIP-19 asset ID with a token ID, and the profile's reference to a Counterparty asset: a named
// asset, `A` and 17 to 20 digits, or a subasset, at most 250 characters after the prefix.
export const CAIP19_ASSET_ID =
  /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}\/[-a-z0-9]{3,8}:[-.%a-zA-Z0-9]{1,128}\/[-.%a-zA-Z0-9]{1,78}$/;
const COUNTERPARTY_REF = /^counterparty:([B-Z][A-Z]{3,11}|A[1-9][0-9]{16,19})(\.[a-zA-Z0-9_@!-]+)*$/;
const COUNTERPARTY_REF_MAX = "counterparty:".length + 250;
// An eip155 ERC token as any profile version may write it, and the one form the index keys it on.
const ERC_ANY = /^eip155:([^/]*)\/(erc20|erc721|erc1155):([^/]*)\/(.*)$/;
export const ERC_TOKEN = /^eip155:[1-9][0-9]{0,31}\/erc(?:721|1155):0x[0-9a-f]{40}\/(0|[1-9][0-9]{0,77})$/;
export const UINT256_MAX = 2n ** 256n - 1n;

export const isCounterpartyRef = (v: unknown): v is string =>
  typeof v === "string" && v.length <= COUNTERPARTY_REF_MAX && COUNTERPARTY_REF.test(v);

/**
 * The one key a token takes in the token index, or undefined when the value names no token. An
 * `eip155` ERC-721 or ERC-1155 token is keyed with its address in lower case and its chain ID and
 * token ID in decimal without leading zeros, the token ID at most 2^256 - 1; one written otherwise,
 * and an ERC-20 with a token ID, names no token. A `counterparty:` reference, and a token of
 * another CAIP-19 namespace, is keyed as written.
 */
export function tokenKey(value: unknown): string | undefined {
  if (isCounterpartyRef(value)) return value;
  if (typeof value !== "string" || !CAIP19_ASSET_ID.test(value)) return undefined;
  const m = ERC_ANY.exec(value);
  if (m === null) return value;
  const [, chain, standard, address, token] = m as unknown as [string, string, string, string, string];
  if (
    standard === "erc20" ||
    !/^[1-9][0-9]{0,31}$/.test(chain) ||
    !/^0x[0-9a-fA-F]{40}$/.test(address) ||
    !/^(0|[1-9][0-9]{0,77})$/.test(token) ||
    BigInt(token) > UINT256_MAX
  )
    return undefined;
  return `eip155:${chain}/${standard}:${address.toLowerCase()}/${token}`;
}

/**
 * The key of the token an entity identifier names, as the token index reads `body.identifiers` in
 * every profile version, or undefined: a `caip19` value that is a CAIP-19 asset ID with a token ID,
 * by `tokenKey`, and a `counterparty` value as `counterparty:` and the asset's name.
 */
export function identifierTokenKey(scheme: unknown, value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  if (scheme === "caip19") return CAIP19_ASSET_ID.test(value) ? tokenKey(value) : undefined;
  if (scheme === "counterparty") return tokenKey(`counterparty:${value}`);
  return undefined;
}

/**
 * The tokens an entity names in `body.identifiers`, each by its key in the token index
 * (`identifierTokenKey`), distinct, in the order the identifiers give them. The exports join
 * records by these keys, so a record names the token the index lists it under.
 */
export function entityTokens(payload: unknown): string[] {
  if (payload === null || typeof payload !== "object") return [];
  const body = (payload as { body?: unknown }).body;
  if (body === null || typeof body !== "object") return [];
  const list = (body as { identifiers?: unknown }).identifiers;
  if (!Array.isArray(list)) return [];
  const out = new Set<string>();
  for (const id of list as unknown[]) {
    if (id === null || typeof id !== "object") continue;
    const { scheme, value } = id as { scheme?: unknown; value?: unknown };
    const key = identifierTokenKey(scheme, value);
    if (key !== undefined) out.add(key);
  }
  return [...out];
}
