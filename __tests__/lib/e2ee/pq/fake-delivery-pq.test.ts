/**
 * @jest-environment node
 *
 * The fake delivery service's post-quantum device approval routes
 * (D258(b), contract v1.1 sections 2-4, 6 and 7), driven with the shared
 * vectors: approval-key announcements, the enrolment, KeyGrant v3, the
 * profile's pq record, claims, roster adds after the cutoff and resets.
 */
import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign as signEd25519,
  type KeyObject,
} from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { keccak256 } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import type {
  ApiE2eeDevice,
  ApiE2eePqEnrolmentFields,
  ApiE2eePqGrantFields,
} from "@/lib/e2ee/api-types";
import {
  announcementDigest,
  buildEnrolmentFields,
  buildEnrolmentTypedData,
  keyHash,
} from "@/lib/e2ee/pq/records";
import { PqSigner } from "@/lib/e2ee/pq/signer";
import { slhDsaVerifierOf } from "@/lib/e2ee/pq/validity";
import { PQ_WASM_MANIFEST } from "@/lib/e2ee/pq/wasm";
import {
  createFakeApiClient,
  createFakeDeliveryService,
  entryDigest,
  grantTypedData,
  revokeDigest,
  type FakeDeliveryService,
} from "@/tests/support/e2ee/fakeDeliveryService.cjs";

interface VectorGrant {
  fields: ApiE2eePqGrantFields;
  id: string;
  signer_public_key: string;
  signature: string;
}

interface Vectors {
  keys: Record<string, string> & {
    devices: { ed25519_seed: string; device_key: string }[];
  };
  enrolment: {
    fields: ApiE2eePqEnrolmentFields;
    device_keys: string[];
    id: string;
    wallet_signature: string;
  };
  grants: VectorGrant[];
  invalid_grants: VectorGrant[];
  announcements: {
    device_key: string;
    approval_public_key: string;
    signature: string;
  }[];
}

const vectors = JSON.parse(
  readFileSync(
    join(process.cwd(), "__tests__/fixtures/e2ee-pq-vectors.json"),
    "utf8"
  )
) as Vectors;

const key = (name: string): string => {
  const value = vectors.keys[name];
  if (typeof value !== "string") throw new Error(`no key ${name}`);
  return value;
};

const at = <T>(list: readonly T[], index: number): T => {
  const item = list[index];
  if (item === undefined) throw new Error(`no item ${index}`);
  return item;
};

const signer = new PqSigner({
  wasmBytes: new Uint8Array(
    readFileSync(join(process.cwd(), "public", PQ_WASM_MANIFEST.file))
  ),
  useWorker: false,
});

const PROFILE = vectors.enrolment.fields.profile;
const WALLET = privateKeyToAccount(key("wallet_private_key") as `0x${string}`);
const SUITE = 0x4e;
const PKCS8_ED25519 = "302e020100300506032b657004220420";

interface Ed25519Device {
  readonly deviceKey: string;
  readonly privateKey: KeyObject;
}

function ed25519FromSeed(seedHex: string): Ed25519Device {
  const privateKey = createPrivateKey({
    key: Buffer.from(`${PKCS8_ED25519}${seedHex.slice(2)}`, "hex"),
    format: "der",
    type: "pkcs8",
  });
  const jwk = createPublicKey(privateKey).export({ format: "jwk" });
  return {
    deviceKey: `0x${Buffer.from(jwk.x ?? "", "base64url").toString("hex")}`,
    privateKey,
  };
}

function freshEd25519(): Ed25519Device {
  const { privateKey, publicKey } = generateKeyPairSync("ed25519");
  const jwk = publicKey.export({ format: "jwk" });
  return {
    deviceKey: `0x${Buffer.from(jwk.x ?? "", "base64url").toString("hex")}`,
    privateKey,
  };
}

const signDigest = (device: Ed25519Device, digest: string): string =>
  `0x${signEd25519(null, Buffer.from(digest.slice(2), "hex"), device.privateKey).toString("hex")}`;

const [DEV1, DEV2, DEV3] = vectors.keys.devices.map((device) =>
  ed25519FromSeed(device.ed25519_seed)
) as [Ed25519Device, Ed25519Device, Ed25519Device];

const vectorGrant = (index: number) => {
  const grant = at(vectors.grants, index);
  return {
    grant: grant.fields,
    signer_public_key: grant.signer_public_key,
    signature: grant.signature,
  };
};

describe("fake delivery service: post-quantum device approval", () => {
  let clock: number;
  let ds: FakeDeliveryService;
  let events: { type: string; data: unknown }[];

  const call = async (
    method: string,
    path: string,
    body?: unknown,
    profileId = PROFILE
  ) => ds.handle(method, path, { profileId, body });

  const ok = async (method: string, path: string, body?: unknown) => {
    const response = await call(method, path, body);
    if (response.status !== 200) {
      throw new Error(
        `${path}: ${response.status} ${JSON.stringify(response.body)}`
      );
    }
    return response.body;
  };

  async function register(device: Ed25519Device): Promise<void> {
    const issuedAt = Math.floor(clock / 1000);
    const grant = {
      version: 2,
      wallet: WALLET.address.toLowerCase(),
      device_key: device.deviceKey,
      ciphersuite: SUITE,
      ciphersuites: [SUITE],
      issued_at: issuedAt,
      expires_at: Math.floor(issuedAt / 60) * 60 + 15_552_000,
      origin: "6529.io",
    };
    const walletSignature = await WALLET.signTypedData(
      grantTypedData(grant) as Parameters<typeof WALLET.signTypedData>[0]
    );
    await ok("POST", "e2ee/devices", {
      grant,
      wallet_signature: walletSignature,
      platform: "web",
    });
    // Two one-time KeyPackages of the suite (only their first bytes count).
    const data = Buffer.from([
      0,
      1,
      0,
      SUITE,
      ...new Array(60).fill(7),
    ]).toString("base64");
    await ok("POST", `e2ee/devices/${device.deviceKey}/key-packages`, {
      key_packages: [
        { data, last_resort: false, expires_at: issuedAt + 30 * 86_400 },
        { data, last_resort: false, expires_at: issuedAt + 30 * 86_400 },
      ],
    });
  }

  async function announce(index: number): Promise<void> {
    const announcement = at(vectors.announcements, index);
    await ok("POST", `e2ee/devices/${announcement.device_key}/pq-key`, {
      approval_public_key: announcement.approval_public_key,
      signature: announcement.signature,
    });
  }

  const enrolmentBody = () => ({
    enrolment: vectors.enrolment.fields,
    device_keys: vectors.enrolment.device_keys,
    wallet_signature: vectors.enrolment.wallet_signature,
  });

  /** Another wallet-signed enrolment of the same devices, issued now. */
  async function secondEnrolmentBody() {
    const { fields, deviceKeys } = buildEnrolmentFields({
      wallet: WALLET.address,
      profile: PROFILE,
      rootKeyHash: key("approval_2_key_hash"),
      controlKeyHash: key("approval_1_key_hash"),
      deviceKeys: vectors.enrolment.device_keys,
      issuedAtSeconds: Math.floor(clock / 1000),
    });
    return {
      enrolment: fields,
      device_keys: deviceKeys,
      wallet_signature: await WALLET.signTypedData(
        buildEnrolmentTypedData(fields)
      ),
    };
  }

  const claim = async (pqAware?: boolean) => {
    const body = await ok("POST", "e2ee/key-packages/claim", {
      targets: [{ profile_id: PROFILE }],
      claimer_device_key: DEV1.deviceKey,
      ciphersuite: SUITE,
      ...(pqAware === undefined ? {} : { pq_aware: pqAware }),
    });
    return (body.results[0].key_packages as { device: ApiE2eeDevice }[]).map(
      (item) => item.device.device_key
    );
  };

  /** A commit at the group's epoch adding `deviceKey`, signed by its commit key. */
  async function commitAdding(
    group: string,
    commitKey: Ed25519Device,
    deviceKey: string
  ) {
    const data = Buffer.alloc(2048);
    const entryHash = keccak256(data);
    const epochCommitment = `0x${"ec".repeat(32)}`;
    const nextCommitKey = freshEd25519().deviceKey;
    const digest = entryDigest(
      group,
      0,
      "commit",
      entryHash,
      epochCommitment,
      nextCommitKey,
      data.length
    );
    return call("POST", `e2ee/groups/${group}/entries`, {
      kind: "commit",
      epoch: 0,
      data: data.toString("base64"),
      entry_hash: entryHash,
      epoch_commitment: epochCommitment,
      next_commit_key: nextCommitKey,
      signature: signDigest(commitKey, digest),
      sender_device_key: DEV1.deviceKey,
      roster_add: [deviceKey],
    });
  }

  beforeEach(async () => {
    clock = vectors.enrolment.fields.issued_at * 1000 + 5_000;
    ds = createFakeDeliveryService({
      legacyPqApi: true,
      now: () => clock,
      pqVerify: slhDsaVerifierOf(signer),
    });
    events = [];
    ds.subscribe(PROFILE, (event) => events.push(event));
    for (const device of [DEV1, DEV2, DEV3]) {
      await register(device);
    }
  });

  it("starts with no enrolment and no cutoff", async () => {
    const me = await ok("GET", "e2ee/me");
    expect(me).toMatchObject({ pq_cutoff_at: null, pq_enrolment_id: null });
    expect(
      (me.devices as ApiE2eeDevice[]).map((d) => [d.approval_public_key, d.pq])
    ).toEqual([
      [null, null],
      [null, null],
      [null, null],
    ]);
    const pq = await ok("GET", `e2ee/profiles/${PROFILE}/pq`);
    expect(pq).toMatchObject({
      profile_id: PROFILE,
      enrolment: null,
      previous_enrolments: [],
      grants: [],
      cutoff_at: null,
    });
  });

  describe("approval-key announcements", () => {
    it("stores the key once; the same again is idempotent", async () => {
      await announce(0);
      await announce(0);
      const device = await ok("GET", `e2ee/devices/${DEV1.deviceKey}`);
      expect(device.approval_public_key).toBe(key("approval_1_public_key"));
      // No signatures in device listings; the pq record carries it.
      expect(JSON.stringify(device)).not.toContain(
        at(vectors.announcements, 0).signature.slice(2, 20)
      );
      const pq = await ok("GET", `e2ee/profiles/${PROFILE}/pq`);
      expect(
        pq.devices.find(
          (d: { device_key: string }) => d.device_key === DEV1.deviceKey
        )
      ).toEqual({
        device_key: DEV1.deviceKey,
        created_at: clock,
        revoked_at: null,
        approval_public_key: key("approval_1_public_key"),
        approval_key_signature: at(vectors.announcements, 0).signature,
      });
    });

    it("refuses another key (409) and a bad signature (400)", async () => {
      await announce(0);
      const otherKey = key("approval_2_public_key");
      const response = await call(
        "POST",
        `e2ee/devices/${DEV1.deviceKey}/pq-key`,
        {
          approval_public_key: otherKey,
          signature: signDigest(
            DEV1,
            announcementDigest(DEV1.deviceKey, keyHash(otherKey))
          ),
        }
      );
      expect(response).toMatchObject({
        status: 409,
        body: { code: "E2EE_PQ_CONFLICT", reason: "approval_key_announced" },
      });
      const forged = await call(
        "POST",
        `e2ee/devices/${DEV2.deviceKey}/pq-key`,
        {
          approval_public_key: otherKey,
          signature: at(vectors.announcements, 0).signature,
        }
      );
      expect(forged).toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_SIGNATURE" },
      });
    });
  });

  describe("enrolment", () => {
    // The enrolling device (the control key's) announced its key first.
    beforeEach(async () => {
      await announce(0);
    });

    it("stores the vector enrolment and reports it", async () => {
      const record = await ok("POST", "e2ee/pq/enrolments", enrolmentBody());
      expect(record).toMatchObject({
        id: vectors.enrolment.id,
        profile_id: PROFILE,
        device_keys: vectors.enrolment.device_keys,
        device_set: vectors.enrolment.fields.device_set,
        verified_via: "eoa",
        created_at: clock,
        reset_of: null,
      });
      await expect(
        ok("POST", "e2ee/pq/enrolments", enrolmentBody())
      ).resolves.toEqual(record);
      await expect(ok("GET", "e2ee/me")).resolves.toMatchObject({
        pq_enrolment_id: vectors.enrolment.id,
      });
      await Promise.resolve();
      expect(events).toContainEqual({
        type: "E2EE_PQ_CHANGED",
        data: { profile_id: PROFILE },
      });
    });

    it.each<
      [string, (body: ReturnType<typeof enrolmentBody>) => unknown, string]
    >([
      [
        "another profile's",
        (body) => ({
          ...body,
          enrolment: { ...body.enrolment, profile: "other" },
        }),
        "profile",
      ],
      [
        "a device set other than its keys",
        (body) => ({ ...body, device_keys: body.device_keys.slice(1) }),
        "device_set",
      ],
      [
        "a device of another profile",
        (body) => ({
          ...body,
          device_keys: [...body.device_keys, `0x${"ee".repeat(32)}`],
        }),
        "device_set",
      ],
    ])("refuses %s enrolment", async (_name, change, reason) => {
      const response = await call(
        "POST",
        "e2ee/pq/enrolments",
        change(enrolmentBody())
      );
      expect(response).toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_PQ_ENROLMENT", reason },
      });
    });

    it("refuses an enrolment whose control key no listed device announced", async () => {
      ds.state["devices"].get(DEV1.deviceKey).approval_public_key = null;
      await expect(
        call("POST", "e2ee/pq/enrolments", enrolmentBody())
      ).resolves.toMatchObject({
        status: 400,
        body: {
          code: "E2EE_BAD_PQ_ENROLMENT",
          reason: "control_key_not_listed",
        },
      });
    });

    it("refuses an enrolment issued more than 24 h ago", async () => {
      clock += 24 * 3_600_000 + 10_000;
      const response = await call(
        "POST",
        "e2ee/pq/enrolments",
        enrolmentBody()
      );
      expect(response.body).toMatchObject({
        code: "E2EE_BAD_PQ_ENROLMENT",
        reason: "issued_too_long_ago",
      });
    });

    it("refuses a signature by another wallet", async () => {
      const body = enrolmentBody();
      const other = privateKeyToAccount(`0x${"11".repeat(32)}`);
      const response = await call("POST", "e2ee/pq/enrolments", {
        ...body,
        wallet_signature: await other.signTypedData(
          buildEnrolmentTypedData(body.enrolment)
        ),
      });
      expect(response).toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_PQ_ENROLMENT", reason: "signer_mismatch" },
      });
    });

    it("refuses first enrolment while paused", async () => {
      ds.state.pqEnrolmentEnabled = false;
      await expect(
        call("POST", "e2ee/pq/enrolments", enrolmentBody())
      ).resolves.toMatchObject({
        status: 409,
        body: { code: "E2EE_PQ_CONFLICT", reason: "enrolment_disabled" },
      });
    });

    it("refuses a second wallet enrolment while resets are off", async () => {
      await ok("POST", "e2ee/pq/enrolments", enrolmentBody());
      const response = await call(
        "POST",
        "e2ee/pq/enrolments",
        await secondEnrolmentBody()
      );
      expect(response).toMatchObject({
        status: 409,
        body: { code: "E2EE_PQ_CONFLICT", reason: "enrolled" },
      });
    });
  });

  describe("grants", () => {
    beforeEach(async () => {
      await announce(0);
      await announce(1);
      await ok("POST", "e2ee/pq/enrolments", enrolmentBody());
    });

    it("stores the vector grants, approves the devices and lists them", async () => {
      const first = await ok("POST", "e2ee/pq/grants", vectorGrant(0));
      expect(first).toMatchObject({
        id: at(vectors.grants, 0).id,
        seq: 1,
        enrolment_id: vectors.enrolment.id,
        created_at: clock,
      });
      const invalid = at(vectors.invalid_grants, 0);
      await expect(
        call("POST", "e2ee/pq/grants", {
          grant: invalid.fields,
          signer_public_key: invalid.signer_public_key,
          signature: invalid.signature,
        })
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_PQ_GRANT", reason: "signature" },
      });
      await ok("POST", "e2ee/pq/grants", vectorGrant(1));
      await ok("POST", "e2ee/pq/grants", vectorGrant(2));
      // Idempotent on the grant id.
      await expect(
        ok("POST", "e2ee/pq/grants", vectorGrant(0))
      ).resolves.toEqual(first);
      const pq = await ok("GET", `e2ee/profiles/${PROFILE}/pq`);
      expect(pq.grants.map((g: { seq: number }) => g.seq)).toEqual([1, 2, 3]);
      const devices = (await ok("GET", "e2ee/me")).devices as ApiE2eeDevice[];
      expect(devices.map((d) => d.pq?.approved)).toEqual([true, true, true]);
      expect(devices[0]?.pq).toMatchObject({
        approval_key_hash: key("approval_1_key_hash"),
        signer_key_hash: key("approval_1_key_hash"),
      });
    });

    it.each<
      [string, (grant: ReturnType<typeof vectorGrant>) => unknown, string]
    >([
      [
        "a signer public key that is not signerKeyHash's",
        (g) => ({ ...g, signer_public_key: key("approval_2_public_key") }),
        "signer_key_hash",
      ],
      [
        "a signer outside K",
        (g) => ({
          ...g,
          grant: { ...g.grant, signer_key_hash: key("approval_2_key_hash") },
          signer_public_key: key("approval_2_public_key"),
        }),
        "signer_unknown",
      ],
      [
        "another enrolment",
        (g) => ({
          ...g,
          grant: { ...g.grant, enrolment: `0x${"99".repeat(32)}` },
        }),
        "enrolment",
      ],
      [
        "other suites than the device's",
        (g) => ({ ...g, grant: { ...g.grant, ciphersuites: [0x4f] } }),
        "ciphersuites_mismatch",
      ],
      [
        "an issue time far ahead",
        (g) => ({
          ...g,
          grant: { ...g.grant, issued_at: g.grant.issued_at + 3_600 },
        }),
        "issued_in_future",
      ],
    ])("refuses %s", async (_name, change, reason) => {
      // A changed field changes the grant id, so the vector signature no
      // longer verifies and the backend (as here) refuses it for that
      // first. Without the verifier the rule behind it shows.
      ds.setPqVerify(null);
      await expect(
        call("POST", "e2ee/pq/grants", change(vectorGrant(0)))
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_PQ_GRANT", reason },
      });
    });

    it("refuses a changed grant for its signature first, as the backend does", async () => {
      await expect(
        call("POST", "e2ee/pq/grants", {
          ...vectorGrant(0),
          grant: { ...vectorGrant(0).grant, ciphersuites: [0x4f] },
        })
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_PQ_GRANT", reason: "signature" },
      });
    });

    it("refuses a grant by the unbound control key other than its binding grant", async () => {
      // Grant 2 is signed by the control key, which grant 1 binds (v1.2).
      await expect(
        call("POST", "e2ee/pq/grants", vectorGrant(1))
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_PQ_GRANT", reason: "control_key_unbound" },
      });
      await ok("POST", "e2ee/pq/grants", vectorGrant(0));
      await ok("POST", "e2ee/pq/grants", vectorGrant(1));
    });

    it("refuses an approval key the device did not announce", async () => {
      await ok("POST", "e2ee/pq/grants", vectorGrant(0));
      ds.state["devices"].get(DEV2.deviceKey).approval_public_key = null;
      await expect(
        call("POST", "e2ee/pq/grants", vectorGrant(1))
      ).resolves.toMatchObject({
        body: {
          code: "E2EE_BAD_PQ_GRANT",
          reason: "approval_key_not_announced",
        },
      });
    });

    it("refuses a grant signed by a revoked device's key", async () => {
      await ok("POST", "e2ee/pq/grants", vectorGrant(0));
      ds.state["devices"].get(DEV1.deviceKey).revoked_at = clock - 1;
      await expect(
        call("POST", "e2ee/pq/grants", vectorGrant(1))
      ).resolves.toMatchObject({
        body: { code: "E2EE_BAD_PQ_GRANT", reason: "signer_revoked" },
      });
    });
  });

  describe("claims and roster adds", () => {
    let late: Ed25519Device;

    beforeEach(async () => {
      await announce(0);
      await announce(1);
      await ok("POST", "e2ee/pq/enrolments", enrolmentBody());
      for (const index of [0, 1, 2]) {
        await ok("POST", "e2ee/pq/grants", vectorGrant(index));
      }
      // A device registered with its wallet grant only.
      late = freshEd25519();
      await register(late);
    });

    it("refuses a revocation of an approved device by an unapproved one, as the backend does", async () => {
      const revokedAt = Math.floor(clock / 1000);
      const revoke = (revoker: Ed25519Device, target: string) =>
        call("POST", `e2ee/devices/${target}/revoke`, {
          revoker_device_key: revoker.deviceKey,
          revoked_at: revokedAt,
          signature: signDigest(
            revoker,
            revokeDigest(target, revoker.deviceKey, revokedAt)
          ),
        });
      // v1.2 section 10.4: 403 E2EE_NOT_YOUR_DEVICE, revoker_not_approved.
      await expect(revoke(late, DEV1.deviceKey)).resolves.toMatchObject({
        status: 403,
        body: { code: "E2EE_NOT_YOUR_DEVICE", reason: "revoker_not_approved" },
      });
      expect(ds.state["devices"].get(DEV1.deviceKey).revoked_at).toBeNull();
      // An approved device revokes the unapproved one.
      await expect(revoke(DEV1, late.deviceKey)).resolves.toMatchObject({
        status: 200,
      });
    });

    it("requires approval to start a group and preserves identical retries", async () => {
      const body = {
        group: `0x${"6c".repeat(32)}`,
        commit_key: freshEd25519().deviceKey,
        creator_device_key: DEV1.deviceKey,
      };
      const create = (creator: string) =>
        call("POST", "e2ee/groups", { ...body, creator_device_key: creator });
      await expect(create(late.deviceKey)).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_REQUEST" },
      });
      const created = await create(DEV1.deviceKey);
      expect(created.status).toBe(200);
      await expect(create(DEV1.deviceKey)).resolves.toEqual(created);
      await expect(create(DEV2.deviceKey)).resolves.toMatchObject({
        status: 409,
        body: { code: "E2EE_EPOCH_CONFLICT" },
      });
    });

    it("hands every claimer only approved devices of an enrolled profile", async () => {
      await expect(claim()).resolves.not.toContain(late.deviceKey);
      const handed = await claim(true);
      expect(handed).not.toContain(late.deviceKey);
      expect(handed).toEqual(
        expect.arrayContaining([DEV2.deviceKey, DEV3.deviceKey])
      );
    });

    it("passes the claim body through from the fake API client, as the real one does", async () => {
      const api = createFakeApiClient(ds, PROFILE);
      const claimWith = async (extra: { pq_aware?: boolean }) =>
        (
          await api.claimKeyPackages({
            targets: [{ profile_id: PROFILE }],
            claimer_device_key: DEV1.deviceKey,
            ciphersuite: SUITE,
            ...extra,
          })
        ).results[0]?.key_packages.map((item) => item.device.device_key);
      // The engine decides pq_aware (engine/claims.ts); the client adds none.
      await expect(claimWith({})).resolves.not.toContain(late.deviceKey);
      await expect(claimWith({ pq_aware: true })).resolves.not.toContain(
        late.deviceKey
      );
    });

    it("refuses unknown claim fields when strict, as the backend's Joi schema does", async () => {
      ds.setStrictClaimFields(true);
      const body = {
        targets: [{ profile_id: PROFILE }],
        claimer_device_key: DEV1.deviceKey,
        ciphersuite: SUITE,
      };
      await expect(
        call("POST", "e2ee/key-packages/claim", { ...body, pq_aware: true })
      ).resolves.toMatchObject({ status: 200 });
      await expect(
        call("POST", "e2ee/key-packages/claim", { ...body, other: 1 })
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_REQUEST" },
      });
      // A server from before device approval does not know pq_aware.
      ds.setPqEnabled(false);
      await expect(
        call("POST", "e2ee/key-packages/claim", { ...body, pq_aware: true })
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_REQUEST" },
      });
      await expect(
        call("POST", "e2ee/key-packages/claim", body)
      ).resolves.toMatchObject({ status: 200 });
    });

    it("after the cutoff, leaves wallet-only devices out of every claim and refuses adding them", async () => {
      ds.setPqCutoff(clock);
      await expect(ok("GET", "e2ee/me")).resolves.toMatchObject({
        pq_cutoff_at: clock,
      });
      const handed = await claim(true);
      expect(handed).not.toContain(late.deviceKey);
      expect(handed).toEqual(
        expect.arrayContaining([DEV2.deviceKey, DEV3.deviceKey])
      );

      const commitKey = freshEd25519();
      const group = `0x${"6a".repeat(32)}`;
      await ok("POST", "e2ee/groups", {
        group,
        commit_key: commitKey.deviceKey,
        creator_device_key: DEV1.deviceKey,
      });
      await expect(
        commitAdding(group, commitKey, late.deviceKey)
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_REQUEST" },
      });
      await expect(
        commitAdding(group, commitKey, DEV2.deviceKey)
      ).resolves.toMatchObject({ status: 200 });
    });

    it("before the cutoff, refuses a wallet-only device of an enrolled profile", async () => {
      const commitKey = freshEd25519();
      const group = `0x${"6b".repeat(32)}`;
      await ok("POST", "e2ee/groups", {
        group,
        commit_key: commitKey.deviceKey,
        creator_device_key: DEV1.deviceKey,
      });
      await expect(
        commitAdding(group, commitKey, late.deviceKey)
      ).resolves.toMatchObject({
        status: 400,
        body: { code: "E2EE_BAD_REQUEST" },
      });
      await expect(
        commitAdding(group, commitKey, DEV2.deviceKey)
      ).resolves.toMatchObject({ status: 200 });
    });
  });

  describe("resets (E2EE_PQ_WALLET_RESET on)", () => {
    beforeEach(async () => {
      ds.setPqWalletReset(true);
      await announce(0);
      await announce(1);
      await ok("POST", "e2ee/pq/enrolments", enrolmentBody());
      for (const index of [0, 1, 2]) {
        await ok("POST", "e2ee/pq/grants", vectorGrant(index));
      }
    });

    it("keeps exact retries and blocks every new row when paused, even after the quiet period", async () => {
      ds.state.pqEnrolmentEnabled = false;
      clock += 8 * 86_400_000;
      const route = "e2ee/pq/enrolments";
      await expect(ok("POST", route, enrolmentBody())).resolves.toMatchObject({
        id: vectors.enrolment.id,
      });
      const next = await secondEnrolmentBody();
      for (const body of [
        next,
        { ...next, expected_backup_id: "0x00000000000000000000000000000001" },
      ]) {
        await expect(call("POST", route, body)).resolves.toMatchObject({
          status: 409,
          body: { code: "E2EE_PQ_CONFLICT", reason: "enrolment_disabled" },
        });
      }
      await expect(ok("GET", "e2ee/me")).resolves.toMatchObject({
        pq_enrolment_id: vectors.enrolment.id,
      });
    });

    it("is refused while an approved device was seen in the last 7 days", async () => {
      await expect(
        call("POST", "e2ee/pq/enrolments", await secondEnrolmentBody())
      ).resolves.toMatchObject({
        status: 409,
        body: { code: "E2EE_PQ_CONFLICT", reason: "reset_blocked" },
      });
    });

    it("supersedes the enrolment once they are quiet; its grants approve nothing", async () => {
      clock += 8 * 86_400_000;
      const reset = await ok(
        "POST",
        "e2ee/pq/enrolments",
        await secondEnrolmentBody()
      );
      expect(reset.reset_of).toBe(vectors.enrolment.id);
      const pq = await ok("GET", `e2ee/profiles/${PROFILE}/pq`);
      expect(pq.enrolment.id).toBe(reset.id);
      expect(pq.previous_enrolments).toEqual([
        {
          id: vectors.enrolment.id,
          root_key_hash: vectors.enrolment.fields.root_key_hash,
          created_at: vectors.enrolment.fields.issued_at * 1000 + 5_000,
          superseded_at: clock,
        },
      ]);
      expect(pq.grants).toEqual([]);
      const devices = (await ok("GET", "e2ee/me")).devices as ApiE2eeDevice[];
      expect(devices.map((d) => d.pq)).toEqual([null, null, null]);
      // None of the three devices has approval under the new enrolment.
      await expect(claim()).resolves.toEqual([]);
      await expect(claim(true)).resolves.toEqual([]);
    });
  });
});
