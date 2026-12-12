import { isHex } from "../bytes";
import type { FirstIntent } from "../pq/first-enrolment";
import type { StoredDevice } from "../records";
import { persistStored, type EngineContext } from "./context";
import { E2eeError } from "./errors";

function receipt(device: StoredDevice): string | null | undefined {
  const saved = device.firstPqRequest;
  if (saved === undefined) return null;
  return saved?.profileId === device.profileId &&
    saved.deviceKey === device.deviceKey &&
    isHex(saved.requestId, 32) &&
    saved.requestId === saved.requestId.toLowerCase() &&
    !/^0x0+$/u.test(saved.requestId)
    ? saved.requestId
    : undefined;
}

export function localFirstRequestId(
  ctx: EngineContext
): string | null | undefined {
  const local = ctx.pq.firstLocal;
  const device = ctx.device;
  if (
    ctx.disposed ||
    !local ||
    !device?.registered ||
    device.profileId !== ctx.profileId ||
    device.deviceKey !== local.deviceKey ||
    receipt(device) !== local.requestId
  )
    return undefined;
  return local.requestId;
}

export async function readFirstLocal(ctx: EngineContext) {
  const device = ctx.device;
  if (!device?.registered || device.profileId !== ctx.profileId) return null;
  try {
    const stored = await ctx.storage.getDevice(ctx.profileId);
    if (
      ctx.device !== device ||
      !stored?.registered ||
      stored.profileId !== ctx.profileId ||
      stored.deviceKey !== device.deviceKey
    )
      return null;
    const requestId = receipt(stored);
    if (requestId === undefined || requestId !== receipt(device)) return null;
    return { deviceKey: device.deviceKey, requestId };
  } catch {
    return null;
  }
}

export async function saveFirstLocal(
  ctx: EngineContext,
  sender: StoredDevice,
  intent: FirstIntent,
  prior: string | undefined,
  previous: string | null
): Promise<void> {
  const { profile: profileId, deviceKey, requestId } = intent;
  const saved = { profileId, deviceKey, requestId };
  const check = () => {
    const state = ctx.pq.firstEnrolment;
    const latest = state?.request?.request_id;
    if (
      ctx.disposed ||
      ctx.device !== sender ||
      ctx.profileId !== profileId ||
      sender.profileId !== profileId ||
      sender.deviceKey !== deviceKey ||
      ctx.pq.server?.enrolmentId !== null ||
      !state ||
      (latest !== prior && latest !== requestId)
    )
      throw new E2eeError("E2EE_PQ_BAD_RESPONSE");
  };
  await persistStored(ctx, async (expectedVersion) => {
    check();
    if (receipt(sender) !== previous)
      throw new E2eeError("E2EE_PQ_BAD_RESPONSE");
    await ctx.storage.writeBatch(profileId, {
      device: { ...sender, firstPqRequest: saved },
      expectedVersion,
    });
    sender.firstPqRequest = saved;
  });
  check();
  ctx.pq.firstLocal = { deviceKey, requestId };
}
