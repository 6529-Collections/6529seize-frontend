/**
 * @jest-environment node
 */
// Made-up wallets, IDs and figures: test data only.
import type * as Messages from "@/i18n/messages";
import type * as OpSchema from "@/lib/chain-transactions/opSchema";
import type * as RecordModel from "@/lib/chain-transactions/recordModel";
import type * as Records from "@/lib/chain-transactions/records";
import type * as Fields from "@/lib/chain-transactions/records/fields";
import type { RecordPart } from "@/lib/chain-transactions/records/types";
import type * as SignedOps from "@/lib/chain-transactions/signedOps";
import { CHAIN_OPS, SCHEMA_REF } from "@/tests/support/chainOps";

/**
 * Every version of every operation the chain serves, as a record shows
 * it: the test list of operations holds each version GET /v1/ops served at
 * rule version 16, and for every field of every version and variant case
 * the record gives a label with words, or hides the row. A record renders
 * in the browser as it does on the server, with no label left empty, no
 * console error and no report of a missing message.
 */

/** GET /v1/ops at rule version 16: each row's name and opVersion. */
const SERVED = `
  ASSET_BURN@1 ASSET_CREATE@1 ASSET_MINT@1 AWARD_CLAIM@1 AWARD_DELIVERY_SET@1
  BALANCE_TRANSFER@1 CAPABILITY_GRANT@1 CAPABILITY_REVOKE@1 CHANNEL_CLAIM@1
  CHANNEL_CLOSE_COOP@1 CHANNEL_OPEN@1 CLASS_ADD@1 COLLECTION_CREATE@1
  CREATOR_ACCEPT@1 DECISION_ARCHIVE@1 DECISION_CREATE@1 DECISION_OPEN@1
  DELEGATION_MANAGER_REVOKE@1 DELEGATION_MANAGER_SET@1 DELEGATION_RENOUNCE@1
  DELEGATION_REVOKE@1 DELEGATION_SET@1 ESCROW_CANCEL@1 ESCROW_CREATE@1
  ESCROW_FUND@1 ESCROW_REFUND@1 ESCROW_RELEASE@1 EXTERNAL_CHECKPOINT_SUBMIT@1
  EXTERNAL_INPUT_SUBMIT@1 FEE_SPONSOR_REVOKE@1 FEE_SPONSOR_SET@1
  GROUP_CREATE@1 GROUP_REPLACE@1 HANDLE_CLAIM@1 HANDLE_RELEASE@1
  IDENTITY_CREATE@1 IDENTITY_EXIT@1 IDENTITY_JOIN@1 IDENTITY_MERGE@1
  IDENTITY_MERGE_STEP@1 IDENTITY_REMOVE@1 MODEL_REGISTER@1 MODEL_WITHDRAW@1
  MODERATION_DECIDE@1 NFT_BURN@1 NFT_MINT@1 NFT_TRANSFER@1 NONCE_SKIP@1
  ORDER_CANCEL@1 ORDER_CREATE@1 ORDER_FILL@1 PENDING_CLAIM@1 POLICY_CANCEL@1
  POLICY_SET@1 POLICY_SET@2 POLL_BALLOT_SET@1 POLL_CREATE@1 PROFILE_REPLACE@1
  PROFILE_STATEMENT_REMOVE@1 PROFILE_STATEMENT_SET@1 PROPOSAL_APPROVE@1
  PROPOSAL_APPROVE@3 PROPOSAL_CREATE@2 PROPOSAL_EXECUTE@1 PROPOSAL_EXECUTE@3
  PROVIDER_REGISTER@1 PROVIDER_UPDATE@1 PTDH_END_SET@1 PTDH_GRANT@1
  PTDH_RATE@1 PTDH_REVOKE@1 RATING_SET@1 RECEIPT_ACCEPT@1 RECOVERY_START@1
  RECOVERY_START@2 ROLE_GRANT@1 ROLE_REVOKE@1 SERVING_GRANT@1
  SETTLEMENT_REQUEST@1 SHARED_CREATE@1 SUBMISSION_CREATE@1
  SUBMISSION_WITHDRAW@1 VALIDATOR_SEAT_SET@1 VOTE_RELEASE@1 VOTE_SET@1
  WALLET_LOCK@1 WAVE_CLOSE@1 WAVE_CREATE@1 WAVE_PAUSE_REMOVE@1
  WAVE_PAUSE_SET@1 WAVE_POLICY_REPLACE@1 WORK_CREATE@1
`
  .trim()
  .split(/\s+/);

/** Operations the test list keeps that GET /v1/ops at rule version 16 doesn't serve. */
const NOT_SERVED = new Set([
  "ACCOUNT_CONTROL_CHANGE",
  "IDENTITY_KEEP",
  "IDENTITY_LEAVE",
  "PAYMENT_HOLD",
  "CAPABILITY_ACCEPT",
  "PAYOUT_SET",
  "VALIDATOR_ENROLL",
  "VALIDATOR_CONFIGURE",
  "VALIDATOR_EXIT",
  "MISBEHAVIOR_SUBMIT",
  "PROTOCOL_UPGRADE_SCHEDULE",
  "PROTOCOL_UPGRADE_CANCEL",
  "CHAMPION_CREATE",
  "STORE_ROOT_SET",
  "CHAMPION_UPDATE",
]);

const MONITORING_MODULE = "@/utils/monitoring/i18nMonitoring";
const reportUnregisteredMessageKey = jest.fn();

interface BrowserModules {
  readonly t: typeof Messages.t;
  readonly opSchemasOf: typeof OpSchema.opSchemasOf;
  readonly recordModel: typeof RecordModel.recordModel;
  readonly wordsFor: typeof Records.wordsFor;
  readonly fieldSpec: typeof Fields.fieldSpec;
  readonly fieldLabel: typeof Fields.fieldLabel;
}

/**
 * The record's modules as a browser bundle loads them: `@/i18n/sourceMessages`
 * resolved to its browser file, which registers only the root dictionary
 * and the namespaces the record's modules import, and reports a key none of
 * them holds instead of throwing.
 */
function loadAsBrowser(): BrowserModules {
  let loaded: BrowserModules | undefined;
  jest.isolateModules(() => {
    jest.doMock("@/i18n/sourceMessages", () =>
      jest.requireActual("@/i18n/sourceMessages.browser")
    );
    jest.doMock("@/i18n/localeDictionaries", () =>
      jest.requireActual("@/i18n/localeDictionaries.browser")
    );
    jest.doMock(MONITORING_MODULE, () => ({ reportUnregisteredMessageKey }));
    const messages = jest.requireActual<typeof Messages>("@/i18n/messages");
    const opSchema = jest.requireActual<typeof OpSchema>(
      "@/lib/chain-transactions/opSchema"
    );
    const model = jest.requireActual<typeof RecordModel>(
      "@/lib/chain-transactions/recordModel"
    );
    const records = jest.requireActual<typeof Records>(
      "@/lib/chain-transactions/records"
    );
    const fields = jest.requireActual<typeof Fields>(
      "@/lib/chain-transactions/records/fields"
    );
    loaded = {
      t: messages.t,
      opSchemasOf: opSchema.opSchemasOf,
      recordModel: model.recordModel,
      wordsFor: records.wordsFor,
      fieldSpec: fields.fieldSpec,
      fieldLabel: fields.fieldLabel,
    };
  });
  if (loaded === undefined) {
    throw new Error("The record's modules did not load");
  }
  return loaded;
}

/** A well-formed value of an EIP-712 type, as the chain's read writes it. */
function valueOf(type: string): unknown {
  if (type.endsWith("[]")) {
    return [];
  }
  if (/^[A-Z]/.test(type)) {
    return {};
  }
  if (type === "address") {
    return `0x${"11".repeat(20)}`;
  }
  if (type === "bool") {
    return true;
  }
  if (type === "string") {
    return "words";
  }
  if (type === "bytes") {
    return "0x1234";
  }
  const bytes = /^bytes(\d+)$/.exec(type);
  if (bytes !== null) {
    return `0x${"22".repeat(Number(bytes[1]))}`;
  }
  return "2";
}

interface Body {
  readonly where: string;
  readonly name: string;
  readonly opVersion: number;
  readonly caseKey: string | null;
  readonly fields: readonly OpSchema.OpField[];
}

/** Each body of each row: its own, or each variant case's, with the case's key. */
function bodiesOf(schemas: ReturnType<typeof OpSchema.opSchemasOf>): Body[] {
  return schemas.flatMap((s): Body[] =>
    s.body === null
      ? s.cases.map((c) => ({
          where: `${s.name} v${s.opVersion} case ${c.key}`,
          name: s.name,
          opVersion: s.opVersion,
          caseKey: c.key,
          fields: c.body,
        }))
      : [
          {
            where: `${s.name} v${s.opVersion}`,
            name: s.name,
            opVersion: s.opVersion,
            caseKey: null,
            fields: s.body,
          },
        ]
  );
}

let consoleError: jest.SpyInstance;

beforeEach(() => {
  consoleError = jest.spyOn(console, "error").mockImplementation(() => {});
  reportUnregisteredMessageKey.mockReset();
});

afterEach(() => {
  consoleError.mockRestore();
  jest.dontMock("@/i18n/sourceMessages");
  jest.dontMock("@/i18n/localeDictionaries");
  jest.dontMock(MONITORING_MODULE);
  jest.resetModules();
});

/** Lets a report of a missing message, which loads its module first, land. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) {
    await new Promise((resolve) => setImmediate(resolve));
  }
};

/** A signed operation as opensAtProblems reads it (SIGNED_OPS). */
interface SignedFrom {
  readonly codec: { readonly name: string; readonly opVersion: number };
  readonly fromRule?: number;
}

/**
 * The rows of operations the chain opens after rule version 16
 * (`opensAt`), and what is wrong with each: listed at 16; opening at 16 or
 * before; copied from schema.rs at no commit (SCHEMA_REF); or the row of no
 * operation the page signs from that rule version (SIGNED_OPS `fromRule`),
 * unless it says why no screen signs it (`noScreen`). A row that says so
 * for an operation the page does sign is wrong too.
 */
function opensAtProblems(
  rows: typeof CHAIN_OPS,
  signed: Readonly<Record<string, SignedFrom>>
): string[] {
  return rows.flatMap((row) => {
    const { opensAt } = row;
    if (opensAt === undefined) {
      return [];
    }
    const at = `${row.name}@${row.opVersion}`;
    const rule = opensAt.ruleVersion;
    const signs = Object.values(signed).filter(
      (op) => op.codec.name === row.name && op.codec.opVersion === row.opVersion
    );
    const problems: string[] = [];
    if (row.listed) {
      problems.push(`${at}: listed at rule version 16, but opens at ${rule}`);
    }
    if (rule <= 16) {
      problems.push(`${at}: opens at ${rule}, not after 16`);
    }
    if (!SCHEMA_REF.test(opensAt.from)) {
      problems.push(`${at}: names no schema.rs commit`);
    }
    if (opensAt.noScreen === undefined) {
      if (!signs.some((op) => op.fromRule === rule)) {
        problems.push(`${at}: no operation the page signs opens at ${rule}`);
      }
    } else {
      if (opensAt.noScreen.trim() === "") {
        problems.push(`${at}: says no screen signs it, but not why`);
      }
      if (signs.length > 0) {
        problems.push(`${at}: says no screen signs it, but the page does`);
      }
    }
    return problems;
  });
}

describe("every row of an operation the chain opens after rule version 16", () => {
  const { SIGNED_OPS } = jest.requireActual<typeof SignedOps>(
    "@/lib/chain-transactions/signedOps"
  );
  const FROM = "crates/chain-tx/src/schema.rs at 0123456789abcdef";
  /** A made-up operation, not in any chain: its row, opening at 18. */
  const row = {
    opType: 0x7f01,
    opVersion: 1,
    name: "MADE_UP_OP",
    primaryType: "MadeUpOp",
    body: [],
    variant: null,
    listed: false,
    opensAt: { ruleVersion: 18, from: FROM },
  } as const;
  const signs: Record<string, SignedFrom> = {
    MADE_UP_OP: { codec: { name: "MADE_UP_OP", opVersion: 1 }, fromRule: 18 },
  };

  it("is unlisted, opens after 16 from a schema.rs commit, and is the row of an operation the page signs from then, or says why none does", () => {
    expect(opensAtProblems(CHAIN_OPS, SIGNED_OPS)).toEqual([]);
    expect(opensAtProblems([row], signs)).toEqual([]);
    const none = {
      ...row,
      opensAt: { ...row.opensAt, noScreen: "a client sends it" },
    };
    expect(opensAtProblems([none], {})).toEqual([]);
  });

  it("is refused for each of those mistakes", () => {
    type OpensAt = NonNullable<(typeof CHAIN_OPS)[number]["opensAt"]>;
    const at = (opensAt: Partial<OpensAt>) => ({
      ...row,
      opensAt: { ...row.opensAt, ...opensAt },
    });
    expect(opensAtProblems([{ ...row, listed: true }], signs)).toEqual([
      "MADE_UP_OP@1: listed at rule version 16, but opens at 18",
    ]);
    expect(opensAtProblems([at({ ruleVersion: 16 })], signs)).toEqual([
      "MADE_UP_OP@1: opens at 16, not after 16",
      "MADE_UP_OP@1: no operation the page signs opens at 16",
    ]);
    expect(
      opensAtProblems(
        [at({ from: "crates/chain-tx/src/schema.rs at main" })],
        signs
      )
    ).toEqual(["MADE_UP_OP@1: names no schema.rs commit"]);
    // An operation that opens later but forgot its fromRule.
    const forgot = {
      MADE_UP_OP: { codec: { name: "MADE_UP_OP", opVersion: 1 } },
    };
    expect(opensAtProblems([row], forgot)).toEqual([
      "MADE_UP_OP@1: no operation the page signs opens at 18",
    ]);
    expect(opensAtProblems([row], {})).toEqual([
      "MADE_UP_OP@1: no operation the page signs opens at 18",
    ]);
    expect(opensAtProblems([at({ noScreen: " " })], {})).toEqual([
      "MADE_UP_OP@1: says no screen signs it, but not why",
    ]);
    expect(
      opensAtProblems([at({ noScreen: "a client sends it" })], signs)
    ).toEqual(["MADE_UP_OP@1: says no screen signs it, but the page does"]);
  });
});

describe("every version of every operation the chain serves", () => {
  it("is in the test list, which keeps the rest marked as not served", () => {
    // A row of an operation the chain opens after rule version 16 is marked
    // so itself (`opensAt`).
    const listed = CHAIN_OPS.filter(
      (op) => !NOT_SERVED.has(op.name) && op.opensAt === undefined
    ).map((op) => `${op.name}@${op.opVersion}`);
    expect(new Set(listed).size).toBe(listed.length);
    expect([...listed].sort()).toEqual([...SERVED].sort());
    const servedNames = new Set(SERVED.map((pair) => pair.split("@")[0]));
    expect([...NOT_SERVED].filter((name) => servedNames.has(name))).toEqual([]);
    expect(
      [...NOT_SERVED].filter(
        (name) => !CHAIN_OPS.some((op) => op.name === name)
      )
    ).toEqual([]);
  });

  it("gives every field of every version a label with words, or hides it", async () => {
    const browser = loadAsBrowser();
    const schemas = browser.opSchemasOf(CHAIN_OPS);
    const unlabeled: string[] = [];
    for (const body of bodiesOf(schemas)) {
      const own = browser.wordsFor(body.name)?.fields;
      for (const field of body.fields) {
        const spec = browser.fieldSpec(field, own);
        if (
          spec.show !== "hidden" &&
          browser.t("en-US", browser.fieldLabel(field, spec)).trim() === ""
        ) {
          unlabeled.push(`${body.where}: ${field.name}`);
        }
      }
    }
    await settle();
    expect(unlabeled).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(reportUnregisteredMessageKey).not.toHaveBeenCalled();
  });

  it("shows no row with an empty label in any version's record", async () => {
    const browser = loadAsBrowser();
    const schemas = browser.opSchemasOf(CHAIN_OPS);
    const say = (part: RecordPart): string => {
      if (typeof part === "string") {
        return part;
      }
      if ("account" in part) {
        return part.account;
      }
      return browser.t(
        "en-US",
        part.words,
        Object.fromEntries(
          Object.entries(part.values ?? {}).map(([k, v]) => [k, say(v)])
        )
      );
    };
    const empty: string[] = [];
    let rows = 0;
    for (const body of bodiesOf(schemas)) {
      const [pairType, pairVersion] = (body.caseKey ?? "").split("/");
      const values = Object.fromEntries(
        body.fields.map((f) => {
          if (pairVersion !== undefined && f.name === "opType") {
            return [f.name, pairType];
          }
          if (pairVersion !== undefined && f.name === "opVersion") {
            return [f.name, pairVersion];
          }
          return [f.name, valueOf(f.type)];
        })
      );
      const record = browser.recordModel({
        source: {
          op: body.name,
          opType: null,
          opVersion: body.opVersion,
          body: values,
          signer: `0x${"c3".repeat(20)}`,
          principal: null,
          variantCase: body.caseKey,
        },
        state: "final",
        schemas,
        locale: "en-US",
        // With the currency known, an amount in another asset shows in
        // its units rather than being left out.
        currency: `0x${"cc".repeat(32)}`,
      });
      for (const detail of record.details) {
        rows += 1;
        const label = browser.t("en-US", detail.label).trim();
        const value =
          detail.value.kind === "id" ? detail.value.id : say(detail.value.part);
        if (label === "" || value.trim() === "") {
          empty.push(`${body.where}: ${detail.name}`);
        }
      }
    }
    await settle();
    // Counted with the currency known, as the page reads them: every
    // version's rows, less the small-number codes with no words of their
    // own and the amounts with no known asset, which no record shows.
    expect(rows).toBeGreaterThanOrEqual(287);
    expect(empty).toEqual([]);
    expect(consoleError).not.toHaveBeenCalled();
    expect(reportUnregisteredMessageKey).not.toHaveBeenCalled();
  });
});
