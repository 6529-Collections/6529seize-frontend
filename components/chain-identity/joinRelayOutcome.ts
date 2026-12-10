import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import type { ChainTxStatus } from "@/lib/chain-identity/gateway";
import {
  awaitFinal,
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import type { RelayOperation } from "@/lib/chain-identity/relay";
import { chainRefusalName, feeRefusalCause } from "./chainErrorMessage";

/** The identity's name at the start of a sentence, and inside one. */
export interface IdentityNames {
  readonly start: string;
  readonly mid: string;
}

/**
 * What the relay did with a complete join: refused it for good (`onEnded`),
 * couldn't reach the chain (`onUnsent`; the signatures are kept), or sent
 * it, and then the wait until a block holds it with its result known. The
 * join is done from then, with the status that says so: its block is
 * final in a few minutes, and the identity reads at the head have the
 * wallet already. Nothing about the join waits for final here.
 */
export async function settleRelayed(
  locale: SupportedLocale,
  op: RelayOperation,
  names: IdentityNames,
  onEnded: () => void,
  onUnsent: () => void
): Promise<ChainTxStatus> {
  if (op.status === "FAILED") {
    onEnded();
    // The relay words the chain's refusal itself: only its code is read
    // from it, and the reason is put from this wallet's side.
    const refusal = new Error(op.last_error ?? "");
    throw new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.requests.refusedBecause", {
        reason: joinerReason(
          locale,
          chainRefusalName(refusal),
          names,
          feeRefusalCause(refusal)
        ),
      })
    );
  }
  if (op.status !== "SUBMITTED") {
    onUnsent();
    throw new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.requests.unreachable")
    );
  }
  try {
    return await awaitFinal(op.tx_id, undefined, undefined, "included");
  } catch (error) {
    // The chain ran the join and it failed: say it from this wallet's side.
    if (error instanceof ChainOperationError && error.reason === "failed") {
      if (!isRefusedNotFinal(error)) {
        onEnded();
      }
      throw joinerRefusal(locale, error, names);
    }
    throw error;
  }
}

/**
 * A block's refusal of the join (`error`, reason "failed"), from the
 * joining wallet's side.
 */
export function joinerRefusal(
  locale: SupportedLocale,
  error: ChainOperationError,
  names: IdentityNames
): ChainOperationError {
  const reason = joinerReason(locale, error.resultName, names);
  if (isRefusedNotFinal(error)) {
    // A block the node says isn't final: the refusal may not stand, and
    // who paid what isn't certain until it is. The request stays, and the
    // refusal is followed until its block is final (its status goes with
    // the words).
    return new ChainOperationError(
      "stated",
      t(locale, "chainIdentity.requests.refusedBecause", { reason }),
      null,
      {},
      error.context
    );
  }
  return new ChainOperationError(
    "stated",
    t(locale, "chainIdentity.requests.failedInBlock", {
      identity: names.mid,
      reason,
    })
  );
}

/** Why a join failed, as the joining wallet would put it. */
function joinerReason(
  locale: SupportedLocale,
  name: string | null,
  names: IdentityNames,
  feeCause: ReturnType<typeof feeRefusalCause> = null
): string {
  const identity = names.start;
  switch (name) {
    case "ADDRESS_BOUND":
    case "CLUSTER_BOUND":
      return t(locale, "chainIdentity.requests.bound");
    case "REJOIN_WAIT":
      return t(locale, "chainIdentity.requests.mustWait");
    case "IDENTITY_FULL":
      return t(locale, "chainIdentity.requests.full", { identity });
    case "FEE_UNCOVERED":
      return feeCause === "limit"
        ? t(locale, "chainIdentity.requests.feeRose")
        : t(locale, "chainIdentity.requests.feeShortfall", { identity });
    case "INSUFFICIENT_BALANCE":
      return t(locale, "chainIdentity.requests.feeShortfall", { identity });
    case "NONCE":
    case "NONCE_WINDOW":
    case "REPLACEMENT_UNDERPRICED":
      return t(locale, "chainIdentity.requests.otherChangeFirst", {
        identity,
      });
    case "EXPIRED":
    case "EXPIRED_AT_EXECUTION":
    case "MEMPOOL_TTL":
      return t(locale, "chainIdentity.requests.expired");
    case "KEY_NOT_BOUND":
      return t(locale, "chainIdentity.requests.askerLeft", {
        identity: names.mid,
      });
    case "IDENTITY_HELD":
    case "PRINCIPAL_INACTIVE":
    case "PRINCIPAL_RECONCILING":
      return t(locale, "chainIdentity.requests.identityBusy", { identity });
    case null:
      return t(locale, "chainIdentity.requests.refused");
    default:
      return t(locale, "chainIdentity.requests.refusedCode", { name });
  }
}
