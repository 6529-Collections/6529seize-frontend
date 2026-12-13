import type { Hex } from "viem";

import { encodeCe, toHex } from "@/lib/chain/codec/ce";
import { MAX_VALIDITY_MS, TX_HEADER } from "@/lib/chain/codec/envelope";
import type { CeType } from "@/lib/chain/codec/schema";
import type { ChainTypedData } from "@/lib/chain-identity/gateway";
import { CLOCK_ROOM_MS } from "@/lib/chain-transactions/checkedDraft";

import {
  MODEL_REGISTER,
  PROVIDER_REGISTER,
  PROVIDER_UPDATE,
  SERVING_GRANT_OWN,
  SERVING_GRANT_POST,
} from "./ops";
import { valueFromSigned } from "./picks";

/**
 * 6529 AI's export file: one transaction 6529 AI drafted, written for a
 * wallet that signs on this site (format "6529-ai chain draft 1", section
 * 3.3 of 6529 AI's specification). This is the only module that reads the
 * file's shape, so a change to the format changes this module and its
 * tests, and nothing else.
 *
 * `readExportFile` takes a file whole or not at all. Each check has its
 * own problem name, and the first that fails is the answer. A field the
 * format doesn't name is refused at every level. So is a value written
 * otherwise than the format writes it: integers of 64 bits or more as
 * decimal strings, smaller ones as numbers, bytes as lower-case hex after
 * 0x.
 *
 * `exportDraftProblem` then holds the typed data the chain API drafts from
 * the file to the file, and to the fee and the time the page showed,
 * before any wallet is asked to sign it.
 */

const FORMAT = "6529-ai chain draft 1";

/** The transactions a file holds: SERVING_GRANT by its two forms. */
const FORMS = [
  ["MODEL_REGISTER", MODEL_REGISTER],
  ["PROVIDER_REGISTER", PROVIDER_REGISTER],
  ["PROVIDER_UPDATE", PROVIDER_UPDATE],
  ["SERVING_GRANT_POST", SERVING_GRANT_POST],
  ["SERVING_GRANT_OWN", SERVING_GRANT_OWN],
] as const;

export type ExportForm = (typeof FORMS)[number][0];

export interface ExportFile {
  readonly form: ExportForm;
  /** The network ID it was drafted for. */
  readonly network: Hex;
  /** The address whose wallet signs it. */
  readonly account: Hex;
  /** A grant's end, Unix ms; null for the rest. */
  readonly postBefore: number | null;
  /** `draft.body` as the codec's value of the form's body. */
  readonly body: Readonly<Record<string, unknown>>;
}

/** Why a file isn't taken, by the check it fails, in the order they run. */
export type ExportProblem =
  | "notObject"
  | "format"
  | "op"
  | "fields"
  | "network"
  | "account"
  | "opType"
  | "variantCase"
  | "principal"
  | "keyType"
  | "signer"
  | "body"
  | "postBefore"
  | "postBeforeSeconds"
  | "ownAccount";

export type ExportRead =
  | { readonly file: ExportFile; readonly problem: null }
  | { readonly file: null; readonly problem: ExportProblem };

const TOP = ["format", "op", "network", "account", "draft"];
const DRAFT = ["opType", "principal", "keyType", "signer", "body"];
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const LOWER_HEX = /^0x[0-9a-f]*$/;
const DECIMAL = /^(0|[1-9]\d*)$/;

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const asRecord = (value: unknown): Json | null =>
  isRecord(value) ? value : null;

/** Exactly these keys, none missing and none added. */
function hasKeys(value: Json, names: readonly string[]): boolean {
  const keys = Object.keys(value);
  return (
    keys.length === names.length && names.every((name) => keys.includes(name))
  );
}

const isLowerHex = (value: unknown, bytes: number): value is Hex =>
  typeof value === "string" &&
  LOWER_HEX.test(value) &&
  value.length === 2 + 2 * bytes;

/** An address as the 32-byte word a header's keyId names it by. */
const wordOf = (account: Hex): Hex => `0x${"00".repeat(12)}${account.slice(2)}`;

const opTypeText = (opType: number): string =>
  `0x${opType.toString(16).padStart(4, "0")}`;

/** The first check that fails, by name; null when every one passes. */
function firstProblem<P extends string>(
  checks: readonly (readonly [P, boolean])[]
): P | null {
  return checks.find(([, passes]) => !passes)?.[0] ?? null;
}

/** How one value that isn't a list or a struct is read. */
type Leaf = (type: CeType, value: unknown) => unknown;

/**
 * `value` as the codec's value of `type`, with each struct's keys exactly
 * its fields at every level; null for anything else.
 */
function bodyValue(type: CeType, value: unknown, leaf: Leaf): unknown {
  if (type.kind === "list") {
    if (!Array.isArray(value) || value.length > type.max) {
      return null;
    }
    const items = value.map((item) => bodyValue(type.item, item, leaf));
    return items.includes(null) ? null : items;
  }
  if (type.kind === "struct") {
    if (
      !isRecord(value) ||
      !hasKeys(
        value,
        type.fields.map(([name]) => name)
      )
    ) {
      return null;
    }
    const out: Record<string, unknown> = {};
    for (const [name, inner] of type.fields) {
      const field = bodyValue(inner, value[name], leaf);
      if (field === null) {
        return null;
      }
      out[name] = field;
    }
    return out;
  }
  return leaf(type, value);
}

/** A value written as the file writes it. No body a file holds has another kind. */
const fileLeaf: Leaf = (type, value) => {
  switch (type.kind) {
    case "uint": {
      const written =
        type.bits <= 32
          ? Number.isSafeInteger(value)
          : typeof value === "string" && DECIMAL.test(value);
      return written ? valueFromSigned(type, value) : null;
    }
    case "address":
    case "bytesN":
    case "bytes":
      return typeof value === "string" && LOWER_HEX.test(value)
        ? valueFromSigned(type, value)
        : null;
    case "int":
    case "bool":
    case "string":
    case "optional":
    case "list":
    case "set":
    case "struct":
      return null;
  }
};

function parsed(text: string): Json | null {
  try {
    return asRecord(JSON.parse(text));
  } catch {
    return null;
  }
}

/** A grant's end, the top-level one and the body's, and the own form's account. */
function grantChecks(
  json: Json,
  form: ExportForm | undefined,
  body: Json | null
): (readonly [ExportProblem, boolean])[] {
  if (form !== "SERVING_GRANT_POST" && form !== "SERVING_GRANT_OWN") {
    return [];
  }
  const top = json["postBefore"];
  const ends = body?.["postBefore"];
  const own = form === "SERVING_GRANT_OWN";
  return [
    [
      "postBefore",
      typeof top === "number" &&
        Number.isSafeInteger(top) &&
        BigInt(top) === ends,
    ],
    [
      "postBeforeSeconds",
      !own ||
        (typeof ends === "bigint" &&
          body?.["postBeforeSeconds"] === ends / 1000n),
    ],
    ["ownAccount", !own || body?.["account"] === json["account"]],
  ];
}

/** The file in `text`, or the first check it fails. */
export function readExportFile(text: string): ExportRead {
  const json = parsed(text);
  if (json === null) {
    return { file: null, problem: "notObject" };
  }
  const forms = FORMS.filter(([, op]) => op.name === json["op"]);
  const grant = json["op"] === "SERVING_GRANT";
  const draft = asRecord(json["draft"]);
  const chosen = grant
    ? forms.find(([, op]) => op.variantCase === draft?.["variantCase"])
    : forms[0];
  const body =
    chosen === undefined
      ? null
      : asRecord(bodyValue(chosen[1].body, draft?.["body"], fileLeaf));
  const topKeys = grant ? [...TOP, "postBefore"] : TOP;
  const draftKeys = grant ? [...DRAFT, "variantCase"] : DRAFT;
  const opType = forms[0]?.[1].opType;
  const problem = firstProblem<ExportProblem>([
    ["format", json["format"] === FORMAT],
    ["op", opType !== undefined],
    [
      "fields",
      hasKeys(json, topKeys) && draft !== null && hasKeys(draft, draftKeys),
    ],
    ["network", isLowerHex(json["network"], 32)],
    ["account", isLowerHex(json["account"], 20)],
    [
      "opType",
      opType !== undefined && draft?.["opType"] === opTypeText(opType),
    ],
    ["variantCase", chosen !== undefined],
    ["principal", draft?.["principal"] === ZERO_WORD],
    ["keyType", draft?.["keyType"] === 1],
    ["signer", draft?.["signer"] === json["account"]],
    ["body", body !== null],
    ...grantChecks(json, chosen?.[0], body),
  ]);
  if (problem !== null || chosen === undefined || body === null) {
    return { file: null, problem: problem ?? "body" };
  }
  return {
    file: {
      form: chosen[0],
      network: json["network"] as Hex,
      account: json["account"] as Hex,
      postBefore: grant ? (json["postBefore"] as number) : null,
      body,
    },
    problem: null,
  };
}

/** Why the typed data drafted from a file isn't signed, by the check it fails. */
export type DraftProblem =
  | "salt"
  | "body"
  | "header"
  | "signer"
  | "fee"
  | "window";

/** What the page showed before the draft: the fee agreed, and its clock. */
export interface DraftLimits {
  /** The most fee the person agreed to pay; null when the page showed none. */
  readonly mostFee: bigint | null;
  /** This computer's time, Unix ms. */
  readonly now: number;
}

/** The most the window opens ahead of this computer's clock. */
const OPENS_AHEAD_MS = BigInt(CLOCK_ROOM_MS);

/**
 * Whether notBefore to expiresAt is open at `now` and no longer than the
 * chain takes: a day (envelope.ts `MAX_VALIDITY_MS`).
 */
function openNow(header: Json | null, now: bigint): boolean {
  const opens = header?.["notBefore"];
  const ends = header?.["expiresAt"];
  return (
    typeof opens === "bigint" &&
    typeof ends === "bigint" &&
    opens < ends &&
    opens <= now + OPENS_AHEAD_MS &&
    now < ends &&
    ends - opens <= MAX_VALIDITY_MS
  );
}

/**
 * The first way the typed data the chain API drafted from `file` isn't the
 * file's transaction as the page showed it, by the check it fails; null
 * when it is. Values compare as values: hex in either case, and a number
 * the same as its decimal string.
 *
 * - salt: `domain.salt` is the file's network.
 * - body: `primaryType` is the file's form, and `message.body` has the
 *   value of `draft.body` in every field, compared by the bytes the codec
 *   writes for each.
 * - header: `message.header` reads whole, with `authRef`, `sponsorRef`
 *   and `ethRefHash` zero, `ethRefNumber`, `nonceLane` and `tipPerRU` 0,
 *   and `feeMode` 3, the signer paying its own fee.
 * - signer: `principal` is zero, `keyType` 1, and `keyId` the file's
 *   account after 12 zero bytes.
 * - fee: `maxFee` is no more than the fee the page showed.
 * - window: `notBefore` to `expiresAt` is open now and a day at most.
 */
export function exportDraftProblem(
  file: ExportFile,
  typedData: ChainTypedData,
  limits: DraftLimits
): DraftProblem | null {
  const [, op] = FORMS.find(([form]) => form === file.form) ?? FORMS[0];
  const bodyType = op.body;
  const domain: unknown = typedData.domain;
  const salt = isRecord(domain) ? domain["salt"] : null;
  const message = asRecord(typedData.message);
  const drafted = bodyValue(bodyType, message?.["body"], valueFromSigned);
  const header = asRecord(
    bodyValue(TX_HEADER, message?.["header"], valueFromSigned)
  );
  const fee = header?.["maxFee"];
  return firstProblem<DraftProblem>([
    ["salt", typeof salt === "string" && salt.toLowerCase() === file.network],
    [
      "body",
      typedData.primaryType === op.primaryType &&
        drafted !== null &&
        toHex(encodeCe<CeType>(bodyType, drafted)) ===
          toHex(encodeCe<CeType>(bodyType, file.body)),
    ],
    [
      "header",
      header !== null &&
        header["authRef"] === ZERO_WORD &&
        header["sponsorRef"] === ZERO_WORD &&
        header["ethRefHash"] === ZERO_WORD &&
        header["ethRefNumber"] === 0n &&
        header["nonceLane"] === 0 &&
        header["tipPerRU"] === 0n &&
        header["feeMode"] === 3,
    ],
    [
      "signer",
      header?.["principal"] === ZERO_WORD &&
        header["keyType"] === 1 &&
        header["keyId"] === wordOf(file.account),
    ],
    [
      "fee",
      limits.mostFee !== null &&
        typeof fee === "bigint" &&
        fee <= limits.mostFee,
    ],
    ["window", openNow(header, BigInt(Math.floor(limits.now)))],
  ]);
}
