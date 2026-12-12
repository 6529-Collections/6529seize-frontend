import type { Hex } from "viem";
import { ASSET_6529_ID } from "@/lib/chain/codec/rules";
import {
  chainGateway,
  chainGatewayGet,
  type ChainIdentity,
  type ChainIdentityControl,
} from "@/lib/chain-identity/gateway";
import {
  keyAuthAtKey,
  keyAuthKey,
  validatorAuthKey,
  validatorCode,
} from "./validatorKeys";

/**
 * The identity page's reads of the 6529 chain, through the public gateway.
 * Each read is one GET; none sends a cookie or a login.
 */

const HEAD = { at: "head" } as const;
const DAY_MS = 86_400_000;
/** `KeyAuth.status` of a key that validates today (NAMED). */
const KEY_NAMED = 1;

/** The identity read, with the fields this page uses beyond the shared type. */
export interface ChainIdentityRead extends ChainIdentity {
  readonly createdHeight?: number | null;
  /** The time of the block that created it, in ms; null or absent when the gateway doesn't give it. */
  readonly createdMs?: number | null;
  /** The wallet the identity named to stand for it as a validator. */
  readonly validatorSeat?: {
    readonly account: Hex | null;
    readonly setHeight?: number;
  } | null;
  /** The one wallet that stands for it when it named none. */
  readonly seatDefault?: { readonly account: Hex | null } | null;
  readonly mergedInto?: Hex | null;
  readonly merge?: unknown;
  readonly hasPolicy?: boolean;
}

const lower = (value: string) => value.toLowerCase();

const asNumber = (value: unknown): number | null => {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
};

const asText = (value: unknown): string | null =>
  typeof value === "string" && value !== "" ? value : null;

/**
 * The chain identity of a 6529.io identity: by its primary wallet first,
 * then by its other wallets. Null when none of them is in an identity.
 */
export async function readChainIdentityOf(
  wallets: readonly string[],
  signal?: AbortSignal
): Promise<ChainIdentityRead | null> {
  for (const wallet of wallets) {
    const found = (await chainGateway.getIdentityByWallet(
      lower(wallet) as Hex,
      signal
    )) as ChainIdentityRead | null;
    if (found) {
      return found;
    }
  }
  return null;
}

/**
 * When the identity came onto the 6529 chain, in ms: the identity read's
 * createdMs when it gives one, else the time of the block at its
 * createdHeight, else null and the page leaves the line out.
 *
 * The block read comes second because a gateway keeps only the blocks it
 * saw finalized since it last started. On a gateway that has run for a
 * while, an identity's creation block is often older than that, and the
 * block read answers "not found".
 */
export async function readChainSince(
  identity: ChainIdentityRead,
  signal?: AbortSignal
): Promise<number | null> {
  const created = identity.createdMs;
  if (typeof created === "number" && Number.isFinite(created)) {
    return created;
  }
  const height = identity.createdHeight;
  if (typeof height !== "number" || height <= 0) {
    return null;
  }
  return readBlockTime(height, signal);
}

/**
 * A finalized block's time in ms, or null when the gateway doesn't hold
 * it: it keeps only the blocks it saw finalized since it last started.
 */
export async function readBlockTime(
  height: number,
  signal?: AbortSignal
): Promise<number | null> {
  const block = await chainGatewayGet<{ readonly time?: unknown } | null>(
    `/v1/blocks/${height}`,
    { signal, nullOn404: true }
  );
  return asNumber(block?.time);
}

/** One validator the identity runs. */
interface IdentityValidator {
  readonly code: string;
  readonly wallet: Hex;
  /** Its share of the wallet's validating, in percent. */
  readonly sharePercent: number;
  /** The UTC day it started validating, as ms at that day's start. */
  readonly sinceMs: number | null;
}

interface IdentityValidators {
  /** The wallet that stands for the identity on the 6529 chain. */
  readonly standsFor: Hex | null;
  readonly validators: readonly IdentityValidator[];
}

/**
 * How long a validator stays on the chain's list without a counted vote
 * or a new authorization: the rules' validator lease, 7 days in every
 * rule version so far. The gateway doesn't serve it.
 */
const VALIDATOR_LEASE_MS = 7 * DAY_MS;

/** A whole number above 0, from a number or a decimal string. */
const isPositive = (value: unknown): boolean => {
  if (typeof value === "number") return Number.isFinite(value) && value > 0;
  return (
    typeof value === "string" && /^\d+$/.test(value) && /[1-9]/.test(value)
  );
};

/**
 * Whether a wallet's validator authorization is live on the chain: it
 * names at least one key, it is on the chain's candidate list, it has
 * weight, and its lease hasn't ended (a counted vote, or an authorization,
 * in the last 7 days). When a validator stops, the chain takes it off the
 * list and leaves its keys as they were, so the keys alone don't say it
 * still runs.
 */
function isLiveCandidate(
  fields: Record<string, unknown> | null | undefined,
  now: number
): boolean {
  if (!fields) return false;
  const last = Math.max(
    asNumber(fields["authorizedMs"]) ?? 0,
    asNumber(fields["lastVoteMs"]) ?? 0
  );
  return (
    (asNumber(fields["keys"]) ?? 0) >= 1 &&
    isPositive(fields["candidateAt"]) &&
    isPositive(fields["weight"]) &&
    last + VALIDATOR_LEASE_MS > now
  );
}

async function readWalletValidators(
  wallet: Hex,
  now: number,
  signal?: AbortSignal
): Promise<IdentityValidator[]> {
  const auth = await chainGateway.getState(validatorAuthKey(wallet), signal);
  if (!isLiveCandidate(auth.valueFields, now)) {
    return [];
  }
  const listed = asNumber(auth.valueFields?.["listed"]) ?? 0;
  const indexes = Array.from({ length: Math.min(listed, 32) }, (_, i) => i);
  const keys = await Promise.all(
    indexes.map(async (index) => {
      const at = await chainGateway.getState(
        keyAuthAtKey(wallet, index),
        signal
      );
      const keyId = asText(at.valueFields?.["keyId"]);
      if (!keyId) {
        return null;
      }
      const key = await chainGateway.getState(keyAuthKey(keyId), signal);
      const fields = key.valueFields;
      const code = validatorCode(fields?.["pubkey"]);
      if (!fields || !code || asNumber(fields["status"]) !== KEY_NAMED) {
        return null;
      }
      const share = asNumber(fields["share"]) ?? 0;
      const day = asNumber(fields["changedDay"]);
      return {
        code,
        wallet,
        sharePercent: Math.round(share) / 100,
        sinceMs: day === null ? null : day * DAY_MS,
      } satisfies IdentityValidator;
    })
  );
  return keys.filter((key): key is IdentityValidator => key !== null);
}

/**
 * The validators an identity runs: the named keys of each of its wallets
 * that is live on the chain's validator list, and the wallet that stands
 * for it (the one it named, else the chain's single default, else the one
 * wallet that has validators). `now` is the time the lease is checked at.
 */
export async function readIdentityValidators(
  identity: ChainIdentityRead,
  signal?: AbortSignal,
  now: number = Date.now()
): Promise<IdentityValidators> {
  const perWallet = await Promise.all(
    identity.wallets.map((wallet) => readWalletValidators(wallet, now, signal))
  );
  const validators = perWallet.flat();
  const withValidators = [...new Set(validators.map((v) => v.wallet))];
  const named =
    identity.validatorSeat?.account ?? identity.seatDefault?.account ?? null;
  const standsFor =
    named ?? (withValidators.length === 1 ? (withValidators[0] ?? null) : null);
  return {
    standsFor: standsFor ? (lower(standsFor) as Hex) : null,
    validators,
  };
}

/** What one wallet holds on the 6529 chain. */
export interface WalletHoldings {
  readonly wallet: Hex;
  /** $fake6529, in whole units with up to 18 decimals, as a decimal string. */
  readonly balance: string;
  /** Other assets made on the chain: their symbol and amount. */
  readonly assets: readonly {
    readonly symbol: string;
    readonly amount: string;
  }[];
  /** 6529 NFT pieces held, and how many works they are of. */
  readonly pieces: number;
  readonly works: number;
  /** $fake6529 sent to it that waits for it to claim. */
  readonly waiting: string;
}

interface AssetRow {
  readonly amount?: unknown;
  readonly kind?: unknown;
  readonly symbol?: unknown;
  readonly decimals?: unknown;
}

/** A base-unit integer as a decimal string with `decimals` places, trimmed. */
export function unitsToDecimal(raw: unknown, decimals: number): string {
  const text =
    typeof raw === "string" || typeof raw === "number" ? `${raw}` : "";
  if (!/^\d+$/.test(text)) {
    return "0";
  }
  if (decimals <= 0) {
    return text.replace(/^0+(?=\d)/, "");
  }
  const padded = text.padStart(decimals + 1, "0");
  const whole = padded.slice(0, -decimals).replace(/^0+(?=\d)/, "");
  const fraction = padded.slice(-decimals).replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

/** The currency's kind among a wallet's assets. */
const KIND_CURRENCY = 1;

interface HoldingRow {
  readonly workId?: unknown;
  readonly quantity?: unknown;
}

/** Rows asked for in one page of a wallet's holdings. */
const HOLDINGS_PAGE = 1000;
/** Pages read before giving up: 20,000 rows, far past any wallet today. */
const HOLDINGS_PAGES = 20;

/**
 * Every row of a wallet's holdings. A page says whether there are `more`
 * and where the `next` one starts. A count from part of the rows would be
 * wrong, so a list longer than the cap, or one that says there are more
 * without moving on, fails the read.
 */
async function readAllHoldings(
  address: Hex,
  signal?: AbortSignal
): Promise<readonly HoldingRow[]> {
  const rows: HoldingRow[] = [];
  let after: string | undefined;
  for (let page = 0; page < HOLDINGS_PAGES; page += 1) {
    const answer = await chainGatewayGet<{
      readonly holdings?: readonly HoldingRow[];
      readonly more?: unknown;
      readonly next?: unknown;
    } | null>(`/v1/holdings/by-wallet/${address}`, {
      signal,
      query: { ...HEAD, limit: HOLDINGS_PAGE, after },
      nullOn404: true,
    });
    rows.push(...(answer?.holdings ?? []));
    if (answer?.more !== true) {
      return rows;
    }
    const next = asText(answer.next);
    if (next === null || next === after) {
      throw new Error(
        "The 6529 Network said this wallet holds more NFTs but gave no next page."
      );
    }
    after = next;
  }
  throw new Error("This wallet holds more NFTs than this page reads.");
}

export async function readWalletHoldings(
  wallet: Hex,
  signal?: AbortSignal
): Promise<WalletHoldings> {
  const address = lower(wallet) as Hex;
  const [assets, pieceRows, held] = await Promise.all([
    chainGatewayGet<readonly AssetRow[] | null>(
      `/v1/assets/by-wallet/${address}`,
      { signal, query: { ...HEAD, limit: 100 }, nullOn404: true }
    ),
    readAllHoldings(address, signal),
    readHeld(address, signal),
  ]);
  const rows: readonly AssetRow[] = assets ?? [];
  const currency = rows.find((row) => asNumber(row.kind) === KIND_CURRENCY);
  const others = rows
    .filter((row) => row !== currency && asText(row.symbol) !== null)
    .map((row) => ({
      symbol: asText(row.symbol) ?? "",
      amount: unitsToDecimal(row.amount, asNumber(row.decimals) ?? 0),
    }));
  return {
    wallet: address,
    balance: unitsToDecimal(currency?.amount ?? "0", 18),
    assets: others,
    pieces: pieceRows.reduce(
      (sum, row) => sum + (asNumber(row.quantity) ?? 0),
      0
    ),
    works: new Set(pieceRows.map((row) => asText(row.workId))).size,
    waiting: held,
  };
}

/** The $fake6529 waiting for `wallet` to claim, as a decimal string. */
async function readHeld(wallet: Hex, signal?: AbortSignal): Promise<string> {
  const held = await chainGatewayGet<{
    readonly waitingForYou?: readonly { readonly amount?: unknown }[];
  } | null>(`/v1/held/${wallet}`, { signal, query: HEAD, nullOn404: true });
  const total = (held?.waitingForYou ?? []).reduce((sum, row) => {
    const amount = typeof row.amount === "string" ? row.amount : "";
    return /^\d+$/.test(amount) ? sum + BigInt(amount) : sum;
  }, 0n);
  return unitsToDecimal(total.toString(), 18);
}

/** A wallet's own rules on the 6529 chain, shown read-only here. */
export interface WalletRules {
  readonly wallet: string;
  /** What it can send a day; null: it has no rules of its own. */
  readonly dailyLimit: string | null;
  /** Whether a recovery code can replace its key. */
  readonly recovery: boolean;
  /** How many recovery contacts it has. */
  readonly contacts: number;
}

/** A rule's class that recovers the wallet (RECOVERY). */
const RULE_RECOVERY = 3;
/** Member kinds that are recovery contacts (HELPER, HELPER_ACCOUNT). */
const CONTACT_KINDS = new Set([3, 4]);

export async function readWalletRules(
  wallet: string,
  signal?: AbortSignal
): Promise<WalletRules> {
  const read = await chainGatewayGet<{
    readonly policy?: {
      readonly members?: readonly { readonly kind?: unknown }[];
      readonly nodes?: readonly { readonly class?: unknown }[];
      readonly dailyLimit?: unknown;
    } | null;
  } | null>(`/v1/wallets/${lower(wallet)}`, {
    signal,
    query: HEAD,
    nullOn404: true,
  });
  const policy = read?.policy ?? null;
  if (!policy) {
    return { wallet, dailyLimit: null, recovery: false, contacts: 0 };
  }
  const limit = asText(policy.dailyLimit) ?? asNumber(policy.dailyLimit);
  return {
    wallet,
    dailyLimit: limit === null ? null : unitsToDecimal(String(limit), 18),
    recovery: (policy.nodes ?? []).some(
      (node) => asNumber(node.class) === RULE_RECOVERY
    ),
    contacts: (policy.members ?? []).filter((member) =>
      CONTACT_KINDS.has(asNumber(member.kind) ?? 0)
    ).length,
  };
}

/** A shared wallet's payment that waits for this identity's approval. */
export interface WaitingApproval {
  readonly sharedWallet: Hex;
  /** The shared wallet's handle on the 6529 chain; null when it has none. */
  readonly sharedHandle: string | null;
  readonly proposalId: string;
  /** How many of the shared wallet's members have approved so far. */
  readonly approvedSoFar: number;
  /** The payment's $fake6529, as a decimal string; null when unread. */
  readonly amount: string | null;
  /** Who the payment goes to; null when unread. */
  readonly recipient: PaymentRecipient | null;
}

/** Who a payment goes to: a wallet, or an identity on the 6529 chain. */
type PaymentRecipient =
  | { readonly kind: "wallet"; readonly wallet: Hex }
  | { readonly kind: "identity" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/**
 * A payment's recipient from its action's `to`: a wallet's address, or
 * an identity's account. Never the action's `recipient`, a 32-byte word
 * that would show a wallet with its zero padding.
 */
function recipientOf(to: unknown): PaymentRecipient | null {
  if (!isRecord(to)) return null;
  if (to["kind"] === "address") {
    const address = asText(to["address"]);
    return address && /^0x[0-9a-f]{40}$/i.test(address)
      ? { kind: "wallet", wallet: lower(address) as Hex }
      : null;
  }
  if (to["kind"] === "account") {
    return /^0x[0-9a-f]{64}$/i.test(asText(to["account"]) ?? "")
      ? { kind: "identity" }
      : null;
  }
  return null;
}

/**
 * A payment's amount and recipient from the action on its list row. The
 * amount counts only in the chain's currency, $fake6529; anything not
 * readable leaves that part out, and the row shows without it.
 */
function paymentOf(action: unknown): {
  amount: string | null;
  recipient: PaymentRecipient | null;
} {
  if (!isRecord(action)) return { amount: null, recipient: null };
  const asset = asText(action["assetId"]);
  const units = action["amount"];
  const inCurrency =
    asset !== null && asset.toLowerCase() === ASSET_6529_ID.toLowerCase();
  return {
    amount:
      inCurrency && typeof units === "string" && /^\d+$/.test(units)
        ? unitsToDecimal(units, 18)
        : null,
    recipient: recipientOf(action["to"]),
  };
}

/** One member of a shared wallet in a payment's read, and whether it approved. */
function membersOf(
  proposal: unknown
): { address: string; approved: boolean }[] {
  if (!isRecord(proposal) || !Array.isArray(proposal["members"])) return [];
  return proposal["members"].filter(isRecord).map((member) => ({
    address: (asText(member["address"]) ?? "").toLowerCase(),
    approved: member["approved"] === true,
  }));
}

/**
 * The payments of the shared wallets `wallet` is a member of that wait
 * for your approval: the list and the payment's own read say it still
 * takes approvals, and none of `yourWallets` has approved it yet. A
 * payment whose own read isn't found is left out.
 */
export async function readWaitingApprovals(
  wallet: Hex,
  signal?: AbortSignal,
  yourWallets: readonly string[] = [wallet]
): Promise<WaitingApproval[]> {
  const mine = new Set(yourWallets.map(lower));
  // What the chain says of the wallet, and the accounts whose signing
  // rules name it: { wallet, proven, boundTo, accounts: [...] }.
  const memberships = await chainGatewayGet<{
    readonly accounts?: readonly {
      readonly account?: unknown;
      readonly kind?: unknown;
      readonly handle?: unknown;
      readonly member?: unknown;
    }[];
  } | null>(`/v1/policy/by-member/${lower(wallet)}`, {
    signal,
    query: HEAD,
    nullOn404: true,
  });
  const shared = (memberships?.accounts ?? []).flatMap((row) => {
    const account = asText(row.account);
    return row.kind === "shared" && row.member === true && account
      ? [{ account, handle: asText(row.handle) }]
      : [];
  });
  const lists = await Promise.all(
    shared.map(async ({ account, handle }) => {
      const proposals = await chainGatewayGet<
        | readonly {
            readonly proposalId?: unknown;
            readonly takesApprovals?: unknown;
            readonly memberApprovals?: unknown;
            readonly action?: unknown;
          }[]
        | null
      >(`/v1/shared/${lower(account)}/proposals`, {
        signal,
        query: HEAD,
        nullOn404: true,
      });
      const open = (proposals ?? []).filter(
        (row) => row.takesApprovals === true
      );
      const rows = await Promise.all(
        open.map(async (row): Promise<WaitingApproval | null> => {
          const proposalId = asText(row.proposalId);
          if (!proposalId) return null;
          const proposal = await chainGatewayGet<unknown>(
            `/v1/proposal/${lower(proposalId)}`,
            { signal, query: HEAD, nullOn404: true }
          );
          // A payment that closed after the list was read is left out too.
          if (!isRecord(proposal) || proposal["takesApprovals"] === false) {
            return null;
          }
          const approvedByYou = membersOf(proposal).some(
            (member) => member.approved && mine.has(member.address)
          );
          if (approvedByYou) return null;
          return {
            sharedWallet: lower(account) as Hex,
            sharedHandle: handle,
            proposalId: lower(proposalId),
            // From the same read as the approvals above.
            approvedSoFar:
              asNumber(proposal["memberApprovals"]) ??
              asNumber(row.memberApprovals) ??
              0,
            ...paymentOf(row.action),
          };
        })
      );
      return rows.filter((row): row is WaitingApproval => row !== null);
    })
  );
  return lists.flat();
}

/**
 * Who must sign for the identity, as its rules for money and for changing
 * it both say: all of its n wallets, at least k of them, any one of them,
 * or something the page doesn't word (time, weight or nested rules, or
 * rules that differ between the two).
 */
export type SigningRule =
  | { readonly kind: "all" | "any"; readonly n: number }
  | { readonly kind: "atLeast"; readonly k: number; readonly n: number }
  | { readonly kind: "other" };

const OTHER_RULE: SigningRule = { kind: "other" };

/** One rule's tree, as the chain gives it, when it is a plain one. */
function ruleOf(tree: unknown): SigningRule {
  if (isRecord(tree) && tree["op"] === "member") {
    return { kind: "all", n: 1 };
  }
  if (!isRecord(tree) || !Array.isArray(tree["of"])) return OTHER_RULE;
  const of: unknown[] = tree["of"];
  const n = of.length;
  if (n === 0 || !of.every((x) => isRecord(x) && x["op"] === "member")) {
    return OTHER_RULE;
  }
  if (tree["op"] === "all" || tree["op"] === "any") {
    return { kind: tree["op"], n };
  }
  const k = asNumber(tree["k"]);
  if (tree["op"] === "atLeast" && k !== null && k >= 1 && k <= n) {
    return { kind: "atLeast", k, n };
  }
  return OTHER_RULE;
}

/** The members a plain rule's tree names, sorted: their order doesn't count. */
function membersNamed(tree: unknown): string[] {
  if (!isRecord(tree)) return [];
  const of: unknown[] = Array.isArray(tree["of"]) ? tree["of"] : [];
  const nodes = tree["op"] === "member" ? [tree] : of;
  return nodes
    .filter(isRecord)
    .map((node) => JSON.stringify(node["member"] ?? null))
    .sort((a, b) => a.localeCompare(b));
}

/**
 * The identity's signing rule from its policy's rules (one per class:
 * money, policy, recovery). Money and policy must say the same, of the
 * same wallets.
 */
function signingRuleOf(rules: unknown): SigningRule {
  if (!Array.isArray(rules)) return OTHER_RULE;
  const words = rules
    .filter(isRecord)
    .filter((rule) => rule["class"] === "money" || rule["class"] === "policy")
    .map((rule) => ({
      rule: ruleOf(rule["tree"]),
      named: membersNamed(rule["tree"]),
    }));
  const first = words[0];
  if (!first) return OTHER_RULE;
  const same = words.every(
    (word) => JSON.stringify(word) === JSON.stringify(first)
  );
  return same ? first.rule : OTHER_RULE;
}

/** The identity's control, as the Control tab shows it. */
export interface IdentityControlRead {
  readonly control: ChainIdentityControl | null;
  /** Its signing rules: who must sign, and whether recovery is set. */
  readonly rules: {
    readonly signing: SigningRule;
    readonly recovery: boolean;
  } | null;
  /** Whether the policy route gives a policy in force. */
  readonly rulesInForce: boolean;
  /**
   * Its devices: session keys that act for it, and those with Auto-approve;
   * null when the keys read failed, which leaves the rest of this read.
   */
  readonly devices: number | null;
  readonly autoApprove: number | null;
  /**
   * The wallets that approve a new wallet by themselves under the
   * identity's policy: bound members that meet its policy rule alone.
   * Empty with no policy.
   */
  readonly joinsAlone: readonly string[];
  /** The members the policy in force names, and whether each is bound. */
  readonly policyMembers: readonly PolicyMember[];
  /** The members a waiting change to the policy names. */
  readonly waitingNames: readonly string[];
}

/** A member of a policy, by address, and whether it is bound. */
export interface PolicyMember {
  readonly address: string;
  readonly bound: boolean;
}

/** A policy's members, as the policy route gives them. */
function policyMembersOf(policy: unknown): readonly PolicyMember[] {
  if (!isRecord(policy) || !Array.isArray(policy["members"])) return [];
  return policy["members"].filter(isRecord).flatMap((member) => {
    const address = asText(member["address"]);
    return address
      ? [{ address: address.toLowerCase(), bound: member["bound"] === true }]
      : [];
  });
}

/**
 * The bound members that meet the policy's rule for policy changes, a
 * join among them, alone, while that rule signs directly.
 */
function joinsAloneOf(policy: unknown): readonly string[] {
  if (!isRecord(policy) || !Array.isArray(policy["members"])) return [];
  const rule = (Array.isArray(policy["rules"]) ? policy["rules"] : [])
    .filter(isRecord)
    .find((item) => item["class"] === "policy");
  if (rule?.["direct"] !== true || !Array.isArray(rule["alone"])) {
    return [];
  }
  const alone = new Set(rule["alone"]);
  return policy["members"].filter(isRecord).flatMap((member, position) => {
    const index =
      typeof member["index"] === "number" ? member["index"] : position;
    const address = asText(member["address"]);
    return alone.has(index) && member["bound"] === true && address
      ? [address.toLowerCase()]
      : [];
  });
}

export async function readIdentityControl(
  principalId: Hex,
  signal?: AbortSignal
): Promise<IdentityControlRead> {
  const p = lower(principalId);
  const [control, policy, keys] = await Promise.all([
    chainGateway.getIdentityControl(principalId, signal),
    chainGatewayGet<{
      readonly policy?: {
        readonly rules?: unknown;
        readonly recovery?: unknown;
      } | null;
      readonly pending?: unknown;
    } | null>(`/v1/policy/${p}`, { signal, query: HEAD, nullOn404: true }),
    chainGatewayGet<{
      readonly keys?: readonly {
        readonly status?: unknown;
        readonly grant?: { readonly live?: unknown } | null;
      }[];
    } | null>(`/v1/identities/${p}/keys`, {
      signal,
      query: HEAD,
      nullOn404: true,
    })
      // A failed keys read leaves the signing rules read: the devices
      // show as unread on their own.
      .then(
        (answer) => ({ answer }),
        () => null
      ),
  ]);
  // The chain answers the policy route with a 404 only for an id with no
  // identity: on an identity's page that read is unread, not "no rules",
  // and the read fails so that it is asked again.
  if (policy === null) {
    throw new Error("The policy read found no identity.");
  }
  const active =
    keys === null
      ? null
      : (keys.answer?.keys ?? []).filter((key) => key.status === "active");
  return {
    control,
    rules: policy.policy
      ? {
          signing: signingRuleOf(policy.policy.rules),
          recovery: policy.policy.recovery === true,
        }
      : null,
    rulesInForce: isRecord(policy.policy),
    devices: active?.length ?? null,
    autoApprove:
      active === null
        ? null
        : active.filter((key) => key.grant?.live === true).length,
    joinsAlone: joinsAloneOf(policy.policy),
    policyMembers: policyMembersOf(policy.policy),
    waitingNames: policyMembersOf(
      isRecord(policy.pending) ? policy.pending["policy"] : null
    ).map((member) => member.address),
  };
}

/** What the identity made on the 6529 chain: works and collections. */
export async function readMade(
  principalId: Hex,
  signal?: AbortSignal
): Promise<{ readonly works: number; readonly collections: number }> {
  const p = lower(principalId);
  const [works, collections] = await Promise.all([
    chainGatewayGet<{ readonly works?: readonly unknown[] } | null>(
      `/v1/works/by-identity/${p}`,
      { signal, query: HEAD, nullOn404: true }
    ),
    chainGatewayGet<{ readonly collections?: readonly unknown[] } | null>(
      `/v1/collections/by-identity/${p}`,
      { signal, query: HEAD, nullOn404: true }
    ),
  ]);
  return {
    works: works?.works?.length ?? 0,
    collections: collections?.collections?.length ?? 0,
  };
}
