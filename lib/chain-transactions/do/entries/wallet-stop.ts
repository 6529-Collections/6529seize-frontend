import "@/i18n/namespaces/transactions";
import { ZERO32 } from "@/lib/chain/codec/envelope";
import { CANCEL_KIND } from "@/lib/chain/codec/walletOps";
import { whole } from "@/lib/chain-transactions/typedValues";
import {
  isSoloStop,
  policyAt,
  policyCancelProblem,
  SOLO_STOP_EVERY_MS,
  SOLO_STOP_LANE,
  waitingAt,
} from "@/lib/chain-transactions/wallet/policyChange";
import type { RuleMember } from "@/lib/chain-transactions/wallet/policyRules";
import type { WalletRulesRead } from "@/lib/chain-transactions/wallet/walletRules";

import type { DoBody, DoField, DoSay } from "../entry";

import {
  memberText,
  type OwnRules,
  refusedAs,
  SAFETY_LANE,
  signersOf,
  time,
  UNREAD,
} from "./wallet-values";

/** The member the rules name to stop a recovery alone, if any. */
function soloMember(rules: WalletRulesRead, nowMs: number): RuleMember | null {
  const policy = policyAt(rules, nowMs);
  return policy.soloStop === null
    ? null
    : (policy.members[policy.soloStop] ?? null);
}

/** What waits, and whether the member named for it can stop it alone. */
function stopNotes(rules: WalletRulesRead, nowMs: number): DoSay[] {
  const waiting = waitingAt(rules, nowMs);
  if (waiting === null || rules.pending === null) {
    return [{ words: "transactions.do.stop.none" }];
  }
  const lines: DoSay[] = [
    {
      words:
        waiting === "recovery"
          ? "transactions.do.stop.recovery"
          : "transactions.do.stop.weakening",
      values: { time: time(rules.pending.appliesAtMs) },
    },
  ];
  const solo = soloMember(rules, nowMs);
  if (waiting === "recovery" && solo !== null) {
    const again = rules.lastSoloStopMs + SOLO_STOP_EVERY_MS;
    lines.push(
      rules.lastSoloStopMs === 0 || again <= nowMs
        ? {
            words: "transactions.do.stop.solo",
            values: { member: memberText(solo) },
          }
        : {
            words: "transactions.do.stop.soloAgain",
            values: { member: memberText(solo), time: time(again) },
          }
    );
  }
  return lines;
}

/** A stop by the one member named for it waits on its own nonce lane. */
function stopLane({ rules, wallet }: OwnRules, nowMs: number): number {
  return rules !== null &&
    rules !== "unknown" &&
    isSoloStop(rules, signersOf(wallet), nowMs)
    ? SOLO_STOP_LANE
    : SAFETY_LANE;
}

/** The stop the chain would refuse, in words; null when it would take it. */
function stopGuard(body: DoBody, reads: OwnRules): DoSay | null {
  const { rules, wallet } = reads;
  if (rules === "unknown") {
    return UNREAD;
  }
  const kind = whole(body["kind"]);
  if (kind === null) {
    return null;
  }
  const nowMs = Date.now();
  const problem = policyCancelProblem({
    body: { kind: Number(kind) },
    rules,
    signers: signersOf(wallet),
    nonceLane: stopLane(reads, nowMs),
    nowMs,
  });
  if (problem === "SOLO_WAIT" && rules !== null) {
    const solo = soloMember(rules, nowMs);
    return {
      words: "transactions.do.stop.soloWait",
      values: {
        member: solo === null ? "" : memberText(solo),
        time: time(rules.lastSoloStopMs + SOLO_STOP_EVERY_MS),
      },
    };
  }
  switch (problem) {
    case null:
      return null;
    case "KIND":
      return { words: "transactions.do.stop.kind" };
    case "SIGNATURE_LIST":
      return { words: "transactions.do.member.signedTwice" };
    case "KEY_NOT_BOUND":
    case "SIGNER_THRESHOLD":
    case "SOLO_WAIT":
    case "NOT_FOUND":
      return refusedAs("POLICY_CANCEL", problem);
  }
}

const STOP_FIELDS: Readonly<Record<string, DoField<OwnRules>>> = {
  kind: {
    kind: "choice",
    choices: [
      {
        value: CANCEL_KIND.WEAKENING,
        words: "transactions.do.stop.fields.kind.choices.1",
      },
      {
        value: CANCEL_KIND.RECOVERY,
        words: "transactions.do.stop.fields.kind.choices.2",
      },
    ],
  },
  // A wallet's own stop names no proposal.
  proposalId: { kind: "fixed", value: () => ZERO32 },
};

export { STOP_FIELDS, stopGuard, stopLane, stopNotes };
