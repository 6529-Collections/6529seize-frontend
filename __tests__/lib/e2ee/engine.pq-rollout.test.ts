/**
 * @jest-environment node
 */
import { seedLegacyRecord } from "./support/legacyPqRecord";
import { refreshMe } from "@/lib/e2ee/engine/enroll";
import { pqVerdict } from "@/lib/e2ee/engine/pq-pins";
import { deviceTrust } from "@/lib/e2ee/engine/trust";
import { ZERO32 } from "@/lib/e2ee/pq/records";
import { fakePqVerify } from "./support/fakePqSigner";
import {
  addUser,
  createWorld,
  settle,
  startDevice,
  stopDevice,
} from "./support/harness";
import {
  addSyncDevice,
  aliceAndBob,
  ctxOf,
  deviceRecord,
  enrolled,
  grantsOf,
  keyOf,
  SECRET,
} from "./support/pqWorld";

jest.setTimeout(120_000);

it("requires a code before an announced sibling can approve any other device", async () => {
  const world = await createWorld();
  const { a1, a2 } = await aliceAndBob(world);
  const key = keyOf(a2);
  expect(deviceRecord(world, key).approval_public_key).not.toBeNull();
  const { enrolmentId } = await seedLegacyRecord(world, a1, {
    recoverySecret: SECRET,
    keepDeviceKeys: [key],
  });
  await settle(world);
  const grant = grantsOf(world, enrolmentId, key)[0];
  expect(grant?.approval_key_hash).toBe(ZERO32);
  expect(a2.engine.getPqState().thisDevice).toMatchObject({
    approved: true,
    canApprove: false,
    needsKeyBinding: true,
  });
  const code = a2.engine.getPqState().thisDevice.approvalCode ?? "";
  await expect(a1.engine.approveOwnDevice(code)).resolves.toBe(key);
  await settle(world);
  expect(a2.engine.getPqState().thisDevice.canApprove).toBe(true);
});

it("surfaces a previously listed key that the kept device no longer owns", async () => {
  const world = await createWorld();
  const { alice, a1, a2 } = await aliceAndBob(world);
  const key = keyOf(a2);
  stopDevice(world, a2);
  await world.pqKeys.delete("alice", key);
  const restored = await startDevice(world, "alice", alice.account, {
    storage: a2.storage,
    enroll: false,
  });
  await settle(world);
  const { enrolmentId } = await seedLegacyRecord(world, a1, {
    recoverySecret: SECRET,
    keepDeviceKeys: [key],
  });
  await settle(world);
  expect(grantsOf(world, enrolmentId, key)[0]?.approval_key_hash).toBe(ZERO32);
  expect(restored.engine.getPqState().thisDevice).toMatchObject({
    keyConflict: true,
    approvalCode: null,
    canApprove: false,
    needsKeyBinding: false,
  });
});

it.each(["withdrawn", "postponed"])(
  "keeps the first cutoff after restart when it is %s",
  async (change) => {
    const world = await createWorld();
    world.ds.setPqVerify(fakePqVerify);
    const bob = await addUser(world, "bob");
    const carol = await addUser(world, "carol");
    const cutoff = world.clock.now() + 1000;
    world.ds.setPqCutoff(cutoff);
    await refreshMe(ctxOf(bob.primary));
    stopDevice(world, bob.primary);
    world.clock.advance(2000);
    world.ds.setPqCutoff(change === "withdrawn" ? null : cutoff + 100_000);
    const next = await startDevice(world, "bob", bob.account, {
      storage: bob.primary.storage,
      enroll: false,
    });
    const ctx = ctxOf(next);
    await settle(world);
    expect(next.engine.getPqState().cutoffAt).toBe(cutoff);
    const phone = await addSyncDevice(world, carol);
    await settle(world);
    await expect(
      deviceTrust(ctx, deviceRecord(world, keyOf(phone)))
    ).resolves.toBe("pq-not-enrolled");
    const { enrolmentId } = await seedLegacyRecord(world, carol.primary, {
      recoverySecret: SECRET,
      keepDeviceKeys: [keyOf(phone)],
    });
    ctx.pq.invalidate("carol");
    await expect(pqVerdict(ctx, "carol", keyOf(phone))).resolves.toMatchObject({
      kind: "needs-accept",
      reason: "late",
    });
    expect(next.engine.getPqState().needsAccept).toContainEqual({
      profileId: "carol",
      enrolmentId,
      reason: "late",
    });
  }
);

it("retains a cutoff seen only on one person's record without changing others", async () => {
  const world = await createWorld();
  const bob = await addUser(world, "bob");
  const carol = await addUser(world, "carol");
  const dan = await addUser(world, "dan");
  const ctx = ctxOf(bob.primary);
  const otherDevice = deviceRecord(world, keyOf(dan.primary));
  const before = await deviceTrust(ctx, otherDevice);
  expect(before).toBe("new-wallet");
  const at = world.clock.now();
  world.ds.setPqCutoff(at);
  ctx.pq.invalidate("carol");
  await pqVerdict(ctx, "carol", keyOf(carol.primary));
  world.ds.setPqCutoff(null);
  ctx.pq.invalidate("carol");
  await refreshMe(ctx);
  expect(ctx.device?.trust?.pqProfileCutoffs?.["carol"]).toBe(at);
  await expect(
    deviceTrust(ctx, deviceRecord(world, keyOf(carol.primary)))
  ).resolves.toBe("pq-not-enrolled");
  await expect(deviceTrust(ctx, otherDevice)).resolves.toBe(before);
});

it("keeps a previous pin if a new signed record omits the reset marker", async () => {
  const world = await createWorld();
  const { a1, bob, id } = await enrolled(world);
  const other = await createWorld();
  const { bob: witness } = await enrolled(other);
  // Both fixtures produced valid, independently signed first enrolments.
  const replacement = await ctxOf(witness.primary).api.getProfilePq("alice");
  expect(replacement.enrolment?.reset_of).toBeNull();
  expect(replacement.enrolment?.id).not.toBe(id);
  const ctx = ctxOf(bob.primary);
  jest.spyOn(ctx.api, "getProfilePq").mockResolvedValueOnce(replacement);
  ctx.pq.invalidate("alice");
  await expect(pqVerdict(ctx, "alice", keyOf(a1))).resolves.toEqual({
    kind: "needs-accept",
    reason: "replaced",
  });
  expect(ctx.device?.trust?.pqPins?.["alice"]?.enrolmentId).toBe(id);
});
