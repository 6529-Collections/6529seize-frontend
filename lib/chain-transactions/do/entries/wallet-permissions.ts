import type { Hex } from "viem";

import "@/i18n/namespaces/transactions";
import { CAPABILITY_GRANT_BODY } from "@/lib/chain/codec/ops";
import {
  CAPABILITY_ACCEPT_BODY,
  CAPABILITY_REVOKE_BODY,
} from "@/lib/chain/codec/walletOps";
import { chainGateway } from "@/lib/chain-identity/gateway";
import { recordKey, wordsFor } from "@/lib/chain-transactions/records";
import {
  capabilityAcceptGuard,
  capabilityGrantGuard,
  capabilityRevokeGuard,
  type GrantOffer,
  type IdentityKeysRead,
  readGrantOffer,
  readIdentityKeys,
  revocableGrants,
} from "@/lib/chain-transactions/wallet/grants";
import { shortAddress } from "@/lib/chain-transactions/wallet/members";
import { wordAddress } from "@/lib/chain-transactions/wallet/policyCheck";

import {
  type DoBody,
  type DoContext,
  type DoEntry,
  doEntry,
  type DoField,
  type DoPickItem,
  type DoSay,
} from "../entry";

import { bodyAs, isWord, said, time, withFixed } from "./wallet-values";

/**
 * The wallet group's /transactions/do screens for an identity's
 * permissions: giving one to a wallet, accepting one, and ending one it
 * gave. The group's list (wallet.ts) adds them.
 */

interface GrantScreenReads {
  readonly keys: IdentityKeysRead | null | "unknown";
  /**
   * The identity's wallets, lowercase, which no permission can go to;
   * "unknown" when they didn't read, so a permission can't be checked.
   */
  readonly wallets: readonly string[] | "unknown";
  readonly currencyAsset: Hex | null;
}

/** An identity's wallets, lowercase; "unknown" when they didn't read. */
const identityWallets = (id: Hex, signal: AbortSignal) =>
  chainGateway
    .getIdentity(id, signal)
    .then((found) => (found?.wallets ?? []).map((w) => w.toLowerCase()))
    .catch(() => "unknown" as const);

async function readGrantScreen(ctx: DoContext): Promise<GrantScreenReads> {
  const { identity, signal } = ctx;
  const [keys, wallets, ops] = await Promise.all([
    identity === null ? null : readIdentityKeys(identity.id, signal),
    identity === null ? [] : identityWallets(identity.id, signal),
    chainGateway.getOps(signal).catch(() => null),
  ]);
  return { keys, wallets, currencyAsset: ops?.currencyAsset ?? null };
}

/** The permission a link names, as the chain holds it. */
interface AcceptReads {
  /** The permission's id, lowercase; null for a link that names none. */
  readonly grantId: Hex | null;
  /** Null for none; "unknown" when it didn't read. */
  readonly grant: GrantOffer | null | "unknown";
  /** The handle of the identity that gave it; null for none or unread. */
  readonly grantorHandle: string | null;
  /** The operations GET /v1/ops lists, by name. */
  readonly listedOps: readonly string[];
  /** The same operations' names, by their codes. */
  readonly opNames: Readonly<Record<number, string>>;
}

async function readAccept(ctx: DoContext): Promise<AcceptReads> {
  const { params, signal } = ctx;
  const grantId = (params["grant"]?.toLowerCase() ?? null) as Hex | null;
  const [grant, ops] = await Promise.all([
    grantId === null ? null : readGrantOffer(grantId, signal),
    chainGateway.getOps(signal).catch(() => null),
  ]);
  const grantorHandle =
    grant === null || grant === "unknown"
      ? null
      : await chainGateway
          .getIdentity(grant.grantor, signal)
          .then((found) => found?.handle ?? null)
          .catch(() => null);
  const listed = ops?.ops ?? [];
  return {
    grantId,
    grant,
    grantorHandle,
    listedOps: listed.map((op) => op.name),
    opNames: Object.fromEntries(listed.map((op) => [op.opType, op.name])),
  };
}

/**
 * The kinds of transaction a permission covers: each one by its record's
 * label, then one line, in plain words, for those the page has no words
 * for, never by their codes.
 */
function kindLines(
  codes: readonly number[],
  opNames: AcceptReads["opNames"]
): DoSay[] {
  const lines: DoSay[] = [];
  let unnamed = 0;
  for (const code of codes) {
    const name = opNames[code] ?? null;
    if (name !== null && wordsFor(name) !== null) {
      lines.push({ words: recordKey(name, "label") });
    } else {
      unnamed += 1;
    }
  }
  if (unnamed === 1) {
    lines.push({ words: "transactions.do.permitAccept.kind.other" });
  } else if (unnamed > 1) {
    lines.push({
      words: "transactions.do.permitAccept.kind.others",
      values: { count: unnamed },
    });
  }
  return lines;
}

/**
 * What a person accepts, kept on screen above the review: who gave the
 * permission, each kind of transaction it covers, and when it starts and
 * ends.
 */
function acceptNotes(reads: AcceptReads): DoSay[] {
  const { grant, grantorHandle } = reads;
  if (grant === null || grant === "unknown") {
    return [];
  }
  const count = grant.ops.length;
  const lines: DoSay[] = [
    {
      words: "transactions.do.permitAccept.from",
      values: { identity: grantorHandle ?? grant.grantor },
    },
    count === 1
      ? { words: "transactions.do.permitAccept.kinds.one" }
      : { words: "transactions.do.permitAccept.kinds", values: { count } },
    ...kindLines(grant.ops, reads.opNames),
  ];
  if (grant.notBefore > Date.now()) {
    lines.push({
      words: "transactions.do.permitAccept.starts",
      values: { time: time(grant.notBefore) },
    });
  }
  lines.push(
    grant.expiresAt > 0
      ? {
          words: "transactions.do.permitAccept.ends",
          values: { time: time(grant.expiresAt) },
        }
      : { words: "transactions.do.permitAccept.noEnd" }
  );
  return lines;
}

/** A fee limit of one $fake6529, in base units. */
const FEE_LIMIT = 10n ** 18n;
/** The fee limit's kind (chain-tx `budget_kinds`). */
const BUDGET_FEE = 4;
/** A permission given to a key of its own (chain-tx `ops.rs`). */
const GRANTEE_KEY = 1;
/** A key that is a wallet's address. */
const KEY_TYPE_WALLET = 1;
/** A permission lasts 30 days unless the person sets another end. */
const GRANT_MS = 30 * 86_400_000;

/**
 * The permissions the identity gave that it can still end, each with how
 * many kinds of transaction it covers, when it starts and ends, and what
 * is left of its fee limit.
 */
function grantItems(reads: GrantScreenReads): readonly DoPickItem[] {
  const { keys } = reads;
  if (keys === null || keys === "unknown") {
    return [];
  }
  const currency = reads.currencyAsset?.toLowerCase() ?? null;
  return revocableGrants(keys).map(({ keyId, keyType, grant }): DoPickItem => {
    const wallet = keyType === KEY_TYPE_WALLET ? wordAddress(keyId) : null;
    const count = grant.ops.length;
    const lines: DoSay[] = [
      count === 1
        ? { words: "transactions.records.words.kinds.one" }
        : { words: "transactions.records.words.kinds", values: { count } },
    ];
    if (grant.notBefore > keys.timeMs) {
      lines.push({
        words: "transactions.do.permitEnd.pick.starts",
        values: { time: time(grant.notBefore) },
      });
    }
    if (grant.expiresAt > 0) {
      const ended = grant.expiresAt <= keys.timeMs;
      lines.push({
        words: ended
          ? "transactions.do.permitEnd.pick.ended"
          : "transactions.do.permitEnd.pick.ends",
        values: { time: time(grant.expiresAt) },
      });
    }
    const fees = grant.budgets.find(
      (b) => b.kind === BUDGET_FEE && b.assetId.toLowerCase() === currency
    );
    if (fees !== undefined) {
      lines.push({
        words: "transactions.do.permitEnd.pick.fees",
        values: {
          left: { kind: "amount", units: fees.left },
          limit: { kind: "amount", units: fees.limit },
        },
      });
    }
    return {
      key: grant.grantId,
      value: grant.grantId,
      say:
        wallet === null
          ? {
              words: "transactions.do.permitEnd.pick.key",
              values: { key: shortAddress(keyId) },
            }
          : {
              words: "transactions.do.permitEnd.pick.wallet",
              values: { wallet: shortAddress(wallet) },
            },
      lines,
    };
  });
}

/** The permission picked, as the identity's keys read it. */
function pickedGrantVersion(
  body: DoBody,
  { keys }: GrantScreenReads
): number | null {
  const id = body["grantId"];
  if (typeof id !== "string" || keys === null || keys === "unknown") {
    return null;
  }
  const wanted = id.toLowerCase();
  const found = revocableGrants(keys).find(
    ({ grant }) => grant.grantId === wanted
  );
  return found?.grant.version ?? null;
}

/** The fee limit every permission carries, in $fake6529. */
const feeBudgets = ({ currencyAsset }: GrantScreenReads) =>
  currencyAsset === null
    ? []
    : [
        {
          kind: BUDGET_FEE,
          assetId: currencyAsset,
          limit: FEE_LIMIT.toString(),
        },
      ];

const GRANT_FIELDS: Readonly<Record<string, DoField<GrantScreenReads>>> = {
  // For now a permission goes to another wallet, by its address.
  granteeKind: { kind: "fixed", value: () => GRANTEE_KEY },
  grantee: { kind: "wallet" },
  granteeKeyType: { kind: "fixed", value: () => KEY_TYPE_WALLET },
  granteePublicKey: { kind: "fixed", value: () => "0x" },
  ops: { kind: "ops" },
  flags: { kind: "fixed", value: () => 0 },
  scopes: { kind: "fixed", value: () => [] },
  budgets: { kind: "fixed", value: (_body, reads) => feeBudgets(reads) },
  notBefore: { kind: "fixed", value: () => "0" },
  expiresAt: { kind: "timeMs" },
  acceptMode: { kind: "fixed", value: () => 0 },
};

const ACCEPT_FIELDS: Readonly<Record<string, DoField<AcceptReads>>> = {
  grantId: { kind: "fixed", value: (_body, { grantId }) => grantId },
  // The version as read, so the chain refuses the answer if it changed.
  expectedVersion: {
    kind: "fixed",
    value: (_body, { grant }) =>
      grant === null || grant === "unknown" ? null : grant.version,
  },
  accept: { kind: "fixed", value: () => true },
};

const REVOKE_FIELDS: Readonly<Record<string, DoField<GrantScreenReads>>> = {
  grantId: {
    kind: "pick",
    items: grantItems,
    notes: ({ keys }) =>
      keys !== null && keys !== "unknown" && revocableGrants(keys).length === 0
        ? [{ words: "transactions.do.permitEnd.pick.empty" }]
        : [],
  },
  // The version as read, so the chain refuses the end if it changed.
  expectedVersion: {
    kind: "fixed",
    value: (body, reads) => pickedGrantVersion(body, reads),
  },
};

export const WALLET_PERMISSION_ENTRIES: readonly DoEntry[] = [
  doEntry<GrantScreenReads>({
    op: "CAPABILITY_GRANT",
    row: "permit",
    slug: "give-permission",
    actor: "identity",
    reads: readGrantScreen,
    prefill: () => ({
      ops: [],
      expiresAt: BigInt(Date.now() + GRANT_MS),
    }),
    fields: GRANT_FIELDS,
    guard: (body, reads, ctx) => {
      const { keys, wallets, currencyAsset } = reads;
      if (
        keys === "unknown" ||
        wallets === "unknown" ||
        currencyAsset === null
      ) {
        return { words: "transactions.do.permit.unread" };
      }
      const typed = bodyAs(
        CAPABILITY_GRANT_BODY,
        withFixed(GRANT_FIELDS, body, reads, ctx)
      );
      if (typed === null || keys === null) {
        return null;
      }
      return said(
        capabilityGrantGuard(typed, {
          keys,
          wallets,
          currencyAsset,
          nowMs: Date.now(),
        })
      );
    },
  }),
  doEntry<AcceptReads>({
    op: "CAPABILITY_ACCEPT",
    row: "permitAccept",
    slug: "accept-permission",
    actor: "identity",
    // The permission to accept, by its id, from the link that offers it.
    query: { grant: isWord },
    reads: readAccept,
    fields: ACCEPT_FIELDS,
    notes: (_body, reads) => acceptNotes(reads),
    guard: (body, reads, ctx) => {
      const { grantId, grant, listedOps } = reads;
      if (grantId === null || grant === null) {
        return { words: "transactions.do.permitAccept.noGrant" };
      }
      if (grant === "unknown") {
        return { words: "transactions.do.permit.unread" };
      }
      const typed = bodyAs(
        CAPABILITY_ACCEPT_BODY,
        withFixed(ACCEPT_FIELDS, body, reads, ctx)
      );
      return typed === null
        ? null
        : said(capabilityAcceptGuard(typed, { listedOps }));
    },
  }),
  doEntry<GrantScreenReads>({
    op: "CAPABILITY_REVOKE",
    row: "permitEnd",
    slug: "end-permission",
    actor: "identity",
    reads: readGrantScreen,
    fields: REVOKE_FIELDS,
    guard: (body, reads, ctx) => {
      const { keys } = reads;
      if (keys === "unknown") {
        return { words: "transactions.do.permit.unread" };
      }
      const typed = bodyAs(
        CAPABILITY_REVOKE_BODY,
        withFixed(REVOKE_FIELDS, body, reads, ctx)
      );
      return typed === null || keys === null
        ? null
        : said(capabilityRevokeGuard(typed, keys));
    },
  }),
];
