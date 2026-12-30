import type { Hex } from "viem";

import type { ChainDraft, ChainTypedData } from "@/lib/chain-identity/gateway";
import {
  ChainOperationError,
  digestOf,
  expectedNetworkId,
} from "@/lib/chain-identity/operation";
import {
  pinnedTypes,
  type PinnedTypes,
} from "@/lib/chain-identity/typedDataTypes";

import { askProblems } from "./askRefusal";
import { markChecked, MISMATCH_WORDS, mismatch } from "./checkedRegistry";
import type { DraftAsk, DraftCheckContext } from "./draftAsk";
import {
  CLOCK_PROBLEM,
  DRAFT_VALID_MS,
  headerProblems,
  limitProblems,
  windowProblems,
} from "./draftHeader";
import { schemaFor } from "./opSchema";
import { DOMAIN_FIELDS, filledBody, ownUnsigned, pageTyped } from "./ownDraft";
import { SIGNED_OPS, type SignedOpName } from "./signedOps";
import {
  canonValue,
  exactKeys,
  type Fields,
  isRecord,
  lower,
  sameFields,
  whole,
} from "./typedValues";

/**
 * The whole check of a draft the Transactions page signs, for every
 * operation it signs (signedOps.ts), as the 6529 validator app checks its
 * drafts (wallet-api.js checkedDraft): the operation as the chain lists it
 * (GET /v1/ops), every field of the node's typed data against what the
 * page asked and the chain's own figures, then the page builds its own copy
 * of the typed data, compares the two, computes the digest and requires it
 * to be the draft's txId, then encodes the transaction's bytes itself and
 * requires them to be the draft's `unsigned`, which is what is sent. The
 * wallet signs only that copy, frozen.
 *
 * The site's base check (`verifyDraft` in lib/chain-identity/operation.ts)
 * stays as it is for the identity screens. This one holds its network pin
 * (NEXT_PUBLIC_CHAIN_NETWORK_ID) and adds what it leaves out: the exact
 * keys of the message, header and body, the type list, the domain and a
 * network that must be named, the identity it acts for, authRef, the fee
 * mode and its sponsor, ethRef, the rule version, the lane each operation
 * may use, a fee limit no higher than the page showed, the work limit, the
 * time window and the clocks.
 *
 * Its parts: the ask and what it is checked against (draftAsk.ts), the
 * asks refused before any draft (askRefusal.ts), the header's checks
 * (draftHeader.ts), the page's own copy (ownDraft.ts) and the values as
 * they compare (typedValues.ts). Only this file marks a draft checked.
 */

/** A draft the page checked: its own typed data and the txId it computed. */
export interface CheckedDraft {
  readonly draft: ChainDraft;
  readonly typedData: ChainTypedData;
  readonly txId: Hex;
}

/**
 * The refusal of an operation the chain opens at a later rule version than
 * the one it runs now (signedOps.ts `fromRule`).
 */
export const NOT_YET_PROBLEM = "the chain doesn't take this kind of change yet";

/** The most the draft check lets the node's time and this clock differ. */
export { CLOCK_ROOM_MS } from "./draftHeader";

/** The EIP-712 primary type of the operation `ask` asks for. */
const primaryOf = (ask: DraftAsk): string =>
  SIGNED_OPS[ask.opType].codec.primaryType;

const BODY_WORDS: Readonly<Record<string, string>> = {
  assetId: "it pays in another currency",
  amount: "its amount isn't the one you entered",
  recipientKind: "it pays someone else",
  recipient: "it pays someone else",
  memo: "it pays for another request",
  pendingIds: "it claims other transfers than the ones you chose",
};

function typesProblems(
  typedData: ChainTypedData,
  primary: string,
  types: PinnedTypes
): string[] {
  const want: Record<string, Fields> = {
    EIP712Domain: DOMAIN_FIELDS,
    ...types,
  };
  const got: unknown = typedData.types;
  const ok =
    isRecord(got) &&
    Object.keys(got).length === Object.keys(want).length &&
    Object.entries(want).every(
      ([name, fields]) =>
        Object.hasOwn(got, name) && sameFields(got[name], fields)
    );
  return ok && typedData.primaryType === primary
    ? []
    : ["it isn't written the way the chain writes this change"];
}

function domainProblems(
  typedData: ChainTypedData,
  ctx: DraftCheckContext
): string[] {
  const domain: unknown = typedData.domain;
  if (
    !isRecord(domain) ||
    Object.keys(domain)
      .sort((a, b) => (a < b ? -1 : Number(a > b)))
      .join(",") !== "name,salt,version" ||
    domain["name"] !== "6529 Network" ||
    domain["version"] !== "1"
  ) {
    return ["it isn't for the 6529 network"];
  }
  // The build's network, when it names one, as the site's own draft check
  // holds it (verifyDraft): never only the network the drafting gateway
  // names.
  const pinned = expectedNetworkId();
  if (
    pinned !== null &&
    (typeof domain["salt"] !== "string" || lower(domain["salt"]) !== pinned)
  ) {
    return ["it isn't for the network this site is built for"];
  }
  return ctx.networkId !== null &&
    typeof domain["salt"] === "string" &&
    lower(domain["salt"]) === lower(ctx.networkId)
    ? []
    : ["it is for another network"];
}

/** The body field by field: each as asked, and nothing the chain won't take. */
function bodyProblems(
  ask: DraftAsk,
  primary: string,
  types: PinnedTypes,
  body: Readonly<Record<string, unknown>>
): string[] {
  const problems: string[] = [];
  const bodyFields = types[`${primary}Body`] ?? [];
  const asked = filledBody(ask);
  if (
    Object.keys(ask.body).some(
      (name) => !bodyFields.some((f) => f.name === name)
    )
  ) {
    problems.push("this page asked for something the chain doesn't take");
  }
  for (const { name, type } of bodyFields) {
    const want = canonValue(type, asked[name], types);
    const got = canonValue(type, body[name], types);
    if (want === null || got === null || want !== got) {
      problems.push(
        BODY_WORDS[name] ?? "one of its details isn't the one you asked for"
      );
    }
  }
  return problems;
}

/**
 * The key GET /v1/ops gives the form of a variant body `op` is (opSchema.ts
 * `OpCase`): its case, or its action's "opType/opVersion"; null for an
 * operation with one body.
 */
function caseKeyOf(op: (typeof SIGNED_OPS)[SignedOpName]): string | null {
  if (op.codec.variantCase !== undefined) {
    return String(op.codec.variantCase);
  }
  return op.pair === undefined ? null : `${op.pair[0]}/${op.pair[1]}`;
}

/**
 * The operation as the chain lists it (GET /v1/ops): at the version asked,
 * by the same primary type, with the body this site pins field by field.
 * For a form of a variant body, the chain must list that form among the
 * operation's cases; an operation with one body must be listed with one.
 * One the chain opens at a later rule version than it runs is refused
 * first, whatever the list says.
 */
function listingProblems(
  ask: DraftAsk,
  types: PinnedTypes,
  ctx: DraftCheckContext
): string[] {
  const op = SIGNED_OPS[ask.opType];
  if (op.fromRule !== undefined && ctx.ruleVersion < op.fromRule) {
    return [NOT_YET_PROBLEM];
  }
  const { codec } = op;
  const listed = schemaFor(ctx.schemas, codec.opType, ask.opVersion);
  if (listed?.opVersion !== ask.opVersion) {
    return ["the chain doesn't take this kind of change"];
  }
  const key = caseKeyOf(op);
  const form =
    key === null
      ? { primaryType: listed.primaryType, body: listed.body }
      : listed.cases.find((c) => c.key === key);
  return form?.primaryType === codec.primaryType &&
    sameFields(form.body, types[`${codec.primaryType}Body`] ?? [])
    ? []
    : ["it isn't written the way the chain writes this change"];
}

/** Every problem with `draft` as the change `ask`; empty when it is that change. */
export function draftProblems(
  draft: ChainDraft,
  ask: DraftAsk,
  ctx: DraftCheckContext
): string[] {
  const refused = askProblems(ask);
  if (refused.length > 0) {
    return refused;
  }
  const { codec } = SIGNED_OPS[ask.opType];
  const primary = codec.primaryType;
  const types = pinnedTypes(primary);
  if (types === null || !isRecord(draft) || !isRecord(draft.typedData)) {
    return ["it isn't a draft"];
  }
  const { typedData } = draft;
  const problems: string[] = listingProblems(ask, types, ctx);
  if (draft.opType !== codec.opType || draft.opVersion !== ask.opVersion) {
    problems.push("it is another kind of change");
  }
  problems.push(...typesProblems(typedData, primary, types));
  problems.push(...domainProblems(typedData, ctx));
  const message: unknown = typedData.message;
  const header = isRecord(message) ? message["header"] : null;
  const body = isRecord(message) ? message["body"] : null;
  const bodyFields = types[`${primary}Body`] ?? [];
  if (
    !exactKeys(message, [
      { name: "header", type: "TxHeader" },
      { name: "body", type: `${primary}Body` },
    ]) ||
    !exactKeys(header, types["TxHeader"] ?? []) ||
    !exactKeys(body, bodyFields)
  ) {
    problems.push(
      "it carries something you didn't ask for, or leaves out part of the change"
    );
    if (!isRecord(header) || !isRecord(body)) {
      return [...new Set(problems)];
    }
  }
  problems.push(
    ...bodyProblems(ask, primary, types, body as Record<string, unknown>)
  );
  const h = header as Readonly<Record<string, unknown>>;
  problems.push(...headerProblems(ask, h, ctx));
  problems.push(...limitProblems(draft, h, ctx));
  problems.push(...windowProblems(h, ctx));
  if (problems.length > 0) {
    return [...new Set(problems)];
  }
  const own = pageTyped(ask, primary, types, h, ctx);
  const sameMessage =
    canonValue(primary, typedData.message, types) ===
    canonValue(primary, own.message, types);
  if (!sameMessage) {
    return ["it isn't the change you asked for"];
  }
  let txId: Hex | null = null;
  try {
    txId = digestOf(own);
  } catch {
    txId = null;
  }
  if (txId === null || lower(txId) !== lower(draft.txId)) {
    return ["what you would approve isn't this change"];
  }
  const unsigned = ownUnsigned(ask.opType, own);
  return unsigned !== null &&
    typeof draft.unsigned === "string" &&
    unsigned === lower(draft.unsigned)
    ? []
    : ["what would be sent isn't what you would approve"];
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const item of Object.values(value as Record<string, unknown>)) {
      deepFreeze(item);
    }
  }
  return value;
}

/** Plain words for clocks more than ten minutes apart. */
const clockWords = (minutes: number): string =>
  `This computer's clock is about ${minutes} minute${minutes === 1 ? "" : "s"} off from the 6529 Network's. Set this computer's time, then try again.`;

/**
 * The draft checked whole, with the page's own typed data, txId and bytes
 * in place of the node's, frozen and marked (checkedRegistry.ts): the only
 * kind the Transactions page signs. Throws a ChainOperationError
 * "draft_mismatch" whose `values.detail` is the first problem; nothing of
 * the node's stands in for what the page can't build itself.
 */
export function checkedDraft(
  draft: ChainDraft,
  ask: DraftAsk,
  ctx: DraftCheckContext
): CheckedDraft {
  const problems = draftProblems(draft, ask, ctx);
  if (problems.length > 0) {
    const first = problems[0] ?? "";
    // The node's draft may be anything here: read it with care.
    const message: unknown =
      isRecord(draft) && isRecord(draft.typedData)
        ? draft.typedData.message
        : null;
    const header =
      isRecord(message) && isRecord(message["header"]) ? message["header"] : {};
    const ex = whole(header["expiresAt"]);
    const minutes =
      ex === null
        ? 11
        : Math.max(
            1,
            Math.round(
              Math.abs(Number(ex) - DRAFT_VALID_MS - ctx.clock) / 60_000
            )
          );
    throw new ChainOperationError(
      "draft_mismatch",
      first === CLOCK_PROBLEM ? clockWords(minutes) : MISMATCH_WORDS,
      first === CLOCK_PROBLEM ? "CLOCK" : "DRAFT_MISMATCH",
      { detail: first, problems: problems.join("; "), minutes: String(minutes) }
    );
  }
  const types = pinnedTypes(primaryOf(ask));
  if (types === null) {
    throw mismatch("it isn't a draft");
  }
  const own = pageTyped(
    ask,
    primaryOf(ask),
    types,
    draft.typedData.message["header"] as Readonly<Record<string, unknown>>,
    ctx
  );
  const txId = lower(draft.txId) as Hex;
  const unsigned = ownUnsigned(ask.opType, own);
  if (unsigned === null) {
    throw mismatch("what would be sent isn't what you would approve");
  }
  const checked = deepFreeze({
    draft: { ...draft, typedData: own, txId, unsigned },
    typedData: own,
    txId,
  });
  return markChecked(checked);
}
