import { ipfsGatewayHref } from "@/lib/museum/catalogue/sourceFiles";
import { ONCHAIN_MUSEUM_NETWORK } from "@/lib/museum/onchain/constants";

/** The registry's explorer, on the network `ONCHAIN_MUSEUM_NETWORK` names. */
const REGISTRY_EXPLORER = ONCHAIN_MUSEUM_NETWORK.explorerUrl;

/** The Museum's tokens live on Ethereum mainnet; its explorer is Etherscan. */
const ETHERSCAN = "https://etherscan.io";

export function ethereumAddressUrl(address: string): string {
  return `${ETHERSCAN}/address/${address}`;
}

/** A transaction on Ethereum mainnet, on Etherscan. */
export function ethereumTransactionUrl(hash: string): string {
  return `${ETHERSCAN}/tx/${hash}`;
}

/** An address on the registry's network, such as the registry itself. */
export function registryAddressUrl(address: string): string {
  return `${REGISTRY_EXPLORER}/address/${address}`;
}

export function registryTransactionUrl(hash: string): string {
  return `${REGISTRY_EXPLORER}/tx/${hash}`;
}

export function registryBlockUrl(block: number): string {
  return `${REGISTRY_EXPLORER}/block/${block}`;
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
