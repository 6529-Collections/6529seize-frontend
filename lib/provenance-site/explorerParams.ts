import type { Address } from "viem";
import { parseAddress, parseChainId, parseRpcUrl, presetFor } from "./networks";

/**
 * The registry the explorer opens when a link names none: the Sepolia registry that holds the
 * 6529 Network Museum's catalog, the first of the toolkit's `registryPins`.
 */
export const DEFAULT_EXPLORER_CHAIN_ID = 11155111;
export const DEFAULT_EXPLORER_REGISTRY: Address =
  "0xD21b24aE64D82685B0752db11Fe6af473999A55C";

/** The query parameters a link to the explorer can carry, such as the deploy wizard's. */
export type ExplorerParam = "chain" | "registry" | "rpc";

export interface ExplorerTarget {
  readonly chainId: number;
  /** The endpoint reads go through. Null for a chain with no preset and no endpoint in the link. */
  readonly rpcUrl: string | null;
  readonly registry: Address;
}

export interface ExplorerInitial extends ExplorerTarget {
  /** Parameters the link carried that the page could not read; the defaults replace them. */
  readonly invalid: readonly ExplorerParam[];
}

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads `?chain=<id>&registry=<address>&rpc=<url>`. A missing parameter takes its default: Sepolia,
 * the Museum's registry, and the network's preset endpoint. A parameter that does not parse takes
 * the default too, and is named in `invalid`. A chain without a preset needs `rpc`; without one,
 * `rpcUrl` is null and the page asks for an endpoint before it reads.
 */
export function initialFromSearchParams(params: SearchParams): ExplorerInitial {
  const invalid: ExplorerParam[] = [];
  const chainText = single(params["chain"]);
  const registryText = single(params["registry"]);
  const rpcText = single(params["rpc"]);

  let chainId = DEFAULT_EXPLORER_CHAIN_ID;
  if (chainText !== undefined) {
    const parsed = parseChainId(chainText);
    if (parsed === null) invalid.push("chain");
    else chainId = parsed;
  }

  let registry = DEFAULT_EXPLORER_REGISTRY;
  if (registryText !== undefined) {
    const parsed = parseAddress(registryText);
    if (parsed === null) invalid.push("registry");
    else registry = parsed;
  }

  let rpcUrl: string | null = presetFor(chainId)?.rpcUrl ?? null;
  if (rpcText !== undefined) {
    const parsed = parseRpcUrl(rpcText);
    if (parsed === null) invalid.push("rpc");
    else rpcUrl = parsed;
  }

  return { chainId, rpcUrl, registry, invalid };
}

/**
 * The query string for a target, so a visitor can share what they opened. The endpoint is left out
 * when it is the network's preset, which keeps a shared link short and lets the page's own default
 * change later.
 */
export function explorerQuery(target: ExplorerTarget): string {
  const query = new URLSearchParams({
    chain: String(target.chainId),
    registry: target.registry,
  });
  const presetUrl = presetFor(target.chainId)?.rpcUrl;
  if (
    target.rpcUrl !== null &&
    (presetUrl === undefined || !sameUrl(target.rpcUrl, presetUrl))
  ) {
    query.set("rpc", target.rpcUrl);
  }
  return `?${query.toString()}`;
}

/** Whether two endpoint URLs are the same once parsed, so a trailing slash does not count. */
export function sameUrl(left: string, right: string): boolean {
  try {
    return new URL(left).toString() === new URL(right).toString();
  } catch {
    return false;
  }
}
