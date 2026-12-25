/**
 * What /ai/models/pinned may link: GitHub, Hugging Face, the Kubo install
 * docs and the three hosts its registry's license URLs use today. Fixed
 * here, not read from the data: a new host in a later snapshot must fail
 * until someone checks it and adds it.
 */
export const AI_PINNED_LINK_HOSTS: ReadonlySet<string> = new Set([
  "github.com",
  "huggingface.co",
  "docs.ipfs.tech",
  "www.apache.org",
  "ai.google.dev",
  "www.nvidia.com",
]);

const PAGE = "https://6529.io/ai/models/pinned";

/** Whether a URL reads IPFS content: by scheme, path or gateway host. */
export function isIpfsUrl(href: string): boolean {
  const url = new URL(href, PAGE);
  return (
    url.protocol === "ipfs:" ||
    url.protocol === "ipns:" ||
    /^\/ip[fn]s\//i.test(url.pathname) ||
    /^(baf|qm)[a-z0-9]+\.ip[fn]s\./i.test(url.hostname) ||
    /(^|\.)dweb\.link$/i.test(url.hostname) ||
    /(^|\.)gateway\./i.test(url.hostname)
  );
}

/** Every URL in an href, src, srcset or action attribute of some HTML. */
export function urlsIn(html: string): string[] {
  const urls: string[] = [];
  for (const [, name, value] of html.matchAll(
    /\s(href|src|srcset|action)="([^"]*)"/gi
  )) {
    const text = value!.replaceAll("&amp;", "&");
    if (name!.toLowerCase() === "srcset") {
      urls.push(...text.split(",").map((part) => part.trim().split(/\s+/)[0]!));
    } else {
      urls.push(text);
    }
  }
  return urls.filter((url) => url !== "" && !url.startsWith("#"));
}

/**
 * The URLs in some HTML that the page may not have: an IPFS link of any
 * form, or one that leaves the site for a host not in the list. Paths on
 * the site itself (its own pages, scripts and the files route) pass.
 */
export function aiPinnedLinksOutside(html: string): string[] {
  return urlsIn(html).filter((href) => {
    if (isIpfsUrl(href)) {
      return true;
    }
    const url = new URL(href, PAGE);
    if (url.protocol === "mailto:") {
      return true;
    }
    return url.host !== "6529.io" && !AI_PINNED_LINK_HOSTS.has(url.host);
  });
}
