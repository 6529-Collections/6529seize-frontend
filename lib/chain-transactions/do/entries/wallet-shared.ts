import type { Hex } from "viem";

import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";
import { SHARED_CREATE_BODY } from "@/lib/chain/codec/sharedOps";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { isRecord } from "@/lib/chain-transactions/typedValues";
import { shortAddress } from "@/lib/chain-transactions/wallet/members";
import { wordAddress } from "@/lib/chain-transactions/wallet/policyCheck";
import {
  MEMBER_KIND,
  RULE_CLASS,
} from "@/lib/chain-transactions/wallet/policyRules";
import {
  proposalClosedAt,
  proposalExecuteSay,
} from "@/lib/chain-transactions/wallet/proposals";
import {
  type ProposalRead,
  type ProposalRow,
  readProposal,
  readProposals,
  readWalletFacts,
  type WalletFacts,
} from "@/lib/chain-transactions/wallet/shared";
import {
  SHARED_NODE,
  SHARED_POLICY_LIMITS,
  sharedCreateRefusal,
  sharedPolicyGuard,
} from "@/lib/chain-transactions/wallet/sharedPolicy";

import {
  type DoBody,
  type DoEntry,
  doEntry,
  type DoField,
  type DoPickItem,
  type DoSay,
} from "../entry";

import {
  addressWord,
  bodyAs,
  isWord,
  memberText,
  said,
  time,
} from "./wallet-values";

/**
 * The wallet group's /transactions/do screens for shared wallets: making
 * one, and carrying out one of its proposals. The group's list
 * (wallet.ts) adds them.
 */

// ------------------------------------------------------------ shared wallets

/**
 * A new shared wallet's rules: every member approves its payments and a
 * change to its rules. Each rule names each member, then needs all of
 * them; one member's rule is that member alone.
 */
function everyMemberNodes(body: DoBody): readonly unknown[] {
  const members = body["members"];
  const count = Array.isArray(members) ? members.length : 0;
  const run = (ruleClass: number) => [
    ...Array.from({ length: count }, (_, index) => ({
      class: ruleClass,
      op: SHARED_NODE.MEMBER,
      inputs: [],
      arg: `0x${index.toString(16).padStart(2, "0")}`,
    })),
    ...(count > 1
      ? [
          {
            class: ruleClass,
            op: SHARED_NODE.ALL,
            inputs: Array.from({ length: count }, (_, index) => index),
            arg: "0x",
          },
        ]
      : []),
  ];
  return count === 0
    ? []
    : [...run(RULE_CLASS.MONEY), ...run(RULE_CLASS.POLICY)];
}

/** The body as it is signed: its version, each member a wallet, its rules. */
function sharedBody(body: DoBody): DoBody {
  const members = body["members"];
  return {
    ...body,
    version: SHARED_POLICY_LIMITS.VERSION,
    members: Array.isArray(members)
      ? members.map((member: unknown) =>
          isRecord(member) ? { kind: MEMBER_KIND.WALLET, ...member } : member
        )
      : members,
    nodes: everyMemberNodes(body),
  };
}

interface SharedReads {
  /** The connected wallet's facts: whether it's in an identity. */
  readonly creator: WalletFacts | "unknown" | null;
}

/** A shared wallet's refusal in the screen's words. */
function sharedSay(
  refusal: ReturnType<typeof sharedCreateRefusal>
): DoSay | null {
  if (refusal === null) {
    return null;
  }
  const { say, member } = refusal;
  return member === null
    ? said(say)
    : { words: say.key, values: { member: memberText(member) } };
}

// ------------------------------------------------------------ proposals

/**
 * A proposal list's reads: the shared wallet a link names, its proposals,
 * and the network currency, which a payment's amount is said in.
 */
interface ProposalReads {
  readonly account: string | null;
  readonly proposals: readonly ProposalRow[] | null | "unknown";
  readonly currencyAsset: Hex | null;
}

const KIND_WORDS: Readonly<Record<ProposalRow["pair"]["kind"], MessageKey>> = {
  payment: "transactions.do.approve.pick.kind.payment",
  changeRules: "transactions.do.approve.pick.kind.changeRules",
  recovery: "transactions.do.approve.pick.kind.recovery",
  stopChange: "transactions.do.approve.pick.kind.stopChange",
  other: "transactions.do.approve.pick.kind.other",
};

/** The approvals so far, in words. */
function approvalsSay(count: number): DoSay {
  if (count === 0) {
    return { words: "transactions.do.approve.pick.approvals.none" };
  }
  return count === 1
    ? { words: "transactions.do.approve.pick.approvals.one" }
    : { words: "transactions.do.approve.pick.approvals", values: { count } };
}

/** What a proposal does, in a few words: a payment says how much, to whom. */
function proposalWhat(row: ProposalRow, currencyAsset: Hex | null): DoSay {
  const { payment } = row;
  if (row.pair.kind !== "payment" || payment === null) {
    return { words: KIND_WORDS[row.pair.kind] };
  }
  const currency =
    currencyAsset !== null &&
    payment.assetId.toLowerCase() === currencyAsset.toLowerCase();
  const amount = { kind: "amount", units: payment.amount } as const;
  if (payment.to === null) {
    return currency
      ? { words: "transactions.do.approve.pick.pay.amount", values: { amount } }
      : { words: KIND_WORDS.payment };
  }
  const to = shortAddress(payment.to);
  return currency
    ? {
        words: "transactions.do.approve.pick.pay.amountTo",
        values: { amount, to },
      }
    : { words: "transactions.do.approve.pick.pay.assetTo", values: { to } };
}

/**
 * A shared wallet's proposals to carry out, each with who proposed it, how
 * many members approved, and since or until when; a closed one shows,
 * closed.
 */
function proposalItems(reads: ProposalReads): readonly DoPickItem[] {
  const { proposals, currencyAsset } = reads;
  if (proposals === null || proposals === "unknown") {
    return [];
  }
  const nowMs = Date.now();
  return proposals.map((row): DoPickItem => {
    const closed = proposalClosedAt(row, nowMs);
    const lines: DoSay[] = [];
    if (row.creator !== null) {
      lines.push({
        words: "transactions.do.approve.pick.by",
        values: { wallet: shortAddress(row.creator) },
      });
    }
    lines.push(approvalsSay(row.memberApprovals));
    if (closed === null) {
      lines.push(
        row.queuedMs > 0
          ? {
              words: "transactions.do.approve.pick.waiting",
              values: { time: time(row.queuedMs) },
            }
          : {
              words: "transactions.do.approve.pick.ends",
              values: { time: time(row.expiresMs) },
            }
      );
    }
    const item: DoPickItem = {
      key: row.proposalId,
      value: row.proposalId,
      say: proposalWhat(row, currencyAsset),
      lines,
    };
    if (closed === null) {
      return item;
    }
    const words = `transactions.do.approve.pick.closed.${closed}` as MessageKey;
    return {
      ...item,
      unavailable:
        closed === "expired"
          ? { words, values: { time: time(row.expiresMs) } }
          : { words },
    };
  });
}

/** The proposal picked, as the list read it. */
function pickedRow(body: DoBody, reads: ProposalReads): ProposalRow | null {
  const id = body["proposalId"];
  const { proposals } = reads;
  if (typeof id !== "string" || proposals === null || proposals === "unknown") {
    return null;
  }
  const wanted = id.toLowerCase();
  return proposals.find((row) => row.proposalId === wanted) ?? null;
}

/** Whether a pick's read found a proposal. */
const isProposal = (value: unknown): value is ProposalRead =>
  isRecord(value) && typeof value["proposalId"] === "string";

// ------------------------------------------------------------ the entries

const SHARED_FIELDS: Readonly<Record<string, DoField<SharedReads>>> = {
  version: { kind: "fixed", value: () => SHARED_POLICY_LIMITS.VERSION },
  members: {
    kind: "list",
    item: {
      kind: "struct",
      fields: {
        id: {
          kind: "account",
          kinds: { field: "kind", wallet: MEMBER_KIND.WALLET },
        },
      },
    },
  },
  nodes: { kind: "fixed", value: (body) => everyMemberNodes(body) },
};

const EXECUTE_FIELDS: Readonly<Record<string, DoField<ProposalReads>>> = {
  proposalId: {
    kind: "pick",
    items: proposalItems,
    notes: ({ account, proposals }) => {
      if (account === null) {
        return [{ words: "transactions.do.execute.noShared" }];
      }
      if (proposals === "unknown") {
        return [{ words: "transactions.do.execute.unread" }];
      }
      return proposals === null || proposals.length === 0
        ? [{ words: "transactions.do.approve.pick.empty" }]
        : [];
    },
    read: (value, { signal }) =>
      typeof value === "string" && isWord(value)
        ? readProposal(value, signal)
        : Promise.resolve(null),
  },
  // The action the proposal picked carries out.
  opType: {
    kind: "fixed",
    value: (body, reads) => pickedRow(body, reads)?.pair.opType ?? null,
  },
  opVersion: {
    kind: "fixed",
    value: (body, reads) => pickedRow(body, reads)?.pair.opVersion ?? null,
  },
};

export const WALLET_SHARED_ENTRIES: readonly DoEntry[] = [
  doEntry<SharedReads>({
    op: "SHARED_CREATE",
    row: "shared",
    slug: "create-shared-wallet",
    actor: "identity",
    reads: async ({ wallet, signal }) => ({
      creator: wallet === null ? null : await readWalletFacts(wallet, signal),
    }),
    prefill: (_reads, { wallet }) => ({
      members:
        wallet === null
          ? []
          : [{ kind: MEMBER_KIND.WALLET, id: addressWord(wallet) }],
    }),
    fields: SHARED_FIELDS,
    guard: (body, { creator }) => {
      if (
        creator !== null &&
        creator !== "unknown" &&
        creator.identity === null
      ) {
        return { words: "transactions.do.shared.noIdentity" };
      }
      const typed = bodyAs(SHARED_CREATE_BODY, sharedBody(body));
      return typed === null ? null : said(sharedPolicyGuard(typed));
    },
    // Each member has signed on the 6529 chain before: each is read once,
    // at review.
    check: async (body, { creator }, ctx) => {
      const typed = bodyAs(SHARED_CREATE_BODY, sharedBody(body));
      if (typed === null || creator === null || creator === "unknown") {
        return { words: "transactions.do.shared.unread" };
      }
      const facts = new Map<string, WalletFacts>();
      for (const member of typed.members) {
        const address = wordAddress(member.id);
        if (address !== null && !facts.has(address)) {
          const read = await readWalletFacts(address, ctx.signal);
          if (read === "unknown") {
            return { words: "transactions.do.shared.unread" };
          }
          facts.set(address, read);
        }
      }
      return sharedSay(sharedCreateRefusal({ body: typed, creator, facts }));
    },
  }),
  doEntry<ProposalReads>({
    op: "PROPOSAL_EXECUTE",
    row: "execute",
    slug: "carry-out-proposal",
    actor: "wallet",
    // The shared wallet whose proposal is carried out, by its id.
    query: { shared: isWord },
    reads: async ({ params, signal }) => {
      const account = params["shared"]?.toLowerCase() ?? null;
      const [proposals, ops] = await Promise.all([
        account === null ? null : readProposals(account, signal),
        chainGateway.getOps(signal).catch(() => null),
      ]);
      return { account, proposals, currencyAsset: ops?.currencyAsset ?? null };
    },
    fields: EXECUTE_FIELDS,
    notes: (_body, _reads, _ctx, found) => {
      const proposal = found["proposalId"];
      if (!isProposal(proposal)) {
        return [];
      }
      const say = said(proposalExecuteSay(proposal, Date.now()));
      return say === null ? [] : [say];
    },
    guard: (body, _reads, _ctx, found) => {
      const proposal = found["proposalId"];
      if (proposal === "unknown") {
        return { words: "transactions.do.execute.unread" };
      }
      // An id picked, or from a link, that names no proposal in a form the
      // page reads: nothing it could check, so nothing to sign.
      if (proposal === null && typeof body["proposalId"] === "string") {
        return { words: "transactions.do.execute.notFound" };
      }
      if (!isProposal(proposal)) {
        return null;
      }
      const say = proposalExecuteSay(proposal, Date.now());
      return say.tone === "bad" ? said(say) : null;
    },
  }),
];
