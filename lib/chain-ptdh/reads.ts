import type { QueryClient } from "@tanstack/react-query";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import type { Hex } from "viem";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  findChainIdentity,
  type ChainRatingTarget,
} from "@/lib/chain-identity/ratings";
import { ptdhGateway, type PtdhGrant } from "./gateway";

/** One identity's proxy TDH, as its identity page shows it. */
interface ProxyTdhLists {
  /** Null when the identity has no identity on the 6529 Network yet. */
  readonly principalId: Hex | null;
  /** The proxy TDH it granted, newest first. */
  readonly gave: readonly PtdhGrant[];
  /**
   * The proxy TDH it holds, its own and its wallets' each, latest end date
   * first.
   */
  readonly holds: readonly PtdhGrant[];
  /** Handles of the other identities in the lists, by lowercase principal id. */
  readonly handles: Readonly<Record<string, string>>;
}

/** Names looked up for one page; any past this show as short ids. */
const MAX_NAMES = 50;

const lower = (value: string): string => value.toLowerCase();

/** The other identities named in the lists, each once. */
function partiesOf(
  gave: readonly PtdhGrant[],
  holds: readonly PtdhGrant[]
): Hex[] {
  const ids = new Map<string, Hex>();
  for (const grant of gave) {
    const id = grant.grantee.principalId;
    if (grant.grantee.kind === "identity" && id !== null) {
      ids.set(lower(id), id);
    }
  }
  for (const grant of holds) {
    ids.set(lower(grant.grantor), grant.grantor);
  }
  return [...ids.values()];
}

// Refresh grant rows at every changed head. Reuse only the optional labels
// so a visible list need not fan out to 50 identity reads every block.
function readLabel(id: Hex, signal?: AbortSignal, client?: QueryClient) {
  const load = async (abort?: AbortSignal) =>
    (await chainGateway.getIdentity(id, abort))?.handle ?? null;
  if (!client) return load(signal);
  const queryKey = [
    QueryKey.PROXY_TDH,
    "label",
    getChainGatewayUrl(),
    lower(id),
  ];
  return client.fetchQuery({
    queryKey,
    queryFn: ({ signal: abort }) => load(abort),
    retry: false,
    staleTime: client.getQueryData(queryKey) === null ? 0 : 30_000,
    gcTime: 60_000,
  });
}

/**
 * The handles of the other identities, by lowercase id. A name is extra: one
 * that fails to read shows as a short id, and doesn't fail the lists.
 */
async function handlesOf(
  ids: readonly Hex[],
  signal?: AbortSignal,
  client?: QueryClient
): Promise<Record<string, string>> {
  const found = await Promise.allSettled(
    ids.slice(0, MAX_NAMES).map(async (id) => {
      const handle = await readLabel(id, signal, client);
      return [lower(id), handle] as const;
    })
  );
  const handles: Record<string, string> = {};
  for (const result of found) {
    if (result.status === "fulfilled" && result.value[1]) {
      handles[result.value[0]] = result.value[1];
    }
  }
  return handles;
}

/**
 * Reads the proxy TDH an identity granted and holds. The principal id
 * comes from the chain's identity read, never from the proxy TDH summary,
 * which answers zeros for an id nobody has.
 */
export async function readProxyTdh(
  target: ChainRatingTarget,
  signal?: AbortSignal,
  client?: QueryClient
): Promise<ProxyTdhLists> {
  const identity = await findChainIdentity(target, signal, "head");
  if (identity === null) {
    return { principalId: null, gave: [], holds: [], handles: {} };
  }
  const { principalId } = identity;
  const [gave, ...held] = await Promise.all([
    ptdhGateway.grantsByGiver(principalId, signal),
    ptdhGateway.grantsByHolder(principalId, signal),
    ...identity.wallets.map((wallet) =>
      ptdhGateway.grantsByHolder(wallet, signal)
    ),
  ]);
  const holdsById = new Map<string, PtdhGrant>();
  for (const grant of held.flat()) {
    holdsById.set(lower(grant.grantId), grant);
  }
  const gaveNewestFirst = [...gave].sort((a, b) => b.index - a.index);
  const holds = [...holdsById.values()].sort(
    (a, b) => b.endDay - a.endDay || a.grantId.localeCompare(b.grantId)
  );
  const handles = await handlesOf(
    partiesOf(gaveNewestFirst, holds),
    signal,
    client
  );
  return { principalId, gave: gaveNewestFirst, holds, handles };
}
