/**
 * @jest-environment node
 */
import messages from "@/i18n/messages/transactions.en-US.json";
import { opsFacts } from "@/lib/chain-transactions/reads";
import { offeredGroups } from "@/lib/chain-transactions/rows";
import { identityPagePath } from "@/lib/chain-identity/identityPageTarget";
import { CHAIN_OPS } from "@/tests/support/chainOps";

/**
 * The Transactions page's rows, built from the chain's own list of what
 * it runs (GET /v1/ops): every operation the 6529 validator's schema
 * defines has a row of its own, an operation the page has no row for
 * still gets one plain line, a row shows only while the list names its
 * operation, Claim only where the chain holds transfers now, and every
 * row has its words, with no op codes or xTDH on the screen.
 */

const words = messages as Readonly<Record<string, string>>;
const SCHEMA = new Set(CHAIN_OPS.map((op) => op.name));

/**
 * What the fixture was made from (tests/support/chainOps.ts): the
 * operations GET /v1/ops served at rule version 16, by name, and the
 * validator messages, which it never lists. An operation the chain opens
 * later is added beside them, so these stay as they are and every count
 * below is read from the rows.
 */
const SERVED_AT_16 = 100;
const VALIDATOR_MESSAGES = [
  "VALIDATOR_ENROLL",
  "VALIDATOR_CONFIGURE",
  "VALIDATOR_EXIT",
];
const namesWhere = (pick: (op: (typeof CHAIN_OPS)[number]) => boolean) =>
  new Set(CHAIN_OPS.filter(pick).map((op) => op.name));
const SERVED = namesWhere((op) => op.listed);
/** Operations no version of which was served at rule version 16. */
const OPEN_LATER = new Set(
  [...namesWhere((op) => op.opensAt !== undefined)].filter(
    (n) => !SERVED.has(n)
  )
);
type Groups = ReturnType<typeof offeredGroups>;
const ids = (groups: Groups) =>
  groups.flatMap((g) => g.rows.map((r) => `${g.id}.${r.id}`));
const ops = (groups: Groups) =>
  new Set(groups.flatMap((g) => g.rows.map((r) => r.op)));
const rowsOf = (groups: Groups) =>
  groups.flatMap((g) => g.rows.map((r) => ({ ...r, group: g })));

describe("the rows the chain runs", () => {
  it("explains shared wallet approvals and execution in the same words as the forms", () => {
    const rows = rowsOf(
      offeredGroups(new Set(["SHARED_CREATE", "PROPOSAL_EXECUTE"]), true)
    );
    expect(rows.map(({ id, line }) => [id, line])).toEqual([
      ["shared", "transactions.do.shared.lede"],
      ["execute", "transactions.do.execute.lede"],
    ]);
  });

  it("gives every operation in the validator's schema a row of its own", () => {
    const groups = offeredGroups(SCHEMA, true);
    expect(SCHEMA.size).toBe(
      SERVED_AT_16 + VALIDATOR_MESSAGES.length + OPEN_LATER.size
    );
    expect(groups.map((g) => g.id)).not.toContain("other");
    expect(ops(groups)).toEqual(SCHEMA);
  });

  it("gives an operation it has no row for one plain line, never dropping it", () => {
    const groups = offeredGroups(
      new Set(["BALANCE_TRANSFER", "STAKE_LOCK", "0x2a01"]),
      true
    );
    const other = groups.find((g) => g.id === "other");
    expect(other?.rows.map((r) => [r.op, r.values])).toEqual([
      ["0x2a01", { name: "0x2a01" }],
      ["STAKE_LOCK", { name: "Stake lock" }],
    ]);
    expect(other?.rows.every((r) => r.where.kind === "notYet")).toBe(true);
    expect(groups.map((g) => g.id)).toEqual(["money", "other"]);
  });

  it("lists the operations it has no row for in code-unit order", () => {
    const groups = offeredGroups(
      new Set(["STAKE_LOCK", "STAKELOCK", "0x2a01", "0x0b99", "ALPHA_OP"]),
      true
    );
    expect(groups.find((g) => g.id === "other")?.rows.map((r) => r.op)).toEqual(
      ["0x0b99", "0x2a01", "ALPHA_OP", "STAKELOCK", "STAKE_LOCK"]
    );
  });

  it("shows only the rows whose operation is listed, and drops empty groups", () => {
    const groups = offeredGroups(
      new Set(["BALANCE_TRANSFER", "PTDH_GRANT"]),
      true
    );
    expect(ids(groups)).toEqual(["money.send", "money.ask", "tdh.grant"]);
    expect(groups.map((g) => g.id)).toEqual(["money", "tdh"]);
  });

  it("shows nothing for a chain that lists nothing", () => {
    expect(offeredGroups(new Set(), true)).toEqual([]);
  });

  it("takes the list from the ops read, keeping an unnamed operation by its code", () => {
    const facts = opsFacts({
      ruleVersion: 11,
      maxValidityMs: 86_400_000,
      currencyAsset: `0x${"AB".repeat(32)}`,
      ops: [
        { opType: 2307, name: "PENDING_CLAIM" },
        { opType: 2818 },
        "BALANCE_TRANSFER",
      ],
    });
    expect(facts?.names).toEqual(new Set(["PENDING_CLAIM", "0x0b02"]));
    expect(facts?.currencyAsset).toBe(`0x${"ab".repeat(32)}`);
    expect(opsFacts({ ops: [] })).toBeNull();
  });

  it("gives each operation the real /v1/ops answer lists a row of its own", () => {
    // routes.rs ops_json lists the ops the registry has a primary type
    // for, each with its body; the validator messages have none.
    const listed = CHAIN_OPS.filter((op) => op.listed);
    const facts = opsFacts({
      ruleVersion: 16,
      currencyAsset: `0x${"c6".repeat(32)}`,
      rejoinWaitMs: 86_400_000,
      maxValidityMs: 86_400_000,
      ops: listed.map((op) => ({
        opType: op.opType,
        opVersion: op.opVersion,
        name: op.name,
        primaryType: op.primaryType,
        body: op.body,
        variant: op.variant,
        principalZero: false,
      })),
    });
    expect(facts?.names).toEqual(SERVED);
    expect(SERVED.size).toBe(SERVED_AT_16);
    const groups = offeredGroups(facts?.names ?? new Set(), true);
    expect(groups.map((g) => g.id)).not.toContain("other");
    expect(ops(groups)).toEqual(facts?.names);
    // Besides the rows of operations the chain opens after rule version 16.
    expect(
      CHAIN_OPS.filter((op) => !op.listed && op.opensAt === undefined).map(
        (op) => [op.name, op.primaryType]
      )
    ).toEqual(VALIDATOR_MESSAGES.map((name) => [name, null]));
  });
});

describe("Claim", () => {
  const names = new Set(["BALANCE_TRANSFER", "PENDING_CLAIM"]);

  it("isn't offered where the chain holds no transfers now", () => {
    expect(ids(offeredGroups(names, false))).toEqual([
      "money.send",
      "money.ask",
    ]);
  });

  it("is offered where it does, or before the held read answers", () => {
    expect(ids(offeredGroups(names, true))).toContain("money.claim");
    expect(ids(offeredGroups(names, null))).toContain("money.claim");
  });
});

describe("every row", () => {
  const groups = offeredGroups(SCHEMA, true);
  const rows = rowsOf(groups);

  it("has a name, a line and a group label", () => {
    for (const r of rows) {
      expect(words[r.name]).toEqual(expect.any(String));
      expect(words[r.line]).toEqual(expect.any(String));
      expect(words[r.group.label]).toEqual(expect.any(String));
    }
    expect(words["transactions.groups.other"]).toEqual(expect.any(String));
  });

  it("opens a screen or a page on 6529.io, or says where it is done", () => {
    for (const r of rows) {
      if (r.where.kind === "screen" || r.where.kind === "link") {
        expect(r.where.href).toMatch(/^\/[a-z]/);
      } else {
        expect(words[`transactions.where.${r.where.kind}`]).toEqual(
          expect.any(String)
        );
      }
    }
  });

  it("opens each identity change at the tab and section that make it", () => {
    const href = (op: string) => {
      const where = rows.find((r) => r.op === op)?.where;
      return where?.kind === "link" ? where.href : null;
    };
    // /network/identity opens your identity page; the fragment picks the tab.
    const opened = (op: string) => {
      const link = href(op) ?? "";
      return identityPagePath("northlight", link.slice(link.indexOf("#")));
    };
    expect(href("IDENTITY_CREATE")).toBe("/network/identity");
    expect(opened("HANDLE_CLAIM")).toBe("/northlight#chain-identity-handle");
    expect(opened("PROFILE_REPLACE")).toBe(
      "/northlight#chain-identity-profile"
    );
    expect(opened("IDENTITY_JOIN")).toBe(
      "/northlight/wallets#chain-identity-wallets"
    );
    expect(opened("IDENTITY_REMOVE")).toBe(
      "/northlight/wallets#chain-identity-wallets"
    );
    expect(opened("DELEGATION_SET")).toBe(
      "/northlight/control#chain-identity-delegations"
    );
  });

  it("sends a person to the validator app only for what its pages sign", () => {
    // chain.js NEVER_SIGNED at the 6529 validator's release/0.31.10: the
    // operations no page of the validator app signs.
    const neverSigned = new Set([
      "ACCOUNT_CONTROL_CHANGE",
      "IDENTITY_KEEP",
      "IDENTITY_LEAVE",
      "CAPABILITY_ACCEPT",
      "PAYOUT_SET",
      "MISBEHAVIOR_SUBMIT",
      "PROTOCOL_UPGRADE_SCHEDULE",
      "PROTOCOL_UPGRADE_CANCEL",
      "VALIDATOR_SEAT_SET",
      "EXTERNAL_CHECKPOINT_SUBMIT",
      "EXTERNAL_INPUT_SUBMIT",
      "PAYMENT_HOLD",
    ]);
    const inApp = rows
      .filter((r) => r.where.kind === "validatorApp")
      .map((r) => r.op);
    expect(inApp.filter((op) => neverSigned.has(op))).toEqual([]);
    const seat = rows.find((r) => r.op === "VALIDATOR_SEAT_SET");
    expect(words[seat?.name ?? ""]).toBe("Name your validator");
    expect(seat?.where.kind).toBe("notYet");
  });

  it("sends a person to the wave pages for each change they make", () => {
    // The wave pages sign these through lib/chain-waves: entries and their
    // withdrawal (entryWriters.ts), votes and poll answers (writers.ts), a
    // decision made and opened (decisionWriters.ts), and a decision paused,
    // let go on and archived (decisionAdminWriters.ts), a wave's rules and
    // groups (waveSettings.ts), an entry disqualified (moderationWriters.ts),
    // a group made or changed in place (groupWriters.ts), and a result
    // counted (settlementWriter.ts).
    const onWaves = [
      "VOTE_SET",
      "SUBMISSION_CREATE",
      "SUBMISSION_WITHDRAW",
      "POLL_BALLOT_SET",
      "DECISION_CREATE",
      "DECISION_OPEN",
      "WAVE_PAUSE_SET",
      "WAVE_PAUSE_REMOVE",
      "DECISION_ARCHIVE",
      "WAVE_POLICY_REPLACE",
      "MODERATION_DECIDE",
      "GROUP_CREATE",
      "GROUP_REPLACE",
      "SETTLEMENT_REQUEST",
    ];
    for (const op of onWaves) {
      expect(rows.find((r) => r.op === op)?.where).toEqual({
        kind: "link",
        href: "/waves",
      });
    }
  });

  it("sends a person making a wave to the waves page", () => {
    // Create Wave signs WAVE_CREATE (lib/chain-waves/waveCreateWriters.ts).
    expect(rows.find((r) => r.op === "WAVE_CREATE")?.where).toEqual({
      kind: "link",
      href: "/waves",
    });
  });

  it("words a count of a result as its screens and its record do", () => {
    // Any wallet signs a count for itself: it names no identity or wave.
    const settle = rows.find((r) => r.op === "SETTLEMENT_REQUEST");
    expect(words[settle?.name ?? ""]).toBe("Count a result");
    expect(words[settle?.line ?? ""]).toBe(
      "Counts a decision's result once it is due. Any wallet can sign it and pay its fee in $fake6529."
    );
  });

  it("is unique in its group", () => {
    for (const g of groups) {
      expect(new Set(g.rows.map((r) => r.id)).size).toBe(g.rows.length);
    }
  });
});

describe("the page's words", () => {
  const all = Object.values(words);

  it("show no op codes, no op names and no xTDH", () => {
    for (const text of all) {
      expect(text).not.toMatch(/0x[0-9a-fA-F]{4}\b(?![0-9a-fA-F])/);
      expect(text).not.toMatch(/\b[A-Z]{2,}_[A-Z_]+\b/);
      expect(text).not.toMatch(/xTDH/i);
    }
  });

  it("say identity, not profile", () => {
    for (const text of all) {
      expect(text).not.toMatch(/\bprofiles?\b/i);
    }
  });

  it("don't say a page can know what it can't: no \"hasn't sent to it before\"", () => {
    for (const text of all) {
      expect(text).not.toMatch(/sent to it before/i);
    }
  });

  it("name the asking screen as the identity page does", () => {
    expect(words["transactions.ask.title"]).toBe("Ask for $fake6529");
    expect(words["transactions.rows.money.ask.name"]).toBe("Ask for $fake6529");
    for (const text of all) {
      expect(text).not.toMatch(/request money/i);
    }
  });
});
