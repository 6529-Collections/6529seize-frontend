"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "@/components/auth/authContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatDate } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  chainGateway,
  type ChainIdentity,
  type ChainIdentityControl,
  type ChainTxStatus,
} from "@/lib/chain-identity/gateway";
import { isFinalStatus } from "@/lib/chain-identity/chainTx";
import { findChange, joinChangeId } from "@/lib/chain-identity/controlChanges";
import { ChainOperationError } from "@/lib/chain-identity/operation";
import {
  startedJoins,
  type StartedJoin,
} from "@/lib/chain-identity/pendingJoin";
import { chainRelay, type RelayOperation } from "@/lib/chain-identity/relay";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { chainErrorMessage } from "./chainErrorMessage";
import { shortHex } from "./chainIdentityUi";
import { appliesOnText, lapsedReasonText } from "./controlWords";
import { useChainClock } from "./useChainClock";

const DATE_TIME: Intl.DateTimeFormatOptions = {
  dateStyle: "medium",
  timeStyle: "short",
};

const RELAY_POLL_MS = 15_000;
const TX_POLL_MS = 5_000;
/** How often a control read older than the join's block is read again. */
const CONTROL_POLL_MS = 15_000;

/** Where the identity's control read stands, as its section reads it. */
export type ControlReadStatus = "ready" | "loading" | "failed";

const httpStatus = (error: unknown): number | null => {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === "number" ? status : null;
};

type RowActions = "withdraw" | "retry" | "signIn" | "dismiss";

/**
 * Past the relay's window, what the chain's answers allow: "checking" while
 * the control read or the transaction is still out, or the read is older
 * than the join's block; "unreadable" when the read failed.
 */
type RowCheck = "none" | "checking" | "unreadable";

interface RowInput {
  readonly wallet: string;
  readonly expired: boolean;
  readonly expiresAtMs: number;
  /** The relay read's HTTP status when it failed (-1: none given). */
  readonly relayError: number | null;
  readonly status: RelayOperation["status"] | undefined;
  readonly allSigned: boolean;
  readonly lastError: string | null;
  /** The chain's answer once sent; null when it doesn't know the join. */
  readonly tx: ChainTxStatus | null | undefined;
  /** The day the join applies, while the control read lists it waiting. */
  readonly waitingOn: string | null;
  /** Why the join didn't apply, while the control read lists it lapsed. */
  readonly lapsedReason: string | null;
  /**
   * A block took the join, and a control read from that block on lists it
   * neither waiting nor lapsed, without the wallet: it was cancelled, or
   * it lapsed and a later change cleared it.
   */
  readonly notAdded: boolean;
  /** The control read lists it, under signing rules: it can't apply. */
  readonly underRules: boolean;
  readonly check: RowCheck;
}

/** Why a sent join the chain ran didn't go through. */
const refusedReason = (locale: SupportedLocale, tx: ChainTxStatus) =>
  tx.result?.name
    ? (chainErrorMessage(
        locale,
        new ChainOperationError("failed", "", tx.result.name)
      ) ?? "")
    : t(locale, "chainIdentity.wallets.reasonUnknown");

/**
 * A join a block refused: its reason, which may not stand while the block
 * isn't final, and its fee isn't certain until it is.
 */
const refusedText = (locale: SupportedLocale, tx: ChainTxStatus) =>
  tx.final === false
    ? t(locale, "chainIdentity.requests.refusedBecause", {
        reason: refusedReason(locale, tx),
      })
    : t(locale, "chainIdentity.wallets.startedRefused", {
        reason: refusedReason(locale, tx),
      });

/** What a started join's row says and offers, from the relay and the chain. */
function rowState(
  locale: SupportedLocale,
  input: RowInput
): { readonly text: string; readonly actions: RowActions } {
  const { status, relayError, tx } = input;
  const sent = status === "SUBMITTED";
  // The control read is the chain's own word on a join it holds, after
  // the relay's signing window too.
  if (input.lapsedReason !== null) {
    return {
      text: t(locale, "chainIdentity.wallets.startedLapsed", {
        wallet: input.wallet,
        reason: input.lapsedReason,
      }),
      actions: "dismiss",
    };
  }
  if (input.waitingOn !== null) {
    return {
      text: t(locale, "chainIdentity.wallets.startedWaiting", {
        wallet: input.wallet,
        date: input.waitingOn,
      }),
      actions: "dismiss",
    };
  }
  if (input.notAdded) {
    return {
      text: t(locale, "chainIdentity.wallets.startedNotAdded", {
        wallet: input.wallet,
      }),
      actions: "dismiss",
    };
  }
  if (input.underRules) {
    return {
      text: t(locale, "chainIdentity.wallets.startedUnderRules", {
        wallet: input.wallet,
      }),
      actions: "dismiss",
    };
  }
  if (input.check === "checking") {
    return {
      text: t(locale, "chainIdentity.wallets.startedChecking", {
        wallet: input.wallet,
      }),
      actions: "dismiss",
    };
  }
  if (input.check === "unreadable") {
    return {
      text: t(locale, "chainIdentity.wallets.startedUnknown"),
      actions: "dismiss",
    };
  }
  // Past the window the relay isn't read: a block's refusal says why.
  if (input.expired && !sent && tx?.status === "failed") {
    return { text: refusedText(locale, tx), actions: "dismiss" };
  }
  // Expired unsent, unknown to the relay, withdrawn, or sent and then
  // unknown to the network after it expired.
  const ended =
    (input.expired && !sent) ||
    relayError === 404 ||
    status === "CANCELLED" ||
    (sent && input.expired && tx === null);
  if (ended) {
    return {
      text: t(locale, "chainIdentity.wallets.startedGone"),
      actions: "dismiss",
    };
  }
  if (relayError === 401 || relayError === 403) {
    return {
      text: t(locale, "chainIdentity.wallets.startedSignIn"),
      actions: "signIn",
    };
  }
  if (relayError !== null) {
    return {
      text: t(locale, "chainIdentity.wallets.startedUnknown"),
      actions: "dismiss",
    };
  }
  if (sent && tx?.status === "failed") {
    return { text: refusedText(locale, tx), actions: "dismiss" };
  }
  if (sent) {
    return {
      text: t(locale, "chainIdentity.wallets.startedSent", {
        wallet: input.wallet,
      }),
      actions: "dismiss",
    };
  }
  if (status === "FAILED") {
    return {
      text: t(locale, "chainIdentity.wallets.startedFailed", {
        reason:
          chainErrorMessage(locale, new Error(input.lastError ?? "")) ?? "",
      }),
      actions: "dismiss",
    };
  }
  if (input.allSigned && input.lastError) {
    return {
      text: t(locale, "chainIdentity.wallets.startedUnreachable"),
      actions: "retry",
    };
  }
  return {
    text: t(locale, "chainIdentity.wallets.started", {
      wallet: input.wallet,
      date: formatDate(locale, input.expiresAtMs, DATE_TIME),
    }),
    actions: "withdraw",
  };
}

/**
 * One join this browser started, as 6529.io's relay holds it: waiting for
 * the new wallet, sent, refused, or ended. Once both wallets have signed it
 * follows the transaction on the 6529 Network until it is final, and
 * refreshes the identity each time it moves. Done once a block holds it:
 * the identity read at the head has the wallet, and the row says it is
 * final in a few minutes. It goes once the block is final. Under the
 * identity control rule (rule version 11) the identity's control read
 * decides first, before the relay's window: a join it lists as waiting
 * says the day it applies, one it lists as lapsed says why it didn't, and
 * one a block took that it no longer lists says the wallet wasn't added.
 * Past the relay's window, until the control read and the transaction are
 * both in, and the read is from the join's block on, it says it is
 * checking, never that the join ended; it re-reads an older read. It can
 * always be taken off this list.
 */
export default function ChainStartedJoin({
  join,
  identity,
  control = null,
  controlStatus = "ready",
  onChanged,
}: {
  readonly join: StartedJoin;
  readonly identity: ChainIdentity;
  /** The identity's control read, when there is one. */
  readonly control?: ChainIdentityControl | null | undefined;
  /** Whether that read is in: null above is then a node without one. */
  readonly controlStatus?: ControlReadStatus | undefined;
  readonly onChanged: () => void;
}) {
  const locale = useBrowserLocale();
  const { requestAuth } = useAuth();
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const lastTxStatus = useRef<string | undefined>(undefined);
  const queryClient = useQueryClient();
  // Joined once either read has the wallet: the control read can be ahead
  // of the identity's.
  const isJoining = (item: string) =>
    item.toLowerCase() === join.joiningWallet.toLowerCase();
  const joined =
    identity.wallets.some(isJoining) ||
    (control?.wallets.some((item) => isJoining(item.wallet)) ?? false);
  const nowMs = useChainClock();
  const expired = join.expiresAtMs <= nowMs;
  // Where the identity's control read has this join: waiting (only while
  // the rule decides: under a policy it is sure to lapse), or lapsed.
  const changeId = control ? joinChangeId(join.txId) : null;
  const waitingChange =
    control?.decides === true ? findChange(control.pending, changeId) : null;
  const lapsedChange = control ? findChange(control.lapsed, changeId) : null;
  const listed =
    lapsedChange !== null ||
    (control !== null && findChange(control.pending, changeId) !== null);

  const relay = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "relay", join.txId],
    queryFn: ({ signal }) => chainRelay.get(join.txId, signal),
    enabled: !joined && !expired,
    refetchInterval: (query) =>
      query.state.data?.status === "PENDING" ? RELAY_POLL_MS : false,
    // A 4xx answer (signed out, unknown, ended) won't change by asking again.
    retry: (failures, error) => {
      const status = httpStatus(error);
      return failures < 1 && (status === null || status === 0 || status >= 500);
    },
  });
  const status = relay.data?.status;
  const tx = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "tx", join.txId],
    queryFn: ({ signal }) => chainGateway.getTx(join.txId, signal),
    // Followed until final, also once the identity has the wallet (after a
    // reload too, when the relay isn't read): a block that isn't kept
    // takes it out again. Read too once the relay's window has passed, or
    // while the control read lists it: a block may hold it all the same.
    enabled: status === "SUBMITTED" || joined || listed || expired,
    refetchInterval: (query) => {
      const data = query.state.data;
      // Final, refused in a final block, or gone from the network after the
      // join expired. A refusal in a block not final may not stand.
      const settled =
        data?.status === "final" ||
        (data?.status === "failed" && data.final !== false) ||
        (data === null && join.expiresAtMs <= Date.now());
      return settled ? false : TX_POLL_MS;
    },
  });
  const txStatus = tx.data?.status;
  // Where the chain leaves it for good: final, refused in a final block,
  // or no node knows it after it expired. Only then does the join go: a
  // block not kept (back in the pool, not found, or refused in a block not
  // final) leaves it followed, and the identity read again drops the wallet.
  const settled =
    tx.data !== undefined &&
    (tx.data === null
      ? join.expiresAtMs <= nowMs
      : isFinalStatus(tx.data) ||
        (tx.data.status === "failed" && tx.data.final !== false));
  // In a block, its result OK, not final yet: the wallet shows already.
  // Until the chain has answered, a join the identity shows counts as that.
  const inBlock =
    (tx.data?.status === "in_block" && tx.data.final !== true) ||
    (joined && tx.data === undefined);

  // Each move of the join re-reads the identity, at the head: into a
  // block, final, refused, or out of a block that wasn't kept.
  const txKey = tx.data === null ? "none" : txStatus;
  useEffect(() => {
    if (txKey === undefined || txKey === lastTxStatus.current) {
      return;
    }
    const first = lastTxStatus.current === undefined;
    lastTxStatus.current = txKey;
    // At first, only a block that took it changes the identity.
    if (!first || txKey === "in_block" || txKey === "final") {
      onChanged();
    }
  }, [txKey, onChanged]);

  useEffect(() => {
    if (joined && settled) {
      startedJoins.remove(join.txId);
    }
  }, [joined, settled, join.txId]);

  // Past the relay's window the row rests on the chain's answers.
  const pastWindow = expired && status !== "SUBMITTED";
  // The height of the block that took it, OK: in a block or final.
  const blockHeight =
    tx.data?.status === "in_block" || tx.data?.status === "final"
      ? (tx.data.height ?? null)
      : null;
  const readHeight = control?.readHeight ?? null;
  // A read from before the join's block can't say where the join went,
  // so it is read again, whatever the relay last said: a SUBMITTED kept
  // from before its window passed too.
  const readLags =
    !joined &&
    control?.decides === true &&
    !listed &&
    blockHeight !== null &&
    readHeight !== null &&
    readHeight < blockHeight;
  // Only the control read is read again: the identity's other reads stay.
  const principalId = identity.principalId;
  useEffect(() => {
    if (!readLags) {
      return;
    }
    const timer = setInterval(
      () =>
        void queryClient.invalidateQueries({
          queryKey: [QueryKey.CHAIN_IDENTITY, "control", principalId],
        }),
      CONTROL_POLL_MS
    );
    return () => clearInterval(timer);
  }, [readLags, queryClient, principalId]);

  if (joined) {
    if (settled) {
      return null;
    }
    // Still shown by the identity, until it is read again: done until
    // final, refused by a block not final (its reason, which may not
    // stand), or waiting for a block.
    const refusedNotFinal =
      tx.data?.status === "failed" && tx.data.final === false ? tx.data : null;
    let line = inBlockWords(locale).stageWaiting;
    if (inBlock) {
      line = inBlockWords(locale).stageDone;
    } else if (refusedNotFinal) {
      line = t(locale, "chainIdentity.requests.refusedBecause", {
        reason: refusedReason(locale, refusedNotFinal),
      });
    }
    return (
      <li className="tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-p-3">
        <p aria-live="polite" className="tw-m-0 tw-text-sm tw-text-iron-200">
          {line}
        </p>
      </li>
    );
  }

  const wallet = shortHex(join.joiningWallet);
  const dismiss = () => startedJoins.remove(join.txId);
  const run = async (step: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await step();
    } catch (error) {
      setActionError(chainErrorMessage(locale, error));
    } finally {
      setBusy(false);
    }
  };
  // A final, kept join the control read, made at its block or later,
  // lists neither as a change nor among the identity's wallets.
  const notAdded =
    control?.decides === true &&
    !listed &&
    tx.data !== undefined &&
    tx.data !== null &&
    isFinalStatus(tx.data) &&
    tx.data.height !== undefined &&
    control.readHeight !== undefined &&
    control.readHeight !== null &&
    control.readHeight >= tx.data.height &&
    !control.wallets.some(
      (item) => item.wallet.toLowerCase() === join.joiningWallet.toLowerCase()
    );
  let check: RowCheck = "none";
  if (pastWindow && tx.data !== null) {
    if (controlStatus === "failed") {
      check = "unreadable";
    } else if (
      controlStatus === "loading" ||
      tx.data === undefined ||
      readLags
    ) {
      check = "checking";
    } else if (
      control?.decides === true &&
      !listed &&
      blockHeight !== null &&
      readHeight === null
    ) {
      // A node that doesn't say where it read can't show it wasn't added.
      check = "unreadable";
    } else if (
      control?.decides === true &&
      !listed &&
      tx.data.status === "in_block" &&
      !isFinalStatus(tx.data)
    ) {
      // Followed until final: each move reads the identity again.
      check = "checking";
    }
  }
  const { text, actions } = rowState(locale, {
    wallet,
    expired,
    expiresAtMs: join.expiresAtMs,
    relayError: relay.isError ? (httpStatus(relay.error) ?? -1) : null,
    status,
    allSigned: relay.data?.signers.every((entry) => entry.signed) ?? false,
    lastError: relay.data?.last_error ?? null,
    tx: tx.data,
    waitingOn: waitingChange
      ? appliesOnText(locale, waitingChange.dueMs)
      : null,
    lapsedReason: lapsedChange
      ? lapsedReasonText(locale, lapsedChange.reasonCode)
      : null,
    notAdded,
    underRules:
      control !== null &&
      !control.decides &&
      findChange(control.pending, changeId) !== null,
    check,
  });

  return (
    <li className="tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-p-3">
      <p aria-live="polite" className="tw-m-0 tw-text-sm tw-text-iron-200">
        {text}
      </p>
      <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-2">
        {actions === "retry" && (
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await chainRelay.retry(join.txId);
                await relay.refetch();
              })
            }
          >
            {t(locale, "chainIdentity.wallets.sendAgain")}
          </Button>
        )}
        {actions === "signIn" && (
          <Button
            variant="primary"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await requestAuth();
                await relay.refetch();
              })
            }
          >
            {t(locale, "chainIdentity.requests.signInAction")}
          </Button>
        )}
        {(actions === "withdraw" || actions === "retry") && (
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await chainRelay.cancel(join.txId);
                dismiss();
              })
            }
          >
            {t(locale, "chainIdentity.wallets.withdraw")}
          </Button>
        )}
        {(actions === "dismiss" ||
          actions === "signIn" ||
          actionError !== null) && (
          <Button variant="secondary" size="sm" onClick={dismiss}>
            {t(locale, "chainIdentity.wallets.dismiss")}
          </Button>
        )}
      </div>
      {(actions === "withdraw" || actions === "retry") && (
        <p className="tw-mb-0 tw-mt-2 tw-text-xs tw-text-iron-400">
          {t(locale, "chainIdentity.wallets.withdrawNote", {
            wallet,
            date: formatDate(locale, join.expiresAtMs, DATE_TIME),
          })}
        </p>
      )}
      {actionError && (
        <p role="alert" className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-error">
          {actionError}
        </p>
      )}
    </li>
  );
}
