import type { ArtworkRequest } from "@/lib/media/ethereum-artwork";
import { browserMedia } from "./browser-media";

type Candidate = {
  readonly contract: string;
  readonly id: number | string;
  readonly s3_image_thumbnail?: string | null | undefined;
  readonly s3_image_scaled?: string | null | undefined;
  readonly s3_image_original?: string | null | undefined;
  readonly scaled?: string | null | undefined;
  readonly thumbnail?: string | null | undefined;
  readonly uri?: string | undefined;
  readonly token_uri?: string | undefined;
  readonly image?: string | null | undefined;
  readonly animation?: string | null | undefined;
  readonly metadata?: unknown;
};
function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}
function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
export function contractReference(value: unknown) {
  const source = text(value);
  return (
    /^(?:web3|w3|onchain):/i.test(source) ||
    /^data:(?:text\/html|application\/json|model\/gltf-binary|audio\/)/i.test(
      source
    ) ||
    /^data:application\/[\w.-]+\+json/i.test(source)
  );
}

export function artworkRequest(
  nft: Candidate,
  animation: boolean,
  original = false
): ArtworkRequest | undefined {
  if (
    !animation &&
    !original &&
    [
      nft.scaled,
      nft.thumbnail,
      nft.s3_image_scaled,
      nft.s3_image_thumbnail,
      nft.s3_image_original,
    ].some(browserMedia)
  )
    return;
  const meta = record(nft.metadata);
  const animationField = text(meta["animation"])
    ? "animation"
    : "animation_url";
  const field = animation ? animationField : "image";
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
  if (value) return undefined;
  return documentRequest(nft, field, meta);
}

function documentRequest(
  nft: Candidate,
  field: ArtworkRequest["field"],
  meta: Record<string, unknown>
): ArtworkRequest | undefined {
  const contract = nft.contract;
  const token = String(nft.id);
  const animation = field !== "image";
  const uri = text(nft.uri ?? nft.token_uri);
  if (
    contractReference(uri) &&
    (!animation || (!text(meta["image"]) && !browserMedia(nft.image)))
  )
    return { contract, token, field, uri, document: true };
  if (
    !animation &&
    !uri &&
    !text(meta["image"]) &&
    /^0x[0-9a-f]{40}$/i.test(contract) &&
    !nft.scaled &&
    !nft.thumbnail
  )
    return { contract, token, field, uri: "", document: true };
  return undefined;
}
