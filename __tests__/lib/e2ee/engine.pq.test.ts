/**
 * @jest-environment node
 *
 * Integration: real OpenMLS WASM + fake delivery service. Post-quantum
 * device approval (D258(b), contract v1.1 sections 1-5, 8, 9 and v1.2
 * section 10): enrolment and re-authorization, approval with a code or the
 * recovery code, pins and key changes, the cutoff, an older server, and a
 * resumed re-authorization. A fast fake SLH-DSA signer (support/
 * fakePqSigner.ts) stands in everywhere but in the last case, which uses
 * the real one.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import type { ApiE2eeDevice } from "@/lib/e2ee/api-types";
import type { EngineContext } from "@/lib/e2ee/engine/context";
import * as pqEngine from "@/lib/e2ee/engine/pq";
import { deviceTrust } from "@/lib/e2ee/engine/trust";
import type { PqKeyChange } from "@/lib/e2ee/pq/key-change";
import { keyHash, matchApprovalCode } from "@/lib/e2ee/pq/records";
import { PqSigner } from "@/lib/e2ee/pq/signer";
import { slhDsaVerifierOf } from "@/lib/e2ee/pq/validity";
import { PQ_WASM_MANIFEST } from "@/lib/e2ee/pq/wasm";
import type { E2eeEngineExt, E2eePqProgress } from "@/lib/e2ee/types";
import { fakePqVerify } from "./support/fakePqSigner";
import {
  addDevice,
  addUser,
  createWorld,
  settle,
  startDevice,
  stopDevice,
  texts,
  type TestDevice,
  type TestUser,
  type World,
} from "./support/harness";

jest.setTimeout(240_000);

const SECRET = new Uint8Array(32).fill(7);
const OTHER_SECRET = new Uint8Array(32).fill(9);
const DAY = 86_400_000;

/** The engine's context, to read pins and judge a device directly. */
const ctxOf = (device: TestDevice): EngineContext =>
  (device.engine as unknown as { ctx: EngineContext }).ctx;

const keyOf = (device: TestDevice): string => {
  const key = device.engine.getLocalDeviceKey();
  if (key === null) throw new Error("device not enrolled");
  return key;
};

const leafKeys = (engine: E2eeEngineExt, g: string): string[] =>
  (engine.getConversation(g)?.members ?? []).flatMap((member) =>
    member.devices.map((device) => device.deviceKey)
  );

/** The fake server's groups whose members are all `profileId`'s devices. */
const selfGroupRosters = (world: World, profileId: string): string[][] =>
  [
    ...(
      world.ds.state["groups"] as Map<
        string,
        { roster: Map<string, { profile_id: string }> }
      >
    ).values(),
  ]
    .filter(
      (group) =>
        group.roster.size > 0 &&
        [...group.roster.values()].every(
          (entry) => entry.profile_id === profileId
        )
    )
    .map((group) => [...group.roster.keys()]);

/** Key changes the engine of `profileId` reported, in order. */
const changesSeenBy = (
  spy: jest.SpiedFunction<typeof pqEngine.reportPqKeyChange>,
  profileId: string
): PqKeyChange[] =>
  spy.mock.calls
    .filter(([ctx]) => ctx.profileId === profileId)
    .map(([, change]) => change);

/** A server record of a device. */
const deviceRecord = (world: World, deviceKey: string): ApiE2eeDevice => {
  for (const profileId of world.users.keys()) {
    const found = world.ds
      .devicesOf(profileId)
      .find((device) => device.device_key === deviceKey);
    if (found) return found as ApiE2eeDevice;
  }
  throw new Error("no such device");
};

const pqRequests = (world: World) =>
  world.ds.state.requests.filter(
    (request) =>
      /\/pq-key$/.test(request.path) ||
      /^e2ee\/pq\//.test(request.path) ||
      /\/pq$/.test(request.path)
  );

async function addSyncDevice(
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
async function aliceAndBob(world: World) {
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
  world.clock.advance(96 * 60_000);
  await settle(world);
  return { alice, a1: alice.primary, a2, bob, g };
}

/** Alice enrols on A1 keeping A2; everything settles. */
async function enrolled(world: World) {
  const setup = await aliceAndBob(world);
  const id = await setup.a1.engine.enrolPq({
    recoverySecret: SECRET,
    keepDeviceKeys: [keyOf(setup.a2)],
  });
  await settle(world);
  return { ...setup, id };
}

describe("E2EE engine: post-quantum device approval", () => {
  let report: jest.SpiedFunction<typeof pqEngine.reportPqKeyChange>;

  beforeEach(() => {
    report = jest.spyOn(pqEngine, "reportPqKeyChange");
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("enrols on A1 keeping A2: A2 is re-authorized, stays in chats, and Bob adds both (cases 1, 5)", async () => {
    const world = await createWorld();
    const { a1, a2, bob, g } = await aliceAndBob(world);
    const [a1Key, a2Key] = [keyOf(a1), keyOf(a2)];
    expect(leafKeys(bob.primary.engine, g)).toEqual(
      expect.arrayContaining([a1Key, a2Key])
    );
    // F1: every device announced its approval key and shows its code.
    for (const device of [a1, a2, bob.primary]) {
      expect(device.engine.getPqState()).toMatchObject({
        available: true,
        enrolled: false,
        thisDevice: { approved: false, canApprove: false },
      });
      expect(device.engine.getPqState().thisDevice.approvalCode).toMatch(
        /^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/
      );
      expect(deviceRecord(world, keyOf(device)).approval_public_key).toMatch(
        /^0x[0-9a-f]{64}$/
      );
    }

    const prompts = a1.signCalls;
    const progress: E2eePqProgress[] = [];
    const id = await a1.engine.enrolPq({
      recoverySecret: SECRET,
      keepDeviceKeys: [a2Key],
      onProgress: (step) => progress.push(step),
    });
    // One wallet prompt; this device's grant first, then A2's.
    expect(a1.signCalls).toBe(prompts + 1);
    expect(progress.at(-1)).toEqual({ done: 2, total: 2 });
    await settle(world);

    const record = await world.ds.handle("GET", "e2ee/profiles/alice/pq", {
      profileId: "bob",
    });
    expect(record.body.enrolment.id).toBe(id);
    expect(
      (record.body.grants as { device_key: string }[]).map(
        (grant) => grant.device_key
      )
    ).toEqual([a1Key, a2Key]);
    expect(a1.engine.getPqState()).toMatchObject({
      enrolled: true,
      enrolmentId: id,
      thisDevice: { approved: true, canApprove: true },
      pendingOwnDevices: [],
      reauthorization: null,
      needsAccept: [],
    });
    // A2 was re-authorized with its own approval key, so it approves too.
    expect(a2.engine.getPqState()).toMatchObject({
      enrolled: true,
      enrolmentId: id,
      thisDevice: { approved: true, canApprove: true },
    });
    // Nobody lost a device in the existing chat.
    for (const device of [a1, a2, bob.primary]) {
      expect(leafKeys(device.engine, g)).toEqual(
        expect.arrayContaining([a1Key, a2Key])
      );
    }
    expect(bob.primary.engine.getConversation(g)?.untrustedDevices).toEqual([]);

    // Case 5: Bob saw the enrolment first before any cutoff: pinned by
    // itself, and reported once as "enrolled".
    expect(ctxOf(bob.primary).device?.trust?.pqPins?.["alice"]).toEqual({
      enrolmentId: id,
      rootKeyHash: record.body.enrolment.root_key_hash,
    });
    const bobSaw = changesSeenBy(report, "bob");
    expect(bobSaw).toEqual([
      {
        profileId: "alice",
        kind: "enrolled",
        enrolmentId: id,
        rootKeyHash: record.body.enrolment.root_key_hash,
        at: record.body.enrolment.created_at,
      },
    ]);
    // The sibling pinned its own profile's enrolment the same way.
    expect(
      changesSeenBy(report, "alice").filter(
        (change) => change.profileId === "alice" && change.kind === "enrolled"
      ).length
    ).toBeGreaterThan(0);

    // Bob keeps adding both of Alice's devices to new chats.
    const later = await bob.primary.engine.createConversation({
      profileIds: ["alice"],
      kind: "group",
      name: "After enrolment",
    });
    await settle(world);
    expect(leafKeys(bob.primary.engine, later)).toEqual(
      expect.arrayContaining([a1Key, a2Key])
    );
    await bob.primary.engine.send(later, { text: "still both" });
    await settle(world);
    expect(texts(a2.engine.getMessages(later))).toEqual(["still both"]);
  });

  it("keeps a device registered after the enrolment out until a sibling approves its code (cases 2, 3)", async () => {
    const world = await createWorld();
    const { alice, a1, a2, bob, g } = await enrolled(world);
    // A3 reads along only through its siblings' self group.
    const a3 = await addSyncDevice(world, alice, false);
    await settle(world);
    const [a1Key, a3Key] = [keyOf(a1), keyOf(a3)];
    const wallet = alice.account.address.toLowerCase();

    // Neither A1 nor Bob adds it.
    for (const device of [a1, a2, bob.primary]) {
      expect(leafKeys(device.engine, g)).not.toContain(a3Key);
    }
    expect(a3.engine.getConversation(g)).toBeNull();
    expect(bob.primary.engine.getConversation(g)?.untrustedDevices).toEqual([
      { profileId: "alice", deviceKey: a3Key, wallet, reason: "pq-unapproved" },
    ]);
    expect(
      selfGroupRosters(world, "alice").every(
        (roster) => !roster.includes(a3Key)
      )
    ).toBe(true);
    expect(a1.engine.getPqState().pendingOwnDevices).toEqual([
      expect.objectContaining({ deviceKey: a3Key, platform: "web" }),
    ]);
    expect(
      a1.engine.getDevices().find((device) => device.deviceKey === a3Key)
    ).toMatchObject({ needsApproval: true });
    expect(a3.engine.getPqState()).toMatchObject({
      enrolled: true,
      thisDevice: { approved: false, canApprove: false },
    });
    // No "Add device" override; the owner's devices approve it.
    await expect(bob.primary.engine.trustDevice(a3Key)).rejects.toMatchObject({
      code: "E2EE_NOT_ALLOWED",
    });
    await expect(a1.engine.trustDevice(a3Key)).rejects.toMatchObject({
      code: "E2EE_NOT_ALLOWED",
    });
    // An unapproved device approves nothing and revokes no approved one
    // (v1.2, 10.4).
    await expect(
      a3.engine.approveOwnDevice("0000-0000-0000")
    ).rejects.toMatchObject({ code: "E2EE_PQ_CANNOT_APPROVE" });
    expect(
      a3.engine.getDevices().find((device) => device.deviceKey === a1Key)
        ?.canRevoke
    ).toBe(false);
    await expect(a3.engine.revokeDevice(a1Key)).rejects.toMatchObject({
      code: "E2EE_NOT_ALLOWED",
    });
    // The server leaves it out of a claim that does not check approvals.
    const claim = await world.ds.handle("POST", "e2ee/key-packages/claim", {
      profileId: "bob",
      body: {
        targets: [{ profile_id: "alice" }],
        claimer_device_key: keyOf(bob.primary),
      },
    });
    const claimed = (
      claim.body.results[0].key_packages as { device: { device_key: string } }[]
    ).map((item) => item.device.device_key);
    expect(claimed).toEqual(expect.arrayContaining([a1Key, keyOf(a2)]));
    expect(claimed).not.toContain(a3Key);

    // Case 3: a wrong or malformed code is refused, nothing is approved.
    const code = a3.engine.getPqState().thisDevice.approvalCode ?? "";
    expect(code).toMatch(/^[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/);
    const wrong = code.startsWith("0") ? "1111-1111-1111" : "0000-0000-0000";
    await expect(a1.engine.approveOwnDevice(wrong)).rejects.toMatchObject({
      code: "E2EE_PQ_CODE_NO_MATCH",
    });
    await expect(
      a1.engine.approveOwnDevice("not a code")
    ).rejects.toMatchObject({ code: "E2EE_PQ_CODE_NO_MATCH" });
    // Two pending devices with the same code cannot be told apart, so a
    // code that matches more than one approves none.
    const approvalKeyHash = keyHash(
      deviceRecord(world, a3Key).approval_public_key ?? ""
    );
    const candidate = { deviceKey: a3Key, approvalKeyHash };
    expect(matchApprovalCode(code, [candidate])).toBe(candidate);
    expect(matchApprovalCode(code, [candidate, { ...candidate }])).toBeNull();
    expect(a1.engine.getPqState().pendingOwnDevices).toHaveLength(1);

    // The right code (typed loosely) approves A3.
    await expect(
      a1.engine.approveOwnDevice(code.toLowerCase().replaceAll("-", " "))
    ).resolves.toBe(a3Key);
    await settle(world);
    world.clock.advance(96 * 60_000);
    await settle(world);
    expect(a1.engine.getPqState().pendingOwnDevices).toEqual([]);
    expect(a3.engine.getPqState().thisDevice).toMatchObject({
      approved: true,
      canApprove: true,
    });
    for (const device of [a1, bob.primary]) {
      expect(leafKeys(device.engine, g)).toContain(a3Key);
    }
    expect(a3.engine.getConversation(g)?.status).toBe("active");
    expect(bob.primary.engine.getConversation(g)?.untrustedDevices).toEqual([]);
    expect(
      selfGroupRosters(world, "alice").some((roster) => roster.includes(a3Key))
    ).toBe(true);
    await bob.primary.engine.send(g, { text: "hello A3" });
    await settle(world);
    expect(texts(a3.engine.getMessages(g))).toContain("hello A3");
  });

  it("approves a new device with the recovery code, and refuses a wrong one (case 4)", async () => {
    const world = await createWorld();
    const { alice, bob, g } = await enrolled(world);
    const a4 = await addDevice(world, alice);
    await settle(world);
    const a4Key = keyOf(a4);
    expect(leafKeys(bob.primary.engine, g)).not.toContain(a4Key);

    await expect(
      a4.engine.approveThisDeviceWithRecoveryCode(OTHER_SECRET)
    ).rejects.toMatchObject({ code: "E2EE_PQ_WRONG_RECOVERY_CODE" });
    expect(a4.engine.getPqState().thisDevice.approved).toBe(false);

    await a4.engine.approveThisDeviceWithRecoveryCode(SECRET);
    await settle(world);
    expect(a4.engine.getPqState().thisDevice).toMatchObject({
      approved: true,
      canApprove: true,
    });
    expect(leafKeys(bob.primary.engine, g)).toContain(a4Key);
    expect(a4.engine.getConversation(g)?.status).toBe("active");
  });

  it("warns of a reset and waits for the accept (case 6)", async () => {
    const world = await createWorld();
    world.ds.setPqWalletReset(true);
    const { alice, a1, a2, bob, g, id: first } = await enrolled(world);
    expect(
      ctxOf(bob.primary).device?.trust?.pqPins?.["alice"]?.enrolmentId
    ).toBe(first);

    // Alice puts both approved devices away and loses the recovery code;
    // after a quiet week a wallet-signed enrolment on a new device replaces
    // the old one. It keeps the phone (re-approved under the new key) and
    // revokes the laptop once it is approved itself.
    const [a1Key, a2Key] = [keyOf(a1), keyOf(a2)];
    stopDevice(world, a1);
    stopDevice(world, a2);
    world.clock.advance(8 * DAY);
    const a5 = await addDevice(world, alice);
    await settle(world);
    const a5Key = keyOf(a5);
    const second = await a5.engine.enrolPq({
      recoverySecret: OTHER_SECRET,
      keepDeviceKeys: [a2Key],
    });
    await settle(world);
    expect(second).not.toBe(first);
    expect(deviceRecord(world, a1Key).revoked_at).not.toBeNull();
    expect(a5.engine.getPqState().thisDevice.approved).toBe(true);

    // Bob: a key that differs from the pin waits for his accept.
    expect(bob.primary.engine.getPqState().needsAccept).toEqual([
      { profileId: "alice", reason: "replaced" },
    ]);
    expect(bob.primary.engine.getConversation(g)?.untrustedDevices).toEqual([
      {
        profileId: "alice",
        deviceKey: a5Key,
        wallet: alice.account.address.toLowerCase(),
        reason: "pq-new-key",
      },
    ]);
    expect(leafKeys(bob.primary.engine, g)).not.toContain(a5Key);
    expect(
      changesSeenBy(report, "bob").map((change) => [
        change.kind,
        change.enrolmentId,
      ])
    ).toEqual([
      ["enrolled", first],
      ["replaced", second],
    ]);
    // The pin stays until then.
    expect(
      ctxOf(bob.primary).device?.trust?.pqPins?.["alice"]?.enrolmentId
    ).toBe(first);

    await bob.primary.engine.acceptPqKey("alice");
    await settle(world);
    expect(
      ctxOf(bob.primary).device?.trust?.pqPins?.["alice"]?.enrolmentId
    ).toBe(second);
    expect(bob.primary.engine.getPqState().needsAccept).toEqual([]);
    expect(leafKeys(bob.primary.engine, g)).toContain(a5Key);
    // Accepting reports nothing new: the change was reported when seen.
    expect(changesSeenBy(report, "bob")).toHaveLength(2);
  });

  it("refuses a person with no enrolment after the cutoff, old devices too (case 7)", async () => {
    const world = await createWorld();
    world.ds.setPqVerify(fakePqVerify);
    const bob = await addUser(world, "bob");
    const carol = await addUser(world, "carol");
    const g = await bob.primary.engine.createConversation({
      profileIds: ["carol"],
      kind: "dm",
    });
    await settle(world);
    const c1Key = keyOf(carol.primary);

    world.ds.setPqCutoff(world.clock.now());
    // Past the /e2ee/me refresh and the record cache: everyone knows it.
    world.clock.advance(11 * 60_000);
    await settle(world);
    expect(bob.primary.engine.getPqState().cutoffAt).not.toBeNull();

    const c2 = await addDevice(world, carol);
    await settle(world);
    const c2Key = keyOf(c2);
    expect(bob.primary.engine.getConversation(g)?.untrustedDevices).toEqual([
      {
        profileId: "carol",
        deviceKey: c2Key,
        wallet: carol.account.address.toLowerCase(),
        reason: "pq-not-enrolled",
      },
    ]);
    // Not even Carol's own device adds it.
    expect(
      carol.primary.engine.getConversation(g)?.untrustedDevices
    ).toContainEqual(
      expect.objectContaining({ deviceKey: c2Key, reason: "pq-not-enrolled" })
    );
    await expect(bob.primary.engine.trustDevice(c2Key)).rejects.toMatchObject({
      code: "E2EE_NOT_ALLOWED",
    });
    await settle(world);
    for (const device of [bob.primary, carol.primary]) {
      expect(leafKeys(device.engine, g)).not.toContain(c2Key);
      // Existing leaves stay.
      expect(leafKeys(device.engine, g)).toContain(c1Key);
    }

    // C1, registered before the cutoff, is refused for new adds as well:
    // the engine does not trust it, and the server hands it to no claim
    // (and refuses it in roster_add, fake-delivery-pq.test.ts).
    await expect(
      deviceTrust(ctxOf(bob.primary), deviceRecord(world, c1Key))
    ).resolves.toBe("pq-not-enrolled");
    await expect(
      bob.primary.engine.createConversation({
        profileIds: ["carol"],
        kind: "group",
        name: "After the cutoff",
      })
    ).rejects.toMatchObject({ code: "E2EE_NO_DEVICES" });
  });

  it("does nothing post-quantum on a server without device approval (case 8)", async () => {
    const world = await createWorld();
    world.ds.setPqEnabled(false);
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bob");
    const g = await bob.primary.engine.createConversation({
      profileIds: ["alice"],
      kind: "dm",
    });
    await settle(world);
    const phone = await addDevice(world, alice);
    await settle(world);
    await bob.primary.engine.send(g, { text: "as before" });
    world.clock.advance(11 * 60_000);
    await settle(world);

    expect(texts(phone.engine.getMessages(g))).toEqual(["as before"]);
    expect(pqRequests(world)).toEqual([]);
    expect(alice.primary.engine.getPqState()).toMatchObject({
      available: false,
      enrolled: false,
      thisDevice: { approvalCode: null },
    });
    await expect(
      alice.primary.engine.enrolPq({
        recoverySecret: SECRET,
        keepDeviceKeys: [],
      })
    ).rejects.toMatchObject({ code: "E2EE_PQ_UNAVAILABLE" });
    await expect(
      alice.primary.engine.approveOwnDevice("0000-0000-0000")
    ).rejects.toMatchObject({ code: "E2EE_PQ_UNAVAILABLE" });
    expect(pqRequests(world)).toEqual([]);
  });

  it("resumes the re-authorization after an interruption (case 9)", async () => {
    const world = await createWorld();
    const { a1, a2, bob, g } = await aliceAndBob(world);
    const a2Key = keyOf(a2);
    // The connection drops after this device's own grant.
    let cut = false;
    await expect(
      a1.engine.enrolPq({
        recoverySecret: SECRET,
        keepDeviceKeys: [a2Key],
        onProgress: (step) => {
          if (step.done === 1 && !cut) {
            cut = true;
            world.ds.addFault({
              method: "POST",
              path: /^e2ee\/pq\/grants$/,
              status: 503,
              times: -1,
            });
          }
        },
      })
    ).rejects.toMatchObject({ status: 503 });
    expect(a1.engine.getPqState()).toMatchObject({
      enrolled: true,
      reauthorization: null,
    });
    await settle(world);
    expect(a2.engine.getPqState().thisDevice.approved).toBe(false);
    expect(a1.engine.getPqState().pendingOwnDevices).toEqual([
      expect.objectContaining({ deviceKey: a2Key }),
    ]);

    // Back online: the next pass after /e2ee/me signs what is left.
    world.ds.clearFaults();
    world.clock.advance(11 * 60_000);
    await settle(world);
    expect(a2.engine.getPqState().thisDevice).toMatchObject({
      approved: true,
      canApprove: true,
    });
    expect(a1.engine.getPqState().pendingOwnDevices).toEqual([]);
    expect(leafKeys(bob.primary.engine, g)).toContain(a2Key);
  });

  it("works end to end with the real SLH-DSA signer", async () => {
    const signer = new PqSigner({
      wasmBytes: new Uint8Array(
        readFileSync(join(process.cwd(), "public", PQ_WASM_MANIFEST.file))
      ),
      useWorker: false,
    });
    const world = await createWorld({ pqSigner: signer });
    world.ds.setPqVerify(slhDsaVerifierOf(signer));
    const alice = await addUser(world, "alice");
    const bob = await addUser(world, "bob");
    const g = await bob.primary.engine.createConversation({
      profileIds: ["alice"],
      kind: "dm",
    });
    await settle(world);
    // One SLH-DSA signature: this device's own grant.
    await alice.primary.engine.enrolPq({
      recoverySecret: SECRET,
      keepDeviceKeys: [],
    });
    await settle(world);
    const phone = await addDevice(world, alice);
    await settle(world);
    expect(leafKeys(bob.primary.engine, g)).not.toContain(keyOf(phone));
    // A second one: the root approves the phone.
    await phone.engine.approveThisDeviceWithRecoveryCode(SECRET);
    await settle(world);
    expect(phone.engine.getPqState().thisDevice.approved).toBe(true);
    expect(leafKeys(bob.primary.engine, g)).toContain(keyOf(phone));
  }, 180_000);
});
