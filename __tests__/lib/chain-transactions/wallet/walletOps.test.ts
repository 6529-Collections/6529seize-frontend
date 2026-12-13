/**
 * @jest-environment node
 */
import {
  DEFAULT_POLICY,
  P40_WALLET_OPS,
  PASSKEY_TYPE_HASHES,
  POLICY_CANCEL_TYPE,
  SIGN_UP_POLICY_SET,
  WHO,
} from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import {
  CeReader,
  decodeCe,
  encodeCe,
  hexBytes,
  toHex,
} from "@/lib/chain/codec/ce";
import { encodeType, typeHash } from "@/lib/chain/codec/eip712";
import { primaryStruct, TX_HEADER } from "@/lib/chain/codec/envelope";
import { struct } from "@/lib/chain/codec/schema";
import {
  CANCEL_KIND,
  CAPABILITY_ACCEPT,
  CAPABILITY_REVOKE,
  LOCK_ACTION,
  POLICY_CANCEL,
  POLICY_SET_2,
  RECOVERY_START_2,
  WALLET_LOCK,
  WALLET_OP_LANES,
  type WalletOperation,
} from "@/lib/chain/codec/walletOps";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The bodies of CAPABILITY_REVOKE, CAPABILITY_ACCEPT, WALLET_LOCK,
 * POLICY_SET and RECOVERY_START at opVersion 2, and POLICY_CANCEL are the
 * validator's: the same types and type hashes, the same CE bytes, and the
 * same fields as GET /v1/ops lists.
 */

/** `<Op>(TxHeader header,<Op>Body body)` for a wallet operation. */
const primaryOf = (op: WalletOperation) =>
  struct(op.primaryType, [
    ["header", TX_HEADER],
    ["body", op.body],
  ]);

describe("the permissions' bodies", () => {
  it.each([
    ["CAPABILITY_REVOKE", CAPABILITY_REVOKE],
    ["CAPABILITY_ACCEPT", CAPABILITY_ACCEPT],
  ] as const)("%s has the validator's type and type hash", (name, op) => {
    const vector = P40_WALLET_OPS[name];
    expect(encodeType(op.body)).toBe(vector.bodyType);
    expect(typeHash(primaryStruct(op))).toBe(vector.typeHash);
  });

  it("writes a revoke with no cutoff as zero, and reads it back", () => {
    const body = {
      grantId: `0x${"ab".repeat(32)}`,
      expectedVersion: 3,
      p2pSeqCutoff: 0n,
    } as const;
    const bytes = encodeCe(CAPABILITY_REVOKE.body, body);
    expect(toHex(bytes)).toBe(`0x${"ab".repeat(32)}0000000300`);
    expect(decodeCe(CAPABILITY_REVOKE.body, bytes)).toEqual(body);
  });
});

describe("a wallet's own operations", () => {
  it("WALLET_LOCK has the validator's type hash, and one byte for its action", () => {
    expect(WALLET_LOCK.opType).toBe(0x0140);
    expect(typeHash(primaryOf(WALLET_LOCK))).toBe(
      PASSKEY_TYPE_HASHES.WalletLock
    );
    expect(
      toHex(encodeCe(WALLET_LOCK.body, { action: LOCK_ACTION.LOCK }))
    ).toBe("0x01");
    expect(
      toHex(encodeCe(WALLET_LOCK.body, { action: LOCK_ACTION.UNLOCK }))
    ).toBe("0x02");
  });

  it("POLICY_SET at opVersion 2 has the validator's type hash", () => {
    expect([POLICY_SET_2.opType, POLICY_SET_2.opVersion]).toEqual([0x0105, 2]);
    expect(typeHash(primaryOf(POLICY_SET_2))).toBe(
      PASSKEY_TYPE_HASHES.PolicySet2
    );
  });

  it("reads and writes the vectors' default rules byte for byte", () => {
    const bytes = hexBytes(DEFAULT_POLICY.bytes);
    expect(bytes.length).toBe(DEFAULT_POLICY.length);
    const body = decodeCe(POLICY_SET_2.body, bytes);
    expect(body.version).toBe(2);
    expect(body.members.map((m) => [m.kind, m.id])).toEqual(
      DEFAULT_POLICY.members.map(([kind, id]) => [kind, id])
    );
    expect(body.nodes).toHaveLength(18);
    expect(body.dailyLimit).toBe(100n * 10n ** 18n);
    expect(body.recoveryDelayDays).toBe(7);
    expect(body.soloStop).toBe(0xff);
    expect(toHex(encodeCe(POLICY_SET_2.body, body))).toBe(DEFAULT_POLICY.bytes);
  });

  it("writes the body a signed sign-up carries after its code and version", () => {
    const tx = hexBytes(SIGN_UP_POLICY_SET.bytes);
    expect(tx.length).toBe(SIGN_UP_POLICY_SET.length);
    const hex = SIGN_UP_POLICY_SET.bytes.slice(2);
    const at = hex.indexOf("01050002");
    expect(at % 2).toBe(0);
    const start = at / 2 + 4;
    const body = new CeReader(tx.subarray(start)).read(POLICY_SET_2.body);
    expect(body.members.map((m) => m.id.slice(26))).toEqual([
      WHO.P.slice(2),
      WHO.B.slice(2),
    ]);
    const written = encodeCe(POLICY_SET_2.body, body);
    expect(toHex(tx.subarray(start, start + written.length))).toBe(
      toHex(written)
    );
  });

  it("RECOVERY_START at opVersion 2 is the rules and who starts them", () => {
    expect([RECOVERY_START_2.opType, RECOVERY_START_2.opVersion]).toEqual([
      0x0106, 2,
    ]);
    expect(typeHash(primaryOf(RECOVERY_START_2))).toBe(
      PASSKEY_TYPE_HASHES.RecoveryStart2
    );
    const policy = decodeCe(POLICY_SET_2.body, hexBytes(DEFAULT_POLICY.bytes));
    const body = { ...policy, starters: 0b110 };
    const bytes = encodeCe(RECOVERY_START_2.body, body);
    expect(toHex(bytes)).toBe(`${DEFAULT_POLICY.bytes}0006`);
    expect(decodeCe(RECOVERY_START_2.body, bytes)).toEqual(body);
  });

  it("POLICY_CANCEL is a kind and a proposal id", () => {
    expect([POLICY_CANCEL.opType, POLICY_CANCEL.opVersion]).toEqual([
      0x010b, 1,
    ]);
    expect(encodeType(primaryOf(POLICY_CANCEL))).toBe(
      POLICY_CANCEL_TYPE.encodeType
    );
    expect(typeHash(primaryOf(POLICY_CANCEL))).toBe(
      POLICY_CANCEL_TYPE.typeHash
    );
    const body = {
      kind: CANCEL_KIND.RECOVERY,
      proposalId: `0x${"00".repeat(32)}`,
    } as const;
    const bytes = encodeCe(POLICY_CANCEL.body, body);
    expect(toHex(bytes)).toBe(`0x02${"00".repeat(32)}`);
    expect(decodeCe(POLICY_CANCEL.body, bytes)).toEqual(body);
  });

  it.each([
    ["CAPABILITY_REVOKE", CAPABILITY_REVOKE as WalletOperation],
    ["CAPABILITY_ACCEPT", CAPABILITY_ACCEPT as WalletOperation],
    ["WALLET_LOCK", WALLET_LOCK],
    ["POLICY_SET", POLICY_SET_2],
    ["RECOVERY_START", RECOVERY_START_2],
    ["POLICY_CANCEL", POLICY_CANCEL],
  ] as const)("%s has the fields the chain lists, in order", (name, op) => {
    const row = CHAIN_OPS.find(
      (r) => r.opType === op.opType && r.opVersion === op.opVersion
    );
    expect(row?.name).toBe(name);
    expect(row?.primaryType).toBe(op.primaryType);
    const fields = (row?.body ?? []).map((f) => `${f.type} ${f.name}`);
    expect(encodeType(op.body)).toMatch(
      new RegExp(
        `^${op.primaryType}Body\\(${fields.join(",").replace(/[[\]]/g, "\\$&")}\\)`
      )
    );
  });

  it("signs a lock only on the safety nonce lanes, and the rules on lane 0", () => {
    expect(WALLET_OP_LANES.WALLET_LOCK).toEqual([8, 9, 10, 11, 12, 13, 14, 15]);
    expect(WALLET_OP_LANES.POLICY_SET).toEqual([0]);
    expect(WALLET_OP_LANES.CAPABILITY_REVOKE).toEqual([
      0, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    expect(WALLET_OP_LANES.RECOVERY_START).toEqual([
      8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    expect(WALLET_OP_LANES.POLICY_CANCEL).toEqual([
      2, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    // Every other operation, an answer to a permission among them, takes
    // the everyday lanes, which a family leaves out (checkedDraft.test.ts).
    expect(Object.keys(WALLET_OP_LANES).sort()).toEqual([
      "CAPABILITY_REVOKE",
      "POLICY_CANCEL",
      "POLICY_SET",
      "RECOVERY_START",
      "WALLET_LOCK",
    ]);
  });
});
