import { historyKey, validActivityTime } from "../history-order";
import { isPollEvent, type Payload } from "../payload";
import type {
  StoredGroup,
  StoredMessage,
  StoredNotice,
  StoredOutboxItem,
} from "../records";
import type { EngineContext } from "./context";

export function advanceActivity(record: StoredGroup, at: number): void {
  record.lastActivityAt = Math.max(
    validActivityTime(record.lastActivityAt),
    validActivityTime(record.pendingBackupActivityAt),
    validActivityTime(at)
  );
  delete record.pendingBackupActivityAt;
}

/** Replacing device state on a rejoin must preserve an unfinished history scan. */
export function inheritActivity(
  record: StoredGroup,
  existing: StoredGroup
): void {
  if (existing.lastActivityAt === undefined) delete record.lastActivityAt;
  else record.lastActivityAt = existing.lastActivityAt;
  if (existing.pendingBackupActivityAt !== undefined) {
    record.pendingBackupActivityAt = existing.pendingBackupActivityAt;
  }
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
  const saved = validActivityTime(
    record.lastActivityAt ?? record.pendingBackupActivityAt
  );
  if (
    !last ||
    last.imported ||
    last.undecryptable ||
    last.unsent ||
    !last.sigOk
  )
    return saved;
  return Math.max(
    saved,
    validActivityTime(last.pending ? last.ts : last.serverTs)
  );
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
  return validActivityTime(
    imported ? Math.min(imported.at, serverTs) : serverTs
  );
}

export function restoredActivity(
  saved: number | undefined,
  messages: readonly Omit<StoredMessage, "pending">[],
  profileId: string
): number {
  // A later segment from an older client can add dated history without
  // contributing a new saved activity time.
  let at = validActivityTime(saved);
  for (const message of messages) {
    at = Math.max(at, historicalTime(message, profileId));
  }
  return at;
}

/** A backup can predate an unread local page. Keep both sources available
 * across a failed read, even when the backup's date came from a reaction. */
export async function mergeBackupActivity(
  ctx: EngineContext,
  record: StoredGroup,
  at: number
): Promise<void> {
  if (record.lastActivityAt !== undefined) {
    advanceActivity(record, at);
    return;
  }
  record.pendingBackupActivityAt = Math.max(
    validActivityTime(record.pendingBackupActivityAt),
    validActivityTime(at)
  );
  await recoverActivity(ctx, record);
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
    at = Math.max(at, validActivityTime(record.createdAt));
  }
  if (latest && !tail?.imported) {
    advanceActivity(record, at);
    return;
  }
  const stop = baseline && last && !last.imported ? last.seq : 0;
  try {
    advanceActivity(record, await precedingActivity(ctx, record, stop, at));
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
