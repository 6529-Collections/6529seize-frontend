// Copied from 6529-Collections/6529-provenance-app src/config/builds.ts at commit 5b69eeb4e4fb50fc60f36e447ff03636c0543d16.
// Do not edit here: change the package and run ops/scripts/sync-provenance-core.mjs.
// Replaced by @6529-collections/provenance-core from npm once that is published.
// SPDX-License-Identifier: Apache-2.0
import type { Hex } from "viem";

/**
 * A build of ProvenanceRegistry the package can read, from the contract repository's code snapshot.
 * A build is identified by its runtime code hash; its name is a label for people.
 */
export interface KnownBuild {
  /** The release tag, or for an earlier test build a description such as "test build 1". */
  readonly name: string;
  /** keccak256 of the runtime code. The registry has no immutables, so every deployment of a build shares it. */
  readonly runtimeCodeHash: Hex;
  readonly runtimeCodeBytes: number;
  /** ERC-165 interface ID of IProvenanceRegistry in this build. */
  readonly interfaceId: Hex;
  /**
   * Whether `getRelease` and `ReleaseSealed` carry `sealedBy`. Builds without it are read with the
   * fragments in src/abi/legacy.ts.
   */
  readonly sealedBy: boolean;
  /** Whether the build has `findCurrent`. `readCurrentVersion` calls `current` on builds without it. */
  readonly findCurrent: boolean;
  /**
   * The longest label, in UTF-8 bytes, the build takes for a version or a release header (rules
   * PUB-4 and REL-3). One label over it reverts the whole `publish` or `openRelease` call.
   */
  readonly maxLabelBytes: number;
}

// One entry per build. scripts/check-abi.mjs fails when the pinned snapshot's code hash or
// interface ID is missing here. Test builds 1 to 3 ran only on Sepolia before v1.0.0-beta.1; the
// package keeps reading them so the earlier Sepolia test registries stay checkable.
export const knownBuilds: readonly KnownBuild[] = [
  {
    // The registries 0x0e289576c7565D29018134517309668946Ffc912 and
    // 0xee91c45A1893fbb45ce8EeA170eF05d8d85bb850 run it.
    name: "test build 1",
    runtimeCodeHash: "0x82c7eb55636df0586e996047eb6d92cb49de2181258b49eddad199d261af4842",
    runtimeCodeBytes: 22656,
    interfaceId: "0x5d79f565",
    sealedBy: false,
    findCurrent: false,
    maxLabelBytes: 128,
  },
  {
    // The same code and ABI as test build 1 with corrected comments, so another metadata hash.
    // The registry 0xFF4d580292E85A9532E7653fadFD53F97cdA6B5e runs it.
    name: "test build 2",
    runtimeCodeHash: "0xcda6420e706dcdcea09342b20168921b35f50ca3d87413665b700370f9fc50a9",
    runtimeCodeBytes: 22656,
    interfaceId: "0x5d79f565",
    sealedBy: false,
    findCurrent: false,
    maxLabelBytes: 128,
  },
  {
    // Added owner-only restore of a deleted subject, sealedBy, and a successor after a freeze, which
    // changed the ABI of getRelease, ReleaseSealed and SuccessorDeclared. No registry runs it.
    name: "test build 3",
    runtimeCodeHash: "0x289d0f912d04c9f31bc285e1a8683dd03a4de46e4ab649d906309722aa78e957",
    runtimeCodeBytes: 22944,
    interfaceId: "0x6b8147c2",
    sealedBy: true,
    findCurrent: false,
    maxLabelBytes: 128,
  },
  {
    // Adds findCurrent and emits the owner and publisher log indexes as uint256; the earlier builds'
    // events are parsed with legacyIndexEventsAbi in src/abi/legacy.ts.
    name: "v1.0.0-beta.1",
    runtimeCodeHash: "0xcb3d55665a7e9385d97c0bcbf69f0b0b8f8aaa0285aeadb19dfaa5f2705a1bd5",
    runtimeCodeBytes: 23406,
    interfaceId: "0xbaf53c64",
    sealedBy: true,
    findCurrent: true,
    maxLabelBytes: 128,
  },
  {
    // The same functions and events as beta.1. InvalidEffectiveAt carries the refused value
    // (InvalidEffectiveAt(uint64)); beta.1's InvalidEffectiveAt() decodes with legacyErrorsAbi in
    // src/abi/legacy.ts. Labels take up to 256 bytes. No registry this package pins runs it.
    name: "v1.0.0-beta.2",
    runtimeCodeHash: "0x46f68fc80d2e8bb2c7581aea3418a6e1c8d5a3f5dd0a2fc123ff16154cd429c9",
    runtimeCodeBytes: 23553,
    interfaceId: "0xbaf53c64",
    sealedBy: true,
    findCurrent: true,
    maxLabelBytes: 256,
  },
  {
    // The same ABI as beta.2. A freeze in a block whose time cuts to 0 as a uint40 records 1.
    // Tags v1.0.0-beta.3 and v1.0.0 have the same bytes; this package named the build
    // "v1.0.0-beta.3" up to 0.7.4. The Museum's mainnet registry
    // 0x03412407fB9B9c38fFBA1046712a6d8cd9D52707 and the Sepolia Museum registry
    // 0xD21b24aE64D82685B0752db11Fe6af473999A55C run it.
    name: "v1.0.0",
    runtimeCodeHash: "0x8db79d74b0818f766048928187d7d186a7688f0e1c3494bc6db122830207b958",
    runtimeCodeBytes: 23573,
    interfaceId: "0xbaf53c64",
    sealedBy: true,
    findCurrent: true,
    maxLabelBytes: 256,
  },
];

export const ERC165_ID = "0x01ffc9a7" as const;
export const ERC165_INVALID_ID = "0xffffffff" as const;

/**
 * The label limit used where the build is not known: the smallest `maxLabelBytes` of any known
 * build, so a label within it fits every one of them.
 */
export const DEFAULT_MAX_LABEL_BYTES: number = Math.min(...knownBuilds.map((b) => b.maxLabelBytes));

/**
 * Throws a RangeError unless `maxLabelBytes` is a whole number of bytes, 0 or more; returns it.
 * A limit of 0 allows only empty labels.
 */
export function checkMaxLabelBytes(maxLabelBytes: number): number {
  if (!Number.isSafeInteger(maxLabelBytes) || maxLabelBytes < 0)
    throw new RangeError(`maxLabelBytes must be a whole number of bytes, 0 or more, not ${maxLabelBytes}.`);
  return maxLabelBytes;
}

/** The label limit of a registry's build, or `DEFAULT_MAX_LABEL_BYTES` for code that matches no known build. */
export function maxLabelBytesFor(build: KnownBuild | undefined): number {
  return build?.maxLabelBytes ?? DEFAULT_MAX_LABEL_BYTES;
}

export function buildForCodeHash(hash: Hex | undefined): KnownBuild | undefined {
  if (!hash) return undefined;
  return knownBuilds.find((b) => b.runtimeCodeHash.toLowerCase() === hash.toLowerCase());
}
