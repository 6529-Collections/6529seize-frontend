import type {
  ClassAddBody,
  CollectionCreateBody,
  CreatorAcceptBody,
} from "@/lib/chain/codec/families/assets";
import type { ChainResultCodeName } from "@/lib/chain/codec/errors";
import { TRANSFER_PARAMS } from "@/lib/chain/codec/transferRules";

import type { NftTerms } from "./works";

/**
 * The chain's own checks of a collection, class or acceptance body before
 * any block (chain-tx `nft_ops.rs`, step 6), in its order, so a
 * screen finds the first problem the chain would and names the field. A
 * value the rule set doesn't open yet is refused like one that is no value
 * at all (BAD_ENUM): these are the values rule version 12 opens.
 */

/** The first problem step 6 finds: its result, field number and item. */
export interface StepSixProblem {
  readonly code: ChainResultCodeName;
  /** The body's field, 1-based. */
  readonly field: number;
  /** A list entry's 1-based position; 0 for the field itself. */
  readonly item: number;
}

const problem = (
  code: ChainResultCodeName,
  field: number,
  item = 0
): StepSixProblem => ({ code, field, item });
const badEnum = (field: number, item = 0) => problem("BAD_ENUM", field, item);
const rule = (field: number, item = 0) => problem("FIELD_RULE", field, item);
const bound = (field: number, item = 0) => problem("FIELD_BOUND", field, item);

const ZERO = `0x${"0".repeat(64)}`;
const isZero = (word: string) => word.toLowerCase() === ZERO;
const MAX_QUANTITY = (1n << 63n) - 1n;
const MAX_AMOUNT = TRANSFER_PARAMS.MAX_AMOUNT;

/** The power codes a collection's bans name (chain-tx `nft_ops.rs`). */
const NFT_POWER_CODE = { MINT: 1, ADD_WORK: 3, LAST: 13 } as const;
const MAX_DELAY_DAYS = 30;
const MAX_PER_MINT = 65_535;
const NFT_ROLE = { ORIGINAL: 1, OPEN: 8 } as const;
const NUMBERING = { POOLED: 1, NUMBERED: 2 } as const;
const SUPPLY_FIXED = 1;
const RESALE_BASE = { NONE: 0, PRICE: 1, GAIN: 2 } as const;
/** The conservation tier a collection can be made with now. */
const TIER_WAIVED = 3;

/** The values rule version 12 opens (chain-tx `nft_ops.rs` Open::RV12). */
const OPEN_NOW = {
  tiers: [TIER_WAIVED],
  roles: [1, 2, 3, 4, 5, 6, 7, 8],
  variations: [1],
  supplyRules: [SUPPLY_FIXED],
  numberings: [NUMBERING.POOLED, NUMBERING.NUMBERED],
  bindings: [1],
  saleHandlers: [0],
  giftRules: [1],
  resaleBases: [RESALE_BASE.NONE, RESALE_BASE.PRICE, RESALE_BASE.GAIN],
} as const;

const opens = (list: readonly number[], value: number) => list.includes(value);

/** The problem of the first check that fails, in the order given. */
const firstFailing = (
  checks: readonly (readonly [boolean, StepSixProblem])[]
): StepSixProblem | null => checks.find(([fails]) => fails)?.[1] ?? null;

/** Whether `cid` is empty or a CIDv1 with a sha2-256 digest (ids.rs is_cid). */
export function isCidOrEmpty(cid: string): boolean {
  const hex = cid.slice(2).toLowerCase();
  if (hex === "") {
    return true;
  }
  const bytes = hex.match(/../g)?.map((b) => parseInt(b, 16)) ?? [];
  const n = bytes.length;
  if (
    !(n === 36 || n === 37) ||
    bytes[0] !== 0x01 ||
    bytes[n - 34] !== 0x12 ||
    bytes[n - 33] !== 0x20
  ) {
    return false;
  }
  const b1 = bytes[1] ?? 0;
  const b2 = bytes[2] ?? 0;
  return n === 36
    ? (b1 & 0x80) === 0
    : (b1 & 0x80) !== 0 && (b2 & 0x80) === 0 && b2 !== 0;
}

/** COLLECTION_CREATE's step 6. */
export function collectionCreateProblem(
  body: CollectionCreateBody
): StepSixProblem | null {
  if (!opens(OPEN_NOW.tiers, body.conservationTier)) {
    return badEnum(1);
  }
  if (body.delayDays > MAX_DELAY_DAYS) {
    return bound(2);
  }
  for (const [i, power] of body.bans.entries()) {
    if (power === 0 || power > NFT_POWER_CODE.LAST) {
      return badEnum(3, i + 1);
    }
    if (power === NFT_POWER_CODE.MINT || power === NFT_POWER_CODE.ADD_WORK) {
      return rule(3, i + 1);
    }
  }
  return isCidOrEmpty(body.metadataCid) ? null : problem("BAD_CID", 4);
}

/** CREATOR_ACCEPT's step 6. */
export function creatorAcceptProblem(
  body: CreatorAcceptBody
): StepSixProblem | null {
  if (isZero(body.workId)) {
    return rule(1);
  }
  if (isZero(body.manifestHash)) {
    return rule(2);
  }
  if (body.classCount === 0) {
    return bound(3);
  }
  return body.accept > 1 ? badEnum(5) : null;
}

/** The resale terms' own rule (CLASS_ADD field 17): its base, then bounds. */
function resaleProblem(
  resale: ClassAddBody["resale"],
  terms: NftTerms
): StepSixProblem | null {
  if (!opens(OPEN_NOW.resaleBases, resale.base)) {
    return badEnum(17);
  }
  return resale.rateBps + resale.priceRateBps > terms.maxRoyaltyBps ||
    resale.minPerSale > MAX_AMOUNT ||
    resale.maxPerSale > MAX_AMOUNT
    ? bound(17)
    : null;
}

function resalePairs(resale: ClassAddBody["resale"]): boolean {
  if (resale.base === RESALE_BASE.NONE) {
    return (
      resale.rateBps === 0 &&
      resale.priceRateBps === 0 &&
      resale.minPerSale === 0n &&
      resale.maxPerSale === 0n &&
      resale.termEndMs === 0n
    );
  }
  const rate =
    resale.base === RESALE_BASE.PRICE
      ? resale.rateBps >= 1 && resale.priceRateBps === 0
      : resale.rateBps >= 1;
  return (
    rate && (resale.maxPerSale === 0n || resale.minPerSale <= resale.maxPerSale)
  );
}

/**
 * CLASS_ADD's step 6: each field's own rule in field order, then the
 * FIXED supply's row and the pairs. Fixed supply is the only one open, so
 * a class has no window, decision, award, sale, price or per-mint most.
 */
export function classAddProblem(
  body: ClassAddBody,
  terms: NftTerms
): StepSixProblem | null {
  const numbered = body.numbering === NUMBERING.NUMBERED;
  const original = body.role === NFT_ROLE.ORIGINAL;
  const unitsKey = BigInt(terms.maxMintUnits);
  // The chain also refuses a window longer than its maxWindowMs, a rule
  // GET /v1/ops doesn't give. A FIXED class takes no window and its row
  // refuses one, so a window is refused either way.
  const noWindow = body.startMs === 0n && body.endMs === 0n;
  const fields = firstFailing([
    [isZero(body.workId), rule(1)],
    [!opens(OPEN_NOW.roles, body.role), badEnum(2)],
    [!opens(OPEN_NOW.variations, body.variation), badEnum(3)],
    [!opens(OPEN_NOW.supplyRules, body.supplyRule), badEnum(4)],
    [body.cap > MAX_QUANTITY, bound(5)],
    [!noWindow && body.startMs >= body.endMs, bound(7)],
    [
      body.unitsPerAward > MAX_QUANTITY ||
        (numbered && body.unitsPerAward > unitsKey),
      bound(9),
    ],
    [!opens(OPEN_NOW.numberings, body.numbering), badEnum(10)],
    [!opens(OPEN_NOW.bindings, body.binding), badEnum(11)],
    [!opens(OPEN_NOW.saleHandlers, body.saleHandler), badEnum(12)],
    [body.price > MAX_AMOUNT, bound(13)],
    [!opens(OPEN_NOW.giftRules, body.giftRule), badEnum(14)],
    [body.giftFee > MAX_AMOUNT, bound(15)],
    [body.saleFloor > MAX_AMOUNT, bound(16)],
  ]);
  return (
    fields ??
    resaleProblem(body.resale, terms) ??
    firstFailing([
      [
        body.perMintMax > MAX_PER_MINT ||
          (numbered && BigInt(body.perMintMax) > unitsKey) ||
          body.price * BigInt(body.perMintMax) > MAX_AMOUNT,
        bound(18),
      ],
      // The FIXED row, in column order.
      [body.cap < 1n, rule(5)],
      [!noWindow, body.startMs === 0n ? rule(7) : rule(6)],
      [!isZero(body.decisionId), rule(8)],
      [body.unitsPerAward !== 0n, rule(9)],
      [body.saleHandler !== 0, rule(12)],
      [body.price !== 0n, rule(13)],
      [body.perMintMax !== 0, rule(18)],
      // The pairs.
      [original && body.supplyRule !== SUPPLY_FIXED, rule(4)],
      [original && body.cap !== 1n, rule(5)],
      [original && !numbered, rule(10)],
      [body.role === NFT_ROLE.OPEN, rule(4)],
      // Gift FREE, the only rule open: no gift fee and no sale floor, so
      // the floor's own pair with the resale base never comes up.
      [body.giftFee !== 0n, rule(15)],
      [body.saleFloor !== 0n, rule(16)],
      [!resalePairs(body.resale), rule(17)],
    ])
  );
}
