/**
 * @jest-environment node
 *
 * Integration: real OpenMLS WASM + fake delivery service. Post-quantum
 * device approval as tightened by contract v1.3 (section 11) and the
 * frontend review of 2026-12-07: claims say `pq_aware` only to a server
 * that answers the pq fields; trust fails closed when that answer is
 * missing; the enrolling device pins only the record its wallet signed;
 * siblings renew each other's approvals and bind a late key with its code;
 * background signing runs only in the signing worker; re-authorization and
 * refusals; cached records without signatures; and E2EE_PQ_CHANGED reads
 * at most once a minute per person.
 */
import { seedLegacyRecord } from "./support/legacyPqRecord";
import { E2eeApiError } from "@/lib/e2ee/api-errors";
import type { ApiE2eePqEnrolment } from "@/lib/e2ee/api-types";
import { RetryableError } from "@/lib/e2ee/engine/errors";
import * as pqEngine from "@/lib/e2ee/engine/pq";
import { pqVerdict, readPqRecordBeforeNotice } from "@/lib/e2ee/engine/pq-pins";
import { deviceTrust, isTrustedMemberDevice } from "@/lib/e2ee/engine/trust";
import { keyHash, ZERO32 } from "@/lib/e2ee/pq/records";
import { createFakePqSigner, fakePqVerify } from "./support/fakePqSigner";
import {
  addUser,
  createWorld,
  settle,
  startDevice,
  stopDevice,
  texts,
  type World,
} from "./support/harness";
import {
  addSyncDevice,
  aliceAndBob,
  ctxOf,
  DAY,
  deviceRecord,
  enrolled,
  grantsOf,
  keyOf,
  leafKeys,
  SECRET,
  wake,
} from "./support/pqWorld";

jest.setTimeout(240_000);

const noop = (): Promise<void> => Promise.resolve();

/** POST e2ee/key-packages/claim bodies sent so far. */
const claimBodies = (handle: jest.SpyInstance): Record<string, unknown>[] =>
  (handle.mock.calls as [string, string, { body?: Record<string, unknown> }][])
    .filter(
      ([method, path]) =>
        method === "POST" && path === "e2ee/key-packages/claim"
    )
    .map(([, , input]) => input.body ?? {});

/** GET e2ee/profiles/{profileId}/pq requests `viewer` made. */
const recordReads = (world: World, viewer: string, profileId: string) =>
  world.ds.state.requests.filter(
    (request) =>
      request.method === "GET" &&
      request.path === `e2ee/profiles/${profileId}/pq` &&
      request.profileId === viewer
  ).length;

describe("E2EE engine: post-quantum device approval, contract v1.3", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe("pq_aware on key-package claims (B1, 11.2)", () => {
    it("claims without it from a server that refuses unknown fields, and with it once the pq fields are present", async () => {
      const world = await createWorld();
      // Backend main today: no pq fields, and Joi refuses unknown fields.
      world.ds.setPqEnabled(false);
      world.ds.setStrictClaimFields(true);
      const handle = jest.spyOn(world.ds, "handle");
      const alice = await addUser(world, "alice");
      const bob = await addUser(world, "bob");
      const g = await bob.primary.engine.createConversation({
        profileIds: ["alice"],
        kind: "dm",
      });
      await settle(world);
      const before = claimBodies(handle);
      expect(before.length).toBeGreaterThan(0);
      for (const body of before) {
        expect(body).not.toHaveProperty("pq_aware");
      }
      expect(leafKeys(bob.primary.engine, g)).toContain(keyOf(alice.primary));
      await bob.primary.engine.send(g, { text: "no pq here" });
      await settle(world);
      expect(texts(alice.primary.engine.getMessages(g))).toEqual([
        "no pq here",
      ]);
      expect(
        world.ds.state.requests.filter(
          (request) =>
            request.path === "e2ee/key-packages/claim" && request.status >= 400
        )
      ).toEqual([]);

      // The server learns device approval: the field is known now and sent.
      world.ds.setPqEnabled(true);
      world.clock.advance(11 * 60_000);
      await settle(world);
      expect(bob.primary.engine.getPqState().available).toBe(true);
      handle.mockClear();
      const later = await bob.primary.engine.createConversation({
        profileIds: ["alice"],
        kind: "group",
        name: "With pq",
      });
      await settle(world);
      const after = claimBodies(handle);
      expect(after.length).toBeGreaterThan(0);
      for (const body of after) {
        expect(body).toMatchObject({ pq_aware: true });
      }
      expect(leafKeys(bob.primary.engine, later)).toContain(
        keyOf(alice.primary)
      );
    });
  });

  describe("failing closed without the server's answer (B2, S1, 11.2, 11.3)", () => {
    it("never falls back to the wallet rule for a pinned person when the pq fields go away", async () => {
      const world = await createWorld();
      const { alice, a2, bob, g } = await enrolled(world);
      const carol = await addUser(world, "carol");
      // Bob has seen Carol, so her wallet is pinned by today's rule.
      await bob.primary.engine.createConversation({
        profileIds: ["carol"],
        kind: "dm",
      });
      await settle(world);
      const bobCtx = ctxOf(bob.primary);
      const pin = bobCtx.device?.trust?.pqPins?.["alice"];
      expect(pin).toBeDefined();
      expect(bobCtx.device?.trust?.pqServerSeen).toBe(true);
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(a2)))
      ).resolves.toBe("trusted");

      // A rolled-back server: GET /e2ee/me without the pq fields.
      world.ds.setPqEnabled(false);
      world.clock.advance(11 * 60_000);
      await settle(world);
      expect(bob.primary.engine.getPqState().available).toBe(false);
      // Approved under the pin, and signed by a pinned wallet: still not
      // trusted, since nothing can show the approval now.
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(a2)))
      ).resolves.toBe("pq-unapproved");
      expect(
        isTrustedMemberDevice(bobCtx, {
          profileId: "alice",
          deviceKey: keyOf(a2),
          wallet: alice.account.address,
        })
      ).toBe(false);
      // The pin and what Bob saw of the fields stay.
      expect(bobCtx.device?.trust?.pqPins?.["alice"]).toEqual(pin);
      expect(bobCtx.device?.trust?.pqServerSeen).toBe(true);
      // A person never pinned keeps the wallet rule before any cutoff.
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(carol.primary)))
      ).resolves.toBe("trusted");
      // Alice's new device is not added to the chat.
      const a3 = await addSyncDevice(world, alice);
      await settle(world);
      expect(leafKeys(bob.primary.engine, g)).not.toContain(keyOf(a3));
    });

    it("keeps the last cutoff it saw for people without a pin", async () => {
      const world = await createWorld();
      world.ds.setPqVerify(fakePqVerify);
      const bob = await addUser(world, "bob");
      const carol = await addUser(world, "carol");
      const cutoff = world.clock.now() + 60_000;
      world.ds.setPqCutoff(cutoff);
      world.clock.advance(11 * 60_000);
      await settle(world);
      const bobCtx = ctxOf(bob.primary);
      expect(bobCtx.device?.trust?.pqLastCutoffAt).toBe(cutoff);

      world.ds.setPqEnabled(false);
      world.clock.advance(11 * 60_000);
      await settle(world);
      expect(bob.primary.engine.getPqState().available).toBe(false);
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(carol.primary)))
      ).resolves.toBe("pq-not-enrolled");
    });

    it("waits for this run's first answer instead of trusting a pinned person's device", async () => {
      const world = await createWorld();
      const { a2, bob } = await enrolled(world);
      const carol = await addUser(world, "carol");
      await bob.primary.engine.createConversation({
        profileIds: ["carol"],
        kind: "dm",
      });
      await settle(world);
      const bobCtx = ctxOf(bob.primary);
      // As right after a reload, before GET /e2ee/me answered.
      bobCtx.pq.server = undefined;
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(a2)))
      ).rejects.toBeInstanceOf(RetryableError);
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(carol.primary)))
      ).resolves.toBe("trusted");
    });

    it("judges a pinned person with no cached record as not trusted, then reads it", async () => {
      const world = await createWorld();
      const { alice, a2, bob } = await enrolled(world);
      const bobCtx = ctxOf(bob.primary);
      const member = {
        profileId: "alice",
        deviceKey: keyOf(a2),
        wallet: alice.account.address,
      };
      expect(isTrustedMemberDevice(bobCtx, member)).toBe(true);
      bobCtx.pq.clear();
      expect(isTrustedMemberDevice(bobCtx, member)).toBe(false);
      // The check asked for the record in the background.
      await settle(world);
      expect(bobCtx.pq.snapshot("alice")).not.toBeNull();
      expect(isTrustedMemberDevice(bobCtx, member)).toBe(true);
    });

    it("reads the record of a person it never read, and keeps their unapproved device untrusted (5.5)", async () => {
      const world = await createWorld();
      const { alice } = await enrolled(world);
      // Registered after the enrolment: unapproved until a sibling approves it.
      const a3 = await addSyncDevice(world, alice);
      const dave = await addUser(world, "dave");
      await settle(world);
      const daveCtx = ctxOf(dave.primary);
      expect(daveCtx.pq.snapshot("alice")).toBeNull();
      const member = {
        profileId: "alice",
        deviceKey: keyOf(a3),
        wallet: alice.account.address,
      };
      // The first check has no record to judge by, and reads it.
      isTrustedMemberDevice(daveCtx, member);
      await settle(world);
      expect(daveCtx.pq.snapshot("alice")?.enrolment).not.toBeNull();
      expect(isTrustedMemberDevice(daveCtx, member)).toBe(false);
    });

    it("reads an added person's record before the joined notice, and says when it cannot", async () => {
      const world = await createWorld();
      await enrolled(world);
      const dave = await addUser(world, "dave");
      await settle(world);
      const daveCtx = ctxOf(dave.primary);
      expect(daveCtx.pq.snapshot("alice")).toBeNull();
      const api = dave.primary.options.api;
      const read = api.getProfilePq.bind(api);
      api.getProfilePq = () => Promise.reject(new Error("unavailable"));
      await expect(readPqRecordBeforeNotice(daveCtx, "alice")).resolves.toBe(
        false
      );
      api.getProfilePq = read;
      await expect(readPqRecordBeforeNotice(daveCtx, "alice")).resolves.toBe(
        true
      );
      expect(daveCtx.pq.snapshot("alice")?.enrolment).not.toBeNull();
      // Without the server's device-approval answer there is nothing to read.
      daveCtx.pq.server = null;
      daveCtx.pq.clear();
      await expect(readPqRecordBeforeNotice(daveCtx, "alice")).resolves.toBe(
        true
      );
    });

    it("marks a device added while its record can't be read here unverified, even after reading the person before they enrolled", async () => {
      const world = await createWorld();
      world.ds.setPqVerify(fakePqVerify);
      const alice = await addUser(world, "alice", { readSync: true });
      const a2 = await addSyncDevice(world, alice);
      const dave = await addUser(world, "dave");
      await settle(world);
      const g = await dave.primary.engine.createConversation({
        profileIds: ["alice"],
        kind: "dm",
      });
      await settle(world);
      world.clock.advance(96 * 60_000);
      await settle(world);
      const daveCtx = ctxOf(dave.primary);
      await daveCtx.pq.evaluate("alice", 0);
      expect(daveCtx.pq.snapshot("alice")?.enrolment).toBeNull();
      // From here Dave can't read Alice's record: his copy goes out of date.
      const api = dave.primary.options.api;
      api.getProfilePq = () => Promise.reject(new Error("unavailable"));
      await seedLegacyRecord(world, alice.primary, {
        recoverySecret: SECRET,
        keepDeviceKeys: [keyOf(a2)],
      });
      await settle(world);
      const a3 = await addSyncDevice(world, alice);
      await settle(world);
      const code = a3.engine.getPqState().thisDevice.approvalCode;
      expect(code).not.toBeNull();
      await alice.primary.engine.approveOwnDevice(code ?? "");
      await settle(world);
      world.clock.advance(96 * 60_000);
      await settle(world);
      expect(leafKeys(dave.primary.engine, g)).toContain(keyOf(a3));
      // Dave's record says "not enrolled", and is too old to stand in for
      // the read that failed: the joined notice says unverified.
      expect(daveCtx.pq.snapshot("alice")?.enrolment).toBeNull();
      const notice = dave.primary.engine
        .getMessages(g)
        .filter((m) => m.notice?.type === "device_added")
        .at(-1)?.notice;
      expect(notice?.unverified).toBe(true);
    });

    it("sends while its own record can't be read and one of its devices waits for approval", async () => {
      const world = await createWorld();
      const { alice, a1, bob, g } = await enrolled(world);
      // A device registered after the enrolment: it waits for approval.
      await addSyncDevice(world, alice);
      await settle(world);
      const a1Ctx = ctxOf(a1);
      a1Ctx.pq.invalidate("alice");
      a1.options.api.getProfilePq = () =>
        Promise.reject(new Error("unavailable"));
      await a1.engine.send(g, { text: "still sends" });
      await settle(world);
      expect(texts(bob.primary.engine.getMessages(g))).toContain("still sends");
    });

    it("takes a 404 for a person's record as a retry while 6529.io answers device approval", async () => {
      const world = await createWorld();
      const { a2, bob } = await enrolled(world);
      const bobCtx = ctxOf(bob.primary);
      bobCtx.pq.invalidate("alice");
      bob.primary.options.api.getProfilePq = () =>
        Promise.reject(new E2eeApiError({ message: "not found", status: 404 }));
      await expect(
        pqVerdict(bobCtx, "alice", keyOf(a2))
      ).rejects.toBeInstanceOf(RetryableError);
    });

    it("waits when a record it was told changed cannot be read again", async () => {
      const world = await createWorld();
      const { a2, bob } = await enrolled(world);
      const bobCtx = ctxOf(bob.primary);
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(a2)))
      ).resolves.toBe("trusted");
      // E2EE_PQ_CHANGED (or a revocation) marks the record stale, and the
      // read that follows fails.
      bobCtx.pq.invalidate("alice");
      const api = bob.primary.options.api;
      const read = api.getProfilePq.bind(api);
      api.getProfilePq = () => Promise.reject(new Error("unavailable"));
      await expect(
        deviceTrust(bobCtx, deviceRecord(world, keyOf(a2)))
      ).rejects.toBeInstanceOf(RetryableError);
      // Past its lifetime a record does not stand in for a failed read either.
      api.getProfilePq = read;
      await bobCtx.pq.evaluate("alice");
      world.clock.advance(31 * 60_000);
      api.getProfilePq = () => Promise.reject(new Error("unavailable"));
      await expect(
        pqVerdict(bobCtx, "alice", keyOf(a2))
      ).rejects.toBeInstanceOf(RetryableError);
      api.getProfilePq = read;
      await expect(pqVerdict(bobCtx, "alice", keyOf(a2))).resolves.toEqual({
        kind: "pinned",
        approved: true,
      });
    });

    it("ends an approval when its grant expires, inside the cached record's lifetime", async () => {
      const world = await createWorld();
      const { a2, bob, id } = await enrolled(world);
      const bobCtx = ctxOf(bob.primary);
      const expiresAt =
        (grantsOf(world, id, keyOf(a2)).at(-1)?.expires_at ?? 0) * 1000;
      expect(expiresAt).toBeGreaterThan(world.clock.now());
      // Read five minutes before the grant expires...
      world.clock.advance(expiresAt - world.clock.now() - 5 * 60_000);
      bobCtx.pq.invalidate("alice");
      await bobCtx.pq.evaluate("alice");
      await expect(pqVerdict(bobCtx, "alice", keyOf(a2))).resolves.toEqual({
        kind: "pinned",
        approved: true,
      });
      // ...and judged ten minutes later from the same cached record.
      world.clock.advance(10 * 60_000);
      await expect(pqVerdict(bobCtx, "alice", keyOf(a2))).resolves.toEqual({
        kind: "pinned",
        approved: false,
      });
    });

    it("trusts none of a person's devices when their listed enrolment fails its wallet check", async () => {
      const world = await createWorld();
      const { a1 } = await enrolled(world);
      // Carol has never read Alice's record, so nothing is pinned for her.
      const carol = await addUser(world, "carol");
      await settle(world);
      const enrolment = (
        world.ds.state["pqEnrolments"] as Map<string, ApiE2eePqEnrolment>
      ).get("alice");
      if (!enrolment) throw new Error("alice is not enrolled");
      // A signature that recovers to another address.
      const signature = enrolment.wallet_signature;
      enrolment.wallet_signature = `${signature.slice(0, 10)}${
        signature[10] === "0" ? "1" : "0"
      }${signature.slice(11)}`;
      const carolCtx = ctxOf(carol.primary);
      carolCtx.pq.invalidate("alice");
      await expect(
        deviceTrust(carolCtx, deviceRecord(world, keyOf(a1)))
      ).resolves.toBe("pq-unapproved");
      expect(carolCtx.pq.snapshot("alice")?.enrolmentRejected).toBe(true);
    });
  });

  describe("the enrolling device's own pin (S2)", () => {
    it.each([
      [
        "id",
        (record: ApiE2eePqEnrolment) => ({
          ...record,
          id: `0x${"ab".repeat(32)}`,
        }),
      ],
      [
        "root key hash",
        (record: ApiE2eePqEnrolment) => ({
          ...record,
          root_key_hash: `0x${"cd".repeat(32)}`,
        }),
      ],
    ])(
      "refuses a response whose %s differs from what the wallet signed",
      async (_field, forge) => {
        const world = await createWorld();
        const { a1, a2 } = await aliceAndBob(world);
        const create = world.ds.importLegacyPqRecord.bind(world.ds);
        let forged: ApiE2eePqEnrolment | null = null;
        world.ds.importLegacyPqRecord = async (profile, body) => {
          forged = forge(await create(profile, body));
          return forged;
        };
        await expect(
          seedLegacyRecord(world, a1, {
            recoverySecret: SECRET,
            keepDeviceKeys: [keyOf(a2)],
          })
        ).rejects.toMatchObject({ code: "E2EE_PQ_BAD_RESPONSE" });
        const shown = forged as ApiE2eePqEnrolment | null;
        expect(shown).not.toBeNull();
        // Whatever this device pinned (the server's own record, read
        // afterwards), it is not the answer that differed.
        expect(ctxOf(a1).device?.trust?.pqPins?.["alice"]).not.toEqual({
          enrolmentId: shown?.id,
          rootKeyHash: shown?.root_key_hash,
        });
      }
    );
  });

  describe("renewal by any device with a bound key, in the worker only (S4a, S3, 11.4, 11.8)", () => {
    it("renews a sibling's approval keeping its key, once, and waits for Sign now without a worker", async () => {
      const signer = createFakePqSigner();
      const world = await createWorld({ pqSigner: signer });
      const { a1, a2, id } = await enrolled(world);
      const [a1Key, a2Key] = [keyOf(a1), keyOf(a2)];
      const code = a2.engine.getPqState().thisDevice.approvalCode ?? "";
      await a1.engine.approveOwnDevice(code);
      await settle(world);
      const a2Grant = grantsOf(world, id, a2Key).at(-1);
      expect(a2Grant?.approval_key_hash).not.toBe(ZERO32);
      const a1Grant = grantsOf(world, id, a1Key).at(-1);
      expect(a1Grant).toBeDefined();
      // Within the last 14 days of the 180.
      world.clock.advance(170 * DAY);

      // No signing worker here: nothing is signed in the background.
      signer.setWorker(false);
      const signedBefore = signer.signatures();
      await pqEngine.runPqBackground(ctxOf(a2), noop);
      expect(signer.signatures()).toBe(signedBefore);
      expect(grantsOf(world, id, a1Key)).toHaveLength(1);
      expect(a2.engine.getPqState().signingWaits).toBe(true);

      // With the worker, A2 renews A1's approval and its own.
      signer.setWorker(true);
      await pqEngine.runPqBackground(ctxOf(a2), noop);
      const renewed = grantsOf(world, id, a1Key);
      expect(renewed).toHaveLength(2);
      expect(renewed[1]).toMatchObject({
        approval_key_hash: a1Grant?.approval_key_hash,
        signer_key_hash: a2Grant?.approval_key_hash,
      });
      expect(renewed[1]?.expires_at).toBeGreaterThan(
        a1Grant?.expires_at ?? Number.POSITIVE_INFINITY
      );
      expect(grantsOf(world, id, a2Key)).toHaveLength(3);
      expect(a2.engine.getPqState().signingWaits).toBe(false);

      // A1 reads the record again first and leaves both alone.
      await pqEngine.runPqBackground(ctxOf(a1), noop);
      expect(grantsOf(world, id, a1Key)).toHaveLength(2);
      expect(grantsOf(world, id, a2Key)).toHaveLength(3);
    });

    it("signs in the page what waited, on Sign now", async () => {
      const signer = createFakePqSigner();
      const world = await createWorld({ pqSigner: signer });
      const { a1, id } = await enrolled(world);
      world.clock.advance(170 * DAY);
      signer.setWorker(false);
      await pqEngine.runPqBackground(ctxOf(a1), noop);
      expect(a1.engine.getPqState().signingWaits).toBe(true);
      const backgroundBefore = signer.backgroundSignatures();
      await a1.engine.finishPqSigning();
      expect(grantsOf(world, id, keyOf(a1))).toHaveLength(2);
      expect(signer.backgroundSignatures()).toBe(backgroundBefore);
      expect(a1.engine.getPqState().signingWaits).toBe(false);
    });

    it("makes this device's approval key in the background only in the worker, and on Sign now without one", async () => {
      const signer = createFakePqSigner();
      const world = await createWorld({ pqSigner: signer });
      const { alice } = await enrolled(world);
      // A new device in a browser where the signing worker can't run.
      signer.setWorker(false);
      const a3 = await addSyncDevice(world, alice);
      await settle(world);
      expect(a3.engine.getPqState().thisDevice.approvalCode).toBeNull();
      expect(a3.engine.getPqState().signingWaits).toBe(true);
      await a3.engine.finishPqSigning();
      expect(a3.engine.getPqState().thisDevice.approvalCode).not.toBeNull();
      expect(a3.engine.getPqState().signingWaits).toBe(false);
    });

    it("keeps an approved device's key across a reload without a worker", async () => {
      const signer = createFakePqSigner();
      const world = await createWorld({ pqSigner: signer });
      const { alice, a1, a2 } = await enrolled(world);
      const code = a2.engine.getPqState().thisDevice.approvalCode ?? "";
      await a1.engine.approveOwnDevice(code);
      await settle(world);
      signer.setWorker(false);
      stopDevice(world, a2);
      const reloaded = await startDevice(world, "alice", alice.account, {
        storage: a2.storage,
        enroll: false,
      });
      await settle(world);
      expect(reloaded.engine.getPqState().thisDevice.canApprove).toBe(true);
      expect(reloaded.engine.getPqState().signingWaits).toBe(false);
    });

    it("shows no waiting signatures when nothing is due", async () => {
      const signer = createFakePqSigner({ worker: false });
      const world = await createWorld({ pqSigner: signer });
      const { a1 } = await enrolled(world);
      await pqEngine.runPqBackground(ctxOf(a1), noop);
      expect(a1.engine.getPqState().signingWaits).toBe(false);
    });
  });

  describe("binding a key later (S4b, 11.5)", () => {
    it("finishes a device approved before it announced its key with its code, and renews it as ZERO32 until then", async () => {
      const world = await createWorld();
      world.ds.setPqVerify(fakePqVerify);
      const alice = await addUser(world, "alice", { readSync: true });
      await settle(world);
      // A2's announcements fail until the enrolment is done.
      world.ds.addFault({
        method: "POST",
        path: /\/pq-key$/,
        status: 503,
        times: -1,
      });
      const a2 = await addSyncDevice(world, alice);
      await settle(world);
      const a1 = alice.primary;
      const [a1Key, a2Key] = [keyOf(a1), keyOf(a2)];
      const { enrolmentId: id } = await seedLegacyRecord(world, a1, {
        recoverySecret: SECRET,
        keepDeviceKeys: [a2Key],
      });
      expect(grantsOf(world, id, a2Key)[0]?.approval_key_hash).toBe(ZERO32);
      world.ds.clearFaults();
      world.clock.advance(11 * 60_000);
      await settle(world);
      const announced = deviceRecord(world, a2Key).approval_public_key;
      expect(announced).toMatch(/^0x[0-9a-f]{64}$/);

      // A2: approved, but its approval names no key of its own yet.
      expect(a2.engine.getPqState().thisDevice).toMatchObject({
        approved: true,
        canApprove: false,
        needsKeyBinding: true,
      });
      expect(a1.engine.getPqState().unboundOwnDevices).toEqual([
        expect.objectContaining({ deviceKey: a2Key }),
      ]);
      expect(a1.engine.getPqState().pendingOwnDevices).toEqual([]);

      // A renewal keeps naming no key (11.4).
      world.clock.advance(170 * DAY);
      await pqEngine.runPqBackground(ctxOf(a1), noop);
      const renewed = grantsOf(world, id, a2Key);
      expect(renewed).toHaveLength(2);
      expect(renewed[1]?.approval_key_hash).toBe(ZERO32);
      expect(grantsOf(world, id, a1Key)).toHaveLength(2);

      // Its code, typed on A1, binds its key (11.5).
      const code = a2.engine.getPqState().thisDevice.approvalCode ?? "";
      await expect(a1.engine.approveOwnDevice(code)).resolves.toBe(a2Key);
      expect(grantsOf(world, id, a2Key).at(-1)?.approval_key_hash).toBe(
        keyHash(announced ?? "")
      );
      ctxOf(a2).pq.invalidate("alice");
      await pqEngine.refreshPqProfile(ctxOf(a2), "alice");
      expect(a2.engine.getPqState().thisDevice).toMatchObject({
        approved: true,
        canApprove: true,
        needsKeyBinding: false,
      });
      expect(a1.engine.getPqState().unboundOwnDevices).toEqual([]);
    });
  });

  describe("reporting key changes (S4c)", () => {
    it("remembers a key change as reported only once the notices took it", async () => {
      const report = jest
        .spyOn(pqEngine, "reportPqKeyChange")
        .mockResolvedValue(false);
      const world = await createWorld();
      const { bob, id } = await enrolled(world);
      expect(report).toHaveBeenCalledWith(
        ctxOf(bob.primary),
        expect.objectContaining({ profileId: "alice", enrolmentId: id })
      );
      // A failed handoff leaves the notice pending.
      expect(
        ctxOf(bob.primary).device?.trust?.pqSeen?.["alice"]
      ).toBeUndefined();

      report.mockResolvedValue(true);
      const carol = await addUser(world, "carol");
      await carol.primary.engine.createConversation({
        profileIds: ["alice"],
        kind: "dm",
      });
      await settle(world);
      expect(ctxOf(carol.primary).device?.trust?.pqSeen?.["alice"]).toBe(id);
    });
  });

  describe("re-authorization (S6, S7)", () => {
    it("stops and says so when 6529.io refuses this device's own approval", async () => {
      const world = await createWorld();
      const { a1, a2 } = await aliceAndBob(world);
      world.ds.addFault({
        method: "POST",
        path: /^e2ee\/pq\/grants$/,
        status: 400,
        code: "E2EE_BAD_PQ_GRANT",
        times: 1,
      });
      await expect(
        seedLegacyRecord(world, a1, {
          recoverySecret: SECRET,
          keepDeviceKeys: [keyOf(a2)],
        })
      ).rejects.toMatchObject({ code: "E2EE_PQ_SELF_REFUSED" });
      expect(a1.engine.getPqState()).toMatchObject({
        enrolled: true,
        thisDevice: { approved: false },
      });
      // Nothing was signed for A2 with a key that binds nothing.
      expect(a2.engine.getPqState().thisDevice.approved).toBe(false);
    });

    it("counts another device's refusal and goes on", async () => {
      const world = await createWorld();
      const { alice, a1, a2 } = await aliceAndBob(world);
      const a3 = await addSyncDevice(world, alice);
      await settle(world);
      const [a2Key, a3Key] = [keyOf(a2), keyOf(a3)];
      const api = a1.options.api;
      const create = api.createPqGrant.bind(api);
      api.createPqGrant = (body) => {
        if (body.grant.device_key === a2Key) {
          world.ds.addFault({
            method: "POST",
            path: /^e2ee\/pq\/grants$/,
            status: 400,
            code: "E2EE_BAD_PQ_GRANT",
            times: 1,
          });
        }
        return create(body);
      };
      const result = await seedLegacyRecord(world, a1, {
        recoverySecret: SECRET,
        keepDeviceKeys: [a2Key, a3Key],
      });
      expect(result.refused).toBe(1);
      expect(grantsOf(world, result.enrolmentId, a2Key)).toEqual([]);
      expect(grantsOf(world, result.enrolmentId, a3Key)).toHaveLength(1);
      await settle(world);
      expect(a1.engine.getPqState().thisDevice.approved).toBe(true);
      expect(a3.engine.getPqState().thisDevice.approved).toBe(true);
    });

    it("reads the record again before each signature and skips a device a sibling approved meanwhile", async () => {
      const world = await createWorld();
      const { alice, a1, a2 } = await aliceAndBob(world);
      const a3 = await addSyncDevice(world, alice);
      const a4 = await addSyncDevice(world, alice);
      await settle(world);
      const siblings = [a2, a3, a4];
      const keys = siblings.map(keyOf);
      // The connection drops after A1's grant and one sibling's.
      let cut = false;
      const { enrolmentId: id } = await seedLegacyRecord(world, a1, {
        recoverySecret: SECRET,
        keepDeviceKeys: keys,
        onProgress: (step) => {
          if (step.done === 2 && !cut) {
            cut = true;
            world.ds.addFault({
              method: "POST",
              path: /^e2ee\/pq\/grants$/,
              status: 503,
              times: -1,
            });
          }
        },
      }).then(
        () => {
          throw new Error("expected the cut");
        },
        () => ({ enrolmentId: ctxOf(a1).pq.server?.enrolmentId ?? "" })
      );
      // Everything settles while the connection is still down.
      await settle(world);
      world.ds.clearFaults();
      const approved = siblings.filter(
        (device) => grantsOf(world, id, keyOf(device)).length > 0
      );
      const [first, second] = keys
        .filter((key) => grantsOf(world, id, key).length === 0)
        .sort();
      expect(approved).toHaveLength(1);
      if (!first || !second || !approved[0]) throw new Error("setup");
      const sibling = approved[0];
      // Past the enrolling device's 10 minutes, the approved sibling may
      // sign the rest too.
      world.clock.advance(11 * 60_000);
      // While A1 signs the first of the two, the sibling signs both.
      const api = a1.options.api;
      const create = api.createPqGrant.bind(api);
      let raced = false;
      api.createPqGrant = async (body) => {
        if (!raced && body.grant.device_key === first) {
          raced = true;
          await pqEngine.runPqBackground(ctxOf(sibling), noop);
        }
        return create(body);
      };
      await pqEngine.runPqBackground(ctxOf(a1), noop);
      expect(raced).toBe(true);
      expect(grantsOf(world, id, first).length).toBeGreaterThan(0);
      // A1 read the record before the second and left it to the sibling.
      expect(grantsOf(world, id, second)).toHaveLength(1);
    });
  });

  describe("cached records and E2EE_PQ_CHANGED (S9)", () => {
    it("keeps no grant signatures in cached records", async () => {
      const world = await createWorld();
      const { bob } = await enrolled(world);
      const record = ctxOf(bob.primary).pq.snapshot("alice");
      expect(record?.profile.grants.length).toBeGreaterThan(0);
      for (const grant of record?.profile.grants ?? []) {
        expect(grant.signature).toBe("");
      }
      for (const grant of record?.validity.latestValidGrants.values() ?? []) {
        expect(grant.signature).toBe("");
      }
      expect(record?.validity.approved.size).toBe(2);
    });

    it("reads a person's record at most once a minute for events, and again before an add", async () => {
      const world = await createWorld();
      const { a2, bob } = await enrolled(world);
      const change = { type: "E2EE_PQ_CHANGED", data: { profile_id: "alice" } };
      // Every device of Alice is in the chat: maintenance reads nothing.
      world.clock.advance(31 * 60_000);
      await settle(world);
      let before = recordReads(world, "bob", "alice");
      await bob.primary.engine.sync();
      await settle(world);
      expect(recordReads(world, "bob", "alice")).toBe(before);

      // A burst of events costs one read.
      const times: number[] = [];
      const api = bob.primary.options.api;
      const read = api.getProfilePq.bind(api);
      api.getProfilePq = (profileId, signal) => {
        if (profileId === "alice") times.push(world.clock.now());
        return read(profileId, signal);
      };
      before = recordReads(world, "bob", "alice");
      for (let i = 0; i < 20; i += 1) {
        wake(world, "bob", change);
      }
      await settle(world);
      expect(recordReads(world, "bob", "alice")).toBe(before + 1);

      // The next event's read waits for the minute after that one.
      wake(world, "bob", change);
      await settle(world);
      expect(times).toHaveLength(2);
      // (A minute on the event clock, give or take the read's own steps.)
      expect((times[1] ?? 0) - (times[0] ?? 0)).toBeGreaterThan(50_000);

      // An add decision after an event reads the record first, even inside
      // the minute; the event's own read then finds it fresh.
      before = recordReads(world, "bob", "alice");
      wake(world, "bob", change);
      await deviceTrust(ctxOf(bob.primary), deviceRecord(world, keyOf(a2)));
      expect(recordReads(world, "bob", "alice")).toBe(before + 1);
      await settle(world);
      expect(recordReads(world, "bob", "alice")).toBe(before + 1);
    });
  });
});
