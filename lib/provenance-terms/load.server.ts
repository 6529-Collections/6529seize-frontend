import "server-only";
import { createHash } from "node:crypto";
import { DEFAULT_MEDIA_RESOLVER_ENDPOINT } from "@/lib/media/decentralized-media";
import {
  PROVENANCE_TERM_PAGES,
  PROVENANCE_TERMS_SOURCE,
} from "@/lib/provenance-terms/source";

type TermPage =
  | { readonly status: "ready"; readonly markdown: string }
  | { readonly status: "unavailable" }
  | { readonly status: "mismatch" };

/**
 * Reads a profile page from IPFS, through 6529's gateway, and checks its bytes against the SHA-256
 * recorded for it. The folder's CID never changes, so the response can be cached for good.
 */
export async function loadTermPage(page: string): Promise<TermPage> {
  const expected = PROVENANCE_TERM_PAGES[page];
  if (expected === undefined) return { status: "unavailable" };
  const url = `${DEFAULT_MEDIA_RESOLVER_ENDPOINT}/ipfs/${PROVENANCE_TERMS_SOURCE.cid}/${page}`;
  try {
    const response = await fetch(url, { cache: "force-cache" });
    if (!response.ok) return { status: "unavailable" };
    const bytes = new Uint8Array(await response.arrayBuffer());
    const sha256 = createHash("sha256").update(bytes).digest("hex");
    if (sha256 !== expected) return { status: "mismatch" };
    return {
      status: "ready",
      markdown: new TextDecoder("utf-8", { fatal: true }).decode(bytes),
    };
  } catch {
    return { status: "unavailable" };
  }
}
