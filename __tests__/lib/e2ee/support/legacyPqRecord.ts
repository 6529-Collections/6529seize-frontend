/**
 * Compatibility fixture for records already stored by the legacy fake server.
 * Generates the original v3 signatures so that migration, recovery, conflicting
 * wallet pins and interrupted grant tests keep exercising the real engine.
 * Only used with the in-process delivery fixture. New enrolment tests use the
 * signed request and independent receipt through the engine instead.
 */
import { E2eeError } from "@/lib/e2ee/engine/errors";
import { pinEnrolment } from "@/lib/e2ee/engine/pq-pins";
import { refreshPqProfile } from "@/lib/e2ee/engine/pq";
import {
  pqRequestError,
  resumeReauthorization,
} from "@/lib/e2ee/engine/pq-signing";
import {
  buildEnrolmentFields,
  buildEnrolmentTypedData,
  enrolmentId,
  pqPublicKeyOf,
  rootSeedFromRecoverySecret,
} from "@/lib/e2ee/pq/records";
import type { E2eePqProgress } from "@/lib/e2ee/types";
import type { EngineContext } from "@/lib/e2ee/engine/context";
import type { TestDevice, World } from "./harness";

export async function seedLegacyRecord(
  world: World,
  device: TestDevice,
  input: {
    recoverySecret: Uint8Array;
    keepDeviceKeys: string[];
    expectedBackupId?: string;
    onProgress?: (step: E2eePqProgress) => void;
  }
) {
  const ctx = (device.engine as unknown as { ctx: EngineContext }).ctx;
  if (!ctx.pq.ownKey) await device.engine.finishPqSigning();
  const own = ctx.pq.ownKey;
  const key = ctx.device?.deviceKey;
  if (!key || !own) throw new Error("Missing fixture approval key");
  const signer = ctx.pq.signer();
  const seed = await rootSeedFromRecoverySecret(signer, input.recoverySecret);
  const root = await pqPublicKeyOf(signer, seed).finally(() => seed.fill(0));
  const { fields, deviceKeys } = buildEnrolmentFields({
    wallet: ctx.options.wallet,
    profile: ctx.profileId,
    rootKeyHash: root.keyHash,
    controlKeyHash: own.keyHash,
    deviceKeys: [key, ...input.keepDeviceKeys],
    issuedAtSeconds: Math.floor(ctx.now() / 1000),
  });
  ctx.pq.enrolling = true;
  try {
    const signed = await ctx.options.signTypedData(
      buildEnrolmentTypedData(fields)
    );
    const saved = await world.ds
      .importLegacyPqRecord(device.profileId, {
        ...(input.expectedBackupId
          ? { expected_backup_id: input.expectedBackupId }
          : {}),
        enrolment: fields,
        device_keys: deviceKeys,
        wallet_signature: signed,
      })
      .catch((error: unknown) => {
        throw pqRequestError(error);
      });
    if (
      saved.id !== enrolmentId(fields) ||
      saved.root_key_hash !== root.keyHash
    )
      throw new E2eeError("E2EE_PQ_BAD_RESPONSE");
    await pinEnrolment(ctx, ctx.profileId, saved);
    ctx.pq.server = {
      cutoffAt: ctx.pq.server?.cutoffAt ?? null,
      enrolmentId: saved.id,
    };
    ctx.pq.invalidate(ctx.profileId);
    const { refused } = await resumeReauthorization(ctx, {
      background: false,
      onProgress: input.onProgress,
    });
    return { enrolmentId: saved.id, refused };
  } finally {
    ctx.pq.enrolling = false;
    ctx.pq.invalidate(ctx.profileId);
    await refreshPqProfile(ctx, ctx.profileId);
  }
}
