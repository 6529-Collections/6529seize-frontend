import type { Metadata } from "next";
import { getAppMetadata } from "@/components/providers/metadata";
import { DEFAULT_LOCALE } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import {
  parseAddress,
  parseChainId,
  parseRpcUrl,
} from "@/lib/provenance-site/networks";
import GovernanceConsole, {
  type RequestedRegistry,
} from "./_components/GovernanceConsole";

// A tool for signers of a provenance registry's owner Safe. The deploy guide and wizard link to
// it; it stays out of search, the sitemap and site navigation.
export const metadata: Metadata = getAppMetadata(
  {
    title: t(DEFAULT_LOCALE, "provenance.governance.title"),
    description: t(DEFAULT_LOCALE, "provenance.governance.description"),
  },
  { robots: { index: false, follow: false } }
);

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** `?chain=<id>&registry=<address>&rpc=<url>`, as the deploy wizard links here; null otherwise. */
function requestedRegistry(params: SearchParams): RequestedRegistry | null {
  const chainId = parseChainId(first(params["chain"]));
  const registry = parseAddress(first(params["registry"]));
  if (chainId === null || registry === null) return null;
  return { chainId, registry, rpcUrl: parseRpcUrl(first(params["rpc"])) };
}

export default async function ProvenanceGovernancePage({
  searchParams,
}: Readonly<{ searchParams: Promise<SearchParams> }>) {
  return (
    <GovernanceConsole requested={requestedRegistry(await searchParams)} />
  );
}
