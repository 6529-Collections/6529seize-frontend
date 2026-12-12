/**
 * @jest-environment node
 */
import { refreshMe } from "@/lib/e2ee/engine/enroll";
import { createWorld, settle } from "./support/harness";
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

afterEach(() => {
  jest.restoreAllMocks();
});

const first = { recoverySecret: SECRET, keepDeviceKeys: [] };

it.each([false, undefined, null, "true", 1])(
  "requires a fresh true before prompting the wallet, got %p",
  async (flag) => {
    const world = await createWorld();
    const { a1 } = await aliceAndBob(world);
    const prompts = a1.signCalls;
    expect(a1.engine.getPqState().enrolmentEnabled).toBe(true);
    world.ds.state.pqEnrolmentEnabled = flag;
    await expect(a1.engine.enrolPq(first)).rejects.toMatchObject({
      code: "E2EE_PQ_UNAVAILABLE",
    });
    expect(a1.engine.getPqState()).toMatchObject({
      available: true,
      enrolled: false,
      enrolmentEnabled: false,
    });
    expect(a1.signCalls).toBe(prompts);
    expect(
      world.ds.state.requests.some((r) => r.path === "e2ee/pq/enrolments")
    ).toBe(false);
  }
);

it("closes after a failed read and opens only on a new affirmative read", async () => {
  const world = await createWorld();
  const { a1, a2 } = await aliceAndBob(world);
  const ctx = ctxOf(a1);
  jest.spyOn(ctx.api, "getMe").mockRejectedValueOnce(new Error("offline"));
  await expect(refreshMe(ctx)).rejects.toThrow("offline");
  expect(a1.engine.getPqState().enrolmentEnabled).toBe(false);
  expect(a1.engine.getPqState().enrolmentUnavailable).toBe(true);
  await refreshMe(ctx);
  expect(a1.engine.getPqState().enrolmentUnavailable).toBe(false);
  expect(a1.engine.getPqState().enrolmentEnabled).toBe(true);
  await a1.engine.enrolPq({ ...first, keepDeviceKeys: [keyOf(a2)] });
  await settle(world);
  expect(a1.engine.getPqState().enrolled).toBe(true);
});

it("reports one failed getMe while the first wallet prompt is open", async () => {
  const world = await createWorld();
  const { a1 } = await aliceAndBob(world);
  const ctx = ctxOf(a1);
  const signal = new AbortController();
  const sign = a1.options.signTypedData;
  jest
    .spyOn(a1.options, "signTypedData")
    .mockImplementationOnce(async (data) => {
      jest.spyOn(ctx.api, "getMe").mockRejectedValueOnce(new Error("offline"));
      await expect(refreshMe(ctx)).rejects.toThrow("offline");
      expect(a1.engine.getPqState()).toMatchObject({
        enrolmentEnabled: false,
        enrolmentUnavailable: true,
      });
      signal.abort();
      return sign(data);
    });
  await expect(
    a1.engine.enrolPq({ ...first, signal: signal.signal })
  ).rejects.toMatchObject({ code: "E2EE_SIGNATURE_REJECTED" });
  expect(
    world.ds.state.requests.some((r) => r.path === "e2ee/pq/enrolments")
  ).toBe(false);
});

it("ignores an older positive answer after a newer off response", async () => {
  const world = await createWorld();
  const { a1 } = await aliceAndBob(world);
  const ctx = ctxOf(a1);
  const answer = await ctx.api.getMe();
  const pending = Promise.withResolvers<typeof answer>();
  jest.spyOn(ctx.api, "getMe").mockReturnValueOnce(pending.promise);
  const older = refreshMe(ctx);
  world.ds.state.pqEnrolmentEnabled = false;
  world.ds.setPqCutoff(world.clock.now());
  await refreshMe(ctx);
  pending.resolve(answer);
  await older;
  expect(ctx.pq.server?.cutoffAt).toBe(world.clock.now());
  expect(a1.engine.getPqState().enrolmentEnabled).toBe(false);
});

it("closes on a refusal during wallet signing and leaves other devices alone", async () => {
  const world = await createWorld();
  const { a1, a2 } = await aliceAndBob(world);
  const sign = a1.options.signTypedData;
  jest
    .spyOn(a1.options, "signTypedData")
    .mockImplementationOnce(async (data) => {
      const signature = await sign(data);
      world.ds.state.pqEnrolmentEnabled = false;
      return signature;
    });
  const onStored = jest.fn();
  await expect(a1.engine.enrolPq({ ...first, onStored })).rejects.toMatchObject(
    {
      code: "E2EE_PQ_UNAVAILABLE",
    }
  );
  expect(onStored).not.toHaveBeenCalled();
  expect(a1.engine.getPqState()).toMatchObject({
    enrolled: false,
    enrolmentEnabled: false,
    enrolmentUnavailable: true,
  });
  expect(deviceRecord(world, keyOf(a2)).revoked_at).toBeNull();
});

it("keeps a profile enrolled elsewhere protected and allows recovery while off", async () => {
  const world = await createWorld();
  const { alice, a1, a2 } = await enrolled(world);
  world.ds.state.pqEnrolmentEnabled = false;
  await refreshMe(ctxOf(a1));
  await refreshMe(ctxOf(a2));
  // An omitted backup id cannot request a wallet reset while the gate is off.
  world.ds.setPqWalletReset(true);
  const prompts = a1.signCalls;
  await expect(a1.engine.enrolPq(first)).rejects.toMatchObject({
    code: "E2EE_PQ_UNAVAILABLE",
  });
  expect(a1.signCalls).toBe(prompts);
  const phone = await addSyncDevice(world, alice);
  await settle(world);
  expect(a1.engine.getPqState()).toMatchObject({
    enrolled: true,
    enrolmentEnabled: false,
    thisDevice: { approved: true, canApprove: true },
  });
  expect(a2.engine.getPqState().thisDevice.approved).toBe(true);
  expect(phone.engine.getPqState()).toMatchObject({
    enrolled: true,
    enrolmentEnabled: false,
    thisDevice: { approved: false },
  });
  await phone.engine.approveThisDeviceWithRecoveryCode(SECRET);
  await settle(world);
  expect(phone.engine.getPqState().thisDevice.approved).toBe(true);
  expect(phone.engine.getPqState().enrolmentEnabled).toBe(false);
});
