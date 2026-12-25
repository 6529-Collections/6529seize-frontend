import type { Hex } from "viem";
import type { ApiCreateGroupDescription } from "@/generated/models/ApiCreateGroupDescription";
import { ApiGroupFilterDirection } from "@/generated/models/ApiGroupFilterDirection";
import { ApiGroupTdhInclusionStrategy } from "@/generated/models/ApiGroupTdhInclusionStrategy";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { repCategoryId } from "@/lib/chain/codec/ids";
import {
  groupDefinitionOf,
  repRaterOf,
} from "@/lib/chain-waves/groupDefinition";
import { addressWord, NO_BOUND } from "@/lib/chain-waves/groupOps";

const ZERO: Hex = `0x${"00".repeat(32)}`;
const RATER: Hex = `0x${"aa".repeat(32)}`;
const DEF_HASH: Hex = `0x${"d6".repeat(32)}`;
const ALICE = "0x00000000000000000000000000000000000000A1";
const BOB = "0x00000000000000000000000000000000000000b2";

const form = (
  over: Partial<ApiCreateGroupDescription> = {}
): ApiCreateGroupDescription => ({
  tdh: {
    min: null,
    max: null,
    inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
  },
  rep: {
    min: null,
    max: null,
    category: null,
    user_identity: null,
    direction: ApiGroupFilterDirection.Received,
  },
  cic: {
    min: null,
    max: null,
    user_identity: null,
    direction: ApiGroupFilterDirection.Received,
  },
  level: { min: null, max: null },
  owns_nfts: [],
  identity_addresses: null,
  excluded_identity_addresses: null,
  ...over,
});

const define = (
  group: ApiCreateGroupDescription,
  rater: Hex | null = null,
  isPrivate = false
) => groupDefinitionOf(group, { rater, defHash: DEF_HASH, isPrivate });

const refusalOf = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(ChainOperationError);
    return (error as Error).message;
  }
  throw new Error("not refused");
};

describe("groupDefinitionOf", () => {
  it("carries TDH, REP and NIC limits, an open end as no bound", () => {
    expect(
      define(
        form({
          tdh: {
            min: 1000,
            max: null,
            inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
          },
          rep: {
            min: null,
            max: 50,
            category: "Meme and Pebble Maxis",
            user_identity: null,
            direction: ApiGroupFilterDirection.Received,
          },
          cic: {
            min: -10,
            max: 10,
            user_identity: null,
            direction: ApiGroupFilterDirection.Received,
          },
        })
      )
    ).toEqual({
      predicateMode: 2,
      clauses: [
        { metric: 1, category: ZERO, rater: ZERO, min: 1000n, max: NO_BOUND },
        {
          metric: 2,
          category: repCategoryId("Meme and Pebble Maxis"),
          rater: ZERO,
          min: -NO_BOUND,
          max: 50n,
        },
        { metric: 3, category: ZERO, rater: ZERO, min: -10n, max: 10n },
      ],
      includes: [],
      excludes: [],
      defHash: DEF_HASH,
    });
  });

  it("names the rater whose REP counts, with its category", () => {
    const group = form({
      rep: {
        min: 1,
        max: null,
        category: "Art",
        user_identity: "punk",
        direction: ApiGroupFilterDirection.Received,
      },
    });
    expect(repRaterOf(group)).toBe("punk");
    expect(define(group, RATER).clauses).toEqual([
      {
        metric: 2,
        category: repCategoryId("Art"),
        rater: RATER,
        min: 1n,
        max: NO_BOUND,
      },
    ]);
  });

  it("makes a list of people with no limit a list-only group, by wallet", () => {
    expect(
      define(
        form({
          identity_addresses: [ALICE],
          excluded_identity_addresses: [BOB],
        })
      )
    ).toEqual({
      predicateMode: 1,
      clauses: [],
      includes: [{ kind: 2, value: addressWord(ALICE.toLowerCase() as Hex) }],
      excludes: [{ kind: 2, value: addressWord(BOB as Hex) }],
      defHash: DEF_HASH,
    });
  });

  it("keeps a list beside limits: listed people are in either way", () => {
    const definition = define(
      form({
        tdh: {
          min: 1,
          max: null,
          inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
        },
        identity_addresses: [ALICE, ALICE.toLowerCase()],
      })
    );
    expect(definition.predicateMode).toBe(2);
    expect(definition.includes).toHaveLength(1);
  });

  it.each<[string, Partial<ApiCreateGroupDescription>, boolean?]>([
    [
      "xTDH",
      {
        tdh: {
          min: 1,
          max: null,
          inclusion_strategy: ApiGroupTdhInclusionStrategy.Xtdh,
        },
      },
    ],
    ["a level", { level: { min: 10, max: null } }],
    ["NFT ownership", { owns_nfts: [{ name: "MEMES", tokens: [] }] as never }],
    ["an xTDH grant", { is_beneficiary_of_grant_id: "grant-1" }],
    [
      "REP given",
      {
        rep: {
          min: 1,
          max: null,
          category: "Art",
          user_identity: "punk",
          direction: ApiGroupFilterDirection.Sent,
        },
      },
    ],
    [
      "one person's NIC",
      {
        cic: {
          min: 1,
          max: null,
          user_identity: "punk",
          direction: ApiGroupFilterDirection.Received,
        },
      },
    ],
    [
      "a REP category with no bound",
      {
        rep: {
          min: null,
          max: null,
          category: "Art",
          user_identity: null,
          direction: ApiGroupFilterDirection.Received,
        },
      },
    ],
    [
      "a category the chain can't name",
      {
        rep: {
          min: 1,
          max: null,
          category: "#nope",
          user_identity: null,
          direction: ApiGroupFilterDirection.Received,
        },
      },
    ],
    [
      "17 people",
      {
        identity_addresses: Array.from(
          { length: 17 },
          (_, i) => `0x${(i + 1).toString(16).padStart(40, "0")}`
        ),
      },
    ],
    [
      "a person both listed and left out",
      { identity_addresses: [ALICE], excluded_identity_addresses: [ALICE] },
    ],
    ["a wallet it can't read", { identity_addresses: ["punk.eth"] }],
    [
      "a minimum above the maximum",
      {
        tdh: {
          min: 5,
          max: 1,
          inclusion_strategy: ApiGroupTdhInclusionStrategy.Tdh,
        },
      },
    ],
    ["no limit and nobody listed", {}],
    ["a private group", { identity_addresses: [ALICE] }, true],
  ])("refuses %s with a sentence", (_name, over, isPrivate = false) => {
    expect(refusalOf(() => define(form(over), null, isPrivate))).toMatch(/\.$/);
  });

  it("refuses a rater without a category", () => {
    const group = form({
      rep: {
        min: 1,
        max: null,
        category: null,
        user_identity: "punk",
        direction: ApiGroupFilterDirection.Received,
      },
    });
    expect(refusalOf(() => define(group, RATER))).toBe(
      "On the 6529 Network a REP limit from one person needs a category. Add one, then try again."
    );
  });
});
