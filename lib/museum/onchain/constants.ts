import type { Address, Hex } from "viem";
import { mainnet } from "viem/chains";

/**
 * The network the registry runs on, and how the pages name it and link to
 * it. Every chain ID, RPC endpoint and explorer link the Museum pages use
 * comes from here. Some page strings name the network in their own words
 * (the home tour's say Ethereum), so a move to another network edits those
 * strings, this object and the registry, owner and build in
 * `ONCHAIN_MUSEUM_SOURCE` below.
 */
export const ONCHAIN_MUSEUM_NETWORK = {
  /** The viem chain the registry is read on; its ID is the chain ID checked. */
  chain: mainnet,
  /**
   * A public endpoint that answers browsers from any origin. Verify reads
   * the chain through it, and the server falls back to it.
   */
  rpcUrl: "https://ethereum-rpc.publicnode.com",
  /**
   * 6529's own Ethereum RPC, which also serves older state. Each server load
   * first asks it for its finalized block. When it answers within five
   * seconds, the load reads the registry through it, and through `rpcUrl` for
   * a request it fails. After its first failure in a load, or when it does not
   * answer the probe, the load reads through `rpcUrl` alone. Each answer gets
   * the same checks, whichever endpoint gave it. The browser reads only
   * through `rpcUrl`, so its check normally uses another provider than the
   * server's.
   */
  serverRpcUrl: "https://rpc1.6529.io",
  /** The block explorer for registry addresses, transactions and blocks. */
  explorerUrl: "https://etherscan.io",
  /** The explorer's name as the pages write it. */
  explorerName: "Etherscan",
  /** The network's name as the pages write it. */
  name: "Ethereum",
  /**
   * A test network: the pages say the registry is a test contract and name
   * the move to Ethereum mainnet. False hides those sentences.
   */
  testnet: false as boolean,
} as const;

/**
 * The Ethereum mainnet `ProvenanceRegistry` that holds the Museum catalog as
 * 6529 provenance profile V1.3 records, deployed in block 26,609,074 from
 * contract release `v1.0.0`. Its lineage starts here: it names no
 * predecessor, and the Sepolia test registries are not part of it.
 */
const ONCHAIN_MUSEUM_REGISTRY: Address =
  "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707";

/**
 * keccak256 of the runtime code of `v1.0.0`, the same bytes as
 * `v1.0.0-beta.3`. The registry has no immutables, so every deployment of a
 * build shares it.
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
 * the whole catalog, 3,676 records; later releases add subjects and versions.
 */
export const ONCHAIN_MUSEUM_SOURCE = {
  chainId: ONCHAIN_MUSEUM_NETWORK.chain.id,
  rpcUrl: ONCHAIN_MUSEUM_NETWORK.rpcUrl,
  registry: ONCHAIN_MUSEUM_REGISTRY,
  /** The Museum's Safe that owns the registry. */
  owner: "0x10edE0205ce1b09271a269cD562722c513CB1e6F" as Address,
  build: {
    tag: "v1.0.0",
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
