/**
 * @jest-environment node
 */
import type { ApiE2eePqFirstState } from "@/lib/e2ee/api-types";
import { canPropose } from "@/components/e2ee/pq/pqFirstReview";
import * as capability from "@/services/desktop/pqFirstCapability";
import { refreshMe } from "@/lib/e2ee/engine/enroll";
import {
  createWorld,
  addUser,
  settle,
  startDevice,
  stopDevice,
} from "./support/harness";
import {
  aliceAndBob,
  ctxOf,
  keyOf,
  DAY,
  SECRET,
  deviceRecord,
} from "./support/pqWorld";

jest.setTimeout(120000);
afterEach(() => jest.restoreAllMocks());
const expectedBackupId = "0x00000000000000000000000000000001";
const input = { expectedBackupId, recoverySecret: SECRET, keepDeviceKeys: [] };
const denied = { code: "E2EE_PQ_UNAVAILABLE" };

async function setup() {
  const world = await createWorld();
  const { alice, a1, a2 } = await aliceAndBob(world, true);
  world.ds.state.pqActiveBackups.set("alice", expectedBackupId);
  return { world, alice, a1, a2 };
}

async function request() {
  const env = await setup();
  const { a1, a2, world } = env;
  const prompts = a1.signCalls;
  const result = await a1.engine.enrolPq({
    ...input,
    keepDeviceKeys: [keyOf(a2)],
  });
  expect(a1.signCalls).toBe(prompts + 2);
  expect(result.pending).toBe(true);
  expect(a1.engine.getPqState()).toMatchObject({
    enrolled: false,
    enrolmentId: null,
    firstEnrolment: {
      request: { status: "pending", request_id: result.requestId },
    },
  });
  expect((await a2.options.api.getProfilePq("alice")).enrolment).toBeNull();
  expect(deviceRecord(world, keyOf(a2)).revoked_at).toBeNull();
  expect(ctxOf(a1).device?.trust?.pqPins?.["alice"]).toBeUndefined();
  await a2.engine.refreshPqFirstEnrolment();
  return { ...env, requestId: result.requestId };
}

it("requires 48 hours of observed wallet membership before proposing, even after a relink", async () => {
  const world = await createWorld();
  const { primary, account } = await addUser(world, "alice");
  const other = (await addUser(world, "bob")).account.address;
  world.ds.state.pqActiveBackups.set("alice", expectedBackupId);
  const members = [account.address, other];
  const prompts = primary.signCalls;
  world.ds.setWallets("alice", members);
  const canStart = async () => {
    await primary.engine.refreshPqFirstEnrolment();
    return canPropose(primary.engine.getPqState(), "alice");
  };
  expect(await canStart()).toBe(false);
  world.clock.advance(2 * DAY - 1);
  await expect(primary.engine.enrolPq(input)).rejects.toMatchObject(denied);
  expect(primary.signCalls).toBe(prompts);
  world.clock.advance(1);
  expect(await canStart()).toBe(true);
  world.ds.setWallets("alice", [account.address]);
  world.ds.setWallets("alice", members);
  await expect(primary.engine.enrolPq(input)).rejects.toMatchObject(denied);
  expect(primary.signCalls).toBe(prompts);
  world.clock.advance(2 * DAY);
  expect(await canStart()).toBe(true);
  await expect(primary.engine.enrolPq(input)).resolves.toMatchObject({
    pending: true,
  });
  expect(
    primary.engine.getPqState().firstEnrolment?.request?.eligible_actors
  ).toEqual([other.toLowerCase()]);
  world.ds.setWallets("alice", [account.address]);
  world.ds.setWallets("alice", members);
  await primary.engine.refreshPqFirstEnrolment();
  expect(primary.engine.getPqState().firstEnrolment?.request?.status).toBe(
    "frozen"
  );
});

it("F02 gives a five-day-old only device no proof, no prompt and no request", async () => {
  const world = await createWorld();
  const { primary } = await addUser(world, "alice");
  world.clock.advance(5 * DAY);
  await settle(world);
  const api = primary.options.api;
  const get = jest.spyOn(api, "getPqFirstEnrolment");
  const prompts = primary.signCalls;
  await expect(primary.engine.enrolPq(input)).rejects.toMatchObject(denied);
  expect(get).toHaveBeenCalledWith(keyOf(primary));
  expect(
    primary.engine.getPqState().firstEnrolment?.has_independent_proof
  ).toBe(false);
  expect(canPropose(primary.engine.getPqState(), "alice")).toBe(false);
  expect(primary.signCalls).toBe(prompts);
});

it("requires a fresh independent signature, survives restart and never activates by time alone", async () => {
  const { a1, a2, alice, world, requestId } = await request();
  const actor = keyOf(a2);
  const receipt = { action: "acknowledge", actor, requestId } as const;
  await expect(
    a1.engine.actOnPqFirstEnrolment({ ...receipt, actor: keyOf(a1) })
  ).rejects.toMatchObject(denied);
  await expect(
    a2.engine.actOnPqFirstEnrolment({
      ...receipt,
      actor: alice.account.address.toLowerCase(),
    })
  ).rejects.toMatchObject(denied);
  world.clock.advance(3 * DAY);
  await a2.engine.refreshPqFirstEnrolment();
  expect(
    a2.engine.getPqState().firstEnrolment?.request?.confirm_after
  ).toBeNull();
  await a2.engine.actOnPqFirstEnrolment(receipt);
  const confirm = { ...receipt, action: "confirm" } as const;
  expect(
    a2.engine.getPqState().firstEnrolment?.request?.confirm_challenge
  ).toBeNull();
  world.clock.advance(2 * DAY - 1);
  await a2.engine.refreshPqFirstEnrolment();
  await expect(a2.engine.actOnPqFirstEnrolment(confirm)).rejects.toMatchObject(
    denied
  );
  world.clock.advance(1);
  stopDevice(world, a2);
  const restored = await startDevice(world, "alice", alice.account, {
    enroll: false,
    storage: a2.storage,
  });
  await restored.engine.refreshPqFirstEnrolment();
  expect(restored.engine.getPqState()).toMatchObject({
    enrolled: false,
    firstEnrolment: { request: { status: "ready" } },
  });
  expect((await a1.options.api.getProfilePq("alice")).enrolment).toBeNull();
  await restored.engine.actOnPqFirstEnrolment(confirm);
  await a1.engine.refreshPqFirstEnrolment();
  await settle(world);
  expect(a1.engine.getPqState()).toMatchObject({
    enrolled: true,
    enrolmentId: requestId,
    thisDevice: { approved: true },
  });
  expect((await restored.options.api.getProfilePq("alice")).enrolment?.id).toBe(
    requestId
  );
  expect(
    world.ds.state.requests.some((r) => r.path === "e2ee/pq/enrolments")
  ).toBe(false);
  await expect(
    restored.engine.actOnPqFirstEnrolment(confirm)
  ).rejects.toMatchObject(denied);
});

it("a cached legacy POST cannot turn a pending proposal into an active record", async () => {
  const { a1, a2, world } = await setup();
  const api = a1.options.api;
  const create = jest.spyOn(api, "requestPqFirstEnrolment");
  await a1.engine.enrolPq({ ...input, keepDeviceKeys: [keyOf(a2)] });
  const proposal = create.mock.calls[0]?.[0].proposal;
  if (!proposal) throw new Error("No signed proposal in the fixture");
  await expect(api.createPqEnrolment(proposal)).rejects.toMatchObject({
    status: 409,
    reason: "first_enrolment_required",
  });
  world.ds.state.pqEnrolmentEnabled = false;
  await expect(api.createPqEnrolment(proposal)).rejects.toMatchObject({
    status: 409,
    reason: "enrolment_disabled",
  });
  expect((await api.getProfilePq("alice")).enrolment).toBeNull();
  expect((await api.getMe()).pq_enrolment_id).toBeNull();
  expect(deviceRecord(world, keyOf(a2)).revoked_at).toBeNull();
});

it("a receipt too late to complete the wait never creates a confirmation", async () => {
  const { a1, a2, world, requestId } = await request();
  const actor = keyOf(a2);
  world.clock.advance(5 * DAY);
  await a2.engine.refreshPqFirstEnrolment();
  const post = jest.spyOn(a2.options.api, "actOnPqFirstEnrolment");
  await expect(
    a2.engine.actOnPqFirstEnrolment({
      action: "acknowledge",
      actor,
      requestId,
    })
  ).rejects.toMatchObject(denied);
  expect(post).not.toHaveBeenCalled();
  world.clock.advance(2 * DAY);
  await a2.engine.refreshPqFirstEnrolment();
  await expect(
    a2.engine.actOnPqFirstEnrolment({ action: "confirm", actor, requestId })
  ).rejects.toMatchObject(denied);
  expect(a2.engine.getPqState().firstEnrolment?.request).toMatchObject({
    status: "expired",
    confirm_challenge: null,
  });
  expect((await a1.options.api.getProfilePq("alice")).enrolment).toBeNull();
});

it("does not treat a missing pending flag as consent, yet lets the device cancel", async () => {
  const { a2, requestId } = await request();
  const api = a2.options.api;
  const old = await api.getMe();
  expect(old.pq_first_enrolment_pending).toBe(true);
  delete old.pq_first_enrolment_pending;
  jest.spyOn(api, "getMe").mockResolvedValue(old);
  const actor = keyOf(a2);
  await a2.engine.refreshPqFirstEnrolment();
  await expect(
    a2.engine.actOnPqFirstEnrolment({ action: "acknowledge", actor, requestId })
  ).rejects.toMatchObject(denied);
  await a2.engine.actOnPqFirstEnrolment({ action: "cancel", actor, requestId });
  expect(a2.engine.getPqState().firstEnrolment?.request?.status).toBe(
    "cancelled"
  );
});

it("a changed-back primary restarts the observation even with an aged device", async () => {
  const { world, a1, alice } = await setup();
  const original = alice.account.address;
  world.ds.setWallets("alice", ["0x" + "11".repeat(20), original]);
  world.ds.setWallets("alice", [original]);
  const prompts = a1.signCalls;
  await expect(a1.engine.enrolPq(input)).rejects.toMatchObject(denied);
  world.clock.advance(2 * DAY - 1);
  await expect(a1.engine.enrolPq(input)).rejects.toMatchObject(denied);
  expect(a1.signCalls).toBe(prompts);
  world.clock.advance(1);
  await a1.engine.refreshPqFirstEnrolment();
  expect(canPropose(a1.engine.getPqState(), "alice")).toBe(true);
});

it("allows device cancellation when paused and never signs an approval", async () => {
  const { a1, a2, world, requestId } = await request();
  world.ds.state.pqEnrolmentEnabled = false;
  const actor = keyOf(a2);
  await a2.engine.refreshPqFirstEnrolment();
  await expect(
    a2.engine.actOnPqFirstEnrolment({ action: "acknowledge", actor, requestId })
  ).rejects.toMatchObject(denied);
  await a2.engine.actOnPqFirstEnrolment({ action: "cancel", actor, requestId });
  await a1.engine.refreshPqFirstEnrolment();
  expect(a1.engine.getPqState()).toMatchObject({
    enrolled: false,
    firstEnrolment: { request: { status: "cancelled" } },
  });
});

it.each([
  "old",
  "wrong-version",
  "missing-pending",
  "flag-without-notice",
  "unsupported-host",
  "stale-legacy",
  "missing-inbox",
] as const)("fails closed with %s", async (kind) => {
  const { a1 } = await setup();
  const api = a1.options.api;
  const old = await api.getMe();
  if (kind === "old") {
    delete old.pq_first_enrolment_version;
    old.pq_enrolment_enabled = true;
  }
  if (kind === "wrong-version") old.pq_first_enrolment_version = 2;
  if (kind === "missing-pending") delete old.pq_first_enrolment_pending;
  if (kind === "flag-without-notice") old.pq_first_enrolment_pending = true;
  if (kind === "stale-legacy") old.pq_enrolment_enabled = true;
  if (kind === "missing-inbox")
    jest
      .spyOn(api, "getPqFirstEnrolment")
      .mockRejectedValue(new Error("absent"));
  if (kind === "unsupported-host")
    jest.spyOn(capability, "supportsPqFirstEnrolment").mockResolvedValue(false);
  jest.spyOn(api, "getMe").mockResolvedValue(old);
  const prompts = a1.signCalls;
  await expect(a1.engine.enrolPq(input)).rejects.toMatchObject(denied);
  expect(a1.signCalls).toBe(prompts);
  expect(canPropose(a1.engine.getPqState(), "alice")).toBe(false);
});

it.each([
  "absent",
  "activated",
  "different-root",
  "different-device",
  "wrong-id",
  "wrong-backup",
] as const)("never accepts ambiguous success %s", async (kind) => {
  const { a1 } = await setup();
  const api = a1.options.api;
  const post = api.requestPqFirstEnrolment;
  jest
    .spyOn(api, "requestPqFirstEnrolment")
    .mockImplementationOnce(async (body) => {
      if (kind === "absent") return {} as ApiE2eePqFirstState;
      const state = await post(body);
      if (!state.request) throw new Error("fixture");
      const other = "0x" + "ab".repeat(32);
      if (kind === "activated") state.request.status = "activated";
      if (kind === "different-root") state.request.root_key_hash = other;
      if (kind === "different-device") state.request.device_key = other;
      if (kind === "wrong-id") state.request.request_id = other;
      if (kind === "wrong-backup")
        state.request.expected_backup_id = "0x" + "ab".repeat(16);
      return state;
    });
  await expect(a1.engine.enrolPq(input)).rejects.toMatchObject({
    code: "E2EE_PQ_BAD_RESPONSE",
  });
  expect(a1.engine.getPqState().enrolled).toBe(false);
  expect(ctxOf(a1).device?.trust?.pqPins?.["alice"]).toBeUndefined();
});

it("aborts when a getMe fails during the first wallet signature", async () => {
  const { a1 } = await setup();
  const ctx = ctxOf(a1);
  const sign = a1.options.signTypedData;
  const prompts = a1.signCalls;
  jest
    .spyOn(a1.options, "signTypedData")
    .mockImplementationOnce(async (data) => {
      jest.spyOn(ctx.api, "getMe").mockRejectedValueOnce(new Error("offline"));
      await expect(refreshMe(ctx)).rejects.toThrow("offline");
      return sign(data);
    });
  await expect(a1.engine.enrolPq(input)).rejects.toMatchObject(denied);
  expect(a1.signCalls).toBe(prompts + 1);
  expect(a1.engine.getPqState().enrolmentUnavailable).toBe(true);
});
