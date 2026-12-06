import { ipfsGatewayHref } from "@/lib/museum/catalogue/sourceFiles";

/** The registry lives on Sepolia; its explorer is Sepolia Etherscan. */
const SEPOLIA_ETHERSCAN = "https://sepolia.etherscan.io";

/** The Museum's tokens live on Ethereum mainnet; its explorer is Etherscan. */
const ETHERSCAN = "https://etherscan.io";

export function ethereumAddressUrl(address: string): string {
  return `${ETHERSCAN}/address/${address}`;
}

/** A transaction on Ethereum mainnet, on Etherscan. */
export function ethereumTransactionUrl(hash: string): string {
  return `${ETHERSCAN}/tx/${hash}`;
}

export function sepoliaAddressUrl(address: string): string {
  return `${SEPOLIA_ETHERSCAN}/address/${address}`;
}

export function sepoliaTransactionUrl(hash: string): string {
  return `${SEPOLIA_ETHERSCAN}/tx/${hash}`;
}

export function sepoliaBlockUrl(block: number): string {
  return `${SEPOLIA_ETHERSCAN}/block/${block}`;
}

/** A CID on 6529's IPFS gateway, the one the loader reads records through. */
export function ipfsGatewayUrl(cid: string): string {
  return ipfsGatewayHref(cid);
}

/** `0x1234…cdef`: the start and end of a long value, for display only. */
export function shortenValue(value: string, head = 6, tail = 4): string {
  if (value.length <= head + tail + 1) return value;
  return `${value.slice(0, head)}…${value.slice(-tail)}`;
}
