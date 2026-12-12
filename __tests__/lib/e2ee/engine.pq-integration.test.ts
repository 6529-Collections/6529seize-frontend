/**
 * @jest-environment node
 *
 * Real OpenMLS engine and storage, local delivery service and test signer.
 */
import { RetryableError } from "@/lib/e2ee/engine/errors";
import * as pqEngine from "@/lib/e2ee/engine/pq";
import { pqVerdict } from "@/lib/e2ee/engine/pq-pins";
import { isTrustedMemberDevice } from "@/lib/e2ee/engine/trust";
import {
  createWorld,
  settle,
  startDevice,
  stopDevice,
  type TestDevice,
} from "./support/harness";
import {
  addSyncDevice,
  aliceAndBob,
  ctxOf,
  deviceRecord,
  enrolled,
  keyOf,
  SECRET,
} from "./support/pqWorld";

jest.setTimeout(120_000);

const lines = (device: TestDevice, g: string) =>
  device.engine
    .getMessages(g)
    .filter((m) => m.notice?.type === "security_keys_changed")
    .map((m) => m.notice?.detail);

afterEach(() => {
  jest.restoreAllMocks();
});

it("shows a single local line on enrolment, including on the sibling device", async () => {
  const world = await createWorld();
  const { a1, a2, bob, id, g } = await enrolled(world);
  for (const device of [a1, a2, bob.primary]) {
    expect(lines(device, g)).toEqual(["enrolled"]);
    expect(ctxOf(device).device?.trust?.pqSeen?.["alice"]).toBe(id);
  }
  stopDevice(world, bob.primary);
  const next = await startDevice(world, "bob", bob.account, {
    enroll: false,
    storage: bob.primary.storage,
  });
  await settle(world);
  await pqVerdict(ctxOf(next), "alice", keyOf(a1));
  await settle(world);
  await next.engine.loadHistory?.(g);
  expect(lines(next, g)).toEqual(["enrolled"]);
  expect(ctxOf(next).device?.trust?.pqSeen?.["alice"]).toBe(id);
});

it("retries a key-change notice after the pin reached disk but delivery failed", async () => {
  const reporter = jest
    .spyOn(pqEngine, "reportPqKeyChange")
    .mockResolvedValue(false);
  const world = await createWorld();
  const { a1, bob, id, g } = await enrolled(world);
  expect(lines(bob.primary, g)).toEqual([]);
  expect(ctxOf(bob.primary).device?.trust?.pqPins?.["alice"]?.enrolmentId).toBe(
    id
  );
  expect(ctxOf(bob.primary).device?.trust?.pqSeen?.["alice"]).toBeUndefined();
  stopDevice(world, bob.primary);
  reporter.mockRestore();
  const next = await startDevice(world, "bob", bob.account, {
    enroll: false,
    storage: bob.primary.storage,
  });
  await settle(world);
  await pqVerdict(ctxOf(next), "alice", keyOf(a1));
  await settle(world);
  await next.engine.loadHistory?.(g);
  expect(lines(next, g)).toEqual(["enrolled"]);
  expect(ctxOf(next).device?.trust?.pqSeen?.["alice"]).toBe(id);
});

it("does not sign or revoke a device the user never reviewed", async () => {
  const world = await createWorld();
  const { a1, a2, alice } = await aliceAndBob(world);
  const reviewed = [keyOf(a1), keyOf(a2)];
  const added = await addSyncDevice(world, alice);
  await settle(world);
  const prompts = a1.signCalls;
  await expect(
    a1.engine.enrolPq({
      recoverySecret: SECRET,
      keepDeviceKeys: reviewed,
      confirmedDeviceKeys: reviewed,
    })
  ).rejects.toMatchObject({
    code: "E2EE_INVALID_INPUT",
    message: "confirmedDeviceKeys",
  });
  expect(a1.signCalls).toBe(prompts);
  expect(deviceRecord(world, keyOf(added)).revoked_at).toBeNull();
  expect(a1.engine.getPqState().enrolled).toBe(false);
});

it.each(["invalidate", "clear", "newer"])(
  "discards a delayed authorization after %s",
  async (kind) => {
    const world = await createWorld();
    const { a2, bob, alice } = await enrolled(world);
    const ctx = ctxOf(bob.primary);
    const api = bob.primary.options.api;
    const reply = await api.getProfilePq("alice");
    ctx.pq.clear();
    let release = () => {};
    const pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    jest.spyOn(api, "getProfilePq").mockImplementationOnce(async () => {
      await pending;
      return reply;
    });
    const verdict = pqVerdict(ctx, "alice", keyOf(a2));
    if (kind === "clear") {
      ctx.pq.clear();
    } else if (kind === "invalidate") {
      ctx.pq.noteChanged("alice");
    } else {
      await ctx.pq.evaluate("alice", 0);
    }
    release();
    await expect(verdict).rejects.toBeInstanceOf(RetryableError);
    if (kind !== "newer") {
      expect(ctx.pq.snapshot("alice")).toBeNull();
    }
    await ctx.pq.evaluate("alice", 0);
    ctx.pq.noteChanged("alice");
    expect(
      isTrustedMemberDevice(ctx, {
        profileId: "alice",
        deviceKey: keyOf(a2),
        wallet: alice.account.address,
      })
    ).toBe(false);
    await settle(world);
  }
);
