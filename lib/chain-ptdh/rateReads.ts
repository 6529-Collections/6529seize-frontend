import type { Hex } from "viem";
import { GRANT_SCOPE_FLAG } from "@/lib/chain/codec/ops";
import { PHASE1_PARAMS } from "@/lib/chain/codec/rules";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { wavesGateway } from "@/lib/chain-waves/gateway";
import type { PtdhGrant, PtdhScope } from "./gateway";
import type { PtdhActor } from "./ops";
import { rateError, rateFields, rateId, type PtdhRateTarget } from "./rate";

export interface PtdhRateFacts {
  readonly current: bigint;
  readonly priorVersion: bigint;
  readonly maxMagnitude: bigint;
  readonly spent: bigint;
  readonly cap: bigint;
  readonly used: bigint;
}

const abs = (n: bigint) => (n < 0n ? -n : n);
const min = (a: bigint, b: bigint) => (a < b ? a : b);
const room = (cap: bigint, spent: bigint) => (cap > spent ? cap - spent : 0n);
const unavailable = () =>
  rateError(
    "PTDH_RATE_UNAVAILABLE",
    "The network couldn't confirm this rating."
  );
const selfRating = () =>
  rateError(
    "SELF_RATING",
    "You can't rate yourself or the identity that granted you proxy TDH."
  );
const notHolder = () =>
  rateError("PTDH_NOT_GRANTEE", "This signer doesn't hold the grant.");
const invalidTarget = () =>
  rateError("PTDH_RATE_TARGET", "This target can't receive that rating.");

function amount(value: unknown, signed = false): bigint {
  if (typeof value !== "string" || !/^-?\d{1,39}$/.test(value)) {
    throw unavailable();
  }
  const n = BigInt(value);
  if (signed ? abs(n) > PHASE1_PARAMS.MAX_VOTE_ABS : n < 0n || n >= 1n << 64n) {
    throw unavailable();
  }
  return n;
}

async function state(key: Hex, signal?: AbortSignal) {
  const row = await chainGateway.getState(key, signal);
  if (row?.key !== key) {
    throw unavailable();
  }
  if (row.value === null && row.valueFields === null) {
    return null;
  }
  if (!row.value || !row.valueFields) {
    throw unavailable();
  }
  return row.valueFields;
}

function covers(scope: PtdhScope, input: PtdhRateTarget, category: Hex) {
  const { flags } = scope;
  if (!Number.isInteger(flags) || flags < 0 || flags > 31) {
    throw unavailable();
  }
  if (flags === GRANT_SCOPE_FLAG.UNLIMITED) {
    return true;
  }
  switch (input.matter) {
    case "nic":
      return (flags & GRANT_SCOPE_FLAG.NIC) !== 0;
    case "rep":
      return (
        (flags & GRANT_SCOPE_FLAG.REP) !== 0 ||
        scope.repCategories.some(({ id }) => id.toLowerCase() === category)
      );
    case "waveRep":
      return (
        (flags & GRANT_SCOPE_FLAG.WAVE_REP) !== 0 ||
        scope.waveRepWaves.some(
          (id) => id.toLowerCase() === input.target.toLowerCase()
        )
      );
  }
}

async function checkHolder(
  actor: PtdhActor,
  grant: PtdhGrant,
  input: PtdhRateTarget,
  signal?: AbortSignal
) {
  const { grantee } = grant;
  if (actor.principal === null) {
    if (
      actor.signer.kind !== "wallet" ||
      grantee.kind !== "wallet" ||
      actor.signer.address.toLowerCase() !== grantee.wallet?.toLowerCase()
    ) {
      throw notHolder();
    }
  } else if (
    grantee.kind !== "identity" ||
    grantee.principalId?.toLowerCase() !== actor.principal.toLowerCase()
  ) {
    throw notHolder();
  }
  if (actor.signer.kind === "wallet") {
    const holder = await chainGateway.getIdentityByWallet(
      actor.signer.address,
      signal
    );
    if (
      actor.principal &&
      holder?.principalId.toLowerCase() !== actor.principal.toLowerCase()
    ) {
      throw notHolder();
    }
    if (
      input.matter !== "waveRep" &&
      holder?.principalId.toLowerCase() === input.target.toLowerCase()
    ) {
      throw selfRating();
    }
  }
}

async function checkWave(
  target: Hex,
  giver: ChainIdentity,
  signal?: AbortSignal
) {
  const [wave, rights] = await Promise.all([
    wavesGateway.getWave(target, signal),
    wavesGateway.getWaveRights(target, giver.principalId, signal),
  ]);
  if (
    wave?.waveId !== target ||
    rights?.waveId !== target ||
    rights.principalId !== giver.principalId ||
    !("canRead" in rights) ||
    rights.canRead !== true
  ) {
    throw invalidTarget();
  }
  const aliases = "mergedFrom" in giver ? giver.mergedFrom : [];
  if (!Array.isArray(aliases)) {
    throw unavailable();
  }
  if (
    wave.controller === giver.principalId ||
    aliases.includes(wave.controller)
  ) {
    throw rateError(
      "SELF_RATING",
      "The grantor can't rate a wave it controls."
    );
  }
}

async function targetLimit(
  target: Hex,
  wave: boolean,
  giver: ChainIdentity,
  size: bigint,
  signal?: AbortSignal
) {
  if (wave) {
    await checkWave(target, giver, signal);
    return PHASE1_PARAMS.MAX_VOTE_ABS;
  }
  const identity = await chainGateway.getIdentity(target, signal);
  if (identity?.principalId !== target || identity.kind !== "person") {
    throw invalidTarget();
  }
  if (identity.status === "merged" || identity.status === "merging") {
    if (size === 0n) {
      throw invalidTarget();
    }
    return size - 1n;
  }
  if (identity.status !== "active" && identity.status !== "held") {
    throw invalidTarget();
  }
  return PHASE1_PARAMS.MAX_VOTE_ABS;
}

function grantorCap(giver: ChainIdentity | null, grant: PtdhGrant) {
  const day = giver?.level?.tdhDay;
  if (
    giver?.principalId !== grant.grantor.toLowerCase() ||
    day === undefined ||
    !Number.isSafeInteger(day) ||
    day < 0 ||
    !Number.isSafeInteger(grant.endDay) ||
    grant.endDay < 0 ||
    giver.status === "merging" ||
    ("merge" in giver && giver.merge !== null)
  ) {
    throw unavailable();
  }
  if (grant.endDay !== 0 && day >= grant.endDay) {
    throw rateError("PTDH_LAPSED", "The grant's end day has arrived.");
  }
  return min(amount(giver.level?.tdh), 1n << 59n);
}

async function readBudget(rater: Hex, matter: number, signal?: AbortSignal) {
  const [budget, reduction] = await Promise.all([
    state(`0x0703${rater.slice(2)}0${matter}`, signal),
    state("0x0709", signal),
  ]);
  if (reduction?.["rater"] === rater && reduction["matter"] === matter) {
    throw unavailable();
  }
  if (budget === null) {
    return { spent: 0n, count: 0 };
  }
  const count = budget["count"];
  if (typeof count !== "number" || !Number.isSafeInteger(count) || count < 0) {
    throw unavailable();
  }
  return { spent: amount(budget["spent"]), count };
}

async function currentRating(key: Hex, grantId: Hex, signal?: AbortSignal) {
  const rating = await state(key, signal);
  if (rating === null) {
    return { current: 0n, priorVersion: 0n };
  }
  if (rating["viaGrant"] !== grantId) {
    throw rateError(
      "PTDH_RATING_NOT_OURS",
      "This grant didn't set that rating."
    );
  }
  return {
    current: amount(rating["value"], true),
    priorVersion: amount(rating["updatedHeight"]),
  };
}

/** Read again with a fresh grant before signing. Wave REP uses state matter 3 and wire matter 1. */
export async function readPtdhRate(
  actor: PtdhActor,
  grant: PtdhGrant,
  input: PtdhRateTarget,
  signal?: AbortSignal
): Promise<PtdhRateFacts> {
  const { body } = rateFields(actor, input);
  const grantId = rateId(grant.grantId);
  const rater = rateId(grant.grantor);
  if (grant.status !== "active" && grant.status !== "pending") {
    throw rateError("PTDH_NOT_LIVE", "This grant has ended.");
  }
  if (!covers(grant.scope, input, body.category)) {
    throw rateError(
      "PTDH_OUT_OF_SCOPE",
      "This grant doesn't cover that rating."
    );
  }
  const wave = input.matter === "waveRep";
  if (!wave && body.target === rater) {
    throw selfRating();
  }
  const matter = wave ? 3 : body.matter;
  const used = amount(grant.used?.[input.matter]);
  const limit = amount(grant.amount);
  const key: Hex = `0x0701${rater.slice(2)}0${matter}0${body.targetKind}${body.target.slice(2)}${body.category.slice(2)}`;
  const [giver, { current, priorVersion }, { spent, count }] =
    await Promise.all([
      chainGateway.getIdentity(rater, signal),
      currentRating(key, grantId, signal),
      readBudget(rater, matter, signal),
      checkHolder(actor, grant, input, signal),
    ]);
  const size = abs(current);
  if (!giver || size > used || size > spent) {
    throw unavailable();
  }
  const cap = grantorCap(giver, grant);
  const targetMax = await targetLimit(body.target, wave, giver, size, signal);
  // A reduction may leave either budget over its cap. The old size can still be reused.
  const available = min(room(limit, used), room(cap, spent));
  const maxMagnitude =
    size === 0n && count >= 4096 ? 0n : min(targetMax, size + available);
  return { current, priorVersion, maxMagnitude, spent, cap, used };
}

export function assertPtdhRateValue(facts: PtdhRateFacts, value: bigint): void {
  if (typeof value !== "bigint" || abs(value) > facts.maxMagnitude) {
    throw rateError(
      "PTDH_RATE_VALUE",
      "This rating is outside the available range."
    );
  }
  if (value === facts.current) {
    throw rateError("PTDH_RATE_UNCHANGED", "That rating hasn't changed.");
  }
}
