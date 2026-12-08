"use client";
import { ChevronRightIcon } from "@heroicons/react/20/solid";
import type { ReactNode } from "react";
import { formatDropForgeActionTime } from "./drop-forge-retry-time";
import type { SupportedLocale } from "@/i18n/locales";
import { formatEther } from "viem";
import { getAddressEtherscanLink } from "@/helpers/Helpers";
import type { ApiDropForgeLaunch } from "@/generated/models/ApiDropForgeLaunch";
import {
  ApiDropForgeActionKindEnum as Kind,
  ApiDropForgeActionStateEnum as State,
  type ApiDropForgeAction,
} from "@/generated/models/ApiDropForgeAction";
import { ApiDropForgeManualProgressStateEnum as ManualState } from "@/generated/models/ApiDropForgeManualProgress";
import { useBrowserLocale } from "@/hooks/useBrowserLocale";
import { t, type MessageKey } from "@/i18n/messages";
import "@/i18n/namespaces/drop-forge";
import DropForgeTransactionRecovery from "./DropForgeTransactionRecovery";
import DropForgeSupplyEvidence from "./DropForgeSupplyEvidence";
import {
  getInlineStatusLabel,
  getManualInlineStatus,
} from "./DropForgeInlineStatus";
import {
  getDropForgeActionRetryAt,
  isDropForgeActionBlocked,
} from "./drop-forge-action-status";

const blockedLabel = "dropForge.actionBlocked";
const finalizedSupplyLabel = "dropForge.inline.waitingFinalizedSupply";
const actionLabels: Partial<Record<Kind, MessageKey>> = {
  [Kind.Initialize]: "dropForge.initialization",
  [Kind.Update]: "dropForge.phaseConfiguration",
};

const settled = (action: ApiDropForgeAction) =>
  action.state === State.Confirmed || action.state === State.Skipped;

const isActionOff = (
  action: ApiDropForgeAction,
  payArtistEnabled: boolean | undefined
) =>
  !settled(action) &&
  (Boolean(action.disabled_reason) ||
    (action.kind === Kind.PayArtist && payArtistEnabled === false));

function groupStatus(
  actions: ApiDropForgeAction[],
  now: number,
  payArtistEnabled: boolean | undefined
) {
  if (actions.every(settled)) return "dropForge.completed";
  if (actions.some(isDropForgeActionBlocked)) return blockedLabel;
  if (actions.some((action) => action.waiting_for_finalized_supply))
    return finalizedSupplyLabel;
  if (actions.every((action) => isActionOff(action, payArtistEnabled)))
    return "dropForge.actionOff";
  return actions.every((action) => settled(action) || action.due * 1000 > now)
    ? "dropForge.actionScheduled"
    : "dropForge.actionPending";
}

function wasCompletedManually(action: ApiDropForgeAction): boolean {
  const proof = action.manual_transaction;
  return (
    proof?.state === ManualState.Confirmed &&
    (action.observed === true ||
      !action.hash ||
      proof.hash === action.hash ||
      action.kind === Kind.Update ||
      action.kind === Kind.Initialize)
  );
}

function completedActionStatus(action: ApiDropForgeAction) {
  if ((action.unfilled_tokens ?? 0) > 0)
    return "dropForge.actionPartiallyFulfilled";
  if (action.kind === Kind.Initialize) return "dropForge.inline.initialized";
  if (wasCompletedManually(action)) return "dropForge.inline.completedManually";
  return action.observed ? "dropForge.actionSkipped" : "dropForge.actionDone";
}

function actionStatus(
  action: ApiDropForgeAction,
  now: number,
  waitingForInitialization: boolean,
  payArtistEnabled: boolean | undefined
) {
  if (action.state === State.Skipped) return "dropForge.actionSoldOut" as const;
  if (action.state === State.Confirmed) return completedActionStatus(action);
  if (action.waiting_for_finalized_supply) return finalizedSupplyLabel;
  if (isActionOff(action, payArtistEnabled))
    return "dropForge.actionOff" as const;
  if (action.state === State.Pending && waitingForInitialization)
    return "dropForge.actionInitializing" as const;
  if (isDropForgeActionBlocked(action)) return blockedLabel;
  if (action.state === State.Pending && action.due * 1000 > now)
    return "dropForge.actionScheduled" as const;
  if (action.state === State.Cancelled)
    return "dropForge.actionCancelled" as const;
  if (action.state === State.Failed) return "dropForge.actionFailed" as const;
  if (action.state === State.Signed)
    return "dropForge.actionSubmitted" as const;
  return action.attempt_error
    ? ("dropForge.actionReadinessFailed" as const)
    : ("dropForge.actionPending" as const);
}
function groupActions(actions: ApiDropForgeAction[]) {
  const groups = new Map<string, ApiDropForgeAction[]>();
  for (const action of actions) {
    const id = action.group ?? `phase-${action.phase}`;
    const group = groups.get(id) ?? [];
    group.push(action);
    groups.set(id, group);
  }
  return Array.from(groups.entries());
}
function ActionRow({
  launch,
  action,
  now,
  waitingForInitialization,
  payArtistEnabled,
  onChange,
}: Readonly<{
  launch: ApiDropForgeLaunch;
  action: ApiDropForgeAction;
  now: number;
  waitingForInitialization: boolean;
  payArtistEnabled: boolean | undefined;
  onChange: () => Promise<unknown>;
}>) {
  const locale = useBrowserLocale();
  const unfilledCards = action.unfilled_tokens ?? 0;
  const retryStatus =
    action.wallet_blocked !== true &&
    getDropForgeActionRetryAt(action, now) !== undefined
      ? t(locale, "dropForge.actionRetryWindow")
      : undefined;
  const explorer = (
    {
      1: "https://etherscan.io",
      11155111: "https://sepolia.etherscan.io",
    } as Partial<Record<number, string>>
  )[launch.chain_id];
  const labelKey = actionLabels[action.kind];
  const label =
    labelKey === undefined
      ? (action.label ?? launch.phases[action.phase]?.name)
      : t(locale, labelKey);
  const manual = getManualInlineStatus(action, launch.chain_id);
  const stateLabel = actionStatus(
    action,
    now,
    waitingForInitialization,
    payArtistEnabled
  );
  const manualLabel =
    manual &&
    !settled(action) &&
    !action.waiting_for_finalized_supply &&
    manual.key !== "transactionVerified"
      ? getInlineStatusLabel(locale, manual)
      : undefined;
  const showManualReceipt =
    manualLabel !== undefined ||
    action.waiting_for_finalized_supply === true ||
    (action.state === State.Confirmed && wasCompletedManually(action));
  const hash = showManualReceipt
    ? (manual?.hash ?? action.hash)
    : (action.hash ?? manual?.hash);
  const showError =
    Boolean(action.attempt_error) &&
    !settled(action) &&
    !action.waiting_for_finalized_supply;
  return (
    <li className="tw-text-sm tw-text-iron-200">
      <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3 tw-gap-y-1">
        <span>{label}</span>
        <span
          className={
            stateLabel === blockedLabel
              ? "tw-text-amber-300"
              : "tw-text-iron-400"
          }
        >
          {manualLabel ?? t(locale, stateLabel)}
        </span>
      </div>
      {hash && explorer && /^0x[\da-f]{64}$/i.test(hash) && (
        <a
          target="_blank"
          rel="noopener noreferrer"
          className="tw-text-primary-300"
          href={`${explorer}/tx/${hash}`}
        >
          {t(locale, "dropForge.transaction")}
        </a>
      )}
      {unfilledCards > 0 && (
        <p className="tw-my-1 tw-text-iron-400">
          {t(locale, "dropForge.actionUnfilledCards", {
            count: unfilledCards,
          })}
        </p>
      )}
      {action.payment_amount_wei && action.payment_recipient && (
        <p className="tw-my-1 tw-break-all tw-text-iron-300">
          {t(locale, "dropForge.settings.paymentDetails", {
            amount: formatEther(BigInt(action.payment_amount_wei)),
          })}
          {" · "}
          <a
            href={getAddressEtherscanLink(
              launch.chain_id,
              action.payment_recipient
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="tw-text-primary-300"
          >
            {action.payment_recipient}
          </a>
        </p>
      )}
      {action.disabled_reason && (
        <p className="tw-my-1 tw-text-iron-400">{action.disabled_reason}</p>
      )}
      {action.supply_evidence && !action.waiting_for_finalized_supply && (
        <DropForgeSupplyEvidence evidence={action.supply_evidence} />
      )}
      {showError && (
        <p role="alert" className="tw-my-1 tw-text-error">
          {action.attempt_error}
        </p>
      )}
      {retryStatus !== undefined && (
        <p className="tw-my-1 tw-text-iron-400">{retryStatus}</p>
      )}
      <DropForgeTransactionRecovery
        launch={launch}
        action={action}
        onChange={onChange}
      />
    </li>
  );
}
function ActionList({
  actions,
  launch,
  now,
  payArtistEnabled,
  onChange,
}: Readonly<{
  actions: ApiDropForgeAction[];
  launch: ApiDropForgeLaunch;
  now: number;
  payArtistEnabled: boolean | undefined;
  onChange: () => Promise<unknown>;
}>) {
  const waitingForInitialization = actions.some(
    (action) => action.kind === Kind.Initialize && !settled(action)
  );
  return (
    <ol className="tw-mb-0 tw-list-none tw-space-y-2 tw-p-0">
      {actions.map((action) => (
        <ActionRow
          key={action.id}
          action={action}
          launch={launch}
          now={now}
          waitingForInitialization={
            waitingForInitialization && action.kind === Kind.Airdrop
          }
          payArtistEnabled={payArtistEnabled}
          onChange={onChange}
        />
      ))}
    </ol>
  );
}

function groupTitle(
  locale: SupportedLocale,
  id: string,
  phaseName: string | undefined
) {
  if (id === "phase-0") return t(locale, "dropForge.openingGroup");
  if (id === "research") return t(locale, "dropForge.researchGroup");
  if (id === "post-mint") return t(locale, "dropForge.postMintGroup");
  if (id === "metadata") return t(locale, "dropForge.metadataGroup");
  return phaseName ?? t(locale, "dropForge.phaseGroup");
}

export default function DropForgeActionGroups({
  launch,
  now,
  controls,
  payArtistEnabled,
  onChange,
}: Readonly<{
  launch: ApiDropForgeLaunch;
  now: number;
  controls?: ReactNode;
  payArtistEnabled: boolean | undefined;
  onChange: () => Promise<unknown>;
}>) {
  const locale = useBrowserLocale();
  const groups = groupActions(launch.actions);
  const opening = groups.find(([id]) => id === "phase-0");
  const mint = launch.phases[0];
  return (
    <div className="tw-space-y-4">
      {opening && (
        <section
          aria-label={t(locale, "dropForge.openingGroup")}
          className="tw-space-y-2"
        >
          <div className="tw-flex tw-flex-wrap tw-items-baseline tw-justify-between tw-gap-x-3">
            <h3 className="tw-mb-0 tw-text-base tw-font-semibold tw-text-iron-100">
              {t(locale, "dropForge.openingGroup")}
            </h3>
            {mint && mint.start * 1000 > now && (
              <span className="tw-text-sm tw-text-iron-400">
                {t(locale, "dropForge.openingMintTime", {
                  time: formatDropForgeActionTime(locale, mint.start),
                })}
              </span>
            )}
          </div>
          <ActionList
            actions={opening[1]}
            launch={launch}
            now={now}
            payArtistEnabled={payArtistEnabled}
            onChange={onChange}
          />
        </section>
      )}
      {controls}
      <div className="tw-divide-y tw-divide-iron-800 tw-border-t tw-border-iron-800">
        {groups
          .filter(([id]) => id !== "phase-0")
          .map(([id, actions]) => {
            const title = groupTitle(
              locale,
              id,
              launch.phases[actions[0]?.phase ?? 0]?.name
            );
            const status = groupStatus(actions, now, payArtistEnabled);
            return (
              <details key={id} className="tw-group/forge-phase tw-py-1">
                <summary className="tw-flex tw-min-h-11 tw-cursor-pointer tw-list-none tw-flex-wrap tw-items-center tw-justify-between tw-gap-x-3 tw-rounded-md tw-text-sm [&::-webkit-details-marker]:tw-hidden">
                  <span className="tw-inline-flex tw-items-center tw-gap-2 tw-font-medium tw-text-iron-100">
                    <ChevronRightIcon
                      aria-hidden="true"
                      className="tw-size-4 tw-transition-transform group-open/forge-phase:tw-rotate-90 motion-reduce:tw-transition-none"
                    />
                    {title}
                  </span>
                  <span
                    className={
                      status === blockedLabel
                        ? "tw-text-amber-300"
                        : "tw-text-iron-400"
                    }
                  >
                    {t(locale, status)}
                  </span>
                </summary>
                <div className="tw-pb-3 tw-pl-6">
                  <ActionList
                    actions={actions}
                    launch={launch}
                    now={now}
                    payArtistEnabled={payArtistEnabled}
                    onChange={onChange}
                  />
                </div>
              </details>
            );
          })}
      </div>
    </div>
  );
}
