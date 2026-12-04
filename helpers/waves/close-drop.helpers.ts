import { replaceWaveHistoryEntry } from "./wave-tab-shell";

/** Close client-owned drop detail without waiting for a server route transition. */
export function closeDropInCurrentUrl() {
  const url = new URL(globalThis.location.href);
  url.searchParams.delete("drop");
  replaceWaveHistoryEntry(url);
}
