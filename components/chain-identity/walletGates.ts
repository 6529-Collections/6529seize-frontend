import type { Hex } from "viem";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/identity-signing";
import {
  MAX_WAITING_PER_IDENTITY,
  MAX_WAITING_PER_WALLET,
  type JoinStart,
} from "@/lib/chain-identity/controlChanges";
import { JOIN_VALID_MS, type JoinReadiness } from "@/lib/chain-identity/joins";
import type { ControlReadStatus } from "./ChainStartedJoin";
import { chainErrorMessage } from "./chainErrorMessage";
import type { ChainActionState } from "./useChainAction";

/**
 * When the Wallets section offers Add a wallet and Leave this identity, and
 * what it says about them, from the reads they rest on.
 */

export const sameWallet = (a: string, b: string) =>
  a.toLowerCase() === b.toLowerCase();

/** The time the joining wallet has to sign, in hours, as words. */
export const joinWindow = (locale: SupportedLocale): string =>
  new Intl.NumberFormat(locale, {
    style: "unit",
    unit: "hour",
    unitDisplay: "long",
  }).format(JOIN_VALID_MS / 3_600_000);

/** What the chain says about the wallet typed under "Add a wallet". */
export function addWalletHint(
  locale: SupportedLocale,
  input: {
    readonly typed: string;
    readonly typedOk: boolean;
    readonly readiness: JoinReadiness | null;
    readonly principalId: Hex;
    readonly checking: boolean;
    readonly error: unknown;
  }
): string | null {
  const { readiness } = input;
  if (input.typed !== "" && !input.typedOk) {
    return t(locale, "chainIdentity.wallets.addInvalid");
  }
  if (input.typedOk && input.checking && readiness === null) {
    return t(locale, "chainIdentity.wallets.checking");
  }
  if (readiness?.kind === "bound") {
    return sameWallet(readiness.principalId, input.principalId)
      ? t(locale, "chainIdentity.wallets.readyMine")
      : t(locale, "chainIdentity.wallets.readyBound");
  }
  if (readiness?.kind === "waiting") {
    return t(locale, "chainIdentity.wallets.readyWaiting", {
      left: formatUtcDateTime(locale, readiness.leftMs),
      until: formatUtcDateTime(locale, readiness.untilMs),
    });
  }
  if (readiness?.kind === "free") {
    return t(locale, "chainIdentity.wallets.readyFree");
  }
  return input.error === null ? null : chainErrorMessage(locale, input.error);
}

/** Why this wallet can't start a join now, or null when it can. */
export function joinBlockedText(
  locale: SupportedLocale,
  start: JoinStart | null,
  noLongStanding: boolean
): string | null {
  if (start === null) {
    return null;
  }
  switch (start.kind) {
    case "tooNew":
      return t(
        locale,
        noLongStanding
          ? "chainIdentity.wallets.noneLongStanding"
          : "chainIdentity.wallets.tooNew"
      );
    case "walletLimit":
      return t(locale, "chainIdentity.wallets.walletLimit", {
        count: MAX_WAITING_PER_WALLET,
      });
    case "identityLimit":
      return t(locale, "chainIdentity.wallets.identityLimit", {
        count: MAX_WAITING_PER_IDENTITY,
      });
    case "open":
    case "atOnce":
    case "waits":
      return null;
  }
}

/**
 * What leaving does, said before the wallet signs, as short paragraphs:
 * what it does to signing rules that name the wallet first, then to the
 * wallet, then what comes after.
 */
export function leaveNote(
  locale: SupportedLocale,
  input: {
    readonly rejoinWaitMs: number | null;
    readonly nowMs: number;
    /** What it does to signing rules that name it; null: nothing. */
    readonly rules: string | null;
  }
): readonly string[] {
  const effect =
    input.rejoinWaitMs === null
      ? t(locale, "chainIdentity.wallets.leaveNoteNoWait")
      : t(locale, "chainIdentity.wallets.leaveNote", {
          date: formatUtcDateTime(locale, input.nowMs + input.rejoinWaitMs),
        });
  return [
    input.rules,
    effect,
    t(locale, "chainIdentity.wallets.leaveAfter"),
  ].filter((part) => part !== null);
}

/**
 * The identity's policy as a page read it, for Add a wallet and Leave this
 * identity under a policy in force: still being read, not read, or read.
 */
export type PolicyGate =
  | { readonly status: "reading" | "error" }
  | {
      readonly status: "read";
      /** Whether the policy route gives a policy in force. */
      readonly inForce: boolean;
      /** Bound members that meet the policy rule alone. */
      readonly joinsAlone: readonly string[];
      /** The members the policy in force names, and whether each is bound. */
      readonly members: readonly {
        readonly address: string;
        readonly bound: boolean;
      }[];
      /** The members a waiting change to the policy names. */
      readonly waitingNames: readonly string[];
    };

/**
 * Whether a policy is in force, from one read: the page's policy read when
 * it gives one, else this section's control read. Until that read is in,
 * or when it failed, nothing is known, and nothing that depends on it is
 * offered or said.
 */
type RulesInForce = "inForce" | "none" | "reading" | "error";

export function rulesInForceOf(
  policyRead: PolicyGate | undefined,
  control: {
    readonly data: { readonly policyInForce: boolean } | null | undefined;
    readonly isError: boolean;
  }
): RulesInForce {
  if (policyRead !== undefined) {
    if (policyRead.status !== "read") return policyRead.status;
    return policyRead.inForce ? "inForce" : "none";
  }
  const state = controlReadState(control);
  if (state === "failed") return "error";
  if (state === "reading" || !control.data) return "reading";
  return control.data.policyInForce ? "inForce" : "none";
}

/**
 * Where a read stands: in, still out, or failed. A read that found
 * nothing counts as failed, and so does a later read that failed while an
 * earlier one stays on screen: nothing starts from a read that may be out
 * of date.
 */
type ReadState = "in" | "reading" | "failed";

export function controlReadState(control: {
  readonly data: unknown;
  readonly isError: boolean;
}): ReadState {
  if (control.isError || control.data === null) return "failed";
  return control.data === undefined ? "reading" : "in";
}

export function policyReadState(policy: PolicyGate | undefined): ReadState {
  if (policy === undefined || policy.status === "read") return "in";
  return policy.status === "error" ? "failed" : "reading";
}

/**
 * A confirm shows its fee and Sign only while the reads it rests on are in
 * and still allow it. The withdraw effects reset the action too, but only
 * after a paint.
 */
export function confirmWhileAllowed(
  state: ChainActionState,
  allowed: boolean
): ChainActionState {
  return state.kind === "confirm" && !allowed ? { kind: "idle" } : state;
}

/** A started join's row, from where the control read stands. */
export const CONTROL_STATUS: Readonly<Record<ReadState, ControlReadStatus>> = {
  in: "ready",
  reading: "loading",
  failed: "failed",
};

/** The two reads Add a wallet needs, as one: the worse of the two. */
export function bothReads(first: ReadState, second: ReadState): ReadState {
  if (first === "failed" || second === "failed") return "failed";
  return first === "reading" || second === "reading" ? "reading" : "in";
}

type PolicyJoin = "none" | "reading" | "error" | "alone" | "needsOthers";

/** Under a policy in force, whether this section can offer `wallet` a join. */
export function policyJoinOf(
  rules: RulesInForce,
  policy: PolicyGate | undefined,
  wallet: string
): PolicyJoin {
  if (rules !== "inForce") return rules;
  if (policy?.status !== "read") return "needsOthers";
  return policy.joinsAlone.some((item) => sameWallet(item, wallet))
    ? "alone"
    : "needsOthers";
}

/** Add a wallet's text; none while no join can be offered. */
export function addBodyKeyOf(policyJoin: PolicyJoin) {
  if (policyJoin === "alone") {
    return "chainIdentity.wallets.addBodyUnderRules" as const;
  }
  if (policyJoin === "none") return "chainIdentity.wallets.addBody" as const;
  return null;
}

/** What Add a wallet says in place of its form under a policy, if anything. */
export function joinRulesHint(
  locale: SupportedLocale,
  policyJoin: PolicyJoin
): string | null {
  return policyJoin === "needsOthers"
    ? t(locale, "chainIdentity.wallets.addNeedsRules")
    : null;
}

/**
 * Add a wallet's one line while its reads aren't in: checking while they
 * load; once one failed, that adding waits, unless the line under the
 * wallets already says so for leaving too.
 */
export function addReadsLine(
  locale: SupportedLocale,
  reads: ReadState,
  saidWithLeave: boolean
): string | null {
  if (reads === "reading") {
    return t(locale, "chainIdentity.wallets.addChecking");
  }
  if (reads === "failed" && !saidWithLeave) {
    return t(locale, "chainIdentity.wallets.unreadAdd");
  }
  return null;
}

type PolicyLeave =
  | "none"
  | "reading"
  | "error"
  | "unnamed"
  | "alone"
  | "needsOthers";

/**
 * Under a policy in force, whether `wallet` can leave by signing alone. The
 * chain takes a wallet's leaving as a change to the rules when the policy in
 * force or its waiting change names it, and then checks it against the
 * policy in force: a member leaves where its signature alone meets that
 * policy's rule, waiting change or not, and a wallet only the waiting change
 * names is no member yet, so it can't. A wallet neither names still leaves
 * alone (chain-tx envelope.rs, `self_removal_governed`).
 */
export function policyLeaveOf(
  rules: RulesInForce,
  policy: PolicyGate | undefined,
  wallet: string
): PolicyLeave {
  if (rules !== "inForce") return rules;
  if (policy?.status !== "read") return "needsOthers";
  const names = (list: readonly string[]) =>
    list.some((item) => sameWallet(item, wallet));
  if (names(policy.members.map((member) => member.address))) {
    return names(policy.joinsAlone) ? "alone" : "needsOthers";
  }
  return names(policy.waitingNames) ? "needsOthers" : "unnamed";
}

export const LEAVE_OFFERED: ReadonlySet<PolicyLeave> = new Set([
  "none",
  "unnamed",
  "alone",
]);

/** The line under the wallets about leaving, if any. */
export function leaveHintOf(
  locale: SupportedLocale,
  policyLeave: PolicyLeave
): string | null {
  switch (policyLeave) {
    case "none":
      return t(locale, "chainIdentity.wallets.leaveHint");
    case "unnamed":
    case "alone":
      return t(locale, "chainIdentity.wallets.leaveHintUnderRules");
    case "needsOthers":
      return t(locale, "chainIdentity.wallets.leaveNeedsRules");
    case "error":
      // The read that decides leaving failed: one line for both actions.
      return t(locale, "chainIdentity.wallets.unreadLeave");
    case "reading":
      return null;
  }
}

/**
 * What leaving does to signing rules that name this wallet: the chain makes
 * each rule need every member still bound, and drops a waiting weakening or
 * recovery; with no member left bound, the rules end (chain-exec bindings,
 * CHAIN-SPEC 1.9's unbinding rule).
 */
export function leaveRulesNote(
  locale: SupportedLocale,
  policyLeave: PolicyLeave,
  policy: PolicyGate | undefined,
  wallet: string
): string | null {
  if (policyLeave !== "alone" || policy?.status !== "read") return null;
  const stays = policy.members.some(
    (member) => member.bound && !sameWallet(member.address, wallet)
  );
  return t(
    locale,
    stays
      ? "chainIdentity.wallets.leaveRulesChange"
      : "chainIdentity.wallets.leaveRulesEnd"
  );
}

/**
 * The section's line on who signs. Under a policy in force, its rules say
 * which wallets sign and which approve a new one; with none, where the
 * wallets' standing decides, each wallet signs on its own but only
 * long-standing wallets change the wallets, and with no control rule any
 * wallet signs. Until the reads say which, it says only what always holds.
 */
export function bodyKeyOf(
  rules: RulesInForce,
  control:
    | { readonly decides: boolean; readonly controlRule: boolean }
    | null
    | undefined
) {
  if (rules === "inForce") {
    return "chainIdentity.wallets.bodyUnderRules" as const;
  }
  if (rules === "none" && control?.decides === true) {
    return "chainIdentity.wallets.bodyControl" as const;
  }
  if (rules === "none" && control?.controlRule === false) {
    return "chainIdentity.wallets.body" as const;
  }
  return "chainIdentity.wallets.bodyUnread" as const;
}
