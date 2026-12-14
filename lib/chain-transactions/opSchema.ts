/**
 * The operations the chain runs, as GET /v1/ops lists them: each one's
 * name, code, version, EIP-712 primary type and body fields; a variant
 * body (SERVING_GRANT, and PROPOSAL_CREATE and PROPOSAL_APPROVE from rule
 * version 15) with each case's instead. A transaction's record reads its
 * body through these, so a field the chain adds shows without a release
 * here.
 */

export interface OpField {
  readonly name: string;
  /** The EIP-712 type, as the chain's registry names it ("uint64", "Member[]"). */
  readonly type: string;
}

export interface OpCase {
  /** The case's key: its `variantCase`, or its action's "opType/opVersion". */
  readonly key: string;
  readonly primaryType: string;
  readonly body: readonly OpField[];
}

export interface OpSchema {
  readonly name: string;
  readonly opType: number;
  readonly opVersion: number;
  readonly primaryType: string | null;
  /** The body's fields; null for a variant body, whose fields are its cases'. */
  readonly body: readonly OpField[] | null;
  readonly cases: readonly OpCase[];
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const code = (value: unknown): number | null =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= 0xffff
    ? value
    : null;

function fieldsOf(value: unknown): OpField[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const out: OpField[] = [];
  for (const item of value) {
    if (
      !isRecord(item) ||
      typeof item["name"] !== "string" ||
      typeof item["type"] !== "string"
    ) {
      return null;
    }
    out.push({ name: item["name"], type: item["type"] });
  }
  return out;
}

function caseOf(value: unknown): OpCase | null {
  if (!isRecord(value) || typeof value["primaryType"] !== "string") {
    return null;
  }
  const body = fieldsOf(value["body"]);
  const variantCase = code(value["variantCase"]);
  const pair = [code(value["opType"]), code(value["opVersion"])] as const;
  let key: string | null = null;
  if (variantCase !== null) {
    key = String(variantCase);
  } else if (pair[0] !== null && pair[1] !== null) {
    key = `${pair[0]}/${pair[1]}`;
  }
  return body === null || key === null
    ? null
    : { key, primaryType: value["primaryType"], body };
}

/** One row of GET /v1/ops, checked; null for a row it can't read. */
function schemaOf(row: unknown): OpSchema | null {
  if (!isRecord(row)) {
    return null;
  }
  const opType = code(row["opType"]);
  const opVersion = code(row["opVersion"]);
  const name =
    typeof row["name"] === "string" && row["name"] !== ""
      ? row["name"]
      : opNameOf(opType ?? -1);
  if (opType === null || opVersion === null || name === null) {
    return null;
  }
  const variant = row["variant"];
  const cases =
    isRecord(variant) && Array.isArray(variant["cases"])
      ? variant["cases"].map(caseOf)
      : [];
  if (cases.some((c) => c === null)) {
    return null;
  }
  const body = row["body"] === null ? null : fieldsOf(row["body"]);
  if (body === null && cases.length === 0) {
    return null;
  }
  return {
    name,
    opType,
    opVersion,
    primaryType:
      typeof row["primaryType"] === "string" ? row["primaryType"] : null,
    body,
    cases: cases as OpCase[],
  };
}

/** GET /v1/ops's `ops`, each row checked; rows it can't read are left out. */
export function opSchemasOf(rows: unknown): OpSchema[] {
  if (!Array.isArray(rows)) {
    return [];
  }
  return rows.flatMap((row) => {
    const schema = schemaOf(row);
    return schema === null ? [] : [schema];
  });
}

/**
 * The schema of operation `op` (its name or code) at `opVersion`; with no
 * version, or one the list doesn't hold, the newest the list holds.
 */
export function schemaFor(
  schemas: readonly OpSchema[],
  op: string | number,
  opVersion?: number | null
): OpSchema | null {
  const all = schemas.filter((s) =>
    typeof op === "number" ? s.opType === op : s.name === op
  );
  const exact = all.find((s) => s.opVersion === opVersion);
  if (exact !== undefined) {
    return exact;
  }
  return all.reduce<OpSchema | null>(
    (newest, s) =>
      newest === null || s.opVersion > newest.opVersion ? s : newest,
    null
  );
}

const pairKey = (body: Readonly<Record<string, unknown>>): string | null => {
  const opType = Number(body["opType"]);
  const opVersion = Number(body["opVersion"]);
  return Number.isInteger(opType) && Number.isInteger(opVersion)
    ? `${opType}/${opVersion}`
    : null;
};

/**
 * The body fields of `body` under `schema`: the schema's own, or the case
 * a variant body names: `caseKey` where the read names it (a
 * `variantCase`, or an action's "opType/opVersion"), else the action's
 * opType and opVersion in the body. Null for a variant whose case neither
 * names.
 */
export function bodyFields(
  schema: OpSchema,
  body: Readonly<Record<string, unknown>> | null,
  caseKey?: number | string | null
): readonly OpField[] | null {
  if (schema.body !== null) {
    return schema.body;
  }
  if (body === null) {
    return null;
  }
  const key =
    caseKey === null || caseKey === undefined ? pairKey(body) : String(caseKey);
  return schema.cases.find((c) => c.key === key)?.body ?? null;
}

/**
 * The chain's operation codes by name (chain-tx ops.rs), so a record names
 * its type before GET /v1/ops answers, and names a type an older rule
 * version ran that the list no longer holds. GET /v1/ops's own names win.
 */
const OP_CODES: Readonly<Record<string, number>> = {
  IDENTITY_CREATE: 0x0101,
  PROFILE_REPLACE: 0x0102,
  HANDLE_CLAIM: 0x0103,
  ACCOUNT_CONTROL_CHANGE: 0x0104,
  POLICY_SET: 0x0105,
  RECOVERY_START: 0x0106,
  PROPOSAL_CREATE: 0x0108,
  PROPOSAL_APPROVE: 0x0109,
  SHARED_CREATE: 0x010a,
  POLICY_CANCEL: 0x010b,
  PROPOSAL_EXECUTE: 0x010c,
  IDENTITY_KEEP: 0x010d,
  IDENTITY_LEAVE: 0x010e,
  IDENTITY_JOIN: 0x010f,
  IDENTITY_REMOVE: 0x0110,
  IDENTITY_EXIT: 0x0112,
  IDENTITY_MERGE: 0x0113,
  IDENTITY_MERGE_STEP: 0x0114,
  DELEGATION_SET: 0x0120,
  DELEGATION_REVOKE: 0x0121,
  DELEGATION_MANAGER_SET: 0x0122,
  DELEGATION_MANAGER_REVOKE: 0x0123,
  DELEGATION_RENOUNCE: 0x0124,
  HANDLE_RELEASE: 0x0130,
  PROFILE_STATEMENT_SET: 0x0131,
  PROFILE_STATEMENT_REMOVE: 0x0132,
  WALLET_LOCK: 0x0140,
  VALIDATOR_SEAT_SET: 0x0141,
  PAYMENT_HOLD: 0x0142,
  NONCE_SKIP: 0x0201,
  CAPABILITY_GRANT: 0x0301,
  CAPABILITY_ACCEPT: 0x0302,
  CAPABILITY_REVOKE: 0x0303,
  GROUP_CREATE: 0x0401,
  GROUP_REPLACE: 0x0402,
  ROLE_GRANT: 0x0403,
  ROLE_REVOKE: 0x0404,
  WAVE_CREATE: 0x0501,
  WAVE_POLICY_REPLACE: 0x0502,
  WAVE_CLOSE: 0x0503,
  MODERATION_DECIDE: 0x0504,
  WAVE_PAUSE_SET: 0x0601,
  WAVE_PAUSE_REMOVE: 0x0602,
  DECISION_OPEN: 0x0603,
  SUBMISSION_CREATE: 0x0604,
  SUBMISSION_WITHDRAW: 0x0605,
  VOTE_SET: 0x0606,
  POLL_CREATE: 0x0607,
  POLL_BALLOT_SET: 0x0608,
  SETTLEMENT_REQUEST: 0x0609,
  VOTE_RELEASE: 0x060a,
  DECISION_CREATE: 0x0610,
  DECISION_ARCHIVE: 0x0611,
  RATING_SET: 0x0701,
  PTDH_GRANT: 0x0801,
  PTDH_REVOKE: 0x0802,
  PTDH_END_SET: 0x0803,
  PTDH_RATE: 0x0804,
  BALANCE_TRANSFER: 0x0901,
  PAYOUT_SET: 0x0902,
  PENDING_CLAIM: 0x0903,
  AWARD_DELIVERY_SET: 0x0904,
  AWARD_CLAIM: 0x0905,
  FEE_SPONSOR_SET: 0x0a01,
  FEE_SPONSOR_REVOKE: 0x0a02,
  ESCROW_CREATE: 0x0b01,
  ESCROW_FUND: 0x0b02,
  ESCROW_RELEASE: 0x0b03,
  ESCROW_REFUND: 0x0b04,
  ESCROW_CANCEL: 0x0b05,
  VALIDATOR_ENROLL: 0x0c01,
  VALIDATOR_CONFIGURE: 0x0c02,
  VALIDATOR_EXIT: 0x0c03,
  MISBEHAVIOR_SUBMIT: 0x0c04,
  EXTERNAL_CHECKPOINT_SUBMIT: 0x0d01,
  EXTERNAL_INPUT_SUBMIT: 0x0d02,
  PROTOCOL_UPGRADE_SCHEDULE: 0x0e01,
  PROTOCOL_UPGRADE_CANCEL: 0x0e02,
  MODEL_REGISTER: 0x1001,
  MODEL_WITHDRAW: 0x1002,
  PROVIDER_REGISTER: 0x1004,
  PROVIDER_UPDATE: 0x1005,
  SERVING_GRANT: 0x1009,
  CHANNEL_OPEN: 0x1010,
  CHANNEL_CLAIM: 0x1012,
  CHANNEL_CLOSE_COOP: 0x1013,
  CHAMPION_CREATE: 0x1101,
  STORE_ROOT_SET: 0x1134,
  CHAMPION_UPDATE: 0x1135,
  ASSET_CREATE: 0x1401,
  ASSET_MINT: 0x1402,
  ASSET_BURN: 0x1403,
  COLLECTION_CREATE: 0x1405,
  WORK_CREATE: 0x1407,
  NFT_MINT: 0x1408,
  NFT_TRANSFER: 0x1409,
  NFT_BURN: 0x140a,
  ORDER_CREATE: 0x140c,
  ORDER_CANCEL: 0x140d,
  ORDER_FILL: 0x140e,
  CREATOR_ACCEPT: 0x1410,
  CLASS_ADD: 0x1411,
  RECEIPT_ACCEPT: 0x1413,
};

const OP_NAMES: ReadonlyMap<number, string> = new Map(
  Object.entries(OP_CODES).map(([name, opType]) => [opType, name])
);

/** An operation's name by its code, from GET /v1/ops, else the table here. */
export function opNameOf(
  opType: number,
  schemas: readonly OpSchema[] = []
): string | null {
  return (
    schemas.find((s) => s.opType === opType)?.name ??
    OP_NAMES.get(opType) ??
    null
  );
}

/** An operation's code by its name, from GET /v1/ops, else the table here. */
export function opCodeOf(
  name: string,
  schemas: readonly OpSchema[] = []
): number | null {
  return schemas.find((s) => s.name === name)?.opType ?? OP_CODES[name] ?? null;
}
