import type { StoredNoticeDevice } from "../records";
import type { EngineContext } from "./context";
import type { MemberRef } from "./required-changes";

/** Server and engine keep device names to 48 characters. */
const MAX_LABEL_LENGTH = 48;
const MAX_PLATFORM_LENGTH = 16;

/** A string field of a server record; "" when the server sent none. */
const serverString = (value: unknown): string =>
  typeof value === "string" ? value : "";

/**
 * The directory's name and platform for each device a commit added or
 * removed, for the device notices (D258). It uses the cached directory
 * record and asks the server only when none is cached. A device the server
 * cannot describe now is left out and named as unknown: a notice never
 * holds up or fails a commit.
 */
export async function noticeDeviceInfo(
  ctx: EngineContext,
  members: readonly MemberRef[]
): Promise<Map<string, StoredNoticeDevice>> {
  const out = new Map<string, StoredNoticeDevice>();
  for (const member of members) {
    if (out.has(member.deviceKey)) {
      continue;
    }
    let record = ctx.directory.cached(member.deviceKey);
    if (!record) {
      try {
        record = await ctx.directory.getDevice(member.deviceKey);
      } catch {
        record = null;
      }
    }
    if (record) {
      out.set(member.deviceKey, {
        label: serverString(record.label).slice(0, MAX_LABEL_LENGTH),
        platform: serverString(record.platform).slice(0, MAX_PLATFORM_LENGTH),
      });
    }
  }
  return out;
}
