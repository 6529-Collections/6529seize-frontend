/**
 * @jest-environment node
 */
// Made-up identities, wallets, handles and figures: test data only.
import type { Hex } from "viem";

import { t } from "@/i18n/messages";
import { opSchemasOf } from "@/lib/chain-transactions/opSchema";
import {
  mergeSources,
  readSource,
  recordModel,
  rowLacksBody,
  type RecordModel,
  type RecordSource,
} from "@/lib/chain-transactions/recordModel";
import type { RecordPart } from "@/lib/chain-transactions/records/types";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * A transaction's record in words: one sentence of what it did, by whom,
 * and each value it was signed with under a plain name, from the body as
 * GET /v1/ops names its fields. The identity group's types each say what
 * their body says; a type with words but an unreadable body keeps its
 * plain sentence; one no group describes says so.
 */

const SCHEMAS = opSchemasOf(CHAIN_OPS);
const ALICE: Hex = `0x${"a1".repeat(32)}`;
const BOB: Hex = `0x${"b2".repeat(32)}`;
const WALLET: Hex = `0x${"c3".repeat(20)}`;
const OTHER_WALLET: Hex = `0x${"d4".repeat(20)}`;
const ZERO: Hex = `0x${"00".repeat(32)}`;
const CURRENCY: Hex = `0x${"cc".repeat(32)}`;
const TOKEN: Hex = `0x${"7e".repeat(32)}`;
const addressWord = (a: Hex): Hex => `0x${"00".repeat(12)}${a.slice(2)}`;

/** Accounts as "<0x…>", phrases in en-US words. */
function text(part: RecordPart): string {
  if (typeof part === "string") {
    return part;
  }
  if ("account" in part) {
    return `<${part.account}>`;
  }
  return t(
    "en-US",
    part.words,
    Object.fromEntries(
      Object.entries(part.values ?? {}).map(([k, v]) => [k, text(v)])
    )
  );
}

const source = (
  op: string,
  body: Record<string, unknown> | null,
  over: Partial<RecordSource> = {}
): RecordSource => ({
  op,
  opType: null,
  opVersion: 1,
  body,
  signer: WALLET,
  principal: ALICE,
  ...over,
});

const model = (
  src: RecordSource,
  state: string | null = "final",
  result: { code?: unknown; name?: unknown; words?: unknown } | null = null
): RecordModel =>
  recordModel({
    source: src,
    state,
    result,
    schemas: SCHEMAS,
    locale: "en-US",
    currency: CURRENCY,
  });

const said = (m: RecordModel): string =>
  text({ words: m.what.key, values: m.what.values });

const sentence = (op: string, body: Record<string, unknown>): string =>
  said(model(source(op, body)));

const details = (m: RecordModel): Record<string, string> =>
  Object.fromEntries(
    m.details.map((d) => [
      t("en-US", d.label),
      d.value.kind === "id" ? d.value.id : text(d.value.part),
    ])
  );

const DELEGATION = {
  collection: "0x33fd426905f149f8376e227d0c9d3340aad17af1",
  delegate: OTHER_WALLET,
  useCase: 2,
  allTokens: 1,
  tokenId: ZERO,
  expiry: "1798761600",
};

describe("the identity group's sentences", () => {
  it.each([
    [
      "IDENTITY_CREATE",
      { legacyId: "0x", handle: "brightmoss", profileDocCid: "0x" },
      "created an identity with the handle @brightmoss",
    ],
    [
      "PROFILE_REPLACE",
      { expectedVersion: 3, docCid: "0x01551220ab" },
      "changed the identity's details",
    ],
    [
      "PROFILE_REPLACE",
      { expectedVersion: 3, docCid: "0x" },
      "cleared the identity's details",
    ],
    [
      "HANDLE_CLAIM",
      { handle: "brightmoss", expectedCurrent: "" },
      "claimed the handle @brightmoss",
    ],
    [
      "HANDLE_CLAIM",
      { handle: "brightmoss2", expectedCurrent: "brightmoss" },
      "changed its handle from @brightmoss to @brightmoss2",
    ],
    [
      "HANDLE_RELEASE",
      { expectedCurrent: "brightmoss" },
      "released its handle, @brightmoss",
    ],
    [
      "PROFILE_STATEMENT_SET",
      { slot: 1, expectedVersion: 0, type: 0x0101, contentHash: ZERO },
      "set its X account",
    ],
    [
      "PROFILE_STATEMENT_SET",
      { slot: 1, expectedVersion: 0, type: 0x7777, contentHash: ZERO },
      "set a detail on the identity",
    ],
    [
      "PROFILE_STATEMENT_REMOVE",
      { slot: 1, expectedVersion: 2 },
      "removed a detail from the identity",
    ],
    [
      "RATING_SET",
      {
        matter: 1,
        targetKind: 1,
        target: BOB,
        category: ZERO,
        categoryName: "Art",
        value: "500",
        priorVersion: "0",
      },
      `rated <${BOB}> 500 REP for Art`,
    ],
    [
      "RATING_SET",
      {
        matter: 2,
        targetKind: 1,
        target: BOB,
        category: ZERO,
        categoryName: "",
        value: "-20",
        priorVersion: "4",
      },
      `rated <${BOB}> -20 NIC`,
    ],
    [
      "RATING_SET",
      {
        matter: 2,
        targetKind: 1,
        target: BOB,
        category: ZERO,
        categoryName: "",
        value: "0",
        priorVersion: "4",
      },
      `took back the NIC it gave <${BOB}>`,
    ],
    [
      "RATING_SET",
      {
        matter: 1,
        targetKind: 2,
        target: BOB,
        category: ZERO,
        categoryName: "",
        value: "1200",
        priorVersion: "0",
      },
      "rated a wave 1,200 REP",
    ],
    [
      "IDENTITY_JOIN",
      { wallet: OTHER_WALLET },
      `added the wallet <${OTHER_WALLET}>`,
    ],
    [
      "IDENTITY_REMOVE",
      { wallet: OTHER_WALLET },
      `removed the wallet <${OTHER_WALLET}>`,
    ],
    ["IDENTITY_EXIT", { from: BOB }, `left <${BOB}>`],
    [
      "IDENTITY_MERGE",
      { from: BOB, keepHandle: 0, maxUnits: 64 },
      `started taking in <${BOB}>`,
    ],
    [
      "IDENTITY_MERGE_STEP",
      { into: ALICE, maxUnits: 64 },
      `helped finish the merge into <${ALICE}>`,
    ],
    [
      "DELEGATION_SET",
      DELEGATION,
      `gave <${OTHER_WALLET}> a delegation until Jan 1, 2027, 12:00 AM UTC`,
    ],
    [
      "DELEGATION_SET",
      { ...DELEGATION, useCase: 998, expiry: "64060588800" },
      `made <${OTHER_WALLET}> a delegation manager with no end date`,
    ],
    [
      "DELEGATION_REVOKE",
      { scope: 1, holder: ALICE, ...DELEGATION },
      `ended the delegation to <${OTHER_WALLET}>`,
    ],
    [
      "DELEGATION_MANAGER_SET",
      { scope: 2, holder: addressWord(WALLET), ...DELEGATION },
      `added a delegation for <${WALLET}>, as its delegation manager`,
    ],
    [
      "DELEGATION_MANAGER_REVOKE",
      { scope: 2, holder: addressWord(WALLET), ...DELEGATION },
      `ended a delegation of <${WALLET}>, as its delegation manager`,
    ],
    [
      "DELEGATION_RENOUNCE",
      { scope: 1, holder: BOB, ...DELEGATION },
      `refused a delegation from <${BOB}>`,
    ],
    [
      "PTDH_GRANT",
      {
        scope: {
          flags: 2,
          categories: [],
          repWaves: [],
          waves: [],
          decisions: [],
        },
        endDay: 20_817,
        grantees: [{ kind: 1, id: BOB }],
        amounts: ["5000"],
      },
      `granted 5,000 proxy TDH to <${BOB}> for NIC, until Wed, Dec 30, 2026`,
    ],
    [
      "PTDH_GRANT",
      {
        scope: {
          flags: 8,
          categories: [ZERO, ZERO],
          repWaves: [],
          waves: [ZERO],
          decisions: [],
        },
        endDay: 0,
        grantees: [
          { kind: 1, id: BOB },
          { kind: 2, id: addressWord(WALLET) },
        ],
        amounts: ["300"],
      },
      "granted 300 proxy TDH each to 2 recipients for votes in every wave decision, votes in one wave's decisions, and REP in 2 categories, with no end date",
    ],
    [
      "PTDH_GRANT",
      {
        scope: {
          flags: 1,
          categories: [],
          repWaves: [],
          waves: [],
          decisions: [],
        },
        endDay: 0,
        grantees: [
          { kind: 1, id: BOB },
          { kind: 1, id: ALICE },
        ],
        amounts: ["100", "250"],
      },
      "granted 350 proxy TDH in all to 2 recipients for all its ratings and votes, with no end date",
    ],
    [
      "PTDH_REVOKE",
      { grantIds: [ZERO, BOB, ALICE] },
      "ended 3 grants of proxy TDH",
    ],
    ["PTDH_REVOKE", { grantIds: [BOB] }, "ended proxy TDH"],
    [
      "PTDH_END_SET",
      { grantId: BOB, endDay: 20_817 },
      "set proxy TDH to end on Wed, Dec 30, 2026",
    ],
    [
      "PTDH_RATE",
      {
        matter: 1,
        targetKind: 1,
        target: BOB,
        category: ZERO,
        categoryName: "Memes",
        value: "40",
        priorVersion: "0",
        grantId: ALICE,
      },
      `rated <${BOB}> 40 REP for Memes with proxy TDH`,
    ],
    [
      "CAPABILITY_GRANT",
      {
        granteeKind: 1,
        grantee: addressWord(OTHER_WALLET),
        granteeKeyType: 2,
        granteePublicKey: "0x",
        ops: [0x0102, 0x0701],
        flags: 0,
        scopes: [],
        budgets: [],
        notBefore: "0",
        expiresAt: "1798761600000",
        acceptMode: 1,
      },
      "let an app or device sign 2 kinds of transaction for it, until Jan 1, 2027, 12:00 AM UTC",
    ],
    [
      "CAPABILITY_GRANT",
      {
        granteeKind: 2,
        grantee: BOB,
        granteeKeyType: 0,
        granteePublicKey: "0x",
        ops: [0x0701],
        flags: 0,
        scopes: [],
        budgets: [],
        notBefore: "0",
        expiresAt: "1798761600000",
        acceptMode: 2,
      },
      `let <${BOB}> sign one kind of transaction for it, until Jan 1, 2027, 12:00 AM UTC`,
    ],
    [
      "PTDH_END_SET",
      { grantId: BOB, endDay: 0 },
      "removed proxy TDH's end date",
    ],
    [
      "BALANCE_TRANSFER",
      {
        assetId: CURRENCY,
        amount: "25000000000000000000",
        recipientKind: 2,
        recipient: addressWord(OTHER_WALLET),
        memo: ZERO,
      },
      `sent 25.00 $fake6529 to <${OTHER_WALLET}>`,
    ],
    [
      "CAPABILITY_REVOKE",
      { grantId: BOB, expectedVersion: 1, p2pSeqCutoff: "0" },
      "took back a permission it gave",
    ],
    [
      "NONCE_SKIP",
      { keyId: addressWord(WALLET), lane: 0, newNext: "9" },
      "cancelled transactions that were waiting for a block",
    ],
  ] as const)("%s: %s", (op, body, words) => {
    expect(sentence(op, body as Record<string, unknown>)).toBe(words);
  });

  it("gives a permission the chain refuses its plain sentence", () => {
    const grant = {
      granteeKind: 1,
      grantee: addressWord(OTHER_WALLET),
      granteeKeyType: 2,
      granteePublicKey: "0x",
      ops: [0x0701],
      flags: 0,
      scopes: [],
      budgets: [],
      notBefore: "0",
      expiresAt: "1798761600000",
      acceptMode: 1,
    };
    // The chain takes a grant only with a kind of transaction and an end.
    for (const body of [
      { ...grant, ops: [] },
      { ...grant, expiresAt: "0" },
    ]) {
      const m = model(source("CAPABILITY_GRANT", body));
      expect(said(m)).toBe("gave a permission to act for it");
      expect(Object.values(details(m))).not.toContain("No end date");
    }
  });

  it("says a token's transfer plainly, never as $fake6529", () => {
    const body = {
      assetId: TOKEN,
      amount: "1250",
      recipientKind: 2,
      recipient: addressWord(OTHER_WALLET),
      memo: ZERO,
    };
    const m = model(source("BALANCE_TRANSFER", body));
    expect(said(m)).toBe("made a transfer");
    expect(details(m)).toEqual({
      Token: TOKEN,
      Amount: "1,250 units",
      To: `<${OTHER_WALLET}>`,
    });
    expect(JSON.stringify(details(m))).not.toContain("$fake6529");
    // Without the currency read it can't tell, so it names no amount.
    const unread = recordModel({
      source: source("BALANCE_TRANSFER", { ...body, assetId: CURRENCY }),
      state: "final",
      schemas: SCHEMAS,
      locale: "en-US",
    });
    expect(said(unread)).toBe("made a transfer");
    expect(JSON.stringify(details(unread))).not.toContain("$fake6529");
  });

  it("keeps the plain sentence where the body can't be read", () => {
    expect(sentence("HANDLE_CLAIM", { handle: 7 })).toBe("claimed a handle");
    expect(sentence("RATING_SET", { matter: 9, value: "5" })).toBe(
      "gave a rating"
    );
    expect(
      sentence("PTDH_GRANT", {
        grantees: [{ kind: 1, id: BOB }],
        amounts: ["1", "2"],
      })
    ).toBe("granted proxy TDH");
  });
});

describe("the record's state and who did it", () => {
  const body = { handle: "brightmoss", expectedCurrent: "" };

  it("says done once in a block, asked before, and tried when refused", () => {
    expect(model(source("HANDLE_CLAIM", body), "in_block").outcome).toBe(
      "done"
    );
    expect(model(source("HANDLE_CLAIM", body), "waiting").outcome).toBe(
      "asked"
    );
    expect(said(model(source("HANDLE_CLAIM", body), "expired"))).toBe(
      "claim the handle @brightmoss"
    );
    const failed = model(source("HANDLE_CLAIM", body), "failed", {
      code: "0x2103",
      name: "HANDLE_TAKEN",
    });
    expect(failed.outcome).toBe("tried");
    expect(failed.refusal).toBe("transactions.records.refused.HANDLE_TAKEN");
  });

  it("names the identity it acted for, else the wallet that signed", () => {
    expect(model(source("HANDLE_CLAIM", body)).who).toEqual({ account: ALICE });
    expect(
      model(source("HANDLE_CLAIM", body, { principal: null })).who
    ).toEqual({ account: WALLET });
    expect(
      model(source("HANDLE_CLAIM", null, { principal: null, signer: null })).who
    ).toBeNull();
  });

  it("finds the type by its code where only that is known", () => {
    const m = model(source("", null, { op: null, opType: 0x0103 }));
    expect(m.op).toBe("HANDLE_CLAIM");
    expect(t("en-US", m.label)).toBe("Handle");
    expect(said(m)).toBe("claimed a handle");
  });

  it("says plainly a type no group describes", () => {
    const m = model(source("", null, { op: null, opType: 0x2a01 }));
    expect(m.op).toBeNull();
    expect(t("en-US", m.label)).toBe("Transaction");
    expect(said(m)).toBe(
      "made a transaction of a kind this page doesn't describe yet"
    );
  });

  it("marks the records only validators send, and those they usually send", () => {
    expect(model(source("VALIDATOR_ENROLL", null)).byValidators).toBe(true);
    const external = model(source("EXTERNAL_INPUT_SUBMIT", null));
    expect(external.byValidators).toBe(false);
    expect(external.usuallyValidators).toBe(true);
    // Any wallet may send it, so the one that signed is who did it.
    expect(
      model(source("EXTERNAL_INPUT_SUBMIT", null, { principal: null })).who
    ).toEqual({ account: WALLET });
    expect(model(source("HANDLE_CLAIM", null)).byValidators).toBe(false);
  });
});

describe("the record's details", () => {
  it("lists a delegation's values under plain names, in the schema's order", () => {
    const m = model(source("DELEGATION_SET", DELEGATION));
    expect(details(m)).toEqual({
      Collection: "The Memes",
      Delegate: `<${OTHER_WALLET}>`,
      Use: "Minting / Allowlist",
      "All tokens": "Yes",
      Ends: "Jan 1, 2027, 12:00 AM UTC",
    });
    expect(m.details.map((d) => d.name)).toEqual([
      "collection",
      "delegate",
      "useCase",
      "allTokens",
      "expiry",
    ]);
  });

  it("shows a token only for one token, and no end for the contract's never", () => {
    const m = model(
      source("DELEGATION_SET", {
        ...DELEGATION,
        allTokens: 0,
        tokenId: `0x${"00".repeat(31)}2a`,
        expiry: "64060588800",
      })
    );
    expect(details(m)).toMatchObject({ Token: "42", Ends: "No end date" });
  });

  it("hides versions and hashes, and words a rating's values", () => {
    const m = model(
      source("RATING_SET", {
        matter: 1,
        targetKind: 1,
        target: BOB,
        category: BOB,
        categoryName: "Art",
        value: "-15",
        priorVersion: "3",
      })
    );
    expect(details(m)).toEqual({
      "Rating of": "REP",
      Rated: `<${BOB}>`,
      "REP category": "Art",
      Rating: "-15",
    });
  });

  it("says what a proxy grant covers and how many it goes to", () => {
    const m = model(
      source("PTDH_GRANT", {
        scope: {
          flags: 6,
          categories: [],
          repWaves: [],
          waves: [],
          decisions: [],
        },
        endDay: 20_817,
        grantees: [{ kind: 1, id: BOB }],
        amounts: ["5000"],
      })
    );
    expect(details(m)).toEqual({
      Covers: "REP in any category and NIC",
      "Ends on": "Wed, Dec 30, 2026",
      "Given to": `<${BOB}>`,
    });
    const two = model(
      source("PTDH_GRANT", {
        scope: {
          flags: 2,
          categories: [],
          repWaves: [],
          waves: [],
          decisions: [],
        },
        endDay: 20_817,
        grantees: [
          { kind: 1, id: BOB },
          { kind: 2, id: addressWord(OTHER_WALLET) },
        ],
        amounts: ["5000", "100"],
      })
    );
    expect(details(two)).toMatchObject({ "Given to": "2 recipients" });
  });

  it("names a permission's kinds of transaction by their labels", () => {
    const m = model(
      source("CAPABILITY_GRANT", {
        granteeKind: 1,
        grantee: addressWord(OTHER_WALLET),
        granteeKeyType: 2,
        granteePublicKey: "0x",
        ops: [0x0102, 0x0701],
        flags: 0,
        scopes: [],
        budgets: [
          { kind: 1, assetId: ZERO, limit: (1n << 59n).toString() },
          { kind: 2, assetId: ZERO, limit: "300" },
          { kind: 4, assetId: CURRENCY, limit: "500000000000000000" },
        ],
        notBefore: "0",
        expiresAt: "1798761600000",
        acceptMode: 1,
      })
    );
    expect(details(m)).toEqual({
      "Given to": "An app or device",
      "Kinds of transaction": "Identity details and Rating",
      "Spending limits": "Up to 300 NIC and 0.50 $fake6529 in fees",
      Ends: "Jan 1, 2027, 12:00 AM UTC",
    });
  });

  it("says once whom a permission was given to", () => {
    const m = model(
      source("CAPABILITY_GRANT", {
        granteeKind: 2,
        grantee: BOB,
        granteeKeyType: 0,
        granteePublicKey: "0x",
        ops: [0x0701],
        flags: 0,
        scopes: [],
        budgets: [],
        notBefore: "0",
        expiresAt: "1798761600000",
        acceptMode: 2,
      })
    );
    expect(details(m)).toEqual({
      "Given to": `<${BOB}>`,
      "Kinds of transaction": "Rating",
      Ends: "Jan 1, 2027, 12:00 AM UTC",
    });
    expect(m.details.map((d) => d.name)).toEqual([
      "grantee",
      "ops",
      "expiresAt",
    ]);
  });
});

describe("the values of other groups' records", () => {
  it("shows no bare code for a small number without words", () => {
    const m = model(source("WALLET_LOCK", { action: 1 }, { principal: null }));
    expect(m.details).toEqual([]);
  });

  it("shows a held payment's amounts in its asset, under its own labels", () => {
    const body = {
      template: 1,
      assetId: CURRENCY,
      target: "12500000000000000000",
      initialAmount: "2000000000000000000",
      controllerKind: 1,
      controller: BOB,
      decisionId: ZERO,
      resultTime: "0",
      deadline: "1798761600000",
      refundTo: OTHER_WALLET,
      payouts: [],
    };
    const m = model(source("ESCROW_CREATE", body));
    expect(details(m)).toMatchObject({
      "Target amount": "12.50 $fake6529",
      "Starting amount": "2.00 $fake6529",
    });
    expect(Object.keys(details(m))).not.toContain("Token");
    expect(Object.keys(details(m))).not.toContain("Rated");
    expect(Object.keys(details(m))).not.toContain("Kind of held payment");
    const token = model(source("ESCROW_CREATE", { ...body, assetId: TOKEN }));
    expect(details(token)).toMatchObject({
      Token: TOKEN,
      "Target amount": "12,500,000,000,000,000,000 units",
    });
    expect(JSON.stringify(details(token))).not.toContain("$fake6529");
  });

  it("prices an order in the asset it is paid in, and hides an unpriced limit", () => {
    const order = model(
      source("ORDER_CREATE", {
        side: 1,
        workId: BOB,
        classIndex: 0,
        serial: "3",
        quantity: "1",
        unitPrice: "40000000000000000000",
        endUnitPrice: "40000000000000000000",
        payAsset: TOKEN,
        startMs: "0",
        expiresMs: "1798761600000",
        taker: ZERO,
        makerFee: {},
        bind: ZERO,
        minKeep: "0",
      })
    );
    expect(details(order)).toMatchObject({
      "Price each": "40,000,000,000,000,000,000 units",
      "Paid in": TOKEN,
    });
    expect(JSON.stringify(details(order))).not.toContain("$fake6529");
    expect(Object.keys(details(order))).not.toContain("Side");
    const fill = model(source("ORDER_FILL", { limit: "5000000000000000000" }));
    expect(Object.keys(details(fill))).not.toContain("Price limit");
  });

  it("names a skipped key as a wallet only for an address", () => {
    const wallet = model(
      source("NONCE_SKIP", {
        keyId: addressWord(WALLET),
        lane: 0,
        newNext: "9",
      })
    );
    expect(details(wallet)).toEqual({ "Cancelled for": `<${WALLET}>` });
    const key = model(
      source("NONCE_SKIP", {
        keyId: `0x${"5e".repeat(32)}`,
        lane: 0,
        newNext: "9",
      })
    );
    expect(details(key)).toEqual({ "Cancelled for": "A key, 0x5e5e5e…5e5e5e" });
    expect(JSON.stringify(key.details)).not.toContain('"account"');
  });
});

describe("a shared wallet member's answer to a proposal", () => {
  const PROPOSAL: Hex = `0x${"9a".repeat(32)}`;
  const answer = (act: number, opType: number) => ({
    proposalId: PROPOSAL,
    account: ALICE,
    opType,
    opVersion: 1,
    action: {},
    expiresAt: "1798761600000",
    act,
  });
  const KINDS: ReadonlyArray<readonly [number, string]> = [
    [0x0901, "a proposed payment"],
    [0x0105, "proposed new signing rules"],
    [0x0106, "a proposed recovery"],
    [0x010b, "a proposal to cancel a waiting change or proposal"],
  ];
  const ACTS: ReadonlyArray<readonly [number, string]> = [
    [1, "approved "],
    [2, "took back its approval of "],
    [3, "cancelled "],
  ];
  const CASES = ACTS.flatMap(([act, did]) =>
    KINDS.map(([opType, what]) => [act, opType, `${did}${what}`] as const)
  );

  it.each(CASES)("act %i on opType %i: %s", (act, opType, expected) => {
    expect(sentence("PROPOSAL_APPROVE", answer(act, opType))).toBe(expected);
  });

  it("says a proposed payment was approved only where one was", () => {
    const answers = [0, 1, 2, 3, 4].flatMap((act) =>
      [0x0901, 0x0105, 0x0106, 0x010b, 0x0701].map((opType) => ({
        act,
        opType,
        said: sentence("PROPOSAL_APPROVE", answer(act, opType)),
      }))
    );
    expect(
      answers
        .filter((a) => a.said.includes("approved a proposed payment"))
        .map((a) => [a.act, a.opType])
    ).toEqual([[1, 0x0901]]);
  });

  it("says what the member did to a proposal of a kind it doesn't know", () => {
    expect(sentence("PROPOSAL_APPROVE", answer(1, 0x0701))).toBe(
      "approved a proposal"
    );
    expect(sentence("PROPOSAL_APPROVE", answer(2, 0x0701))).toBe(
      "took back its approval of a proposal"
    );
    expect(sentence("PROPOSAL_APPROVE", answer(3, 0x0701))).toBe(
      "cancelled a proposal"
    );
  });

  it("keeps an approval of the first version plain, and an unknown act neutral", () => {
    expect(
      sentence("PROPOSAL_APPROVE", { proposalId: PROPOSAL, approvals: [] })
    ).toBe("approved a proposal");
    expect(sentence("PROPOSAL_APPROVE", answer(4, 0x0901))).toBe(
      "answered a proposal"
    );
    expect(said(model(source("PROPOSAL_APPROVE", null)))).toBe(
      "answered a proposal"
    );
  });
});

describe("where a record's values come from", () => {
  it("reads the type, signer, identity and body from the read's row", () => {
    expect(
      readSource({
        status: "final",
        opType: "0x0103",
        row: {
          name: "HANDLE_CLAIM",
          opVersion: 1,
          op: { handle: "brightmoss", expectedCurrent: "" },
          signer: {
            keyType: 1,
            keyId: addressWord(WALLET),
            address: WALLET.toUpperCase().replace("0X", "0x"),
          },
          principal: ALICE,
        },
      })
    ).toEqual({
      op: "HANDLE_CLAIM",
      opType: 0x0103,
      opVersion: 1,
      body: { handle: "brightmoss", expectedCurrent: "" },
      signer: WALLET,
      principal: ALICE,
      variantCase: null,
    });
  });

  it("knows a row given without what was signed", () => {
    expect(
      rowLacksBody({ status: "final", row: { name: "X", op: null } })
    ).toBe(true);
    expect(rowLacksBody({ status: "final", row: { op: {} } })).toBe(false);
    expect(rowLacksBody({ status: "final" })).toBe(false);
    expect(rowLacksBody({ status: "final", row: null })).toBe(false);
  });

  it("reads the type as a number or a 0x string, from the read or its row", () => {
    const opType = (tx: Record<string, unknown>) => readSource(tx)?.opType;
    expect(opType({ status: "final", opType: 0x0701 })).toBe(0x0701);
    expect(opType({ status: "final", opType: "0x0701" })).toBe(0x0701);
    expect(
      opType({ status: "final", row: { opType: 257, name: "IDENTITY_CREATE" } })
    ).toBe(257);
    expect(opType({ status: "final" })).toBeNull();
  });

  it("reads a variant body's case from the row, in either form", () => {
    const row = (variant: unknown) =>
      readSource({
        status: "final",
        opType: "0x1009",
        row: { name: "SERVING_GRANT", opVersion: 1, variant, op: {} },
      })?.variantCase;
    expect(row({ variantCase: 2, primaryType: "ServingGrantV2" })).toBe(2);
    expect(
      row({ opType: "0x0901", opVersion: 1, primaryType: "BalanceTransfer" })
    ).toBe("2305/1");
    expect(row(null)).toBeNull();
  });

  it("gives the node's own words for a refusal the page has none for", () => {
    const m = model(source("HANDLE_CLAIM", null), "failed", {
      code: "0x0109",
      name: "FIELD_BOUND",
      words: "A field is out of bounds.",
    });
    expect(m.refusal).toBeNull();
    expect(m.refusalText).toBe("A field is out of bounds.");
    expect(
      model(source("HANDLE_CLAIM", null), "failed", {
        code: "0x2103",
        name: "HANDLE_TAKEN",
        words: "Handle taken.",
      }).refusalText
    ).toBeNull();
  });

  it("reads only the type from a read without a row", () => {
    expect(readSource({ status: "pending", opType: 0x0701 })).toMatchObject({
      op: null,
      opType: 0x0701,
      body: null,
      signer: null,
      principal: null,
    });
    expect(readSource(null)).toBeNull();
  });

  it("lets the chain's values win over what this browser kept", () => {
    const kept = source("HANDLE_CLAIM", {
      handle: "kept",
      expectedCurrent: "",
    });
    const read: RecordSource = {
      op: null,
      opType: 0x0103,
      opVersion: null,
      body: { handle: "chain", expectedCurrent: "" },
      signer: OTHER_WALLET,
      principal: BOB,
    };
    expect(mergeSources(read, kept)).toMatchObject({
      op: "HANDLE_CLAIM",
      opType: 0x0103,
      opVersion: 1,
      body: { handle: "chain" },
      signer: OTHER_WALLET,
      principal: BOB,
    });
    const bare = { ...read, body: null, signer: null, principal: null };
    expect(mergeSources(bare, kept)).toMatchObject({
      body: { handle: "kept" },
      signer: WALLET,
      principal: ALICE,
    });
    expect(mergeSources(null, kept)).toBe(kept);
  });
});
