import { DEFAULT_MEDIA_RESOLVER_ENDPOINT } from "@/lib/media/decentralized-media";
import { parseCidV1 } from "@/lib/provenance-core/cid";

/*
 * The Museum's source files link to their IPFS copies, never to the
 * repository they came from: a repository path resolves to the CID the
 * release's verified file index gives it, on 6529's IPFS gateway (the one
 * the loader reads records through). A path the index does not list has no
 * link.
 */

/** Any address in the Museum's repository on GitHub. */
const MUSEUM_REPOSITORY =
  /^https?:\/\/(?:www\.)?github\.com\/6529-Collections\/6529networkmuseum(?:[/?#]|$)/iu;
/** A file or folder address in it: `…/blob/<ref>/<path>` or `…/tree/<ref>/<path>`. */
const MUSEUM_REPOSITORY_FILE =
  /^https?:\/\/(?:www\.)?github\.com\/6529-Collections\/6529networkmuseum\/(?:blob|tree|raw)\/[^/?#]+\/([^?#]+)/iu;
/** CID text an `ipfs://` address may carry: base32 CIDv1 or base58 CIDv0. */
const CID_TEXT = /^(?:b[a-z2-7]{20,}|Qm[1-9A-HJ-NP-Za-km-z]{44})$/u;
/** Files whose fragment still means something on the gateway. */
const FRAGMENT_FILE = /\.(?:pdf|html?)$/iu;

function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** Path segments for a gateway address, or null for `.`, `..` or empty ones. */
function encodedSegments(path: string): string | null {
  const segments = path.split("/");
  if (
    segments.some(
      (segment) =>
        segment === "" ||
        segment === "." ||
        segment === ".." ||
        segment.includes("\\")
    )
  ) {
    return null;
  }
  return segments.map(encodeURIComponent).join("/");
}

/** Whether a URL is any address in the Museum's repository on GitHub. */
export function isMuseumRepositoryUrl(url: string): boolean {
  return MUSEUM_REPOSITORY.test(url.trim());
}

/** The repository path a GitHub file or folder address names, or null. */
export function repositoryPathOfUrl(url: string): string | null {
  const match = MUSEUM_REPOSITORY_FILE.exec(url.trim());
  const path = match?.[1] === undefined ? null : safeDecode(match[1]);
  const trimmed = path?.replace(/\/+$/u, "") ?? "";
  return trimmed === "" ? null : trimmed;
}

/** A CID, and a path inside it, on 6529's IPFS gateway. */
export function ipfsGatewayHref(cid: string, path = ""): string {
  const base = `${DEFAULT_MEDIA_RESOLVER_ENDPOINT}/ipfs/${encodeURIComponent(cid)}`;
  return path === "" ? base : `${base}/${path}`;
}

/** Whether text is a CID the registry would hold: base32 CIDv1 or a CIDv0. */
function isValidCid(text: string): boolean {
  if (!CID_TEXT.test(text)) return false;
  try {
    parseCidV1(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * An `ipfs://<CID>[/<path>]` address (a file, or a folder whose listing the
 * gateway shows) as its gateway address; null when the CID does not parse.
 */
export function ipfsUriHref(value: string): string | null {
  const text = value.trim();
  if (text.slice(0, 7).toLowerCase() !== "ipfs://") return null;
  const address = text.slice(7).split(/[?#]/u, 1)[0] ?? "";
  const slash = address.indexOf("/");
  const cid = slash === -1 ? address : address.slice(0, slash);
  const rawPath = slash === -1 ? "" : address.slice(slash);
  if (!isValidCid(cid)) return null;
  const decoded = safeDecode(rawPath.replace(/^\/+|\/+$/gu, ""));
  if (decoded === null) return null;
  if (decoded === "") return ipfsGatewayHref(cid);
  const path = encodedSegments(decoded);
  return path === null ? null : ipfsGatewayHref(cid, path);
}

/**
 * A link a record field gives (`ref`, `uri`): an https address, or an
 * `ipfs://` one on the gateway. Null for anything else, and for any
 * address in the Museum's repository on GitHub.
 */
export function recordLinkHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (text.toLowerCase().startsWith("ipfs://")) return ipfsUriHref(text);
  if (!text.startsWith("https://") || isMuseumRepositoryUrl(text)) return null;
  try {
    return new URL(text).href;
  } catch {
    return null;
  }
}

/** Resolves a repository path or GitHub address to its IPFS copy, or null. */
type SourceFileResolver = (target: string) => string | null;

/**
 * The IPFS copy of a source file the texts cite: a repository path
 * (`records/…/report.pdf#page=2`) or a GitHub file address in the Museum's
 * repository, looked up in the release's file index (path to CID). The
 * fragment stays only for files where it means something (PDF, HTML).
 */
export function sourceFileResolver(
  fileCids: Readonly<Record<string, string>>
): SourceFileResolver {
  return (target: string) => {
    const fragment = /#.*$/u.exec(target)?.[0] ?? "";
    const path = isMuseumRepositoryUrl(target)
      ? repositoryPathOfUrl(target)
      : safeDecode(target.replace(/[?#].*$/u, "").replace(/^\.?\/+/u, ""));
    if (path === null || !Object.hasOwn(fileCids, path)) return null;
    const cid = fileCids[path] ?? "";
    if (!isValidCid(cid)) return null;
    const keep = FRAGMENT_FILE.test(path) && fragment.length > 1;
    return `${ipfsGatewayHref(cid)}${keep ? fragment : ""}`;
  };
}
