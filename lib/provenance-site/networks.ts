import { isAddress, type Address } from "viem";

/**
 * Networks the provenance pages offer by name. A registry runs on any EVM chain; these entries only
 * spare a visitor from typing a chain ID and an endpoint. Test networks come first so a first run
 * costs nothing, and the others are in alphabetical order. Each endpoint answered `eth_chainId` with
 * its chain ID on 6 December 2026, and on each chain the CREATE2 deployer and Multicall3 had code.
 */
export interface NetworkPreset {
  readonly chainId: number;
  readonly name: string;
  /** Lower-case name used in the default salt phrase, such as "sepolia". */
  readonly slug: string;
  readonly rpcUrl: string;
  /** Block explorer base URL, without a trailing slash. */
  readonly explorerUrl: string;
  readonly explorerName: string;
  /** The symbol of the coin that pays for gas. */
  readonly currency: string;
  readonly testnet: boolean;
  /**
   * Safe Transaction Service base URL, where signers collect signatures; none for Hoodi. The
   * earlier `safe-transaction-<network>.safe.global` hosts answer with a 308 redirect to these, and
   * the toolkit's `proposeToTxService` refuses a redirect.
   */
  readonly safeTxService: string | null;
}

export const NETWORK_PRESETS: readonly NetworkPreset[] = [
  {
    chainId: 11155111,
    name: "Sepolia",
    slug: "sepolia",
    rpcUrl: "https://ethereum-sepolia-rpc.publicnode.com",
    explorerUrl: "https://sepolia.etherscan.io",
    explorerName: "Sepolia Etherscan",
    currency: "ETH",
    safeTxService: "https://api.safe.global/tx-service/sep",
    testnet: true,
  },
  {
    chainId: 560048,
    name: "Hoodi",
    slug: "hoodi",
    rpcUrl: "https://ethereum-hoodi-rpc.publicnode.com",
    explorerUrl: "https://hoodi.etherscan.io",
    explorerName: "Hoodi Etherscan",
    currency: "ETH",
    safeTxService: null,
    testnet: true,
  },
  {
    chainId: 42161,
    name: "Arbitrum One",
    slug: "arbitrum",
    rpcUrl: "https://arbitrum-one-rpc.publicnode.com",
    explorerUrl: "https://arbiscan.io",
    explorerName: "Arbiscan",
    currency: "ETH",
    safeTxService: "https://api.safe.global/tx-service/arb1",
    testnet: false,
  },
  {
    chainId: 8453,
    name: "Base",
    slug: "base",
    rpcUrl: "https://base-rpc.publicnode.com",
    explorerUrl: "https://basescan.org",
    explorerName: "Basescan",
    currency: "ETH",
    safeTxService: "https://api.safe.global/tx-service/base",
    testnet: false,
  },
  {
    chainId: 1,
    name: "Ethereum",
    slug: "ethereum",
    rpcUrl: "https://ethereum-rpc.publicnode.com",
    explorerUrl: "https://etherscan.io",
    explorerName: "Etherscan",
    currency: "ETH",
    safeTxService: "https://api.safe.global/tx-service/eth",
    testnet: false,
  },
  {
    chainId: 10,
    name: "OP Mainnet",
    slug: "optimism",
    rpcUrl: "https://optimism-rpc.publicnode.com",
    explorerUrl: "https://optimistic.etherscan.io",
    explorerName: "Optimism Etherscan",
    currency: "ETH",
    safeTxService: "https://api.safe.global/tx-service/oeth",
    testnet: false,
  },
  {
    chainId: 137,
    name: "Polygon",
    slug: "polygon",
    rpcUrl: "https://polygon-bor-rpc.publicnode.com",
    explorerUrl: "https://polygonscan.com",
    explorerName: "Polygonscan",
    currency: "POL",
    safeTxService: "https://api.safe.global/tx-service/pol",
    testnet: false,
  },
];

/**
 * The chains the contract's deploy script accepts `PROVENANCE_TEST_NETWORK` on: Sepolia, Hoodi and
 * a local Anvil node. The wizard relaxes the same checks there, and only there.
 */
const TEST_CHAIN_IDS: ReadonlySet<number> = new Set([
  11155111, 560048, 31337,
]);

export function isTestChain(chainId: number): boolean {
  return TEST_CHAIN_IDS.has(chainId);
}

export function presetFor(chainId: number): NetworkPreset | undefined {
  return NETWORK_PRESETS.find((preset) => preset.chainId === chainId);
}

/** Chain IDs above 2^53 - 1 lose precision as JavaScript numbers, so the pages refuse them. */
const MAX_CHAIN_ID = Number.MAX_SAFE_INTEGER;

/** A chain ID typed by a visitor, or null when it is not a positive whole number. */
export function parseChainId(text: string): number | null {
  const trimmed = text.trim();
  if (!/^\d{1,16}$/u.test(trimmed)) return null;
  const value = Number(trimmed);
  return value > 0 && value <= MAX_CHAIN_ID ? value : null;
}

/**
 * An RPC endpoint typed by a visitor, or null. Only https URLs without credentials pass, so a page
 * never sends a visitor's reads over plain http or to a URL that embeds a password. A local node on
 * http://127.0.0.1 or http://localhost passes too, for a fork on the visitor's own machine.
 */
export function parseRpcUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text.trim());
  } catch {
    return null;
  }
  if (url.username !== "" || url.password !== "") return null;
  const local =
    url.protocol === "http:" &&
    (url.hostname === "127.0.0.1" || url.hostname === "localhost");
  if (url.protocol !== "https:" && !local) return null;
  return url.toString();
}

/** An address typed by a visitor, or null. Mixed case must be a valid EIP-55 checksum. */
export function parseAddress(text: string): Address | null {
  const trimmed = text.trim();
  return isAddress(trimmed, { strict: true }) ? trimmed : null;
}

/** A block explorer page for an address or transaction, when the network has a known explorer. */
export function explorerLink(
  chainId: number,
  kind: "address" | "tx",
  value: string
): string | null {
  const preset = presetFor(chainId);
  return preset === undefined ? null : `${preset.explorerUrl}/${kind}/${value}`;
}
