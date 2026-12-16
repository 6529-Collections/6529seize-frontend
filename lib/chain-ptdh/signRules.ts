import type { Hex } from "viem";
import { chainGateway, chainGatewayGet } from "@/lib/chain-identity/gateway";

/**
 * Who can sign proxy TDH's changes alone under signing rules, as the
 * validator app's screens decide it (node-ui `rules.js` lentTdhStop and
 * `wallet-rules.js` ptdhWalletClass). 6529.io signs with one wallet and
 * can't gather other signatures, so a change that needs them is stopped
 * before anything is signed: the chain would refuse it.
 *
 * - The identity's rules: from rule version 12, granting proxy TDH and a
 *   proxy's new end date are money changes. The connected wallet signs
 *   alone only when it meets the money rule on its own. Ending a proxy is
 *   not governed by them.
 * - A wallet's own rules: granting and a new end date are policy changes
 *   at every rule version. Ending a proxy is too before rule version 12;
 *   from 12 any one member that isn't a helper ends it alone.
 */

export type PtdhWriteOp =
  | "PTDH_GRANT"
  | "PTDH_REVOKE"
  | "PTDH_END_SET"
  | "PTDH_RATE";

/** The rule version from which these rules read proxy TDH as above. */
export const PTDH_RULES_FROM = 12;

/** Wallet or account members can sign on their own. Helpers cannot. */
const SIGNING_KINDS: ReadonlySet<unknown> = new Set([1, 2]);

/** A rule's tree as the policy route words it. */
interface RuleTree {
  readonly op: "member" | "all" | "any" | "atLeast";
  readonly member?: number | undefined;
  readonly k?: number | undefined;
  readonly of?: readonly RuleTree[];
}

/** The identity's signing rules in force, as far as these checks read them. */
export interface PtdhIdentityRules {
  readonly members: readonly {
    readonly address: string;
    readonly index: number;
    readonly bound: boolean;
  }[];
  /** The money rule, or null when the rules have none. */
  readonly money: {
    readonly alone: readonly number[] | null;
    readonly tree: RuleTree | null;
  } | null;
}

/** The connected wallet's own rules, as far as these checks read them. */
export interface PtdhWalletRules {
  /** The wallet's place among its members, or -1 when it isn't one. */
  readonly own: number;
  /** Its member kind; a helper never signs alone. */
  readonly ownKind: unknown;
  /** Its policy class meets with its own key alone. */
  readonly policyAlone: boolean;
  readonly everydayAlone: boolean;
}

export interface PtdhSigningFacts {
  readonly ruleVersion: number | null;
  /** Null: no rules in force. */
  readonly identityRules: PtdhIdentityRules | null | "unread";
  /** Null: the wallet has no rules of its own. */
  readonly walletRules: PtdhWalletRules | null | "unread";
}

/** Why the connected wallet can't sign the change alone. */
export type PtdhSignStop =
  | { readonly kind: "unread" }
  | { readonly kind: "identityNoRule" }
  | { readonly kind: "identityRules"; readonly alone: readonly string[] }
  | { readonly kind: "walletRules" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const lower = (value: string): string => value.toLowerCase();

const sameAddress = (a: string, b: string): boolean => lower(a) === lower(b);

function treeOf(value: unknown): RuleTree | null {
  if (!isRecord(value)) {
    return null;
  }
  const op =
    value["op"] ??
    ["member", "all", "any", "atLeast"].find((key) =>
      Object.hasOwn(value, key)
    );
  if (op !== "member" && op !== "all" && op !== "any" && op !== "atLeast") {
    return null;
  }
  const children = value["of"] ?? value[op];
  const of = Array.isArray(children) ? children.map(treeOf) : [];
  const k = value["k"] ?? value["atLeast"];
  if (!of.every((node): node is RuleTree => node !== null)) return null;
  return {
    op,
    member: typeof value["member"] === "number" ? value["member"] : undefined,
    k: typeof k === "number" ? k : undefined,
    of,
  };
}

/** Whether the members in `set` meet a rule's tree. */
function meets(tree: RuleTree, set: ReadonlySet<number>): boolean {
  if (tree.op === "member") {
    return tree.member !== undefined && set.has(tree.member);
  }
  const of = tree.of ?? [];
  const met = of.filter((node) => meets(node, set)).length;
  if (tree.op === "all") {
    return of.length > 0 && met === of.length;
  }
  if (tree.op === "any") {
    return met >= 1;
  }
  return tree.k !== undefined && tree.k > 0 && met >= tree.k;
}

/** The identity's rules from `GET /v1/policy/{p}`'s answer. */
export function identityRulesOf(answer: unknown): PtdhIdentityRules | null {
  const policy = isRecord(answer) ? answer["policy"] : null;
  if (!isRecord(policy)) {
    return null;
  }
  const members = (Array.isArray(policy["members"]) ? policy["members"] : [])
    .filter(isRecord)
    .flatMap((member, position) =>
      typeof member["address"] === "string"
        ? [
            {
              address: lower(member["address"]),
              index:
                typeof member["index"] === "number"
                  ? member["index"]
                  : position,
              bound: member["bound"] === true,
            },
          ]
        : []
    );
  const rule = (Array.isArray(policy["rules"]) ? policy["rules"] : [])
    .filter(isRecord)
    .find((item) => item["class"] === "money");
  return {
    members,
    money: rule
      ? {
          alone: Array.isArray(rule["alone"])
            ? rule["alone"].filter(
                (index): index is number => typeof index === "number"
              )
            : null,
          tree: treeOf(rule["tree"]),
        }
      : null,
  };
}

/** The wallet endpoint returns a separate tree for each rule class. */
export function walletRulesOf(
  answer: unknown,
  wallet: string
): PtdhWalletRules | null {
  if (!isRecord(answer) || !isRecord(answer["policy"])) return null;
  const policy = answer["policy"];
  const members: unknown[] = Array.isArray(policy["members"])
    ? policy["members"]
    : [];
  const own = members.findIndex(
    (member) =>
      isRecord(member) &&
      typeof member["address"] === "string" &&
      sameAddress(member["address"], wallet)
  );
  const entry = members[own];
  const ownKind = isRecord(entry) ? entry["kind"] : null;
  const rules = policy["rules"];
  const alone = (key: string) => {
    const tree = isRecord(rules) ? treeOf(rules[key]) : null;
    return tree !== null && meets(tree, new Set([own]));
  };
  return {
    own,
    ownKind,
    policyAlone: alone("policy"),
    everydayAlone:
      alone("money") || (answer["lock"] === null && alone("everyday")),
  };
}

/**
 * The reads these checks rest on, at the head: the rule version, the
 * identity's rules and the wallet's own. A read that fails, or a policy
 * route that finds no identity, is "unread": nothing is signed on it.
 */
export async function readPtdhSigning(
  principalId: Hex,
  wallet: Hex,
  signal?: AbortSignal
): Promise<PtdhSigningFacts> {
  const head = { at: "head" } as const;
  const [status, policy, own] = await Promise.all([
    chainGateway.getStatus(signal).catch(() => null),
    chainGatewayGet<unknown>(`/v1/policy/${lower(principalId)}`, {
      signal,
      query: head,
      nullOn404: true,
    }).catch(() => null),
    chainGatewayGet<unknown>(`/v1/wallets/${lower(wallet)}`, {
      signal,
      query: head,
      nullOn404: true,
    }).then(
      (answer) => ({ answer }),
      () => null
    ),
  ]);
  const ruleVersion =
    typeof status?.ruleVersion === "number" &&
    Number.isSafeInteger(status.ruleVersion) &&
    status.ruleVersion > 0 &&
    (!("ready" in status) || status.ready === true)
      ? status.ruleVersion
      : null;
  return {
    ruleVersion,
    // The policy route answers a 404 only for an id with no identity.
    identityRules:
      isRecord(policy) &&
      policy["account"] === lower(principalId) &&
      (policy["policy"] === null || isRecord(policy["policy"]))
        ? identityRulesOf(policy)
        : "unread",
    walletRules: signingWalletRules(own, wallet),
  };
}

function signingWalletRules(
  own: { answer: unknown } | null,
  wallet: Hex
): PtdhSigningFacts["walletRules"] {
  if (own === null) return "unread";
  if (own.answer === null) return null;
  if (!isRecord(own.answer) || own.answer["wallet"] !== lower(wallet))
    return "unread";
  return walletRulesOf(own.answer, wallet) ?? "unread";
}

/** Whether the connected wallet meets the money rule on its own. */
function meetsMoneyAlone(
  rules: PtdhIdentityRules,
  money: NonNullable<PtdhIdentityRules["money"]>,
  address: string
): boolean {
  const member = rules.members.find((item) =>
    sameAddress(item.address, address)
  );
  if (!member?.bound) {
    return false;
  }
  if (money.alone !== null) {
    return money.alone.includes(member.index);
  }
  return money.tree !== null && meets(money.tree, new Set([member.index]));
}

function identityStop(
  rules: PtdhIdentityRules | null | "unread",
  ruleVersion: number | null,
  wallet: string
): PtdhSignStop | null {
  if (rules === "unread") {
    return { kind: "unread" };
  }
  if (rules === null) {
    return null;
  }
  if (ruleVersion === null) {
    return { kind: "unread" };
  }
  if (ruleVersion < PTDH_RULES_FROM) {
    return null;
  }
  const { money } = rules;
  if (money === null) {
    return { kind: "identityNoRule" };
  }
  if (meetsMoneyAlone(rules, money, wallet)) {
    return null;
  }
  const alone = rules.members
    .filter(
      (member) =>
        !sameAddress(member.address, wallet) &&
        meetsMoneyAlone(rules, money, member.address)
    )
    .map((member) => member.address);
  return { kind: "identityRules", alone };
}

function walletStop(
  op: PtdhWriteOp,
  rules: PtdhWalletRules | null | "unread",
  ruleVersion: number | null
): PtdhSignStop | null {
  if (rules === "unread") {
    return { kind: "unread" };
  }
  if (rules === null) {
    return null;
  }
  if (rules.own < 0 || !SIGNING_KINDS.has(rules.ownKind))
    return { kind: "walletRules" };
  if (ruleVersion !== null && ruleVersion >= PTDH_RULES_FROM) {
    if (op === "PTDH_REVOKE") return null;
    if (op === "PTDH_RATE")
      return rules.everydayAlone ? null : { kind: "walletRules" };
  }
  return rules.policyAlone ? null : { kind: "walletRules" };
}

/**
 * Why `wallet` can't sign `op` alone for its identity, or null when it can.
 * Ending a proxy isn't governed by the identity's rules.
 */
export function ptdhSignStop(
  op: PtdhWriteOp,
  facts: PtdhSigningFacts,
  wallet: string
): PtdhSignStop | null {
  if (facts.ruleVersion === null || facts.identityRules === "unread")
    return { kind: "unread" };
  const identity =
    op === "PTDH_REVOKE" || op === "PTDH_RATE"
      ? null
      : identityStop(facts.identityRules, facts.ruleVersion, wallet);
  return identity ?? walletStop(op, facts.walletRules, facts.ruleVersion);
}
