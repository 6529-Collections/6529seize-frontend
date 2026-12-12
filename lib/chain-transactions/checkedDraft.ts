import type { Hex } from "viem";

import { toHex, zeroValue } from "@/lib/chain/codec/ce";
import {
  encodeUnsignedTx,
  TX_HEADER,
  type TxHeader,
} from "@/lib/chain/codec/envelope";
import type { CeType, StructType } from "@/lib/chain/codec/schema";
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

import { markChecked, MISMATCH_WORDS, mismatch } from "./checkedRegistry";
import { schemaFor, type OpSchema } from "./opSchema";
import { SIGNED_OPS, type SignedOpName } from "./signedOps";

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
 */

const ZERO32: Hex = `0x${"00".repeat(32)}`;

/** The window a draft has when none is asked (chain-api draft.rs VALID_MS). */
const DRAFT_VALID_MS = 3_600_000;
/** How far the node's time may be from this computer's clock. */
const CLOCK_ROOM_MS = 600_000;
/**
 * The node's fee limit is 2.25 times its worst case (node-api
 * transfer_most); the page takes up to FEE_ROOM times that.
 */
const FEE_ROOM = 4n;

/** What the page asks the node to draft. */
export interface DraftAsk {
  /**
   * The operation, by its name in signedOps.ts: a variant body's form by
   * its own (SERVING_GRANT_OWN), which is drafted under the operation's.
   */
  readonly opType: SignedOpName;
  /** Its version: the one its codec writes (signedOps.ts), or it is refused. */
  readonly opVersion: number;
  /** The identity it acts for; null for the wallet itself (principal zero). */
  readonly principal: Hex | null;
  readonly keyType: 1;
  /** The wallet the header names: its keyId is this address's word. */
  readonly signer: Hex;
  readonly nonceLane: number;
  readonly body: Readonly<Record<string, unknown>>;
  /** Fee mode 1 with the allowance that pays; absent for the signer's own fee. */
  readonly feeMode?: 1;
  readonly sponsorRef?: Hex;
  /** A place kept from a refused draft: its nonce. */
  readonly nonce?: string;
  /**
   * Entry 0's key when a member of the signer wallet's own rules signs for
   * it (chain-api draft.rs `member`); absent when the signer signs itself.
   */
  readonly member?: Hex;
  /** Every signature entry after entry 0 the draft must carry, in order. */
  readonly signers?: readonly SignerRole[];
  /**
   * The draft request's own lists, sent only when given: the co-signers
   * (role 2), and the wallets of the identity IDENTITY_MERGE merges (role
   * 5). Left out, the node lists them itself where the chain lets it.
   */
  readonly cosigners?: readonly Hex[];
  readonly mergeSources?: readonly Hex[];
}

/**
 * One signature entry of a transaction: its role as the chain numbers it
 * (chain-tx header.rs: 0 the signer, 2 a co-signer, 4 IDENTITY_JOIN's
 * joining wallet, 5 a wallet of the identity IDENTITY_MERGE merges) and
 * the wallet that gives it.
 */
export interface SignerRole {
  readonly role: number;
  readonly signer: Hex;
}

/**
 * The refusal of an ask that more than the signer's own key signs, until
 * the page checks a draft's signature entries against the ask's.
 */
export const MORE_SIGNERS_PROBLEM =
  "this page can't yet sign a change that needs a signature other than this wallet's own";

/** The refusal of an ask at another version than the page's codec writes. */
export const OTHER_VERSION_PROBLEM =
  "this page doesn't sign that version of this change";

/**
 * The refusal of an ask for a form a variant body's action picks
 * (signedOps.ts `pair`) whose body carries another action.
 */
export const OTHER_ACTION_PROBLEM =
  "it carries another kind of change than this form signs";

/** Whether `ask` names any key but the signer's own. */
const moreSigners = (ask: DraftAsk): boolean =>
  ask.member !== undefined ||
  ask.signers !== undefined ||
  ask.cosigners !== undefined ||
  ask.mergeSources !== undefined;

/** Plain words for an ask the page won't sign, refused before its draft. */
const REFUSED_WORDS =
  "This page can't sign this change. Nothing was sent to the 6529 Network.";

/** The chain's figures and the page's own that the check reads. */
export interface DraftCheckContext {
  /** The network the page signs for, read before the draft. */
  readonly networkId: Hex | null;
  /** The rule version at the head's next slot (GET /v1/ops). */
  readonly ruleVersion: number;
  /** The longest window a transaction may have (GET /v1/ops). */
  readonly maxValidityMs: number;
  /** The fee limit the page showed before Sign, in base units. */
  readonly mostFee: bigint | null;
  /** The most work the page takes. */
  readonly mostWork: bigint | null;
  /** This computer's clock, ms. */
  readonly clock: number;
  /** The operations the chain runs, with their bodies (GET /v1/ops). */
  readonly schemas: readonly OpSchema[];
}

/** A draft the page checked: its own typed data and the txId it computed. */
export interface CheckedDraft {
  readonly draft: ChainDraft;
  readonly typedData: ChainTypedData;
  readonly txId: Hex;
}

type Fields = readonly { readonly name: string; readonly type: string }[];

const DOMAIN_FIELDS: Fields = [
  { name: "name", type: "string" },
  { name: "version", type: "string" },
  { name: "salt", type: "bytes32" },
];

/** The EIP-712 primary type of the operation `ask` asks for. */
const primaryOf = (ask: DraftAsk): string =>
  SIGNED_OPS[ask.opType].codec.primaryType;

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const lower = (value: string): string => value.toLowerCase();

/** A whole number as the typed data carries it, else null. */
function whole(value: unknown): bigint | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value >= 0 ? BigInt(value) : null;
  }
  if (typeof value === "bigint") {
    return value >= 0n ? value : null;
  }
  return typeof value === "string" && /^\d{1,78}$/.test(value)
    ? BigInt(value)
    : null;
}

/** A signed whole number as the typed data carries it, else null. */
function signedWhole(value: unknown): bigint | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) ? BigInt(value) : null;
  }
  if (typeof value === "bigint") {
    return value;
  }
  return typeof value === "string" && /^-?\d{1,78}$/.test(value)
    ? BigInt(value)
    : null;
}

const exactKeys = (value: unknown, fields: Fields): boolean =>
  isRecord(value) &&
  Object.keys(value).length === fields.length &&
  fields.every(({ name }) => Object.hasOwn(value, name));

const sameFields = (list: unknown, want: Fields): boolean =>
  Array.isArray(list) &&
  list.length === want.length &&
  want.every(
    (field, index) =>
      isRecord(list[index]) &&
      list[index]["name"] === field.name &&
      list[index]["type"] === field.type
  );

/**
 * A value of an EIP-712 type as it compares: integers in decimal, bytes in
 * lower case, structs by their fields in order, lists item by item; null
 * for a value that isn't of its type.
 */
function canonValue(
  type: string,
  value: unknown,
  types: PinnedTypes
): string | null {
  if (type.endsWith("[]")) {
    if (!Array.isArray(value)) {
      return null;
    }
    const items = value.map((item) =>
      canonValue(type.slice(0, -2), item, types)
    );
    return items.includes(null) ? null : `[${items.join(",")}]`;
  }
  const struct = types[type];
  if (struct !== undefined) {
    if (!exactKeys(value, struct)) {
      return null;
    }
    const items = struct.map(({ name, type: inner }) =>
      canonValue(inner, (value as Record<string, unknown>)[name], types)
    );
    return items.includes(null) ? null : `{${items.join(",")}}`;
  }
  return canonScalar(type, value);
}

/** Hex of `digits` digits after 0x, any length when null; even either way. */
const hexOf = (value: unknown, digits: number | null): value is string =>
  typeof value === "string" &&
  /^0x[0-9a-fA-F]*$/.test(value) &&
  value.length % 2 === 0 &&
  (digits === null || value.length === 2 + digits);

/** canonValue for the named types that take no size. */
const NAMED: Readonly<Record<string, (value: unknown) => string | null>> = {
  address: (value) => (hexOf(value, 40) ? lower(value) : null),
  bytes: (value) => (hexOf(value, null) ? lower(value) : null),
  string: (value) => (typeof value === "string" ? JSON.stringify(value) : null),
  bool: (value) => (typeof value === "boolean" ? String(value) : null),
};

/** canonValue for a type that isn't a list or a struct. */
function canonScalar(type: string, value: unknown): string | null {
  const uint = /^uint(\d+)$/.exec(type);
  if (uint) {
    const n = whole(value);
    return n !== null && n < 1n << BigInt(uint[1] ?? "0") ? n.toString() : null;
  }
  const int = /^int(\d+)$/.exec(type);
  if (int) {
    const n = signedWhole(value);
    const room = 1n << BigInt(Number(int[1] ?? "1") - 1);
    return n !== null && n >= -room && n < room ? n.toString() : null;
  }
  const fixed = /^bytes(\d+)$/.exec(type);
  if (fixed) {
    return hexOf(value, Number(fixed[1]) * 2) ? lower(value) : null;
  }
  const named = NAMED[type];
  return named === undefined ? null : named(value);
}

/** A value of an EIP-712 type as the node writes it, for the page's copy. */
function nodeValue(type: string, value: unknown, types: PinnedTypes): unknown {
  if (type.endsWith("[]")) {
    return (value as unknown[]).map((item) =>
      nodeValue(type.slice(0, -2), item, types)
    );
  }
  const struct = types[type];
  if (struct !== undefined) {
    const record = value as Record<string, unknown>;
    return Object.fromEntries(
      struct.map(({ name, type: inner }) => [
        name,
        nodeValue(inner, record[name], types),
      ])
    );
  }
  const uint = /^uint(\d+)$/.exec(type);
  if (uint) {
    const n = whole(value) ?? 0n;
    return Number(uint[1]) <= 32 ? Number(n) : n.toString();
  }
  const int = /^int(\d+)$/.exec(type);
  if (int) {
    const n = signedWhole(value) ?? 0n;
    return Number(int[1]) <= 32 ? Number(n) : n.toString();
  }
  if (type === "string" || type === "bool") {
    return value;
  }
  return lower(String(value));
}

/** A typed-data value as the codec takes it: wide integers as bigint. */
function ceValue(type: CeType, value: unknown): unknown {
  switch (type.kind) {
    case "uint":
    case "int":
      return type.bits > 32 ? BigInt(String(value)) : Number(value);
    case "list":
    case "set":
      return (value as unknown[]).map((item) => ceValue(type.item, item));
    case "optional":
      return ceValue(type.inner, value);
    case "struct":
      return ceStruct(type, value);
    case "bool":
    case "string":
      return value;
    case "address":
    case "bytes":
    case "bytesN":
      return lower(String(value));
  }
}

function ceStruct(type: StructType, value: unknown): Record<string, unknown> {
  const record = value as Record<string, unknown>;
  return Object.fromEntries(
    type.fields.map(([name, inner]) => [name, ceValue(inner, record[name])])
  );
}

/** The transaction's bytes up to its body, as the page encodes them. */
function ownUnsigned(
  opType: DraftAsk["opType"],
  typed: ChainTypedData
): Hex | null {
  const op = SIGNED_OPS[opType].codec;
  try {
    return toHex(
      encodeUnsignedTx({
        networkId: lower(typed.domain.salt) as Hex,
        header: ceStruct(TX_HEADER, typed.message["header"]) as TxHeader,
        op,
        body: ceStruct(op.body, typed.message["body"]),
      })
    );
  } catch {
    return null;
  }
}

/** The body asked, with each optional field left out written as its zero. */
function filledBody(ask: DraftAsk) {
  const { codec, optional } = SIGNED_OPS[ask.opType];
  const out: Record<string, unknown> = { ...ask.body };
  for (const [name, type] of codec.body.fields) {
    if (optional.includes(name)) {
      out[name] ??= zeroValue(type);
    }
  }
  return out;
}

const wordOf = (address: Hex): Hex =>
  `0x${"00".repeat(12)}${lower(address).slice(2)}`;

const BODY_WORDS: Readonly<Record<string, string>> = {
  assetId: "it pays in another currency",
  amount: "its amount isn't the one you entered",
  recipientKind: "it pays someone else",
  recipient: "it pays someone else",
  memo: "it pays for another request",
  pendingIds: "it claims other transfers than the ones you chose",
};

/** Problems in words for a draft whose window isn't the one asked. */
function windowProblems(
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  const nb = whole(header["notBefore"]);
  const ex = whole(header["expiresAt"]);
  if (nb === null || ex === null || ex <= nb) {
    return ["its time window isn't one the chain takes"];
  }
  // The node's time, which placed the window: its end less the hour a draft
  // is valid for. The gateway gives no clock of its own.
  const nodeNow = ex - BigInt(DRAFT_VALID_MS);
  const clock = BigInt(Math.floor(ctx.clock));
  const apart = nodeNow > clock ? nodeNow - clock : clock - nodeNow;
  if (apart > BigInt(CLOCK_ROOM_MS)) {
    return [CLOCK_PROBLEM];
  }
  if (ex - nb > BigInt(ctx.maxValidityMs)) {
    return ["its time window is longer than the chain allows"];
  }
  if (nb > nodeNow + 60_000n) {
    return ["its start time isn't the one asked for"];
  }
  return [];
}

/** The problem a draft with the clocks apart has: words of its own. */
export const CLOCK_PROBLEM =
  "the network's clock is more than ten minutes from this computer's";

/** Problems with the fee and work limits. */
function limitProblems(
  draft: ChainDraft,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  const problems: string[] = [];
  const work = whole(header["maxWork"]);
  const quoted = whole(draft.fee.maxWork);
  if (
    work === null ||
    quoted === null ||
    work !== quoted ||
    ctx.mostWork === null ||
    work > ctx.mostWork
  ) {
    problems.push("its work limit isn't the one the network quoted");
  }
  const fee = whole(header["maxFee"]);
  const worst = whole(draft.fee.worst);
  if (fee === null || whole(draft.fee.maxFee) !== fee) {
    problems.push("its fee limit isn't the one asked for");
  } else if (ctx.mostFee === null) {
    problems.push("this page didn't show its fee limit");
  } else if (fee > ctx.mostFee) {
    problems.push("its fee limit is higher than this page showed");
  } else if (worst === null || fee > (worst * 9n * FEE_ROOM) / 4n + 1n) {
    problems.push("its fee limit is far above the network's fees");
  }
  return problems;
}

/** Problems with who signs, for whom, and who pays. */
function headerProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  return [
    ...signerProblems(ask, header),
    ...lineProblems(ask, header),
    ...payProblems(ask, header, ctx),
  ];
}

const same = (a: unknown, b: string): boolean =>
  typeof a === "string" && lower(a) === lower(b);

/** Who signs, and for whom. */
function signerProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>
): string[] {
  const problems: string[] = [];
  if (
    !/^0x[0-9a-f]{40}$/.test(lower(ask.signer)) ||
    !same(header["keyId"], wordOf(ask.signer))
  ) {
    problems.push("it acts for another wallet");
  }
  if (ask.principal === null) {
    if (!same(header["principal"], ZERO32)) {
      problems.push("it acts for an identity, not this wallet");
    }
  } else if (
    !/^0x[0-9a-f]{64}$/.test(lower(ask.principal)) ||
    !same(header["principal"], ask.principal)
  ) {
    problems.push("it acts for another identity");
  }
  if (whole(header["keyType"]) !== 1n) {
    problems.push("it would be signed by another kind of signer");
  }
  if (!same(header["authRef"], ZERO32)) {
    problems.push("it would be signed with an Auto-approve key");
  }
  return problems;
}

/** Its place in line. */
function lineProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>
): string[] {
  const problems: string[] = [];
  if (!SIGNED_OPS[ask.opType].lanes.includes(ask.nonceLane)) {
    problems.push(
      "it would wait in another line than this kind of change uses"
    );
  }
  if (whole(header["nonceLane"]) !== BigInt(ask.nonceLane)) {
    problems.push("it would wait in another line than the one asked");
  }
  const nonce = whole(header["nonce"]);
  if (
    nonce === null ||
    (ask.nonce !== undefined && nonce !== whole(ask.nonce))
  ) {
    problems.push("its number isn't the one asked for");
  }
  return problems;
}

/** Who pays, and under which rules. */
function payProblems(
  ask: DraftAsk,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): string[] {
  const problems: string[] = [];
  const sponsored = ask.feeMode === 1 && ask.sponsorRef !== undefined;
  const mode = sponsored ? 1n : 3n;
  if (
    whole(header["feeMode"]) !== mode ||
    !same(header["sponsorRef"], sponsored ? (ask.sponsorRef ?? ZERO32) : ZERO32)
  ) {
    problems.push(
      sponsored
        ? "its fee isn't paid the way you chose"
        : "its fee isn't paid by this wallet"
    );
  }
  if (whole(header["tipPerRU"]) !== 0n) {
    problems.push("it adds a tip");
  }
  if (
    whole(header["ethRefNumber"]) !== 0n ||
    !same(header["ethRefHash"], ZERO32)
  ) {
    problems.push("it depends on Ethereum");
  }
  if (whole(header["ruleVersion"]) !== BigInt(ctx.ruleVersion)) {
    problems.push("it is for other rules than the chain's");
  }
  return problems;
}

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

/** The typed data the page builds itself for `ask` from the node's header. */
function pageTyped(
  ask: DraftAsk,
  primary: string,
  types: PinnedTypes,
  header: Readonly<Record<string, unknown>>,
  ctx: DraftCheckContext
): ChainTypedData {
  const sponsored = ask.feeMode === 1 && ask.sponsorRef !== undefined;
  const ownHeader = {
    ruleVersion: ctx.ruleVersion,
    principal: ask.principal ?? ZERO32,
    keyType: 1,
    keyId: wordOf(ask.signer),
    authRef: ZERO32,
    nonceLane: ask.nonceLane,
    nonce: header["nonce"],
    notBefore: header["notBefore"],
    expiresAt: header["expiresAt"],
    ethRefNumber: 0,
    ethRefHash: ZERO32,
    feeMode: sponsored ? 1 : 3,
    sponsorRef: sponsored ? ask.sponsorRef : ZERO32,
    maxFee: header["maxFee"],
    maxWork: header["maxWork"],
    tipPerRU: 0,
  };
  return {
    domain: {
      name: "6529 Network",
      version: "1",
      salt: lower(ctx.networkId ?? ZERO32) as Hex,
    },
    primaryType: primary,
    types: { EIP712Domain: DOMAIN_FIELDS, ...types },
    message: {
      header: nodeValue("TxHeader", ownHeader, types),
      body: nodeValue(`${primary}Body`, filledBody(ask), types),
    },
  };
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
 */
function listingProblems(
  ask: DraftAsk,
  types: PinnedTypes,
  ctx: DraftCheckContext
): string[] {
  const op = SIGNED_OPS[ask.opType];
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
  return form !== undefined &&
    form.primaryType === codec.primaryType &&
    sameFields(form.body, types[`${codec.primaryType}Body`] ?? [])
    ? []
    : ["it isn't written the way the chain writes this change"];
}

/** Whether `ask`'s body carries the action its form signs, where one does. */
function sameAction(ask: DraftAsk): boolean {
  const { pair } = SIGNED_OPS[ask.opType];
  return (
    pair === undefined ||
    (whole(ask.body["opType"]) === BigInt(pair[0]) &&
      whole(ask.body["opVersion"]) === BigInt(pair[1]))
  );
}

/**
 * The problem with `ask` itself, before any draft: an operation the page
 * doesn't sign, a key besides the signer's own, another version than the
 * page's codec writes, or another action than its form signs. Empty when
 * the page may draft it.
 */
function askProblems(ask: DraftAsk): string[] {
  if (!Object.hasOwn(SIGNED_OPS, ask.opType)) {
    return ["this page doesn't sign that kind of change"];
  }
  if (moreSigners(ask)) {
    return [MORE_SIGNERS_PROBLEM];
  }
  if (ask.opVersion !== SIGNED_OPS[ask.opType].codec.opVersion) {
    return [OTHER_VERSION_PROBLEM];
  }
  if (!sameAction(ask)) {
    return [OTHER_ACTION_PROBLEM];
  }
  return [];
}

/**
 * Throws for an ask the check refuses without a draft (`askProblems`),
 * before its draft request, so nothing is asked of the node for a change
 * the page won't sign: a ChainOperationError "draft_mismatch" whose
 * `values.detail` is the problem.
 */
export function refuseBeforeDraft(ask: DraftAsk): void {
  const [problem] = askProblems(ask);
  if (problem !== undefined) {
    throw new ChainOperationError(
      "draft_mismatch",
      REFUSED_WORDS,
      "DRAFT_REFUSED",
      { detail: problem, problems: problem }
    );
  }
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
