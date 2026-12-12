/**
 * @jest-environment node
 */
import { WHO } from "@/__tests__/lib/chain-transactions/fixtures/walletVectors";
import { EN_US_MESSAGES } from "@/i18n/messages/en-US.complete";
import { PROPOSAL_ACT } from "@/lib/chain/codec/sharedOps";
import { RULE_CLASS } from "@/lib/chain-transactions/wallet/policyRules";
import type { RuleNode } from "@/lib/chain-transactions/wallet/policyRules";
import {
  proposalAnswerGuard,
  proposalAnswerProblem,
  proposalCreateGuard,
  proposalCreateProblem,
  proposalExecuteSay,
} from "@/lib/chain-transactions/wallet/proposals";
import type {
  ProposalCreateInput,
  ProposalAnswerInput,
} from "@/lib/chain-transactions/wallet/proposals";
import {
  proposalListOf,
  proposalOf,
  sharedAccountOf,
} from "@/lib/chain-transactions/wallet/shared";
import type {
  ProposalRead,
  SharedAccountRead,
} from "@/lib/chain-transactions/wallet/shared";
import type { WalletRulesRead } from "@/lib/chain-transactions/wallet/walletRules";

/**
 * A shared wallet and its proposals as the gateway serves them (chain-api
 * `shared_account`, `summary`, `summary_v2` and `proposal_v2`), and the
 * checks a member's proposal, answer and carrying out get before signing,
 * in the chain's order.
 */

const messages = EN_US_MESSAGES as Readonly<Record<string, string>>;
const DAY = 86_400_000;
const T = 1_800_000_000_000;
const ACCOUNT = `0x${"5a".repeat(32)}`;
const PROPOSAL = `0x${"d0".repeat(32)}`;
const wordOf = (address: string) => `0x${"00".repeat(12)}${address.slice(2)}`;

/** Each class's rule: ALL of members 0 and 1 (MEMBER, MEMBER, ALL). */
const bothSign = (ruleClass: number) => [
  { class: ruleClass, op: 1, inputs: [], arg: "0x00" },
  { class: ruleClass, op: 1, inputs: [], arg: "0x01" },
  { class: ruleClass, op: 2, inputs: [0, 1], arg: "0x" },
];

/** `policy_json` of a shared wallet whose members P and B both sign. */
function policyJson(extra: { direct?: boolean; recovery?: boolean } = {}) {
  const classes: number[] = [RULE_CLASS.MONEY, RULE_CLASS.POLICY];
  if (extra.recovery === true) {
    classes.push(RULE_CLASS.RECOVERY);
  }
  return {
    version: 1,
    members: [
      { index: 0, address: WHO.P },
      { index: 1, address: WHO.B },
    ],
    rules: [
      { class: "money", tree: {}, direct: extra.direct ?? false },
      { class: "policy", tree: {}, direct: true },
    ],
    recovery: extra.recovery === true,
    body: {
      version: 1,
      members: [
        { kind: 1, id: wordOf(WHO.P) },
        { kind: 1, id: wordOf(WHO.B) },
      ],
      nodes: classes.flatMap(bothSign),
    },
  };
}

const ACCOUNT_JSON = {
  account: ACCOUNT,
  kind: "shared",
  status: "active",
  policy: policyJson(),
  pending: null,
  seq: "3",
  cameDue: false,
  nowMs: String(T),
  createdHeight: 12,
  balance: { asset: `0x${"01".repeat(32)}`, available: "5000000000000000000" },
  nextNonce: "7",
};

describe("a shared wallet, as read", () => {
  it("reads its rules from their flat form, and its balance and nonce", () => {
    const read = sharedAccountOf(ACCOUNT_JSON);
    expect(read).toEqual({
      account: ACCOUNT,
      status: "active",
      policy: {
        version: 1,
        members: [
          { index: 0, kind: 1, address: WHO.P },
          { index: 1, kind: 1, address: WHO.B },
        ],
        nodes: [RULE_CLASS.MONEY, RULE_CLASS.POLICY].flatMap(bothSign),
        paymentsByProposal: true,
      },
      pending: null,
      nowMs: T,
      balance: 5_000_000_000_000_000_000n,
      nextNonce: 7n,
    });
  });

  it("reads a waiting change, and nothing from an answer that reads in part", () => {
    const pending = {
      kind: "recovery",
      appliesAtMs: String(T + DAY),
      policy: policyJson({ recovery: true }),
    };
    expect(
      sharedAccountOf({ ...ACCOUNT_JSON, pending })?.pending
    ).toMatchObject({ kind: "recovery", appliesAtMs: T + DAY });
    for (const broken of [
      { ...ACCOUNT_JSON, pending: { ...pending, kind: "other" } },
      { ...ACCOUNT_JSON, balance: {} },
      { ...ACCOUNT_JSON, nowMs: T },
      { ...ACCOUNT_JSON, nextNonce: 7 },
      {
        ...ACCOUNT_JSON,
        policy: { ...policyJson(), rules: [] },
      },
    ]) {
      expect(sharedAccountOf(broken)).toBeNull();
    }
    expect(sharedAccountOf({ ...ACCOUNT_JSON, policy: null })?.policy).toBe(
      null
    );
  });
});

/** A rule-version-15 row: a change of rules P proposed. */
const ROW_2 = {
  proposalId: PROPOSAL,
  schemaVersion: 2,
  account: ACCOUNT,
  status: "open",
  takesApprovals: true,
  closedWhy: null,
  pair: { opType: 0x0105, opVersion: 1, kind: "changeRules" },
  class: 2,
  actionHash: `0x${"ac".repeat(32)}`,
  creator: { member: true, address: WHO.P },
  ruleVersion: 15,
  createdMs: String(T - DAY),
  expiresMs: String(T + DAY),
  queuedMs: "0",
  memberApprovals: 1,
  approvals: 1,
  action: null,
};

/** An earlier row: a payment, ended. */
const ROW_1 = {
  proposalId: `0x${"d1".repeat(32)}`,
  account: ACCOUNT,
  status: "ended",
  takesApprovals: false,
  closedWhy: "ended",
  action: {
    opType: "0x0901",
    assetId: `0x${"01".repeat(32)}`,
    amount: "25000000000000000000",
    recipientKind: 1,
    recipient: `0x${"00".repeat(12)}${WHO.R.slice(2)}`,
    to: { kind: "address", address: WHO.R },
    memo: `0x${"00".repeat(32)}`,
  },
  creator: { member: true },
  ruleVersion: 12,
  createdMs: String(T - 9 * DAY),
  expiresMs: String(T - 2 * DAY),
  queuedMs: "0",
  memberApprovals: 2,
  approvals: 2,
};

describe("a shared wallet's proposals, as read", () => {
  it("reads both forms of row", () => {
    expect(proposalListOf([ROW_2, ROW_1])).toEqual([
      {
        proposalId: PROPOSAL,
        schemaVersion: 2,
        account: ACCOUNT,
        closed: null,
        pair: { opType: 0x0105, opVersion: 1, kind: "changeRules" },
        creator: WHO.P,
        createdMs: T - DAY,
        expiresMs: T + DAY,
        queuedMs: 0,
        memberApprovals: 1,
        actionHash: `0x${"ac".repeat(32)}`,
        payment: null,
      },
      {
        proposalId: `0x${"d1".repeat(32)}`,
        schemaVersion: 1,
        account: ACCOUNT,
        closed: "ended",
        pair: { opType: 0x0901, opVersion: 1, kind: "payment" },
        creator: null,
        createdMs: T - 9 * DAY,
        expiresMs: T - 2 * DAY,
        queuedMs: 0,
        memberApprovals: 2,
        actionHash: null,
        payment: {
          assetId: `0x${"01".repeat(32)}`,
          amount: 25_000_000_000_000_000_000n,
          to: WHO.R,
        },
      },
    ]);
    expect(proposalListOf([ROW_2, { ...ROW_1, memberApprovals: "2" }])).toBe(
      null
    );
    expect(proposalListOf([{ ...ROW_2, actionHash: null }])).toBeNull();
  });

  it("reads a payment's recipient by its kind, and no payment that doesn't read", () => {
    const paid = (action: unknown) =>
      proposalListOf([{ ...ROW_1, action }])?.[0]?.payment;
    const account = `0x${"ac".repeat(32)}`;
    expect(paid({ ...ROW_1.action, to: { kind: "account", account } })).toEqual(
      expect.objectContaining({ to: account })
    );
    expect(
      paid({ ...ROW_1.action, to: { kind: "other", code: 9 } })?.to
    ).toBeNull();
    for (const broken of [
      null,
      { ...ROW_1.action, amount: 1 },
      { amount: "1" },
    ]) {
      expect(paid(broken)).toBeNull();
    }
    const ruleChange = proposalListOf([{ ...ROW_2, action: ROW_1.action }]);
    expect(ruleChange?.[0]?.payment).toBeNull();
  });

  it("reads a proposal with its members' answers, and none of an earlier form", () => {
    const members = [
      {
        address: WHO.P,
        approved: true,
        mark: "4",
        counts: true,
        keys: [WHO.P],
        takenBack: false,
      },
      {
        address: WHO.B,
        approved: false,
        mark: null,
        counts: false,
        keys: [],
        takenBack: false,
      },
    ];
    const read = proposalOf(
      { ...ROW_2, members, execute: "notYet", approve: {} },
      PROPOSAL
    );
    expect(read?.members).toEqual(
      members.map(({ mark: _mark, ...member }) => member)
    );
    expect(read?.execute).toBe("notYet");
    expect(proposalOf({ ...ROW_1, members }, ROW_1.proposalId)).toBeNull();
    expect(
      proposalOf({ ...ROW_2, members, execute: "soon" }, PROPOSAL)
    ).toBeNull();
  });
});

/** The proposal as read: a change of rules P proposed and approved. */
function proposal(more: Partial<ProposalRead> = {}): ProposalRead {
  return {
    proposalId: PROPOSAL,
    schemaVersion: 2,
    account: ACCOUNT,
    closed: null,
    pair: { opType: 0x0105, opVersion: 1, kind: "changeRules" },
    creator: WHO.P,
    createdMs: T - DAY,
    expiresMs: T + DAY,
    queuedMs: 0,
    memberApprovals: 1,
    actionHash: `0x${"ac".repeat(32)}`,
    payment: null,
    members: [
      {
        address: WHO.P,
        approved: true,
        counts: true,
        keys: [WHO.P],
        takenBack: false,
      },
      {
        address: WHO.B,
        approved: false,
        counts: false,
        keys: [],
        takenBack: false,
      },
    ],
    execute: "notYet",
    action: null,
    ...more,
  };
}

/** P's own rules: P and X, both signing payments and changes. */
function rulesOfP(nodes: readonly RuleNode[]): WalletRulesRead {
  const policy = {
    members: [
      { index: 0, kind: 1, address: WHO.P },
      { index: 1, kind: 1, address: WHO.X },
    ],
    nodes,
    dailyLimit: 0n,
    recoveryDelayDays: 7,
    soloStop: null,
  };
  return {
    wallet: WHO.P,
    timeMs: T,
    balance: 0n,
    policy,
    lock: null,
    cooldown: [],
    pending: null,
    lastSoloStopMs: 0,
    soloStopAgainAtMs: null,
  };
}

describe("a member's answer to a proposal", () => {
  const P_RULES = rulesOfP(
    [RULE_CLASS.MONEY, RULE_CLASS.POLICY].flatMap(bothSign)
  );
  const answer = (more: Partial<ProposalAnswerInput>): ProposalAnswerInput => ({
    proposal: proposal(),
    act: PROPOSAL_ACT.APPROVE,
    wallet: WHO.P,
    walletRules: null,
    signers: [WHO.P],
    nowMs: T,
    ...more,
  });
  const payment = { opType: 0x0901, opVersion: 1, kind: "payment" } as const;

  it.each([
    ["a member approves", {}, null, null],
    [
      "a wallet without rules has a second signer",
      { signers: [WHO.P, WHO.X] },
      "SIGNATURE_LIST",
      "transactions.do.member.signedTwice",
    ],
    [
      "the wallet's own rules aren't met",
      { walletRules: P_RULES },
      "SIGNER_THRESHOLD",
      "transactions.records.PROPOSAL_APPROVE.refused.SIGNER_THRESHOLD",
    ],
    [
      "a signer isn't the wallet's",
      { walletRules: P_RULES, signers: [WHO.P, WHO.R] },
      "KEY_NOT_BOUND",
      "transactions.records.PROPOSAL_APPROVE.refused.KEY_NOT_BOUND",
    ],
    [
      "a key is another member's own wallet",
      { wallet: WHO.R, signers: [WHO.B] },
      "KEY_NOT_BOUND",
      "transactions.records.PROPOSAL_APPROVE.refused.KEY_NOT_BOUND",
    ],
    [
      "a key counts for another member's approval",
      {
        walletRules: P_RULES,
        signers: [WHO.P, WHO.X],
        proposal: proposal({
          members: [
            {
              address: WHO.P,
              approved: false,
              counts: false,
              keys: [],
              takenBack: false,
            },
            {
              address: WHO.B,
              approved: true,
              counts: true,
              keys: [WHO.X],
              takenBack: false,
            },
          ],
        }),
      },
      "KEY_IN_USE",
      "transactions.do.approve.keyInUse",
    ],
    [
      "the rules changed since",
      { proposal: proposal({ closed: "rulesChanged" }) },
      "CLOSED",
      "transactions.do.approve.closed.rulesChanged",
    ],
    [
      "its time is up",
      { nowMs: T + DAY },
      "CLOSED",
      "transactions.do.approve.closed.expired",
    ],
    [
      "a wallet that isn't a member approves a change of rules",
      { wallet: WHO.R, signers: [WHO.R] },
      "NOT_MEMBER",
      "transactions.do.approve.notMember",
    ],
    [
      "a wallet that isn't a member approves a payment",
      {
        wallet: WHO.R,
        signers: [WHO.R],
        proposal: proposal({ pair: payment }),
      },
      null,
      null,
    ],
    [
      "a payment is closed",
      { act: PROPOSAL_ACT.CLOSE, proposal: proposal({ pair: payment }) },
      "CLOSE_PAYMENT",
      "transactions.do.approve.close.payment",
    ],
    [
      "another member closes it",
      { act: PROPOSAL_ACT.CLOSE, wallet: WHO.B, signers: [WHO.B] },
      "CLOSE_NOT_CREATOR",
      "transactions.do.approve.close.notCreator",
    ],
    [
      "its creator closes it once another approved",
      {
        act: PROPOSAL_ACT.CLOSE,
        proposal: proposal({
          members: [
            {
              address: WHO.P,
              approved: true,
              counts: true,
              keys: [WHO.P],
              takenBack: false,
            },
            {
              address: WHO.B,
              approved: true,
              counts: true,
              keys: [WHO.B],
              takenBack: false,
            },
          ],
        }),
      },
      "CLOSE_APPROVED",
      "transactions.do.approve.close.approved",
    ],
    ["its creator closes it", { act: PROPOSAL_ACT.CLOSE }, null, null],
    [
      "a member takes its approval back",
      {
        act: PROPOSAL_ACT.WITHDRAW,
        walletRules: P_RULES,
        signers: [WHO.P, WHO.X],
      },
      null,
      null,
    ],
  ] as const)("%s", (_name, more, problem, key) => {
    const input = answer(more as Partial<ProposalAnswerInput>);
    expect(proposalAnswerProblem(input)).toBe(problem);
    const line = proposalAnswerGuard(input);
    expect(line?.key ?? null).toBe(key);
    if (key !== null) {
      expect(messages[key]).toBeDefined();
    }
  });
});

describe("carrying a proposal out", () => {
  it.each([
    ["carriesOut", {}, "ok", "transactions.do.execute.carriesOut"],
    ["startsWait", {}, "warn", "transactions.do.execute.startsWait"],
    ["notYet", {}, "bad", "transactions.do.execute.notYet"],
    [
      "closed",
      { closed: "carriedOut" },
      "bad",
      "transactions.do.approve.closed.carriedOut",
    ],
    [
      "carriesOut",
      { expiresMs: T },
      "bad",
      "transactions.do.approve.closed.expired",
    ],
  ] as const)("%s %o", (execute, more, tone, key) => {
    const line = proposalExecuteSay(proposal({ execute, ...more }), T);
    expect(line).toEqual({ tone, key });
    expect(messages[key]).toBeDefined();
  });
});

describe("a new proposal", () => {
  const read = sharedAccountOf(ACCOUNT_JSON) as SharedAccountRead;
  const input = (more: Partial<ProposalCreateInput>): ProposalCreateInput => ({
    account: read,
    kind: "changeRules",
    creator: WHO.P,
    expiresAt: T + DAY,
    nowMs: T,
    maxProposalMs: 30 * DAY,
    proposals: [],
    ...more,
  });
  const direct = sharedAccountOf({
    ...ACCOUNT_JSON,
    policy: policyJson({ direct: true }),
  }) as SharedAccountRead;
  const openRow = proposalListOf([ROW_2])?.[0];

  it.each([
    ["a change of rules by a member", {}, null],
    ["a payment", { kind: "payment" }, null],
    ["no rules", { account: { ...read, policy: null } }, "NO_RULES"],
    [
      "a recovery with no recovery rule",
      { kind: "recovery" },
      "NO_RECOVERY_RULE",
    ],
    [
      "a payment its members sign together",
      { kind: "payment", account: direct },
      "PAYMENTS_DIRECT",
    ],
    ["an end that has passed", { expiresAt: T }, "EXPIRES_PAST"],
    [
      "an end past the longest",
      { expiresAt: T + 31 * DAY },
      "EXPIRES_TOO_LATE",
    ],
    [
      "a change of rules by a wallet that isn't a member",
      { creator: WHO.R },
      "NOT_MEMBER",
    ],
    [
      "a payment by a wallet that isn't a member",
      { creator: WHO.R, kind: "payment" },
      null,
    ],
    [
      "a second open change of rules",
      { proposals: openRow === undefined ? [] : [openRow] },
      "ONE_OPEN",
    ],
    [
      "a change of rules after the first closed",
      {
        proposals:
          openRow === undefined
            ? []
            : [{ ...openRow, closed: "cancelled" as const }],
      },
      null,
    ],
  ] as const)("%s", (_name, more, problem) => {
    expect(
      proposalCreateProblem(input(more as Partial<ProposalCreateInput>))
    ).toBe(problem);
  });

  it("says each refusal in words the page has", () => {
    const late = proposalCreateGuard(
      "en-US",
      input({ expiresAt: T + 31 * DAY })
    );
    expect(late?.key).toBe("transactions.do.propose.expiresTooLate");
    expect(late?.values?.["time"]).toEqual(expect.any(String));
    for (const more of [
      { account: { ...read, policy: null } },
      { kind: "recovery" as const },
      { kind: "payment" as const, account: direct },
      { expiresAt: T },
      { creator: WHO.R },
      { proposals: openRow === undefined ? [] : [openRow] },
    ]) {
      const line = proposalCreateGuard("en-US", input(more));
      expect(line?.tone).toBe("bad");
      expect(messages[line?.key ?? ""]).toBeDefined();
    }
  });
});
