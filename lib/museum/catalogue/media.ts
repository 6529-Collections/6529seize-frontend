import {
  ARWEAVE_GATEWAY_HOSTS,
  IPFS_PATH_GATEWAY_HOSTS,
  IPFS_SUBDOMAIN_GATEWAY_SUFFIXES,
  canonicalizeGatewayHostname,
} from "@/lib/media/decentralized-media";
import { isArweaveGatewayRuntimeHost } from "@/lib/media/arweave-gateways";
import { asRecord, museumExt } from "@/lib/museum/onchain/fields";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { entityKind, stringOf, type Rec } from "./recordFields";
import { related } from "./recordViews";
import { pinataIpfsTarget } from "./retainedHtml";
import { ipfsUriHref } from "./sourceFiles";
import type { CataloguePlayable } from "./types";

/*
 * Media the Museum plays or frames on a work page: Art Blocks generator
 * pages, and files on the Arweave and IPFS gateways the site's CSP allows
 * in `media-src` and `frame-src` (config/securityHeaders.ts); token videos
 * given as `ipfs://` play from the Museum's own media resolver.
 */

const ARWEAVE_HOSTS = new Set<string>(ARWEAVE_GATEWAY_HOSTS);
const IPFS_HOSTS = new Set<string>(IPFS_PATH_GATEWAY_HOSTS);

/** Art Blocks or one of its subdomains, such as its generator. */
export function isArtBlocksHost(hostname: string): boolean {
  return hostname === "artblocks.io" || hostname.endsWith(".artblocks.io");
}

function isGatewayHost(hostname: string): boolean {
  return (
    ARWEAVE_HOSTS.has(hostname) ||
    isArweaveGatewayRuntimeHost(hostname) ||
    IPFS_HOSTS.has(hostname) ||
    IPFS_SUBDOMAIN_GATEWAY_SUFFIXES.some((suffix) => hostname.endsWith(suffix))
  );
}

/** Whether the Museum may play or frame media from a host. */
export function isMuseumMediaHost(hostname: string): boolean {
  const host = canonicalizeGatewayHostname(hostname);
  return isArtBlocksHost(host) || isGatewayHost(host);
}

/** An https address on a host the Museum plays or frames, normalized; else null. */
export function museumMediaUrl(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const parsed = new URL(url.trim());
    if (parsed.protocol !== "https:") return null;
    if (parsed.username !== "" || parsed.password !== "") return null;
    return isMuseumMediaHost(parsed.hostname) ? parsed.href : null;
  } catch {
    return null;
  }
}

/**
 * An HTML work on a Pinata gateway: kept, because the page reads it from a
 * working IPFS gateway instead (./retainedHtml).
 */
function pinataUrl(uri: unknown): string | null {
  if (typeof uri !== "string") return null;
  return pinataIpfsTarget(uri.trim()) === null
    ? null
    : new URL(uri.trim()).href;
}

/** The profile's `ext.<ns>.profile.media` block of a digital object. */
function mediaProfile(record: Rec): Record<string, unknown> | null {
  return asRecord(asRecord(museumExt(record)?.["profile"])?.["media"]);
}

function flagged(media: Record<string, unknown>, flag: string): boolean {
  const affordances = media["allowed_ui_affordances"];
  return (
    media[flag] === true ||
    (Array.isArray(affordances) && affordances.includes(flag))
  );
}

/** The token's own source media: a video or an HTML work the visitor plays. */
function isTokenSource(media: Record<string, unknown>): boolean {
  return (
    media["media_role"] === "token_linked_source_media" ||
    flagged(media, "play") ||
    flagged(media, "open_token_source")
  );
}

function playableKind(
  mediaType: string | null
): CataloguePlayable["kind"] | null {
  if (mediaType === null) return null;
  const type = mediaType.toLowerCase().split(";")[0]?.trim() ?? "";
  if (type.startsWith("video/")) return "video";
  return type === "text/html" ? "html" : null;
}

/** A playable media record, read from a digital object's media profile. */
export function playableFromMedia(
  media: Record<string, unknown> | null
): CataloguePlayable | null {
  if (media === null || !isTokenSource(media)) return null;
  const mediaType = stringOf(media["media_type"]);
  const kind = playableKind(mediaType);
  if (kind === null) return null;
  const uris = [
    asRecord(media["source_locator"])?.["uri"],
    asRecord(media["token_source_locator"])?.["uri"],
  ];
  for (const uri of uris) {
    // Release 3 records give token videos as `ipfs://<CID>/<path>`: they
    // play from the site's own media resolver (a validated CID only), which
    // the CSP allows in media-src. HTML is never framed from there.
    const viaGateway =
      kind === "video" && typeof uri === "string" ? ipfsUriHref(uri) : null;
    const src =
      museumMediaUrl(uri) ??
      viaGateway ??
      (kind === "html" ? pinataUrl(uri) : null);
    if (src !== null) return { kind, src, mediaType };
  }
  return null;
}

/**
 * A work's playable media: the first digital object documenting it whose
 * media profile marks it as the token's source media (a video, or an HTML
 * work such as a book) at an https address the Museum can play.
 */
export function playableOf(
  view: OnchainMuseumView,
  record: Rec
): CataloguePlayable | null {
  const documenting = related(view, record, "documents", "in").filter(
    (item) => entityKind(item) === "digital_object"
  );
  for (const item of documenting) {
    const playable = playableFromMedia(mediaProfile(item));
    if (playable !== null) return playable;
  }
  return null;
}
