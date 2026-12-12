/**
 * @jest-environment node
 *
 * Contract v1.1 section 3 (validity) over the shared vectors and its edge
 * cases, and the enrolment's wallet signature (section 2.1). SLH-DSA runs in
 * the committed WebAssembly module in this thread.
 */
import { createPublicKey, verify as verifyEd25519 } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { hexToBytes } from "viem";
import { privateKeyToAccount } from "viem/accounts";

import type {
  ApiE2eePqEnrolment,
  ApiE2eePqEnrolmentFields,
  ApiE2eePqGrant,
  ApiE2eePqGrantFields,
} from "@/lib/e2ee/api-types";
import {
  buildEnrolmentTypedData,
  buildKeyGrantFields,
  keyGrantId,
  signKeyGrant,
} from "@/lib/e2ee/pq/records";
import { PqSigner } from "@/lib/e2ee/pq/signer";
import {
  createPqVerifiedGrantCache,
  evaluatePqValidity,
  isPqKeyActiveAt,
  slhDsaVerifierOf,
  verifyEnrolmentSignature,
  type PqDeviceFacts,
  type PqValidityInput,
  type SlhDsaVerify,
} from "@/lib/e2ee/pq/validity";
import { PQ_WASM_MANIFEST } from "@/lib/e2ee/pq/wasm";

interface VectorGrant {
  name: string;
  fields: ApiE2eePqGrantFields;
  id: string;
  signer_public_key: string;
  signature: string;
}

interface Vectors {
  keys: Record<string, string> & { devices: { device_key: string }[] };
  enrolment: {
    fields: ApiE2eePqEnrolmentFields;
    device_keys: string[];
    id: string;
    wallet_signature: string;
  };
  grants: VectorGrant[];
  invalid_grants: VectorGrant[];
  announcements: { device_key: string; signature: string }[];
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
const realVerify = slhDsaVerifierOf(signer);

const { fields: E, device_keys: DEVICE_KEYS } = vectors.enrolment;
const PROFILE = E.profile;
const ISSUED_MS = E.issued_at * 1000;
const NOW = ISSUED_MS + 3_600_000;
const [D1, D2, D3] = vectors.keys.devices.map(
  (device) => device.device_key
) as [string, string, string];
const ROOT_HASH = key("root_key_hash");
const A1_HASH = key("approval_1_key_hash");
const A2_HASH = key("approval_2_key_hash");

const enrolment = (
  change: Partial<ApiE2eePqEnrolment> = {}
): ApiE2eePqEnrolment => ({
  id: vectors.enrolment.id,
  profile_id: PROFILE,
  wallet: E.wallet,
  key_type: E.key_type,
  root_key_hash: E.root_key_hash,
  control_key_hash: E.control_key_hash,
  previous_root_key_hash: E.previous_root_key_hash,
  device_set: E.device_set,
  nonce: E.nonce,
  device_keys: DEVICE_KEYS,
  issued_at: E.issued_at,
  wallet_signature: vectors.enrolment.wallet_signature,
  verified_via: "eoa",
  created_at: ISSUED_MS + 1000,
  reset_of: null,
  ...change,
});

/** A stored grant: created half a second after it was issued. */
const stored = (
  grant: Pick<VectorGrant, "fields" | "id" | "signer_public_key" | "signature">,
  seq: number,
  createdAt = grant.fields.issued_at * 1000 + 500
): ApiE2eePqGrant => ({
  id: grant.id,
  seq,
  profile_id: grant.fields.profile,
  enrolment_id: grant.fields.enrolment,
  device_key: grant.fields.device_key,
  approval_key_hash: grant.fields.approval_key_hash,
  ciphersuites: grant.fields.ciphersuites,
  issued_at: grant.fields.issued_at,
  expires_at: grant.fields.expires_at,
  signer_key_hash: grant.fields.signer_key_hash,
  signer_public_key: grant.signer_public_key,
  signature: grant.signature,
  created_at: createdAt,
});

const G1 = at(vectors.grants, 0); // device 1 by the control key
const G2 = at(vectors.grants, 1); // device 2 by approval key 1, names key 2
const G3 = at(vectors.grants, 2); // device 3 by the root key, ZERO32

const vectorGrants = (): ApiE2eePqGrant[] => [
  stored(G1, 1),
  stored(G2, 2),
  stored(G3, 3),
];

const devices = (
  change: Record<string, Partial<PqDeviceFacts>> = {}
): PqDeviceFacts[] =>
  [
    { device_key: D1, approval_public_key: key("approval_1_public_key") },
    { device_key: D2, approval_public_key: key("approval_2_public_key") },
    { device_key: D3, approval_public_key: null },
  ].map((device) => ({
    created_at: ISSUED_MS - 60_000,
    revoked_at: null,
    ...device,
    ...change[device.device_key],
  }));

/** A grant with the given fields and someone else's signature. */
const forged = (
  fields: ApiE2eePqGrantFields,
  signerPublicKey: string
): Pick<VectorGrant, "fields" | "id" | "signer_public_key" | "signature"> => ({
  fields,
  id: keyGrantId(fields),
  signer_public_key: signerPublicKey,
  signature: G3.signature,
});

const run = (input: Partial<PqValidityInput> = {}) =>
  evaluatePqValidity({
    profileId: PROFILE,
    enrolment: enrolment(),
    grants: vectorGrants(),
    devices: devices(),
    nowMs: NOW,
    verify: realVerify,
    cache: createPqVerifiedGrantCache(),
    ...input,
  });

const reasons = async (input: Partial<PqValidityInput> = {}) =>
  (await run(input)).grants.map((verdict) => verdict.reason);

describe("validity: the shared vectors", () => {
  it("approves all three devices and binds both approval keys", async () => {
    const result = await run();
    expect(result.enrolmentId).toBe(vectors.enrolment.id);
    expect(result.enrolmentProblem).toBeNull();
    expect(result.grants.map((verdict) => verdict.valid)).toEqual([
      true,
      true,
      true,
    ]);
    expect([...result.approved].sort()).toEqual([D1, D2, D3].sort());
    expect(result.keys.get(ROOT_HASH)).toEqual({
      keyHash: ROOT_HASH,
      role: "root",
      deviceKey: null,
    });
    expect(result.keys.get(A1_HASH)).toEqual({
      keyHash: A1_HASH,
      role: "control",
      deviceKey: D1,
    });
    expect(result.keys.get(A2_HASH)).toEqual({
      keyHash: A2_HASH,
      role: "approval",
      deviceKey: D2,
    });
    expect(result.latestValidGrants.get(D3)?.id).toBe(G3.id);
  });

  it("sorts grants by seq", async () => {
    const result = await run({ grants: vectorGrants().reverse() });
    expect(result.grants.map((verdict) => verdict.grant.seq)).toEqual([
      1, 2, 3,
    ]);
    expect(result.approved.size).toBe(3);
  });

  it("refuses the invalid vector (grant 2 with grant 1's signature)", async () => {
    const invalid = at(vectors.invalid_grants, 0);
    const result = await run({
      grants: [stored(G1, 1), stored(invalid, 2), stored(G3, 3)],
    });
    expect(result.grants.map((verdict) => verdict.reason)).toEqual([
      null,
      "bad-signature",
      null,
    ]);
    expect(result.keys.has(A2_HASH)).toBe(false);
    expect([...result.approved].sort()).toEqual([D1, D3].sort());
  });

  it("leaves the control key unbound until a grant names it", async () => {
    const result = await run({ grants: [stored(G3, 1)] });
    expect(result.keys.get(A1_HASH)?.deviceKey).toBeNull();
    expect([...result.approved]).toEqual([D3]);
  });
});

describe("validity: the unbound control key (v1.2, 10.1)", () => {
  it("signs nothing before its binding grant", async () => {
    // Grant 2 (signed by the control key, naming key 2) stored first: the
    // control key is still unbound then, so only grant 1 binds it.
    const result = await run({ grants: [stored(G2, 1), stored(G1, 2)] });
    expect(result.grants.map((verdict) => verdict.reason)).toEqual([
      "control-key-unbound",
      null,
    ]);
    expect(result.keys.get(A1_HASH)?.deviceKey).toBe(D1);
    expect(result.keys.has(A2_HASH)).toBe(false);
    expect([...result.approved]).toEqual([D1]);
  });

  it("refuses a ZERO32 grant it signs while unbound", async () => {
    const zero = forged(
      { ...G3.fields, signer_key_hash: A1_HASH },
      key("approval_1_public_key")
    );
    await expect(
      reasons({ grants: [stored(zero, 1), stored(G1, 2)] })
    ).resolves.toEqual(["control-key-unbound", null]);
  });

  it("binds only a device that announced the control key", async () => {
    await expect(
      reasons({
        grants: [stored(G1, 1), stored(G2, 2)],
        devices: devices({ [D1]: { approval_public_key: null } }),
      })
    ).resolves.toEqual(["approval-key-not-announced", "control-key-unbound"]);
  });

  it("signs for other devices once it is bound", async () => {
    await expect(
      reasons({ grants: [stored(G1, 1), stored(G2, 2)] })
    ).resolves.toEqual([null, null]);
  });
});

describe("validity: the enrolment", () => {
  it("approves nothing without an enrolment", async () => {
    const result = await run({ enrolment: null });
    expect(result.enrolmentId).toBeNull();
    expect(result.grants.map((verdict) => verdict.reason)).toEqual([
      "no-enrolment",
      "no-enrolment",
      "no-enrolment",
    ]);
    expect(result.approved.size).toBe(0);
  });

  it.each<[string, Partial<ApiE2eePqEnrolment>, string]>([
    ["another profile's", { profile_id: "someone-else" }, "profile"],
    [
      "a record whose fields do not give its id",
      { nonce: `0x${"77".repeat(32)}` },
      "id-mismatch",
    ],
    ["another id", { id: `0x${"99".repeat(32)}` }, "id-mismatch"],
    [
      "a device set other than its keys",
      { device_keys: [D1, D2] },
      "device-set",
    ],
    [
      "a previous root (not in v1)",
      { previous_root_key_hash: ROOT_HASH },
      "previous-root",
    ],
  ])("anchors nothing on %s enrolment", async (_name, change, problem) => {
    const result = await run({ enrolment: enrolment(change) });
    expect(result.enrolmentProblem).toBe(problem);
    expect(
      result.grants.every((verdict) => verdict.reason === "enrolment")
    ).toBe(true);
    expect(result.approved.size).toBe(0);
  });

  it("refuses a grant of another enrolment or profile", async () => {
    const grants = vectorGrants();
    grants[0] = { ...at(grants, 0), enrolment_id: `0x${"99".repeat(32)}` };
    grants[2] = { ...at(grants, 2), profile_id: "someone-else" };
    await expect(reasons({ grants })).resolves.toEqual([
      "other-enrolment",
      // Approval key 1 (the control key) stays unbound, so it signs only
      // its own binding grant (v1.2, 10.1).
      "control-key-unbound",
      "profile",
    ]);
    // Grant 2 alone is refused for the other enrolment, not its signer.
    const other = vectorGrants();
    other[1] = { ...at(other, 1), enrolment_id: `0x${"99".repeat(32)}` };
    await expect(reasons({ grants: other })).resolves.toEqual([
      null,
      "other-enrolment",
      null,
    ]);
  });

  it("refuses a grant whose fields do not give its id", async () => {
    const grants = vectorGrants();
    grants[2] = { ...at(grants, 2), expires_at: at(grants, 2).expires_at - 60 };
    await expect(reasons({ grants })).resolves.toEqual([
      null,
      null,
      "id-mismatch",
    ]);
  });
});

describe("validity: signers", () => {
  const byKey2 = forged(
    { ...G3.fields, signer_key_hash: A2_HASH },
    key("approval_2_public_key")
  );

  it("refuses a signer that is not in K yet", async () => {
    await expect(
      reasons({
        grants: [stored(G1, 1), stored(byKey2, 2), stored(G2, 3)],
      })
    ).resolves.toEqual([null, "unknown-signer", null]);
  });

  it("checks the signature once the signer is in K", async () => {
    await expect(
      reasons({
        grants: [stored(G1, 1), stored(G2, 2), stored(byKey2, 3)],
      })
    ).resolves.toEqual([null, null, "bad-signature"]);
  });

  it("refuses a signer public key that does not hash to signerKeyHash", async () => {
    const grants = vectorGrants();
    grants[2] = {
      ...at(grants, 2),
      signer_public_key: key("approval_1_public_key"),
    };
    await expect(reasons({ grants })).resolves.toEqual([
      null,
      null,
      "signer-key-hash",
    ]);
  });

  describe("a revoked signer", () => {
    // Grant 2 is signed by approval key 1, which grant 1 bound to device 1.
    const signedAt = G2.fields.issued_at * 1000 + 500;

    it("signs nothing stored after its revocation", async () => {
      const result = await run({
        devices: devices({ [D1]: { revoked_at: signedAt - 1 } }),
      });
      expect(result.grants.map((verdict) => verdict.reason)).toEqual([
        null,
        "signer-revoked",
        null,
      ]);
      expect([...result.approved]).toEqual([D3]);
    });

    it("signs nothing stored at its revocation time", async () => {
      await expect(
        reasons({ devices: devices({ [D1]: { revoked_at: signedAt } }) })
      ).resolves.toEqual([null, "signer-revoked", null]);
    });

    it("keeps what it signed before", async () => {
      const result = await run({
        devices: devices({ [D1]: { revoked_at: signedAt + 1 } }),
      });
      expect(result.grants.every((verdict) => verdict.valid)).toBe(true);
      // Its own grant stays valid for the past; the device is not approved.
      expect([...result.approved].sort()).toEqual([D2, D3].sort());
    });

    it("never stops the root", async () => {
      const result = await run({
        devices: devices({ [D3]: { revoked_at: ISSUED_MS } }),
      });
      expect(result.grants.every((verdict) => verdict.valid)).toBe(true);
      expect([...result.approved].sort()).toEqual([D1, D2].sort());
    });
  });
});

describe("isPqKeyActiveAt", () => {
  // The walk's device map has lower-case keys, as does every bound entry.
  const listed = new Map([
    [D1.toLowerCase(), { revoked_at: null }],
    [D2.toLowerCase(), { revoked_at: NOW }],
  ]);
  const keyOf = (deviceKey: string | null) => ({
    deviceKey: deviceKey === null ? null : deviceKey.toLowerCase(),
  });

  it("lets the root and an unbound control key sign", () => {
    expect(isPqKeyActiveAt(listed, keyOf(null), NOW)).toBe(true);
    expect(isPqKeyActiveAt(new Map(), keyOf(null), NOW)).toBe(true);
  });

  it("lets a listed device's key sign until its revocation", () => {
    expect(isPqKeyActiveAt(listed, keyOf(D1), NOW)).toBe(true);
    expect(isPqKeyActiveAt(listed, keyOf(D2), NOW - 1)).toBe(true);
    expect(isPqKeyActiveAt(listed, keyOf(D2), NOW)).toBe(false);
  });

  it("never lets the key of a device the record does not list sign", () => {
    expect(isPqKeyActiveAt(listed, keyOf(D3), NOW)).toBe(false);
    expect(isPqKeyActiveAt(listed, keyOf(D3), ISSUED_MS)).toBe(false);
  });
});

describe("validity: approval keys", () => {
  it("needs the device's announced key", async () => {
    await expect(
      reasons({ devices: devices({ [D2]: { approval_public_key: null } }) })
    ).resolves.toEqual([null, "approval-key-not-announced", null]);
    await expect(
      reasons({
        devices: devices({
          [D2]: { approval_public_key: key("approval_1_public_key") },
        }),
      })
    ).resolves.toEqual([null, "approval-key-mismatch", null]);
  });

  it("never binds one approval key to two devices", async () => {
    // Device 3 announces device 2's approval key; a grant names it.
    const twice = forged(
      { ...G3.fields, approval_key_hash: A2_HASH },
      key("root_public_key")
    );
    await expect(
      reasons({
        grants: [...vectorGrants(), stored(twice, 4)],
        devices: devices({
          [D3]: { approval_public_key: key("approval_2_public_key") },
        }),
      })
    ).resolves.toEqual([null, null, null, "approval-key-bound"]);
  });

  it("never binds the control key to a second device", async () => {
    const twice = forged(
      { ...G2.fields, approval_key_hash: A1_HASH },
      key("approval_1_public_key")
    );
    await expect(
      reasons({
        grants: [stored(G1, 1), stored(twice, 2)],
        devices: devices({
          [D2]: { approval_public_key: key("approval_1_public_key") },
        }),
      })
    ).resolves.toEqual([null, "approval-key-bound"]);
  });

  it("never binds the root key to a device", async () => {
    const root = forged(
      { ...G3.fields, approval_key_hash: ROOT_HASH },
      key("root_public_key")
    );
    await expect(
      reasons({
        grants: [stored(root, 1)],
        devices: devices({
          [D3]: { approval_public_key: key("root_public_key") },
        }),
      })
    ).resolves.toEqual(["approval-key-is-root"]);
  });

  it("counts an announcement only when its Ed25519 signature verifies, if asked", async () => {
    const signatures = new Map(
      vectors.announcements.map((a) => [a.device_key, a.signature])
    );
    const verifyAnnouncement = async (
      deviceKey: string,
      digest: string,
      signature: string
    ) =>
      verifyEd25519(
        null,
        Buffer.from(digest.slice(2), "hex"),
        createPublicKey({
          key: {
            kty: "OKP",
            crv: "Ed25519",
            x: Buffer.from(deviceKey.slice(2), "hex").toString("base64url"),
          },
          format: "jwk",
        }),
        Buffer.from(signature.slice(2), "hex")
      );
    const withSignatures = (d2Signature: string | undefined) =>
      devices({
        [D1]: { approval_key_signature: signatures.get(D1) ?? null },
        [D2]: { approval_key_signature: d2Signature ?? null },
      });
    await expect(
      reasons({
        devices: withSignatures(signatures.get(D2)),
        verifyAnnouncement,
      })
    ).resolves.toEqual([null, null, null]);
    await expect(
      reasons({
        devices: withSignatures(signatures.get(D1)),
        verifyAnnouncement,
      })
    ).resolves.toEqual([null, "approval-key-not-announced", null]);
  });
});

describe("validity: devices and fields", () => {
  it("refuses a grant for a device the profile does not list", async () => {
    await expect(
      reasons({ devices: devices().filter((d) => d.device_key !== D3) })
    ).resolves.toEqual([null, null, "unknown-device"]);
  });

  it("checks the suites against the device's registered ones when given", async () => {
    await expect(
      reasons({ devices: devices({ [D3]: { ciphersuites: [0x4f] } }) })
    ).resolves.toEqual([null, null, "ciphersuites-mismatch"]);
    await expect(
      reasons({ devices: devices({ [D3]: { ciphersuites: [0x4e] } }) })
    ).resolves.toEqual([null, null, null]);
  });

  it("judges the field rules at the time the grant was stored", async () => {
    const early = (G1.fields.issued_at - 601) * 1000;
    const result = await run({
      grants: [stored(G1, 1, early), stored(G2, 2), stored(G3, 3)],
    });
    expect(result.grants.map((verdict) => verdict.reason)).toEqual([
      "issued-in-future",
      // The control key stays unbound, and an unbound control key signs
      // only its own binding grant (v1.2, 10.1).
      "control-key-unbound",
      null,
    ]);
    expect(result.keys.get(A1_HASH)?.deviceKey).toBeNull();
    expect([...result.approved]).toEqual([D3]);
  });

  it("ends an approval when its grant expires", async () => {
    const expiresMs = G1.fields.expires_at * 1000;
    expect((await run({ nowMs: expiresMs - 1 })).approved.size).toBe(3);
    const expired = await run({ nowMs: expiresMs });
    expect(expired.grants.every((verdict) => verdict.valid)).toBe(true);
    expect(expired.approved.size).toBe(0);
  });

  it("approves by the latest valid grant, and renewal is ordinary validity", async () => {
    // Device 1 re-signs its own grant with its own key, later.
    const issuedAt = G1.fields.issued_at + 170 * 86_400;
    const fields = buildKeyGrantFields({
      profile: PROFILE,
      enrolment: vectors.enrolment.id,
      deviceKey: D1,
      approvalKeyHash: A1_HASH,
      ciphersuites: [0x4e],
      issuedAtSeconds: issuedAt,
      signerKeyHash: A1_HASH,
    });
    const renewal = await signKeyGrant(
      signer,
      hexToBytes(key("approval_1_seed") as `0x${string}`),
      fields
    );
    const grants = [
      ...vectorGrants(),
      stored(
        {
          fields,
          id: keyGrantId(fields),
          signer_public_key: renewal.signer_public_key,
          signature: renewal.signature,
        },
        4
      ),
    ];
    const after = G1.fields.expires_at * 1000 + 1;
    const result = await run({ grants, nowMs: after });
    expect(result.grants.map((verdict) => verdict.reason)).toEqual([
      null,
      null,
      null,
      null,
    ]);
    expect(result.latestValidGrants.get(D1)?.seq).toBe(4);
    expect([...result.approved]).toEqual([D1]);
  }, 30_000);
});

describe("validity: the verified-grant cache", () => {
  it("verifies each signature once", async () => {
    const calls: string[] = [];
    const counting: SlhDsaVerify = async (publicKey, message, signature) => {
      calls.push(Buffer.from(message).toString("hex"));
      return await realVerify(publicKey, message, signature);
    };
    const cache = createPqVerifiedGrantCache();
    await run({ verify: counting, cache });
    expect(calls).toHaveLength(3);
    await run({ verify: counting, cache });
    expect(calls).toHaveLength(3);
    // A failed signature is not remembered.
    const invalid = at(vectors.invalid_grants, 0);
    const grants = [stored(G1, 1), stored(invalid, 2)];
    await run({ verify: counting, cache, grants });
    await run({ verify: counting, cache, grants });
    expect(calls).toHaveLength(5);
  });

  it("does not let a cached id vouch for another signature", async () => {
    const cache = createPqVerifiedGrantCache();
    await run({ cache });
    const invalid = at(vectors.invalid_grants, 0);
    expect(invalid.id).toBe(G2.id);
    await expect(
      reasons({
        cache,
        grants: [stored(G1, 1), stored(invalid, 2), stored(G3, 3)],
      })
    ).resolves.toEqual([null, "bad-signature", null]);
  });

  it("treats a verifier that throws as a bad signature", async () => {
    await expect(
      reasons({ verify: () => Promise.reject(new Error("wasm")) })
    ).resolves.toEqual([
      "bad-signature",
      // Grant 1 did not bind the control key, so grant 2 fails before its
      // signature is checked (v1.2, 10.1).
      "control-key-unbound",
      "bad-signature",
    ]);
    await expect(
      reasons({
        grants: [stored(G3, 1)],
        verify: () => Promise.reject(new Error("wasm")),
      })
    ).resolves.toEqual(["bad-signature"]);
  });
});

describe("verifyEnrolmentSignature", () => {
  const other = privateKeyToAccount(`0x${"11".repeat(32)}`);

  it("verifies the wallet's EOA signature", async () => {
    await expect(verifyEnrolmentSignature(enrolment())).resolves.toEqual({
      ok: true,
      verified: true,
      via: "eoa",
      reason: null,
    });
    await expect(
      verifyEnrolmentSignature(enrolment(), {
        expectedProfileId: "someone-else",
      })
    ).resolves.toMatchObject({ ok: false, reason: "profile-mismatch" });
  });

  it("refuses a record that does not hash to its id, or bad fields", async () => {
    await expect(
      verifyEnrolmentSignature(enrolment({ id: `0x${"99".repeat(32)}` }))
    ).resolves.toMatchObject({ ok: false, reason: "enrolment-id-mismatch" });
    await expect(
      verifyEnrolmentSignature(enrolment({ device_keys: [D1] }))
    ).resolves.toMatchObject({ ok: false, reason: "device-set" });
  });

  describe("a signature that does not recover to the wallet", () => {
    let foreign: string;
    beforeAll(async () => {
      foreign = await other.signTypedData(buildEnrolmentTypedData(E));
    });

    it("is refused without a contract verifier", async () => {
      await expect(
        verifyEnrolmentSignature(enrolment({ wallet_signature: foreign }))
      ).resolves.toMatchObject({ ok: false, reason: "bad-signature" });
    });

    it("is verified by the wallet contract (EIP-1271)", async () => {
      const verifyContractSignature = jest.fn(async () => true);
      await expect(
        verifyEnrolmentSignature(enrolment({ wallet_signature: foreign }), {
          verifyContractSignature,
        })
      ).resolves.toEqual({
        ok: true,
        verified: true,
        via: "eip1271",
        reason: null,
      });
      expect(verifyContractSignature).toHaveBeenCalledWith(
        E.wallet,
        vectors.enrolment.id,
        foreign
      );
      await expect(
        verifyEnrolmentSignature(enrolment({ wallet_signature: foreign }), {
          verifyContractSignature: async () => false,
        })
      ).resolves.toMatchObject({ ok: false, reason: "bad-signature" });
    });

    it("is accepted unverified on the server's eip1271 word when it cannot be checked", async () => {
      const contractWallet = enrolment({
        wallet_signature: foreign,
        verified_via: "eip1271",
      });
      const unverifiable = {
        ok: true,
        verified: false,
        via: "server",
        reason: null,
      };
      await expect(verifyEnrolmentSignature(contractWallet)).resolves.toEqual(
        unverifiable
      );
      await expect(
        verifyEnrolmentSignature(contractWallet, {
          verifyContractSignature: () => Promise.reject(new Error("no RPC")),
        })
      ).resolves.toEqual(unverifiable);
    });
  });
});
