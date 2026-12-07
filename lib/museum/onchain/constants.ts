import type { Address, Hex } from "viem";
import { sepolia } from "viem/chains";

/**
 * The network the registry runs on, and how the pages name it and link to
 * it. Every chain ID, RPC request, explorer link and network name the Museum
 * pages use comes from here, so a move to another network edits this object
 * and the registry, owner and build in `ONCHAIN_MUSEUM_SOURCE` below.
 */
export const ONCHAIN_MUSEUM_NETWORK = {
  /** The viem chain the registry is read on; its ID is the chain ID checked. */
  chain: sepolia,
  rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
  /** The block explorer for registry addresses, transactions and blocks. */
  explorerUrl: "https://sepolia.etherscan.io",
  /** The explorer's name as the pages write it. */
  explorerName: "Sepolia Etherscan",
  /** The network's name as the pages write it. */
  name: "Sepolia",
  /**
   * A test network: the pages say the registry is a test contract and name
   * the move to Ethereum mainnet. False hides those sentences.
   */
  testnet: true as boolean,
} as const;

/**
 * The Sepolia `ProvenanceRegistry` that holds the Museum catalog as 6529
 * provenance profile V1.2 records, deployed from contract release
 * `v1.0.0-beta.3`. It replaces the `v1.0.0-beta.1` registry
 * 0x10e1c00D13c9281d9aed0c8581C41fEA95C2bc03, whose releases 1 to 3 stay on
 * chain as history.
 */
const ONCHAIN_MUSEUM_REGISTRY: Address =
  "0xD21b24aE64D82685B0752db11Fe6af473999A55C";

/**
 * keccak256 of the runtime code of `v1.0.0-beta.3`, as toolkit v0.5.3 pins
 * it. The registry has no immutables, so every deployment of a build shares
 * it.
 */
const ONCHAIN_MUSEUM_CODE_HASH: Hex =
  "0x8db79d74b0818f766048928187d7d186a7688f0e1c3494bc6db122830207b958";

/**
 * Every trust anchor of the route, in one place. The registry address and
 * owner are published by the Museum; the code hash and interface ID name the
 * unaudited build the registry runs. `readRegistrySnapshot` reads no record
 * from an address whose code hash, owner or interfaces differ from these, so
 * the pages show the Museum as unavailable instead. The release check follows the registry
 * rather than a fixed count: at least `releases.min` releases, each sealed,
 * whose counts account for every version the subjects hold. Release 1 holds
 * the whole catalog (3,467 subjects at version 1); later releases add
 * subjects and versions. This is a test registry on Sepolia, not the
 * Museum's record on mainnet.
 */
export const ONCHAIN_MUSEUM_SOURCE = {
  chainId: ONCHAIN_MUSEUM_NETWORK.chain.id,
  rpcUrl: ONCHAIN_MUSEUM_NETWORK.rpcUrl,
  registry: ONCHAIN_MUSEUM_REGISTRY,
  owner: "0x87BD1Be4FbDEf9251C318b4870542217AA2AdB68" as Address,
  build: {
    tag: "v1.0.0-beta.3",
    runtimeCodeHash: ONCHAIN_MUSEUM_CODE_HASH,
    interfaceId: "0xbaf53c64" as Hex,
  },
  // The Museum publishes in sealed releases; a new one needs no change here.
  expected: { releases: { min: 1 } },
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
