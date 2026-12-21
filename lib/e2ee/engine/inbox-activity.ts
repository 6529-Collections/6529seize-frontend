import { historyKey } from "../history-order";
import { isPollEvent, type Payload } from "../payload";
import type {
  StoredGroup,
  StoredMessage,
  StoredNotice,
  StoredOutboxItem,
} from "../records";
import type { EngineContext } from "./context";

/** Zero keeps undated chats accessible without displaying January 1970. */
function validTime(at: number): number {
  return Number.isSafeInteger(at) && at > 0 && at <= 8_640_000_000_000_000
    ? at
    : 0;
}

export function advanceActivity(record: StoredGroup, at: number): void {
  record.lastActivityAt = Math.max(record.lastActivityAt ?? 0, validTime(at));
}

export function payloadActivity(
  record: StoredGroup,
  payload: Payload,
  serverTs: number
): void {
  const at =
    payload.t === "msg" && payload.imp
      ? Math.min(payload.imp.at, serverTs)
      : serverTs;
  advanceActivity(record, at);
}

/** Both the HTTP response and a recovered log entry can confirm a send. */
export function confirmOutboxActivity(
  record: StoredGroup,
  entry: StoredOutboxItem,
  serverTs: number
): void {
  // Older queued edits, deletions and reactions didn't store whether
  // they changed the target. Count their confirmed send. Polls must
  // wait for ordered application and new explicit no-ops stay ignored.
  if (!isPollEvent(entry.payload) && entry.changedTarget !== false) {
    payloadActivity(record, entry.payload, serverTs);
  }
}

/** The last device expiring can look like an admin removing its owner. */
export function countsAsActivity(
  notice: StoredNotice,
  removeMember = false
): boolean {
  switch (notice.type) {
    case "created":
    case "joined":
    case "left":
    case "renamed":
    case "admins_changed":
      return true;
    case "removed":
      return removeMember;
    case "device_added":
    case "device_removed":
    case "safety_code_changed":
      return false;
  }
}

/** The preview can have a temporary local echo while the durable date stays put. */
export function inboxTime(
  record: StoredGroup,
  last: StoredMessage | null
): number {
  const saved = record.lastActivityAt ?? 0;
  if (
    !last ||
    last.imported ||
    last.undecryptable ||
    last.unsent ||
    !last.sigOk
  )
    return saved;
  return Math.max(saved, validTime(last.pending ? last.ts : last.serverTs));
}

/** Old records have no reason for a removal or for a Welcome on this device. */
function historicalTime(
  message: Omit<StoredMessage, "pending"> & { pending?: boolean },
  profileId: string
): number {
  if (
    message.pending ||
    message.unsent ||
    message.undecryptable ||
    !message.sigOk
  )
    return 0;
  const { notice, serverTs, imported } = message;
  if (message.kind === "notice") {
    if (!notice || !countsAsActivity(notice)) return 0;
    if (notice.type === "joined" && notice.targetProfileIds.includes(profileId))
      return 0;
  }
  return validTime(imported ? Math.min(imported.at, serverTs) : serverTs);
}

export function restoredActivity(
  saved: number | undefined,
  messages: readonly Omit<StoredMessage, "pending">[],
  profileId: string
): number {
  // A later segment from an older client can add dated history without
  // contributing a new saved activity time.
  let at = validTime(saved ?? 0);
  for (const message of messages) {
    at = Math.max(at, historicalTime(message, profileId));
  }
  return at;
}

/** Most pre-update groups need only their summary. Look behind trailing
 * maintenance notices in small pages when they could hide a newer action.
 * The next group checkpoint saves the result. */
export async function recoverActivity(
  ctx: EngineContext,
  record: StoredGroup
): Promise<void> {
  if (record.lastActivityAt !== undefined || record.metadata.kind === "self")
    return;
  const { last, tail } = record.history ?? {};
  const baseline = last ? historicalTime(last, ctx.profileId) : 0;
  const latest = tail ? historicalTime(tail, ctx.profileId) : 0;
  let at = Math.max(baseline, latest);
  if (record.epoch === 0 && record.metadata.created_by === ctx.profileId) {
    at = Math.max(at, validTime(record.createdAt));
  }
  if (latest && !tail?.imported) {
    record.lastActivityAt = at;
    return;
  }
  const stop = baseline && last && !last.imported ? last.seq : 0;
  try {
    record.lastActivityAt = await precedingActivity(ctx, record, stop, at);
  } catch {
    // Keep the summary usable and the field absent so the next load retries.
  }
}

async function precedingActivity(
  ctx: EngineContext,
  record: StoredGroup,
  stop: number,
  baseline: number
): Promise<number> {
  const tail = record.history?.tail;
  let before = tail ? historyKey(tail) : undefined;
  let at = baseline;
  let remaining = record.history?.count ?? 0;
  // Several notices can share one sequence, including the one just after stop.
  while (remaining > 0 && (!before || before[1] > stop)) {
    const page = await ctx.storage.pageMessages(ctx.profileId, record.g, {
      ...(before ? { before } : {}),
      limit: 32,
    });
    if (!page.length) break;
    before = historyKey(page[0]!);
    for (let index = page.length - 1; index >= 0; index--) {
      const row = page[index]!;
      const time = historicalTime(row, ctx.profileId);
      at = Math.max(at, time);
      if ((!row.pending && row.seq <= stop) || (time > 0 && !row.imported))
        return at;
    }
    remaining -= page.length;
  }
  return at;
}
