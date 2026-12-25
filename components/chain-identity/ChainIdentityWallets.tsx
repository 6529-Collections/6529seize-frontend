"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { isAddress, type Hex } from "viem";
import type { Config } from "wagmi";
import { useAuth } from "@/components/auth/authContext";
import { QueryKey } from "@/components/react-query-wrapper/query-keys";
import Button from "@/components/utils/button/Button";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, tRich } from "@/i18n/messages";
import "@/i18n/namespaces/chain-identity";
import "@/i18n/namespaces/identity-signing";
import { isSenior, joinStart } from "@/lib/chain-identity/controlChanges";
import { chainGateway, type ChainIdentity } from "@/lib/chain-identity/gateway";
import { identityRemove } from "@/lib/chain-identity/identityOps";
import {
  draftJoin,
  joinReadiness,
  ROLE_SIGNER,
} from "@/lib/chain-identity/joins";
import {
  ChainOperationError,
  draftOperation,
} from "@/lib/chain-identity/operation";
import {
  serverStartedJoins,
  snapshotStartedJoins,
  startedJoins,
  subscribeStartedJoins,
} from "@/lib/chain-identity/pendingJoin";
import { chainRelay } from "@/lib/chain-identity/relay";
import { shortWallet, walletSigner } from "@/lib/chain-identity/signers";
import ChainActionStatus from "./ChainActionStatus";
import ChainStartedJoin from "./ChainStartedJoin";
import ChainWaitingChanges from "./ChainWaitingChanges";
import { WalletJoinSteps, WalletJoinWarning } from "./WalletJoinSteps";
import {
  CHAIN_HINT_CLASS,
  CHAIN_INPUT_CLASS,
  CHAIN_LABEL_CLASS,
  WALLET_TOOL_BUTTON_CLASS,
  ChainSection,
  shortHex,
} from "./chainIdentityUi";
import { shownBeforeHandOff, useChainAction } from "./useChainAction";
import { useChainClock } from "./useChainClock";
import { useChainSigner } from "./useChainSigner";
import { utcDayText, waitDaysText } from "./controlWords";
import {
  addBodyKeyOf,
  addReadsLine,
  addWalletHint,
  bodyKeyOf,
  bothReads,
  confirmWhileAllowed,
  CONTROL_STATUS,
  controlReadState,
  joinBlockedText,
  joinRulesHint,
  joinWindow,
  LEAVE_OFFERED,
  leaveHintOf,
  leaveNote,
  leaveRulesNote,
  type PolicyGate,
  policyJoinOf,
  policyLeaveOf,
  policyReadState,
  rulesInForceOf,
  sameWallet,
} from "./walletGates";

export type { PolicyGate } from "./walletGates";

/**
 * The identity's wallets: IDENTITY_REMOVE for this wallet itself, unless it
 * is the last (the 6529 Network takes a removal only from the wallet being
 * removed), and IDENTITY_JOIN, which this wallet signs first and 6529.io's
 * relay holds until the new wallet signs, on this device or another.
 */
export default function ChainIdentityWallets({
  wallet,
  config,
  identity,
  rejoinWaitMs,
  onChanged,
  onIncluded,
  compact,
  policyRead,
}: {
  readonly wallet: Hex;
  readonly config: Config;
  readonly identity: ChainIdentity;
  /**
   * The chain's wait before a wallet that left can join another identity or
   * create one; null: unknown.
   */
  readonly rejoinWaitMs: number | null;
  readonly onChanged: () => void;
  /**
   * Hears a leave once a block holds it: this section goes as soon as the
   * identity reads without this wallet, so the page shows where it stands.
   */
  readonly onIncluded?: ((txId: Hex, final: boolean) => void) | undefined;
  /**
   * For a page that lists the identity's wallets itself, with their
   * details: this section takes that page's heading, names each wallet by
   * its short address, and tags only the wallets that page doesn't list,
   * since it tags the ones it lists on their own rows. Off by default.
   */
  readonly compact?:
    | {
        readonly heading: string;
        readonly listedElsewhere: readonly string[];
      }
    | undefined;
  /**
   * The identity's policy, for Add a wallet and Leave under a policy in
   * force. A change the rules govern needs their signers, and this section
   * collects one wallet's signature, so under a policy it offers a join or
   * a leave only where this wallet's signature alone does; not given, it
   * offers neither under a policy.
   */
  readonly policyRead?: PolicyGate | undefined;
}) {
  const locale = useBrowserLocale();
  const { requestAuth } = useAuth();
  const signer = useChainSigner();
  const [joining, setJoining] = useState("");
  // The wallet the join being signed adds: fixed when "Add wallet" is clicked.
  const [joinTarget, setJoinTarget] = useState<Hex | null>(null);
  // Once a block holds a leave, this section goes as soon as the identity
  // reads without the wallet, and the page shows where the leave stands.
  const [leaveHandedOff, setLeaveHandedOff] = useState(false);
  const leave = useChainAction(
    (draft, final) => {
      if (onIncluded) {
        setLeaveHandedOff(true);
        onIncluded(draft.txId, final);
      }
      onChanged();
    },
    { onMove: onChanged, wallet }
  );
  // The join's first signature is held for the new wallet: nothing is sent.
  const join = useChainAction(() => setJoining(""));
  const started = useSyncExternalStore(
    subscribeStartedJoins,
    snapshotStartedJoins,
    serverStartedJoins
  ).filter((item) => sameWallet(item.principalId, identity.principalId));
  const nowMs = useChainClock();
  // One held join per wallet: its nonce would clash with a second one's.
  const waiting = started.find(
    (item) =>
      sameWallet(item.identityWallet, wallet) && item.expiresAtMs > nowMs
  );

  const typed = joining.trim();
  const typedOk = isAddress(typed);
  // Only a whole address is read, so typing needs no debounce.
  const checked = typed.toLowerCase();
  const membership = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "membership", checked],
    queryFn: ({ signal }) =>
      chainGateway.getWalletMembership(checked as Hex, signal),
    enabled: typedOk,
    staleTime: 5_000,
  });
  const readiness =
    typedOk && membership.data
      ? joinReadiness(
          membership.data,
          rejoinWaitMs,
          nowMs,
          identity.principalId
        )
      : null;
  // The identity control rule (rule version 11): whether a join this wallet
  // signs waits, or can't start at all.
  const control = useQuery({
    queryKey: [QueryKey.CHAIN_IDENTITY, "control", identity.principalId],
    queryFn: ({ signal }) =>
      chainGateway.getIdentityControl(identity.principalId, signal),
    staleTime: 5_000,
    // A failed or empty read is asked again in a moment, as this section
    // says.
    refetchInterval: (query) =>
      query.state.status === "error" || query.state.data === null
        ? 10_000
        : false,
  });
  // A started join's row words its check from the same read as the
  // section: a later failed read is failed there too, though cached.
  const controlStatus = CONTROL_STATUS[controlReadState(control)];
  const start =
    control.data === undefined ? null : joinStart(control.data, wallet, nowMs);
  const blockedText = joinBlockedText(
    locale,
    start,
    control.data?.seniors === 0
  );
  const waits = start?.kind === "waits" ? start : null;
  const waitDate =
    waits === null ? null : utcDayText(locale, waits.appliesFromMs);
  // In place of the form: the join already started, or why none can start.
  const rules = rulesInForceOf(policyRead, control);
  const policyJoin = policyJoinOf(rules, policyRead, wallet);
  const policyLeave = policyLeaveOf(rules, policyRead, wallet);
  const leaveHintText = leaveHintOf(locale, policyLeave);
  // Only this wallet can leave, and never as the identity's last wallet.
  const mayLeave =
    identity.wallets.length > 1 &&
    identity.wallets.some((item) => sameWallet(item, wallet));
  const waitingHint = waiting
    ? t(locale, "chainIdentity.wallets.oneAtATime", {
        wallet: shortHex(waiting.joiningWallet),
      })
    : blockedText;
  // Under a policy whose rule needs more than this wallet, no join starts
  // here: this page can't collect the other approvals.
  const joinHint = joinRulesHint(locale, policyJoin) ?? waitingHint;
  const addBodyKey = addBodyKeyOf(policyJoin);
  const joinNoteKey =
    waitDate === null
      ? "chainIdentity.wallets.joinNote"
      : "chainIdentity.wallets.joinNoteWaits";
  // Add needs both reads in: this section's control read, and the page's
  // policy read where it gives one. Until then it shows one line only.
  const addReads = bothReads(
    controlReadState(control),
    policyReadState(policyRead)
  );
  // Leave needs only the read that decides it: the page's policy read
  // where it gives one, else this section's control read.
  const leaveReads =
    policyRead === undefined
      ? controlReadState(control)
      : policyReadState(policyRead);
  // Where the leave line under the wallets says adding waits too.
  const addSaidAbove =
    addReads === "failed" && mayLeave && policyLeave === "error";
  const addLine = addReadsLine(locale, addReads, addSaidAbove);
  const canJoin =
    typedOk &&
    readiness?.kind === "free" &&
    waiting === undefined &&
    start !== null &&
    blockedText === null &&
    (policyJoin === "none" || policyJoin === "alone");
  // Under a policy, only where this wallet's signature alone does.
  const canLeave = mayLeave && LEAVE_OFFERED.has(policyLeave);
  // A confirm stands only while the reads it rests on are in and still
  // allow it.
  const joinAllowed = addReads === "in" && canJoin;
  const leaveAllowed = leaveReads === "in" && canLeave;

  // A confirm open when a read it rests on goes out again, fails, or no
  // longer allows it is withdrawn: no fee or Sign shows for an action the
  // reads don't allow.
  const cancelJoin = join.cancel;
  const joinConfirming = join.state.kind === "confirm";
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-event-handler, react-you-might-not-need-an-effect/no-adjust-state-on-prop-change, react-you-might-not-need-an-effect/no-chain-state-updates, react-you-might-not-need-an-effect/no-derived-state -- A read that changes after the confirm opened arrives from a query, the page or the clock, with no user event; the confirm is withdrawn when it does.
    if (!joinAllowed && joinConfirming) cancelJoin();
  }, [joinAllowed, joinConfirming, cancelJoin]);
  const cancelLeave = leave.cancel;
  const leaveConfirming = leave.state.kind === "confirm";
  useEffect(() => {
    // eslint-disable-next-line react-you-might-not-need-an-effect/no-pass-data-to-parent, react-you-might-not-need-an-effect/no-derived-state -- A read that changes after the confirm opened arrives from a query or the page, with no user event; the confirm is withdrawn when it does.
    if (!leaveAllowed && leaveConfirming) cancelLeave();
  }, [leaveAllowed, leaveConfirming, cancelLeave]);

  const joinShown = confirmWhileAllowed(
    join.state.kind === "held" && waiting === undefined
      ? { kind: "idle" }
      : join.state,
    joinAllowed
  );
  // With nothing of its own to show, Add a wallet shows no heading either:
  // no started join, no join under way, and the leave line says it waits.
  const addBlockEmpty =
    addSaidAbove && started.length === 0 && joinShown.kind === "idle";

  const readinessText = addWalletHint(locale, {
    typed,
    typedOk,
    readiness,
    principalId: identity.principalId,
    checking: membership.isFetching,
    error: membership.isError ? membership.error : null,
  });

  const startLeave = () => {
    setLeaveHandedOff(false);
    void leave.prepare(async () => {
      // Checked first: a refused wallet gets no draft.
      signer(config);
      const operation = identityRemove(identity.principalId, wallet, wallet);
      return {
        draft: await draftOperation(operation.request, operation.primaryType),
        signer: walletSigner(config, wallet),
        payer: "identity",
      };
    });
  };

  // A wallet another list on the page tags is not tagged again here.
  const tagged = (item: string) =>
    !compact?.listedElsewhere.some((listed) => sameWallet(listed, item));

  // Shown only while the wallet is asked to confirm leaving.
  const leaveText = leaveNote(locale, {
    rejoinWaitMs,
    nowMs,
    rules: leaveRulesNote(locale, policyLeave, policyRead, wallet),
  });

  const startJoin = () => {
    if (!canJoin) {
      return;
    }
    const target = typed.toLowerCase() as Hex;
    setJoinTarget(target);
    void join.prepare(async () => {
      // Checked first: a refused wallet gets no sign-in prompt and no draft.
      signer(config);
      // The relay keeps the first signature for this wallet's 6529.io session.
      const { success } = await requestAuth();
      if (!success) {
        throw new ChainOperationError(
          "signer_mismatch",
          t(locale, "chainIdentity.wallets.signInFailed")
        );
      }
      const draft = await draftJoin(identity.principalId, wallet, target);
      return {
        draft,
        signer: walletSigner(config, wallet),
        payer: "identity",
        held: true,
        submit: async (signed, signature) => {
          await chainRelay.hold(signed, [
            { role: ROLE_SIGNER, key_type: 1, sig: signature },
          ]);
          startedJoins.save({
            txId: signed.txId,
            principalId: identity.principalId,
            identityWallet: wallet,
            joiningWallet: target,
            expiresAtMs: Number(signed.envelope.header["expiresAt"]),
          });
        },
      };
    });
  };

  const addBlockClass = compact
    ? "tw-mt-3 tw-rounded-xl tw-bg-iron-950 tw-p-4 sm:tw-p-5"
    : "tw-mt-5 tw-border-0 tw-border-t tw-border-solid tw-border-white/[0.07] tw-pt-4";
  const showSteps = compact && addReads === "in" && addBodyKey !== null;
  const underRules = addBodyKey === "chainIdentity.wallets.addBodyUnderRules";
  const wait =
    addReads === "in" && waits !== null && waitDate !== null
      ? {
          count: waits.seniors,
          days: waitDaysText(locale, waits.delayMs),
          date: waitDate,
        }
      : null;
  const leaveHint = mayLeave && leaveHintText !== null && (
    <p
      id="chain-identity-leave-hint"
      className={
        compact && canLeave
          ? "tw-mb-0 tw-mt-0.5 tw-max-w-[72ch] tw-text-pretty tw-text-xxs tw-text-iron-400"
          : CHAIN_HINT_CLASS
      }
    >
      {leaveHintText}
    </p>
  );

  return (
    <ChainSection
      id="chain-identity-wallets"
      walletTools={!!compact}
      heading={compact?.heading ?? t(locale, "chainIdentity.wallets.heading")}
      body={t(locale, bodyKeyOf(rules, control.data))}
    >
      <ul
        className={
          compact
            ? "tw-mb-0 tw-mt-3 tw-list-none tw-divide-y tw-divide-solid tw-divide-white/[0.06] tw-rounded-xl tw-bg-iron-950 tw-px-4 tw-py-1 sm:tw-px-5"
            : "tw-m-0 tw-list-none tw-space-y-2 tw-p-0"
        }
      >
        {identity.wallets.map((item) => {
          const showLeave = canLeave && sameWallet(item, wallet);
          return (
            <li
              key={item}
              className={
                compact
                  ? "tw-grid tw-grid-cols-1 tw-items-center tw-gap-3 tw-border-0 tw-py-3.5 @lg/tools:tw-gap-x-8 @[344px]/tools:tw-grid-cols-[minmax(0,1fr)_auto]"
                  : "tw-flex tw-items-center tw-justify-between tw-gap-3 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.06] tw-px-3 tw-py-2"
              }
            >
              <div
                className={
                  compact
                    ? "tw-min-w-0"
                    : "tw-min-w-0 tw-font-mono tw-text-sm tw-text-iron-200"
                }
              >
                {/* A full address may break anywhere; a short one and the
                  tags never do. */}
                <span
                  className={
                    compact
                      ? "tw-whitespace-nowrap tw-text-sm tw-font-medium tw-tabular-nums tw-text-iron-100"
                      : "tw-break-all"
                  }
                  title={compact ? item : undefined}
                >
                  {compact ? shortWallet(item) : item}
                </span>
                {tagged(item) && sameWallet(item, wallet) && (
                  <span
                    className="tw-ml-2 tw-inline-block tw-whitespace-nowrap tw-font-sans tw-text-xs tw-text-iron-400"
                    data-wallet-tag=""
                  >
                    {t(locale, "chainIdentity.wallets.current")}
                  </span>
                )}
                {tagged(item) &&
                  control.data?.decides &&
                  isSenior(control.data, item) && (
                    <span
                      className="tw-ml-2 tw-inline-block tw-whitespace-nowrap tw-font-sans tw-text-xs tw-text-iron-400"
                      data-wallet-tag=""
                    >
                      {t(locale, "chainIdentity.wallets.longStanding")}
                    </span>
                  )}
                {compact && showLeave && leaveHint}
              </div>
              {showLeave && (
                <Button
                  className={compact ? WALLET_TOOL_BUTTON_CLASS : undefined}
                  variant="secondary"
                  size="sm"
                  disabled={leave.busy || leave.state.kind === "confirm"}
                  aria-describedby="chain-identity-leave-hint"
                  onClick={startLeave}
                >
                  {t(locale, "chainIdentity.wallets.leave")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {(!compact || !canLeave) && leaveHint}
      <ChainActionStatus
        state={confirmWhileAllowed(
          shownBeforeHandOff(leave.state, leaveHandedOff),
          leaveAllowed
        )}
        note={leaveText}
        onConfirm={() => {
          // Nothing is signed once the reads no longer allow it.
          if (leaveAllowed) void leave.confirm();
        }}
        onCancel={leave.cancel}
      />
      {control.data && (
        <ChainWaitingChanges
          wallet={wallet}
          config={config}
          identity={identity}
          control={control.data}
          onChanged={onChanged}
        />
      )}

      <div className={addBlockEmpty ? undefined : addBlockClass}>
        {!addBlockEmpty && (
          <h3
            className={
              compact
                ? "tw-m-0 tw-text-sm tw-font-medium tw-text-iron-100"
                : "tw-m-0 tw-text-base tw-font-semibold tw-text-iron-100"
            }
          >
            {t(locale, "chainIdentity.wallets.addHeading")}
          </h3>
        )}
        {showSteps && (
          <p className="tw-mb-0 tw-mt-0.5 tw-max-w-[72ch] tw-text-pretty tw-text-xxs tw-text-iron-400">
            {t(
              locale,
              underRules
                ? "chainIdentity.wallets.addLeadUnderRules"
                : "chainIdentity.wallets.addLead"
            )}
          </p>
        )}
        {!compact && addReads === "in" && addBodyKey !== null && (
          <p className="tw-mb-3 tw-mt-1.5 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-300">
            {tRich(locale, addBodyKey, {
              time: joinWindow(locale),
              // Where the new wallet signs. The identity page shows no join
              // to a wallet outside the identity.
              link: (
                <Link
                  key="link"
                  href="/network/identity"
                  className="hover:tw-text-primary-200 tw-font-semibold tw-text-primary-300"
                >
                  {t(locale, "chainIdentity.wallets.addSignLink")}
                </Link>
              ),
            })}
          </p>
        )}
        {!showSteps && wait && (
          <p className="tw-mb-3 tw-mt-0 tw-max-w-3xl tw-text-sm tw-leading-6 tw-text-iron-200">
            {t(locale, "chainIdentity.wallets.joinWaits", wait)}
          </p>
        )}
        {started.length > 0 && (
          <ul
            className={
              compact
                ? "tw-mb-0 tw-mt-4 tw-list-none tw-space-y-3 tw-p-0"
                : "tw-mb-4 tw-mt-0 tw-list-none tw-space-y-3 tw-p-0"
            }
          >
            {started.map((item) => (
              <ChainStartedJoin
                key={item.txId}
                join={item}
                identity={identity}
                control={control.data ?? null}
                controlStatus={controlStatus}
                onChanged={onChanged}
              />
            ))}
          </ul>
        )}
        {addReads !== "in" && addLine !== null && (
          <p aria-live="polite" className={CHAIN_HINT_CLASS}>
            {addLine}
          </p>
        )}
        {addReads === "in" && joinHint === null && (
          <>
            <label
              htmlFor="chain-identity-join-wallet"
              className={
                compact
                  ? "tw-mb-1.5 tw-mt-4 tw-block tw-text-xxs tw-font-medium tw-text-iron-300"
                  : CHAIN_LABEL_CLASS
              }
            >
              {t(locale, "chainIdentity.wallets.addLabel")}
            </label>
            <div
              className={
                compact
                  ? "tw-flex tw-flex-col tw-gap-2 @lg/tools:tw-flex-row"
                  : "tw-flex tw-flex-col tw-gap-2 sm:tw-flex-row sm:tw-items-center"
              }
            >
              <input
                id="chain-identity-join-wallet"
                className={
                  compact
                    ? "tw-h-11 tw-w-full tw-min-w-0 tw-rounded-lg tw-border tw-border-solid tw-border-white/[0.15] tw-bg-black/25 tw-px-3 tw-text-base tw-text-white placeholder:tw-text-iron-500 focus:tw-outline-none focus-visible:tw-ring-2 focus-visible:tw-ring-primary-400 disabled:tw-cursor-not-allowed disabled:tw-text-iron-500 @lg/tools:tw-h-10 @lg/tools:tw-max-w-md @lg/tools:tw-text-sm"
                    : `${CHAIN_INPUT_CLASS} tw-font-mono sm:tw-max-w-md`
                }
                value={joining}
                autoComplete="off"
                spellCheck={false}
                placeholder={t(locale, "chainIdentity.addressPlaceholder")}
                disabled={join.busy || join.state.kind === "confirm"}
                aria-invalid={typed !== "" && !canJoin}
                aria-describedby={
                  showSteps
                    ? "chain-identity-join-hint chain-identity-join-warning chain-identity-join-steps"
                    : "chain-identity-join-hint"
                }
                onChange={(event) => setJoining(event.target.value)}
              />
              <Button
                variant="primary"
                size="md"
                className={
                  compact
                    ? "!tw-h-auto tw-min-h-11 tw-max-w-full !tw-whitespace-normal tw-py-1 @lg/tools:tw-min-h-10"
                    : undefined
                }
                disabled={
                  !canJoin || join.busy || join.state.kind === "confirm"
                }
                onClick={startJoin}
              >
                {t(locale, "chainIdentity.wallets.addAction")}
              </Button>
            </div>
            <p
              id="chain-identity-join-hint"
              aria-live="polite"
              className={
                compact ? `${CHAIN_HINT_CLASS} empty:tw-mt-0` : CHAIN_HINT_CLASS
              }
            >
              {readinessText}
            </p>
          </>
        )}
        {addReads === "in" && joinHint !== null && (
          <p className={CHAIN_HINT_CLASS}>{joinHint}</p>
        )}
        {showSteps && <WalletJoinWarning underRules={underRules} />}
        <ChainActionStatus
          state={joinShown}
          note={
            joinTarget === null
              ? undefined
              : t(locale, joinNoteKey, {
                  wallet: shortHex(joinTarget),
                  date: waitDate ?? "",
                })
          }
          onConfirm={() => {
            // Nothing is signed once the reads no longer allow it.
            if (joinAllowed) void join.confirm();
          }}
          onCancel={join.cancel}
        />
        {showSteps && <WalletJoinSteps underRules={underRules} wait={wait} />}
      </div>
    </ChainSection>
  );
}
