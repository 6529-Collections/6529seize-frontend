import { keccak256, type Hex } from "viem";
import { encodeCe } from "@/lib/chain/codec/ce";
import { addressKeyId, taggedHash } from "@/lib/chain/codec/ids";
import {
  GRANT_SCOPE,
  PTDH_END_SET,
  PTDH_GRANT,
  PTDH_GRANTEE_KIND,
  PTDH_REVOKE,
  type GrantScope,
  type OperationSchema,
  type PtdhGrantBody,
  type PtdhGrantee,
} from "@/lib/chain/codec/ops";
import { checkBodyRules, PTDH_PARAMS } from "@/lib/chain/codec/rules";
import type { ChainDraftRequest } from "@/lib/chain-identity/gateway";
import type { ChainActor } from "@/lib/chain-identity/identityOps";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import type { ChainOperationRequest } from "@/lib/chain-waves/ops";
import type { PtdhGrant, PtdhParty, PtdhScope } from "./gateway";

/**
 * Proxy TDH's changes as `/v1/draft` requests with the EIP-712 primary type
 * each draft must carry: PTDH_GRANT (0x0801), which grants proxy TDH,
 * PTDH_REVOKE (0x0802), which ends grants, and PTDH_END_SET (0x0803), which
 * moves a grant's end day. Field names follow chain-tx `schema.rs`.
 *
 * Each request is refused here, before a wallet is asked to sign, when the
 * 6529 Network would refuse its body: a list past its limit, a malformed
 * id, a holder or a grant named twice, an amount out of range, or a body
 * that breaks step 6 (`checkBodyRules`). A grant is also refused when a holder
 * is the grantor's own identity, the wallet that signs or another of the
 * grantor's wallets, which the chain refuses only after it has charged the
 * fee. The caller reads the grantor's wallets from the 6529 Network for the
 * grant (`grantorWallets`), as the node's page does; a list without the
 * wallet that signs, or with an entry that isn't a wallet, is refused.
 * An id repeated in a scope is dropped instead, as the node's page does. The
 * end day must be 2 to 366 days after the TDH day in force, which the
 * caller reads from the 6529 Network for the grant (`tdhDay`).
 */

const UINT32_MAX = 0xffff_ffff;
/**
 * A grant's end day, in days after the TDH day in force N: from N + 2 to
 * N + 366 for a new grant, and from N + 1 to N + 366 for a new end day
 * (chain-exec `ptdh/r2.rs` end_day_ok, chain-tx MAX_END_DAYS), else the
 * chain refuses it with 0x280C.
 */
export const PTDH_END_DAYS = {
  grantLeast: 2,
  endSetLeast: 1,
  most: 366,
} as const;
const END_DAYS = {
  least: PTDH_END_DAYS.grantLeast,
  most: PTDH_END_DAYS.most,
} as const;
const UINT64_MAX = (1n << 64n) - 1n;
const WORD = /^0x[0-9a-f]{64}$/;
const ADDRESS = /^0x[0-9a-f]{40}$/;
const ZERO_WORD: Hex = `0x${"00".repeat(32)}`;
const ZERO_ADDRESS = `0x${"00".repeat(20)}`;
/** The domain tag of a scope's id (chain-tx `ptdh_ops.rs` SCOPE_TAG). */
const SCOPE_TAG = "6529.PtdhScope.v1";

const SCOPE_REFUSED = "The 6529 Network doesn't take what this grant covers.";

/**
 * A wallet holder costs more work than an identity: 18 wallets fit under
 * maxTxWork's floor of 5,870,000 and 20 don't. So once any holder is a
 * wallet, a grant names at most 18, as the node's page allows
 * (MAX_GRANTEES_WITH_WALLETS).
 *
 * These caps hold for one wallet signature (keyType 1) with fee mode 3, no
 * sponsor and no wallet rules. The scope must be of one kind, as the node's
 * page builds: one wave, one decision, REP, NIC, wave REP, all votes or
 * everything. There they are at or under the room the node's page allows,
 * where 19 identities and 1 wallet still fit. A wider scope costs more work:
 * each further wave or decision key for every holder, and each further item
 * or budget family once. A one-wave scope with its other 7 items and 2 or 3
 * families already puts 20 identities past the floor, and the chain's own
 * fits table takes only 8 wallet holders with 8 keys. Co-signers, wallet
 * rules or a sponsor take work too and leave room for fewer holders. A form
 * that signs that way, or with a wider scope, must size the grant by its
 * signers and its scope. Past maxTxWork, /v1/draft refuses the grant before
 * anything is signed.
 */
const MAX_HOLDERS_WITH_WALLETS = 18;

/**
 * Who makes the change: the identity it is for, and the key that signs. The
 * identity is null only for a wallet that holds proxy TDH on its own and
 * ends it itself.
 */
export interface PtdhActor {
  readonly principal: Hex | null;
  readonly signer: ChainActor;
}

export interface PtdhGrantInput {
  /** What the grant covers; `grantScopeOf` maps a scope the network read. */
  readonly scope: GrantScope;
  /** The day the grant ends, as a TDH day number. */
  readonly endDay: number;
  /**
   * The TDH day in force, as read from the 6529 Network for this grant (an
   * identity's control read gives it as `tdhDay`). The end day must be 2 to
   * 366 days after it: the chain refuses another (0x280C) only after it has
   * charged the fee.
   */
  readonly tdhDay: number;
  /** The holders: identities, or wallets on their own. */
  readonly grantees: readonly PtdhParty[];
  /** One amount for every holder, or one for each in the holders' order. */
  readonly amounts: readonly bigint[];
  /**
   * The grantor identity's wallets, as read from the 6529 Network for this
   * grant. A wallet holder among them is refused: the chain refuses it
   * (0x280D) only after it has charged the fee. The list must hold the
   * wallet that signs, since the chain takes a grant only from a wallet
   * bound to the grantor: one without it (empty, read for another identity
   * or before the wallet joined) is refused, as is an entry that isn't a
   * wallet. A wallet bound after the read, while the one that signs is
   * listed, isn't caught: a grant to it still costs the fee.
   */
  readonly grantorWallets: readonly string[];
}

const refused = (
  message: string,
  values: Readonly<Record<string, string>> = {}
): ChainOperationError =>
  new ChainOperationError("rejected", message, null, values);

/** Code-unit order, which is byte order for lowercase hex of one length. */
const byBytes = (a: string, b: string): number => {
  if (a === b) {
    return 0;
  }
  return a < b ? -1 : 1;
};

/** A non-zero bytes32 id in lowercase, or null. */
function idOf(value: string | null): Hex | null {
  const id = (value ?? "").toLowerCase();
  return WORD.test(id) && id !== ZERO_WORD ? (id as Hex) : null;
}

/** A non-zero wallet address in lowercase, or null. */
function walletOf(value: string | null): Hex | null {
  const address = (value ?? "").toLowerCase();
  return ADDRESS.test(address) && address !== ZERO_ADDRESS
    ? (address as Hex)
    : null;
}

const signerFields = (
  signer: ChainActor
): Pick<ChainDraftRequest, "signer" | "keyType" | "keyId" | "authRef"> =>
  signer.kind === "wallet"
    ? { keyType: 1, signer: signer.address.toLowerCase() as Hex }
    : { keyType: 2, keyId: signer.keyId, authRef: signer.grantId };

const draftRequest = (
  op: OperationSchema,
  principal: Hex | null,
  signer: ChainActor,
  body: Readonly<Record<string, unknown>>
): ChainOperationRequest => ({
  primaryType: op.primaryType,
  request: { opType: op.name, principal, ...signerFields(signer), body },
});

/**
 * Step 6 as the chain runs it, over the body as it will be encoded. The
 * checks before it refuse most bodies with plainer words; this catches the
 * rest, a scope the chain doesn't take above all.
 */
function checkStep6(
  op: OperationSchema,
  body: unknown,
  principal: Hex | null
): void {
  const problem = checkBodyRules(op, body, {
    principal: principal ?? ZERO_WORD,
    headerNotBefore: 0n,
  });
  if (problem === null) {
    return;
  }
  const field = Math.floor(problem.detail / 0x10000);
  const values = {
    field: String(field),
    item: String(problem.detail % 0x10000),
  };
  throw refused(
    op === PTDH_GRANT && field === 1
      ? SCOPE_REFUSED
      : "The 6529 Network doesn't take this change.",
    values
  );
}

/**
 * A scope's lists in lowercase, each id once and ascending, as the chain
 * takes them. A repeat is dropped, as the node's page does, not refused.
 */
function scopeBody(scope: GrantScope): GrantScope {
  const { flags } = scope;
  if (!Number.isInteger(flags) || flags < 0 || flags > 0xff) {
    throw refused(SCOPE_REFUSED);
  }
  const ids = (list: readonly Hex[]): Hex[] => {
    const out = list.map((id) => id.toLowerCase() as Hex);
    if (!out.every((id) => WORD.test(id))) {
      throw refused(SCOPE_REFUSED);
    }
    return [...new Set(out)].sort(byBytes);
  };
  return {
    flags,
    categories: ids(scope.categories),
    repWaves: ids(scope.repWaves),
    waves: ids(scope.waves),
    decisions: ids(scope.decisions),
  };
}

function granteeOf(party: PtdhParty): PtdhGrantee | null {
  if (party.kind === "identity") {
    const id = idOf(party.principalId);
    return id === null ? null : { kind: PTDH_GRANTEE_KIND.IDENTITY, id };
  }
  const wallet = walletOf(party.wallet);
  return wallet === null
    ? null
    : { kind: PTDH_GRANTEE_KIND.WALLET, id: addressKeyId(wallet) };
}

const SELF_HOLDER =
  "you can't grant proxy TDH to your own identity or its wallets.";

/**
 * The grantor's wallets as key ids: each entry a wallet, and the wallet
 * that signs among them (see PtdhGrantInput.grantorWallets). Otherwise the
 * list can't be trusted to name every wallet a holder mustn't be.
 */
function grantorWalletKeys(
  signer: string,
  wallets: readonly string[]
): Set<Hex> {
  const keys = new Set<Hex>();
  for (const value of wallets) {
    const wallet = walletOf(value);
    if (wallet === null) {
      throw refused("Your identity's wallets couldn't be read. Try again.");
    }
    keys.add(addressKeyId(wallet));
  }
  const own = walletOf(signer);
  if (own === null || !keys.has(addressKeyId(own))) {
    throw refused(
      "This wallet isn't listed as one of your identity's wallets. Try again, or sign with one that is."
    );
  }
  return keys;
}

/**
 * 1 to maxGranteesPerTx holders, or to 18 once any is a wallet, each well
 * formed, named once, and neither the grantor's identity nor one of its
 * wallets, the one that signs included (0x280D at the handler). The caps
 * hold for one plain wallet signature; see MAX_HOLDERS_WITH_WALLETS.
 */
function granteeBodies(
  parties: readonly PtdhParty[],
  grantor: {
    readonly principal: Hex;
    readonly walletKeys: ReadonlySet<Hex>;
  }
): PtdhGrantee[] {
  const withWallet = parties.some((party) => party.kind === "wallet");
  const most = withWallet
    ? Math.min(MAX_HOLDERS_WITH_WALLETS, PTDH_PARAMS.MAX_GRANTEES_PER_TX)
    : PTDH_PARAMS.MAX_GRANTEES_PER_TX;
  if (parties.length === 0 || parties.length > most) {
    throw refused(
      withWallet
        ? `A grant names at most ${most} holders when one is a wallet.`
        : `A grant names 1 to ${most} holders.`,
      { most: String(most) }
    );
  }
  const named = new Set<string>();
  return parties.map((party, index) => {
    const holder = String(index + 1);
    const grantee = granteeOf(party);
    if (grantee === null) {
      throw refused(`Holder ${holder} isn't an identity or a wallet.`, {
        holder,
      });
    }
    const own =
      grantee.kind === PTDH_GRANTEE_KIND.IDENTITY
        ? grantee.id === grantor.principal
        : grantor.walletKeys.has(grantee.id);
    if (own) {
      throw refused(`Holder ${holder}: ${SELF_HOLDER}`, { holder });
    }
    const key = `${grantee.kind}:${grantee.id}`;
    if (named.has(key)) {
      throw refused(`Holder ${holder} is named twice.`, { holder });
    }
    named.add(key);
    return grantee;
  });
}

/** One amount, or one per holder, each from minGrantAmount to uint64. */
function amountValues(amounts: readonly bigint[], holders: number): bigint[] {
  if (amounts.length !== 1 && amounts.length !== holders) {
    throw refused("Enter one amount for all holders, or one for each.");
  }
  const least = PTDH_PARAMS.MIN_GRANT_AMOUNT;
  for (const amount of amounts) {
    if (amount < least) {
      throw refused(`Each amount is at least ${least} TDH.`, {
        least: String(least),
      });
    }
    if (amount > UINT64_MAX) {
      throw refused("That amount is more than the 6529 Network takes.");
    }
  }
  return [...amounts];
}

/**
 * A grant's end day: a uint32 from END_DAYS.least to END_DAYS.most days
 * after the TDH day in force (`tdhDay`), which must be a day number itself.
 */
function endDayOf(endDay: number, tdhDay: number): number {
  if (!Number.isInteger(endDay) || endDay < 1 || endDay > UINT32_MAX) {
    throw refused("That end date isn't one the 6529 Network takes.");
  }
  if (!Number.isInteger(tdhDay) || tdhDay < 0 || tdhDay > UINT32_MAX) {
    throw refused("Today's date on the 6529 Network isn't known yet.");
  }
  const least = tdhDay + END_DAYS.least;
  const most = tdhDay + END_DAYS.most;
  if (endDay < least || endDay > most) {
    throw refused(
      `A grant ends ${END_DAYS.least} to ${END_DAYS.most} days from today.`,
      { least: String(least), most: String(most) }
    );
  }
  return endDay;
}

/**
 * PTDH_GRANT: the identity grants proxy TDH to each holder, from a wallet.
 * The chain refuses it from a session key and without an identity.
 */
export function ptdhGrantRequest(
  actor: PtdhActor,
  input: PtdhGrantInput
): ChainOperationRequest {
  const principal = idOf(actor.principal);
  if (principal === null) {
    throw refused("Proxy TDH is granted by an identity.");
  }
  if (actor.signer.kind !== "wallet") {
    throw refused(
      "Proxy TDH is granted with a wallet. A session key can't grant it."
    );
  }
  const scope = scopeBody(input.scope);
  const endDay = endDayOf(input.endDay, input.tdhDay);
  const grantees = granteeBodies(input.grantees, {
    principal,
    walletKeys: grantorWalletKeys(actor.signer.address, input.grantorWallets),
  });
  const amounts = amountValues(input.amounts, grantees.length);
  const body: PtdhGrantBody = { scope, endDay, grantees, amounts };
  checkStep6(PTDH_GRANT, body, principal);
  return draftRequest(PTDH_GRANT, principal, actor.signer, {
    scope,
    endDay,
    grantees,
    amounts: amounts.map((amount) => amount.toString()),
  });
}

/**
 * PTDH_REVOKE: the grantor ends grants it made, or a holder ends grants it
 * holds. A wallet that holds a grant on its own signs with no identity
 * (`principal` null). The ids go out ascending, as the chain takes them.
 */
export function ptdhRevokeRequest(
  actor: PtdhActor,
  input: { readonly grantIds: readonly Hex[] }
): ChainOperationRequest {
  const principal = actor.principal === null ? null : idOf(actor.principal);
  if (actor.principal !== null && principal === null) {
    throw refused("That isn't an identity id.");
  }
  if (principal === null && actor.signer.kind !== "wallet") {
    throw refused("A session key acts only for an identity.");
  }
  const most = PTDH_PARAMS.MAX_REVOKES_PER_TX;
  if (input.grantIds.length === 0 || input.grantIds.length > most) {
    throw refused(`End 1 to ${most} grants at a time.`, {
      most: String(most),
    });
  }
  const listed = new Set<string>();
  const grantIds = input.grantIds
    .map((value, index) => {
      const grant = String(index + 1);
      const id = idOf(value);
      if (id === null) {
        throw refused(`Grant ${grant} isn't a grant id.`, { grant });
      }
      if (listed.has(id)) {
        throw refused(`Grant ${grant} is listed twice.`, { grant });
      }
      listed.add(id);
      return id;
    })
    .sort(byBytes);
  checkStep6(PTDH_REVOKE, { grantIds }, principal);
  return draftRequest(PTDH_REVOKE, principal, actor.signer, { grantIds });
}

/** What PTDH_END_SET moves: a grant as the network read it. */
export type PtdhEndSetGrant = Pick<
  PtdhGrant,
  "grantId" | "grantor" | "grantee" | "endDay" | "status"
>;

export interface PtdhEndSetInput {
  readonly grant: PtdhEndSetGrant;
  /** The grant's new end day, as a TDH day number. */
  readonly endDay: number;
  /**
   * The TDH day in force, as read from the 6529 Network for this change.
   * The new end day must be 1 to 366 days after it, and the grant's end day
   * now must still be ahead of it.
   */
  readonly tdhDay: number;
}

/**
 * Whether `actor` is the proxy: the identity that holds the grant, or the
 * wallet that holds it on its own, signing as itself. A wallet that holds
 * it and is bound to the actor's identity is the proxy as well; the
 * caller lists only grants this identity's wallets hold, and the chain
 * checks the binding.
 */
function isProxy(actor: PtdhActor, grantee: PtdhParty): boolean {
  if (grantee.kind === "identity") {
    return (
      actor.principal !== null &&
      idOf(grantee.principalId) === idOf(actor.principal)
    );
  }
  if (actor.principal !== null) {
    return true;
  }
  return (
    actor.signer.kind === "wallet" &&
    walletOf(actor.signer.address) === walletOf(grantee.wallet)
  );
}

function checkCurrentDay(tdhDay: number) {
  if (!Number.isInteger(tdhDay) || tdhDay < 0 || tdhDay > UINT32_MAX) {
    throw refused("Today's date on the 6529 Network isn't known yet.");
  }
}

/**
 * PTDH_END_SET (0x0803): a grant's new end day, from a wallet; the chain
 * refuses it from a session key (0x020D). The identity that granted it
 * sets any day from N + 1 to N + 366; the proxy can only make it earlier
 * (0x2808). A grant that has ended (0x2807) or reached its end day
 * (0x2805) can't move. Each is refused here, before a wallet is asked to
 * sign, as is a day equal to the end day now, which changes nothing and
 * still costs the fee. A wallet that holds the grant on its own signs with
 * no identity (`principal` null). Step 6 refuses only a zero grant id.
 */
export function ptdhEndSetRequest(
  actor: PtdhActor,
  input: PtdhEndSetInput
): ChainOperationRequest {
  const principal = actor.principal === null ? null : idOf(actor.principal);
  if (actor.principal !== null && principal === null) {
    throw refused("That isn't an identity id.");
  }
  if (actor.signer.kind !== "wallet") {
    throw refused(
      "A proxy's end date is changed with a wallet. A session key can't change it."
    );
  }
  const { grant, endDay, tdhDay } = input;
  const grantId = idOf(grant.grantId);
  if (grantId === null) {
    throw refused("That isn't a grant id.");
  }
  checkCurrentDay(tdhDay);
  const granting = principal !== null && idOf(grant.grantor) === principal;
  if (!granting && !isProxy(actor, grant.grantee)) {
    throw refused(
      "Only the proxy or the identity that granted it can change when it ends."
    );
  }
  if (grant.status === "ended") {
    throw refused("That proxy TDH has already ended.");
  }
  if (grant.endDay <= tdhDay) {
    throw refused("That proxy TDH has reached its end date.");
  }
  if (!Number.isInteger(endDay) || endDay < 1 || endDay > UINT32_MAX) {
    throw refused("That end date isn't one the 6529 Network takes.");
  }
  if (endDay === grant.endDay) {
    throw refused("That's when it ends now.");
  }
  if (!granting && endDay > grant.endDay) {
    throw refused("Only the identity that granted it can make it last longer.");
  }
  const least = tdhDay + PTDH_END_DAYS.endSetLeast;
  const most = tdhDay + PTDH_END_DAYS.most;
  if (endDay < least || endDay > most) {
    throw refused(
      `A new end date is ${PTDH_END_DAYS.endSetLeast} to ${PTDH_END_DAYS.most} days from today.`,
      { least: String(least), most: String(most) }
    );
  }
  return draftRequest(PTDH_END_SET, principal, actor.signer, {
    grantId,
    endDay,
  });
}

/** A scope the network read (`PtdhScope`), in GrantScope's form. */
export const grantScopeOf = (scope: PtdhScope): GrantScope => ({
  flags: scope.flags,
  categories: scope.repCategories.map((category) => category.id),
  repWaves: scope.waveRepWaves,
  waves: scope.waves,
  decisions: scope.decisions,
});

/**
 * `scopeId = H("6529.PtdhScope.v1", keccak256(CE(GrantScope)))`, the id
 * every grant of one scope shares. The lists must already be in the order
 * the grant carries them.
 */
export const grantScopeId = (scope: GrantScope): Hex =>
  taggedHash(SCOPE_TAG, [{ bytes32: keccak256(encodeCe(GRANT_SCOPE, scope)) }]);
