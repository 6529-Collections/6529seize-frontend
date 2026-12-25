import {
  SQUIGGLE_VIEWER,
  squiggleViewerFile,
} from "@/lib/museum/squiggle/viewer";

/*
 * The project 0 script as the Art Blocks contract stores it, read in the
 * browser from the Museum's viewer folder on IPFS and shown only when its
 * SHA-256 matches the one the Museum recorded.
 */

/** 6529's resolver first, then a public gateway. */
const GATEWAYS = ["https://media.6529.io", "https://ipfs.io"] as const;

const TIMEOUT_MS = 15_000;

function hex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

/** The script's lines, or null when no copy could be read and checked. */
export async function readScriptLines(
  signal: AbortSignal
): Promise<string[] | null> {
  for (const gateway of GATEWAYS) {
    if (signal.aborted) return null;
    const request = new AbortController();
    const stop = () => request.abort();
    signal.addEventListener("abort", stop);
    const timer = setTimeout(stop, TIMEOUT_MS);
    try {
      const response = await fetch(squiggleViewerFile("squiggle.js", gateway), {
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: request.signal,
      });
      if (!response.ok) continue;
      const bytes = await response.arrayBuffer();
      const digest = hex(await crypto.subtle.digest("SHA-256", bytes));
      if (digest !== SQUIGGLE_VIEWER.scriptSha256) continue;
      return new TextDecoder("utf-8", { fatal: true })
        .decode(bytes)
        .split("\n");
    } catch {
      // The next gateway is asked.
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", stop);
    }
  }
  return null;
}
