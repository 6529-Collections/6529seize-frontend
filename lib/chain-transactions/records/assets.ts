import "@/i18n/namespaces/transactions";

import type { OpWords } from "./types";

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
    refused: ["NOT_FOUND", "ASSET_KIND", "INSUFFICIENT_BALANCE"],
    fields: { amount: { show: "units" } },
  },
  COLLECTION_CREATE: { group: "assets", refused: ["INSUFFICIENT_BALANCE"] },
  WORK_CREATE: { group: "assets" },
  NFT_MINT: { group: "assets" },
  NFT_TRANSFER: { group: "assets" },
  NFT_BURN: {
    group: "assets",
    refused: ["NOT_FOUND", "UNIT_STATE", "INSUFFICIENT_HOLDING"],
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
