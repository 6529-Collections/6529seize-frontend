import type { ApiE2eeDevice } from "../api-types";
import { boundDeviceLabel, isDevicePlatform } from "../device-label";
import type { StoredNotice, StoredNoticeDevice } from "../records";
import type { EngineContext } from "./context";
import {
  deriveCommitNotices,
  noticeDeviceKeys,
  type CommitChange,
} from "./notices";

/** A directory lookup slower than this names its device as unknown. */
export const NOTICE_LOOKUP_TIMEOUT_MS = 3_000;

/**
 * The record's device name with combining marks limited and cut to 48
 * visible characters; "" when the server sent none.
 */
const storedLabel = (value: unknown): string =>
  typeof value === "string" ? boundDeviceLabel(value) : "";

/** The record's device key, lowercase; "" when the server sent none. */
function recordKey(record: ApiE2eeDevice): string {
  const value: unknown = record.device_key;
  return typeof value === "string" ? value.toLowerCase() : "";
}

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
    // A record for another device than the one asked for names nothing.
    if (record && recordKey(record) === key.toLowerCase()) {
      out.set(key, {
        label: storedLabel(record.label),
        // Only a known platform is kept: the display looks it up by name.
        platform: isDevicePlatform(record.platform) ? record.platform : "",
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
  // A self group has no timeline (addNotices drops its notices).
  const selfGroup = change.metadataAfter.kind === "self";
  return deriveCommitNotices({
    ...change,
    deviceInfo: selfGroup
      ? new Map()
      : await noticeDeviceInfo(ctx, noticeDeviceKeys(change)),
  });
}
