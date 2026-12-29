import type { ArtworkRequest } from "@/lib/media/ethereum-artwork";
import { getMarketplaceBrand } from "./MarketplaceItemPreviewCard.utils";
import { getMarketplaceUrlKind } from "./urlKind";

const ETHEREUM_TOKEN_KINDS = new Set([
  // These routes all identify Ethereum tokens. Other chains need an explicit
  // chain mapping before they can participate in this identity fallback.
  "foundation.mint",
  "superrare.artwork",
  "opensea.item",
  "opensea.asset",
  "transient.nft",
]);
const CONTRACT_PATTERN = /^0x[\da-f]{40}$/i;

const shortenContract = (contract: string): string =>
  `${contract.slice(0, 6)}…${contract.slice(-4)}`;

export function getMarketplaceFallback(href: string) {
  const empty = {
    href: null,
    displayUrl: href,
    marketplace: null,
    tokenId: null,
    contract: null,
  };
  try {
    const url = new URL(href);
    if (url.protocol !== "https:" || url.username || url.password) return empty;

    const kind = getMarketplaceUrlKind(href);
    const segments = url.pathname.split("/").filter(Boolean);
    const contractIndex = segments.findIndex((part) =>
      CONTRACT_PATTERN.test(part)
    );
    const candidate = segments[contractIndex + 1];
    const hasToken =
      kind !== null &&
      ETHEREUM_TOKEN_KINDS.has(kind) &&
      contractIndex >= 0 &&
      candidate !== undefined &&
      /^\d{1,78}$/.test(candidate);
    const contract = hasToken ? (segments[contractIndex] ?? null) : null;
    const displayPath = url.pathname.replace(
      /0x[\da-f]{40}/gi,
      shortenContract
    );
    // Compact display omits query/fragment; opening and copying retain href
    // exactly, including those suffixes and the full contract address.

    return {
      href,
      displayUrl: `${url.hostname}${displayPath}`,
      marketplace: getMarketplaceBrand(href)?.displayName ?? url.hostname,
      tokenId: hasToken ? candidate : null,
      contract,
    };
  } catch {
    return empty;
  }
}

export function marketplaceRequest(
  href: string,
  uri: string,
  mime: string
): ArtworkRequest | undefined {
  const { contract, tokenId } = getMarketplaceFallback(href);
  if ((!contract || !tokenId) && !/^(?:web3|w3):/i.test(uri)) return;
  return {
    contract: contract ?? "",
    token: tokenId ?? undefined,
    uri,
    field: "image",
    mime: mime === "image/*" ? undefined : mime,
  };
}

export { shortenContract };
