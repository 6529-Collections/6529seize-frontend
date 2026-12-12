import { seedLegacyRecord } from "./legacyPqRecord";
import type { ApiE2eeDevice } from "@/lib/e2ee/api-types";
import type { EngineContext } from "@/lib/e2ee/engine/context";
import type { E2eeEngineExt } from "@/lib/e2ee/types";
import { fakePqVerify } from "./fakePqSigner";
import {
  addUser,
  settle,
  startDevice,
  type TestDevice,
  type TestUser,
  type World,
} from "./harness";

/**
 * Shared steps of the post-quantum device approval engine tests (D258(b)):
 * Alice with two devices and Bob in a DM, and Alice's enrolment.
 */

export const SECRET = new Uint8Array(32).fill(7);
export const OTHER_SECRET = new Uint8Array(32).fill(9);
export const DAY = 86_400_000;

/** The engine's context, to read pins and judge a device directly. */
export const ctxOf = (device: TestDevice): EngineContext =>
  (device.engine as unknown as { ctx: EngineContext }).ctx;

export const keyOf = (device: TestDevice): string => {
  const key = device.engine.getLocalDeviceKey();
  if (key === null) throw new Error("device not enrolled");
  return key;
};

export const leafKeys = (engine: E2eeEngineExt, g: string): string[] =>
  (engine.getConversation(g)?.members ?? []).flatMap((member) =>
    member.devices.map((device) => device.deviceKey)
  );

/** A server record of a device. */
export const deviceRecord = (
  world: World,
  deviceKey: string
): ApiE2eeDevice => {
  for (const profileId of world.users.keys()) {
    const found = world.ds
      .devicesOf(profileId)
      .find((device) => device.device_key === deviceKey);
    if (found) return found as ApiE2eeDevice;
  }
  throw new Error("no such device");
};

export async function addSyncDevice(
  world: World,
  user: TestUser,
  readSync = true
): Promise<TestDevice> {
  world.clock.advance(1000);
  const device = await startDevice(world, user.profileId, user.account, {
    extra: { readSync },
  });
  user.devices.push(device);
  return device;
}

/**
 * Alice (laptop A1, phone A2, both syncing reads) and Bob in a DM, settled,
 * with every approval key announced.
 */
export async function aliceAndBob(world: World, priorDevices = false) {
  world.ds.setPqVerify(fakePqVerify);
  const alice = await addUser(world, "alice", { readSync: true });
  const a2 = await addSyncDevice(world, alice);
  const bob = await addUser(world, "bob");
  await settle(world);
  const g = await bob.primary.engine.createConversation({
    profileIds: ["alice"],
    kind: "dm",
  });
  await settle(world);
  // Past the self-group claim budget's warm-up (self-group-budget.ts).
  world.clock.advance(priorDevices ? 2 * DAY + 1000 : 96 * 60_000);
  await settle(world);
  return { alice, a1: alice.primary, a2, bob, g };
}

/** Alice enrols on A1 keeping A2; everything settles. */
export async function enrolled(world: World) {
  const setup = await aliceAndBob(world);
  const { enrolmentId: id } = await seedLegacyRecord(world, setup.a1, {
    recoverySecret: SECRET,
    keepDeviceKeys: [keyOf(setup.a2)],
  });
  await settle(world);
  return { ...setup, id };
}

/** The fake server's grants of a device under the profile's enrolment. */
export function grantsOf(
  world: World,
  enrolmentId: string,
  deviceKey: string
): {
  approval_key_hash: string;
  signer_key_hash: string;
  expires_at: number;
}[] {
  const grants = (
    world.ds.state["pqGrants"] as Map<
      string,
      {
        device_key: string;
        approval_key_hash: string;
        signer_key_hash: string;
        expires_at: number;
      }[]
    >
  ).get(enrolmentId.toLowerCase());
  return (grants ?? []).filter((grant) => grant.device_key === deviceKey);
}

/** Hands an event to every engine of `profileId`, as the WebSocket would. */
export function wake(
  world: World,
  profileId: string,
  event: { type: string; data: unknown }
): void {
  const listeners = (
    world.ds.state["subscribers"] as Map<
      string,
      Set<(event: { type: string; data: unknown }) => void>
    >
  ).get(profileId);
  for (const listener of listeners ?? []) {
    listener(event);
  }
}
