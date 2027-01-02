import type { Hex } from "viem";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { RATING_MATTER } from "@/lib/chain-identity/identityOps";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import { readRaterSpent } from "@/lib/chain-identity/state";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import {
  LegacyObjectKind,
  chainIdOf,
  resolveWave,
} from "@/lib/chain-waves/ids";
import { ptdhGateway, type PtdhGrant, type PtdhHolder } from "./gateway";
import type { PtdhOwnSpent } from "./grantRules";

/**
 * What proxy TDH's changes read from the 6529 Network before a wallet is
 * asked to sign, at the head: the granting identity's TDH, its TDH day and
 * wallets, what it grants already and what it gives in its own name.
 */

/** RaterBudget's matter for wave REP (P65 6). */
const WAVE_REP_MATTER = 3;

const decimal = (value: string | undefined): bigint | null => {
  try {
    return typeof value === "string" && /^\d+$/.test(value)
      ? BigInt(value)
      : null;
  } catch {
    return null;
  }
};

/** The TDH day in force as the identity read gives it, or null. */
const tdhDayOf = (identity: ChainIdentity | null): number | null => {
  const day = identity?.level?.tdhDay;
  return typeof day === "number" && Number.isInteger(day) && day > 0
    ? day
    : null;
};

/** An identity as the change reads it: its TDH day, TDH and wallets. */
interface PtdhIdentityFacts {
  readonly principalId: Hex;
  readonly status: string;
  /** Its TDH: the most it can grant in all. Null when the read didn't say. */
  readonly tdh: bigint | null;
  readonly tdhDay: number | null;
  readonly wallets: readonly Hex[];
}

/** The identity `principalId` names; throws when the read finds none. */
export async function readIdentityFacts(
  principalId: Hex,
  signal?: AbortSignal
): Promise<PtdhIdentityFacts> {
  const identity = await chainGateway.getIdentity(principalId, signal);
  if (identity?.principalId.toLowerCase() !== principalId.toLowerCase()) {
    throw new ChainOperationError(
      "rejected",
      "The 6529 Network didn't answer for this identity. Try again.",
      "PTDH_IDENTITY_UNAVAILABLE"
    );
  }
  return {
    principalId: identity.principalId,
    status: identity.status,
    tdh: decimal(identity.level?.tdh),
    tdhDay: tdhDayOf(identity),
    wallets: [...new Set([identity.primary, ...identity.wallets])],
  };
}

/** Everything Grant proxy TDH checks a grant against. */
export interface PtdhGrantFacts extends PtdhIdentityFacts {
  readonly holder: PtdhHolder;
  /** Every grant the identity made, ended ones too. */
  readonly granted: readonly PtdhGrant[];
  readonly spent: PtdhOwnSpent;
}

export async function readGrantFacts(
  principalId: Hex,
  signal?: AbortSignal
): Promise<PtdhGrantFacts> {
  const [identity, holder, granted, rep, nic, waveRep] = await Promise.all([
    readIdentityFacts(principalId, signal),
    ptdhGateway.holder(principalId, signal),
    ptdhGateway.grantsByGiver(principalId, signal),
    readRaterSpent(principalId, RATING_MATTER.REP, signal),
    readRaterSpent(principalId, RATING_MATTER.NIC, signal),
    readRaterSpent(principalId, WAVE_REP_MATTER, signal),
  ]);
  const { gave } = holder;
  const amounts = [
    gave.unlimited,
    gave.unlimitedHeld,
    gave.allDecisions,
    gave.allDecisionsHeld,
    gave.decisionPeak,
    gave.rep,
    gave.nic,
    gave.waveRep,
    gave.used.rep,
    gave.used.nic,
    gave.used.waveRep,
  ];
  if (
    amounts.some((value) => decimal(value) === null) ||
    granted.some(
      (grant) => decimal(grant.amount) === null || decimal(grant.held) === null
    ) ||
    !Number.isSafeInteger(gave.grants) ||
    gave.grants < 0 ||
    !Number.isSafeInteger(gave.narrowKeys) ||
    gave.narrowKeys < 0 ||
    BigInt(gave.used.rep) > rep ||
    BigInt(gave.used.nic) > nic ||
    BigInt(gave.used.waveRep) > waveRep
  ) {
    throw new ChainOperationError(
      "rejected",
      "Check the grant limits again.",
      "PTDH_BUDGET_UNAVAILABLE"
    );
  }
  return { ...identity, holder, granted, spent: { rep, nic, waveRep } };
}

/** Who the form names, as the 6529 Network finds them. */
export type PtdhRecipient =
  | { readonly kind: "identity"; readonly identity: ChainIdentity }
  | { readonly kind: "mismatch" }
  | {
      readonly kind: "wallet";
      readonly wallet: Hex;
      readonly of: ChainIdentity | null;
    }
  | { readonly kind: "noHandle"; readonly handle: string };

export async function readRecipient(
  named:
    | { readonly kind: "wallet"; readonly wallet: Hex }
    | { readonly kind: "handle"; readonly handle: string },
  signal?: AbortSignal
): Promise<PtdhRecipient> {
  if (named.kind === "wallet") {
    const of = await chainGateway.getIdentityByWallet(named.wallet, signal);
    return { kind: "wallet", wallet: named.wallet, of };
  }
  const identity = await chainGateway.getIdentityByHandle(named.handle, signal);
  if (identity === null) return { kind: "noHandle", handle: named.handle };
  return identity.handle?.toLowerCase() === named.handle
    ? { kind: "identity", identity }
    : { kind: "mismatch" };
}

/** A wave or a decision a grant names, as the 6529 Network finds it. */
export type PtdhObject =
  | { readonly found: true; readonly id: Hex; readonly open: boolean }
  | { readonly found: false };

/**
 * The wave or decision `ref` names: its 6529.io UUID or its id on the
 * 6529 Network. A wave must be open, a decision not ended or archived; the
 * chain refuses a grant that names another (0x2809).
 */
export async function readScopeObject(
  kind: "wave" | "decision",
  ref: string,
  signal?: AbortSignal
): Promise<PtdhObject> {
  if (kind === "wave") {
    try {
      const wave = await resolveWave(ref, signal);
      return { found: true, id: wave.waveId, open: wave.status === "open" };
    } catch (error) {
      if (error instanceof ChainOperationError && error.reason === "rejected") {
        return { found: false };
      }
      throw error;
    }
  }
  const id = chainIdOf(ref, LegacyObjectKind.DECISION);
  const decision =
    id === null ? null : await wavesGateway.getDecision(id, signal);
  if (id === null || decision?.decisionId.toLowerCase() !== id) {
    return { found: false };
  }
  return {
    found: true,
    id,
    open: decision.status !== "ended" && decision.status !== "archived",
  };
}

/** Recheck the selected grant against the latest list before drafting or signing. */
export async function readCurrentGrant(
  grant: PtdhGrant,
  side: "granted" | "held",
  signal?: AbortSignal
): Promise<PtdhGrant> {
  const holder = grant.grantee.principalId ?? grant.grantee.wallet;
  let rows: readonly PtdhGrant[] = [];
  if (side === "granted")
    rows = await ptdhGateway.grantsByGiver(grant.grantor, signal);
  else if (holder !== null)
    rows = await ptdhGateway.grantsByHolder(holder, signal);
  const current = rows.find((row) => row.grantId === grant.grantId);
  if (
    !current ||
    current.status === "ended" ||
    current.status !== grant.status ||
    current.grantor !== grant.grantor ||
    current.grantee.principalId !== grant.grantee.principalId ||
    current.grantee.wallet !== grant.grantee.wallet ||
    current.amount !== grant.amount ||
    current.endDay !== grant.endDay ||
    current.scope.scopeId !== grant.scope.scopeId
  ) {
    throw new ChainOperationError(
      "rejected",
      "The grant changed.",
      "PTDH_CHANGED"
    );
  }
  return current;
}
