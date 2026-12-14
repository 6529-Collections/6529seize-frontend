/** @jest-environment node */
import { seedLegacyRecord } from "../support/legacyPqRecord";
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { E2eeBackupManager } from "@/lib/e2ee/backup/manager";
import {
  createMemoryBackupStateStore,
  getDefaultBackupStateStore,
} from "@/lib/e2ee/backup/state";
import { createIndexedDbE2eeStorage } from "@/lib/e2ee/storage";
import { createFakeBackupServer } from "../support/fakeBackupServer";
import {
  createWorld,
  settle,
  startDevice,
  stopDevice,
  texts,
  type TestDevice,
} from "../support/harness";
import { aliceAndBob, keyOf, leafKeys } from "../support/pqWorld";

jest.setTimeout(120_000);

it("restores the rotated backup after restart without changing the device-approval root", async () => {
  const world = await createWorld();
  const { alice, a1, a2, bob, g } = await aliceAndBob(world);
  const server = createFakeBackupServer(world.clock.now);
  const manager = (device: TestDevice, state = getDefaultBackupStateStore()) =>
    new E2eeBackupManager({
      profileId: "alice",
      engine: device.engine,
      api: server.clientFor("alice"),
      state,
      now: world.clock.now,
      scheduler: { setTimeout: () => 0, clearTimeout: () => undefined },
    });
  const original = manager(a1, createMemoryBackupStateStore());
  await original.start();
  const first = await original.prepareBackup();
  expect(await original.confirmBackup(first)).toBe(true);
  const opened = await original.unlockRecoverySecret(first.code);
  world.ds.state.pqActiveBackups.set("alice", opened.backupId);
  const { enrolmentId } = await seedLegacyRecord(world, a1, {
    expectedBackupId: opened.backupId,
    recoverySecret: opened.secret,
    keepDeviceKeys: [keyOf(a2)],
  });
  opened.secret.fill(0);
  await settle(world);
  await a1.engine.send(g, { text: "before changing the backup code" });
  await settle(world);
  const replacement = await original.prepareBackup();
  expect(await original.confirmBackup(replacement)).toBe(true);
  const after = await original.unlockRecoverySecret(replacement.code);
  expect(after.backupId).not.toBe(opened.backupId);
  world.ds.state.pqActiveBackups.set("alice", after.backupId);
  original.dispose();

  const factory = new IDBFactory();
  const openPhone = (enroll: boolean) =>
    startDevice(world, "alice", alice.account, {
      storage: createIndexedDbE2eeStorage(factory),
      enroll,
      extra: { platform: "phone" },
    });
  const phone = await openPhone(true);
  await settle(world);
  const backup = manager(phone);
  await backup.start();
  await expect(backup.restore(first.code)).rejects.toMatchObject({
    code: "E2EE_BACKUP_WRONG_CODE",
  });
  await backup.restore(replacement.code);
  expect(phone.engine.getConversation(g)?.status).toBe("restored");
  const phoneKey = keyOf(phone);
  backup.dispose();
  stopDevice(world, phone);

  const resumed = await openPhone(false);
  expect(keyOf(resumed)).toBe(phoneKey);
  const restarted = manager(resumed);
  await restarted.start();
  expect(restarted.getSnapshot().phase).toBe("on");
  await resumed.engine.loadHistory?.(g);
  expect(texts(resumed.engine.getMessages(g))).toContain(
    "before changing the backup code"
  );
  await settle(world);
  await expect(
    resumed.engine.approveThisDeviceWithRecoveryCode(after.secret)
  ).rejects.toMatchObject({ code: "E2EE_PQ_WRONG_RECOVERY_CODE" });
  expect(leafKeys(bob.primary.engine, g)).not.toContain(phoneKey);
  await resumed.engine.approveThisDeviceWithRecoveryCode(first.secret);
  await settle(world);
  expect(resumed.engine.getPqState()).toMatchObject({
    enrolmentId,
    thisDevice: { approved: true },
  });
  expect(leafKeys(bob.primary.engine, g)).toContain(phoneKey);
  expect(resumed.engine.getConversation(g)?.status).toBe("active");
  restarted.dispose();
  first.secret.fill(0);
  replacement.secret.fill(0);
  after.secret.fill(0);
});
