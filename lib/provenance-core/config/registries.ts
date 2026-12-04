// Copied from 6529-Collections/6529-provenance-app src/config/registries.ts at commit ea613aa777672d06ea8d31946e32ccd1b52fb1ea.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import type { Address, Hex } from "viem";
import type { CanonicalizationKind } from "../verify";

/**
 * A registry pin: the network, the registry and the Safe that owns it. Governance SafeTxs are
 * built and checked only for a pinned triple, and 6529 Desktop's wallet forwarding generates one
 * signing schema per pin from the same table. Each entry comes from the contract repository's
 * docs/deployments.md; a pin says the maintainers deployed it, not that it is trustworthy.
 */
export interface RegistryPin {
  chainId: number;
  registry: Address;
  safe: Address;
  name: string;
}

/** Safe v1.4.1 test Safe, 2 of 3, that owns every Sepolia registry in this file. */
export const SEPOLIA_TEST_SAFE: Address = "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68";

/**
 * The registries governance SafeTxs are built for. The Sepolia Museum registry runs build
 * v1.0.0-beta.3 and holds the 6529 Network Museum catalog. Its address is the CREATE2 address of
 * the tag's creation code with the Safe as owner and the salt
 * keccak256("6529networkmuseum.sepolia.v1.0.0-beta.3"). The earlier Sepolia Museum registry runs
 * v1.0.0-beta.1 and keeps the catalog's releases 1 to 3 as history; its pin stays, so the Safe can
 * still act on it.
 */
export const registryPins: readonly RegistryPin[] = [
  {
    chainId: 11155111,
    registry: "0xD21b24aE64D82685B0752db11Fe6af473999A55C",
    safe: SEPOLIA_TEST_SAFE,
    name: "Sepolia Museum registry (beta.3)",
  },
  {
    chainId: 11155111,
    registry: "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03",
    safe: SEPOLIA_TEST_SAFE,
    name: "Sepolia Museum registry (beta.1)",
  },
];

/**
 * Earlier Sepolia test registries, from before v1.0.0-beta.1. They run test builds 1 and 2
 * (src/config/builds.ts) and hold earlier forms of the Museum catalog. The package still reads
 * them, and the fork tests and shared governance vectors use the catalog registry's address, but
 * `findPin` does not return them.
 */
export const legacyRegistries: readonly RegistryPin[] = [
  {
    chainId: 11155111,
    registry: "0x0e289576c7565D29018134517309668946Ffc912",
    safe: SEPOLIA_TEST_SAFE,
    name: "Sepolia test registry (test build 1)",
  },
  {
    chainId: 11155111,
    registry: "0xee91c45A1893fbb45ce8EeA170eF05d8d85bb850",
    safe: SEPOLIA_TEST_SAFE,
    name: "Sepolia Museum catalog registry (test build 1)",
  },
  {
    chainId: 11155111,
    registry: "0xFF4d580292E85A9532E7653fadFD53F97cdA6B5e",
    safe: SEPOLIA_TEST_SAFE,
    name: "Sepolia Museum profile registry (test build 2)",
  },
];

export function findPin(chainId: number, registry: Address): RegistryPin | undefined {
  return registryPins.find(
    (p) => p.chainId === chainId && p.registry.toLowerCase() === registry.toLowerCase(),
  );
}

/**
 * A registry's own meaning for a canonicalization literal, with the spec CID it registered the
 * literal with ("0x" for none) and the evidence for the meaning.
 */
export interface CanonicalizationAlias {
  chainId: number;
  registry: Address;
  literal: string;
  specCid: Hex;
  kind: CanonicalizationKind;
  evidence: string;
}

/**
 * Meanings for literals that two of the earlier test registries registered without a profile spec
 * CID. Each was read from the registry on 28 November 2026; the evidence is the content they hash.
 * The Sepolia Museum registry (beta.1) and the earlier profile registry registered the profile's
 * three literals with the profile's spec CIDs, which `canonicalizationKindFor` knows without an
 * entry here.
 */
export const canonicalizationAliases: readonly CanonicalizationAlias[] = [
  {
    chainId: 11155111,
    registry: "0x0e289576c7565D29018134517309668946Ffc912",
    literal: "RFC8785_JCS",
    specCid: "0x",
    kind: "jcs",
    evidence: "Its three records hash as Keccak-256 of their RFC 8785 bytes.",
  },
  {
    chainId: 11155111,
    registry: "0xee91c45A1893fbb45ce8EeA170eF05d8d85bb850",
    literal: "RFC8785_JCS",
    specCid: "0x",
    kind: "jcs",
    evidence: "Release 1's 402 records hash as Keccak-256 of their RFC 8785 bytes.",
  },
  {
    chainId: 11155111,
    registry: "0xee91c45A1893fbb45ce8EeA170eF05d8d85bb850",
    literal: "LF_NORMALIZED",
    specCid: "0x",
    kind: "lf",
    evidence:
      "Release 2's 186 texts hash as SHA-256 of their LF-normalized UTF-8 bytes, the sha256 the Museum catalog lists for each.",
  },
];

/**
 * The alias map for one registry, for `canonicalizationKindFor` and `verifyBytes`'s `aliases`.
 * Each entry keeps its spec CID, so a registration with another spec CID stays `unknown`.
 */
export function canonicalizationAliasesFor(
  chainId: number,
  registry: Address,
): Record<string, { kind: CanonicalizationKind; specCid: Hex }> {
  const out: Record<string, { kind: CanonicalizationKind; specCid: Hex }> = {};
  for (const a of canonicalizationAliases)
    if (a.chainId === chainId && a.registry.toLowerCase() === registry.toLowerCase())
      out[a.literal] = { kind: a.kind, specCid: a.specCid };
  return out;
}
