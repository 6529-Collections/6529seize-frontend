import type { Address } from "viem";
import { parseAddress, parseChainId, parseRpcUrl, presetFor } from "./networks";

/**
 * The registry the explorer opens when a link names none: the registry on Ethereum mainnet that
 * holds the 6529 Network Museum's catalog, the first of the toolkit's `registryPins`.
 */
export const DEFAULT_EXPLORER_CHAIN_ID = 1;
export const DEFAULT_EXPLORER_REGISTRY: Address =
  "0x03412407fB9B9c38fFBA1046712a6d8cd9D52707";

/** The query parameters a link to the explorer can carry, such as the deploy wizard's. */
export type ExplorerParam = "chain" | "registry" | "rpc";

interface ExplorerTarget {
  readonly chainId: number;
  /** The endpoint reads go through. */
  readonly rpcUrl: string;
  readonly registry: Address;
}

export interface ExplorerInitial {
  readonly chainId: number;
  readonly registry: Address;
  /**
   * The endpoint the page reads through on arrival: the network's preset. Null on a chain with no
   * preset, where the page reads only after the visitor presses the read button.
   */
  readonly rpcUrl: string | null;
  /**
   * An endpoint the link names that the page does not read through on its own: on a named network,
   * one other than the preset, which the visitor can choose with a click; on a chain with no
   * preset, the value the endpoint field starts with.
   */
  readonly linkRpcUrl: string | null;
  /** Parameters the link carried that the page could not read; the defaults replace them. */
  readonly invalid: readonly ExplorerParam[];
}

type SearchParams = Readonly<Record<string, string | string[] | undefined>>;

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Reads `?chain=<id>&registry=<address>&rpc=<url>`. A missing parameter takes its default: Ethereum
 * mainnet and the Museum's registry. A parameter that does not parse takes the default too, and is named in
 * `invalid`.
 *
 * A link's endpoint is never read through without the visitor's click, since every value the page
 * shows, and every "Matches", comes from the endpoint, and a read sends the visitor's address to
 * its host. On a named network the page reads through the preset and offers the link's endpoint as
 * `linkRpcUrl`. On a chain with no preset, `rpcUrl` is null and `linkRpcUrl` fills the endpoint
 * field.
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

  let linkRpcUrl: string | null = null;
  if (rpcText !== undefined) {
    linkRpcUrl = parseRpcUrl(rpcText);
    if (linkRpcUrl === null) invalid.push("rpc");
  }

  const presetUrl = presetFor(chainId)?.rpcUrl ?? null;
  if (
    presetUrl !== null &&
    linkRpcUrl !== null &&
    sameUrl(linkRpcUrl, presetUrl)
  ) {
    linkRpcUrl = null;
  }
  return { chainId, registry, rpcUrl: presetUrl, linkRpcUrl, invalid };
}

/**
 * The query string for a target, so a visitor can share what they opened. On a named network the
 * endpoint is left out: a shared link reads through the page's preset, and the page's default can
 * change later. On a chain with no preset the endpoint goes in, for the field to start with.
 */
export function explorerQuery(target: ExplorerTarget): string {
  const query = new URLSearchParams({
    chain: String(target.chainId),
    registry: target.registry,
  });
  if (presetFor(target.chainId) === undefined) {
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
