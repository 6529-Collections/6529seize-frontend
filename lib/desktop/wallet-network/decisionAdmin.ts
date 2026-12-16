/**
 * A decision's pause, resume or archive on the browser wallet page: before
 * it offers to sign, the page makes the checks the website makes before it
 * signs one (`decisionAdminWriters.ts`), from the decision, its wave, the
 * signer's rights in the wave and the decision's pauses at the head of the
 * public 6529 Network gateway. A change a block refuses still takes its
 * fee, so the page offers to sign only when none of these would refuse it.
 * It also refuses a pause that starts much later than the website starts
 * one. Plain fetches, so the page's checks load no chain client code; the rules
 * on pauses and result times are those of `decisionPauses.ts` and
 * `entryEdit.ts`, written here again (tests compare them).
 */

import type { Hex } from "viem";
import { MAX_START_AHEAD_MS } from "./check";
import type { NetworkDecisionAdmin } from "./checkValues";
import { gatewayData, ID, isRecord, type Json } from "./gatewayJson";

/**
 * How long before a published decision's next result time a pause must
 * start, and a resume stop being valid (`RESULT_MARGIN_MS`).
 */
export const DECISION_RESULT_MARGIN_MS = 60_000;

/** The most pauses not ended the website counts on (`MAX_LIVE_PAUSES`). */
export const DECISION_MAX_LIVE_PAUSES = 16;

/** How long after it is prepared a pause the website adds starts (`PAUSE_LEAD_MS`). */
export const DECISION_PAUSE_LEAD_MS = 120_000;

/** The least time the website gives a resume before it expires (`RESUME_MIN_WINDOW_MS`). */
export const DECISION_RESUME_MIN_WINDOW_MS = 60_000;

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
  | "startLate"
  | "resultSoon"
  | "notPaused"
  | "late"
  | "resumeSoon"
  | "changed";

/**
 * The page's answer: "ok" with what it shows for the change (for a resume
 * the pause it removes: its start, and whether it had started when the
 * page checked; for an archive the decision's status); a refusal, with the
 * result time a pause or resume would meet; "unavailable" when the reads
 * failed.
 */
export type DecisionAdminCheck =
  | { readonly kind: "ok"; readonly action: "pause" }
  | {
      readonly kind: "ok";
      readonly action: "resume";
      readonly start: number;
      readonly started: boolean;
    }
  | {
      readonly kind: "ok";
      readonly action: "archive";
      readonly status: Exclude<DecisionStatus, "archived">;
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

/**
 * The pause the decision page's Resume removes at `nowMs`
 * (`pauseToResume`): the one holding results then (the latest to start,
 * when several do), else the next to start; null when every pause has
 * ended.
 */
export function pauseToResumeAt(
  pauses: readonly DecisionAdminPause[],
  nowMs: number
): DecisionAdminPause | null {
  const live = pauses.filter((pause) => notEnded(pause, nowMs));
  const holding = live
    .filter((pause) => pause.start <= nowMs)
    .sort((a, b) => b.start - a.start);
  return holding[0] ?? [...live].sort((a, b) => a.start - b.start)[0] ?? null;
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
  const id = admin.decisionId.toLowerCase();
  if (!ID.test(id) || !ID.test(principal.toLowerCase())) return null;
  const [decisionData, pausesData] = await Promise.all([
    gatewayData(`decisions/${id}`, signal),
    admin.action === "archive"
      ? Promise.resolve(null)
      : gatewayData(`decisions/${id}/pauses`, signal),
  ]);
  const decision = decisionData === null ? null : decisionOf(decisionData);
  if (decision === null) return null;
  const pauses = pausesData === null ? null : pausesOf(pausesData);
  if (admin.action !== "archive" && pauses === null) return null;
  const [wave, rights] = await Promise.all([
    gatewayData(`waves/${decision.waveId}`, signal),
    gatewayData(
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

/**
 * A pause: starting about when the website starts one, published and
 * counted, not counting, not paused, before its result.
 */
function checkPause(
  admin: Extract<NetworkDecisionAdmin, { action: "pause" }>,
  { decision, pauses }: DecisionAdminState,
  nowMs: number
): DecisionAdminCheck {
  // The website starts a pause PAUSE_LEAD_MS after it prepares it; this
  // allows the page's clock to be behind by as much as a header's start.
  if (
    admin.start >
    BigInt(nowMs + DECISION_PAUSE_LEAD_MS) + MAX_START_AHEAD_MS
  ) {
    return refusal("startLate");
  }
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
  return { kind: "ok", action: "pause" };
}

/**
 * A resume: not counting; the pause it names not ended, the one the
 * decision page's Resume removes now (`pauseToResume`) and at the version
 * signed; and, for a published decision, valid no later than the margin
 * before its next result time (`resumeExpiresAt`), when the 6529 Network
 * refuses a removal until that result is counted, with at least
 * `DECISION_RESUME_MIN_WINDOW_MS` left before then (`resumeWaitsFor`).
 */
function checkResume(
  admin: Extract<NetworkDecisionAdmin, { action: "resume" }>,
  { decision, pauses }: DecisionAdminState,
  expiresAtMs: bigint,
  nowMs: number
): DecisionAdminCheck {
  if (decision.due) return refusal("counting");
  // Every pause listed, ended ones included.
  const listed = pauses ?? [];
  const pause = listed.find((item) => item.pauseId === admin.pauseId);
  if (pause === undefined || !notEnded(pause, nowMs)) {
    return refusal("notPaused");
  }
  // The decision page refuses a resume of any other pause as changed.
  if (
    pauseToResumeAt(listed, nowMs)?.pauseId !== admin.pauseId ||
    pause.version !== admin.pauseVersion
  ) {
    return refusal("changed");
  }
  const resultAt = scheduledResultAt(decision);
  if (resultAt !== null) {
    const latest = resultAt - DECISION_RESULT_MARGIN_MS;
    if (expiresAtMs > BigInt(latest)) return refusal("late", resultAt);
    if (latest - nowMs < DECISION_RESUME_MIN_WINDOW_MS) {
      return refusal("resumeSoon", resultAt);
    }
  }
  return {
    kind: "ok",
    action: "resume",
    start: pause.start,
    started: pause.start <= nowMs,
  };
}

/**
 * An archive: not archived already, at the settings version signed; past
 * DRAFT only by the wave's controller; never the wave's designated
 * decision. A result being counted doesn't stop it: the 6529 Network's
 * archive doesn't apply P40 8.8's check 5, so it is accepted while a
 * result is due. The decision is written ARCHIVED with phase SETTLING, and
 * that result is still counted afterwards.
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
  return { kind: "ok", action: "archive", status: decision.status };
}

/**
 * Checks a pause, resume or archive signed for `principal`, valid until
 * `expiresAtMs`, against 6529 Network data. The signer must
 * manage the decision's wave first, as the website checks first.
 */
export async function readDecisionAdminCheck(
  admin: NetworkDecisionAdmin,
  principal: Hex,
  expiresAtMs: bigint,
  signal: AbortSignal
): Promise<DecisionAdminCheck> {
  const state = await readState(admin, principal, signal);
  if (state === null) return { kind: "unavailable" };
  if (!state.isManager) return refusal("notManager");
  // The gateway reads can take us across the minimum window for a resume.
  const nowMs = Date.now();
  switch (admin.action) {
    case "pause":
      return checkPause(admin, state, nowMs);
    case "resume":
      return checkResume(admin, state, expiresAtMs, nowMs);
    case "archive":
      return checkArchive(admin, state, principal);
  }
}
