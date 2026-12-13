/**
 * @jest-environment node
 */
// Made-up identities, keys, wallets and figures: test data only.
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { LaterOpType, OpType } from "@/lib/chain/codec/ops";
import type { CapabilityGrantBody } from "@/lib/chain/codec/ops";
import { chainGateway } from "@/lib/chain-identity/gateway";
import {
  capabilityAcceptGuard,
  capabilityGrantGuard,
  capabilityRevokeGuard,
  capabilityRevokePrefill,
  capabilityRevokeProblem,
  grantOf,
  grantOfferOf,
  grantStateProblem,
  identityKeysOf,
  MAX_GRANT_MS,
  readGrantOffer,
  revocableGrants,
  type GrantReads,
  type IdentityKeysRead,
} from "@/lib/chain-transactions/wallet/grants";

/**
 * The permissions an identity gives keys, as GET /v1/identities/{p}/keys
 * serves them (chain-api `keys.rs`), and CAPABILITY_GRANT, _REVOKE and
 * _ACCEPT as the page judges them before any draft (chain-tx `ops.rs`
 * step 6, chain-exec `grant.rs`).
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;

const ME: Hex = `0x${"a1".repeat(32)}`;
const OTHER: Hex = `0x${"b2".repeat(32)}`;
const CURRENCY: Hex = `0x${"c3".repeat(32)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const MY_WALLET = `0x${"d4".repeat(20)}`;
const APP_KEY: Hex = `0x${"e5".repeat(32)}`;
const WALLET_KEY: Hex = `0x${"00".repeat(12)}${"f6".repeat(20)}`;
const DAY = 86_400_000;
const NOW = 1_800_000_000_000;

const grantJson = (over: Record<string, unknown> = {}) => ({
  grantId: `0x${"11".repeat(32)}`,
  version: 1,
  grantor: ME,
  granteeKind: 1,
  grantee: APP_KEY,
  ops: [OpType.RATING_SET, OpType.PROFILE_REPLACE],
  flags: 0,
  scopes: [],
  budgets: [
    { kind: 1, assetId: ZERO, limit: "500", spent: "20", left: "480" },
    {
      kind: 4,
      assetId: CURRENCY,
      limit: "2000000000000000000",
      spent: "500000000000000000",
      left: "1500000000000000000",
    },
  ],
  notBefore: NOW - DAY,
  expiresAt: NOW + 30 * DAY,
  status: "active",
  live: true,
  createdHeight: 40,
  grantSigner: null,
  grantSignerRecorded: false,
  ...over,
});

const keyJson = (
  keyId: Hex,
  keyType: number,
  grant: unknown,
  status = "active"
) => ({
  keyId,
  keyType,
  publicKey: keyType === 2 ? `0x${"77".repeat(32)}` : null,
  status,
  addedHeight: 40,
  revokedHeight: status === "revoked" ? 50 : null,
  lanesUsed: 1,
  grantId:
    (grant as { grantId?: string } | null)?.grantId ?? `0x${"99".repeat(32)}`,
  grant,
});

const ANSWER = {
  principalId: ME,
  timeMs: NOW,
  keys: [
    keyJson(APP_KEY, 2, grantJson()),
    keyJson(
      WALLET_KEY,
      1,
      grantJson({
        grantId: `0x${"22".repeat(32)}`,
        grantee: WALLET_KEY,
        version: 3,
        createdHeight: 60,
        expiresAt: NOW - DAY,
        live: false,
      })
    ),
    keyJson(
      `0x${"33".repeat(32)}`,
      2,
      grantJson({
        grantId: `0x${"33".repeat(32)}`,
        grantee: `0x${"33".repeat(32)}`,
        status: "revoked",
        version: 2,
        live: false,
      }),
      "revoked"
    ),
    keyJson(`0x${"44".repeat(32)}`, 2, null, "revoked"),
  ],
  more: false,
};

const KEYS = identityKeysOf(ANSWER) as IdentityKeysRead;

describe("an identity's keys and their grants", () => {
  it("reads the route's answer, its figures as numbers and amounts", () => {
    expect(KEYS.keys).toHaveLength(4);
    const grant = KEYS.keys[0]?.grant;
    expect(grant?.budgets[1]).toEqual({
      kind: 4,
      assetId: CURRENCY,
      limit: 2n * 10n ** 18n,
      spent: 5n * 10n ** 17n,
      left: 15n * 10n ** 17n,
    });
    expect(KEYS.keys[3]?.grant).toBeNull();
  });

  it.each([
    [
      "a key with no id",
      { ...ANSWER, keys: [{ ...ANSWER.keys[0], keyId: "0x12" }] },
    ],
    [
      "an amount that isn't whole",
      {
        ...ANSWER,
        keys: [
          keyJson(
            APP_KEY,
            2,
            grantJson({
              budgets: [
                {
                  kind: 4,
                  assetId: CURRENCY,
                  limit: "1.5",
                  spent: "0",
                  left: "1",
                },
              ],
            })
          ),
        ],
      },
    ],
    [
      "a grant that doesn't read",
      { ...ANSWER, keys: [keyJson(APP_KEY, 2, { grantId: "0x11" })] },
    ],
    ["no word on whether there are more", { ...ANSWER, more: undefined }],
  ])("reads nothing from %s", (_name, answer) => {
    expect(identityKeysOf(answer)).toBeNull();
  });

  it("names a status it doesn't know as unknown, without dropping the grant", () => {
    expect(grantOf(grantJson({ status: "paused" }))?.status).toBe("unknown");
  });

  it("offers back the grants still offered or active, newest first, ended ones too", () => {
    expect(revocableGrants(KEYS).map((r) => [r.keyId, r.keyType])).toEqual([
      [WALLET_KEY, 1],
      [APP_KEY, 2],
    ]);
  });

  it("fills a revoke from the picked grant, with no cutoff", () => {
    const grant = KEYS.keys[1]?.grant;
    if (grant === null || grant === undefined) {
      throw new Error("no grant");
    }
    expect(capabilityRevokePrefill(grant)).toEqual({
      grantId: `0x${"22".repeat(32)}`,
      expectedVersion: 3,
      p2pSeqCutoff: 0n,
    });
  });
});

describe("taking a permission back", () => {
  const revoke = (grantId: Hex, expectedVersion: number, keys = KEYS) =>
    capabilityRevokeProblem({ grantId, expectedVersion }, keys);

  it("takes an active grant at the version the signer saw, ended or not", () => {
    expect(revoke(`0x${"11".repeat(32)}`, 1)).toBeNull();
    expect(revoke(`0x${"22".repeat(32)}`, 3)).toBeNull();
  });

  it("refuses a stale version, an ended grant and another identity's", () => {
    expect(revoke(`0x${"22".repeat(32)}`, 2)).toBe("STALE_VERSION");
    expect(revoke(`0x${"33".repeat(32)}`, 2)).toBe("GRANT_NOT_LIVE");
    const theirs = identityKeysOf({
      ...ANSWER,
      keys: [keyJson(APP_KEY, 2, grantJson({ grantor: OTHER }))],
    }) as IdentityKeysRead;
    expect(revoke(`0x${"11".repeat(32)}`, 1, theirs)).toBe(
      "NOT_AUTHORIZED_FOR_OBJECT"
    );
  });

  it("refuses a grant the whole list doesn't hold, and leaves a longer list to the chain", () => {
    expect(revoke(`0x${"55".repeat(32)}`, 1)).toBe("NOT_LISTED");
    expect(
      revoke(`0x${"55".repeat(32)}`, 1, { ...KEYS, more: true })
    ).toBeNull();
  });

  it("says each refusal in words the page has", () => {
    for (const [id, version] of [
      [`0x${"22".repeat(32)}`, 2],
      [`0x${"33".repeat(32)}`, 2],
      [`0x${"55".repeat(32)}`, 1],
    ] as const) {
      const say = capabilityRevokeGuard(
        { grantId: id, expectedVersion: version },
        KEYS
      );
      expect(say?.tone).toBe("bad");
      expect(messages[say?.key ?? ""]).toBeDefined();
    }
    expect(
      capabilityRevokeGuard(
        { grantId: `0x${"55".repeat(32)}`, expectedVersion: 1 },
        KEYS
      )?.key
    ).toBe("transactions.do.permitEnd.notListed");
  });
});

describe("giving a permission", () => {
  const body = (
    over: Partial<CapabilityGrantBody> = {}
  ): CapabilityGrantBody => ({
    granteeKind: 1,
    grantee: `0x${"66".repeat(32)}`,
    granteeKeyType: 2,
    granteePublicKey: `0x${"88".repeat(32)}`,
    ops: [OpType.PROFILE_REPLACE],
    flags: 0,
    scopes: [],
    budgets: [{ kind: 4, assetId: CURRENCY, limit: 10n ** 18n }],
    notBefore: 0n,
    expiresAt: BigInt(NOW + 30 * DAY),
    acceptMode: 1,
    ...over,
  });
  const reads: GrantReads = {
    keys: KEYS,
    wallets: [MY_WALLET],
    currencyAsset: CURRENCY,
    nowMs: NOW,
  };
  const keyOf = (b: CapabilityGrantBody, r: GrantReads = reads) =>
    capabilityGrantGuard(b, r)?.key ?? null;

  it("takes a grant every rule set takes", () => {
    expect(keyOf(body())).toBeNull();
    expect(
      keyOf(
        body({
          ops: [OpType.RATING_SET, LaterOpType.PTDH_RATE],
          budgets: [
            { kind: 2, assetId: ZERO, limit: 5n },
            { kind: 4, assetId: CURRENCY, limit: 1n },
          ],
          notBefore: BigInt(NOW + DAY),
          expiresAt: BigInt(NOW + DAY + MAX_GRANT_MS),
        })
      )
    ).toBeNull();
  });

  it.each([
    ["another identity", body({ granteeKind: 2 }), "identity"],
    [
      "a kind only a wallet signs",
      body({ ops: [OpType.NONCE_SKIP] }),
      "walletOnly",
    ],
    ["proxy TDH grants", body({ ops: [OpType.PTDH_GRANT] }), "walletOnly"],
    ["payments", body({ ops: [OpType.BALANCE_TRANSFER] }), "payments"],
    ["no fee limit", body({ budgets: [] }), "feeLimit"],
    [
      "a fee limit in another currency",
      body({ budgets: [{ kind: 4, assetId: ZERO, limit: 1n }] }),
      "limits",
    ],
    [
      "a payment limit",
      body({
        budgets: [
          { kind: 3, assetId: CURRENCY, limit: 1n },
          { kind: 4, assetId: CURRENCY, limit: 1n },
        ],
      }),
      "limits",
    ],
    [
      "a limit of zero",
      body({ budgets: [{ kind: 4, assetId: CURRENCY, limit: 0n }] }),
      "limits",
    ],
    [
      "the same limit twice",
      body({
        budgets: [
          { kind: 1, assetId: ZERO, limit: 1n },
          { kind: 1, assetId: ZERO, limit: 2n },
          { kind: 4, assetId: CURRENCY, limit: 1n },
        ],
      }),
      "limits",
    ],
    [
      "ratings with no REP or NIC limit",
      body({ ops: [OpType.RATING_SET] }),
      "ratingLimit",
    ],
    ["an end already past", body({ expiresAt: BigInt(NOW) }), "ended"],
    [
      "an end before its start",
      body({ notBefore: BigInt(NOW + 2 * DAY), expiresAt: BigInt(NOW + DAY) }),
      "ended",
    ],
    [
      "more than a year",
      body({ expiresAt: BigInt(NOW + MAX_GRANT_MS + 1) }),
      "tooLong",
    ],
  ])("refuses %s before the block", (_name, b, word) => {
    expect(keyOf(b)).toBe(`transactions.do.permit.refused.${word}`);
    expect(messages[`transactions.do.permit.refused.${word}`]).toBeDefined();
  });

  it("refuses a key already acting, one of its own wallets, and a full set of keys", () => {
    expect(grantStateProblem(body({ grantee: APP_KEY }), reads)).toBe(
      "KEY_ALREADY_ENROLLED"
    );
    const mine = `0x${"00".repeat(12)}${MY_WALLET.slice(2)}` as Hex;
    expect(
      grantStateProblem(
        body({ grantee: mine, granteeKeyType: 1, granteePublicKey: "0x" }),
        reads
      )
    ).toBe("ADDRESS_BOUND");
    // A wallet's word only: the same 20 bytes after other bytes name no wallet.
    expect(
      grantStateProblem(
        body({
          grantee: `0x${"01".repeat(12)}${MY_WALLET.slice(2)}` as Hex,
          granteeKeyType: 1,
          granteePublicKey: "0x",
        }),
        reads
      )
    ).toBeNull();
    const full = {
      ...KEYS,
      keys: Array.from({ length: 64 }, (_, i) => ({
        keyId: `0x${i.toString(16).padStart(64, "0")}` as Hex,
        keyType: 2,
        status: "active" as const,
        grant: null,
      })),
    };
    expect(grantStateProblem(body(), { ...reads, keys: full })).toBe(
      "SESSION_KEY_LIMIT"
    );
    expect(keyOf(body({ grantee: APP_KEY }))).toBe(
      "transactions.records.CAPABILITY_GRANT.refused.KEY_ALREADY_ENROLLED"
    );
    expect(keyOf(body(), { ...reads, keys: full })).toBe(
      "transactions.records.refused.SESSION_KEY_LIMIT"
    );
  });

  it("enrolls a key again once its grant is taken back", () => {
    expect(
      grantStateProblem(body({ grantee: `0x${"33".repeat(32)}` }), reads)
    ).toBeNull();
  });
});

describe("answering a permission", () => {
  const answer = {
    grantId: `0x${"11".repeat(32)}` as Hex,
    expectedVersion: 1,
    accept: true,
  };

  it("says the chain doesn't take answers while GET /v1/ops leaves them out", () => {
    expect(
      capabilityAcceptGuard(answer, { listedOps: ["CAPABILITY_GRANT"] })
    ).toEqual({
      tone: "bad",
      key: "transactions.do.permitAccept.notYet",
    });
    expect(
      capabilityAcceptGuard(answer, { listedOps: ["CAPABILITY_ACCEPT"] })
    ).toBeNull();
  });

  // As chain-api `json.rs` writes the record: integers to 32 bits as
  // numbers, wider ones as decimal strings.
  const fields = {
    version: 3,
    grantor: OTHER.toUpperCase().replace("0X", "0x"),
    granteeKind: 2,
    grantee: ME,
    ops: [0x0102, 0x0701],
    flags: 0,
    scopes: [],
    budgets: [],
    notBefore: "0",
    expiresAt: "1800000000000",
    acceptMode: 1,
    status: 1,
  };

  it("reads the whole grant a person is asked to accept", () => {
    expect(grantOfferOf(fields)).toEqual({
      version: 3,
      grantor: OTHER,
      ops: [0x0102, 0x0701],
      notBefore: 0,
      expiresAt: 1_800_000_000_000,
    });
    for (const broken of [
      { ...fields, grantor: "0x12" },
      { ...fields, ops: ["0x0102"] },
      { ...fields, expiresAt: "soon" },
      { ...fields, version: undefined },
      null,
    ]) {
      expect(grantOfferOf(broken)).toBeNull();
    }
  });

  it("reads it by its id from its state record, and says when it can't", async () => {
    const getState = jest.spyOn(chainGateway, "getState");
    const id = `0x${"11".repeat(32)}` as Hex;
    try {
      getState.mockResolvedValue({ key: id, value: "0x", valueFields: fields });
      await expect(readGrantOffer(id)).resolves.toMatchObject({ version: 3 });
      expect(getState).toHaveBeenCalledWith(
        `0x0301${"11".repeat(32)}`,
        undefined
      );
      getState.mockResolvedValue({ key: id, value: null, valueFields: null });
      await expect(readGrantOffer(id)).resolves.toBeNull();
      getState.mockResolvedValue({
        key: id,
        value: "0x",
        valueFields: { ...fields, ops: "all" },
      });
      await expect(readGrantOffer(id)).resolves.toBe("unknown");
      getState.mockRejectedValue(new Error("offline"));
      await expect(readGrantOffer(id)).resolves.toBe("unknown");
    } finally {
      getState.mockRestore();
    }
  });
});
