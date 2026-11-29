/*
 * HTML works whose recorded address is a Pinata gateway that no longer
 * serves them. The Museum's records hold every file such a work names by
 * CID, so the page reads the entry document from a working IPFS gateway and
 * points the work's Pinata links at that gateway.
 */

/** Where an HTML work lives on IPFS: its CID and the path inside it. */
export interface IpfsTarget {
  readonly cid: string;
  /** The path below the CID, without leading or trailing slashes; "" for none. */
  readonly path: string;
}

/** A CID as it appears in a gateway path: CIDv0 (`Qm…`) or a base32/base36 CIDv1. */
const CID_SEGMENT =
  /^(?:Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]{20,}|k[0-9a-z]{20,})$/u;

/** Pinata's shared gateway and its per-account `*.mypinata.cloud` gateways. */
export function isPinataHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.+$/u, "");
  return host === "gateway.pinata.cloud" || host.endsWith(".mypinata.cloud");
}

/**
 * The CID and path of an https address on a Pinata gateway
 * (`https://x.mypinata.cloud/ipfs/<cid>/book/index.html`), or null.
 */
export function pinataIpfsTarget(url: string): IpfsTarget | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || !isPinataHost(parsed.hostname)) {
      return null;
    }
    const [prefix, cid, ...rest] = parsed.pathname
      .split("/")
      .filter((segment) => segment !== "");
    if (prefix !== "ipfs" || cid === undefined || !CID_SEGMENT.test(cid)) {
      return null;
    }
    const path = rest.map((segment) => decodeURIComponent(segment)).join("/");
    if (path.split("/").some((segment) => segment === "..")) return null;
    return { cid, path };
  } catch {
    return null;
  }
}

/** A gateway prefix inside a document (`https://host/ipfs/`, or `//host/ipfs/`). */
const GATEWAY_PREFIX = /(https:|http:|)\/\/([a-z0-9.-]+)\/ipfs\//giu;

function escapeAttribute(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;");
}

/** The folder an entry document sits in, as a base address ending in "/". */
function baseHref(gatewayBase: string, target: IpfsTarget): string {
  const folders = target.path.split("/").slice(0, -1);
  const parts = [target.cid, ...folders].map((part) =>
    encodeURIComponent(part)
  );
  return `${gatewayBase}${parts.join("/")}/`;
}

/**
 * The entry document ready for a sandboxed `srcdoc` frame: every Pinata
 * gateway prefix rewritten to `gatewayBase` (a path gateway's
 * `https://host/ipfs/`), and a `<base>` first in the head so relative paths
 * resolve against the work's folder on that gateway. Other addresses are
 * left as written.
 */
export function retainedHtmlDocument(
  html: string,
  gatewayBase: string,
  target: IpfsTarget
): string {
  const rewritten = html.replace(
    GATEWAY_PREFIX,
    (prefix: string, _scheme: string, host: string) =>
      isPinataHost(host) ? gatewayBase : prefix
  );
  const base = `<base href="${escapeAttribute(baseHref(gatewayBase, target))}">`;
  const head = /<head(?=[\s>])[^>]*>/iu.exec(rewritten);
  if (head !== null) {
    const at = head.index + head[0].length;
    return `${rewritten.slice(0, at)}${base}${rewritten.slice(at)}`;
  }
  const root = /<html(?=[\s>])[^>]*>/iu.exec(rewritten);
  if (root !== null) {
    const at = root.index + root[0].length;
    return `${rewritten.slice(0, at)}<head>${base}</head>${rewritten.slice(at)}`;
  }
  return `${base}${rewritten}`;
}

/** The entry document's address on a path gateway (`https://host/ipfs/`). */
export function gatewayPageUrl(
  gatewayBase: string,
  target: IpfsTarget
): string {
  const parts = [
    target.cid,
    ...target.path.split("/").filter((part) => part !== ""),
  ];
  return `${gatewayBase}${parts.map((part) => encodeURIComponent(part)).join("/")}`;
}
