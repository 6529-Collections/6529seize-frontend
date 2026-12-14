import "@/i18n/namespaces/transactions";
import { shortTokenId as shortId } from "@/lib/chain-assets/pickers";

import { figureText } from "./format";
import { say } from "./parts";
import type { BodyReader, OpWords, RecordSay, SayContext } from "./types";

/**
 * A token burn's sentence, from the body alone, so the review before
 * signing says it: how many of the token's base units, and the token by
 * its ID. A record reads no token's places, so the amount is in units;
 * the burn screen burns only tokens with none, where a unit is a whole
 * token. Null where the body gives no token or no amount of 1 or more.
 */
function assetBurnSays(body: BodyReader, ctx: SayContext): RecordSay | null {
  const amount = body.int("amount");
  const token = body.word("assetId");
  if (amount === null || amount < 1n || token === null) {
    return null;
  }
  return amount === 1n
    ? say("one", { token: shortId(token) })
    : say("amount", {
        amount: figureText(ctx.locale, amount),
        token: shortId(token),
      });
}

/**
 * An NFT burn's sentence, from the body alone, so the review before
 * signing says it: how many NFTs of which class of which work, or one
 * numbered NFT by its number. Null where the body gives no work, class,
 * serial or quantity of 1 or more.
 */
function nftBurnSays(body: BodyReader, ctx: SayContext): RecordSay | null {
  const work = body.word("workId");
  const index = body.int("classIndex");
  const serial = body.int("serial");
  const quantity = body.int("quantity");
  if (
    work === null ||
    index === null ||
    serial === null ||
    quantity === null ||
    quantity < 1n
  ) {
    return null;
  }
  const where = { class: index.toString(), work: shortId(work) };
  if (serial > 0n) {
    return say("numbered", { serial: serial.toString(), ...where });
  }
  return quantity === 1n
    ? say("one", where)
    : say("count", { count: figureText(ctx.locale, quantity), ...where });
}

/**
 * NFTs, tokens and the market: community tokens, collections, works,
 * mints, NFT transfers and burns, receipts and orders. A token's amounts
 * are in its own units, never $fake6529. Words in
 * i18n/messages/transactions.records.assets.en-US.json.
 */
export const ASSETS_RECORDS: Readonly<Record<string, OpWords>> = {
  ASSET_CREATE: {
    group: "assets",
    refused: ["INSUFFICIENT_BALANCE"],
    fields: {
      cap: { show: "units" },
      initialSupply: { show: "units" },
    },
  },
  ASSET_MINT: {
    group: "assets",
    refused: [
      "NOT_FOUND",
      "ASSET_KIND",
      "TEST_ASSET",
      "NOT_AUTHORIZED_FOR_OBJECT",
      "SUPPLY_CAP",
    ],
    fields: { amount: { show: "units" } },
  },
  ASSET_BURN: {
    group: "assets",
    variants: ["one", "amount"],
    says: assetBurnSays,
    refused: ["NOT_FOUND", "ASSET_KIND", "INSUFFICIENT_BALANCE"],
    fields: { amount: { show: "units" } },
  },
  COLLECTION_CREATE: { group: "assets", refused: ["INSUFFICIENT_BALANCE"] },
  WORK_CREATE: { group: "assets" },
  NFT_MINT: { group: "assets" },
  NFT_TRANSFER: { group: "assets" },
  NFT_BURN: {
    group: "assets",
    variants: ["one", "count", "numbered"],
    says: nftBurnSays,
    refused: ["NOT_FOUND", "UNIT_STATE", "INSUFFICIENT_HOLDING"],
    fields: {
      // The sentence names the class, so its small index stays hidden as
      // any other code. The serial only for a numbered NFT, never its 0,
      // as "Number", the word the sentence uses for it.
      serial: {
        show: "number",
        label: "transactions.records.NFT_BURN.fields.serial",
        when: (body) => body.int("serial") !== 0n,
      },
    },
  },
  CREATOR_ACCEPT: {
    group: "assets",
    refused: [
      "NOT_FOUND",
      "WORK_NOT_OPEN",
      "WORK_RETIRED",
      "DRAFT_EXPIRED",
      "NOT_AUTHORIZED_FOR_OBJECT",
      "NO_CHANGE",
      "STALE_VERSION",
      "COLLECTION_LOCKED",
      "COVENANT_BANNED",
      "LIMIT",
    ],
  },
  CLASS_ADD: {
    group: "assets",
    refused: [
      "NOT_FOUND",
      "WORK_RETIRED",
      "NOT_AUTHORIZED_FOR_OBJECT",
      "POWER_NOT_HELD",
      "LIMIT",
      "CLASS_RULE",
      "DRAFT_EXPIRED",
    ],
    fields: { cap: { show: "units" } },
  },
  RECEIPT_ACCEPT: { group: "assets" },
  ORDER_CREATE: { group: "assets" },
  ORDER_CANCEL: { group: "assets" },
  ORDER_FILL: { group: "assets" },
};
