/**
 * @jest-environment node
 *
 * PQ device approval records (D258(b), contract v1.1 sections 0 to 2)
 * against the shared vectors (`__tests__/fixtures/e2ee-pq-vectors.json`,
 * the same file the backend tests), plus the field rules' edge cases.
 */
import { createPublicKey, verify as verifyEd25519 } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  bytesToHex,
  hashTypedData,
  hexToBytes,
  keccak256,
  recoverTypedDataAddress,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";

import type {
  ApiE2eePqEnrolmentFields,
  ApiE2eePqGrantFields,
} from "@/lib/e2ee/api-types";
import { PqSigner } from "@/lib/e2ee/pq/signer";
import { PQ_WASM_MANIFEST } from "@/lib/e2ee/pq/wasm";
import {
  announcementDigest,
  approvalCode,
  buildEnrolmentFields,
  buildEnrolmentTypedData,
  buildKeyGrantFields,
  buildKeyGrantTypedData,
  checkEnrolmentFields,
  checkKeyGrantFields,
  deviceSetHash,
  enrolmentId,
  grantExpiresAt,
  KEY_GRANT_TYPES,
  keyGrantId,
  keyHash,
  matchApprovalCode,
  normalizeApprovalCode,
  PQ_DOMAIN,
  PQ_ENROLMENT_TYPES,
  PQ_KEY_TYPE,
  PQ_STATEMENT,
  pqPublicKeyOf,
  rootSeedFromRecoverySecret,
  signKeyGrant,
  ZERO32,
} from "@/lib/e2ee/pq/records";

interface VectorGrant {
  name: string;
  fields: ApiE2eePqGrantFields;
  id: string;
  signer_public_key: string;
  signature: string;
  expect_valid: boolean;
}

interface Vectors {
  constants: {
    salt: string;
    domain: { name: string; version: string; salt: string };
    statement: string;
    key_type: number;
    zero32: string;
  };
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
    approval_key_hash: string;
    digest: string;
    signature: string;
  }[];
  approval_codes: {
    device_key: string;
    approval_key_hash: string;
    code: string;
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

const signer = new PqSigner({
  wasmBytes: new Uint8Array(
    readFileSync(join(process.cwd(), "public", PQ_WASM_MANIFEST.file))
  ),
  useWorker: false,
});

const NOW_MS = vectors.enrolment.fields.issued_at * 1000;
const DEVICE_A = `0x${"0a".repeat(32)}`;
const DEVICE_B = `0x${"0b".repeat(32)}`;

describe("PQ constants", () => {
  it("match the shared vectors", () => {
    expect(PQ_DOMAIN).toEqual(vectors.constants.domain);
    expect(PQ_DOMAIN.salt).toBe(vectors.constants.salt);
    expect(PQ_STATEMENT).toBe(vectors.constants.statement);
    expect(PQ_KEY_TYPE).toBe(vectors.constants.key_type);
    expect(ZERO32).toBe(vectors.constants.zero32);
  });

  it("pin the record types of contract 2.1 and 2.2", () => {
    expect(
      PQ_ENROLMENT_TYPES.PqEnrolment.map((f) => `${f.type} ${f.name}`)
    ).toEqual([
      "string statement",
      "address wallet",
      "string profile",
      "uint8 keyType",
      "bytes32 rootKeyHash",
      "bytes32 controlKeyHash",
      "bytes32 previousRootKeyHash",
      "bytes32 deviceSet",
      "bytes32 nonce",
      "uint64 issuedAt",
    ]);
    expect(KEY_GRANT_TYPES.KeyGrant.map((f) => `${f.type} ${f.name}`)).toEqual([
      "uint8 version",
      "string profile",
      "bytes32 enrolment",
      "bytes32 deviceKey",
      "bytes32 approvalKeyHash",
      "uint16[] ciphersuites",
      "uint64 issuedAt",
      "uint64 expiresAt",
      "bytes32 signerKeyHash",
    ]);
  });
});

describe("keys", () => {
  it("hash public keys (bytes or hex, any case)", () => {
    for (const name of ["root", "approval_1", "approval_2"]) {
      const publicKey = key(`${name}_public_key`);
      expect(keyHash(publicKey)).toBe(key(`${name}_key_hash`));
      expect(keyHash(publicKey.toUpperCase().replace("0X", "0x"))).toBe(
        key(`${name}_key_hash`)
      );
      expect(keyHash(hexToBytes(publicKey as `0x${string}`))).toBe(
        key(`${name}_key_hash`)
      );
    }
    expect(() => keyHash(new Uint8Array(31))).toThrow();
    expect(() => keyHash("0x1234")).toThrow();
  });

  it("derive the root key from the recovery secret", async () => {
    const seed = await rootSeedFromRecoverySecret(
      signer,
      hexToBytes(key("recovery_secret") as `0x${string}`)
    );
    expect(bytesToHex(seed)).toBe(key("root_seed"));
    await expect(pqPublicKeyOf(signer, seed)).resolves.toEqual({
      publicKey: key("root_public_key"),
      keyHash: key("root_key_hash"),
    });
    await expect(
      rootSeedFromRecoverySecret(signer, new Uint8Array(31))
    ).rejects.toThrow("A recovery secret is 32 bytes");
  });

  it("derive approval public keys from their seeds", async () => {
    for (const name of ["approval_1", "approval_2"]) {
      await expect(
        pqPublicKeyOf(signer, hexToBytes(key(`${name}_seed`) as `0x${string}`))
      ).resolves.toEqual({
        publicKey: key(`${name}_public_key`),
        keyHash: key(`${name}_key_hash`),
      });
    }
  });
});

describe("PqEnrolment", () => {
  const { fields, device_keys: deviceKeys, id } = vectors.enrolment;

  it("hashes the device set and the enrolment as in the vectors", () => {
    expect(deviceSetHash(deviceKeys)).toBe(fields.device_set);
    // Order and case do not matter; a key listed twice counts once.
    expect(
      deviceSetHash(
        [...deviceKeys]
          .reverse()
          .map((k) => k.toUpperCase().replace("0X", "0x"))
      )
    ).toBe(fields.device_set);
    expect(deviceSetHash([...deviceKeys, deviceKeys[0] ?? ""])).toBe(
      fields.device_set
    );
    expect(enrolmentId(fields)).toBe(id);
    expect(hashTypedData(buildEnrolmentTypedData(fields))).toBe(id);
    expect(checkEnrolmentFields(fields, deviceKeys)).toBeNull();
    // Reading an old signed record has no submission window.
    expect(
      checkEnrolmentFields({ ...fields, issued_at: 1 }, deviceKeys)
    ).toBeNull();
  });

  it("is the typed data the vector wallet signed", async () => {
    const typedData = buildEnrolmentTypedData(fields);
    expect(typedData.message.statement).toBe(PQ_STATEMENT);
    await expect(
      recoverTypedDataAddress({
        ...typedData,
        signature: vectors.enrolment.wallet_signature as `0x${string}`,
      })
    ).resolves.toMatch(new RegExp(`^${fields.wallet}$`, "i"));
    const account = privateKeyToAccount(
      key("wallet_private_key") as `0x${string}`
    );
    expect(account.address.toLowerCase()).toBe(fields.wallet);
    await expect(account.signTypedData(typedData)).resolves.toBe(
      vectors.enrolment.wallet_signature
    );
  });

  it("builds a first enrolment's fields from a draft", () => {
    const built = buildEnrolmentFields({
      wallet: fields.wallet.toUpperCase().replace("0X", "0x"),
      profile: fields.profile,
      rootKeyHash: fields.root_key_hash,
      controlKeyHash: fields.control_key_hash,
      deviceKeys: [...deviceKeys].reverse(),
      issuedAtSeconds: fields.issued_at,
      nonce: fields.nonce,
    });
    expect(built).toEqual({ fields, deviceKeys });
    const random = buildEnrolmentFields({
      wallet: fields.wallet,
      profile: fields.profile,
      rootKeyHash: fields.root_key_hash,
      controlKeyHash: fields.control_key_hash,
      deviceKeys,
      issuedAtSeconds: fields.issued_at,
    });
    expect(random.fields.nonce).toMatch(/^0x[0-9a-f]{64}$/);
    expect(random.fields.nonce).not.toBe(fields.nonce);
  });

  it.each<[string, Partial<ApiE2eePqEnrolmentFields>, string[] | null, string]>(
    [
      ["a bad wallet", { wallet: "0x1234" }, null, "wallet"],
      ["an empty profile", { profile: "" }, null, "profile"],
      ["another key type", { key_type: 7 }, null, "key-type"],
      ["a zero root", { root_key_hash: ZERO32 }, null, "root-key-hash"],
      [
        "a zero control key",
        { control_key_hash: ZERO32 },
        null,
        "control-key-hash",
      ],
      [
        "the root as control key",
        { control_key_hash: vectors.enrolment.fields.root_key_hash },
        null,
        "same-keys",
      ],
      [
        "a previous root",
        { previous_root_key_hash: vectors.enrolment.fields.root_key_hash },
        null,
        "previous-root",
      ],
      ["a short nonce", { nonce: "0x1234" }, null, "nonce"],
      ["a zero nonce", { nonce: ZERO32 }, null, "nonce"],
      ["a zero issue time", { issued_at: 0 }, null, "issued-at"],
      ["a negative issue time", { issued_at: -1 }, null, "issued-at"],
      ["a fractional issue time", { issued_at: 1.5 }, null, "issued-at"],
      ["no device keys", {}, [], "device-keys"],
      [
        "eleven device keys",
        {},
        Array.from(
          { length: 11 },
          (_, i) => `0x${i.toString(16).padStart(64, "0")}`
        ),
        "device-keys",
      ],
      [
        "a device key twice",
        {},
        [
          ...vectors.enrolment.device_keys,
          vectors.enrolment.device_keys[0] ?? "",
        ],
        "device-keys",
      ],
      ["a device set of other keys", {}, [DEVICE_A], "device-set"],
    ]
  )("refuses %s", (_name, change, keys, problem) => {
    expect(
      checkEnrolmentFields({ ...fields, ...change }, keys ?? deviceKeys)
    ).toBe(problem);
  });
});

describe("KeyGrant v3", () => {
  const all = [...vectors.grants, ...vectors.invalid_grants];

  it.each(all.map((grant) => [grant.name, grant] as const))(
    "%s: id and field rules",
    (_name, grant) => {
      expect(keyGrantId(grant.fields)).toBe(grant.id);
      expect(hashTypedData(buildKeyGrantTypedData(grant.fields))).toBe(
        grant.id
      );
      expect(keyHash(grant.signer_public_key)).toBe(
        grant.fields.signer_key_hash
      );
      expect(checkKeyGrantFields(grant.fields, NOW_MS)).toBeNull();
    }
  );

  it.each(all.map((grant) => [grant.name, grant] as const))(
    "%s: SLH-DSA signature over the id",
    async (_name, grant) => {
      await expect(
        signer.verify(
          hexToBytes(grant.signer_public_key as `0x${string}`),
          hexToBytes(grant.id as `0x${string}`),
          new Uint8Array(0),
          Uint8Array.from(Buffer.from(grant.signature, "base64"))
        )
      ).resolves.toBe(grant.expect_valid);
    }
  );

  it("expires 180 days after its minute", () => {
    // 1_796_000_010 is 30 s past its minute (1_796_000_000 mod 60 is 20).
    expect(grantExpiresAt(1_796_000_010)).toBe(1_796_000_010 - 30 + 15_552_000);
    expect(grantExpiresAt(1_795_999_980)).toBe(1_811_551_980);
    for (const grant of vectors.grants) {
      expect(grant.fields.expires_at).toBe(
        grantExpiresAt(grant.fields.issued_at)
      );
    }
  });

  it("builds fields from a draft", () => {
    const grant = vectors.grants[0];
    if (!grant) throw new Error("no grant");
    expect(
      buildKeyGrantFields({
        profile: grant.fields.profile,
        enrolment: grant.fields.enrolment,
        deviceKey: grant.fields.device_key,
        approvalKeyHash: grant.fields.approval_key_hash,
        ciphersuites: grant.fields.ciphersuites,
        issuedAtSeconds: grant.fields.issued_at,
        signerKeyHash: grant.fields.signer_key_hash,
      })
    ).toEqual(grant.fields);
  });

  const base = vectors.grants[0]?.fields as ApiE2eePqGrantFields;

  it.each<[string, Partial<ApiE2eePqGrantFields>, string]>([
    ["version 2", { version: 2 as 3 }, "version"],
    ["an empty profile", { profile: "" }, "profile"],
    ["a short enrolment", { enrolment: "0x12" }, "enrolment"],
    ["a short device key", { device_key: "0x12" }, "device-key"],
    [
      "a short approval key hash",
      { approval_key_hash: "0x12" },
      "approval-key-hash",
    ],
    ["a short signer key hash", { signer_key_hash: "0x12" }, "signer-key-hash"],
    ["no suites", { ciphersuites: [] }, "ciphersuites"],
    ["descending suites", { ciphersuites: [79, 78] }, "ciphersuites"],
    ["repeated suites", { ciphersuites: [78, 78] }, "ciphersuites"],
    ["five suites", { ciphersuites: [1, 2, 3, 4, 5] }, "ciphersuites"],
    [
      "an expiry before the issue",
      { expires_at: base.issued_at - 60 },
      "times",
    ],
    [
      "an unaligned expiry",
      { expires_at: base.expires_at + 1 },
      "not-minute-aligned",
    ],
    [
      "a lifetime over 181 days",
      { expires_at: base.issued_at - (base.issued_at % 60) + 182 * 86_400 },
      "too-long",
    ],
  ])("refuses %s", (_name, change, problem) => {
    expect(checkKeyGrantFields({ ...base, ...change }, NOW_MS)).toBe(problem);
  });

  it("allows issuedAt up to 600 s past the clock, no further", () => {
    const at = base.issued_at * 1000;
    expect(checkKeyGrantFields(base, at - 600_000)).toBeNull();
    expect(checkKeyGrantFields(base, at - 600_001)).toBe("issued-in-future");
    // An expired grant still has valid fields; the approval ends instead.
    expect(checkKeyGrantFields(base, base.expires_at * 1000 + 1)).toBeNull();
  });

  it("signs a grant that verifies, only for its own key", async () => {
    const seed = hexToBytes(key("approval_2_seed") as `0x${string}`);
    const fields = buildKeyGrantFields({
      profile: base.profile,
      enrolment: base.enrolment,
      deviceKey: `0x${"22".repeat(32)}`,
      approvalKeyHash: ZERO32,
      ciphersuites: [78],
      issuedAtSeconds: base.issued_at,
      signerKeyHash: key("approval_2_key_hash"),
    });
    const request = await signKeyGrant(signer, seed, fields);
    expect(request.grant).toEqual(fields);
    expect(request.signer_public_key).toBe(key("approval_2_public_key"));
    expect(request.signature).toHaveLength(10_476);
    await expect(
      signer.verify(
        hexToBytes(request.signer_public_key as `0x${string}`),
        hexToBytes(keyGrantId(fields)),
        new Uint8Array(0),
        Uint8Array.from(Buffer.from(request.signature, "base64"))
      )
    ).resolves.toBe(true);
    await expect(
      signKeyGrant(signer, seed, {
        ...fields,
        signer_key_hash: key("approval_1_key_hash"),
      })
    ).rejects.toThrow("The grant names another signer key");
  }, 30_000);
});

describe("approval-key announcement", () => {
  const devicePublicKey = (deviceKey: string) =>
    createPublicKey({
      key: {
        kty: "OKP",
        crv: "Ed25519",
        x: Buffer.from(deviceKey.slice(2), "hex").toString("base64url"),
      },
      format: "jwk",
    });

  it.each(vectors.announcements.map((a) => [a.device_key, a] as const))(
    "%s: digest and Ed25519 signature",
    (_deviceKey, announcement) => {
      expect(keyHash(announcement.approval_public_key)).toBe(
        announcement.approval_key_hash
      );
      const digest = announcementDigest(
        announcement.device_key,
        announcement.approval_key_hash
      );
      expect(digest).toBe(announcement.digest);
      expect(
        verifyEd25519(
          null,
          Buffer.from(digest.slice(2), "hex"),
          devicePublicKey(announcement.device_key),
          Buffer.from(announcement.signature.slice(2), "hex")
        )
      ).toBe(true);
    }
  );
});

describe("approval code", () => {
  it.each(vectors.approval_codes.map((c) => [c.code, c] as const))(
    "%s",
    (code, vector) => {
      expect(approvalCode(vector.device_key, vector.approval_key_hash)).toBe(
        code
      );
    }
  );

  it("takes the first 60 bits of the digest", () => {
    const code = approvalCode(DEVICE_A, ZERO32).replaceAll("-", "");
    expect(code).toMatch(/^[0-9A-HJKMNP-TV-Z]{12}$/);
    const digest = keccak256(
      Buffer.concat([
        hexToBytes(keccak256(Buffer.from("6529.PqApprovalCode.v1"))),
        hexToBytes(DEVICE_A as `0x${string}`),
        hexToBytes(ZERO32),
      ])
    );
    const bits = BigInt(digest.slice(0, 18)) >> 4n;
    const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
    let expected = "";
    for (let shift = 55n; shift >= 0n; shift -= 5n) {
      expected += alphabet[Number((bits >> shift) & 31n)];
    }
    expect(code).toBe(expected);
  });

  it("normalizes what is typed", () => {
    expect(normalizeApprovalCode("M2QQ-FSVF-D0JA")).toBe("M2QQFSVFD0JA");
    expect(normalizeApprovalCode(" m2qq fsvf dOja ")).toBe("M2QQFSVFD0JA");
    expect(normalizeApprovalCode("i1Ll-0000-oOoO")).toBe("111100000000");
    expect(normalizeApprovalCode("M2QQ-FSVF-D0J")).toBeNull();
    expect(normalizeApprovalCode("M2QQ-FSVF-D0JAA")).toBeNull();
    expect(normalizeApprovalCode("M2QQ-FSVF-D0JU")).toBeNull();
    expect(normalizeApprovalCode("M2QQ_FSVF_D0JA")).toBeNull();
  });

  it("matches exactly one pending device", () => {
    const vector = vectors.approval_codes[0];
    if (!vector) throw new Error("no code");
    const pending = {
      deviceKey: vector.device_key,
      approvalKeyHash: vector.approval_key_hash,
    };
    const other = { deviceKey: DEVICE_B, approvalKeyHash: ZERO32 };
    expect(matchApprovalCode("m2qq fsvf d0ja", [other, pending])).toBe(pending);
    expect(matchApprovalCode(vector.code, [other])).toBeNull();
    // A tampered announcement changes the code: nothing matches.
    expect(
      matchApprovalCode(vector.code, [
        { deviceKey: vector.device_key, approvalKeyHash: ZERO32 },
      ])
    ).toBeNull();
    // Two devices with the same code: approve neither.
    expect(
      matchApprovalCode(vector.code, [pending, { ...pending }])
    ).toBeNull();
    expect(matchApprovalCode("not a code", [pending])).toBeNull();
  });
});
