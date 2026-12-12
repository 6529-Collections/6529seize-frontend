/**
 * A decision's pause, resume or archive on the browser wallet page: before
 * it offers to sign, the page makes the checks the website makes before it
 * signs one (`decisionAdminWriters.ts`), from the decision, its wave, the
 * signer's rights in the wave and the decision's pauses at the head of the
 * public 6529 Network gateway. A change a block refuses still takes its
 * fee, so the page offers to sign only when none of these would refuse it.
 * Plain fetches, so the page's checks load no chain client code; the rules
 * on pauses and result times are those of `decisionPauses.ts` and
 * `entryEdit.ts`, written here again (tests compare them).
 */

import type { Hex } from "viem";
import { getChainGatewayUrl } from "@/lib/chain-identity/config";
import type { NetworkDecisionAdmin } from "./checkValues";
import { getJson } from "./names";

type Json = Readonly<Record<string, unknown>>;

const isRecord = (value: unknown): value is Json =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const ID = /^0x[0-9a-f]{64}$/;

/**
 * How long before a published decision's next result time a pause must
 * start, and a resume stop being valid (`RESULT_MARGIN_MS`).
 */
export const DECISION_RESULT_MARGIN_MS = 60_000;

/** The most pauses not ended the website counts on (`MAX_LIVE_PAUSES`). */
export const DECISION_MAX_LIVE_PAUSES = 16;

export type DecisionStatus = "draft" | "published" | "ended" | "archived";

const STATUSES: ReadonlySet<string> = new Set([
  "draft",
  "published",
  "ended",
  "archived",
]);

/** The decision fields the checks read, from the gateway's record. */
export interface DecisionAdminDecision {
  readonly waveId: Hex;
  readonly configVersion: number;
  readonly status: DecisionStatus;
  readonly kind: string;
  readonly firstResult: string;
  readonly due: boolean;
  readonly nextResultTime: number | null;
  readonly counted: boolean | null;
  readonly designation: number;
}

/** A pause of the decision, its times in ms (`end` 0 until resumed). */
export interface DecisionAdminPause {
  readonly pauseId: number;
  readonly start: number;
  readonly end: number;
  readonly version: number;
  readonly status: "active" | "removed";
}

/** Why the page offers nothing to sign, as `decisionAdminWriters.ts` refuses. */
export type DecisionAdminRefusal =
  | "notManager"
  | "notController"
  | "designated"
  | "archived"
  | "notPausable"
  | "counting"
  | "paused"
  | "pauseLimit"
  | "resultSoon"
  | "notPaused"
  | "late"
  | "changed";

/**
 * The page's answer: "ok" with what it shows (the decision's status, and
 * for a resume the pause it removes: its start, and whether it had started
 * when the page checked); a refusal, with the result time a pause or resume
 * would meet; "unavailable" when the reads failed.
 */
export type DecisionAdminCheck =
  | {
      readonly kind: "ok";
      readonly status: DecisionStatus;
      readonly pause: {
        readonly start: number;
        readonly started: boolean;
      } | null;
    }
  | { readonly kind: DecisionAdminRefusal; readonly resultAt: number | null }
  | { readonly kind: "unavailable" };

const safeInteger = (value: unknown): number | null =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0
    ? value
    : null;

const lowerId = (value: unknown): Hex | null =>
  typeof value === "string" && ID.test(value.toLowerCase())
    ? (value.toLowerCase() as Hex)
    : null;

/** The decision from its gateway record; null when a field is malformed. */
export function decisionOf(data: Json): DecisionAdminDecision | null {
  const waveId = lowerId(data["waveId"]);
  const configVersion = safeInteger(data["configVersion"]);
  const status = data["status"];
  const config = isRecord(data["config"]) ? data["config"] : {};
  const first = config["firstResult"];
  const next = data["nextResultTime"];
  const counted = data["counted"];
  const designation = data["designation"] ?? 0;
  if (
    waveId === null ||
    configVersion === null ||
    typeof status !== "string" ||
    !STATUSES.has(status) ||
    typeof data["due"] !== "boolean" ||
    safeInteger(designation) === null ||
    (next !== undefined && safeInteger(next) === null)
  ) {
    return null;
  }
  return {
    waveId,
    configVersion,
    status: status as DecisionStatus,
    kind: typeof data["kind"] === "string" ? data["kind"] : "",
    firstResult:
      typeof first === "string" || typeof first === "number"
        ? String(first)
        : "0",
    due: data["due"],
    nextResultTime: typeof next === "number" ? next : null,
    counted: typeof counted === "boolean" ? counted : null,
    designation: designation as number,
  };
}

/** The decision's pauses from the gateway's list; null when one is malformed. */
export function pausesOf(data: Json): DecisionAdminPause[] | null {
  const list = data["pauses"];
  if (!Array.isArray(list)) return null;
  const pauses: DecisionAdminPause[] = [];
  for (const item of list) {
    if (!isRecord(item)) return null;
    const pauseId = safeInteger(item["pauseId"]);
    const start = safeInteger(item["start"]);
    const end = safeInteger(item["end"]);
    const version = safeInteger(item["version"]);
    const status = item["status"];
    if (
      pauseId === null ||
      start === null ||
      end === null ||
      version === null ||
      (status !== "active" && status !== "removed")
    ) {
      return null;
    }
    pauses.push({ pauseId, start, end, version, status });
  }
  return pauses;
}

/** A RANK decision with a result time (`isCountedDecision`). */
export const isCounted = (decision: DecisionAdminDecision): boolean =>
  decision.counted ??
  (decision.kind === "rank" && decision.firstResult !== "0");

/**
 * A published decision's next result time (`resultDueAt` of a published
 * one); null for any other, which holds no pause or resume back.
 */
export function scheduledResultAt(
  decision: DecisionAdminDecision
): number | null {
  const counted = decision.kind === "rank" && decision.firstResult !== "0";
  const next = decision.nextResultTime;
  return decision.status === "published" && counted && next !== null && next > 0
    ? next
    : null;
}

/** Whether the pause hasn't ended at `nowMs`. */
const notEnded = (pause: DecisionAdminPause, nowMs: number): boolean =>
  pause.status === "active" && (pause.end === 0 || pause.end > nowMs);

/**
 * Whether a new pause would be refused or pointless at `nowMs`
 * (`pauseBlocked`): one that runs until resumed hasn't ended ("paused"), or
 * the decision holds as many pauses not ended as the website counts on.
 */
export function pauseBlockedAt(
  pauses: readonly DecisionAdminPause[],
  nowMs: number
): "paused" | "pauseLimit" | null {
  const live = pauses.filter((pause) => notEnded(pause, nowMs));
  if (live.some((pause) => pause.end === 0)) return "paused";
  return live.length >= DECISION_MAX_LIVE_PAUSES ? "pauseLimit" : null;
}

/** The record's `data`, at the head, from a gateway path. */
async function headData(
  base: string,
  path: string,
  signal: AbortSignal
): Promise<Json | null> {
  const body = await getJson(`${base}/v1/${path}?at=head`, signal);
  return body !== null && isRecord(body["data"]) ? body["data"] : null;
}

interface DecisionAdminState {
  readonly decision: DecisionAdminDecision;
  readonly controller: Hex;
  readonly isManager: boolean;
  /** Read for a pause or a resume only. */
  readonly pauses: readonly DecisionAdminPause[] | null;
}

/** The decision, its wave's controller, the signer's rights and the pauses. */
async function readState(
  admin: NetworkDecisionAdmin,
  principal: Hex,
  signal: AbortSignal
): Promise<DecisionAdminState | null> {
  const base = getChainGatewayUrl();
  const id = admin.decisionId.toLowerCase();
  if (base === null || !ID.test(id) || !ID.test(principal.toLowerCase())) {
    return null;
  }
  const [decisionData, pausesData] = await Promise.all([
    headData(base, `decisions/${id}`, signal),
    admin.action === "archive"
      ? Promise.resolve(null)
      : headData(base, `decisions/${id}/pauses`, signal),
  ]);
  const decision = decisionData === null ? null : decisionOf(decisionData);
  if (decision === null) return null;
  const pauses = pausesData === null ? null : pausesOf(pausesData);
  if (admin.action !== "archive" && pauses === null) return null;
  const [wave, rights] = await Promise.all([
    headData(base, `waves/${decision.waveId}`, signal),
    headData(
      base,
      `waves/${decision.waveId}/rights/${principal.toLowerCase()}`,
      signal
    ),
  ]);
  const controller = lowerId(wave?.["controller"]);
  const isManager = rights?.["isManager"];
  if (controller === null || typeof isManager !== "boolean") return null;
  return { decision, controller, isManager, pauses };
}

const refusal = (
  kind: DecisionAdminRefusal,
  resultAt: number | null = null
): DecisionAdminCheck => ({ kind, resultAt });

/** A pause: published and counted, not counting, not paused, before its result. */
function checkPause(
  admin: Extract<NetworkDecisionAdmin, { action: "pause" }>,
  { decision, pauses }: DecisionAdminState,
  nowMs: number
): DecisionAdminCheck {
  if (decision.status !== "published" || !isCounted(decision)) {
    return refusal("notPausable");
  }
  if (decision.due) return refusal("counting");
  if (decision.configVersion !== admin.expectedConfigVersion) {
    return refusal("changed");
  }
  const blocked = pauseBlockedAt(pauses ?? [], nowMs);
  if (blocked !== null) return refusal(blocked);
  // A pause that starts within the margin of the next result time doesn't
  // stop that result (`pauseWaitsFor`).
  const resultAt = scheduledResultAt(decision);
  if (
    resultAt !== null &&
    BigInt(resultAt) < admin.start + BigInt(DECISION_RESULT_MARGIN_MS)
  ) {
    return refusal("resultSoon", resultAt);
  }
  return { kind: "ok", status: decision.status, pause: null };
}

/**
 * A resume: not counting; the pause it names active, not ended and at the
 * version signed; and, for a published decision, valid no later than the
 * margin before its next result time (`resumeExpiresAt`), when the 6529
 * Network refuses a removal until that result is counted.
 */
function checkResume(
  admin: Extract<NetworkDecisionAdmin, { action: "resume" }>,
  { decision, pauses }: DecisionAdminState,
  expiresAtMs: bigint,
  nowMs: number
): DecisionAdminCheck {
  if (decision.due) return refusal("counting");
  const pause = (pauses ?? []).find((item) => item.pauseId === admin.pauseId);
  if (pause === undefined || !notEnded(pause, nowMs)) {
    return refusal("notPaused");
  }
  if (pause.version !== admin.pauseVersion) return refusal("changed");
  const resultAt = scheduledResultAt(decision);
  if (
    resultAt !== null &&
    expiresAtMs > BigInt(resultAt - DECISION_RESULT_MARGIN_MS)
  ) {
    return refusal("late", resultAt);
  }
  return {
    kind: "ok",
    status: decision.status,
    pause: { start: pause.start, started: pause.start <= nowMs },
  };
}

/**
 * An archive: not archived already, at the settings version signed; past
 * DRAFT only by the wave's controller; never the wave's designated
 * decision. The 6529 Network takes it at any time.
 */
function checkArchive(
  admin: Extract<NetworkDecisionAdmin, { action: "archive" }>,
  { decision, controller }: DecisionAdminState,
  principal: Hex
): DecisionAdminCheck {
  if (decision.status === "archived") return refusal("archived");
  if (decision.configVersion !== admin.expectedConfigVersion) {
    return refusal("changed");
  }
  if (decision.status !== "draft" && controller !== principal.toLowerCase()) {
    return refusal("notController");
  }
  if (decision.designation !== 0) return refusal("designated");
  return { kind: "ok", status: decision.status, pause: null };
}

/**
 * Checks a pause, resume or archive signed for `principal`, valid until
 * `expiresAtMs`, against 6529 Network data at `nowMs`. The signer must
 * manage the decision's wave first, as the website checks first.
 */
export async function readDecisionAdminCheck(
  admin: NetworkDecisionAdmin,
  principal: Hex,
  expiresAtMs: bigint,
  nowMs: number,
  signal: AbortSignal
): Promise<DecisionAdminCheck> {
  const state = await readState(admin, principal, signal);
  if (state === null) return { kind: "unavailable" };
  if (!state.isManager) return refusal("notManager");
  switch (admin.action) {
    case "pause":
      return checkPause(admin, state, nowMs);
    case "resume":
      return checkResume(admin, state, expiresAtMs, nowMs);
    case "archive":
      return checkArchive(admin, state, principal);
  }
}
