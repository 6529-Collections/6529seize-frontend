import type { ApiE2eeDevice } from "../api-types";
import type { StoredNotice, StoredNoticeDevice } from "../records";
import type { EngineContext } from "./context";
import {
  deriveCommitNotices,
  noticeDeviceKeys,
  type CommitChange,
} from "./notices";

/** Server and engine keep device names to 48 characters. */
const MAX_LABEL_LENGTH = 48;
const MAX_PLATFORM_LENGTH = 16;
/** A directory lookup slower than this names its device as unknown. */
export const NOTICE_LOOKUP_TIMEOUT_MS = 3_000;

/**
 * A string field of a server record, cut to `max` characters (code points,
 * so a cut never splits an emoji); "" when the server sent none.
 */
const serverString = (value: unknown, max: number): string =>
  typeof value === "string" ? Array.from(value).slice(0, max).join("") : "";

type NoticeLookupContext = Pick<EngineContext, "directory" | "scheduler">;

/** The directory record, or null on an error or after the deadline. */
function lookupWithDeadline(
  ctx: NoticeLookupContext,
  deviceKey: string
): Promise<ApiE2eeDevice | null> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (record: ApiE2eeDevice | null) => {
      if (settled) {
        return;
      }
      settled = true;
      ctx.scheduler.clearTimeout(timer);
      resolve(record);
    };
    const timer = ctx.scheduler.setTimeout(
      () => finish(null),
      NOTICE_LOOKUP_TIMEOUT_MS
    );
    ctx.directory
      .getDevice(deviceKey)
      .then(finish)
      .catch(() => finish(null));
  });
}

/**
 * The directory's name and platform for each device a device notice names
 * (D258). Cached records answer at once; the others are looked up in
 * parallel, each for at most NOTICE_LOOKUP_TIMEOUT_MS. A device the server
 * cannot describe in time is left out and named as unknown: a notice never
 * fails a commit, and holds it up by the deadline at most.
 */
export async function noticeDeviceInfo(
  ctx: NoticeLookupContext,
  deviceKeys: readonly string[]
): Promise<Map<string, StoredNoticeDevice>> {
  const keys = [...new Set(deviceKeys)];
  const records = await Promise.all(
    keys.map((key) => {
      const cached = ctx.directory.cached(key);
      return cached ? Promise.resolve(cached) : lookupWithDeadline(ctx, key);
    })
  );
  const out = new Map<string, StoredNoticeDevice>();
  keys.forEach((key, index) => {
    const record = records[index];
    if (record) {
      out.set(key, {
        label: serverString(record.label, MAX_LABEL_LENGTH),
        platform: serverString(record.platform, MAX_PLATFORM_LENGTH),
      });
    }
  });
  return out;
}

/**
 * Contract 8.6 notices for a merged commit, with each device notice naming
 * its devices from the directory. Only the devices a notice names are
 * looked up.
 */
export async function deriveNamedCommitNotices(
  ctx: NoticeLookupContext,
  change: Omit<CommitChange, "deviceInfo">
): Promise<StoredNotice[]> {
  return deriveCommitNotices({
    ...change,
    deviceInfo: await noticeDeviceInfo(ctx, noticeDeviceKeys(change)),
  });
}
