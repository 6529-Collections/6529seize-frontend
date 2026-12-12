/**
 * @jest-environment node
 */
import type { Hex } from "viem";

import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { chainGatewayGet } from "@/lib/chain-identity/gateway";
import {
  acceptPicks,
  classAddGuard,
  collectionFactsOf,
  collectionFeeGuard,
  creatorAcceptBody,
  creatorAcceptGuard,
  creatorBits,
  editionPicks,
  NFT_PAGE,
  nftTermsOf,
  readCollection,
  readNftTerms,
  readWork,
  readWorksOf,
  workFactsOf,
  type CollectionFacts,
  type NftTerms,
  type WorkFacts,
  type WorkRow,
} from "@/lib/chain-assets/works";
import { refusalKey } from "@/lib/chain-transactions/records/index";

/**
 * The collection, acceptance and class screens' reads, checks and
 * pickers, each fed the answers the 6529 validator's API gives at
 * 0d5bd14f (chain-api reads.rs `work`, `collection` and `works_of`;
 * draft.rs ops_json's `nft`), and checked against the chain's own order
 * of refusals (chain-exec `handlers/nft.rs`).
 */

jest.mock("@/lib/chain-identity/gateway", () => ({
  ...jest.requireActual("@/lib/chain-identity/gateway"),
  chainGatewayGet: jest.fn(),
}));

const get = chainGatewayGet as jest.Mock;
const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const word = (byte: string) => `0x${byte.repeat(32)}` as Hex;
const ZERO = word("00");
const WORK = word("a1");
const COLLECTION = word("c1");
const MAKER = word("11");
const SECOND = word("12");
const MERGED = word("13");
const OTHER = word("14");
const WALLET = "0x9c1f2e3d4c5b6a7980716253443526170819fa0b";
const NOW = 1_800_000_000_000;
const DAY = 86_400_000;

const TERMS: NftTerms = {
  collectionCreateFee: 5n * 10n ** 18n,
  workCreateFee: 10n ** 18n,
  maxWorkCreators: 16,
  maxWorkClasses: 16,
  maxSplitRecipients: 16,
  maxMintRecipients: 16,
  maxMintUnits: 16,
  maxRoyaltyBps: 10_000,
  draftLifeMs: 30 * DAY,
};

/** draft.rs ops_json's `nft`, as rule version 12's preview gives it. */
const termsAnswer = () => ({
  collectionCreateFee: "5000000000000000000",
  workCreateFee: "1000000000000000000",
  maxWorkCreators: 16,
  maxWorkClasses: 16,
  maxSplitRecipients: 16,
  maxMintRecipients: 16,
  maxMintUnits: 16,
  maxRoyaltyBps: 10_000,
  draftLifeMs: 30 * DAY,
  heldSends: true,
  receiptExpiryMs: 30 * DAY,
  maxReceiptsPerRecipient: 64,
  maxReceiptsPerSender: 64,
});

/** reads.rs `work` for a draft of two creators in a collection. */
const workAnswer = (over: Readonly<Record<string, unknown>> = {}) => ({
  workId: WORK,
  collectionId: COLLECTION,
  maker: MAKER,
  controller: null,
  status: "DRAFT",
  retired: false,
  creators: [MAKER, SECOND],
  accepted: "0",
  classCount: 1,
  contentRoot: word("ce"),
  manifestHash: word("4d"),
  contentCid: "0x",
  bornMs: NOW - DAY,
  bind: word("b1"),
  primarySplit: [{ recipient: WALLET, bps: 10_000 }],
  resaleSplit: [{ recipient: WALLET, bps: 10_000 }],
  classes: [],
  expiresMs: NOW + 29 * DAY,
  hasOriginal: false,
  reEditionOf: null,
  storageGrade: "EXTERNAL",
  mutability: "FROZEN",
  conservationTier: "CONSERVATION_WAIVED",
  floor: 272,
  noExport: false,
  rights: { basis: "COPYRIGHT", licensor: null, fromMs: 0, toMs: 0 },
  delayDays: 0,
  powers: [
    { power: "MINT", holder: "CREATOR", rule: "PRIMARY" },
    { power: "ADD_CLASS", holder: "CREATOR", rule: "PRIMARY" },
  ],
  ...over,
});

/** reads.rs `collection`, controlled by its maker. */
const collectionAnswer = (over: Readonly<Record<string, unknown>> = {}) => ({
  collectionId: COLLECTION,
  controller: MAKER,
  creator: MAKER,
  retired: false,
  bornMs: NOW - 2 * DAY,
  workCount: "3",
  conservationTier: "CONSERVATION_WAIVED",
  delayDays: 0,
  workDelayMax: 0,
  bans: ["REVOKE"],
  metadataCid: null,
  ...over,
});

const facts = (over: Readonly<Record<string, unknown>> = {}): WorkFacts => {
  const out = workFactsOf(workAnswer(over));
  if (out === null) {
    throw new Error("the work answer doesn't fit");
  }
  return out;
};
const collectionOf = (
  over: Readonly<Record<string, unknown>> = {}
): CollectionFacts => {
  const out = collectionFactsOf(collectionAnswer(over));
  if (out === null) {
    throw new Error("the collection answer doesn't fit");
  }
  return out;
};

const keyOf = (say: { readonly key: string } | null) => say?.key ?? null;
const refusal = (op: string, name: string) =>
  `transactions.records.${op}.refused.${name}`;

beforeEach(() => {
  get.mockReset();
});

describe("the 6529 NFT's terms", () => {
  it("reads the fees as base units and the limits as numbers", async () => {
    get.mockResolvedValueOnce({ nft: termsAnswer() });
    await expect(readNftTerms()).resolves.toEqual(TERMS);
    expect(get).toHaveBeenCalledWith("/v1/ops", { signal: undefined });
  });

  it("is null where the chain has no 6529 NFT, unknown for an answer that doesn't fit", () => {
    expect(nftTermsOf({ nft: null })).toBeNull();
    expect(nftTermsOf({})).toBe("unknown");
    expect(nftTermsOf({ nft: { ...termsAnswer(), workCreateFee: 1 } })).toBe(
      "unknown"
    );
    expect(nftTermsOf({ nft: { ...termsAnswer(), maxWorkClasses: -1 } })).toBe(
      "unknown"
    );
    const short = Object.fromEntries(
      Object.entries(termsAnswer()).filter(([key]) => key !== "draftLifeMs")
    );
    expect(nftTermsOf({ nft: short })).toBe("unknown");
  });

  it("is unknown when the read fails", async () => {
    get.mockRejectedValueOnce(new Error("down"));
    await expect(readNftTerms()).resolves.toBe("unknown");
  });
});

describe("one work and one collection", () => {
  it("reads a work at head by its ID, its parties as 32-byte words", async () => {
    get.mockResolvedValueOnce(
      workAnswer({
        creators: [MAKER, WALLET.toUpperCase().replace("0X", "0x")],
      })
    );
    const work = await readWork(WORK.toUpperCase().replace("0X", "0x"));
    expect(get).toHaveBeenCalledWith(`/v1/works/${WORK}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
    expect(work).toMatchObject({
      workId: WORK,
      collectionId: COLLECTION,
      status: "DRAFT",
      creators: [MAKER, `0x${"0".repeat(24)}${WALLET.slice(2)}`],
      accepted: 0n,
      classCount: 1,
      manifestHash: word("4d"),
      floor: 272,
      primaryShares: 1,
      resaleShares: 1,
    });
  });

  it("names no collection for a work alone, and keeps a power's number where the read has no word", () => {
    const work = facts({
      collectionId: ZERO,
      powers: [{ power: "MINT", holder: 3, rule: "NONE" }],
    });
    expect(work.collectionId).toBeNull();
    expect(work.powers).toEqual([{ power: "MINT", holder: "3", rule: "NONE" }]);
  });

  it("is null for no work by that ID, unknown for no answer or one that doesn't fit", async () => {
    get.mockResolvedValueOnce(null);
    await expect(readWork(WORK)).resolves.toBeNull();
    get.mockResolvedValueOnce(workAnswer({ accepted: 3 }));
    await expect(readWork(WORK)).resolves.toBe("unknown");
    get.mockResolvedValueOnce(workAnswer({ status: "GONE" }));
    await expect(readWork(WORK)).resolves.toBe("unknown");
    get.mockRejectedValueOnce(new Error("down"));
    await expect(readWork(WORK)).resolves.toBe("unknown");
    await expect(readWork("0x1234")).resolves.toBeNull();
    expect(get).toHaveBeenCalledTimes(4);
  });

  it("reads a collection with its tier and bans as words", async () => {
    get.mockResolvedValueOnce(collectionAnswer());
    await expect(readCollection(COLLECTION)).resolves.toEqual({
      collectionId: COLLECTION,
      controller: MAKER,
      creator: MAKER,
      retired: false,
      workCount: 3n,
      tier: "CONSERVATION_WAIVED",
      bans: ["REVOKE"],
    });
    expect(get).toHaveBeenCalledWith(`/v1/collections/${COLLECTION}`, {
      signal: undefined,
      query: { at: "head" },
      nullOn404: true,
    });
    get.mockResolvedValueOnce(collectionAnswer({ workCount: 3 }));
    await expect(readCollection(COLLECTION)).resolves.toBe("unknown");
  });
});

describe("the works an identity is part of", () => {
  const workRow = (over: Readonly<Record<string, unknown>> = {}) => ({
    workId: WORK,
    collectionId: ZERO,
    status: "DRAFT",
    maker: MAKER,
    controller: null,
    creators: [MAKER, SECOND],
    accepted: "1",
    classCount: 1,
    bornMs: NOW - DAY,
    expiresMs: NOW + DAY,
    ...over,
  });

  it("reads one page, as many rows as one page gives", async () => {
    get.mockResolvedValueOnce({
      count: 1,
      more: true,
      next: "0x01",
      works: [workRow()],
    });
    await expect(readWorksOf(MAKER)).resolves.toEqual({
      rows: [
        {
          workId: WORK,
          collectionId: null,
          status: "DRAFT",
          maker: MAKER,
          controller: null,
          creators: [MAKER, SECOND],
          accepted: 1n,
          classCount: 1,
          expiresMs: NOW + DAY,
        },
      ],
      partial: true,
    });
    expect(get).toHaveBeenCalledWith(`/v1/works/by-identity/${MAKER}`, {
      signal: undefined,
      query: { at: "head", limit: NFT_PAGE },
    });
    expect(NFT_PAGE).toBe(1000);

    get.mockResolvedValueOnce({
      count: 0,
      more: false,
      next: null,
      works: [],
    });
    await expect(readWorksOf(MAKER)).resolves.toEqual({
      rows: [],
      partial: false,
    });
  });

  it("is unknown for a row that doesn't fit, no answer, or no identity", async () => {
    get.mockResolvedValueOnce({ works: [workRow({ classCount: "1" })] });
    await expect(readWorksOf(MAKER)).resolves.toBe("unknown");
    get.mockRejectedValueOnce(new Error("down"));
    await expect(readWorksOf(MAKER)).resolves.toBe("unknown");
    await expect(readWorksOf(WALLET)).resolves.toBe("unknown");
    expect(get).toHaveBeenCalledTimes(2);
  });
});

describe("accepting or refusing a draft", () => {
  const ACTS = [MAKER];
  const accept = (
    work: WorkFacts | null,
    actsFor: readonly string[] = ACTS,
    collection: CollectionFacts | null = collectionOf(),
    nowMs = NOW
  ) =>
    keyOf(
      creatorAcceptGuard(
        work,
        collection,
        { actsFor, nowMs, terms: TERMS },
        true
      )
    );
  const refuse = (
    work: WorkFacts | null,
    actsFor: readonly string[],
    nowMs = NOW
  ) =>
    keyOf(
      creatorAcceptGuard(
        work,
        collectionOf(),
        { actsFor, nowMs, terms: TERMS },
        false
      )
    );
  const op = (name: string) => refusal("CREATOR_ACCEPT", name);

  it("refuses in the chain's order: none, open, retired, expired, not a creator, accepted already", () => {
    expect(accept(null)).toBe(op("NOT_FOUND"));
    expect(accept(facts({ status: "OPEN", retired: true }))).toBe(
      op("WORK_NOT_OPEN")
    );
    expect(accept(facts({ retired: true, expiresMs: NOW }))).toBe(
      op("WORK_RETIRED")
    );
    expect(accept(facts({ expiresMs: NOW }), [OTHER])).toBe(
      op("DRAFT_EXPIRED")
    );
    expect(accept(facts(), [OTHER])).toBe(op("NOT_AUTHORIZED_FOR_OBJECT"));
    expect(accept(facts({ accepted: "1" }))).toBe(op("NO_CHANGE"));
    expect(accept(facts({ accepted: "2" }), [SECOND])).toBe(op("NO_CHANGE"));
  });

  it("lets an identity accept for a creator merged into it", () => {
    const work = facts({ creators: [MAKER, MERGED] });
    expect(creatorBits(work, [OTHER, MERGED])).toBe(2n);
    expect(accept(work, [OTHER, MERGED])).toBeNull();
  });

  it("says a draft with no classes can't be accepted yet, though it can be refused", () => {
    const work = facts({ classCount: 0 });
    expect(accept(work)).toBe("transactions.do.accept.noClasses");
    expect(refuse(work, [SECOND])).toBeNull();
    expect(creatorAcceptBody(work, false).classCount).toBe(1);
  });

  it("lets a creator or the maker refuse, and anyone once the time ran out", () => {
    const work = facts({ creators: [SECOND, MERGED] });
    expect(refuse(work, [MAKER])).toBeNull();
    expect(refuse(work, [MERGED])).toBeNull();
    expect(refuse(work, [OTHER])).toBe(op("NOT_AUTHORIZED_FOR_OBJECT"));
    expect(refuse(work, [OTHER], work.expiresMs)).toBeNull();
    // A retired draft can still be refused.
    expect(refuse(facts({ retired: true }), [SECOND])).toBeNull();
  });

  it("checks the collection again only on the acceptance that opens the work", () => {
    const locked = collectionOf({ bans: ["ADD_WORK"] });
    // The first of two acceptances opens nothing.
    expect(accept(facts(), ACTS, locked)).toBeNull();
    const last = facts({ accepted: "2" });
    expect(accept(last, ACTS, collectionOf({ retired: true }))).toBe(
      op("WORK_RETIRED")
    );
    expect(accept(last, ACTS, locked)).toBe(op("COLLECTION_LOCKED"));
    expect(accept(last, ACTS, collectionOf({ bans: ["ADD_CLASS"] }))).toBe(
      op("COVENANT_BANNED")
    );
    expect(accept(last, ACTS, collectionOf({ workCount: "4294967295" }))).toBe(
      op("LIMIT")
    );
    expect(accept(last, ACTS, null)).toBeNull();
    expect(accept(last)).toBeNull();
  });

  it("checks the chain's present limits on the acceptance that opens the work", () => {
    const last = { accepted: "2" };
    const tight = { ...TERMS, maxWorkCreators: 1 };
    const opening = (work: WorkFacts, terms: NftTerms) =>
      keyOf(
        creatorAcceptGuard(
          work,
          null,
          { actsFor: ACTS, nowMs: NOW, terms },
          true
        )
      );
    expect(opening(facts(last), tight)).toBe(op("LIMIT"));
    expect(opening(facts(last), { ...TERMS, maxWorkClasses: 0 })).toBe(
      op("LIMIT")
    );
    expect(opening(facts(last), { ...TERMS, maxSplitRecipients: 0 })).toBe(
      op("LIMIT")
    );
    expect(opening(facts(last), TERMS)).toBeNull();
  });

  it("copies the manifest, class count and floor the chain compares from the read", () => {
    const work = facts({ classCount: 2, floor: 273 });
    expect(creatorAcceptBody(work, true)).toEqual({
      workId: WORK,
      manifestHash: word("4d"),
      classCount: 2,
      floor: 273,
      accept: 1,
    });
    expect(creatorAcceptBody(work, false).accept).toBe(0);
  });
});

describe("adding a class", () => {
  const add = (
    work: WorkFacts | null,
    actsFor: readonly string[] = [MAKER],
    over: {
      collection?: CollectionFacts | null;
      nowMs?: number;
      role?: number;
      terms?: NftTerms;
    } = {}
  ) =>
    keyOf(
      classAddGuard(
        work,
        over.collection === undefined ? collectionOf() : over.collection,
        { actsFor, nowMs: over.nowMs ?? NOW, terms: over.terms ?? TERMS },
        over.role ?? 7
      )
    );
  const op = (name: string) => refusal("CLASS_ADD", name);
  const OPEN = { status: "OPEN", expiresMs: 0 };

  it("refuses in the chain's order", () => {
    expect(add(null)).toBe(op("NOT_FOUND"));
    expect(add(facts({ retired: true }), [OTHER])).toBe(op("WORK_RETIRED"));
    expect(add(facts(), [SECOND])).toBe(op("NOT_AUTHORIZED_FOR_OBJECT"));
    expect(
      add(facts({ classCount: 16 }), [MAKER], { nowMs: NOW + 30 * DAY })
    ).toBe(op("LIMIT"));
    expect(
      add(facts({ hasOriginal: true }), [MAKER], {
        role: 1,
        nowMs: NOW + 30 * DAY,
      })
    ).toBe(op("CLASS_RULE"));
    expect(add(facts(), [MAKER], { nowMs: NOW + 29 * DAY })).toBe(
      op("DRAFT_EXPIRED")
    );
    expect(add(facts({ powers: [] }))).toBe(op("POWER_NOT_HELD"));
    expect(add(facts())).toBeNull();
    expect(add(facts({ hasOriginal: true }))).toBeNull();
  });

  it("takes a draft's classes from its maker, or an identity it merged", () => {
    expect(add(facts({ maker: MERGED }), [MAKER, MERGED])).toBeNull();
  });

  it("takes an open work's classes from its ADD_CLASS holder, in force", () => {
    expect(add(facts(OPEN), [MAKER])).toBeNull();
    expect(add(facts(OPEN), [SECOND])).toBe(op("POWER_NOT_HELD"));
    const byController = facts({
      ...OPEN,
      controller: OTHER,
      powers: [
        { power: "MINT", holder: "CREATOR", rule: "PRIMARY" },
        { power: "ADD_CLASS", holder: "CONTROLLER", rule: "NONE" },
      ],
    });
    expect(add(byController, [OTHER])).toBeNull();
    expect(add(byController, [MAKER])).toBe(op("POWER_NOT_HELD"));
    // A power the collection bans isn't in force.
    const bansIt = collectionOf({ bans: ["ADD_CLASS"] });
    expect(add(facts(OPEN), [MAKER], { collection: bansIt })).toBe(
      op("POWER_NOT_HELD")
    );
    expect(add(facts(OPEN), [MAKER], { collection: null })).toBeNull();
    // Nor is a work's power to mint its collection bans.
    expect(
      add(facts(), [MAKER], { collection: collectionOf({ bans: ["MINT"] }) })
    ).toBe(op("POWER_NOT_HELD"));
  });
});

describe("making a collection", () => {
  it("needs the signing wallet to cover its cost", () => {
    expect(keyOf(collectionFeeGuard(5n, 4n))).toBe(
      refusal("COLLECTION_CREATE", "INSUFFICIENT_BALANCE")
    );
    expect(collectionFeeGuard(5n, 5n)).toBeNull();
    expect(collectionFeeGuard(0n, 0n)).toBeNull();
  });
});

describe("the work pickers", () => {
  const row = (over: Partial<WorkRow> = {}): WorkRow => ({
    workId: WORK,
    collectionId: null,
    status: "DRAFT",
    maker: MAKER,
    controller: null,
    creators: [MAKER, SECOND],
    accepted: 0n,
    classCount: 1,
    expiresMs: NOW + DAY,
    ...over,
  });

  it("offers the drafts waiting on the identity, soonest end first", () => {
    const rows = [
      row({ workId: word("a3"), expiresMs: NOW + 3 * DAY, accepted: 1n }),
      row({ workId: word("a2"), expiresMs: NOW + 2 * DAY }),
      row({ workId: word("a4"), status: "OPEN", expiresMs: 0 }),
      row({ workId: word("a5"), expiresMs: NOW }),
      row({ workId: word("a6"), creators: [OTHER] }),
    ];
    const picks = acceptPicks(rows, [SECOND], NOW);
    expect(picks.map((p) => p.id)).toEqual([word("a2"), word("a3")]);
    expect(picks[1]).toEqual({
      id: word("a3"),
      label: "transactions.do.accept.pick.row",
      values: { id: "0xa3a3…a3a3", accepted: 1, creators: 2 },
    });
  });

  it("offers the works the identity may add a class to", () => {
    const rows = [
      row({ workId: word("b1") }),
      row({ workId: word("b2"), maker: OTHER }),
      row({ workId: word("b3"), expiresMs: NOW }),
      row({ workId: word("b4"), classCount: 16 }),
      row({
        workId: word("b5"),
        status: "OPEN",
        maker: OTHER,
        creators: [MAKER],
      }),
      row({
        workId: word("b6"),
        status: "OPEN",
        maker: OTHER,
        creators: [OTHER],
        controller: MAKER,
      }),
      row({ workId: word("b7"), status: "OPEN", creators: [SECOND, MAKER] }),
    ];
    const picks = editionPicks(rows, [MAKER], NOW, TERMS);
    expect(picks.map((p) => p.id)).toEqual([
      word("b1"),
      word("b5"),
      word("b6"),
    ]);
    expect(picks[0]?.values).toEqual({ id: "0xb1b1…b1b1", classes: 1 });
  });
});

describe("the words", () => {
  it("are the records' words for each refusal, so the screen and the record agree", () => {
    const names: readonly [string, string][] = [
      ["COLLECTION_CREATE", "INSUFFICIENT_BALANCE"],
      ...[
        "NOT_FOUND",
        "WORK_NOT_OPEN",
        "WORK_RETIRED",
        "DRAFT_EXPIRED",
        "NOT_AUTHORIZED_FOR_OBJECT",
        "NO_CHANGE",
        "COLLECTION_LOCKED",
        "COVENANT_BANNED",
        "LIMIT",
      ].map((n) => ["CREATOR_ACCEPT", n] as [string, string]),
      ...[
        "NOT_FOUND",
        "WORK_RETIRED",
        "NOT_AUTHORIZED_FOR_OBJECT",
        "POWER_NOT_HELD",
        "LIMIT",
        "CLASS_RULE",
        "DRAFT_EXPIRED",
      ].map((n) => ["CLASS_ADD", n] as [string, string]),
    ];
    for (const [op, name] of names) {
      const key = refusalKey(op, { name });
      expect(key).toBe(refusal(op, name));
      expect(messages[key ?? ""]).toEqual(expect.any(String));
    }
  });

  it("has the pickers' and screens' own words, with the values they fill in", () => {
    const keys: readonly [string, readonly string[]][] = [
      ["transactions.do.accept.noClasses", []],
      ["transactions.do.accept.pick.row", ["{id}", "{accepted}", "{creators}"]],
      ["transactions.do.accept.pick.none", []],
      ["transactions.do.accept.pick.more", []],
      ["transactions.do.edition.pick.row", ["{id}", "{classes}"]],
      ["transactions.do.edition.pick.none", []],
      ["transactions.do.edition.pick.more", []],
    ];
    for (const [key, parts] of keys) {
      expect(messages[key]).toEqual(expect.any(String));
      for (const part of parts) {
        expect(messages[key]).toContain(part);
      }
    }
  });
});
