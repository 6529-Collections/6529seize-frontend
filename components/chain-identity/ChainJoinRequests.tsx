"use client";

import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useState } from "react";
import type { Hex } from "viem";
import type { Config } from "wagmi";
import { useAuth } from "@/components/auth/authContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { formatUtcDateTime } from "@/i18n/format";
import type { SupportedLocale } from "@/i18n/locales";
import { t } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import {
  chainGateway,
  type ChainDraft,
  type ChainTxStatus,
  type ChainWalletMembership,
} from "@/lib/chain-identity/gateway";
import {
  heldJoinDraft,
  joinRequester,
  joinReadiness,
  ROLE_JOINER,
  type JoinReadiness,
} from "@/lib/chain-identity/joins";
import {
  ChainOperationError,
  isRefusedNotFinal,
} from "@/lib/chain-identity/operation";
import { chainRelay, type RelayOperation } from "@/lib/chain-identity/relay";
import {
  findChange,
  joinChangeId,
  joinStart,
  type JoinStart,
  MAX_WAITING_PER_IDENTITY,
  MAX_WAITING_PER_WALLET,
} from "@/lib/chain-identity/controlChanges";
import { isFinalStatus } from "@/lib/chain-identity/chainTx";
import { walletSigner } from "@/lib/chain-identity/signers";
import { isRefusedInBlock } from "@/lib/chain-waves/inBlock";
import { inBlockWords } from "@/lib/chain-waves/inBlockWords";
import { getAuthJwt, getWalletAddress } from "@/services/auth/auth.utils";
import ChainActionStatus from "./ChainActionStatus";
import { chainErrorMessage, chainFailureText } from "./chainErrorMessage";
import { ChainSection, shortHex } from "./chainIdentityUi";
import JoinCardLines from "./JoinCardLines";
import {
  type IdentityNames,
  joinerRefusal,
  settleRelayed,
} from "./joinRelayOutcome";
import {
  type ChainActionState,
  mayStillGoIn,
  shownBeforeHandOff,
  stateOf,
  useChainAction,
} from "./useChainAction";
import { useChainClock } from "./useChainClock";
import { useJoinDayReads } from "./useJoinDayReads";
import { useJoinHandOff } from "./useJoinHandOff";
import { appliesOnText } from "./controlWords";

const REQUESTS_POLL_MS = 30_000;

const signedInAs = (wallet: Hex): boolean =>
  getWalletAddress()?.toLowerCase() === wallet.toLowerCase() &&
  getAuthJwt() !== null;

/**
 * Follows a join sent again until its block is final, so the page can say
 * where it stands. Best effort: the join is in.
 */
function followJoin(op: RelayOperation, wallet: Hex, status: ChainTxStatus) {
  const follow = async () => {
    const { followWrite } = await import("@/lib/chain-waves/followWrite");
    await followWrite(heldJoinDraft(op, wallet), status, {
      wallet,
      write: null,
    });
  };
  follow().catch(() => undefined);
}

/** The held join checked for this wallet, or null when it can't be. */
function checkedJoin(op: RelayOperation, wallet: Hex): ChainDraft | null {
  try {
    return heldJoinDraft(op, wallet);
  } catch {
    return null;
  }
}

/**
 * Whether this wallet can join the request's identity: null while its state
 * is read, undefined when it couldn't be (the chain decides). It may rejoin
 * the identity it left at once; any other waits.
 */
function readinessFor(
  walletState: ChainWalletMembership | null | undefined,
  rejoinWaitMs: number | null,
  nowMs: number,
  principal: Hex | null
): JoinReadiness | null | undefined {
  if (walletState === undefined) {
    return undefined;
  }
  return walletState === null
    ? null
    : joinReadiness(walletState, rejoinWaitMs, nowMs, principal);
}

/** The identity's handle, or its short id as it reads in a sentence. */
function identityNames(
  locale: SupportedLocale,
  principal: Hex | null,
  handle: string | null | undefined
): IdentityNames {
  if (handle) {
    return { start: handle, mid: handle };
  }
  const id = principal ? shortHex(principal) : "";
  return {
    start: t(locale, "chainIdentity.requests.noHandleStart", { id }),
    mid: t(locale, "chainIdentity.requests.noHandle", { id }),
  };
}

/** A join the asking wallet can't start now, under the identity control
 * rule: the chain refuses a wallet that isn't senior (0x2116 NOT_SENIOR)
 * and one past the limits on waiting changes (0x2117 CHANGE_LIMIT). */
const startRefused = (start: JoinStart | null): boolean =>
  start?.kind === "tooNew" ||
  start?.kind === "walletLimit" ||
  start?.kind === "identityLimit";

function startBlockedText(
  locale: SupportedLocale,
  start: JoinStart | null,
  names: IdentityNames
): string | null {
  if (start?.kind === "tooNew") {
    return t(locale, "chainIdentity.requests.requesterTooNew", {
      identity: names.mid,
    });
  }
  if (start?.kind === "walletLimit") {
    return t(locale, "chainIdentity.requests.requesterWalletLimit", {
      identity: names.mid,
      count: MAX_WAITING_PER_WALLET,
    });
  }
  if (start?.kind === "identityLimit") {
    return t(locale, "chainIdentity.requests.requesterIdentityLimit", {
      identity: names.start,
      count: MAX_WAITING_PER_IDENTITY,
    });
  }
  return null;
}

/** Why the request can't be signed here, or null when it can. */
function blockedReason(
  locale: SupportedLocale,
  input: {
    readonly checked: boolean;
    readonly expired: boolean;
    readonly stranger: boolean;
    readonly readiness: JoinReadiness | null | undefined;
    readonly names: IdentityNames;
  }
): string | null {
  const { readiness } = input;
  if (!input.checked) {
    return t(locale, "chainIdentity.requests.notJoin");
  }
  if (input.expired) {
    return t(locale, "chainIdentity.requests.expired");
  }
  if (input.stranger) {
    return t(locale, "chainIdentity.requests.notFromIdentity", {
      identity: input.names.mid,
    });
  }
  if (readiness?.kind === "bound") {
    return t(locale, "chainIdentity.requests.bound");
  }
  if (readiness?.kind === "waiting") {
    return t(locale, "chainIdentity.requests.waiting", {
      left: formatUtcDateTime(locale, readiness.leftMs),
      until: formatUtcDateTime(locale, readiness.untilMs),
    });
  }
  return null;
}

function JoinRequestCard({
  op,
  wallet,
  config,
  walletState,
  rejoinWaitMs,
  noticeShown,
  onChanged,
  onActive,
  onGone,
  onIncluded,
}: {
  readonly op: RelayOperation;
  readonly wallet: Hex;
  readonly config: Config;
  /** Null while it is read; undefined when it couldn't be (the chain decides). */
  readonly walletState: ChainWalletMembership | null | undefined;
  readonly rejoinWaitMs: number | null;
  /**
   * The sign-in or load-error line shows above the list: a join can't be
   * signed then, so none is offered.
   */
  readonly noticeShown: boolean;
  readonly onChanged: () => void;
  /** Keeps the card on the page while its join is under way. */
  readonly onActive: (op: RelayOperation) => void;
  /** Takes a declined request off the page. */
  readonly onGone: (txId: Hex) => void;
  /** Hears the join once a block holds it: the page shows where it stands. */
  readonly onIncluded?: ((txId: Hex, final: boolean) => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const { activeProfileProxy } = useAuth();
  // The card goes once the join is handed to the page, which shows where
  // it stands from then.
  const {
    handedOff,
    setHandedOff,
    readControl,
    handOff,
    keepHeight,
    joinEnd,
    blockNotKept,
    heard,
  } = useJoinHandOff(op, onIncluded);
  const action = useChainAction(
    (_draft, final) => {
      handOff(final);
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  // Both signatures are with 6529.io, which couldn't reach the chain yet.
  const [unsent, setUnsent] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendText, setResendText] = useState<string | null>(null);
  // Send again put the join in: it is signed, whatever the reads say yet.
  const [resent, setResent] = useState(false);
  // After Send again the action follows nothing: only the hand-off hears
  // that the join's time passed, or that a final block refused it.
  const heardEnd = resent ? joinEnd : null;
  // Or that its block wasn't kept, until a block takes it or it ends, as
  // after signing.
  const heardNotKept = resent && blockNotKept && heardEnd === null;
  // And its last move. A refusal shows as one does after signing, in the
  // joining wallet's words: a final block's above the ended line.
  const heardMove = resent ? heard : null;
  const heardRefusal =
    heardMove !== null &&
    (heardMove.phase === "failed" || isRefusedInBlock(heardMove))
      ? stateOf(heardMove)
      : null;
  const [declining, setDeclining] = useState(false);
  const [declineError, setDeclineError] = useState<string | null>(null);
  // The relay refused it for good: this request can't be signed again.
  const [endedByRelay, setEnded] = useState(false);
  // Nor once a final block refused it, or kept a refusal followed from a
  // block not final.
  const failedError =
    action.state.kind === "failed" ? action.state.error : null;
  const ended =
    endedByRelay ||
    heardEnd === "failed" ||
    (failedError instanceof ChainOperationError &&
      failedError.reason === "failed" &&
      !isRefusedNotFinal(failedError));
  const requester = joinRequester(op);
  const identity = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "identity", op.principal],
    queryFn: ({ signal }) =>
      chainGateway.getIdentity(op.principal as Hex, signal),
    enabled: op.principal !== null,
    staleTime: 30_000,
  });
  // The requester identity's control read (rule version 11): with two or
  // more long-standing wallets, a join one of them signs waits.
  const control = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "control", op.principal],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityControl(op.principal as Hex, signal),
    enabled: op.principal !== null,
    staleTime: 5_000,
  });
  // Listed as waiting only while the rule decides: under a policy it is
  // sure to lapse.
  const waitingChange =
    control.data?.decides === true
      ? findChange(control.data.pending, joinChangeId(op.tx_id))
      : null;
  const nowMs = useChainClock();
  const { lapsedJoin, gone, waited, waitingShown } = useJoinDayReads({
    txId: op.tx_id,
    principal: op.principal,
    wallet,
    control: control.data,
    controlReadAt: control.dataUpdatedAt,
    waitingChange,
    walletState,
    nowMs,
    actionLapsed:
      (action.state.kind === "unkept" && action.state.lapsed) ||
      heardEnd === "lapsed",
    onIncluded,
    onChanged,
  });
  // What the asking wallet's join does, until a read lists it: then it
  // counts against the limits itself.
  const start =
    control.data !== undefined && requester !== null && waitingChange === null
      ? joinStart(control.data, requester, nowMs)
      : null;
  const waitMs = start?.kind === "waits" ? start.delayMs : null;
  const checkedDraft = checkedJoin(op, wallet);
  const readiness = readinessFor(
    walletState,
    rejoinWaitMs,
    nowMs,
    op.principal
  );
  // The signed header's expiry, not the relay's copy of it.
  const expiresAtMs = checkedDraft
    ? Number(checkedDraft.envelope.header["expiresAt"])
    : op.expires_at;
  const names = identityNames(locale, op.principal, identity.data?.handle);
  // The action's state as the card shows it. A block's refusal heard as a
  // move, after signing or after Send again, is put in the joining
  // wallet's words, as when 6529.io sends the join. The action's own state
  // stays as it is.
  const heardOrAction = heardRefusal ?? action.state;
  const shownState: ChainActionState =
    heardOrAction.kind === "failed" &&
    heardOrAction.error instanceof ChainOperationError &&
    heardOrAction.error.reason === "failed"
      ? {
          kind: "failed",
          error: joinerRefusal(locale, heardOrAction.error, names),
        }
      : heardOrAction;

  const sign = () => {
    onActive(op);
    setHandedOff(false);
    void action.prepare(async () => {
      // A proxy can't sign here. The joining wallet isn't checked against
      // the identity 6529.io shows as signed in: it is joining another
      // identity. walletSigner still refuses a wallet switched away.
      if (activeProfileProxy) {
        throw new ChainOperationError(
          "signer_mismatch",
          t(locale, "chainIdentity.error.PROXY_ACTIVE"),
          "PROXY_ACTIVE"
        );
      }
      // Then read again: the card may have been open a while, and what the
      // wallet is told before it signs comes from this read. A requester
      // the chain would refuse gets its reason on the card, and nothing to
      // sign.
      const fresh = await readControl();
      if (
        requester !== null &&
        startRefused(joinStart(fresh, requester, Date.now()))
      ) {
        return null;
      }
      return {
        // Checked again here: what the wallet signs is exactly this join.
        draft: heldJoinDraft(op, wallet),
        signer: walletSigner(config, wallet),
        payer: "identity",
        submit: async (draft, signature) => {
          const relayed = await chainRelay.sign(draft.txId, {
            role: ROLE_JOINER,
            key_type: 1,
            sig: signature,
          });
          const status = await settleRelayed(
            locale,
            relayed,
            names,
            () => setEnded(true),
            () => setUnsent(true)
          );
          keepHeight(relayed, status);
          return status;
        },
      };
    });
  };

  // The relay takes a retry from any of the join's signers.
  const resend = async () => {
    setResending(true);
    setResendText(null);
    try {
      const relayed = await chainRelay.retry(op.tx_id);
      const status = await settleRelayed(
        locale,
        relayed,
        names,
        () => setEnded(true),
        () => setUnsent(true)
      );
      keepHeight(relayed, status);
      setUnsent(false);
      setResent(true);
      // The first try's error no longer stands.
      action.cancel();
      setResendText(
        isFinalStatus(status)
          ? t(locale, "chainIdentity.action.done")
          : inBlockWords(locale).stageDone
      );
      followJoin(op, wallet, status);
      handOff(isFinalStatus(status));
      onChanged();
    } catch (error) {
      setResendText(chainFailureText(locale, error));
    } finally {
      setResending(false);
    }
  };

  const decline = async () => {
    setDeclining(true);
    setDeclineError(null);
    try {
      await chainRelay.cancel(op.tx_id);
      onGone(op.tx_id);
      onChanged();
    } catch (error) {
      setDeclineError(chainErrorMessage(locale, error));
    } finally {
      setDeclining(false);
    }
  };

  // The relay names the identity; the chain would refuse a requester that
  // isn't one of its wallets, so the card doesn't claim the identity asked.
  const requesterInIdentity =
    requester !== null &&
    (identity.data?.wallets ?? []).some(
      (item) => item.toLowerCase() === requester.toLowerCase()
    );
  // Whether the join waits decides what the wallet is told before it
  // signs, and whether the page may call it done: so no signing until the
  // control read is in, and none when it can't be read.
  const controlKnown = control.data !== undefined;
  const controlFailed = control.isError && !controlKnown;
  // This wallet's signature went through, Send again put it in, or a read
  // listed the join: no second signing, and no reason against signing is
  // shown.
  const signed =
    action.state.kind === "done" ||
    action.state.kind === "unkept" ||
    action.state.kind === "unfollowed" ||
    resent ||
    waited ||
    waitingChange !== null ||
    lapsedJoin !== null ||
    gone;
  // A join whose block wasn't kept can still go into a later one until its
  // time passes (`signed` is true then), and so can one that a block not
  // final refused, whether signing's own answer or a later move said so:
  // it hasn't failed to go through.
  const goneShown =
    gone &&
    !(
      (action.state.kind === "unkept" && !action.state.lapsed) ||
      heardNotKept ||
      (shownState.kind === "failed" && mayStillGoIn(shownState))
    );
  const controlUnread = controlFailed
    ? t(locale, "chainIdentity.requests.controlUnread", {
        identity: names.mid,
      })
    : null;
  const blocked = signed
    ? null
    : (blockedReason(locale, {
        checked: checkedDraft !== null,
        expired: expiresAtMs <= nowMs,
        stranger: identity.isSuccess && !requesterInIdentity,
        readiness,
        names,
      }) ??
      controlUnread ??
      startBlockedText(locale, start, names));
  // After Send again, where the join went replaces what Send again gave:
  // the ended line, the line for a join whose time passed, the action's
  // line for a block not kept or for a final block, or a refusal. Once a
  // block takes it, what Send again gave shows again.
  let resendShown = resendText;
  if (heardEnd === "failed" || heardRefusal !== null) {
    resendShown = null;
  } else if (heardEnd === "lapsed") {
    resendShown = t(locale, "chainIdentity.action.notKeptLapsed");
  } else if (heardNotKept) {
    resendShown = inBlockWords(locale).stageWaiting;
  } else if (heardMove?.phase === "final") {
    resendShown = t(locale, "chainIdentity.action.done");
  }

  return (
    <li className="tw-rounded-lg tw-border tw-border-solid tw-border-primary-400/30 tw-bg-primary-400/5 tw-p-3">
      <p className="tw-m-0 tw-text-sm tw-text-iron-200">
        {t(
          locale,
          identity.isSuccess && !requesterInIdentity
            ? "chainIdentity.requests.fromStranger"
            : "chainIdentity.requests.from",
          {
            identity:
              identity.isSuccess && !requesterInIdentity
                ? names.mid
                : names.start,
            wallet: requester ? shortHex(requester) : "",
            date: formatUtcDateTime(locale, expiresAtMs),
          }
        )}
      </p>
      {blocked && (
        <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300">{blocked}</p>
      )}
      {blocked === null && !controlKnown && !ended && (
        <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300">
          {t(locale, "chainIdentity.requests.checking", {
            identity: names.mid,
          })}
        </p>
      )}
      <div className="tw-mt-3 tw-flex tw-flex-wrap tw-gap-2">
        {!noticeShown &&
          blocked === null &&
          !signed &&
          readiness !== null &&
          identity.isSuccess &&
          controlKnown &&
          !ended &&
          !unsent && (
            <Button
              variant="primary"
              size="sm"
              disabled={action.busy || action.state.kind === "confirm"}
              onClick={sign}
            >
              {t(locale, "chainIdentity.requests.review")}
            </Button>
          )}
        {unsent && !ended && (
          <Button
            variant="primary"
            size="sm"
            disabled={resending}
            onClick={() => void resend()}
          >
            {t(locale, "chainIdentity.wallets.sendAgain")}
          </Button>
        )}
        {!unsent &&
          !ended &&
          heardEnd === null &&
          action.state.kind !== "done" &&
          action.state.kind !== "unkept" &&
          action.state.kind !== "unfollowed" && (
            <Button
              variant="secondary"
              size="sm"
              disabled={action.busy || declining}
              onClick={() => void decline()}
            >
              {t(locale, "chainIdentity.requests.decline")}
            </Button>
          )}
      </div>
      <ChainActionStatus
        state={shownBeforeHandOff(
          shownState,
          handedOff || lapsedJoin !== null || goneShown
        )}
        note={
          waitMs === null
            ? t(locale, "chainIdentity.requests.joinNote", {
                identity: names.mid,
              })
            : t(locale, "chainIdentity.requests.joinNoteWaits", {
                identity: names.mid,
                date: appliesOnText(locale, nowMs + waitMs),
              })
        }
        feeText={(amount) =>
          t(locale, "chainIdentity.requests.feeFromIdentity", { amount })
        }
        onConfirm={() => void action.confirm()}
        onCancel={action.cancel}
      />
      {ended && (
        <p className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-iron-300">
          {t(locale, "chainIdentity.requests.ended")}
        </p>
      )}
      <JoinCardLines
        locale={locale}
        names={names}
        waitingChange={waitingShown}
        lapsedJoin={lapsedJoin}
        gone={goneShown}
        resendText={resendShown}
      />
      {declineError && (
        <p role="alert" className="tw-mb-0 tw-mt-2 tw-text-sm tw-text-error">
          {declineError}
        </p>
      )}
    </li>
  );
}

/**
 * Requests to add the connected wallet to an identity: another wallet signed
 * IDENTITY_JOIN first, and 6529.io's relay holds it for this wallet. The
 * relay shows them only to this wallet's 6529.io session.
 */
export default function ChainJoinRequests({
  wallet,
  config,
  rejoinWaitMs,
  onChanged,
  onIncluded,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly rejoinWaitMs: number | null;
  readonly onChanged: () => void;
  /** Hears a join once a block holds it: the page shows where it stands. */
  readonly onIncluded?: ((txId: Hex, final: boolean) => void) | undefined;
}) {
  const locale = useBrowserLocale();
  const { requestAuth } = useAuth();
  const [, setSignInTick] = useState(0);
  // Requests this wallet started to sign stay on the page: once signed, the
  // relay stops listing them, before the chain has answered.
  const [kept, setKept] = useState<readonly RelayOperation[]>([]);
  const keep = (op: RelayOperation) =>
    setKept((current) =>
      current.some((item) => item.tx_id === op.tx_id)
        ? current
        : [...current, op]
    );
  const signedIn = signedInAs(wallet);
  const requests = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "join-requests", wallet.toLowerCase()],
    queryFn: ({ signal }) => chainRelay.waiting(signal),
    enabled: signedIn,
    refetchInterval: REQUESTS_POLL_MS,
  });
  const listed = (requests.data ?? []).filter((op) =>
    op.signers.some(
      (entry) =>
        entry.role === ROLE_JOINER &&
        !entry.signed &&
        entry.signer.toLowerCase() === wallet.toLowerCase()
    )
  );
  const mine = [
    ...listed,
    ...kept.filter((op) => !listed.some((item) => item.tx_id === op.tx_id)),
  ];
  const membership = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "membership", wallet.toLowerCase()],
    queryFn: ({ signal }) => chainGateway.getWalletMembership(wallet, signal),
    enabled: mine.length > 0,
    staleTime: 5_000,
  });
  // Null while it is read; undefined when it couldn't be (the chain decides).
  let walletState: ChainWalletMembership | null | undefined = null;
  if (membership.data) {
    walletState = membership.data;
  } else if (membership.isError) {
    walletState = undefined;
  }

  const changed = () => {
    void requests.refetch();
    onChanged();
  };

  // Signed out, or the list can't be read: this line says so.
  let notice: ReactNode = null;
  const listStatus = (requests.error as { status?: unknown } | null)?.status;
  if (!signedIn) {
    notice = (
      <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.07] tw-px-4 tw-py-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "chainIdentity.requests.signIn")}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            void requestAuth().then(() => setSignInTick((tick) => tick + 1))
          }
        >
          {t(locale, "chainIdentity.requests.signInAction")}
        </Button>
      </div>
    );
  } else if (requests.isError && (listStatus === 401 || listStatus === 403)) {
    notice = (
      <div className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.07] tw-px-4 tw-py-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between">
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "chainIdentity.requests.signIn")}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() =>
            void requestAuth().then(() => {
              void requests.refetch();
            })
          }
        >
          {t(locale, "chainIdentity.requests.signInAction")}
        </Button>
      </div>
    );
  } else if (requests.isError) {
    notice = (
      <div
        role="alert"
        className="tw-flex tw-flex-col tw-gap-2 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.07] tw-px-4 tw-py-3 sm:tw-flex-row sm:tw-items-center sm:tw-justify-between"
      >
        <p className="tw-m-0 tw-text-sm tw-text-iron-300">
          {t(locale, "chainIdentity.requests.loadError")}
        </p>
        <Button
          variant="secondary"
          size="sm"
          loading={requests.isFetching}
          onClick={() => void requests.refetch()}
        >
          {t(locale, "chainIdentity.retry")}
        </Button>
      </div>
    );
  }

  // With no join this wallet started to sign, the line is all there is.
  if (notice !== null && kept.length === 0) {
    return notice;
  }

  // The cards of joins this wallet started stay mounted under the line, so
  // each keeps where its join stands. A listed request can't be signed
  // without the list, so only those show then, and none offers signing.
  const shown = notice === null ? mine : kept;
  if (shown.length === 0) {
    return null;
  }

  return (
    <>
      {notice}
      <ChainSection
        id="chain-identity-requests"
        heading={t(locale, "chainIdentity.requests.heading")}
        body={t(locale, "chainIdentity.requests.body")}
      >
        <ul className="tw-m-0 tw-list-none tw-space-y-3 tw-p-0">
          {shown.map((op) => (
            <JoinRequestCard
              key={op.tx_id}
              op={op}
              wallet={wallet}
              config={config}
              walletState={walletState}
              rejoinWaitMs={rejoinWaitMs}
              noticeShown={notice !== null}
              onActive={keep}
              onGone={(txId) =>
                setKept((current) =>
                  current.filter((item) => item.tx_id !== txId)
                )
              }
              onChanged={changed}
              onIncluded={onIncluded}
            />
          ))}
        </ul>
      </ChainSection>
    </>
  );
}
