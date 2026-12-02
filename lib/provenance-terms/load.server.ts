import "server-only";
import { createHash } from "node:crypto";
import { DEFAULT_MEDIA_RESOLVER_ENDPOINT } from "@/lib/media/decentralized-media";
import {
  PROVENANCE_TERM_PAGES,
  PROVENANCE_TERMS_SOURCE,
} from "@/lib/provenance-terms/source";

const TERM_PAGE_REVALIDATE_SECONDS = 3600;
const TERM_PAGE_TIMEOUT_MS = 10_000;

type TermPage =
  | { readonly status: "ready"; readonly markdown: string }
  | { readonly status: "unavailable" }
  | { readonly status: "mismatch" };

/**
 * Reads a profile page from IPFS, through 6529's gateway, and checks its bytes against the SHA-256
 * recorded for it. The folder's CID never changes, but the fetch cache stores a 200 response before
 * the hash check, so it is kept for an hour only: a wrong copy from the gateway is replaced, not
 * kept. A gateway that has not answered in 10 seconds counts as unavailable.
 */
export async function loadTermPage(page: string): Promise<TermPage> {
  const expected = PROVENANCE_TERM_PAGES[page];
  if (expected === undefined) return { status: "unavailable" };
  const url = `${DEFAULT_MEDIA_RESOLVER_ENDPOINT}/ipfs/${PROVENANCE_TERMS_SOURCE.cid}/${page}`;
  try {
    const response = await fetch(url, {
      next: { revalidate: TERM_PAGE_REVALIDATE_SECONDS },
      signal: AbortSignal.timeout(TERM_PAGE_TIMEOUT_MS),
    });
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
