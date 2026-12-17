import type { ApiWavePendingEntry as PendingEntry } from "@/generated/models/ApiWavePendingEntry";
import type { ApiWavePendingEntries as PendingSnapshot } from "@/generated/models/ApiWavePendingEntries";
const isId = (value: unknown): value is string =>
  typeof value === "string" && /^0x[0-9a-f]{64}$/i.test(value);

function hasEntryId(row: unknown): boolean {
  return (
    typeof row === "object" &&
    row !== null &&
    "chain_id" in row &&
    isId(row.chain_id)
  );
}

export type ListedEntry = {
  readonly id: string;
  readonly chain_id?: string | null | undefined;
};

/** A complete replacement, including an empty one, never a merge with a
 * previous block. Distinct entries with identical titles are still distinct. */
export function pendingEntries(
  snapshot: PendingSnapshot | null | undefined,
  waveId: string,
  competitionId?: string,
  listed: readonly ListedEntry[] = []
): PendingEntry[] {
  if (
    snapshot?.wave_id !== waveId ||
    !Number.isSafeInteger(snapshot.height) ||
    snapshot.height < 0 ||
    !isId(snapshot.root) ||
    !Array.isArray(snapshot.data)
  )
    return [];
  const seen = new Set<string>();
  for (const item of listed) {
    seen.add(item.id.toLowerCase());
    if (item.chain_id) seen.add(item.chain_id.toLowerCase());
  }
  return snapshot.data.filter((row) => {
    if (
      !hasEntryId(row) ||
      !row.competition_id ||
      (competitionId !== undefined && competitionId !== row.competition_id)
    )
      return false;
    const id = row.chain_id.toLowerCase();
    if (
      seen.has(id) ||
      !Number.isSafeInteger(row.created_at) ||
      row.created_at <= 0 ||
      row.created_at > 8640000000000000
    )
      return false;
    if (
      [row.title, row.text, row.author_handle, row.image_url].some(
        (value) => value !== null && typeof value !== "string"
      )
    )
      return false;
    seen.add(id);
    return true;
  });
}
