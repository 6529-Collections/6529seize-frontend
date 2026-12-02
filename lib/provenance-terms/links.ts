import { PROVENANCE_TERM_PAGES } from "@/lib/provenance-terms/source";

/** Where a link on a profile page leads on 6529.io. */
type TermLink =
  | { readonly kind: "page"; readonly href: string }
  | { readonly kind: "external"; readonly href: string }
  | { readonly kind: "text" };

const GITHUB_HOSTS = new Set([
  "github.com",
  "www.github.com",
  "raw.githubusercontent.com",
  "gist.github.com",
]);

/**
 * Resolves a link written on the profile page `fromPage`. A link to another page of the folder, or
 * to a heading on this one, stays on `/provenance/terms`. A link to a file outside the folder has no
 * address here, and a link to GitHub is never followed from 6529.io, so both show as text. Any other
 * http(s) link is kept as an external link.
 */
export function resolveTermLink(
  href: string | undefined,
  fromPage: string
): TermLink {
  if (href === undefined || href === "") return { kind: "text" };
  if (href.startsWith("#")) return { kind: "page", href };
  if (/^https?:\/\//iu.test(href)) return resolveWebLink(href);
  if (/^[a-z][a-z0-9+.-]*:/iu.test(href) || href.startsWith("/"))
    return { kind: "text" };
  return resolvePageLink(href, fromPage);
}

/** An http(s) link: kept as an external link, unless it leads to GitHub. */
function resolveWebLink(href: string): TermLink {
  let host: string;
  try {
    host = new URL(href).hostname.toLowerCase();
  } catch {
    return { kind: "text" };
  }
  return GITHUB_HOSTS.has(host) || host.endsWith(".github.com")
    ? { kind: "text" }
    : { kind: "external", href };
}

/** A relative link: a page of the folder on `/provenance/terms`, or text when it leaves the folder. */
function resolvePageLink(href: string, fromPage: string): TermLink {
  const hash = href.indexOf("#");
  const target = hash === -1 ? href : href.slice(0, hash);
  const fragment = hash === -1 ? "" : href.slice(hash);
  const segments = fromPage.split("/").slice(0, -1);
  for (const part of target.split("/")) {
    if (part === "" || part === ".") continue;
    if (part === "..") {
      if (segments.length === 0) return { kind: "text" };
      segments.pop();
    } else segments.push(part);
  }
  const page = segments.join("/");
  return Object.hasOwn(PROVENANCE_TERM_PAGES, page)
    ? { kind: "page", href: `/provenance/terms/${page}${fragment}` }
    : { kind: "text" };
}

/**
 * GitHub's anchor for a heading, so links written for GitHub land here too: lower case, without
 * punctuation, spaces as hyphens, and `-1`, `-2` for a repeated heading.
 */
export function headingSlugger(): (text: string) => string {
  const seen = new Map<string, number>();
  return (text) => {
    const base = text
      .trim()
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s_-]/gu, "")
      .replace(/\s/gu, "-");
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}-${count}`;
  };
}
