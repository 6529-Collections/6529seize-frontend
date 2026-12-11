import type { MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/transactions";

/**
 * The Transactions page's rows: every operation the chain runs, grouped as
 * the 6529 validator app's Transactions page groups them (transactions.js
 * and its families), one line each. A row shows only while GET /v1/ops
 * lists its operation. Each row opens a screen here, links to the page on
 * 6529.io that makes the change, or says where it is done instead, with no
 * button.
 */

export type RowWhere =
  | { readonly kind: "screen"; readonly href: string }
  | { readonly kind: "link"; readonly href: string }
  | { readonly kind: "onPages" }
  | { readonly kind: "coming" }
  | { readonly kind: "validatorApp" };

export interface TxRow {
  readonly id: string;
  /** The operation it needs, by the name GET /v1/ops lists. */
  readonly op: string;
  readonly name: MessageKey;
  readonly line: MessageKey;
  readonly where: RowWhere;
}

export interface TxGroup {
  readonly id: string;
  readonly label: MessageKey;
  readonly rows: readonly TxRow[];
}

const screen = (href: string): RowWhere => ({ kind: "screen", href });
const link = (href: string): RowWhere => ({ kind: "link", href });
/** Done on each identity's own page, so no one link serves. */
const ON_PAGES: RowWhere = { kind: "onPages" };
const COMING: RowWhere = { kind: "coming" };
const APP: RowWhere = { kind: "validatorApp" };

const IDENTITY_PAGE = "/network/identity";
const WAVES = "/waves";

const row = (
  group: string,
  id: string,
  op: string,
  where: RowWhere
): TxRow => ({
  id,
  op,
  name: `transactions.rows.${group}.${id}.name` as MessageKey,
  line: `transactions.rows.${group}.${id}.line` as MessageKey,
  where,
});

const group = (id: string, rows: readonly TxRow[]): TxGroup => ({
  id,
  label: `transactions.groups.${id}` as MessageKey,
  rows,
});

export const TX_GROUPS: readonly TxGroup[] = [
  group("money", [
    row("money", "send", "BALANCE_TRANSFER", screen("/transactions/send")),
    row("money", "claim", "PENDING_CLAIM", screen("/transactions/claim")),
    row("money", "ask", "BALANCE_TRANSFER", screen("/transactions/ask")),
    row("money", "escrowHold", "ESCROW_CREATE", APP),
    row("money", "escrowPrize", "ESCROW_CREATE", APP),
    row("money", "escrowAct", "ESCROW_RELEASE", APP),
    row("money", "sponsor", "FEE_SPONSOR_SET", APP),
    row("money", "sponsorEnd", "FEE_SPONSOR_REVOKE", APP),
    row("money", "cancel", "NONCE_SKIP", APP),
  ]),
  group("identity", [
    row("identity", "create", "IDENTITY_CREATE", link(IDENTITY_PAGE)),
    row("identity", "handle", "HANDLE_CLAIM", link(IDENTITY_PAGE)),
    row("identity", "edit", "PROFILE_REPLACE", link(IDENTITY_PAGE)),
    row("identity", "join", "IDENTITY_JOIN", link(IDENTITY_PAGE)),
    row("identity", "remove", "IDENTITY_REMOVE", link(IDENTITY_PAGE)),
    row("identity", "delegate", "DELEGATION_SET", link(IDENTITY_PAGE)),
    row("identity", "detail", "PROFILE_STATEMENT_SET", APP),
    row("identity", "merge", "IDENTITY_MERGE", APP),
    row("identity", "release", "HANDLE_RELEASE", APP),
    row("identity", "renounce", "DELEGATION_RENOUNCE", APP),
  ]),
  group("votes", [
    row("votes", "rate", "RATING_SET", ON_PAGES),
    row("votes", "vote", "VOTE_SET", link(WAVES)),
    row("votes", "entry", "SUBMISSION_CREATE", link(WAVES)),
    row("votes", "settle", "SETTLEMENT_REQUEST", APP),
  ]),
  group("tdh", [
    row("tdh", "grant", "PTDH_GRANT", link("/network/proxy-tdh")),
    row("tdh", "revoke", "PTDH_REVOKE", link("/network/proxy-tdh")),
    row("tdh", "rate", "PTDH_RATE", APP),
  ]),
  group("validators", [
    row("validators", "enroll", "VALIDATOR_ENROLL", APP),
    row("validators", "seat", "VALIDATOR_SEAT_SET", APP),
    row("validators", "exit", "VALIDATOR_EXIT", APP),
  ]),
  group("wallet", [
    row("wallet", "lock", "WALLET_LOCK", APP),
    row("wallet", "rules", "POLICY_SET", APP),
    row("wallet", "shared", "SHARED_CREATE", APP),
    row("wallet", "recovery", "RECOVERY_START", APP),
  ]),
  group("assets", [
    row("assets", "nftSend", "NFT_TRANSFER", APP),
    row("assets", "nftClaim", "RECEIPT_ACCEPT", APP),
    row("assets", "work", "WORK_CREATE", APP),
    row("assets", "mint", "NFT_MINT", APP),
    row("assets", "sell", "ORDER_CREATE", APP),
    row("assets", "buy", "ORDER_FILL", APP),
  ]),
  group("ai", [
    row("ai", "pay", "CHANNEL_OPEN", COMING),
    row("ai", "provider", "PROVIDER_REGISTER", APP),
    row("ai", "model", "MODEL_REGISTER", APP),
  ]),
];

/** The groups with only the rows whose operation the chain runs now. */
export function runningGroups(
  names: ReadonlySet<string>,
  groups: readonly TxGroup[] = TX_GROUPS
): TxGroup[] {
  return groups
    .map((g) => ({ ...g, rows: g.rows.filter((r) => names.has(r.op)) }))
    .filter((g) => g.rows.length > 0);
}

/**
 * The groups the page offers: the running rows, without Claim where the
 * chain holds no transfers now (`holdsNow` false; null when unread).
 */
export function offeredGroups(
  names: ReadonlySet<string>,
  holdsNow: boolean | null
): TxGroup[] {
  if (holdsNow !== false) {
    return runningGroups(names);
  }
  const running = new Set(names);
  running.delete("PENDING_CLAIM");
  return runningGroups(running);
}
