import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

/**
 * The Transactions page's rows, built from the chain's own list of the
 * operations it runs (GET /v1/ops), as the 6529 validator app's
 * Transactions page builds its entries (transactions.js pageGroups): every
 * operation the list names gets its rows, grouped by what it changes, one
 * line each, and an operation this page has no row for still gets one
 * plain line under "Other transactions", so a new one never disappears.
 * Each row opens a screen here, links to the page on 6529.io that makes the
 * change, or says where it is made instead: in the 6529 validator app, by
 * the validators themselves, or nowhere on 6529.io yet.
 */

export type RowWhere =
  | { readonly kind: "screen"; readonly href: string }
  | { readonly kind: "link"; readonly href: string }
  | { readonly kind: "onPages" }
  | { readonly kind: "coming" }
  | { readonly kind: "validatorApp" }
  | { readonly kind: "validators" }
  | { readonly kind: "notYet" };

export interface TxRow {
  readonly id: string;
  /** The operation it needs, by the name GET /v1/ops lists. */
  readonly op: string;
  readonly name: MessageKey;
  readonly line: MessageKey;
  /** The values the name takes: an operation with no row of its own. */
  readonly values?: Readonly<Record<string, string>>;
  readonly where: RowWhere;
}

interface TxGroup {
  readonly id: string;
  readonly label: MessageKey;
  readonly rows: readonly TxRow[];
}

const screen = (href: string): RowWhere => ({ kind: "screen", href });
const link = (href: string): RowWhere => ({ kind: "link", href });
/** Done on each identity's own page, so no one link serves. */
const ON_PAGES: RowWhere = { kind: "onPages" };
const COMING: RowWhere = { kind: "coming" };
/** Made in the 6529 validator app, which the row links to (/validator). */
const APP: RowWhere = { kind: "validatorApp" };
/** Sent by the validators that run the network, not by a person's wallet. */
const VALIDATORS: RowWhere = { kind: "validators" };
/** No screen on 6529.io makes it yet. */
const NOT_YET: RowWhere = { kind: "notYet" };

const IDENTITY_PAGE = "/network/identity";
/**
 * A part of /network/identity by its section: with your identity on the
 * chain, it opens your identity page at the tab that holds the section.
 */
const identitySection = (section: string) =>
  link(`${IDENTITY_PAGE}#${section}`);
const PROXY_TDH = "/network/proxy-tdh";
const WAVES = "/waves";

const row = (
  group: string,
  id: string,
  op: string,
  where: RowWhere,
  line: MessageKey = `transactions.rows.${group}.${id}.line` as MessageKey
): TxRow => ({
  id,
  op,
  name: `transactions.rows.${group}.${id}.name` as MessageKey,
  line,
  where,
});

const group = (id: string, rows: readonly TxRow[]): TxGroup => ({
  id,
  label: `transactions.groups.${id}` as MessageKey,
  rows,
});

const TX_GROUPS: readonly TxGroup[] = [
  group("money", [
    row("money", "send", "BALANCE_TRANSFER", screen("/transactions/send")),
    row("money", "claim", "PENDING_CLAIM", screen("/transactions/claim")),
    row("money", "ask", "BALANCE_TRANSFER", screen("/transactions/ask")),
    row("money", "escrowHold", "ESCROW_CREATE", APP),
    row("money", "escrowPrize", "ESCROW_CREATE", APP),
    row("money", "escrowFund", "ESCROW_FUND", APP),
    row("money", "escrowRelease", "ESCROW_RELEASE", APP),
    row("money", "escrowRefund", "ESCROW_REFUND", APP),
    row("money", "escrowCancel", "ESCROW_CANCEL", APP),
    row("money", "sponsor", "FEE_SPONSOR_SET", APP),
    row("money", "sponsorEnd", "FEE_SPONSOR_REVOKE", APP),
    row("money", "delay", "PAYMENT_HOLD", NOT_YET),
    row("money", "awardsHow", "AWARD_DELIVERY_SET", NOT_YET),
    row("money", "awardsClaim", "AWARD_CLAIM", NOT_YET),
    row("money", "cancel", "NONCE_SKIP", APP),
  ]),
  group("identity", [
    row("identity", "create", "IDENTITY_CREATE", link(IDENTITY_PAGE)),
    row(
      "identity",
      "handle",
      "HANDLE_CLAIM",
      identitySection("chain-identity-handle")
    ),
    row(
      "identity",
      "edit",
      "PROFILE_REPLACE",
      identitySection("chain-identity-profile")
    ),
    row(
      "identity",
      "join",
      "IDENTITY_JOIN",
      identitySection("chain-identity-wallets")
    ),
    row(
      "identity",
      "remove",
      "IDENTITY_REMOVE",
      identitySection("chain-identity-wallets")
    ),
    row(
      "identity",
      "delegate",
      "DELEGATION_SET",
      identitySection("chain-identity-delegations")
    ),
    row("identity", "leave", "IDENTITY_EXIT", APP),
    row("identity", "revoke", "DELEGATION_REVOKE", APP),
    row("identity", "manager", "DELEGATION_MANAGER_SET", APP),
    row("identity", "managerEnd", "DELEGATION_MANAGER_REVOKE", APP),
    row("identity", "renounce", "DELEGATION_RENOUNCE", APP),
    row("identity", "detail", "PROFILE_STATEMENT_SET", APP),
    row("identity", "detailRemove", "PROFILE_STATEMENT_REMOVE", APP),
    row("identity", "merge", "IDENTITY_MERGE", APP),
    row("identity", "mergeStep", "IDENTITY_MERGE_STEP", APP),
    row("identity", "release", "HANDLE_RELEASE", APP),
    row("identity", "control", "ACCOUNT_CONTROL_CHANGE", NOT_YET),
    row("identity", "keep", "IDENTITY_KEEP", NOT_YET),
    row("identity", "leaveEarlier", "IDENTITY_LEAVE", NOT_YET),
  ]),
  group("votes", [
    row("votes", "rate", "RATING_SET", ON_PAGES),
    row("votes", "vote", "VOTE_SET", link(WAVES)),
    row("votes", "entry", "SUBMISSION_CREATE", link(WAVES)),
    row("votes", "withdraw", "SUBMISSION_WITHDRAW", link(WAVES)),
    row("votes", "voteRelease", "VOTE_RELEASE", NOT_YET),
    row("votes", "settle", "SETTLEMENT_REQUEST", link(WAVES)),
    row("votes", "ballot", "POLL_BALLOT_SET", link(WAVES)),
    row("votes", "poll", "POLL_CREATE", NOT_YET),
    row("votes", "decision", "DECISION_CREATE", link(WAVES)),
    row("votes", "decisionOpen", "DECISION_OPEN", link(WAVES)),
    row("votes", "pause", "WAVE_PAUSE_SET", link(WAVES)),
    row("votes", "pauseEnd", "WAVE_PAUSE_REMOVE", link(WAVES)),
    row("votes", "decisionArchive", "DECISION_ARCHIVE", link(WAVES)),
    row("votes", "wave", "WAVE_CREATE", link(WAVES)),
    row("votes", "waveRules", "WAVE_POLICY_REPLACE", link(WAVES)),
    row("votes", "waveClose", "WAVE_CLOSE", NOT_YET),
    row("votes", "moderate", "MODERATION_DECIDE", link(WAVES)),
    row("votes", "role", "ROLE_GRANT", NOT_YET),
    row("votes", "roleEnd", "ROLE_REVOKE", NOT_YET),
    row("votes", "group", "GROUP_CREATE", link(WAVES)),
    row("votes", "groupChange", "GROUP_REPLACE", link(WAVES)),
  ]),
  group("tdh", [
    row("tdh", "grant", "PTDH_GRANT", link(PROXY_TDH)),
    row("tdh", "revoke", "PTDH_REVOKE", link(PROXY_TDH)),
    row("tdh", "endDate", "PTDH_END_SET", link(PROXY_TDH)),
    row("tdh", "rate", "PTDH_RATE", link(PROXY_TDH)),
  ]),
  group("wallet", [
    row(
      "wallet",
      "lock",
      "WALLET_LOCK",
      screen("/transactions/do/lock-wallet")
    ),
    row(
      "wallet",
      "rules",
      "POLICY_SET",
      screen("/transactions/do/set-signing-rules")
    ),
    row(
      "wallet",
      "stop",
      "POLICY_CANCEL",
      screen("/transactions/do/cancel-waiting-change")
    ),
    row(
      "wallet",
      "recovery",
      "RECOVERY_START",
      screen("/transactions/do/start-recovery")
    ),
    row(
      "wallet",
      "shared",
      "SHARED_CREATE",
      screen("/transactions/do/create-shared-wallet"),
      "transactions.do.shared.lede"
    ),
    row("wallet", "propose", "PROPOSAL_CREATE", APP),
    row("wallet", "approve", "PROPOSAL_APPROVE", APP),
    row(
      "wallet",
      "execute",
      "PROPOSAL_EXECUTE",
      screen("/transactions/do/carry-out-proposal"),
      "transactions.do.execute.lede"
    ),
    row(
      "wallet",
      "permit",
      "CAPABILITY_GRANT",
      screen("/transactions/do/give-permission")
    ),
    row(
      "wallet",
      "permitAccept",
      "CAPABILITY_ACCEPT",
      screen("/transactions/do/accept-permission")
    ),
    row(
      "wallet",
      "permitEnd",
      "CAPABILITY_REVOKE",
      screen("/transactions/do/end-permission")
    ),
  ]),
  group("assets", [
    row("assets", "nftSend", "NFT_TRANSFER", APP),
    row("assets", "nftClaim", "RECEIPT_ACCEPT", APP),
    row("assets", "sell", "ORDER_CREATE", APP),
    row("assets", "buy", "ORDER_FILL", APP),
    row("assets", "sellCancel", "ORDER_CANCEL", APP),
    row("assets", "nftBurn", "NFT_BURN", screen("/transactions/do/burn-nfts")),
    row("assets", "collection", "COLLECTION_CREATE", APP),
    row("assets", "work", "WORK_CREATE", APP),
    row("assets", "accept", "CREATOR_ACCEPT", APP),
    row("assets", "edition", "CLASS_ADD", APP),
    row("assets", "mint", "NFT_MINT", APP),
    row("assets", "token", "ASSET_CREATE", APP),
    row("assets", "tokenMint", "ASSET_MINT", APP),
    row(
      "assets",
      "tokenBurn",
      "ASSET_BURN",
      screen("/transactions/do/burn-tokens")
    ),
  ]),
  group("ai", [
    row("ai", "pay", "CHANNEL_OPEN", COMING),
    row("ai", "payClaim", "CHANNEL_CLAIM", NOT_YET),
    row("ai", "payClose", "CHANNEL_CLOSE_COOP", NOT_YET),
    row("ai", "provider", "PROVIDER_REGISTER", APP),
    row("ai", "providerChange", "PROVIDER_UPDATE", APP),
    row("ai", "serving", "SERVING_GRANT", APP),
    row("ai", "model", "MODEL_REGISTER", APP),
    row("ai", "modelWithdraw", "MODEL_WITHDRAW", APP),
    row("ai", "champion", "CHAMPION_CREATE", NOT_YET),
    row("ai", "championChange", "CHAMPION_UPDATE", NOT_YET),
    row("ai", "store", "STORE_ROOT_SET", NOT_YET),
  ]),
  group("validators", [
    row("validators", "enroll", "VALIDATOR_ENROLL", APP),
    row("validators", "seat", "VALIDATOR_SEAT_SET", NOT_YET),
    row("validators", "payout", "PAYOUT_SET", NOT_YET),
    row("validators", "exit", "VALIDATOR_EXIT", APP),
    row("validators", "configure", "VALIDATOR_CONFIGURE", VALIDATORS),
    row("validators", "report", "MISBEHAVIOR_SUBMIT", VALIDATORS),
    row("validators", "ethBlock", "EXTERNAL_CHECKPOINT_SUBMIT", VALIDATORS),
    row("validators", "ethProof", "EXTERNAL_INPUT_SUBMIT", VALIDATORS),
    row("validators", "upgrade", "PROTOCOL_UPGRADE_SCHEDULE", VALIDATORS),
    row("validators", "upgradeCancel", "PROTOCOL_UPGRADE_CANCEL", VALIDATORS),
  ]),
];

/** Every operation some row here names. */
const ROW_OPS: ReadonlySet<string> = new Set(
  TX_GROUPS.flatMap((g) => g.rows.map((r) => r.op))
);

/** An operation's name in words: "ESCROW_FUND" as "Escrow fund". */
function nameWords(op: string): string {
  const words = op.toLowerCase().replace(/_/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** One plain line for an operation the page has no row for. */
const otherRow = (op: string): TxRow => ({
  id: op,
  op,
  name: "transactions.rows.other.name",
  line: "transactions.rows.other.line",
  values: { name: nameWords(op) },
  where: NOT_YET,
});

/**
 * The groups for the operations the chain runs now (`names`, from GET
 * /v1/ops): each group with the rows whose operation is listed, then any
 * listed operation no row names, one plain line each, under "Other
 * transactions". Empty groups are left out.
 */
function runningGroups(names: ReadonlySet<string>): TxGroup[] {
  const groups = TX_GROUPS.map((g) => ({
    ...g,
    rows: g.rows.filter((r) => names.has(r.op)),
  }));
  const others = [...names]
    .filter((op) => !ROW_OPS.has(op))
    .sort((a, b) => (a < b ? -1 : Number(a > b)))
    .map(otherRow);
  return [...groups, group("other", others)].filter((g) => g.rows.length > 0);
}

/**
 * The groups the page offers: the running rows, without Claim where the
 * chain holds no transfers now (`holdsNow` false; null when unread).
 */
export function offeredGroups(
  names: ReadonlySet<string>,
  holdsNow: boolean | null
): TxGroup[] {
  const groups = runningGroups(names);
  if (holdsNow !== false) {
    return groups;
  }
  return groups
    .map((g) => ({
      ...g,
      rows: g.rows.filter((r) => !(g.id === "money" && r.id === "claim")),
    }))
    .filter((g) => g.rows.length > 0);
}
