import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

import type { OpField } from "../opSchema";

import type { FieldShow, FieldSpec } from "./types";

/**
 * How a body field shows in a transaction's record when its type's words
 * (records/*.ts `fields`) don't say: by its name where the name says what
 * it holds, else by its EIP-712 type. Every field the record shows has a
 * label, `transactions.fields.{name}`; a test holds every field GET
 * /v1/ops lists to a label or to `hidden`.
 */

/**
 * Never shown: versions the chain checks against its own, hashes, proofs
 * and signatures, and values only the chain's own bookkeeping reads.
 */
const HIDDEN: ReadonlySet<string> = new Set([
  "expectedVersion",
  "expectedConfigVersion",
  "expectedPauseVersion",
  "priorVersion",
  "priorVoteVersion",
  "policyVersion",
  "authVersion",
  "p2pSeqCutoff",
  "defHash",
  "reasonHash",
  "optionsHash",
  "contentHash",
  "docHash",
  "filesRoot",
  "manifestHash",
  "manifestSha256",
  "contentRoot",
  "approvals",
  "signature",
  "keyProofs",
  "payerSig",
  "providerSig",
  "coSigs",
  "signed",
  "header",
  "child",
  "nodes",
  "anchorMix",
  "anchorEpoch",
  "lastReceipt",
  "granteePublicKey",
  "legacyId",
  "memo",
  "version",
  "creatorIndices",
  "repReads",
  "bind",
  "trie",
  "skip",
  "logPos",
  "line",
  "last",
  "cidProfile",
  "opVersion",
  "ruleSetHash",
  "programIdsRoot",
  "migrationPlanHash",
  "approvalRef",
  "charterHash",
  "consent",
  "itemA",
  "itemB",
  "seq",
  "keyCount",
  "postBeforeSeconds",
  "auditRef",
  "slot",
  "lane",
  "newNext",
  "maxUnits",
  "body",
]);

/** Fields whose name says what they hold, whatever their type. */
const BY_NAME: Readonly<Record<string, FieldShow>> = {
  wallet: "account",
  delegate: "account",
  collection: "account",
  refundTo: "account",
  holder: "account",
  member: "account",
  controller: "account",
  newController: "account",
  account: "account",
  grantee: "account",
  from: "account",
  into: "account",
  voter: "account",
  recipient: "account",
  provider: "account",
  taker: "account",
  expiresAt: "timeMs",
  notBefore: "timeMs",
  deadline: "timeMs",
  resultTime: "timeMs",
  closeTime: "timeMs",
  start: "timeMs",
  end: "timeMs",
  until: "timeMs",
  startMs: "timeMs",
  endMs: "timeMs",
  expiresMs: "timeMs",
  issuedAt: "timeMs",
  validUntil: "timeMs",
  postBefore: "timeMs",
  expiry: "timeS",
  endDay: "day",
  snapshotDay: "day",
  handle: "handle",
  docCid: "document",
  profileDocCid: "document",
  metadataCid: "document",
  contentCid: "document",
  filesCid: "document",
  manifestCid: "document",
  ops: "ops",
  opType: "ops",
  assetId: "asset",
  payAsset: "asset",
  // Small figures that are counts, not codes: shown as they are.
  decimals: "number",
  maxChoices: "number",
  optionCount: "number",
  maxEntries: "number",
  maxCredits: "number",
  delayDays: "number",
  classCount: "number",
};

/**
 * A small whole number with no words of its own is a code (a kind, a
 * mode, a role) whose bare figure says nothing, so it stays out.
 */
const CODE = /^uint(8|16)$/;

const STRUCT = /^[A-Z]/;

/** A field's show from its EIP-712 type alone. */
function byType(type: string): FieldShow {
  if (type.endsWith("[]")) {
    return "count";
  }
  if (STRUCT.test(type)) {
    // A struct's words are its type's own (records/*.ts), or none.
    return "hidden";
  }
  if (type === "address") {
    return "account";
  }
  if (type === "bool") {
    return "bool";
  }
  if (type === "string") {
    return "text";
  }
  if (type === "bytes") {
    return "document";
  }
  if (type.startsWith("bytes")) {
    return "id";
  }
  if (type === "uint128") {
    return "money";
  }
  if (CODE.test(type)) {
    return "hidden";
  }
  if (type.startsWith("int")) {
    return "signed";
  }
  return "number";
}

/** How `field` shows, its type's words (`own`) first. */
export function fieldSpec(
  field: OpField,
  own: Readonly<Record<string, FieldSpec>> | undefined
): FieldSpec {
  const mine = own?.[field.name];
  if (mine !== undefined) {
    return mine;
  }
  if (HIDDEN.has(field.name)) {
    return { show: "hidden" };
  }
  return { show: BY_NAME[field.name] ?? byType(field.type) };
}

/** A field's label: its type's own, else the field's. */
export const fieldLabel = (field: OpField, spec: FieldSpec): MessageKey =>
  spec.label ?? (`transactions.fields.${field.name}` as MessageKey);
