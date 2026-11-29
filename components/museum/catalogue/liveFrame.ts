/** Whether the Museum shows a host's generator pages live; the CSP allows Art Blocks frames. */
function isLiveHost(hostname: string): boolean {
  return hostname === "artblocks.io" || hostname.endsWith(".artblocks.io");
}

/** The live generator's address when the Museum can show it in a frame. */
export function liveFrameUrl(url: string | null): string | null {
  if (url === null) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return isLiveHost(parsed.hostname) ? parsed.href : null;
  } catch {
    return null;
  }
}
