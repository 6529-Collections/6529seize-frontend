export interface VotePageCursor {
  readonly position: number;
  readonly source?: string;
}

export class VotePageChanged extends Error {}
export class InvalidVotePage extends Error {}

const stampPattern = /^0x[0-9a-f]{64}:(0|[1-9][0-9]{0,15}):0x[0-9a-f]{64}$/;

export function votePageSource(mode: string | null, stamp: string | null) {
  if (mode === "completed" && stamp) {
    const match = stampPattern.exec(stamp);
    if (match && Number.isSafeInteger(Number(match[1]))) return stamp;
  }
  if (stamp === null && (mode === "finalized" || mode === null))
    return mode ?? "legacy";
  throw new InvalidVotePage("Unknown vote page source");
}

// A cursor is meaningful only on the same projection. Throw before appending
// so React Query retains the last coherent pages and refetch starts at page one.
export async function readVotePage<T>(
  cursor: VotePageCursor,
  request: (
    capture: (mode: string | null, stamp?: string | null) => void
  ) => Promise<T>
) {
  let mode: string | null = null;
  let stamp: string | null = null;
  const body = await request((display, value) => {
    mode = display;
    stamp = value ?? null;
  });
  const source = votePageSource(mode, stamp);
  if (cursor.source !== undefined && cursor.source !== source)
    throw new VotePageChanged("Vote list changed between pages");
  return { source, body };
}

export function votePageRetry(
  policy: (count: number, error: Error) => boolean
) {
  return (count: number, error: Error) =>
    !(error instanceof VotePageChanged || error instanceof InvalidVotePage) &&
    policy(count, error);
}
