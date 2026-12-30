import { keccak256, stringToHex, toHex, type Hex } from "viem";
import {
  draftOf,
  VOTER,
  WALLET,
} from "@/__tests__/lib/chain-waves/wavesDraftFixture";
import { typeHash } from "@/lib/chain/codec/eip712";
import { primaryStruct } from "@/lib/chain/codec/envelope";
import { encodeCe } from "@/lib/chain/codec/ce";
import {
  GRANT_SCOPE_FLAG,
  PTDH_END_SET,
  PTDH_END_SET_BODY,
  PTDH_GRANT,
  PTDH_REVOKE,
} from "@/lib/chain/codec/ops";
import { PTDH_PARAMS } from "@/lib/chain/codec/rules";
import {
  ChainOperationError,
  verifyDraft,
} from "@/lib/chain-identity/operation";
import {
  pinnedTypes,
  type PinnedTypes,
} from "@/lib/chain-identity/typedDataTypes";
import type { PtdhParty, PtdhScope } from "@/lib/chain-ptdh/gateway";
import {
  grantScopeId,
  grantScopeOf,
  ptdhEndSetRequest,
  ptdhGrantRequest,
  ptdhRevokeRequest,
  type PtdhActor,
  type PtdhEndSetGrant,
  type PtdhGrantInput,
} from "@/lib/chain-ptdh/ops";
import { PTDH_BODY_TYPES, PTDH_SCOPE_ENCODINGS } from "./fixtures/ptdhVectors";

/**
 * Proxy TDH's write requests: the typed data this site signs for them,
 * pinned to the validator's type hashes (ptdhVectors.ts), the requests
 * themselves, and what they refuse before a wallet is asked to sign.
 */

/** EIP-712's encodeType over pinned types: `primary`, then the rest by name. */
function encodeTypeOf(types: PinnedTypes, primary: string): string {
  const one = (name: string) => {
    const fields = (types[name] ?? []).map(
      (field) => field.type + " " + field.name
    );
    return `${name}(${fields.join(",")})`;
  };
  return [
    one(primary),
    ...Object.keys(types)
      .filter((name) => name !== primary)
      .sort()
      .map(one),
  ].join("");
}

/** The pinned types a body names, without the primary type and the header. */
const bodyTypes = (primary: string): PinnedTypes =>
  Object.fromEntries(
    Object.entries(pinnedTypes(primary) ?? {}).filter(
      ([name]) => name !== primary && name !== "TxHeader"
    )
  );

const GRANTOR: Hex = VOTER;
const wallet = { kind: "wallet", address: WALLET } as const;
const session = {
  kind: "session",
  keyId: `0x${"5e".repeat(32)}`,
  grantId: `0x${"6a".repeat(32)}`,
} as const;
const grantor: PtdhActor = { principal: GRANTOR, signer: wallet };

const identity = (byte: string): PtdhParty => ({
  kind: "identity",
  principalId: `0x${byte.repeat(32)}`,
  wallet: null,
});
const holderWallet = (address: string): PtdhParty => ({
  kind: "wallet",
  principalId: null,
  wallet: address as Hex,
});

const WAVE_A: Hex = `0x${"a1".repeat(32)}`;
const WAVE_B: Hex = `0x${"0b".repeat(32)}`;
const HOLDER_WALLET = "0xAbCdEf0123456789aBcDeF0123456789AbCdEf01";
/** Another wallet of the grantor's, beside the one that signs. */
const GRANTOR_OTHER_WALLET = "0x00000000000000000000000000000000000000Ce";
/** The TDH day in force on the day of the grants. */
const TDH_DAY = 20_700;

const grantInput = (patch: Partial<PtdhGrantInput> = {}): PtdhGrantInput => ({
  scope: {
    flags: GRANT_SCOPE_FLAG.NIC,
    categories: [],
    repWaves: [],
    waves: [WAVE_A, WAVE_B],
    decisions: [],
  },
  endDay: 20_800,
  tdhDay: TDH_DAY,
  grantees: [identity("2b"), holderWallet(HOLDER_WALLET)],
  amounts: [5_000n, 7n],
  grantorWallets: [WALLET, GRANTOR_OTHER_WALLET],
  ...patch,
});

/** The ChainOperationError a call throws, as the page reads it. */
function refusal(run: () => unknown) {
  try {
    run();
  } catch (error) {
    if (error instanceof ChainOperationError) {
      return {
        reason: error.reason,
        message: error.message,
        values: error.values,
      };
    }
    throw error;
  }
  return null;
}

const ids = (count: number): Hex[] =>
  Array.from(
    { length: count },
    (_, index) => `0x${(index + 1).toString(16).padStart(64, "0")}` as Hex
  );

describe("proxy TDH's typed data, pinned to the validator's vectors", () => {
  it.each([
    ["PtdhGrant", "PtdhGrantBody"],
    ["PtdhRevoke", "PtdhRevokeBody"],
    ["PtdhEndSet", "PtdhEndSetBody"],
  ] as const)("pins %s's body as the vectors give it", (primary, body) => {
    const encoded = encodeTypeOf(bodyTypes(primary), body);
    expect(encoded).toBe(PTDH_BODY_TYPES[body].encodeType);
    expect(keccak256(stringToHex(encoded))).toBe(
      PTDH_BODY_TYPES[body].typeHash
    );
  });

  it("gives the codec's type hash for the whole operation", () => {
    for (const op of [PTDH_GRANT, PTDH_REVOKE, PTDH_END_SET]) {
      const types = pinnedTypes(op.primaryType) ?? {};
      const encoded = encodeTypeOf(types, op.primaryType);
      expect(keccak256(stringToHex(encoded))).toBe(typeHash(primaryStruct(op)));
    }
  });
});

describe("ptdhGrantRequest", () => {
  it("builds PTDH_GRANT as the chain drafts it, and the pinned types give its txId", () => {
    const op = ptdhGrantRequest(grantor, grantInput());
    const walletWord = `0x${"00".repeat(12)}${HOLDER_WALLET.slice(2).toLowerCase()}`;
    const body = {
      scope: {
        flags: GRANT_SCOPE_FLAG.NIC,
        categories: [],
        repWaves: [],
        // Ascending, as the chain takes a scope's lists.
        waves: [WAVE_B, WAVE_A],
        decisions: [],
      },
      endDay: 20_800,
      grantees: [
        { kind: 1, id: `0x${"2b".repeat(32)}` },
        { kind: 2, id: walletWord },
      ],
      amounts: ["5000", "7"],
    };
    expect(op.primaryType).toBe("PtdhGrant");
    expect(op.request).toEqual({
      opType: "PTDH_GRANT",
      principal: GRANTOR,
      keyType: 1,
      signer: WALLET,
      body,
    });
    const draft = draftOf(
      PTDH_GRANT,
      {},
      { ...body, amounts: [5_000n, 7n] },
      body
    );
    expect(() => verifyDraft(draft, op.request, op.primaryType)).not.toThrow();
  });

  it("takes one amount for every holder, up to uint64, and as many holders as maxGranteesPerTx", () => {
    const most = Array.from(
      { length: PTDH_PARAMS.MAX_GRANTEES_PER_TX },
      (_, k) => identity((k + 32).toString(16))
    );
    const op = ptdhGrantRequest(
      grantor,
      grantInput({ grantees: most, amounts: [(1n << 64n) - 1n] })
    );
    expect(op.request.body["amounts"]).toEqual(["18446744073709551615"]);
    expect(op.request.body["grantees"]).toHaveLength(20);
  });

  it("takes 18 holders once one is a wallet", () => {
    const grantees = [
      ...Array.from({ length: 17 }, (_, k) => identity((k + 32).toString(16))),
      holderWallet(HOLDER_WALLET),
    ];
    const op = ptdhGrantRequest(
      grantor,
      grantInput({ grantees, amounts: [1n] })
    );
    expect(op.request.body["grantees"]).toHaveLength(18);
  });

  it.each([2, 366])(
    "takes an end day %i days after the TDH day in force",
    (days) => {
      const op = ptdhGrantRequest(
        grantor,
        grantInput({ endDay: TDH_DAY + days })
      );
      expect(op.request.body["endDay"]).toBe(TDH_DAY + days);
    }
  );

  it("drops an id repeated in a scope and sorts each list, as the node's page does", () => {
    const op = ptdhGrantRequest(
      grantor,
      grantInput({
        scope: {
          ...grantInput().scope,
          waves: [
            WAVE_A,
            WAVE_B,
            WAVE_A,
            WAVE_B.toUpperCase().replace("0X", "0x") as Hex,
          ],
        },
      })
    );
    const scope = op.request.body["scope"] as { waves: Hex[] };
    expect(scope.waves).toEqual([WAVE_B, WAVE_A]);
    expect(op).toEqual(
      ptdhGrantRequest(
        grantor,
        grantInput({
          scope: { ...grantInput().scope, waves: [WAVE_B, WAVE_A] },
        })
      )
    );
  });

  it("drops repeats from every list of a scope, to the vectors' scopeId", () => {
    const vector = PTDH_SCOPE_ENCODINGS.find((row) => row.name === "mixed");
    const scope = vector?.scope;
    expect(scope).toBeDefined();
    const [category, repWave, wave, decision] = [
      scope?.categories[0],
      scope?.repWaves[0],
      scope?.waves[0],
      scope?.decisions[0],
    ] as [Hex, Hex, Hex, Hex];
    const upper = (id: Hex) => `0x${id.slice(2).toUpperCase()}` as Hex;
    const op = ptdhGrantRequest(
      grantor,
      grantInput({
        scope: {
          flags: scope?.flags ?? 0,
          categories: [category, upper(category), category],
          repWaves: [repWave, repWave],
          waves: [wave],
          decisions: [upper(decision), decision],
        },
      })
    );
    const sent = op.request.body["scope"] as PtdhGrantInput["scope"];
    expect(sent).toEqual(scope);
    expect(grantScopeId(sent)).toBe(vector?.scopeId);
  });

  it.each([
    [
      "no identity",
      () => ptdhGrantRequest({ principal: null, signer: wallet }, grantInput()),
      "Proxy TDH is granted by an identity.",
      {},
    ],
    [
      "a session key",
      () =>
        ptdhGrantRequest({ principal: GRANTOR, signer: session }, grantInput()),
      "Proxy TDH is granted with a wallet. A session key can't grant it.",
      {},
    ],
    [
      "no holders",
      () =>
        ptdhGrantRequest(grantor, grantInput({ grantees: [], amounts: [1n] })),
      "A grant names 1 to 20 holders.",
      { most: "20" },
    ],
    [
      "one holder past maxGranteesPerTx",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: Array.from({ length: 21 }, (_, k) =>
              identity((k + 32).toString(16))
            ),
            amounts: [1n],
          })
        ),
      "A grant names 1 to 20 holders.",
      { most: "20" },
    ],
    [
      "19 holders when one is a wallet",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [
              ...Array.from({ length: 18 }, (_, k) =>
                identity((k + 32).toString(16))
              ),
              holderWallet(HOLDER_WALLET),
            ],
            amounts: [1n],
          })
        ),
      "A grant names at most 18 holders when one is a wallet.",
      { most: "18" },
    ],
    [
      "more amounts than holders",
      () => ptdhGrantRequest(grantor, grantInput({ amounts: [1n, 2n, 3n] })),
      "Enter one amount for all holders, or one for each.",
      {},
    ],
    [
      "no amount",
      () => ptdhGrantRequest(grantor, grantInput({ amounts: [] })),
      "Enter one amount for all holders, or one for each.",
      {},
    ],
    [
      "an amount of 0",
      () => ptdhGrantRequest(grantor, grantInput({ amounts: [5n, 0n] })),
      "Each amount is at least 1 TDH.",
      { least: "1" },
    ],
    [
      "an amount over uint64",
      () => ptdhGrantRequest(grantor, grantInput({ amounts: [1n << 64n] })),
      "That amount is more than the 6529 Network takes.",
      {},
    ],
    [
      "a malformed identity id",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [
              identity("2b"),
              { kind: "identity", principalId: "0x1234", wallet: null },
            ],
          })
        ),
      "Holder 2 isn't an identity or a wallet.",
      { holder: "2" },
    ],
    [
      "a zero identity id",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({ grantees: [identity("00")], amounts: [1n] })
        ),
      "Holder 1 isn't an identity or a wallet.",
      { holder: "1" },
    ],
    [
      "a malformed wallet",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({ grantees: [identity("2b"), holderWallet("0x12")] })
        ),
      "Holder 2 isn't an identity or a wallet.",
      { holder: "2" },
    ],
    [
      "the zero wallet",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [holderWallet(`0x${"00".repeat(20)}`)],
            amounts: [1n],
          })
        ),
      "Holder 1 isn't an identity or a wallet.",
      { holder: "1" },
    ],
    [
      "a holder named twice",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [identity("2b"), identity("3c"), identity("2B")],
            amounts: [1n],
          })
        ),
      "Holder 3 is named twice.",
      { holder: "3" },
    ],
    [
      "a wallet named twice",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [
              holderWallet(HOLDER_WALLET),
              holderWallet(HOLDER_WALLET.toLowerCase()),
            ],
          })
        ),
      "Holder 2 is named twice.",
      { holder: "2" },
    ],
    [
      "the grantor's own identity as a holder",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [
              identity("2b"),
              { kind: "identity", principalId: GRANTOR, wallet: null },
            ],
            amounts: [1n],
          })
        ),
      "Holder 2: you can't grant proxy TDH to your own identity or its wallets.",
      { holder: "2" },
    ],
    [
      "the wallet that signs as a holder, in any case",
      () =>
        ptdhGrantRequest(
          {
            principal: GRANTOR,
            signer: { kind: "wallet", address: HOLDER_WALLET as Hex },
          },
          grantInput({
            grantees: [holderWallet(HOLDER_WALLET.toLowerCase())],
            amounts: [1n],
            grantorWallets: [HOLDER_WALLET.toUpperCase().replace("0X", "0x")],
          })
        ),
      "Holder 1: you can't grant proxy TDH to your own identity or its wallets.",
      { holder: "1" },
    ],
    [
      "a wallet list that is empty",
      () => ptdhGrantRequest(grantor, grantInput({ grantorWallets: [] })),
      "This wallet isn't listed as one of your identity's wallets. Try again, or sign with one that is.",
      {},
    ],
    [
      "a wallet list read for another identity",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({ grantorWallets: [HOLDER_WALLET] })
        ),
      "This wallet isn't listed as one of your identity's wallets. Try again, or sign with one that is.",
      {},
    ],
    [
      "a wallet list with padded text in it",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({ grantorWallets: [WALLET, ` ${GRANTOR_OTHER_WALLET}`] })
        ),
      "Your identity's wallets couldn't be read. Try again.",
      {},
    ],
    [
      "a wallet list with a key id in it",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({ grantorWallets: [WALLET, `0x${"5e".repeat(32)}`] })
        ),
      "Your identity's wallets couldn't be read. Try again.",
      {},
    ],
    [
      "another of the grantor's wallets as a holder, in any case",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            grantees: [
              identity("2b"),
              holderWallet(HOLDER_WALLET),
              holderWallet(
                GRANTOR_OTHER_WALLET.toUpperCase().replace("0X", "0x")
              ),
            ],
            amounts: [1n],
          })
        ),
      "Holder 3: you can't grant proxy TDH to your own identity or its wallets.",
      { holder: "3" },
    ],
    [
      "end day 0",
      () => ptdhGrantRequest(grantor, grantInput({ endDay: 0 })),
      "That end date isn't one the 6529 Network takes.",
      {},
    ],
    [
      "an end day past uint32",
      () => ptdhGrantRequest(grantor, grantInput({ endDay: 2 ** 32 })),
      "That end date isn't one the 6529 Network takes.",
      {},
    ],
    [
      "an end day 1 day after the TDH day in force",
      () => ptdhGrantRequest(grantor, grantInput({ endDay: TDH_DAY + 1 })),
      "A grant ends 2 to 366 days from today.",
      { least: String(TDH_DAY + 2), most: String(TDH_DAY + 366) },
    ],
    [
      "an end day 367 days after the TDH day in force",
      () => ptdhGrantRequest(grantor, grantInput({ endDay: TDH_DAY + 367 })),
      "A grant ends 2 to 366 days from today.",
      { least: String(TDH_DAY + 2), most: String(TDH_DAY + 366) },
    ],
    [
      "a TDH day that isn't a day number",
      () => ptdhGrantRequest(grantor, grantInput({ tdhDay: Number.NaN })),
      "Today's date on the 6529 Network isn't known yet.",
      {},
    ],
    [
      "a malformed scope id",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            scope: { ...grantInput().scope, waves: ["0x1234"] },
          })
        ),
      "The 6529 Network doesn't take what this grant covers.",
      {},
    ],
    [
      "a scope of all votes and ratings with NIC too",
      () =>
        ptdhGrantRequest(
          grantor,
          grantInput({
            scope: {
              ...grantInput().scope,
              flags: GRANT_SCOPE_FLAG.UNLIMITED | GRANT_SCOPE_FLAG.NIC,
              waves: [],
            },
          })
        ),
      "The 6529 Network doesn't take what this grant covers.",
      { field: "1", item: "0" },
    ],
  ])("refuses %s", (_name, run, message, values) => {
    expect(refusal(run)).toEqual({ reason: "rejected", message, values });
  });
});

describe("ptdhRevokeRequest", () => {
  it("builds PTDH_REVOKE with the ids ascending, and the pinned types give its txId", () => {
    const low: Hex = `0x${"0a".repeat(32)}`;
    const high: Hex = `0x${"F0".repeat(32)}`;
    const op = ptdhRevokeRequest(grantor, { grantIds: [high, low] });
    const body = { grantIds: [low, high.toLowerCase()] };
    expect(op.primaryType).toBe("PtdhRevoke");
    expect(op.request).toEqual({
      opType: "PTDH_REVOKE",
      principal: GRANTOR,
      keyType: 1,
      signer: WALLET,
      body,
    });
    const draft = draftOf(PTDH_REVOKE, {}, body, body);
    expect(() => verifyDraft(draft, op.request, op.primaryType)).not.toThrow();
  });

  it("lets a wallet that holds a grant on its own end it with no identity, and a session key end one for its identity", () => {
    const own = ptdhRevokeRequest(
      { principal: null, signer: wallet },
      { grantIds: ids(1) }
    );
    expect(own.request.principal).toBeNull();
    const bySession = ptdhRevokeRequest(
      { principal: GRANTOR, signer: session },
      { grantIds: ids(PTDH_PARAMS.MAX_REVOKES_PER_TX) }
    );
    expect(bySession.request).toMatchObject({
      keyType: 2,
      keyId: session.keyId,
      authRef: session.grantId,
    });
    expect(bySession.request.body["grantIds"]).toHaveLength(16);
  });

  it.each([
    [
      "no grant",
      () => ptdhRevokeRequest(grantor, { grantIds: [] }),
      "End 1 to 16 grants at a time.",
      { most: "16" },
    ],
    [
      "one grant past maxRevokesPerTx",
      () => ptdhRevokeRequest(grantor, { grantIds: ids(17) }),
      "End 1 to 16 grants at a time.",
      { most: "16" },
    ],
    [
      "a malformed grant id",
      () => ptdhRevokeRequest(grantor, { grantIds: [...ids(1), "0x1234"] }),
      "Grant 2 isn't a grant id.",
      { grant: "2" },
    ],
    [
      "a zero grant id",
      () => ptdhRevokeRequest(grantor, { grantIds: [`0x${"00".repeat(32)}`] }),
      "Grant 1 isn't a grant id.",
      { grant: "1" },
    ],
    [
      "a grant listed twice",
      () =>
        ptdhRevokeRequest(grantor, {
          grantIds: [`0x${"ab".repeat(32)}`, ...ids(1), `0x${"AB".repeat(32)}`],
        }),
      "Grant 3 is listed twice.",
      { grant: "3" },
    ],
    [
      "a malformed identity",
      () =>
        ptdhRevokeRequest(
          { principal: "0x12", signer: wallet },
          { grantIds: ids(1) }
        ),
      "That isn't an identity id.",
      {},
    ],
    [
      "a session key with no identity",
      () =>
        ptdhRevokeRequest(
          { principal: null, signer: session },
          { grantIds: ids(1) }
        ),
      "A session key acts only for an identity.",
      {},
    ],
  ])("refuses %s", (_name, run, message, values) => {
    expect(refusal(run)).toEqual({ reason: "rejected", message, values });
  });
});

describe("ptdhEndSetRequest", () => {
  /** A grant id from the vectors' logged PTDH_END_SET. */
  const GRANT_ID: Hex =
    "0x1c4a9c9e8404b971ad5740e8d81bb3240967e0222e58132f51593a0a44354465";
  const HOLDER: Hex = `0x${"2b".repeat(32)}`;
  const END_NOW = TDH_DAY + 60;
  const grant = (patch: Partial<PtdhEndSetGrant> = {}): PtdhEndSetGrant => ({
    grantId: GRANT_ID,
    grantor: GRANTOR,
    grantee: identity("2b"),
    endDay: END_NOW,
    status: "active",
    ...patch,
  });
  const proxy: PtdhActor = { principal: HOLDER, signer: wallet };
  const endSet = (
    actor: PtdhActor,
    endDay: number,
    patch: Partial<PtdhEndSetGrant> = {},
    tdhDay = TDH_DAY
  ) => ptdhEndSetRequest(actor, { grant: grant(patch), endDay, tdhDay });

  it("builds PTDH_END_SET as the chain drafts it, and the pinned types give its txId", () => {
    const op = endSet(grantor, 20_779);
    const body = { grantId: GRANT_ID, endDay: 20_779 };
    expect(op.primaryType).toBe("PtdhEndSet");
    expect(op.request).toEqual({
      opType: "PTDH_END_SET",
      principal: GRANTOR,
      keyType: 1,
      signer: WALLET,
      body,
    });
    const draft = draftOf(PTDH_END_SET, {}, body, body);
    expect(() => verifyDraft(draft, op.request, op.primaryType)).not.toThrow();
  });

  it("encodes its body as the grant id, then the end day as a big-endian uint32", () => {
    const bytes = encodeCe(PTDH_END_SET_BODY, {
      grantId: GRANT_ID,
      endDay: 20_779,
    });
    expect(bytes).toHaveLength(36);
    expect(toHex(bytes)).toBe(`${GRANT_ID}0000512b`);
  });

  it("lets the identity that granted it make the end earlier or later, 1 to 366 days from today", () => {
    for (const day of [TDH_DAY + 1, END_NOW - 1, END_NOW + 1, TDH_DAY + 366]) {
      expect(endSet(grantor, day).request.body["endDay"]).toBe(day);
    }
  });

  it("lets the proxy make the end earlier, never later", () => {
    expect(endSet(proxy, END_NOW - 10).request).toMatchObject({
      principal: HOLDER,
      body: { endDay: END_NOW - 10 },
    });
    expect(refusal(() => endSet(proxy, END_NOW + 1))).toEqual({
      reason: "rejected",
      message: "Only the identity that granted it can make it last longer.",
      values: {},
    });
  });

  it("lets a wallet that holds the grant on its own change it with no identity", () => {
    const op = endSet({ principal: null, signer: wallet }, END_NOW - 5, {
      grantee: holderWallet(WALLET.toUpperCase().replace("0X", "0x")),
    });
    expect(op.request.principal).toBeNull();
    expect(op.request.body["endDay"]).toBe(END_NOW - 5);
  });

  it.each([
    [
      "a session key",
      () => endSet({ principal: GRANTOR, signer: session }, END_NOW - 1),
      "A proxy's end date is changed with a wallet. A session key can't change it.",
      {},
    ],
    [
      "an identity that is neither side",
      () =>
        endSet(
          { principal: `0x${"3c".repeat(32)}`, signer: wallet },
          END_NOW - 1
        ),
      "Only the proxy or the identity that granted it can change when it ends.",
      {},
    ],
    [
      "a wallet with no identity that doesn't hold it",
      () =>
        endSet({ principal: null, signer: wallet }, END_NOW - 1, {
          grantee: holderWallet(HOLDER_WALLET),
        }),
      "Only the proxy or the identity that granted it can change when it ends.",
      {},
    ],
    [
      "a grant that has ended",
      () => endSet(grantor, END_NOW - 1, { status: "ended" }),
      "That proxy TDH has already ended.",
      {},
    ],
    [
      "a grant that has reached its end day",
      () => endSet(grantor, TDH_DAY + 30, { endDay: TDH_DAY }),
      "That proxy TDH has reached its end date.",
      {},
    ],
    [
      "the end day it has now",
      () => endSet(grantor, END_NOW),
      "That's when it ends now.",
      {},
    ],
    [
      "today",
      () => endSet(grantor, TDH_DAY),
      "A new end date is 1 to 366 days from today.",
      { least: String(TDH_DAY + 1), most: String(TDH_DAY + 366) },
    ],
    [
      "a day past a year from today",
      () => endSet(grantor, TDH_DAY + 367),
      "A new end date is 1 to 366 days from today.",
      { least: String(TDH_DAY + 1), most: String(TDH_DAY + 366) },
    ],
    [
      "day 0",
      () => endSet(grantor, 0),
      "That end date isn't one the 6529 Network takes.",
      {},
    ],
    [
      "a zero grant id, which step 6 refuses",
      () => endSet(grantor, END_NOW - 1, { grantId: `0x${"00".repeat(32)}` }),
      "That isn't a grant id.",
      {},
    ],
    [
      "a malformed identity",
      () => endSet({ principal: "0x12", signer: wallet }, END_NOW - 1),
      "That isn't an identity id.",
      {},
    ],
    [
      "an unknown TDH day",
      () => endSet(grantor, END_NOW - 1, {}, -1),
      "Today's date on the 6529 Network isn't known yet.",
      {},
    ],
  ])("refuses %s", (_name, run, message, values) => {
    expect(refusal(run)).toEqual({ reason: "rejected", message, values });
  });
});

describe("a scope the network read, back in GrantScope's form", () => {
  it("maps the vectors' mixed scope as the node words it, to its scopeId", () => {
    const vector = PTDH_SCOPE_ENCODINGS.find((row) => row.name === "mixed");
    const scope = vector?.scope;
    expect(scope).toBeDefined();
    const read: PtdhScope = {
      scopeId: vector?.scopeId ?? "0x",
      flags: scope?.flags ?? 0,
      unlimited: false,
      nic: true,
      repAnyCategory: false,
      repCategories: (scope?.categories ?? []).map((id) => ({
        id,
        name: null,
      })),
      waveRepAnyWave: false,
      waveRepWaves: scope?.repWaves ?? [],
      allDecisions: false,
      waves: scope?.waves ?? [],
      decisions: scope?.decisions ?? [],
      families: { rep: true, nic: true, waveRep: true, decisions: true },
    };
    expect(grantScopeOf(read)).toEqual(scope);
    expect(grantScopeId(grantScopeOf(read))).toBe(vector?.scopeId);
  });
});
