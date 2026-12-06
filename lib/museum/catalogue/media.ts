import {
  ARWEAVE_GATEWAY_HOSTS,
  IPFS_PATH_GATEWAY_HOSTS,
  IPFS_SUBDOMAIN_GATEWAY_SUFFIXES,
  canonicalizeGatewayHostname,
} from "@/lib/media/decentralized-media";
import { isArweaveGatewayRuntimeHost } from "@/lib/media/arweave-gateways";
import { asRecord, bodyOf, museumExt } from "@/lib/museum/onchain/fields";
import type { OnchainWorkAnimation } from "@/lib/museum/onchain/media";
import type { OnchainMuseumView } from "@/lib/museum/onchain/presentation";
import { workPresentationImage } from "@/lib/museum/onchain/works";
import { entityKind, stringOf, type Rec } from "./recordFields";
import { related } from "./recordViews";
import { pinataIpfsTarget } from "./retainedHtml";
import { ipfsUriHref } from "./sourceFiles";
import type { CatalogueAnimation, CataloguePlayable } from "./types";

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

/** Digital objects that document a record. */
function documentingObjects(view: OnchainMuseumView, record: Rec): Rec[] {
  return related(view, record, "documents", "in").filter(
    (item) => entityKind(item) === "digital_object"
  );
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
  for (const item of documentingObjects(view, record)) {
    const playable = playableFromMedia(mediaProfile(item));
    if (playable !== null) return playable;
  }
  return null;
}

function bareDigest(value: unknown): string | null {
  if (typeof value !== "string") return null;
  return value
    .trim()
    .replace(/^(?:sha256:|0x)/u, "")
    .toLowerCase();
}

/** The SHA-256 values a digital object states for its file: its fixity and its `body.media`. */
function statedDigests(
  item: Rec,
  media: Record<string, unknown>
): Set<string> {
  const digests = new Set<string>();
  const fixity = asRecord(media["fixity"]);
  const fixed =
    fixity?.["algorithm"] === "sha256" ? bareDigest(fixity["digest"]) : null;
  if (fixed !== null) digests.add(fixed);
  const files = bodyOf(item)["media"];
  for (const file of Array.isArray(files) ? files : []) {
    const digest = bareDigest(asRecord(asRecord(file)?.["content"])?.["sha256"]);
    if (digest !== null) digests.add(digest);
  }
  return digests;
}

/**
 * The media profile of the digital object documenting a work that is the
 * animation's own file: the token's source media, a GIF marked to play,
 * stating the SHA-256 the manifest gives.
 */
function animationMedia(
  view: OnchainMuseumView,
  record: Rec,
  animation: OnchainWorkAnimation
): Record<string, unknown> | null {
  for (const item of documentingObjects(view, record)) {
    const media = mediaProfile(item);
    if (
      media !== null &&
      media["media_role"] === "token_linked_source_media" &&
      media["media_type"] === animation.mediaType &&
      flagged(media, "play") &&
      statedDigests(item, media).has(animation.sha256)
    ) {
      return media;
    }
  }
  return null;
}

/** How a visitor uses a work's live view, as its presentation manifest words it. */
export function liveInstructionsOf(
  view: OnchainMuseumView,
  record: Rec
): string | null {
  return workPresentationImage(view, record)?.liveViewInstructions ?? null;
}

/**
 * A work whose still is the first frame of a flashing animation, as its
 * presentation manifest states. The animation plays only when a digital
 * object documenting the work is that same file (the token's GIF, marked to
 * play, with the manifest's SHA-256), the manifest's rules are ones the
 * player follows, and a flash review has confirmed the size limit. Until
 * then the work shows the still, labelled as the animation's first frame.
 */
export function animationOf(
  view: OnchainMuseumView,
  record: Rec
): CatalogueAnimation | null {
  const image = workPresentationImage(view, record);
  const animation = image?.animation ?? null;
  if (image === null || animation === null) return null;
  const { rules } = animation;
  const media =
    rules?.sizeConfirmed === true
      ? animationMedia(view, record, animation)
      : null;
  if (rules === null || media === null) {
    return { frameCount: animation.frameCount, playback: null };
  }
  return {
    frameCount: animation.frameCount,
    playback: {
      file: {
        width: animation.width,
        height: animation.height,
        cid: animation.cid,
        sha256: animation.sha256,
        byteSize: animation.byteSize,
      },
      mediaType: animation.mediaType,
      altText: stringOf(media["accessibility_text"]) ?? image.altText,
      warningText: rules.warningText,
      playName: rules.playName,
      maxCssPx: rules.maxCssWidthPx,
    },
  };
}
