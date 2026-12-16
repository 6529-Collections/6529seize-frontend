/**
 * @jest-environment node
 */
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { opSchemasOf, type OpField } from "@/lib/chain-transactions/opSchema";
import { fieldLabel, fieldSpec } from "@/lib/chain-transactions/records/fields";
import {
  RECORD_WORDS,
  recordClashes,
  recordKey,
  refusalKey,
  SHARED_REFUSALS,
  wordsFor,
} from "@/lib/chain-transactions/records/index";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * Every operation the chain defines has a record with its own words: a
 * label, what it did and what was asked, each variant its type can say
 * in both forms, and a plain label for every field its record shows, in
 * each body version and variant case GET /v1/ops lists. A refusal with
 * words names one of the chain's own results.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const has = (key: string): boolean => Object.hasOwn(messages, key);
const SCHEMAS = opSchemasOf(CHAIN_OPS);

/** The chain's result names (chain-tx codes.rs) that records give words to. */
const CHAIN_RESULTS = new Set([
  "IDENTITY_HELD",
  "WALLET_LOCKED",
  "FEE_UNCOVERED",
  "INSUFFICIENT_BALANCE",
  "STALE_VERSION",
  "STALE_REFERENCE",
  "NOT_AUTHORIZED_FOR_OBJECT",
  "NOT_FOUND",
  "ALREADY_EXISTS",
  "PRINCIPAL_INACTIVE",
  "MERGED",
  "EXPIRED_AT_EXECUTION",
  "TARGET_INACTIVE",
  "ADDRESS_BOUND",
  "HANDLE_TAKEN",
  "HANDLE_RESERVED",
  "HANDLE_TOO_SHORT",
  "HANDLE_CLAIM_WAIT",
  "HANDLE_TDH_LOW",
  "REJOIN_WAIT",
  "IDENTITY_FULL",
  "LAST_WALLET",
  "NOT_IN_IDENTITY",
  "REMOVE_NOT_SELF",
  "POLICY_ON_MEMBER",
  "MERGE_OVER_CAP",
  "MERGE_RUNNING",
  "MERGE_NOT_ALL_SIGNED",
  "MERGE_TDH_LENT",
  "DELEGATION_ABSENT",
  "NOT_DELEGATOR",
  "NOT_MANAGER",
  "DELEGATION_TERM",
  "PRIMARY_NOT_BOUND",
  "SELF_RATING",
  "OVER_RATING_BUDGET",
  "CATEGORY_NOT_FOUND",
  "RATING_LIMIT",
  "REDUCTION_UNDER_WAY",
  "PTDH_CAP",
  "PTDH_GRANT_ABSENT",
  "PTDH_NOT_GRANTEE",
  "PTDH_OUT_OF_SCOPE",
  "PTDH_LAPSED",
  "PTDH_NOT_PARTY",
  "PTDH_END_DAY",
  "PTDH_SELF_GRANT",
  "PTDH_TOO_MANY",
  "PTDH_SCOPE_OVERLAP",
  "SESSION_KEY_LIMIT",
  "GRANT_LIMIT",
  "GRANT_NOT_LIVE",
  "SKIP_RANGE",
  "DECISION_NOT_OPEN",
  "RESULT_NOT_DUE",
  // A wallet's own rules and the keys an identity gives permissions to.
  "KEY_ALREADY_ENROLLED",
  "KEY_NOT_BOUND",
  "SIGNER_THRESHOLD",
  "LOCK_REFUSED",
  "RECOVERY_PENDING",
  "MEMBER_UNPROVEN",
  "LIMIT",
  "TOO_MANY_PROPOSALS",
  "PROPOSAL_CLOSED",
  "NOT_PROPOSAL_MODE",
  "CREATOR_NOT_ELIGIBLE",
  "PROPOSAL_APPROVAL_INVALID",
  "RULE_NOT_MET",
  "APPROVAL_FORM",
  "KEY_IN_USE",
  "ACTION_OUT_OF_BOUNDS",
  // 6529 AI's model list, providers, serving keys and paid channels.
  "LIMIT",
  "NO_CHANGE",
  "STATUS",
  "SERVING_KEY",
  "BAD_EXPIRY",
  "OFFER_NOT_MADE",
  "PAY_KEY_OF_PROVIDER",
  "CHANNEL_STATE",
  "VOUCHER_EARLY",
  "OVER_DEPOSIT",
  "BAD_VOUCHER_SIG",
  "FIELD_BOUND",
  "FIELD_RULE",
  // The asset operations: tokens, NFTs, collections and works. LIMIT and
  // NO_CHANGE are above.
  "ASSET_KIND",
  "SUPPLY_CAP",
  "TEST_ASSET",
  "COLLECTION_LOCKED",
  "WORK_NOT_OPEN",
  "WORK_RETIRED",
  "POWER_NOT_HELD",
  "COVENANT_BANNED",
  "CLASS_RULE",
  "DRAFT_EXPIRED",
  "INSUFFICIENT_HOLDING",
  "UNIT_STATE",
]);

/** Each op's bodies: its own, or each variant case's. */
const bodiesOf = (name: string): readonly (readonly OpField[])[] =>
  SCHEMAS.filter((s) => s.name === name).flatMap((s) =>
    s.body === null ? s.cases.map((c) => c.body) : [s.body]
  );

describe("the words of every transaction's record", () => {
  it("has words for every operation the chain defines, each in one file", () => {
    const missing = CHAIN_OPS.map((op) => op.name).filter(
      (name) => wordsFor(name) === null
    );
    expect(missing).toEqual([]);
    expect(recordClashes()).toEqual([]);
  });

  it("gives each a label, what it did and what was asked", () => {
    const missing = Object.keys(RECORD_WORDS).flatMap((op) =>
      ["label", "did", "ask"]
        .map((part) => recordKey(op, part))
        .filter((key) => !has(key))
    );
    expect(missing).toEqual([]);
  });

  it("gives every variant a type can say its words in both forms", () => {
    const missing = Object.entries(RECORD_WORDS).flatMap(([op, w]) =>
      (w.variants ?? []).flatMap((v) =>
        [`did.${v}`, `ask.${v}`]
          .map((part) => recordKey(op, part))
          .filter((key) => !has(key))
      )
    );
    expect(missing).toEqual([]);
  });

  it("labels every field a record shows, in every body and variant case", () => {
    const missing = new Set<string>();
    for (const op of CHAIN_OPS) {
      const own = wordsFor(op.name)?.fields;
      for (const body of bodiesOf(op.name)) {
        for (const field of body) {
          const spec = fieldSpec(field, own);
          // A field shows through its show, or through words of its own.
          const shown = spec.show !== "hidden" || spec.format !== undefined;
          if (shown && !has(fieldLabel(field, spec))) {
            missing.add(`${op.name}.${field.name}`);
          }
        }
      }
    }
    expect([...missing]).toEqual([]);
  });

  it("shows no small whole number as a bare figure unless it is a count", () => {
    const COUNTS = new Set([
      "decimals",
      "maxChoices",
      "optionCount",
      "maxEntries",
      "maxCredits",
      "delayDays",
      "classCount",
    ]);
    const bare = new Set<string>();
    for (const op of CHAIN_OPS) {
      const own = wordsFor(op.name)?.fields;
      for (const body of bodiesOf(op.name)) {
        for (const field of body) {
          const spec = fieldSpec(field, own);
          if (
            /^uint(8|16)$/.test(field.type) &&
            (spec.show === "number" || spec.show === "enum") &&
            spec.words === undefined &&
            spec.format === undefined &&
            !COUNTS.has(field.name)
          ) {
            bare.add(`${op.name}.${field.name}`);
          }
        }
      }
    }
    expect([...bare]).toEqual([]);
  });

  it("says $fake6529 for an amount only where its type or its asset says so", () => {
    const assumed = new Set<string>();
    for (const op of CHAIN_OPS) {
      const own = wordsFor(op.name)?.fields;
      for (const body of bodiesOf(op.name)) {
        for (const field of body) {
          if (
            field.type === "uint128" &&
            fieldSpec(field, own).show === "amount" &&
            own?.[field.name] === undefined
          ) {
            assumed.add(`${op.name}.${field.name}`);
          }
        }
      }
    }
    expect([...assumed]).toEqual([]);
  });

  it("gives each enum value it names words", () => {
    const missing = Object.values(RECORD_WORDS).flatMap((w) =>
      Object.values(w.fields ?? {}).flatMap((spec) =>
        Object.values(spec.words ?? {}).filter((key) => !has(key))
      )
    );
    expect(missing).toEqual([]);
  });

  it("names only the chain's own results among its refusals, each with words", () => {
    const own = Object.entries(RECORD_WORDS).flatMap(([op, w]) =>
      (w.refused ?? []).map((name) => [op, name] as const)
    );
    expect(
      [...SHARED_REFUSALS, ...own.map(([, name]) => name)].filter(
        (name) => !CHAIN_RESULTS.has(name)
      )
    ).toEqual([]);
    expect(
      SHARED_REFUSALS.filter((n) => !has(`transactions.records.refused.${n}`))
    ).toEqual([]);
    expect(
      own.filter(([op, name]) => !has(recordKey(op, `refused.${name}`)))
    ).toEqual([]);
  });

  it("marks only the chain's own messages as sent by validators", () => {
    const by = Object.entries(RECORD_WORDS)
      .filter(([, w]) => w.byValidators === true)
      .map(([op]) => op)
      .sort();
    // Any wallet may send the two Ethereum records; validators' software
    // usually does.
    expect(
      Object.entries(RECORD_WORDS)
        .filter(([, w]) => w.usuallyValidators === true)
        .map(([op]) => op)
        .sort()
    ).toEqual(["EXTERNAL_CHECKPOINT_SUBMIT", "EXTERNAL_INPUT_SUBMIT"]);
    expect(by).toEqual([
      "MISBEHAVIOR_SUBMIT",
      "PROTOCOL_UPGRADE_CANCEL",
      "PROTOCOL_UPGRADE_SCHEDULE",
      "VALIDATOR_CONFIGURE",
      "VALIDATOR_ENROLL",
      "VALIDATOR_EXIT",
    ]);
  });

  it("claims no fee in a refusal's words", () => {
    // A held identity or a locked wallet is refused before any block, so
    // no fee is paid; the state line says the fee where one was.
    for (const name of ["IDENTITY_HELD", "WALLET_LOCKED"]) {
      expect(messages[`transactions.records.refused.${name}`]).not.toMatch(
        /fee/i
      );
    }
    const paid = Object.entries(messages).filter(
      ([key, words]) =>
        key.startsWith("transactions.records.") &&
        key.includes(".refused.") &&
        /fee (was|is) paid/i.test(words)
    );
    expect(paid).toEqual([]);
  });

  it("finds a refusal's words by its name, or by its code where the read gives no name", () => {
    expect(
      refusalKey("HANDLE_CLAIM", { code: "0x1101", name: "STALE_REFERENCE" })
    ).toBe("transactions.records.HANDLE_CLAIM.refused.STALE_REFERENCE");
    expect(
      refusalKey("RATING_SET", { code: "0x2701", name: "SELF_RATING" })
    ).toBe("transactions.records.refused.SELF_RATING");
    expect(refusalKey("RATING_SET", { code: 0x2109, name: "" })).toBe(
      "transactions.records.refused.IDENTITY_HELD"
    );
    expect(
      refusalKey("RATING_SET", { code: "0x0109", name: "FIELD_BOUND" })
    ).toBeNull();
    expect(refusalKey(null, null)).toBeNull();
  });

  it("gives signers short of the rules, or a wallet that can't sign, one set of words", () => {
    const signing = [
      ["SIGNER_THRESHOLD", "0x0212"],
      ["KEY_NOT_BOUND", "0x0205"],
    ] as const;
    for (const op of [...Object.keys(RECORD_WORDS), null]) {
      for (const [name, code] of signing) {
        const key = `transactions.records.refused.${name}`;
        expect(refusalKey(op, { code, name })).toBe(key);
        expect(refusalKey(op, { code, name: "" })).toBe(key);
      }
    }
    expect(
      Object.entries(RECORD_WORDS).filter(([, w]) =>
        signing.some(([name]) => w.refused?.includes(name) === true)
      )
    ).toEqual([]);
  });

  it("says why a count of a result was refused in its own words", () => {
    expect(
      refusalKey("SETTLEMENT_REQUEST", {
        code: "0x261b",
        name: "RESULT_NOT_DUE",
      })
    ).toBe("transactions.records.SETTLEMENT_REQUEST.refused.RESULT_NOT_DUE");
    expect(
      refusalKey("SETTLEMENT_REQUEST", {
        code: "0x2606",
        name: "DECISION_NOT_OPEN",
      })
    ).toBe("transactions.records.SETTLEMENT_REQUEST.refused.DECISION_NOT_OPEN");
    // Another type's refusal by the same name has no words of its own.
    expect(
      refusalKey("VOTE_SET", { code: "0x2606", name: "DECISION_NOT_OPEN" })
    ).toBeNull();
  });

  it("words a count of a result as its screens do", () => {
    expect(messages["transactions.records.SETTLEMENT_REQUEST.label"]).toBe(
      "Result count"
    );
    expect(messages["transactions.records.SETTLEMENT_REQUEST.did"]).toBe(
      "counted a decision's result"
    );
    expect(messages["transactions.records.SETTLEMENT_REQUEST.ask"]).toBe(
      "count a decision's result"
    );
  });

  it("uses no spec terms or xTDH in any record's words", () => {
    const record = Object.entries(messages).filter(
      ([key]) =>
        key.startsWith("transactions.records.") ||
        key.startsWith("transactions.fields.")
    );
    expect(record.length).toBeGreaterThan(500);
    const banned =
      /\b(xTDH|seat|seats|principal|roster|attest\w*|CID|profile|opType|nonce)\b/i;
    expect(record.filter(([, text]) => banned.test(text))).toEqual([]);
  });
});
