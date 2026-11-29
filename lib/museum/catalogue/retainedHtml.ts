/*
 * HTML works whose recorded address is a Pinata gateway that no longer
 * serves them. The Museum's records hold every file such a work names by
 * CID, so the page reads the entry document from a working IPFS gateway and
 * points the work's Pinata links, and its relative ones, at that gateway.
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

/** An opening tag, with its attributes. */
const START_TAG = /<[a-z][^>]*>/giu;

/** An attribute that names a file, or carries CSS, with its value. */
const URL_ATTRIBUTE =
  /(\s)(src|href|poster|style)(\s*=\s*)(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/giu;

/** A `<style>` element's body. */
const STYLE_ELEMENT = /(<style(?=[\s>])[^>]*>)([\s\S]*?)(<\/style\s*>)/giu;

/** A CSS `url(...)`, quoted or not. */
const CSS_URL = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]*))\s*\)/giu;

/** A scheme (`https:`, `data:`, `mailto:` ...): the address is not relative. */
const HAS_SCHEME = /^[a-z][a-z0-9+.-]*:/iu;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
};

function decodeEntities(value: string): string {
  return value.replace(
    /&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/giu,
    (entity: string, decimal?: string, hex?: string, name?: string) => {
      if (decimal !== undefined || hex !== undefined) {
        const code = Number.parseInt(decimal ?? hex ?? "", decimal ? 10 : 16);
        return code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : entity;
      }
      return NAMED_ENTITIES[(name ?? "").toLowerCase()] ?? entity;
    }
  );
}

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
 * A relative address resolved against `base`; anything else (a scheme, a
 * protocol-relative `//host`, an in-page `#anchor`, an empty value) is null.
 */
function absolutize(address: string, base: string): string | null {
  const value = address.trim();
  if (
    value === "" ||
    value.startsWith("#") ||
    value.startsWith("//") ||
    HAS_SCHEME.test(value)
  ) {
    return null;
  }
  try {
    return new URL(value, base).href;
  } catch {
    return null;
  }
}

/** Every relative CSS `url(...)` in `css` resolved against `base`. */
function absolutizeCss(css: string, base: string): string {
  return css.replace(
    CSS_URL,
    (
      match: string,
      doubleQuoted?: string,
      singleQuoted?: string,
      bare?: string
    ) => {
      const resolved = absolutize(
        doubleQuoted ?? singleQuoted ?? bare ?? "",
        base
      );
      return resolved === null ? match : `url("${resolved}")`;
    }
  );
}

/** A tag's relative `src`, `href`, `poster` and CSS `url(...)` made absolute. */
function absolutizeTag(tag: string, base: string): string {
  return tag.replace(
    URL_ATTRIBUTE,
    (match: string, ...groups: Array<string | undefined>) => {
      const [space = "", name = "", equals = "", doubleQuoted, singleQuoted, bare] =
        groups;
      const value = decodeEntities(doubleQuoted ?? singleQuoted ?? bare ?? "");
      const resolved =
        name.toLowerCase() === "style"
          ? absolutizeCss(value, base)
          : absolutize(value, base);
      if (resolved === null || resolved === value) return match;
      return `${space}${name}${equals}"${escapeAttribute(resolved)}"`;
    }
  );
}

/**
 * The entry document ready for a sandboxed `srcdoc` frame. Every Pinata
 * gateway prefix is rewritten to `gatewayBase` (a path gateway's
 * `https://host/ipfs/`), and every relative `src`, `href`, `poster` and CSS
 * `url(...)` becomes an absolute address in the work's folder on that
 * gateway. A `srcdoc` frame inherits the page's CSP, whose `base-uri 'self'`
 * refuses a `<base>`, so the addresses are written out in full instead.
 * Other addresses are left as written.
 */
export function retainedHtmlDocument(
  html: string,
  gatewayBase: string,
  target: IpfsTarget
): string {
  const base = baseHref(gatewayBase, target);
  return html
    .replace(
      GATEWAY_PREFIX,
      (prefix: string, _scheme: string, host: string) =>
        isPinataHost(host) ? gatewayBase : prefix
    )
    .replace(START_TAG, (tag: string) => absolutizeTag(tag, base))
    .replace(
      STYLE_ELEMENT,
      (_match: string, open: string, css: string, close: string) =>
        `${open}${absolutizeCss(css, base)}${close}`
    );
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
