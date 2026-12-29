import type { ArtworkRequest } from "@/lib/media/ethereum-artwork";
import { browserMedia } from "./browser-media";

type Candidate = {
  readonly contract: string;
  readonly id: number | string;
  readonly uri?: string | undefined;
  readonly token_uri?: string | undefined;
  readonly image?: string | null | undefined;
  readonly animation?: string | null | undefined;
  readonly metadata?: unknown;
};
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}
function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
export function contractReference(value: unknown) {
  return /^(?:(?:web3|w3|onchain):|data:(?:text\/html|application\/(?:[\w.-]+\+)?json|model\/gltf-binary|audio\/))/i.test(
    text(value)
  );
}

export function artworkRequest(
  nft: Candidate,
  animation: boolean
): ArtworkRequest | undefined {
  const meta = record(nft.metadata);
  const field = animation
    ? text(meta["animation"])
      ? "animation"
      : "animation_url"
    : "image";
  const indexed = animation ? nft.animation : nft.image;
  const value = text(meta[field]) || text(indexed);
  // Keep indexed posters and transcoded videos as the fast path.
  if (
    browserMedia(indexed) &&
    !contractReference(indexed) &&
    !/^data:text\/html/i.test(value)
  )
    return;
  const token = String(nft.id);
  const contract = nft.contract;
  if (contractReference(value)) {
    const details = record(
      meta[animation ? "animation_details" : "image_details"]
    );
    return {
      contract,
      token,
      field,
      uri: value,
      mime: text(details["mime_type"]) || undefined,
      reader: text(meta["metadata_contract"]) || undefined,
      length:
        typeof details["bytes"] === "number" ? details["bytes"] : undefined,
      digest: text(details["sha256"]) || undefined,
    };
  }
  const uri = text(nft.uri ?? nft.token_uri);
  if (
    !value &&
    contractReference(uri) &&
    (!animation || (!meta["image"] && !browserMedia(nft.image)))
  )
    return { contract, token, field, uri, document: true };
  return;
}

export function marketplaceRequest(
  href: string,
  uri: string,
  mime: string
): ArtworkRequest | undefined {
  const token =
    /^https:\/\/(?:www\.)?opensea\.io\/(?:assets|item)\/(?:ethereum|eth)\/(0x[0-9a-f]{40})\/(\d{1,78})(?:[/?#]|$)/i.exec(
      href
    );
  if (!token && !/^(?:web3|w3):/i.test(uri)) return;
  return {
    contract: token?.[1] ?? "",
    token: token?.[2],
    uri,
    field: "image",
    mime: mime === "image/*" ? undefined : mime,
  };
}
