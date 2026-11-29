import type { Address, Hex } from "viem";

/**
 * The Sepolia `ProvenanceRegistry` that holds the Museum catalog as 6529
 * provenance profile records (v1.1 in release 1, v1.2 from release 2),
 * deployed from contract release
 * `v1.0.0-beta.1`. It succeeds the profile v1.0 test registry
 * 0xFF4d580292E85A9532E7653fadFD53F97cdA6B5e, which its declaration names.
 */
const ONCHAIN_MUSEUM_REGISTRY: Address =
  "0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03";

/**
 * keccak256 of the runtime code of `v1.0.0-beta.1`, the same code as tag
 * `v1.0.0-rc.4`. The registry has no immutables, so every deployment of a
 * build shares it.
 */
const ONCHAIN_MUSEUM_CODE_HASH: Hex =
  "0xcb3d55665a7e9385d97c0bcbf69f0b0b8f8aaa0285aeadb19dfaa5f2705a1bd5";

/**
 * Every trust anchor of the route, in one place. The registry address and
 * owner are published by the Museum; the code hash and interface ID name the
 * unaudited build the registry runs. The expected counts are what the Museum
 * published to it: 589 subjects, in release 1 (profile v1.1) and, once
 * published, release 2, which gives every subject a new version under
 * profile v1.2. This is a test registry on Sepolia, not the Museum's record
 * on mainnet.
 */
export const ONCHAIN_MUSEUM_SOURCE = {
  chainId: 11155111,
  rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
  registry: ONCHAIN_MUSEUM_REGISTRY,
  owner: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68" as Address,
  build: {
    tag: "v1.0.0-beta.1",
    runtimeCodeHash: ONCHAIN_MUSEUM_CODE_HASH,
    interfaceId: "0xbaf53c64" as Hex,
  },
  // Release 2 (every subject at version 2, profile V1.2) is sealed, so the
  // registry holds exactly two releases. Raise `max` before a release 3.
  expected: { releases: { min: 2, max: 2 }, records: 589 },
} as const;

export const ERC165_INTERFACE_ID: Hex = "0x01ffc9a7";
export const ERC165_INVALID_INTERFACE_ID: Hex = "0xffffffff";

/** Registered canonicalization literals; the ID is keccak256 of the literal. */
export const RFC8785_JCS_LITERAL = "RFC8785_JCS";
/** The literal the previous registry used for LF-normalized text. */
export const LF_NORMALIZED_LITERAL = "LF_NORMALIZED";
/** The profile's literal for text bytes with LF line endings. */
export const RAW_BYTES_LF_LITERAL = "RAW_BYTES_LF";
/** The profile's literal for bytes hashed as served. */
export const RAW_BYTES_LITERAL = "RAW_BYTES";

export const HASH_ALGORITHM_KECCAK256 = 1;
export const HASH_ALGORITHM_SHA256 = 2;

/** The largest byte string the route accepts from an IPFS gateway. */
export const ONCHAIN_MUSEUM_MAX_CONTENT_BYTES = 4 * 1024 * 1024;
