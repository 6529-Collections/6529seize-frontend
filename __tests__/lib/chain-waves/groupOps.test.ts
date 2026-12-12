import type { Hex } from "viem";
import type { ChainDraft } from "@/lib/chain-identity/gateway";
import { digestOf, verifyDraft } from "@/lib/chain-identity/operation";
import {
  addressWord,
  groupCreate,
  groupReplace,
  GroupMemberKind,
  GroupMetric,
  GroupPredicateMode,
  NO_BOUND,
  type ChainGroupDefinition,
} from "@/lib/chain-waves/groupOps";

const ZERO: Hex = `0x${"00".repeat(32)}`;
const PRINCIPAL: Hex = `0x${"11".repeat(32)}`;
const WALLET: Hex = "0x1111111111111111111111111111111111111111";
const GROUP: Hex = `0x${"41".repeat(32)}`;
const CATEGORY: Hex = `0x${"ca".repeat(32)}`;
const RATER: Hex = `0x${"aa".repeat(32)}`;
const DEF_HASH: Hex = `0x${"d6".repeat(32)}`;
const ACTOR = { kind: "wallet", address: WALLET } as const;
const ALICE = addressWord("0x00000000000000000000000000000000000000a1");
const BOB = addressWord("0x00000000000000000000000000000000000000b2");

const definition = (
  over: Partial<ChainGroupDefinition> = {}
): ChainGroupDefinition => ({
  predicateMode: GroupPredicateMode.ALL_CLAUSES,
  clauses: [
    {
      metric: GroupMetric.TDH,
      category: ZERO,
      rater: ZERO,
      min: 1000n,
      max: NO_BOUND,
    },
  ],
  includes: [],
  excludes: [],
  defHash: DEF_HASH,
  ...over,
});

/** A draft as the gateway answers it, its txId from the pinned types. */
function draftOf(
  primaryType: string,
  body: Readonly<Record<string, unknown>>
): ChainDraft {
  const typedData = {
    domain: {
      name: "6529 Network",
      version: "1",
      salt: `0x${"ab".repeat(32)}`,
    },
    primaryType,
    types: {},
    message: {
      header: {
        ruleVersion: 16,
        principal: PRINCIPAL,
        keyType: 1,
        keyId: `0x${"00".repeat(12)}${WALLET.slice(2)}`,
        authRef: ZERO,
        nonceLane: 0,
        nonce: "4",
        notBefore: "0",
        expiresAt: "1796630000000",
        ethRefNumber: "0",
        ethRefHash: ZERO,
        feeMode: 0,
        sponsorRef: ZERO,
        maxFee: "1000",
        maxWork: "500000",
        tipPerRU: "0",
      },
      body,
    },
  };
  return {
    txId: digestOf(typedData as never),
    typedData,
    fee: { maxFee: "1000", maxWork: "500000", worst: "1000", sizeBytes: 300 },
  } as unknown as ChainDraft;
}

describe("GROUP_CREATE", () => {
  it("spells out every field, the controller absent for the signer", () => {
    const { request, primaryType } = groupCreate(
      PRINCIPAL,
      ACTOR,
      definition()
    );
    expect(primaryType).toBe("GroupCreate");
    expect(request).toEqual({
      opType: "GROUP_CREATE",
      principal: PRINCIPAL,
      keyType: 1,
      signer: WALLET,
      body: {
        controller: null,
        visibility: 1,
        defHash: DEF_HASH,
        predicateMode: 2,
        clauses: [
          {
            metric: 1,
            category: ZERO,
            rater: ZERO,
            min: "1000",
            max: NO_BOUND.toString(),
          },
        ],
        includes: [],
        excludes: [],
      },
    });
  });

  it("accepts the gateway's draft with a zero controller, and refuses another controller", () => {
    const { request, primaryType } = groupCreate(
      PRINCIPAL,
      ACTOR,
      definition()
    );
    const body = {
      ...(request.body as Record<string, unknown>),
      controller: ZERO,
    };
    expect(() =>
      verifyDraft(draftOf(primaryType, body), request, primaryType)
    ).not.toThrow();
    expect(() =>
      verifyDraft(
        draftOf(primaryType, { ...body, controller: RATER }),
        request,
        primaryType
      )
    ).toThrow();
  });

  it("orders each set by its encoded bytes: members by kind then value, clauses by metric, a negative bound after a positive", () => {
    const { request } = groupCreate(
      PRINCIPAL,
      ACTOR,
      definition({
        clauses: [
          {
            metric: GroupMetric.NIC,
            category: ZERO,
            rater: ZERO,
            min: 5n,
            max: NO_BOUND,
          },
          {
            metric: GroupMetric.REP,
            category: CATEGORY,
            rater: ZERO,
            min: -5n,
            max: NO_BOUND,
          },
          {
            metric: GroupMetric.REP,
            category: CATEGORY,
            rater: ZERO,
            min: 5n,
            max: NO_BOUND,
          },
        ],
        includes: [
          { kind: GroupMemberKind.ADDRESS, value: BOB },
          { kind: GroupMemberKind.PRINCIPAL, value: RATER },
          { kind: GroupMemberKind.ADDRESS, value: ALICE },
        ],
      })
    );
    const body = request.body as {
      clauses: { metric: number; min: string }[];
      includes: { kind: number; value: Hex }[];
    };
    expect(body.clauses.map((c) => [c.metric, c.min])).toEqual([
      [2, "5"],
      [2, "-5"],
      [3, "5"],
    ]);
    expect(body.includes.map((m) => [m.kind, m.value])).toEqual([
      [1, RATER],
      [2, ALICE],
      [2, BOB],
    ]);
  });

  it.each([
    [
      "17 people",
      {
        includes: Array.from({ length: 17 }, (_, i) => ({
          kind: GroupMemberKind.ADDRESS,
          value: addressWord(`0x${(i + 1).toString(16).padStart(40, "0")}`),
        })),
      },
    ],
    [
      "the same person twice",
      {
        includes: [
          { kind: GroupMemberKind.ADDRESS, value: ALICE },
          { kind: GroupMemberKind.ADDRESS, value: ALICE },
        ],
      },
    ],
    [
      "a person both listed and left out",
      {
        includes: [{ kind: GroupMemberKind.ADDRESS, value: ALICE }],
        excludes: [{ kind: GroupMemberKind.ADDRESS, value: ALICE }],
      },
    ],
    [
      "an address member that isn't an address word",
      { includes: [{ kind: GroupMemberKind.ADDRESS, value: RATER }] },
    ],
    [
      "a rater without a category",
      {
        clauses: [
          {
            metric: GroupMetric.REP,
            category: ZERO,
            rater: RATER,
            min: 1n,
            max: NO_BOUND,
          },
        ],
      },
    ],
    [
      "a category on TDH",
      {
        clauses: [
          {
            metric: GroupMetric.TDH,
            category: CATEGORY,
            rater: ZERO,
            min: 1n,
            max: NO_BOUND,
          },
        ],
      },
    ],
    [
      "a reserved metric",
      {
        clauses: [
          { metric: 4, category: ZERO, rater: ZERO, min: 1n, max: NO_BOUND },
        ],
      },
    ],
    [
      "a minimum above the maximum",
      {
        clauses: [
          {
            metric: GroupMetric.TDH,
            category: ZERO,
            rater: ZERO,
            min: 2n,
            max: 1n,
          },
        ],
      },
    ],
    [
      "a bound outside int64",
      {
        clauses: [
          {
            metric: GroupMetric.TDH,
            category: ZERO,
            rater: ZERO,
            min: 0n,
            max: 1n << 63n,
          },
        ],
      },
    ],
    [
      "a list-only group with a clause",
      {
        predicateMode: GroupPredicateMode.LIST_ONLY,
        includes: [{ kind: GroupMemberKind.ADDRESS, value: ALICE }],
      },
    ],
    [
      "a list-only group with nobody listed",
      { predicateMode: GroupPredicateMode.LIST_ONLY, clauses: [] },
    ],
  ])("refuses %s before any draft", (_name, over) => {
    expect(() =>
      groupCreate(PRINCIPAL, ACTOR, definition(over as never))
    ).toThrow(RangeError);
  });
});

describe("GROUP_REPLACE", () => {
  it("names the group and the version it replaces, and keeps the controller", () => {
    const { request, primaryType } = groupReplace(PRINCIPAL, ACTOR, {
      groupId: GROUP,
      expectedVersion: 3,
      definition: definition({ defHash: null }),
    });
    expect(primaryType).toBe("GroupReplace");
    expect(request.body).toEqual({
      groupId: GROUP,
      expectedVersion: 3,
      newController: null,
      defHash: null,
      predicateMode: 2,
      clauses: [
        {
          metric: 1,
          category: ZERO,
          rater: ZERO,
          min: "1000",
          max: NO_BOUND.toString(),
        },
      ],
      includes: [],
      excludes: [],
    });
    expect(() =>
      verifyDraft(
        draftOf(primaryType, {
          ...(request.body as Record<string, unknown>),
          newController: ZERO,
          defHash: ZERO,
        }),
        request,
        primaryType
      )
    ).not.toThrow();
  });

  it.each([0, 1.5, 0x1_0000_0000])(
    "refuses expectedVersion %s",
    (expectedVersion) => {
      expect(() =>
        groupReplace(PRINCIPAL, ACTOR, {
          groupId: GROUP,
          expectedVersion,
          definition: definition(),
        })
      ).toThrow(RangeError);
    }
  );
});
